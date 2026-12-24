"""Resumable HTTP downloader, checksum verifier, disk-space checker, and safe archive extractor."""

from __future__ import annotations

import hashlib
import http.client
import io
import shutil
import time
import urllib.error
import urllib.request
import zipfile
from dataclasses import dataclass
from pathlib import Path
from typing import Callable


@dataclass(frozen=True)
class DownloadResult:
    url: str
    destination: str
    status: str  # "downloaded" | "resumed" | "already_present" | "failed"
    http_status: int | None
    bytes_downloaded: int
    sha256: str | None
    md5: str | None
    error: str | None


def check_sufficient_disk_space(
    target_dir: Path,
    required_bytes: int,
    *,
    safety_margin_bytes: int = 1024 * 1024 * 1024,
) -> tuple[bool, int]:
    """Check whether target_dir's filesystem has at least required_bytes + safety_margin_bytes free."""
    check_path = target_dir
    while not check_path.exists() and check_path.parent != check_path:
        check_path = check_path.parent
    usage = shutil.disk_usage(check_path)
    return usage.free >= (required_bytes + safety_margin_bytes), usage.free


def compute_file_hashes(file_path: Path) -> tuple[str, str]:
    """Return (sha256_hex, md5_hex) for a local file."""
    sha = hashlib.sha256()
    md5 = hashlib.md5()
    with file_path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            sha.update(chunk)
            md5.update(chunk)
    return sha.hexdigest(), md5.hexdigest()


def _matches_expected_hashes(
    file_path: Path,
    expected_sha256: str | None,
    expected_md5: str | None,
) -> tuple[bool, str, str]:
    sha, md5 = compute_file_hashes(file_path)
    if expected_sha256 and sha.lower() != expected_sha256.lower():
        return False, sha, md5
    if expected_md5 and md5.lower() != expected_md5.lower():
        return False, sha, md5
    return True, sha, md5


def download_file_resumable(
    url: str,
    destination: Path,
    *,
    expected_size_bytes: int | None = None,
    expected_sha256: str | None = None,
    expected_md5: str | None = None,
    max_retries: int = 3,
    timeout_sec: int = 60,
    chunk_size: int = 1024 * 1024,
    progress_callback: Callable[[int, int | None], None] | None = None,
) -> DownloadResult:
    """
    Download a file with duplicate-download prevention, HTTP Range resume support,
    disk-space precheck, retries, and SHA-256/MD5 verification.
    """
    destination.parent.mkdir(parents=True, exist_ok=True)

    if destination.exists():
        matches, sha, md5 = _matches_expected_hashes(destination, expected_sha256, expected_md5)
        if matches and (expected_size_bytes is None or destination.stat().st_size == expected_size_bytes):
            return DownloadResult(
                url=url,
                destination=destination.as_posix(),
                status="already_present",
                http_status=None,
                bytes_downloaded=destination.stat().st_size,
                sha256=sha,
                md5=md5,
                error=None,
            )

    if expected_size_bytes is not None:
        has_space, free_bytes = check_sufficient_disk_space(destination.parent, expected_size_bytes)
        if not has_space:
            return DownloadResult(
                url=url,
                destination=destination.as_posix(),
                status="failed",
                http_status=None,
                bytes_downloaded=0,
                sha256=None,
                md5=None,
                error=f"Insufficient disk space: need {expected_size_bytes} bytes + margin, only {free_bytes} free.",
            )

    part_path = destination.with_suffix(destination.suffix + ".part")
    last_error: str | None = None
    last_status: int | None = None

    for attempt in range(1, max_retries + 1):
        existing_bytes = part_path.stat().st_size if part_path.exists() else 0
        headers = {"User-Agent": "VISIONAID-AI-Research/1.0"}
        if existing_bytes > 0:
            headers["Range"] = f"bytes={existing_bytes}-"

        req = urllib.request.Request(url, headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=timeout_sec) as resp:
                last_status = getattr(resp, "status", 200)
                resumed = existing_bytes > 0 and last_status == 206
                mode = "ab" if resumed else "wb"
                total_written = existing_bytes if resumed else 0
                content_len = resp.headers.get("Content-Length")
                total_expected = (
                    (existing_bytes + int(content_len))
                    if (resumed and content_len)
                    else (int(content_len) if content_len else expected_size_bytes)
                )

                with part_path.open(mode) as out_handle:
                    while True:
                        chunk = resp.read(chunk_size)
                        if not chunk:
                            break
                        out_handle.write(chunk)
                        total_written += len(chunk)
                        if progress_callback is not None:
                            progress_callback(total_written, total_expected)

            if expected_size_bytes is not None and total_written < expected_size_bytes:
                last_error = (
                    f"Truncated stream: received {total_written} of {expected_size_bytes} bytes."
                )
                if attempt < max_retries:
                    time.sleep(min(2**attempt, 8))
                continue

            part_path.replace(destination)
            matches, sha, md5 = _matches_expected_hashes(destination, expected_sha256, expected_md5)
            if not matches:
                return DownloadResult(
                    url=url,
                    destination=destination.as_posix(),
                    status="failed",
                    http_status=last_status,
                    bytes_downloaded=destination.stat().st_size,
                    sha256=sha,
                    md5=md5,
                    error="Checksum mismatch after download.",
                )

            return DownloadResult(
                url=url,
                destination=destination.as_posix(),
                status="resumed" if resumed else "downloaded",
                http_status=last_status,
                bytes_downloaded=destination.stat().st_size,
                sha256=sha,
                md5=md5,
                error=None,
            )
        except urllib.error.HTTPError as exc:
            last_status = exc.code
            last_error = f"HTTP {exc.code}: {exc.reason}"
            if exc.code in (401, 403, 404):
                break
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            last_error = str(exc)

        if attempt < max_retries:
            time.sleep(min(2**attempt, 8))

    return DownloadResult(
        url=url,
        destination=destination.as_posix(),
        status="failed",
        http_status=last_status,
        bytes_downloaded=part_path.stat().st_size if part_path.exists() else 0,
        sha256=None,
        md5=None,
        error=last_error or "Download failed.",
    )


def safe_extract_zip(zip_path: Path, destination_dir: Path) -> list[Path]:
    """Safely extract a ZIP archive, blocking Zip-Slip path traversal."""
    destination_dir.mkdir(parents=True, exist_ok=True)
    dest_resolved = destination_dir.resolve()
    extracted: list[Path] = []

    with zipfile.ZipFile(zip_path, "r") as zf:
        for member in zf.infolist():
            member_path = (dest_resolved / member.filename).resolve()
            if not member_path.is_relative_to(dest_resolved):
                raise ValueError(f"Unsafe archive member path blocked: {member.filename}")
            if member.is_dir():
                member_path.mkdir(parents=True, exist_ok=True)
            else:
                member_path.parent.mkdir(parents=True, exist_ok=True)
                with zf.open(member, "r") as src, member_path.open("wb") as dst:
                    shutil.copyfileobj(src, dst)
                extracted.append(member_path)
    return extracted


class HttpRangeFile(io.RawIOBase):
    """
    Seekable read-only file-like object backed by HTTP Range requests,
    optionally serving a local `.part` prefix without re-downloading.
    """

    def __init__(
        self,
        url: str,
        total_size: int,
        *,
        base_offset: int = 0,
        local_prefix_path: Path | None = None,
        min_fetch_bytes: int = 256 * 1024,
        timeout_sec: int = 30,
        max_retries: int = 3,
    ) -> None:
        super().__init__()
        self.url = url
        self.total_size = total_size
        self.base_offset = base_offset
        self._pos = 0
        self._min_fetch_bytes = min_fetch_bytes
        self._timeout_sec = timeout_sec
        self._max_retries = max_retries
        self._local_file = (
            local_prefix_path.open("rb")
            if local_prefix_path is not None and local_prefix_path.exists()
            else None
        )
        self._local_size = (
            local_prefix_path.stat().st_size
            if local_prefix_path is not None and local_prefix_path.exists()
            else 0
        )
        self._cache_start = 0
        self._cache_data = b""
        self.bytes_fetched_remote = 0
        self.bytes_served_local = 0
        self.http_range_requests = 0

    def readable(self) -> bool:
        return True

    def seekable(self) -> bool:
        return True

    def tell(self) -> int:
        return self._pos

    def seek(self, offset: int, whence: int = io.SEEK_SET) -> int:
        if whence == io.SEEK_SET:
            target = offset
        elif whence == io.SEEK_CUR:
            target = self._pos + offset
        elif whence == io.SEEK_END:
            target = self.total_size + offset
        else:
            raise ValueError(f"Unsupported whence: {whence}")
        if target < 0:
            raise ValueError("Negative seek position")
        self._pos = target
        return self._pos

    def _fetch_remote_range(self, start: int, end_inclusive: int) -> bytes:
        remote_start = self.base_offset + start
        remote_end = self.base_offset + end_inclusive
        last_err: Exception | None = None
        for attempt in range(1, self._max_retries + 1):
            req = urllib.request.Request(
                self.url,
                headers={
                    "Range": f"bytes={remote_start}-{remote_end}",
                    "User-Agent": "VISIONAID-AI-Research/1.0",
                },
            )
            try:
                with urllib.request.urlopen(req, timeout=self._timeout_sec) as resp:
                    if getattr(resp, "status", 200) != 206:
                        raise IOError(f"Expected HTTP 206 Partial Content, got {resp.status}")
                    chunk = resp.read()
                    self.bytes_fetched_remote += len(chunk)
                    self.http_range_requests += 1
                    return chunk
            except (urllib.error.URLError, http.client.HTTPException, TimeoutError, OSError) as exc:
                last_err = exc
                if attempt < self._max_retries:
                    time.sleep(min(2**attempt, 8))
        raise IOError(f"HTTP Range request failed for bytes={start}-{end_inclusive}: {last_err}")

    def read(self, size: int = -1) -> bytes:
        if self._pos >= self.total_size:
            return b""
        remaining = self.total_size - self._pos
        to_read = remaining if size is None or size < 0 else min(size, remaining)
        if to_read == 0:
            return b""

        # Serve from local .part prefix when completely inside local_size
        if self._local_file is not None and self._pos < self._local_size:
            local_avail = min(to_read, self._local_size - self._pos)
            self._local_file.seek(self._pos)
            data = self._local_file.read(local_avail)
            self._pos += len(data)
            self.bytes_served_local += len(data)
            if len(data) == to_read:
                return data
            return data + self.read(to_read - len(data))

        # Serve from single-window remote cache if covered
        cache_end = self._cache_start + len(self._cache_data)
        if self._pos >= self._cache_start and (self._pos + to_read) <= cache_end:
            rel_start = self._pos - self._cache_start
            out = self._cache_data[rel_start : rel_start + to_read]
            self._pos += len(out)
            return out

        fetch_len = max(to_read, self._min_fetch_bytes)
        end_inclusive = min(self.total_size - 1, self._pos + fetch_len - 1)
        fetched = self._fetch_remote_range(self._pos, end_inclusive)
        self._cache_start = self._pos
        self._cache_data = fetched
        out = fetched[:to_read]
        self._pos += len(out)
        return out

    def readinto(self, b: bytearray | memoryview) -> int:  # type: ignore[override]
        data = self.read(len(b))
        n = len(data)
        b[:n] = data
        return n

    def close(self) -> None:
        if self._local_file is not None:
            self._local_file.close()
            self._local_file = None
        super().close()


def selective_extract_remote_zip(
    url: str,
    total_size: int,
    member_names: list[str],
    destination_dir: Path,
    *,
    local_prefix_path: Path | None = None,
) -> dict[str, object]:
    """
    Selectively extract specific members from a remote ZIP/ZIP64 archive via HTTP Range
    without downloading the full archive. Verifies CRC-32 via zipfile.ZipFile.
    """
    destination_dir.mkdir(parents=True, exist_ok=True)
    dest_resolved = destination_dir.resolve()
    extracted_paths: list[str] = []

    with HttpRangeFile(url, total_size, local_prefix_path=local_prefix_path) as rf:
        with zipfile.ZipFile(rf, "r") as zf:
            for name in member_names:
                member_path = (dest_resolved / name).resolve()
                if not member_path.is_relative_to(dest_resolved):
                    raise ValueError(f"Unsafe archive member path blocked: {name}")
                info = zf.getinfo(name)
                if member_path.exists() and member_path.stat().st_size == info.file_size:
                    extracted_paths.append(member_path.as_posix())
                    continue
                member_path.parent.mkdir(parents=True, exist_ok=True)
                with zf.open(name, "r") as src, member_path.open("wb") as dst:
                    shutil.copyfileobj(src, dst)
                extracted_paths.append(member_path.as_posix())

        return {
            "extractedCount": len(extracted_paths),
            "extractedPaths": extracted_paths,
            "bytesFetchedRemote": rf.bytes_fetched_remote,
            "bytesServedLocal": rf.bytes_served_local,
            "httpRangeRequests": rf.http_range_requests,
        }

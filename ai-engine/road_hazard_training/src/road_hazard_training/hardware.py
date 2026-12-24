"""GPU, CUDA, VRAM, mixed-precision, and CPU-fallback environment probe."""

from __future__ import annotations

import platform
from dataclasses import dataclass
from typing import Any


@dataclass(frozen=True)
class ComputeEnvironment:
    python_version: str
    os_platform: str
    torch_installed: bool
    torch_version: str | None
    cuda_available: bool
    cuda_version: str | None
    device_name: str | None
    vram_mb: int | None
    amp_fp16_supported: bool
    recommended_device: str  # "cuda:0" | "cpu"
    recommended_batch_size: int
    notes: tuple[str, ...]


def probe_compute_environment() -> ComputeEnvironment:
    """
    Safely inspect PyTorch and CUDA availability without assuming CUDA works.
    Falls back cleanly to CPU configuration when PyTorch or CUDA is unavailable.
    """
    py_ver = platform.python_version()
    os_plat = f"{platform.system()} {platform.release()}"
    notes: list[str] = []

    try:
        import torch  # type: ignore[import-not-found]
    except ImportError:
        notes.append("PyTorch is not installed in the active Python environment.")
        return ComputeEnvironment(
            python_version=py_ver,
            os_platform=os_plat,
            torch_installed=False,
            torch_version=None,
            cuda_available=False,
            cuda_version=None,
            device_name=None,
            vram_mb=None,
            amp_fp16_supported=False,
            recommended_device="cpu",
            recommended_batch_size=4,
            notes=tuple(notes),
        )

    torch_ver = str(getattr(torch, "__version__", "unknown"))
    cuda_avail = bool(torch.cuda.is_available())
    cuda_ver = str(torch.version.cuda) if getattr(torch.version, "cuda", None) else None

    if not cuda_avail:
        notes.append("PyTorch is installed without active CUDA acceleration; using CPU fallback.")
        return ComputeEnvironment(
            python_version=py_ver,
            os_platform=os_plat,
            torch_installed=True,
            torch_version=torch_ver,
            cuda_available=False,
            cuda_version=cuda_ver,
            device_name=None,
            vram_mb=None,
            amp_fp16_supported=False,
            recommended_device="cpu",
            recommended_batch_size=4,
            notes=tuple(notes),
        )

    props: Any = torch.cuda.get_device_properties(0)
    vram_mb = int(props.total_memory // (1024 * 1024))
    dev_name = str(torch.cuda.get_device_name(0))
    # Conservative YOLOX-Tiny 416x416 batch sizing for 8 GB laptop GPU
    batch_size = 16 if vram_mb >= 7500 else (8 if vram_mb >= 4000 else 4)
    notes.append(f"CUDA active on {dev_name} ({vram_mb} MiB VRAM); AMP FP16 enabled.")

    return ComputeEnvironment(
        python_version=py_ver,
        os_platform=os_plat,
        torch_installed=True,
        torch_version=torch_ver,
        cuda_available=True,
        cuda_version=cuda_ver,
        device_name=dev_name,
        vram_mb=vram_mb,
        amp_fp16_supported=True,
        recommended_device="cuda:0",
        recommended_batch_size=batch_size,
        notes=tuple(notes),
    )

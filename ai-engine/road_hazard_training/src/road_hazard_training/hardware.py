"""GPU, CUDA, VRAM, mixed-precision, and CPU-fallback environment probe."""

from __future__ import annotations

import platform
import time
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


@dataclass(frozen=True)
class GpuVerificationResult:
    device_used: str
    cuda_verified: bool
    amp_fp16_used: bool
    output_shape: tuple[int, ...]
    mean_value: float
    elapsed_ms: float
    note: str


def verify_gpu_computation() -> GpuVerificationResult:
    """
    Execute an actual tensor computation (416x416 Conv2d + synchronization) on CUDA
    when available, or fall back cleanly to CPU without falsely claiming GPU execution.
    """
    env = probe_compute_environment()
    if not env.torch_installed:
        return GpuVerificationResult(
            device_used="none",
            cuda_verified=False,
            amp_fp16_used=False,
            output_shape=(),
            mean_value=0.0,
            elapsed_ms=0.0,
            note="PyTorch is not installed; no tensor computation executed.",
        )

    import torch  # type: ignore[import-not-found]

    device = "cuda:0" if env.cuda_available else "cpu"
    t0 = time.perf_counter()
    x = torch.randn((2, 3, 416, 416), device=device, dtype=torch.float32)
    conv = torch.nn.Conv2d(3, 16, kernel_size=3, stride=2, padding=1).to(device)

    if env.cuda_available:
        with torch.amp.autocast("cuda", dtype=torch.float16):
            y = conv(x)
            mean_val = float(y.mean().item())
        torch.cuda.synchronize()
    else:
        y = conv(x)
        mean_val = float(y.mean().item())

    elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)
    return GpuVerificationResult(
        device_used=device,
        cuda_verified=env.cuda_available,
        amp_fp16_used=env.cuda_available,
        output_shape=tuple(int(d) for d in y.shape),
        mean_value=round(mean_val, 6),
        elapsed_ms=elapsed_ms,
        note=(
            f"Verified CUDA tensor execution on {env.device_name}."
            if env.cuda_available
            else "CUDA unavailable; executed CPU fallback tensor verification."
        ),
    )

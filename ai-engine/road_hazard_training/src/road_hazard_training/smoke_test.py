"""Controlled Phase 5.4 training-pipeline smoke test (NOT model training)."""

from __future__ import annotations

import json
import shutil
import tempfile
from dataclasses import asdict, dataclass
from pathlib import Path

from PIL import Image

from .checkpoints import CheckpointManager, ExperimentLogger, write_reproducibility_metadata
from .config import build_default_experiment_config, save_experiment_config
from .export_prep import write_export_preparation
from .hardware import probe_compute_environment, verify_gpu_computation
from .readiness import evaluate_dataset_readiness, save_readiness_report


@dataclass(frozen=True)
class SmokeTestReport:
    readiness_checked: bool
    ready_for_six_class_training: bool
    approved_images_loaded: int
    approved_boxes_loaded: int
    excluded_unapproved_sources: tuple[str, ...]
    config_sha256: str
    device_used: str
    cuda_verified: bool
    tensor_output_shape: tuple[int, ...]
    checkpoint_logged: bool
    metrics_logged: bool
    cleaned_up: bool
    model_training_executed: bool
    note: str


def run_pipeline_smoke_test(
    data_root: Path,
    *,
    cleanup: bool = True,
) -> SmokeTestReport:
    """
    Execute a controlled end-to-end training-pipeline smoke test using ONLY
    the existing approved dataset in `data_root`.

    Does NOT perform six-class model training or report accuracy/mAP metrics.
    """
    readiness = evaluate_dataset_readiness(data_root)
    if not readiness.ready_for_pipeline_smoke_test:
        raise RuntimeError(
            f"Dataset not ready for smoke test: {'; '.join(readiness.blockers)}"
        )

    ingestion_path = data_root / "manifests" / "ingestion_manifest.json"
    ingestion = json.loads(ingestion_path.read_text(encoding="utf-8"))
    approved_set = set(readiness.approved_sources)
    accepted_records = [
        r
        for r in ingestion.get("records", [])
        if r.get("quality_status") == "accepted"
        and r.get("source_dataset") in approved_set
        and r.get("processed_path")
    ]

    loaded_images = 0
    loaded_boxes = 0
    sample_tensor_shape: tuple[int, ...] = ()

    env = probe_compute_environment()
    cfg = build_default_experiment_config(data_root, env)

    first_rgb_array = None
    for rec in accepted_records:
        img_path = data_root / "processed" / rec["processed_path"]
        ann_path = data_root / "annotations" / f"{rec['image_id']}.txt"
        with Image.open(img_path) as img:
            img.verify()
        if first_rgb_array is None:
            with Image.open(img_path) as img:
                first_rgb_array = img.convert("RGB").resize(
                    (cfg.model.input_width, cfg.model.input_height)
                )
        loaded_images += 1
        if ann_path.exists():
            lines = [ln for ln in ann_path.read_text(encoding="utf-8").splitlines() if ln.strip()]
            loaded_boxes += len(lines)

    gpu_check = verify_gpu_computation()
    sample_tensor_shape = gpu_check.output_shape

    # Run a real forward pass on the first approved image resized to 416x416 if torch is available
    if env.torch_installed and first_rgb_array is not None:
        import numpy as np
        import torch  # type: ignore[import-not-found]

        arr = np.asarray(first_rgb_array, dtype=np.float32)  # HWC
        chw = np.transpose(arr[:, :, ::-1].copy(), (2, 0, 1))  # BGR CHW
        tensor = torch.from_numpy(chw).unsqueeze(0).to(env.recommended_device)
        conv = torch.nn.Conv2d(3, 16, kernel_size=3, stride=2, padding=1).to(
            env.recommended_device
        )
        if env.cuda_available:
            with torch.amp.autocast("cuda", dtype=torch.float16):
                out = conv(tensor)
            torch.cuda.synchronize()
        else:
            out = conv(tensor)
        sample_tensor_shape = tuple(int(d) for d in out.shape)

    tmp_dir = Path(tempfile.mkdtemp(prefix="visionaid_phase54_smoke_"))
    try:
        save_readiness_report(readiness, tmp_dir / "dataset_readiness.json")
        save_experiment_config(cfg, tmp_dir / "yolox_tiny_config.yaml")
        write_reproducibility_metadata(
            tmp_dir,
            cfg,
            env,
            git_commit="phase-5.4-smoke",
            dataset_manifest_sha256=None,
            training_executed=False,
        )
        write_export_preparation(cfg, tmp_dir / "export_prep")

        ckpt = CheckpointManager(tmp_dir)
        ckpt_rec = ckpt.register_checkpoint(
            0, 0.0, {"smokeTestOnly": True, "imagesLoaded": loaded_images}
        )
        logger = ExperimentLogger(tmp_dir)
        logger.log_event(
            "smoke_test_completed",
            {
                "imagesLoaded": loaded_images,
                "boxesLoaded": loaded_boxes,
                "deviceUsed": gpu_check.device_used,
                "cudaVerified": gpu_check.cuda_verified,
            },
        )
        ckpt_logged = bool(ckpt_rec.get("epoch") == 0)
        metrics_logged = logger.log_path.exists()
    finally:
        if cleanup:
            shutil.rmtree(tmp_dir, ignore_errors=True)
        cleaned_up = not tmp_dir.exists() if cleanup else False

    return SmokeTestReport(
        readiness_checked=True,
        ready_for_six_class_training=readiness.ready_for_six_class_training,
        approved_images_loaded=loaded_images,
        approved_boxes_loaded=loaded_boxes,
        excluded_unapproved_sources=readiness.excluded_unapproved_sources,
        config_sha256=cfg.config_sha256(),
        device_used=gpu_check.device_used,
        cuda_verified=gpu_check.cuda_verified,
        tensor_output_shape=sample_tensor_shape,
        checkpoint_logged=ckpt_logged,
        metrics_logged=metrics_logged,
        cleaned_up=cleaned_up,
        model_training_executed=False,
        note="Controlled pipeline smoke test completed. NOT six-class model training.",
    )


def smoke_report_to_json(report: SmokeTestReport) -> str:
    return json.dumps(asdict(report), indent=2)

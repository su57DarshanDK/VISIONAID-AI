"""Tests for Phase 5.3 YOLOX-Tiny training infrastructure, readiness gating, and evaluation."""

from __future__ import annotations

import json
from dataclasses import replace
from pathlib import Path

import pytest

from road_hazard_training.checkpoints import (
    CheckpointManager,
    ExperimentLogger,
    write_reproducibility_metadata,
)
from road_hazard_training.cli import main as cli_main
from road_hazard_training.config import build_default_experiment_config, save_experiment_config
from road_hazard_training.evaluation import DetectionBox, compute_iou, evaluate_predictions
from road_hazard_training.export_prep import build_model_manifest_template, write_export_preparation
from road_hazard_training.hardware import (
    ComputeEnvironment,
    probe_compute_environment,
    verify_gpu_computation,
)
from road_hazard_training.readiness import HAZARD_CLASSES, evaluate_dataset_readiness
from road_hazard_training.smoke_test import run_pipeline_smoke_test


def _repo_data_root() -> Path:
    return Path(__file__).resolve().parents[3] / "data" / "road-hazards"


def test_real_dataset_readiness_excludes_unapproved_and_blocks_six_class_training() -> None:
    report = evaluate_dataset_readiness(_repo_data_root())
    assert report.total_accepted_images == 39
    assert report.objects_per_class["broken_footpath"] == 48
    assert report.objects_per_class["pothole"] == 0
    assert "rdd2022_india" in report.excluded_unapproved_sources
    assert "indian_footpath_zenodo_15414238" in report.approved_sources
    assert report.ready_for_six_class_training is False
    assert report.ready_for_pipeline_smoke_test is True
    assert report.manual_privacy_review_required is True
    assert report.images_actually_reviewed == 0
    assert report.images_pending_review == 39
    assert report.images_requiring_redaction == 0
    assert report.images_with_corrected_annotations == 0
    assert len(report.missing_classes) == 5


def test_experiment_config_validation_and_yaml_save(tmp_path: Path) -> None:
    env = probe_compute_environment()
    cfg = build_default_experiment_config(_repo_data_root(), env)
    assert cfg.model.num_classes == 6
    assert cfg.dataset.class_names == HAZARD_CLASSES
    assert cfg.config_sha256() == build_default_experiment_config(_repo_data_root(), env).config_sha256()

    out_yaml = tmp_path / "cfg.yaml"
    save_experiment_config(cfg, out_yaml)
    assert out_yaml.exists()

    bad_cfg = replace(cfg, dataset=replace(cfg.dataset, class_names=("door",)))
    with pytest.raises(ValueError, match="locked 6-class taxonomy"):
        bad_cfg.validate()


def test_checkpoint_logger_reproducibility_and_export_prep(tmp_path: Path) -> None:
    env = ComputeEnvironment(
        python_version="3.12.10",
        os_platform="Windows 11",
        torch_installed=False,
        torch_version=None,
        cuda_available=False,
        cuda_version=None,
        device_name=None,
        vram_mb=None,
        amp_fp16_supported=False,
        recommended_device="cpu",
        recommended_batch_size=4,
        notes=("CPU fallback test",),
    )
    cfg = build_default_experiment_config(tmp_path, env)

    ckpt = CheckpointManager(tmp_path / "run1")
    r1 = ckpt.register_checkpoint(1, 0.25, {"note": "ep1"})
    r2 = ckpt.register_checkpoint(2, 0.40, {"note": "ep2"})
    assert r1["isBest"] is True
    assert r2["isBest"] is True

    logger = ExperimentLogger(tmp_path / "run1")
    logger.log_event("epoch_end", {"epoch": 1, "loss": 1.23})
    assert logger.log_path.exists()

    repro = write_reproducibility_metadata(
        tmp_path / "run1", cfg, env, git_commit="abc123", dataset_manifest_sha256="deadbeef"
    )
    assert json.loads(repro.read_text(encoding="utf-8"))["trainingExecuted"] is False

    manifest_tpl = build_model_manifest_template(cfg)
    assert manifest_tpl["status"] == "NOT_TRAINED_TEMPLATE"
    assert manifest_tpl["output"]["classOrder"] == list(HAZARD_CLASSES)
    written_tpl = write_export_preparation(cfg, tmp_path / "export")
    assert written_tpl.exists()


def test_evaluation_metrics_confusion_matrix_and_empty_refusal() -> None:
    empty_rep = evaluate_predictions([], [])
    assert empty_rep.valid_evaluation is False
    assert empty_rep.image_count == 0

    gt = [[DetectionBox(3, 10, 10, 50, 50), DetectionBox(0, 100, 100, 140, 140)]]
    pred = [[DetectionBox(3, 10, 10, 50, 50, confidence=0.95)]]
    assert compute_iou(gt[0][0], pred[0][0]) == pytest.approx(1.0)

    rep = evaluate_predictions(gt, pred)
    assert rep.valid_evaluation is True
    assert rep.per_class[3].true_positives_50 == 1
    assert rep.per_class[3].precision_50 == pytest.approx(1.0)
    assert rep.per_class[0].false_negatives_50 == 1
    assert rep.mAP50 == pytest.approx(0.5)


def test_cli_prepare_all_runs_cleanly(tmp_path: Path) -> None:
    rc = cli_main(
        [
            "--data-root",
            str(_repo_data_root()),
            "--work-dir",
            str(tmp_path / "prep"),
            "prepare-all",
        ]
    )
    assert rc == 0
    assert (tmp_path / "prep" / "dataset_readiness.json").exists()
    assert (tmp_path / "prep" / "yolox_tiny_config.yaml").exists()
    assert (tmp_path / "prep" / "reproducibility.json").exists()
    assert (tmp_path / "prep" / "export_prep" / "road_hazard_yolox_tiny.template.json").exists()


def test_verify_gpu_computation_and_cpu_fallback(monkeypatch: pytest.MonkeyPatch) -> None:
    res = verify_gpu_computation()
    env = probe_compute_environment()
    if env.torch_installed and env.cuda_available:
        assert res.cuda_verified is True
        assert res.device_used == "cuda:0"
        assert res.output_shape == (2, 16, 208, 208)
    elif env.torch_installed:
        assert res.cuda_verified is False
        assert res.device_used == "cpu"
    else:
        assert res.cuda_verified is False
        assert res.device_used == "none"

    # Explicit CPU fallback check even on GPU host
    cpu_env = ComputeEnvironment(
        python_version="3.12.10",
        os_platform="Windows 11",
        torch_installed=False,
        torch_version=None,
        cuda_available=False,
        cuda_version=None,
        device_name=None,
        vram_mb=None,
        amp_fp16_supported=False,
        recommended_device="cpu",
        recommended_batch_size=4,
        notes=("CPU fallback",),
    )
    monkeypatch.setattr("road_hazard_training.hardware.probe_compute_environment", lambda: cpu_env)
    fallback_res = verify_gpu_computation()
    assert fallback_res.cuda_verified is False
    assert fallback_res.device_used == "none"


def test_controlled_pipeline_smoke_test_on_approved_footpath_data() -> None:
    smoke = run_pipeline_smoke_test(_repo_data_root(), cleanup=True)
    assert smoke.readiness_checked is True
    assert smoke.ready_for_six_class_training is False
    assert smoke.approved_images_loaded == 39
    assert smoke.approved_boxes_loaded == 48
    assert "rdd2022_india" in smoke.excluded_unapproved_sources
    assert smoke.checkpoint_logged is True
    assert smoke.metrics_logged is True
    assert smoke.cleaned_up is True
    assert smoke.model_training_executed is False

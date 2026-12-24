"""Checkpoint management, JSONL experiment logging, and reproducibility metadata."""

from __future__ import annotations

import json
from dataclasses import asdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .config import ExperimentConfig
from .hardware import ComputeEnvironment


class CheckpointManager:
    """Manages local training checkpoints without committing weights to Git."""

    def __init__(self, run_dir: Path) -> None:
        self.run_dir = run_dir
        self.checkpoints_dir = run_dir / "checkpoints"
        self.checkpoints_dir.mkdir(parents=True, exist_ok=True)
        self.best_metric: float | None = None
        self.best_checkpoint_path: Path | None = None

    def register_checkpoint(
        self,
        epoch: int,
        metric_value: float,
        metadata: dict[str, Any],
    ) -> dict[str, Any]:
        ckpt_meta_path = self.checkpoints_dir / f"epoch_{epoch:03d}.meta.json"
        is_best = self.best_metric is None or metric_value > self.best_metric
        if is_best:
            self.best_metric = metric_value
            self.best_checkpoint_path = ckpt_meta_path

        record = {
            "epoch": epoch,
            "metricValue": metric_value,
            "isBest": is_best,
            "recordedAtUtc": datetime.now(timezone.utc).isoformat(),
            **metadata,
        }
        ckpt_meta_path.write_text(json.dumps(record, indent=2) + "\n", encoding="utf-8")
        return record


class ExperimentLogger:
    """Appends structured JSONL training/validation metrics to local run logs."""

    def __init__(self, run_dir: Path) -> None:
        self.run_dir = run_dir
        self.run_dir.mkdir(parents=True, exist_ok=True)
        self.log_path = self.run_dir / "metrics.jsonl"

    def log_event(self, event_type: str, payload: dict[str, Any]) -> None:
        entry = {
            "timestampUtc": datetime.now(timezone.utc).isoformat(),
            "event": event_type,
            **payload,
        }
        with self.log_path.open("a", encoding="utf-8") as handle:
            handle.write(json.dumps(entry) + "\n")


def write_reproducibility_metadata(
    run_dir: Path,
    cfg: ExperimentConfig,
    compute_env: ComputeEnvironment,
    *,
    git_commit: str,
    dataset_manifest_sha256: str | None,
    training_executed: bool = False,
) -> Path:
    run_dir.mkdir(parents=True, exist_ok=True)
    out_path = run_dir / "reproducibility.json"
    payload = {
        "schemaVersion": "1.0.0",
        "experimentName": cfg.experiment_name,
        "configSha256": cfg.config_sha256(),
        "seed": cfg.training.seed,
        "gitCommit": git_commit,
        "datasetManifestSha256": dataset_manifest_sha256,
        "computeEnvironment": asdict(compute_env),
        "trainingExecuted": training_executed,
        "createdAtUtc": datetime.now(timezone.utc).isoformat(),
    }
    out_path.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    return out_path

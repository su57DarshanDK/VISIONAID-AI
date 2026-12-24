"""YOLOX-Tiny 6-class training, validation, and export configuration."""

from __future__ import annotations

import hashlib
import json
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any

import yaml

from .hardware import ComputeEnvironment
from .readiness import HAZARD_CLASSES


@dataclass(frozen=True)
class DatasetConfig:
    data_root: str
    num_classes: int = 6
    class_names: tuple[str, ...] = HAZARD_CLASSES
    approved_only: bool = True
    exclude_unverified_licenses: bool = True


@dataclass(frozen=True)
class YoloxTinyModelConfig:
    architecture: str = "yolox-tiny"
    license: str = "Apache-2.0"
    depth_multiplier: float = 0.33
    width_multiplier: float = 0.375
    input_width: int = 416
    input_height: int = 416
    color_order: str = "BGR"
    value_range: tuple[int, int] = (0, 255)
    letterbox_pad_value: int = 114
    strides: tuple[int, ...] = (8, 16, 32)
    num_classes: int = 6
    total_predictions: int = 3549  # (52^2 + 26^2 + 13^2)


@dataclass(frozen=True)
class TrainingConfig:
    seed: int = 42
    epochs: int = 100
    warmup_epochs: int = 5
    no_aug_epochs: int = 15
    batch_size: int = 16
    learning_rate_per_img: float = 0.01 / 64.0
    weight_decay: float = 5e-4
    momentum: float = 0.9
    amp_fp16: bool = True
    device: str = "cuda:0"
    num_workers: int = 4


@dataclass(frozen=True)
class ValidationConfig:
    interval_epochs: int = 5
    confidence_threshold: float = 0.25
    nms_iou_threshold: float = 0.45
    max_detections: int = 100
    require_independent_val_split: bool = True


@dataclass(frozen=True)
class ExportConfig:
    onnx_opset: int = 17
    input_name: str = "images"
    output_name: str = "output"
    dynamic_batch: bool = False
    target_manifest_filename: str = "road_hazard_yolox_tiny.template.json"


@dataclass(frozen=True)
class ExperimentConfig:
    schema_version: str
    experiment_name: str
    dataset: DatasetConfig
    model: YoloxTinyModelConfig
    training: TrainingConfig
    validation: ValidationConfig
    export: ExportConfig

    def validate(self) -> None:
        if self.dataset.class_names != HAZARD_CLASSES:
            raise ValueError("Dataset class_names must match locked 6-class taxonomy order.")
        if self.model.num_classes != 6 or self.dataset.num_classes != 6:
            raise ValueError("num_classes must be 6.")
        if not self.dataset.approved_only or not self.dataset.exclude_unverified_licenses:
            raise ValueError("Training config must enforce approved_only and exclude_unverified_licenses.")
        if self.model.input_width != 416 or self.model.input_height != 416:
            raise ValueError("Default YOLOX-Tiny baseline expects 416x416 input.")
        if self.training.batch_size <= 0 or self.training.epochs <= 0:
            raise ValueError("batch_size and epochs must be positive.")

    def config_sha256(self) -> str:
        serialized = json.dumps(asdict(self), sort_keys=True).encode("utf-8")
        return hashlib.sha256(serialized).hexdigest()


def build_default_experiment_config(
    data_root: Path,
    compute_env: ComputeEnvironment,
    *,
    experiment_name: str = "yolox_tiny_indian_road_hazards_v1",
) -> ExperimentConfig:
    cfg = ExperimentConfig(
        schema_version="1.0.0",
        experiment_name=experiment_name,
        dataset=DatasetConfig(data_root=data_root.as_posix()),
        model=YoloxTinyModelConfig(),
        training=TrainingConfig(
            batch_size=compute_env.recommended_batch_size,
            amp_fp16=compute_env.amp_fp16_supported,
            device=compute_env.recommended_device,
        ),
        validation=ValidationConfig(),
        export=ExportConfig(),
    )
    cfg.validate()
    return cfg


def save_experiment_config(cfg: ExperimentConfig, yaml_path: Path) -> None:
    cfg.validate()
    yaml_path.parent.mkdir(parents=True, exist_ok=True)
    payload: dict[str, Any] = asdict(cfg)
    payload["configSha256"] = cfg.config_sha256()
    yaml_path.write_text(yaml.safe_dump(payload, sort_keys=False), encoding="utf-8")

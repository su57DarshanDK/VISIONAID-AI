"""ONNX export metadata & model manifest template preparation (no trained weights claimed)."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from .config import ExperimentConfig
from .readiness import HAZARD_CLASSES


def build_model_manifest_template(cfg: ExperimentConfig) -> dict[str, Any]:
    """
    Generate a manifest template matching `models/manifests/` schema without
    modifying `yolox_nano.json` or claiming a trained binary exists.
    """
    return {
        "schemaVersion": "0.2.0",
        "id": "road-hazard-yolox-tiny-onnx",
        "name": "YOLOX-Tiny (Indian Road Hazards — 6 Classes)",
        "version": "0.0.0-untrained-template",
        "license": cfg.model.license,
        "status": "NOT_TRAINED_TEMPLATE",
        "sha256": None,
        "sizeBytes": None,
        "runtime": "onnxruntime-web (wasm, single-threaded)",
        "input": {
            "name": cfg.export.input_name,
            "shape": [1, 3, cfg.model.input_height, cfg.model.input_width],
            "dtype": "float32",
            "colorOrder": cfg.model.color_order,
            "valueRange": list(cfg.model.value_range),
            "letterboxPadValue": cfg.model.letterbox_pad_value,
        },
        "output": {
            "name": cfg.export.output_name,
            "shape": [1, cfg.model.total_predictions, 5 + cfg.model.num_classes],
            "dtype": "float32",
            "strides": list(cfg.model.strides),
            "classes": cfg.model.num_classes,
            "classOrder": list(HAZARD_CLASSES),
        },
    }


def write_export_preparation(cfg: ExperimentConfig, output_dir: Path) -> Path:
    output_dir.mkdir(parents=True, exist_ok=True)
    out_path = output_dir / cfg.export.target_manifest_filename
    out_path.write_text(
        json.dumps(build_model_manifest_template(cfg), indent=2) + "\n",
        encoding="utf-8",
    )
    return out_path

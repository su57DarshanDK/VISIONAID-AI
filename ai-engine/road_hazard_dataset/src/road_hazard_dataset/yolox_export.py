"""YOLOX-compatible dataset export (configuration, class names, split paths, reproducibility manifest)."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import yaml

from .constants import HAZARD_CLASSES
from .splitting import SplitBundle


def export_yolox_dataset(
    bundle: SplitBundle,
    processed_dir: Path,
    annotations_dir: Path,
    export_dir: Path,
    *,
    target_model: str = "yolox-tiny",
    input_size: tuple[int, int] = (416, 416),
) -> dict[str, Path]:
    """
    Generate YOLOX-compatible dataset configuration, class names, split path lists,
    and reproducibility manifest without modifying COCO-80 models or training a model.
    """
    export_dir.mkdir(parents=True, exist_ok=True)

    classes_path = export_dir / "classes.txt"
    classes_path.write_text("\n".join(HAZARD_CLASSES) + "\n", encoding="utf-8")

    written: dict[str, Path] = {"classes": classes_path}

    split_records = {
        "train": bundle.train,
        "val": bundle.val,
        "test": bundle.test,
        "pedestrian_test": bundle.pedestrian_test,
    }

    for split_name, records in split_records.items():
        list_path = export_dir / f"{split_name}_images.txt"
        image_lines = [
            (processed_dir / rec.processed_path).as_posix()
            for rec in records
            if rec.processed_path is not None
        ]
        list_path.write_text(
            ("\n".join(image_lines) + "\n") if image_lines else "",
            encoding="utf-8",
        )
        written[f"{split_name}_images"] = list_path

    config_payload: dict[str, Any] = {
        "schemaVersion": "1.0.0",
        "project": "VISIONAID AI — Phase 5 Indian Road Hazard Detection",
        "targetModel": target_model,
        "inputSize": list(input_size),
        "numClasses": len(HAZARD_CLASSES),
        "classNames": list(HAZARD_CLASSES),
        "paths": {
            "processedImagesRoot": processed_dir.as_posix(),
            "annotationsRoot": annotations_dir.as_posix(),
            "trainImagesList": written["train_images"].as_posix(),
            "valImagesList": written["val_images"].as_posix(),
            "testImagesList": written["test_images"].as_posix(),
            "pedestrianTestImagesList": written["pedestrian_test_images"].as_posix(),
            "classesFile": classes_path.as_posix(),
        },
        "splitSeed": bundle.seed,
        "splitRatios": list(bundle.ratios),
    }

    yaml_path = export_dir / "dataset_config.yaml"
    yaml_path.write_text(yaml.safe_dump(config_payload, sort_keys=False), encoding="utf-8")
    written["dataset_config"] = yaml_path

    repro_path = export_dir / "reproducibility_manifest.json"
    repro_payload = {
        "schemaVersion": "1.0.0",
        "targetModel": target_model,
        "classOrder": list(HAZARD_CLASSES),
        "splitSeed": bundle.seed,
        "splitRatios": list(bundle.ratios),
        "counts": {
            "train": len(bundle.train),
            "val": len(bundle.val),
            "test": len(bundle.test),
            "pedestrianTest": len(bundle.pedestrian_test),
            "flaggedUngrouped": len(bundle.flagged_ungrouped),
        },
        "leakageCheckPassed": bundle.leakage_report.passed,
        "trainingExecuted": False,
    }
    repro_path.write_text(json.dumps(repro_payload, indent=2), encoding="utf-8")
    written["reproducibility_manifest"] = repro_path

    return written

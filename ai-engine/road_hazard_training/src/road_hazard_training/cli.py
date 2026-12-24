"""CLI entrypoint for Phase 5.3 road-hazard training preparation."""

from __future__ import annotations

import argparse
import json
from dataclasses import asdict
from pathlib import Path

from .checkpoints import write_reproducibility_metadata
from .config import build_default_experiment_config, save_experiment_config
from .export_prep import write_export_preparation
from .hardware import probe_compute_environment, verify_gpu_computation
from .readiness import evaluate_dataset_readiness, save_readiness_report
from .smoke_test import run_pipeline_smoke_test


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="road-hazard-training",
        description="VISIONAID AI Phase 5.3 YOLOX-Tiny Training Preparation CLI",
    )
    parser.add_argument("--data-root", type=Path, default=Path("data/road-hazards"))
    parser.add_argument("--work-dir", type=Path, default=Path("ai-engine/road_hazard_training/runs/baseline_prep"))
    sub = parser.add_subparsers(dest="command", required=True)

    sub.add_parser("readiness", help="Audit dataset readiness and enforce training gates")
    sub.add_parser("probe-gpu", help="Inspect PyTorch, CUDA, VRAM, and CPU fallback")
    sub.add_parser("verify-gpu", help="Execute actual CUDA/CPU tensor verification")
    sub.add_parser("smoke-test", help="Run controlled pipeline smoke test on approved data")
    sub.add_parser("prepare-all", help="Generate readiness report, training config, reproducibility, and export template")

    args = parser.parse_args(argv)

    if args.command == "readiness":
        rep = evaluate_dataset_readiness(args.data_root)
        print(json.dumps(asdict(rep), indent=2))
        return 0

    if args.command == "probe-gpu":
        env = probe_compute_environment()
        print(json.dumps(asdict(env), indent=2))
        return 0

    if args.command == "verify-gpu":
        res = verify_gpu_computation()
        print(json.dumps(asdict(res), indent=2))
        return 0

    if args.command == "smoke-test":
        smoke = run_pipeline_smoke_test(args.data_root, cleanup=True)
        print(json.dumps(asdict(smoke), indent=2))
        return 0

    if args.command == "prepare-all":
        rep = evaluate_dataset_readiness(args.data_root)
        env = probe_compute_environment()
        cfg = build_default_experiment_config(args.data_root, env)
        save_readiness_report(rep, args.work_dir / "dataset_readiness.json")
        save_experiment_config(cfg, args.work_dir / "yolox_tiny_config.yaml")
        write_reproducibility_metadata(
            args.work_dir,
            cfg,
            env,
            git_commit="local-prep",
            dataset_manifest_sha256=None,
            training_executed=False,
        )
        manifest_path = write_export_preparation(cfg, args.work_dir / "export_prep")
        print(
            json.dumps(
                {
                    "readyForSixClassTraining": rep.ready_for_six_class_training,
                    "readyForPipelineSmokeTest": rep.ready_for_pipeline_smoke_test,
                    "recommendedDevice": env.recommended_device,
                    "exportTemplate": manifest_path.as_posix(),
                },
                indent=2,
            )
        )
        return 0

    return 1


if __name__ == "__main__":
    raise SystemExit(main())

# Phase 5.4 — RTX 4060 GPU Development Environment & Smoke Test

> **Deployment Boundary:** This setup configures **development-side laptop GPU training only**. The VISIONAID AI smartphone application on iPhone 14 remains 100% on-device (`onnxruntime-web` WASM) and has **zero** dependency on CUDA, PyTorch, or a laptop server.

---

## 1. Isolated Environment Architecture

| Environment                              | Path                                   | Python    | Key Packages                                                                                                           | Purpose                                                |
| ---------------------------------------- | -------------------------------------- | --------- | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| **Dataset Environment** (untouched)      | `C:\VISIONAID-AI\.venv`                | `3.12.10` | `pillow`, `pyyaml`, `opencv-python-headless`, `numpy`, `pytest`                                                        | Dataset ingestion, privacy, splitting, YOLOX export    |
| **Training Environment** (new, isolated) | `ai-engine/road_hazard_training/.venv` | `3.12.10` | `torch==2.14.1+cu126`, `torchvision==0.29.1+cu126`, `pillow==13.0.0`, `pyyaml==6.0.5`, `numpy==2.5.5`, `pytest==9.2.0` | RTX 4060 CUDA training prep, verification, smoke tests |

### Reproducible Setup Commands (Windows 11)

```powershell
py -3.12 -m venv ai-engine/road_hazard_training/.venv
.\ai-engine\road_hazard_training\.venv\Scripts\python.exe -m pip install --upgrade pip
.\ai-engine\road_hazard_training\.venv\Scripts\python.exe -m pip install -r ai-engine/road_hazard_training/requirements-gpu.txt
```

---

## 2. Explicit Separation of Verification Milestones

1. **GPU Detected:** `NVIDIA GeForce RTX 4060 Laptop GPU` (`8188 MiB` total VRAM via `nvidia-smi`, driver `616.56`).
2. **CUDA Available:** `torch.cuda.is_available() == True`, `torch==2.14.1+cu126`, CUDA runtime `12.6`, `8187 MiB` reported by PyTorch (`7106 MiB` free).
3. **Actual GPU Computation Verified:** Allocated `(2, 3, 416, 416)` float32 tensor on `cuda:0`, executed `Conv2d` under `torch.amp.autocast('cuda', dtype=torch.float16)`, synchronized via `torch.cuda.synchronize()`, and retrieved output shape `(2, 16, 208, 208)`.
4. **Training Pipeline Initialized (Smoke Test):** Verified readiness gate, loaded `39` approved `CC BY 4.0` footpath images + `48` `broken_footpath` boxes (`rdd2022_india` excluded), ran `416×416` BGR tensor forward pass on `cuda:0`, and logged checkpoint + `metrics.jsonl` + `reproducibility.json` in a temporary directory with clean cleanup.
5. **Actual Model Training Completed:** **`False`** (`model_training_executed: false`).

---

## 3. Remaining Dataset Limitations & Next Steps

- `ready_for_six_class_training: false` — `5/6` classes (`pothole`, `open_drain`, `uncovered_manhole`, `road_debris`, `construction_obstacle`) have `0` approved annotations, only `2` scene groups exist (`< 3` for 3-way split), hard-negative count is `0`, and manual privacy review is required.
- **Next:** Acquire/verify multi-class Indian pedestrian annotations and hard negatives before launching actual YOLOX-Tiny training epochs.

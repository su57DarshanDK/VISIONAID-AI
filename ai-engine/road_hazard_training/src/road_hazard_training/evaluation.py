"""Detection evaluation metrics (Precision, Recall, mAP50, mAP50-95, confusion matrix)."""

from __future__ import annotations

import json
from dataclasses import asdict, dataclass
from pathlib import Path

from .readiness import HAZARD_CLASSES


@dataclass(frozen=True)
class DetectionBox:
    class_id: int
    x1: float
    y1: float
    x2: float
    y2: float
    confidence: float = 1.0


@dataclass(frozen=True)
class ClassEvaluationMetrics:
    class_id: int
    class_name: str
    ground_truth_count: int
    prediction_count: int
    true_positives_50: int
    false_positives_50: int
    false_negatives_50: int
    precision_50: float
    recall_50: float
    ap_50: float


@dataclass(frozen=True)
class EvaluationReport:
    schema_version: str
    image_count: int
    mAP50: float
    mAP50_95: float
    per_class: tuple[ClassEvaluationMetrics, ...]
    confusion_matrix: list[list[int]]  # (num_classes + 1) x (num_classes + 1), last index = background
    valid_evaluation: bool
    note: str


def compute_iou(a: DetectionBox, b: DetectionBox) -> float:
    inter_x1 = max(a.x1, b.x1)
    inter_y1 = max(a.y1, b.y1)
    inter_x2 = min(a.x2, b.x2)
    inter_y2 = min(a.y2, b.y2)
    inter_w = max(0.0, inter_x2 - inter_x1)
    inter_h = max(0.0, inter_y2 - inter_y1)
    inter_area = inter_w * inter_h
    if inter_area <= 0.0:
        return 0.0
    area_a = max(0.0, a.x2 - a.x1) * max(0.0, a.y2 - a.y1)
    area_b = max(0.0, b.x2 - b.x1) * max(0.0, b.y2 - b.y1)
    union = area_a + area_b - inter_area
    return inter_area / union if union > 0.0 else 0.0


def _compute_ap(recalls: list[float], precisions: list[float]) -> float:
    if not recalls:
        return 0.0
    mrec = [0.0] + recalls + [1.0]
    mpre = [0.0] + precisions + [0.0]
    for i in range(len(mpre) - 2, -1, -1):
        mpre[i] = max(mpre[i], mpre[i + 1])
    ap = 0.0
    for i in range(1, len(mrec)):
        if mrec[i] != mrec[i - 1]:
            ap += (mrec[i] - mrec[i - 1]) * mpre[i]
    return ap


def _evaluate_class_at_iou(
    gts_by_image: list[list[DetectionBox]],
    preds_by_image: list[list[DetectionBox]],
    class_id: int,
    iou_threshold: float,
) -> tuple[int, int, int, float]:
    all_preds: list[tuple[int, float, DetectionBox]] = []
    gt_by_img_cls: dict[int, list[DetectionBox]] = {}
    total_gt = 0

    for img_idx, (gts, preds) in enumerate(zip(gts_by_image, preds_by_image)):
        cls_gts = [g for g in gts if g.class_id == class_id]
        gt_by_img_cls[img_idx] = cls_gts
        total_gt += len(cls_gts)
        for p in preds:
            if p.class_id == class_id:
                all_preds.append((img_idx, p.confidence, p))

    all_preds.sort(key=lambda item: item[1], reverse=True)
    matched: dict[int, set[int]] = {idx: set() for idx in range(len(gts_by_image))}

    tps: list[int] = []
    fps: list[int] = []
    for img_idx, _conf, pred in all_preds:
        best_iou = 0.0
        best_gt_idx = -1
        for gt_idx, gt in enumerate(gt_by_img_cls[img_idx]):
            if gt_idx in matched[img_idx]:
                continue
            iou = compute_iou(pred, gt)
            if iou >= iou_threshold and iou > best_iou:
                best_iou = iou
                best_gt_idx = gt_idx
        if best_gt_idx >= 0:
            matched[img_idx].add(best_gt_idx)
            tps.append(1)
            fps.append(0)
        else:
            tps.append(0)
            fps.append(1)

    cum_tp = 0
    cum_fp = 0
    recalls: list[float] = []
    precisions: list[float] = []
    for tp, fp in zip(tps, fps):
        cum_tp += tp
        cum_fp += fp
        recalls.append(cum_tp / total_gt if total_gt > 0 else 0.0)
        precisions.append(cum_tp / (cum_tp + cum_fp))

    ap = _compute_ap(recalls, precisions)
    fn = max(0, total_gt - cum_tp)
    return cum_tp, cum_fp, fn, ap


def evaluate_predictions(
    gts_by_image: list[list[DetectionBox]],
    preds_by_image: list[list[DetectionBox]],
    *,
    num_classes: int = len(HAZARD_CLASSES),
) -> EvaluationReport:
    """
    Compute Precision, Recall, mAP50, mAP50-95, per-class metrics, and confusion matrix.
    Refuses to report valid evaluation if image_count == 0 or list lengths mismatch.
    """
    if len(gts_by_image) != len(preds_by_image):
        raise ValueError("gts_by_image and preds_by_image must have equal length.")

    if len(gts_by_image) == 0:
        return EvaluationReport(
            schema_version="1.0.0",
            image_count=0,
            mAP50=0.0,
            mAP50_95=0.0,
            per_class=(),
            confusion_matrix=[[0] * (num_classes + 1) for _ in range(num_classes + 1)],
            valid_evaluation=False,
            note="Evaluation refused: zero validation images provided.",
        )

    bg_idx = num_classes
    cm = [[0] * (num_classes + 1) for _ in range(num_classes + 1)]
    for gts, preds in zip(gts_by_image, preds_by_image):
        matched_gt: set[int] = set()
        for pred in sorted(preds, key=lambda p: p.confidence, reverse=True):
            best_iou = 0.0
            best_gt = -1
            for gi, gt in enumerate(gts):
                if gi in matched_gt:
                    continue
                iou = compute_iou(pred, gt)
                if iou >= 0.5 and iou > best_iou:
                    best_iou = iou
                    best_gt = gi
            if best_gt >= 0:
                matched_gt.add(best_gt)
                cm[gts[best_gt].class_id][pred.class_id] += 1
            else:
                cm[bg_idx][pred.class_id] += 1
        for gi, gt in enumerate(gts):
            if gi not in matched_gt:
                cm[gt.class_id][bg_idx] += 1

    iou_thresholds = [0.50 + 0.05 * i for i in range(10)]
    per_class_metrics: list[ClassEvaluationMetrics] = []
    ap50_present: list[float] = []
    ap50_95_present: list[float] = []

    for cid in range(num_classes):
        gt_cnt = sum(1 for gts in gts_by_image for g in gts if g.class_id == cid)
        pred_cnt = sum(1 for preds in preds_by_image for p in preds if p.class_id == cid)
        tp50, fp50, fn50, ap50 = _evaluate_class_at_iou(gts_by_image, preds_by_image, cid, 0.50)
        prec50 = tp50 / (tp50 + fp50) if (tp50 + fp50) > 0 else 0.0
        rec50 = tp50 / (tp50 + fn50) if (tp50 + fn50) > 0 else 0.0

        aps = [_evaluate_class_at_iou(gts_by_image, preds_by_image, cid, t)[3] for t in iou_thresholds]
        if gt_cnt > 0:
            ap50_present.append(ap50)
            ap50_95_present.append(sum(aps) / len(aps))

        per_class_metrics.append(
            ClassEvaluationMetrics(
                class_id=cid,
                class_name=HAZARD_CLASSES[cid],
                ground_truth_count=gt_cnt,
                prediction_count=pred_cnt,
                true_positives_50=tp50,
                false_positives_50=fp50,
                false_negatives_50=fn50,
                precision_50=round(prec50, 6),
                recall_50=round(rec50, 6),
                ap_50=round(ap50, 6),
            )
        )

    map50 = sum(ap50_present) / len(ap50_present) if ap50_present else 0.0
    map50_95 = sum(ap50_95_present) / len(ap50_95_present) if ap50_95_present else 0.0

    return EvaluationReport(
        schema_version="1.0.0",
        image_count=len(gts_by_image),
        mAP50=round(map50, 6),
        mAP50_95=round(map50_95, 6),
        per_class=tuple(per_class_metrics),
        confusion_matrix=cm,
        valid_evaluation=len(ap50_present) > 0,
        note="Computed across classes with ground-truth instances present.",
    )


def save_evaluation_report(report: EvaluationReport, output_path: Path) -> None:
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(json.dumps(asdict(report), indent=2) + "\n", encoding="utf-8")

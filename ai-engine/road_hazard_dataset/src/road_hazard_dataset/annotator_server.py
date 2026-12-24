"""Local-only development annotation & review HTTP server (127.0.0.1, zero external APIs)."""

from __future__ import annotations

import json
import urllib.parse
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

import cv2

from .annotations import parse_and_validate_yolo_label
from .constants import HARD_NEGATIVE_CATEGORIES, HAZARD_CLASSES
from .curation import compute_curation_dashboard
from .ingestion import IngestedImageRecord
from .privacy import PrivacyBox, anonymize_regions_to_copy
from .review import (
    load_review_decisions,
    load_review_progress,
    record_review_progress,
    save_review_decision,
    save_yolo_annotations_safe,
)

_ANNOTATOR_HTML = """<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>VISIONAID AI — Local Road Hazard Curation & Review UI (Dev Only)</title>
<style>
  body { font-family: system-ui, sans-serif; background: #0b1120; color: #e2e8f0; margin: 0; padding: 14px; }
  .layout { display: grid; grid-template-columns: minmax(480px, 1fr) 410px; gap: 16px; align-items: start; }
  @media (max-width: 1024px) { .layout { grid-template-columns: 1fr; } }
  .canvas-wrap { position: relative; overflow: hidden; border: 2px solid #38bdf8; border-radius: 8px; background: #020617; }
  canvas { display: block; width: 100%; cursor: crosshair; }
  .toolbar { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; margin-bottom: 8px; }
  .panel { background: #111827; border: 1px solid #1e293b; border-radius: 10px; padding: 14px; }
  .dash-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin-bottom: 10px; }
  .stat { background: #0f172a; border: 1px solid #1e293b; border-radius: 6px; padding: 6px 8px; font-size: 12px; }
  .stat b { display: block; font-size: 15px; color: #38bdf8; }
  button, select, input, textarea { padding: 7px 9px; border-radius: 6px; border: 1px solid #334155; background: #1e293b; color: #f8fafc; margin: 3px 0; font-size: 13px; }
  button { cursor: pointer; }
  button.primary { background: #06b6d4; color: #020617; font-weight: 700; border: none; }
  button.warn { background: #f59e0b; color: #020617; font-weight: 700; border: none; }
  button.danger { background: #e11d48; color: #fff; border: none; }
  button.active-mode { outline: 2px solid #22d3ee; background: #0e7490; }
  .box-item { display: flex; justify-content: space-between; align-items: center; gap: 6px; padding: 5px; border-bottom: 1px solid #1e293b; font-size: 12px; cursor: pointer; }
  .box-item.selected { background: #164e63; border-radius: 4px; }
  .row-inline { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
  hr { border: none; border-top: 1px solid #1e293b; margin: 10px 0; }
</style>
</head>
<body>
<h2 style="margin:0 0 10px 0;">VISIONAID AI — Road Hazard Dataset Curation & Review (127.0.0.1 Local Only)</h2>
<div class="layout">
  <div>
    <div class="toolbar">
      <button id="prevBtn">Prev</button>
      <select id="imgSelect" style="max-width:260px;"></select>
      <button id="nextBtn">Next</button>
      <button id="nextPendingBtn">Next Pending</button>
      <button id="resumeBtn">Resume Last</button>
      <button id="zoomInBtn">Zoom +</button>
      <button id="zoomOutBtn">Zoom -</button>
      <button id="zoomResetBtn">Reset View</button>
      <button id="modeBoxBtn" class="active-mode">Draw Box</button>
      <button id="modePanBtn">Pan</button>
      <button id="modeRedactBtn">Redact Region</button>
      <span id="zoomLabel" style="font-size:12px;color:#94a3b8;">100%</span>
    </div>
    <div class="canvas-wrap">
      <canvas id="cv" width="900" height="620"></canvas>
    </div>
    <p id="meta" style="font-size:13px;color:#94a3b8;margin-top:6px;"></p>
  </div>
  <div class="panel">
    <div class="dash-grid" id="dashboardGrid">
      <div class="stat">Total<b id="dTotal">0</b></div>
      <div class="stat">Reviewed<b id="dReviewed">0</b></div>
      <div class="stat">Pending<b id="dPending">0</b></div>
      <div class="stat">Privacy Clr<b id="dPrivClr">0</b></div>
      <div class="stat">Redaction<b id="dRedact">0</b></div>
      <div class="stat">Hard Neg<b id="dHardNeg">0</b></div>
    </div>
    <div class="row-inline">
      <label>Draw Class:
        <select id="clsSelect"></select>
      </label>
      <label>Selected Class:
        <select id="selClsSelect"></select>
      </label>
    </div>
    <div id="boxList" style="max-height:170px;overflow-y:auto;"></div>
    <button class="primary" id="saveAnnBtn" style="width:100%;">Save Validated YOLO Annotations</button>
    <hr/>
    <label>Annotation Review:
      <select id="annRevSelect">
        <option value="pending">pending</option>
        <option value="reviewed">reviewed</option>
        <option value="approved">approved</option>
        <option value="ambiguous_ignore">ambiguous_ignore</option>
        <option value="rejected">rejected</option>
      </select>
    </label><br/>
    <label>Privacy Review:
      <select id="privRevSelect">
        <option value="pending">pending</option>
        <option value="cleared">cleared</option>
        <option value="requires_redaction">requires_redaction</option>
        <option value="rejected">rejected</option>
        <option value="cleared_no_pii">cleared_no_pii</option>
        <option value="cleared_anonymized">cleared_anonymized</option>
        <option value="pii_flagged_hold">pii_flagged_hold</option>
      </select>
    </label><br/>
    <input id="redactedPathInput" placeholder="Redacted copy path (e.g. staging/anonymized/...)" style="width:94%;" /><br/>
    <label><input type="checkbox" id="hardNegChk" /> Hard Negative</label>
    <select id="hardNegCat"></select><br/>
    <input id="hardNegReason" placeholder="Hard-negative reason (e.g. wet asphalt reflection)" style="width:94%;" /><br/>
    <textarea id="revNote" rows="2" placeholder="Reviewer notes (quality, edge cases, occlusion)" style="width:94%;"></textarea><br/>
    <button class="primary" id="saveRevBtn" style="width:100%;">Save Review Decision</button>
    <p id="statusMsg" style="font-size:13px;color:#38bdf8;min-height:18px;"></p>
  </div>
</div>
<script>
const CLASSES = __CLASSES_JSON__;
const HARD_NEGS = __HARD_NEGS_JSON__;
let items = [], idx = 0, boxes = [], selectedBox = -1;
let imgObj = new Image(), drawing = false, panning = false, startPt = null, panStart = null;
let zoom = 1.0, panX = 0, panY = 0, mode = 'box';
let progressState = {};
const cv = document.getElementById('cv'), ctx = cv.getContext('2d');
const clsSel = document.getElementById('clsSelect');
const selClsSel = document.getElementById('selClsSelect');
CLASSES.forEach((c, i) => {
  clsSel.add(new Option(`${i}: ${c}`, i));
  selClsSel.add(new Option(`${i}: ${c}`, i));
});
HARD_NEGS.forEach((c) => document.getElementById('hardNegCat').add(new Option(c, c)));

function setMode(next) {
  mode = next;
  document.getElementById('modeBoxBtn').classList.toggle('active-mode', mode === 'box');
  document.getElementById('modePanBtn').classList.toggle('active-mode', mode === 'pan');
  document.getElementById('modeRedactBtn').classList.toggle('active-mode', mode === 'redact');
  cv.style.cursor = mode === 'pan' ? 'grab' : 'crosshair';
}
document.getElementById('modeBoxBtn').onclick = () => setMode('box');
document.getElementById('modePanBtn').onclick = () => setMode('pan');
document.getElementById('modeRedactBtn').onclick = () => setMode('redact');

function resetView() {
  zoom = 1.0; panX = 0; panY = 0;
  document.getElementById('zoomLabel').textContent = '100%';
  redraw();
}
document.getElementById('zoomInBtn').onclick = () => { zoom = Math.min(6.0, zoom * 1.25); document.getElementById('zoomLabel').textContent = `${Math.round(zoom*100)}%`; redraw(); };
document.getElementById('zoomOutBtn').onclick = () => { zoom = Math.max(0.5, zoom / 1.25); document.getElementById('zoomLabel').textContent = `${Math.round(zoom*100)}%`; redraw(); };
document.getElementById('zoomResetBtn').onclick = resetView;

function screenToNorm(clientX, clientY) {
  const r = cv.getBoundingClientRect();
  const sx = (clientX - r.left) * (cv.width / r.width);
  const sy = (clientY - r.top) * (cv.height / r.height);
  const ix = (sx - panX) / (cv.width * zoom);
  const iy = (sy - panY) / (cv.height * zoom);
  return { x: Math.min(1, Math.max(0, ix)), y: Math.min(1, Math.max(0, iy)) };
}

function redraw() {
  ctx.save();
  ctx.clearRect(0, 0, cv.width, cv.height);
  ctx.translate(panX, panY);
  ctx.scale(zoom, zoom);
  if (imgObj.complete && imgObj.naturalWidth) ctx.drawImage(imgObj, 0, 0, cv.width, cv.height);
  boxes.forEach((b, i) => {
    const x = (b.cx - b.width / 2) * cv.width, y = (b.cy - b.height / 2) * cv.height;
    const w = b.width * cv.width, h = b.height * cv.height;
    ctx.strokeStyle = i === selectedBox ? '#facc15' : '#22d3ee';
    ctx.lineWidth = (i === selectedBox ? 3 : 2) / zoom;
    ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = i === selectedBox ? '#facc15' : '#22d3ee';
    ctx.font = `${Math.max(10, Math.round(13 / zoom))}px system-ui, sans-serif`;
    ctx.fillText(`${CLASSES[b.class_id]} #${i}`, x + 2, Math.max(12, y - 4));
  });
  ctx.restore();

  const list = document.getElementById('boxList');
  list.innerHTML = '';
  boxes.forEach((b, i) => {
    const d = document.createElement('div');
    d.className = 'box-item' + (i === selectedBox ? ' selected' : '');
    d.onclick = () => { selectedBox = i; selClsSel.value = String(b.class_id); redraw(); };
    const lbl = document.createElement('span');
    lbl.textContent = `#${i} ${CLASSES[b.class_id]} (${b.cx.toFixed(2)},${b.cy.toFixed(2)} ${b.width.toFixed(2)}x${b.height.toFixed(2)})`;
    const del = document.createElement('button');
    del.className = 'danger';
    del.textContent = 'Del';
    del.onclick = (ev) => { ev.stopPropagation(); boxes.splice(i, 1); if (selectedBox >= boxes.length) selectedBox = boxes.length - 1; redraw(); };
    d.appendChild(lbl);
    d.appendChild(del);
    list.appendChild(d);
  });
}

selClsSel.onchange = () => {
  if (selectedBox >= 0 && selectedBox < boxes.length) {
    boxes[selectedBox].class_id = Number(selClsSel.value);
    redraw();
  }
};

async function refreshDashboard() {
  const res = await fetch('/api/dashboard');
  if (!res.ok) return;
  const d = await res.json();
  const hnTotal = Object.values(d.hardNegativesByCategory || {}).reduce((a, b) => a + Number(b || 0), 0);
  document.getElementById('dTotal').textContent = String(d.totalImages || 0);
  document.getElementById('dReviewed').textContent = String(d.reviewedImages || 0);
  document.getElementById('dPending').textContent = String(d.pendingImages || 0);
  document.getElementById('dPrivClr').textContent = String(d.privacyCleared || 0);
  document.getElementById('dRedact').textContent = String(d.requiresRedaction || 0);
  document.getElementById('dHardNeg').textContent = String(hnTotal);
}

function loadItem(i) {
  idx = i;
  const it = items[idx];
  if (!it) return;
  selectedBox = -1;
  document.getElementById('imgSelect').value = String(idx);
  boxes = (it.boxes || []).map(b => ({...b}));
  document.getElementById('annRevSelect').value = it.review.annotation_review_status || 'pending';
  document.getElementById('privRevSelect').value = it.review.privacy_review_status || 'pending';
  document.getElementById('redactedPathInput').value = it.review.redacted_copy_path || '';
  document.getElementById('hardNegChk').checked = Boolean(it.review.is_hard_negative);
  if (it.review.hard_negative_category) document.getElementById('hardNegCat').value = it.review.hard_negative_category;
  document.getElementById('hardNegReason').value = it.review.hard_negative_reason || '';
  document.getElementById('revNote').value = it.review.reviewer_note || '';
  document.getElementById('meta').textContent = `${it.source_dataset} | scene=${it.scene_group_id} | id=${it.image_id}`;
  resetView();
  imgObj = new Image();
  imgObj.onload = () => {
    cv.width = Math.min(960, imgObj.naturalWidth);
    cv.height = Math.round(cv.width * imgObj.naturalHeight / imgObj.naturalWidth);
    redraw();
  };
  imgObj.src = `/api/image/${encodeURIComponent(it.image_id)}`;
  fetch('/api/progress', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({ last_opened_image_id: it.image_id }),
  }).catch(() => {});
}

cv.addEventListener('wheel', (e) => {
  e.preventDefault();
  zoom = e.deltaY < 0 ? Math.min(6.0, zoom * 1.12) : Math.max(0.5, zoom / 1.12);
  document.getElementById('zoomLabel').textContent = `${Math.round(zoom*100)}%`;
  redraw();
}, { passive: false });

cv.onmousedown = (e) => {
  if (mode === 'pan' || e.shiftKey) {
    panning = true;
    panStart = { x: e.clientX - panX, y: e.clientY - panY };
    return;
  }
  drawing = true;
  startPt = screenToNorm(e.clientX, e.clientY);
};

cv.onmousemove = (e) => {
  if (!panning || !panStart) return;
  panX = e.clientX - panStart.x;
  panY = e.clientY - panStart.y;
  redraw();
};

cv.onmouseup = async (e) => {
  if (panning) { panning = false; panStart = null; return; }
  if (!drawing || !startPt) return;
  drawing = false;
  const endPt = screenToNorm(e.clientX, e.clientY);
  const w = Math.abs(endPt.x - startPt.x), h = Math.abs(endPt.y - startPt.y);
  if (w <= 0.005 || h <= 0.005) return;
  if (mode === 'redact') {
    const it = items[idx];
    const x1 = Math.min(startPt.x, endPt.x), y1 = Math.min(startPt.y, endPt.y);
    const res = await fetch(`/api/redact/${encodeURIComponent(it.image_id)}`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({ regions: [{ x: x1, y: y1, width: w, height: h, normalized: true }] }),
    });
    const data = await res.json();
    if (res.ok) {
      document.getElementById('redactedPathInput').value = data.redacted_copy_path;
      document.getElementById('statusMsg').textContent = `Redacted copy written -> ${data.redacted_copy_path}`;
    } else {
      document.getElementById('statusMsg').textContent = `Redaction error: ${data.error}`;
    }
    return;
  }
  boxes.push({
    class_id: Number(clsSel.value),
    cx: (startPt.x + endPt.x) / 2,
    cy: (startPt.y + endPt.y) / 2,
    width: w,
    height: h,
  });
  selectedBox = boxes.length - 1;
  selClsSel.value = String(boxes[selectedBox].class_id);
  redraw();
};

document.getElementById('saveAnnBtn').onclick = async () => {
  const it = items[idx];
  const res = await fetch(`/api/annotations/${encodeURIComponent(it.image_id)}`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({ boxes }),
  });
  const data = await res.json();
  document.getElementById('statusMsg').textContent = res.ok ? 'Saved annotations (backup + audit log updated).' : `Error: ${(data.errors || []).join(', ')}`;
  if (res.ok) { it.boxes = boxes.map(b => ({...b})); refreshDashboard(); }
};

document.getElementById('saveRevBtn').onclick = async () => {
  const it = items[idx];
  const payload = {
    annotation_review_status: document.getElementById('annRevSelect').value,
    privacy_review_status: document.getElementById('privRevSelect').value,
    redacted_copy_path: document.getElementById('redactedPathInput').value || null,
    is_hard_negative: document.getElementById('hardNegChk').checked,
    hard_negative_category: document.getElementById('hardNegCat').value,
    hard_negative_reason: document.getElementById('hardNegReason').value,
    reviewer_note: document.getElementById('revNote').value,
  };
  const res = await fetch(`/api/review/${encodeURIComponent(it.image_id)}`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  document.getElementById('statusMsg').textContent = res.ok ? 'Review decision saved.' : `Error: ${data.error}`;
  if (res.ok) { it.review = data.decision; refreshDashboard(); }
};

document.getElementById('prevBtn').onclick = () => { if (idx > 0) loadItem(idx - 1); };
document.getElementById('nextBtn').onclick = () => { if (idx + 1 < items.length) loadItem(idx + 1); };
document.getElementById('nextPendingBtn').onclick = () => {
  const nextIdx = items.findIndex((it, i) => i > idx && it.review.annotation_review_status === 'pending');
  if (nextIdx >= 0) loadItem(nextIdx);
};
document.getElementById('resumeBtn').onclick = () => {
  const targetId = progressState.lastReviewedImageId || progressState.lastOpenedImageId;
  if (!targetId) return;
  const found = items.findIndex((it) => it.image_id === targetId);
  if (found >= 0) loadItem(found);
};
document.getElementById('imgSelect').onchange = (e) => loadItem(Number(e.target.value));

Promise.all([fetch('/api/images').then(r => r.json()), fetch('/api/progress').then(r => r.json())]).then(([d, p]) => {
  items = d.images || [];
  progressState = p || {};
  const sel = document.getElementById('imgSelect');
  items.forEach((it, i) => sel.add(new Option(`${i+1}. ${it.original_filename}`, i)));
  refreshDashboard();
  if (items.length) loadItem(0);
});
</script>
</body>
</html>
"""


def build_annotator_handler(data_root: Path) -> type[BaseHTTPRequestHandler]:
    ing_path = data_root / "manifests" / "ingestion_manifest.json"
    decisions_path = data_root / "manifests" / "review_decisions.json"
    progress_path = data_root / "manifests" / "review_progress.json"
    ann_dir = data_root / "annotations"
    proc_dir = data_root / "processed"
    anon_dir = data_root / "staging" / "anonymized"

    def _find_processed_image(image_id: str) -> Path | None:
        if not ing_path.exists():
            return None
        raw = json.loads(ing_path.read_text(encoding="utf-8"))
        for r in raw.get("records", []):
            if r.get("image_id") == image_id and r.get("processed_path"):
                img_p = (proc_dir / r["processed_path"]).resolve()
                if img_p.exists() and img_p.is_relative_to(proc_dir.resolve()):
                    return img_p
        return None

    class Handler(BaseHTTPRequestHandler):
        def _send_json(self, code: int, payload: Any) -> None:
            body = json.dumps(payload).encode("utf-8")
            self.send_response(code)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self) -> None:  # noqa: N802
            parsed = urllib.parse.urlparse(self.path)
            if parsed.path == "/":
                html = (
                    _ANNOTATOR_HTML.replace("__CLASSES_JSON__", json.dumps(list(HAZARD_CLASSES)))
                    .replace("__HARD_NEGS_JSON__", json.dumps(list(HARD_NEGATIVE_CATEGORIES)))
                    .encode("utf-8")
                )
                self.send_response(HTTPStatus.OK)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Content-Length", str(len(html)))
                self.end_headers()
                self.wfile.write(html)
                return

            if parsed.path == "/api/dashboard":
                self._send_json(HTTPStatus.OK, compute_curation_dashboard(data_root))
                return

            if parsed.path == "/api/progress":
                self._send_json(HTTPStatus.OK, load_review_progress(progress_path))
                return

            if parsed.path == "/api/images":
                records: list[IngestedImageRecord] = []
                if ing_path.exists():
                    raw = json.loads(ing_path.read_text(encoding="utf-8"))
                    records = [
                        IngestedImageRecord(**r)
                        for r in raw.get("records", [])
                        if r.get("quality_status") == "accepted"
                    ]
                reviews = load_review_decisions(decisions_path)
                items = []
                for rec in records:
                    ann = parse_and_validate_yolo_label(rec.image_id, ann_dir / f"{rec.image_id}.txt")
                    rev = reviews.get(rec.image_id)
                    items.append(
                        {
                            "image_id": rec.image_id,
                            "original_filename": rec.original_filename,
                            "source_dataset": rec.source_dataset,
                            "scene_group_id": rec.scene_group_id,
                            "width": rec.width,
                            "height": rec.height,
                            "boxes": [
                                {
                                    "class_id": b.class_id,
                                    "cx": b.cx,
                                    "cy": b.cy,
                                    "width": b.width,
                                    "height": b.height,
                                }
                                for b in ann.boxes
                            ],
                            "review": {
                                "annotation_review_status": rev.annotation_review_status if rev else "pending",
                                "privacy_review_status": rev.privacy_review_status if rev else "pending",
                                "is_hard_negative": rev.is_hard_negative if rev else False,
                                "hard_negative_category": rev.hard_negative_category if rev else None,
                                "hard_negative_reason": rev.hard_negative_reason if rev else "",
                                "redacted_copy_path": rev.redacted_copy_path if rev else None,
                                "reviewer_note": rev.reviewer_note if rev else "",
                            },
                        }
                    )
                self._send_json(HTTPStatus.OK, {"images": items})
                return

            if parsed.path.startswith("/api/image/"):
                image_id = urllib.parse.unquote(parsed.path[len("/api/image/") :])
                img_p = _find_processed_image(image_id)
                if img_p is not None:
                    data = img_p.read_bytes()
                    self.send_response(HTTPStatus.OK)
                    self.send_header("Content-Type", "image/jpeg")
                    self.send_header("Content-Length", str(len(data)))
                    self.end_headers()
                    self.wfile.write(data)
                    return
                self.send_error(HTTPStatus.NOT_FOUND)
                return

            self.send_error(HTTPStatus.NOT_FOUND)

        def do_POST(self) -> None:  # noqa: N802
            parsed = urllib.parse.urlparse(self.path)
            length = int(self.headers.get("Content-Length", "0"))
            body = json.loads(self.rfile.read(length).decode("utf-8")) if length > 0 else {}

            if parsed.path == "/api/progress":
                state = record_review_progress(
                    progress_path,
                    last_opened_image_id=body.get("last_opened_image_id"),
                    last_reviewed_image_id=body.get("last_reviewed_image_id"),
                )
                self._send_json(HTTPStatus.OK, state)
                return

            if parsed.path.startswith("/api/annotations/"):
                image_id = urllib.parse.unquote(parsed.path[len("/api/annotations/") :])
                ok, errors = save_yolo_annotations_safe(image_id, body.get("boxes", []), ann_dir)
                self._send_json(
                    HTTPStatus.OK if ok else HTTPStatus.BAD_REQUEST,
                    {"ok": ok, "errors": errors},
                )
                return

            if parsed.path.startswith("/api/redact/"):
                image_id = urllib.parse.unquote(parsed.path[len("/api/redact/") :])
                img_p = _find_processed_image(image_id)
                if img_p is None:
                    self._send_json(HTTPStatus.NOT_FOUND, {"ok": False, "error": "Image not found"})
                    return
                img = cv2.imread(str(img_p))
                if img is None:
                    self._send_json(HTTPStatus.BAD_REQUEST, {"ok": False, "error": "Unreadable image"})
                    return
                img_h, img_w = img.shape[:2]
                privacy_boxes: list[PrivacyBox] = []
                for reg in body.get("regions", []):
                    kind = str(reg.get("kind", "manual_redaction"))
                    if reg.get("normalized"):
                        privacy_boxes.append(
                            PrivacyBox(
                                x=int(round(float(reg["x"]) * img_w)),
                                y=int(round(float(reg["y"]) * img_h)),
                                width=max(1, int(round(float(reg["width"]) * img_w))),
                                height=max(1, int(round(float(reg["height"]) * img_h))),
                                kind=kind,
                            )
                        )
                    else:
                        privacy_boxes.append(
                            PrivacyBox(
                                x=int(reg["x"]),
                                y=int(reg["y"]),
                                width=max(1, int(reg["width"])),
                                height=max(1, int(reg["height"])),
                                kind=kind,
                            )
                        )
                dest = anon_dir / f"{image_id}.jpg"
                ok = anonymize_regions_to_copy(img_p, dest, privacy_boxes)
                if not ok:
                    self._send_json(HTTPStatus.INTERNAL_SERVER_ERROR, {"ok": False, "error": "Failed to write redacted copy"})
                    return
                rel_dest = dest.relative_to(data_root).as_posix()
                self._send_json(HTTPStatus.OK, {"ok": True, "redacted_copy_path": rel_dest})
                return

            if parsed.path.startswith("/api/review/"):
                image_id = urllib.parse.unquote(parsed.path[len("/api/review/") :])
                try:
                    dec = save_review_decision(
                        decisions_path,
                        image_id=image_id,
                        annotation_review_status=str(body.get("annotation_review_status", "pending")),
                        privacy_review_status=str(body.get("privacy_review_status", "pending")),
                        is_hard_negative=bool(body.get("is_hard_negative", False)),
                        hard_negative_category=body.get("hard_negative_category"),
                        hard_negative_reason=str(body.get("hard_negative_reason", "")),
                        redacted_copy_path=body.get("redacted_copy_path"),
                        reviewer_note=str(body.get("reviewer_note", "")),
                        progress_path=progress_path,
                    )
                    self._send_json(HTTPStatus.OK, {"ok": True, "decision": dec.__dict__})
                except ValueError as exc:
                    self._send_json(HTTPStatus.BAD_REQUEST, {"ok": False, "error": str(exc)})
                return

            self.send_error(HTTPStatus.NOT_FOUND)

        def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
            return

    return Handler


def start_annotator_server(data_root: Path, host: str = "127.0.0.1", port: int = 8765) -> ThreadingHTTPServer:
    handler = build_annotator_handler(data_root)
    return ThreadingHTTPServer((host, port), handler)

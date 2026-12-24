"""Local-only development annotation & review HTTP server (127.0.0.1, zero external APIs)."""

from __future__ import annotations

import json
import urllib.parse
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

from .annotations import parse_and_validate_yolo_label
from .constants import HARD_NEGATIVE_CATEGORIES, HAZARD_CLASSES
from .ingestion import IngestedImageRecord
from .review import load_review_decisions, save_review_decision, save_yolo_annotations_safe

_ANNOTATOR_HTML = """<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>VISIONAID AI — Local Road Hazard Annotator (Dev Only)</title>
<style>
  body { font-family: system-ui, sans-serif; background: #0b1120; color: #e2e8f0; margin: 0; padding: 16px; }
  .row { display: flex; gap: 16px; align-items: flex-start; flex-wrap: wrap; }
  canvas { border: 2px solid #38bdf8; border-radius: 8px; max-width: 100%; cursor: crosshair; background: #020617; }
  .panel { background: #111827; border: 1px solid #1e293b; border-radius: 10px; padding: 14px; min-width: 300px; max-width: 420px; }
  button, select, input { padding: 8px 10px; border-radius: 6px; border: 1px solid #334155; background: #1e293b; color: #f8fafc; margin: 4px 0; }
  button.primary { background: #06b6d4; color: #020617; font-weight: 700; border: none; cursor: pointer; }
  button.danger { background: #e11d48; color: #fff; border: none; cursor: pointer; }
  .box-item { display: flex; justify-content: space-between; align-items: center; padding: 4px 0; border-bottom: 1px solid #1e293b; font-size: 13px; }
</style>
</head>
<body>
<h2>VISIONAID AI — Local Road Hazard Annotator (Dev Only)</h2>
<div class="row">
  <div>
    <canvas id="cv" width="800" height="600"></canvas>
    <p id="meta" style="font-size:13px;color:#94a3b8;"></p>
  </div>
  <div class="panel">
    <div>
      <button id="prevBtn">Prev</button>
      <select id="imgSelect"></select>
      <button id="nextBtn">Next</button>
    </div>
    <hr/>
    <label>Active Class:
      <select id="clsSelect"></select>
    </label>
    <div id="boxList"></div>
    <button class="primary" id="saveAnnBtn">Save Validated YOLO Annotations</button>
    <hr/>
    <label>Annotation Review:
      <select id="annRevSelect">
        <option value="pending">pending</option>
        <option value="approved">approved</option>
        <option value="ambiguous_ignore">ambiguous_ignore</option>
        <option value="rejected">rejected</option>
      </select>
    </label><br/>
    <label>Privacy Review:
      <select id="privRevSelect">
        <option value="pending">pending</option>
        <option value="cleared_no_pii">cleared_no_pii</option>
        <option value="cleared_anonymized">cleared_anonymized</option>
        <option value="pii_flagged_hold">pii_flagged_hold</option>
      </select>
    </label><br/>
    <label><input type="checkbox" id="hardNegChk" /> Hard Negative</label>
    <select id="hardNegCat"></select><br/>
    <input id="revNote" placeholder="Reviewer note" style="width:92%" /><br/>
    <button class="primary" id="saveRevBtn">Save Review Decision</button>
    <p id="statusMsg" style="font-size:13px;color:#38bdf8;"></p>
  </div>
</div>
<script>
const CLASSES = __CLASSES_JSON__;
const HARD_NEGS = __HARD_NEGS_JSON__;
let items = [], idx = 0, boxes = [], imgObj = new Image(), drawing = false, startPt = null;
const cv = document.getElementById('cv'), ctx = cv.getContext('2d');
CLASSES.forEach((c, i) => document.getElementById('clsSelect').add(new Option(`${i}: ${c}`, i)));
HARD_NEGS.forEach((c) => document.getElementById('hardNegCat').add(new Option(c, c)));

function redraw() {
  ctx.clearRect(0, 0, cv.width, cv.height);
  if (imgObj.complete && imgObj.naturalWidth) ctx.drawImage(imgObj, 0, 0, cv.width, cv.height);
  boxes.forEach((b, i) => {
    const x = (b.cx - b.width / 2) * cv.width, y = (b.cy - b.height / 2) * cv.height;
    const w = b.width * cv.width, h = b.height * cv.height;
    ctx.strokeStyle = '#22d3ee'; ctx.lineWidth = 2; ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = '#22d3ee'; ctx.fillText(`${CLASSES[b.class_id]} #${i}`, x + 2, Math.max(12, y - 4));
  });
  const list = document.getElementById('boxList'); list.innerHTML = '';
  boxes.forEach((b, i) => {
    const d = document.createElement('div'); d.className = 'box-item';
    d.innerHTML = `<span>${CLASSES[b.class_id]} (${b.cx.toFixed(2)},${b.cy.toFixed(2)})</span>`;
    const del = document.createElement('button'); del.className = 'danger'; del.textContent = 'Del';
    del.onclick = () => { boxes.splice(i, 1); redraw(); };
    d.appendChild(del); list.appendChild(d);
  });
}

function loadItem(i) {
  idx = i; const it = items[idx]; if (!it) return;
  document.getElementById('imgSelect').value = String(idx);
  boxes = (it.boxes || []).map(b => ({...b}));
  document.getElementById('annRevSelect').value = it.review.annotation_review_status;
  document.getElementById('privRevSelect').value = it.review.privacy_review_status;
  document.getElementById('hardNegChk').checked = it.review.is_hard_negative;
  if (it.review.hard_negative_category) document.getElementById('hardNegCat').value = it.review.hard_negative_category;
  document.getElementById('revNote').value = it.review.reviewer_note || '';
  document.getElementById('meta').textContent = `${it.source_dataset} | scene=${it.scene_group_id} | id=${it.image_id}`;
  imgObj = new Image();
  imgObj.onload = () => { cv.width = Math.min(900, imgObj.naturalWidth); cv.height = Math.round(cv.width * imgObj.naturalHeight / imgObj.naturalWidth); redraw(); };
  imgObj.src = `/api/image/${encodeURIComponent(it.image_id)}`;
}

cv.onmousedown = (e) => { drawing = true; const r = cv.getBoundingClientRect(); startPt = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }; };
cv.onmouseup = (e) => {
  if (!drawing || !startPt) return; drawing = false;
  const r = cv.getBoundingClientRect();
  const endPt = { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
  const w = Math.abs(endPt.x - startPt.x), h = Math.abs(endPt.y - startPt.y);
  if (w > 0.006 && h > 0.006) {
    boxes.push({ class_id: Number(document.getElementById('clsSelect').value), cx: (startPt.x + endPt.x)/2, cy: (startPt.y + endPt.y)/2, width: w, height: h });
    redraw();
  }
};

document.getElementById('saveAnnBtn').onclick = async () => {
  const it = items[idx];
  const res = await fetch(`/api/annotations/${encodeURIComponent(it.image_id)}`, { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({ boxes }) });
  const data = await res.json();
  document.getElementById('statusMsg').textContent = res.ok ? 'Saved annotations (backup + audit log updated).' : `Error: ${data.errors.join(', ')}`;
  if (res.ok) it.boxes = boxes.map(b => ({...b}));
};

document.getElementById('saveRevBtn').onclick = async () => {
  const it = items[idx];
  const payload = {
    annotation_review_status: document.getElementById('annRevSelect').value,
    privacy_review_status: document.getElementById('privRevSelect').value,
    is_hard_negative: document.getElementById('hardNegChk').checked,
    hard_negative_category: document.getElementById('hardNegCat').value,
    reviewer_note: document.getElementById('revNote').value,
  };
  const res = await fetch(`/api/review/${encodeURIComponent(it.image_id)}`, { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(payload) });
  const data = await res.json();
  document.getElementById('statusMsg').textContent = res.ok ? 'Review decision saved.' : `Error: ${data.error}`;
  if (res.ok) it.review = data.decision;
};

document.getElementById('prevBtn').onclick = () => { if (idx > 0) loadItem(idx - 1); };
document.getElementById('nextBtn').onclick = () => { if (idx + 1 < items.length) loadItem(idx + 1); };
document.getElementById('imgSelect').onchange = (e) => loadItem(Number(e.target.value));

fetch('/api/images').then(r => r.json()).then(d => {
  items = d.images || [];
  const sel = document.getElementById('imgSelect');
  items.forEach((it, i) => sel.add(new Option(`${i+1}. ${it.original_filename}`, i)));
  if (items.length) loadItem(0);
});
</script>
</body>
</html>
"""


def build_annotator_handler(data_root: Path) -> type[BaseHTTPRequestHandler]:
    ing_path = data_root / "manifests" / "ingestion_manifest.json"
    decisions_path = data_root / "manifests" / "review_decisions.json"
    ann_dir = data_root / "annotations"
    proc_dir = data_root / "processed"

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
                                "reviewer_note": rev.reviewer_note if rev else "",
                            },
                        }
                    )
                self._send_json(HTTPStatus.OK, {"images": items})
                return

            if parsed.path.startswith("/api/image/"):
                image_id = urllib.parse.unquote(parsed.path[len("/api/image/") :])
                if ing_path.exists():
                    raw = json.loads(ing_path.read_text(encoding="utf-8"))
                    for r in raw.get("records", []):
                        if r.get("image_id") == image_id and r.get("processed_path"):
                            img_p = (proc_dir / r["processed_path"]).resolve()
                            if img_p.exists() and img_p.is_relative_to(proc_dir.resolve()):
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

            if parsed.path.startswith("/api/annotations/"):
                image_id = urllib.parse.unquote(parsed.path[len("/api/annotations/") :])
                ok, errors = save_yolo_annotations_safe(image_id, body.get("boxes", []), ann_dir)
                self._send_json(
                    HTTPStatus.OK if ok else HTTPStatus.BAD_REQUEST,
                    {"ok": ok, "errors": errors},
                )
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
                        reviewer_note=str(body.get("reviewer_note", "")),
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

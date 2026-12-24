"""Tests for Phase 5.2.2 resumable acquisition, Zip-Slip protection, and dataset importers."""

from __future__ import annotations

import zipfile
from pathlib import Path

import cv2
import numpy as np
import pytest

from road_hazard_dataset.acquisition import (
    check_sufficient_disk_space,
    safe_extract_zip,
)
from road_hazard_dataset.importers import (
    convert_footpath_mask_to_yolo_boxes,
    parse_rdd2022_voc_xml,
)


def test_disk_space_check_and_zip_slip_protection(tmp_path: Path) -> None:
    ok, free = check_sufficient_disk_space(tmp_path, 1024, safety_margin_bytes=0)
    assert ok is True
    assert free > 0

    evil_zip = tmp_path / "evil.zip"
    with zipfile.ZipFile(evil_zip, "w") as zf:
        zf.writestr("../../outside.txt", "bad")

    with pytest.raises(ValueError, match="Unsafe archive member path"):
        safe_extract_zip(evil_zip, tmp_path / "extract")

    good_zip = tmp_path / "good.zip"
    with zipfile.ZipFile(good_zip, "w") as zf:
        zf.writestr("sub/ok.txt", "hello")
    extracted = safe_extract_zip(good_zip, tmp_path / "extract_ok")
    assert len(extracted) == 1
    assert extracted[0].read_text(encoding="utf-8") == "hello"


def test_rdd2022_voc_xml_maps_only_d40_and_never_maps_cracks_to_pothole(tmp_path: Path) -> None:
    xml_path = tmp_path / "India_000001.xml"
    xml_path.write_text(
        """<annotation>
  <size><width>1000</width><height>1000</height><depth>3</depth></size>
  <object><name>D00</name><bndbox><xmin>10</xmin><ymin>10</ymin><xmax>100</xmax><ymax>100</ymax></bndbox></object>
  <object><name>D20</name><bndbox><xmin>200</xmin><ymin>200</ymin><xmax>300</xmax><ymax>300</ymax></bndbox></object>
  <object><name>D40</name><bndbox><xmin>400</xmin><ymin>500</ymin><xmax>600</xmax><ymax>700</ymax></bndbox></object>
</annotation>""",
        encoding="utf-8",
    )
    audit = parse_rdd2022_voc_xml(xml_path)
    assert audit.original_classes == ("D00", "D20", "D40")
    assert len(audit.mapped_yolo_lines) == 1
    assert audit.mapped_yolo_lines[0].startswith("0 0.500000 0.600000 0.200000 0.200000")


def test_footpath_mask_conversion_to_broken_footpath_bbox_and_empty_mask(tmp_path: Path) -> None:
    mask = np.zeros((200, 200), dtype=np.uint8)
    mask[40:100, 50:150] = 255
    mask_path = tmp_path / "mask.png"
    cv2.imwrite(str(mask_path), mask)

    lines, status = convert_footpath_mask_to_yolo_boxes(mask_path)
    assert status == "converted_to_bbox"
    assert len(lines) == 1
    assert lines[0].startswith("3 ")

    empty_mask = np.zeros((200, 200), dtype=np.uint8)
    empty_path = tmp_path / "empty.png"
    cv2.imwrite(str(empty_path), empty_mask)
    empty_lines, empty_status = convert_footpath_mask_to_yolo_boxes(empty_path)
    assert empty_lines == []
    assert empty_status == "empty_negative_mask"

"""Tests for Phase 5.2.2 resumable acquisition, Zip-Slip protection, and dataset importers."""

from __future__ import annotations

import zipfile
from pathlib import Path

import cv2
import numpy as np
import pytest

from road_hazard_dataset.acquisition import (
    HttpRangeFile,
    check_sufficient_disk_space,
    safe_extract_zip,
)
from road_hazard_dataset.importers import (
    convert_footpath_mask_to_yolo_boxes,
    parse_rdd2022_voc_xml,
    stage_zeno_footpath_dataset,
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


def test_http_range_file_serves_local_prefix_and_stage_ignores_segmentation_root_name(
    tmp_path: Path,
) -> None:
    archive = tmp_path / "sample.zip"
    with zipfile.ZipFile(archive, "w") as zf:
        zf.writestr("Final Indian Footpath Damage Segmentation Dataset1/Test/001.jpg", b"jpgbytes")
        zf.writestr("Final Indian Footpath Damage Segmentation Dataset1/Test/001.png", b"pngbytes")

    total = archive.stat().st_size
    with HttpRangeFile("https://example.invalid/sample.zip", total, local_prefix_path=archive) as rf:
        with zipfile.ZipFile(rf, "r") as zf:
            assert zf.read("Final Indian Footpath Damage Segmentation Dataset1/Test/001.jpg") == b"jpgbytes"
        assert rf.bytes_fetched_remote == 0
        assert rf.bytes_served_local > 0

    extracted = tmp_path / "extracted"
    safe_extract_zip(archive, extracted)
    staged = stage_zeno_footpath_dataset(extracted, tmp_path / "raw_target")
    assert staged["candidatePhotos"] == 1
    assert staged["candidateMasks"] == 1
    assert staged["matchedPhotoMaskPairs"] == 1


def test_http_range_file_base_offset_reads_nested_zip_stored(tmp_path: Path) -> None:
    inner = tmp_path / "inner.zip"
    with zipfile.ZipFile(inner, "w") as zf:
        zf.writestr("India/train/001.xml", "<annotation/>")

    outer = tmp_path / "outer.zip"
    with zipfile.ZipFile(outer, "w", compression=zipfile.ZIP_STORED) as zf:
        zf.write(inner, arcname="RDD2022/India.zip")

    with zipfile.ZipFile(outer, "r") as ozf:
        info = ozf.getinfo("RDD2022/India.zip")
        import struct

        with outer.open("rb") as f:
            f.seek(info.header_offset)
            hdr = f.read(30)
            _, _, _, _, _, _, _, _, _, fn_len, ex_len = struct.unpack("<IHHHHHIIIHH", hdr)
            base_offset = info.header_offset + 30 + fn_len + ex_len

    # Use local_prefix_path=None by monkeypatching _fetch_remote_range to read from outer
    with HttpRangeFile("https://example.invalid/outer.zip", info.file_size, base_offset=base_offset) as rf:
        outer_bytes = outer.read_bytes()
        rf._fetch_remote_range = lambda s, e: outer_bytes[rf.base_offset + s : rf.base_offset + e + 1]  # type: ignore[method-assign]
        with zipfile.ZipFile(rf, "r") as izf:
            assert izf.read("India/train/001.xml") == b"<annotation/>"

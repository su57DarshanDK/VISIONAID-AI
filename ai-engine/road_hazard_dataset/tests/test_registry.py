"""Tests for machine-readable dataset source and license registry validation."""

from __future__ import annotations

import copy
from pathlib import Path

from road_hazard_dataset.registry import (
    load_source_registry,
    validate_source_registry,
)


def _repo_registry_path() -> Path:
    return Path(__file__).resolve().parents[3] / "data" / "road-hazards" / "manifests" / "source_registry.json"


def test_checked_in_source_registry_is_valid() -> None:
    data = load_source_registry(_repo_registry_path())
    result = validate_source_registry(data)
    assert result.valid is True
    assert result.errors == ()
    assert "chennai_drainage_zenodo" in result.approved_sources
    assert "rdd2022_india" in result.unapproved_sources
    assert "bharatpothole_iwatchroad" in result.unapproved_sources


def test_rejects_approved_dataset_with_unverified_license() -> None:
    data = copy.deepcopy(load_source_registry(_repo_registry_path()))
    data["sources"][0]["approvedForTraining"] = True
    data["sources"][0]["licenseVerificationStatus"] = "needs_direct_portal_verification"
    result = validate_source_registry(data)
    assert result.valid is False
    assert any("approvedForTraining cannot be true" in err for err in result.errors)


def test_rejects_unknown_hazard_class_in_registry() -> None:
    data = copy.deepcopy(load_source_registry(_repo_registry_path()))
    data["sources"][0]["includedClasses"] = ["door"]
    result = validate_source_registry(data)
    assert result.valid is False
    assert any("unknown hazard class" in err for err in result.errors)

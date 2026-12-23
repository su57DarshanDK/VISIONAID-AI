"""Machine-readable dataset source and license registry validation."""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from .constants import HAZARD_CLASSES


@dataclass(frozen=True)
class DatasetSourceEntry:
    dataset_id: str
    name: str
    source_url: str
    publisher: str
    code_license: str
    image_license: str
    license_verification_status: str
    approved_for_training: bool
    attribution_required: bool
    commercial_use_restriction: str
    share_alike_required: bool
    download_status: str
    included_classes: tuple[str, ...]
    source_version: str


@dataclass(frozen=True)
class RegistryValidationResult:
    valid: bool
    errors: tuple[str, ...]
    approved_sources: tuple[str, ...]
    unapproved_sources: tuple[str, ...]


def load_source_registry(registry_path: Path) -> dict[str, Any]:
    with registry_path.open("r", encoding="utf-8") as handle:
        data = json.load(handle)
    if not isinstance(data, dict) or "sources" not in data:
        raise ValueError(f"Invalid registry format in {registry_path}")
    return data


def parse_registry_entries(registry_data: dict[str, Any]) -> list[DatasetSourceEntry]:
    entries: list[DatasetSourceEntry] = []
    for raw in registry_data.get("sources", []):
        entries.append(
            DatasetSourceEntry(
                dataset_id=str(raw["datasetId"]),
                name=str(raw["name"]),
                source_url=str(raw["sourceUrl"]),
                publisher=str(raw["publisher"]),
                code_license=str(raw["codeLicense"]),
                image_license=str(raw["imageLicense"]),
                license_verification_status=str(raw["licenseVerificationStatus"]),
                approved_for_training=bool(raw["approvedForTraining"]),
                attribution_required=bool(raw["attributionRequired"]),
                commercial_use_restriction=str(raw["commercialUseRestriction"]),
                share_alike_required=bool(raw["shareAlikeRequired"]),
                download_status=str(raw["downloadStatus"]),
                included_classes=tuple(str(c) for c in raw.get("includedClasses", [])),
                source_version=str(raw["sourceVersion"]),
            )
        )
    return entries


def validate_source_registry(registry_data: dict[str, Any]) -> RegistryValidationResult:
    errors: list[str] = []
    approved: list[str] = []
    unapproved: list[str] = []
    seen_ids: set[str] = set()

    required_fields = {
        "datasetId",
        "name",
        "sourceUrl",
        "publisher",
        "codeLicense",
        "imageLicense",
        "licenseVerificationStatus",
        "approvedForTraining",
        "attributionRequired",
        "commercialUseRestriction",
        "shareAlikeRequired",
        "downloadStatus",
        "includedClasses",
        "sourceVersion",
    }

    for idx, raw in enumerate(registry_data.get("sources", [])):
        missing = required_fields - set(raw.keys())
        if missing:
            errors.append(f"Source[{idx}] missing fields: {sorted(missing)}")
            continue

        dataset_id = str(raw["datasetId"])
        if dataset_id in seen_ids:
            errors.append(f"Duplicate datasetId: {dataset_id}")
        seen_ids.add(dataset_id)

        verification_status = str(raw["licenseVerificationStatus"])
        is_approved = bool(raw["approvedForTraining"])

        # Safety rule: never approve a dataset whose image license is not verified.
        if is_approved and verification_status != "verified":
            errors.append(
                f"{dataset_id}: approvedForTraining cannot be true when licenseVerificationStatus='{verification_status}'"
            )

        for cls_name in raw.get("includedClasses", []):
            if cls_name not in HAZARD_CLASSES:
                errors.append(f"{dataset_id}: unknown hazard class '{cls_name}'")

        if is_approved:
            approved.append(dataset_id)
        else:
            unapproved.append(dataset_id)

    return RegistryValidationResult(
        valid=len(errors) == 0,
        errors=tuple(errors),
        approved_sources=tuple(approved),
        unapproved_sources=tuple(unapproved),
    )


def get_approved_source_map(registry_path: Path) -> dict[str, DatasetSourceEntry]:
    data = load_source_registry(registry_path)
    validation = validate_source_registry(data)
    if not validation.valid:
        raise ValueError(f"Registry validation failed: {'; '.join(validation.errors)}")
    return {
        entry.dataset_id: entry
        for entry in parse_registry_entries(data)
        if entry.approved_for_training
    }

"""First-party Indian road hazard collection session helpers and privacy-safe metadata."""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from .constants import HARD_NEGATIVE_CATEGORIES, HAZARD_CLASSES

ALLOWED_LIGHTING_CONDITIONS: tuple[str, ...] = (
    "daylight_clear",
    "daylight_shadow",
    "overcast",
    "twilight",
    "night_lit",
    "night_unlit",
    "unknown",
)

ALLOWED_WEATHER_CONDITIONS: tuple[str, ...] = (
    "dry",
    "damp_post_rain",
    "active_rain",
    "flooded",
    "unknown",
)

ALLOWED_PRIVACY_CLEARED_STATUSES: frozenset[str] = frozenset(
    {"anonymized_copy_written", "manually_cleared"}
)

_FORBIDDEN_GPS_KEYS: frozenset[str] = frozenset(
    {"gps", "gps_info", "gpsinfo", "latitude", "longitude", "lat", "lon", "coords"}
)


@dataclass(frozen=True)
class CollectionSessionMetadata:
    collection_session: str
    hazard_category: str
    lighting_condition: str
    weather_condition: str
    consent_confirmed: bool
    indoor_or_outdoor: str
    notes: str


def sanitize_session_metadata(raw: dict[str, Any], fallback_session: str) -> CollectionSessionMetadata:
    """
    Parse session_metadata.json while stripping any forbidden GPS/PII keys.
    """
    cleaned = {k: v for k, v in raw.items() if k.lower() not in _FORBIDDEN_GPS_KEYS}

    session = str(cleaned.get("collection_session") or fallback_session).strip() or fallback_session
    hazard_cat = str(cleaned.get("hazard_category") or "unassigned").strip().lower()
    valid_cats = set(HAZARD_CLASSES) | set(HARD_NEGATIVE_CATEGORIES) | {"hard_negative", "unassigned"}
    if hazard_cat not in valid_cats:
        hazard_cat = "unassigned"

    lighting = str(cleaned.get("lighting_condition") or "unknown").strip().lower()
    if lighting not in ALLOWED_LIGHTING_CONDITIONS:
        lighting = "unknown"

    weather = str(cleaned.get("weather_condition") or "unknown").strip().lower()
    if weather not in ALLOWED_WEATHER_CONDITIONS:
        weather = "unknown"

    indoor_or_outdoor = str(cleaned.get("indoor_or_outdoor") or "outdoor").strip().lower()
    if indoor_or_outdoor not in ("indoor", "outdoor"):
        indoor_or_outdoor = "outdoor"

    return CollectionSessionMetadata(
        collection_session=session,
        hazard_category=hazard_cat,
        lighting_condition=lighting,
        weather_condition=weather,
        consent_confirmed=bool(cleaned.get("consent_confirmed", False)),
        indoor_or_outdoor=indoor_or_outdoor,
        notes=str(cleaned.get("notes") or "").strip(),
    )


def load_nearest_session_metadata(
    image_path: Path,
    raw_dir: Path,
    fallback_session: str,
) -> CollectionSessionMetadata:
    """Search from the image directory up to raw_dir for session_metadata.json."""
    current = image_path.parent
    raw_resolved = raw_dir.resolve()
    while True:
        candidate = current / "session_metadata.json"
        if candidate.exists():
            try:
                raw_data = json.loads(candidate.read_text(encoding="utf-8"))
                if isinstance(raw_data, dict):
                    return sanitize_session_metadata(raw_data, fallback_session)
            except (OSError, ValueError):
                break
        if current.resolve() == raw_resolved or current.parent == current:
            break
        current = current.parent

    return CollectionSessionMetadata(
        collection_session=fallback_session,
        hazard_category="unassigned",
        lighting_condition="unknown",
        weather_condition="unknown",
        consent_confirmed=False,
        indoor_or_outdoor="outdoor",
        notes="",
    )


def create_collection_session_scaffold(
    raw_dir: Path,
    session_id: str,
    scene_group_id: str,
    *,
    dataset_id: str = "first_party_pedestrian_india",
    hazard_category: str = "pothole",
    lighting_condition: str = "daylight_clear",
    weather_condition: str = "dry",
    consent_confirmed: bool = False,
) -> Path:
    """
    Create a safe local collection folder + privacy-safe session_metadata.json template.
    Never stores GPS coordinates.
    """
    target_dir = raw_dir / dataset_id / session_id / scene_group_id
    target_dir.mkdir(parents=True, exist_ok=True)
    meta_path = target_dir / "session_metadata.json"
    meta = sanitize_session_metadata(
        {
            "collection_session": session_id,
            "hazard_category": hazard_category,
            "lighting_condition": lighting_condition,
            "weather_condition": weather_condition,
            "consent_confirmed": consent_confirmed,
            "indoor_or_outdoor": "outdoor",
            "notes": "Captured from a safe stationary pedestrian position.",
        },
        fallback_session=session_id,
    )
    meta_path.write_text(
        json.dumps(
            {
                "collection_session": meta.collection_session,
                "hazard_category": meta.hazard_category,
                "lighting_condition": meta.lighting_condition,
                "weather_condition": meta.weather_condition,
                "consent_confirmed": meta.consent_confirmed,
                "indoor_or_outdoor": meta.indoor_or_outdoor,
                "notes": meta.notes,
            },
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )
    return target_dir

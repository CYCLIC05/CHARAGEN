"""Strict schema for master_sheet.json — the single source of truth for a style.

Works with the standard library only. If pydantic is installed, equivalent
pydantic models are also defined (MasterSheetModel) for use in Antigravity /
other tooling, but validation never depends on it.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field

# Known mediums are examples, NOT a closed list: ANY animation style the
# video uses must be captured (stick figure, pixel art, voxel, clay /
# stop-motion, paper cutout, anime cel, hybrid, ...). Validation accepts
# any non-empty descriptor; routing derives the 2D/3D branch from it.
CHARACTER_MEDIUMS = ("2D_flat_vector", "2D_cel_shaded", "stick_figure",
                     "pixel_art", "paper_cutout", "anime_cel", "voxel",
                     "clay_stop_motion", "3D_stylized", "3D_realistic")
ENVIRONMENT_MEDIUMS = ("2D_flat_vector", "2D_painted", "pixel_art",
                       "paper_cutout", "anime_cel", "voxel",
                       "clay_stop_motion", "3D_stylized", "3D_realistic")
_3D_HINTS = ("3d", "voxel", "clay", "stop_motion", "stop-motion",
             "realistic", "cgi", "rendered")
_2D_HINTS = ("2d", "flat", "cel", "anime", "stick", "pixel", "paper",
             "cutout", "vector", "painted", "hand_drawn", "hand-drawn")


def medium_branch(medium: str) -> str:
    """Route an open medium descriptor to the 2d or 3d sheet branch."""
    m = str(medium).lower()
    if any(h in m for h in _3D_HINTS):
        return "3d"
    if any(h in m for h in _2D_HINTS):
        return "2d"
    return "2d"  # unknown flat-looking descriptors use the 2D layout;
    # the exact rendering_traits text still governs the look.
_HEX_RE = re.compile(r"^#[0-9A-Fa-f]{6}$")

CHARACTER_FIELDS = ("archetype", "proportions", "line_art", "shading_style",
                    "face_and_hair", "outfit_and_accessories")
ENVIRONMENT_FIELDS = ("setting", "architecture_and_props", "camera_lens", "texture_detail")
LIGHTING_FIELDS = ("key_light", "rim_and_fill", "shadow_quality")

# The tightened check from Samuel's screenshot: expressions may change the
# mouth/brows/eyes, never the identity features.
FACE_FEATURES_RULE = ("every expression keeps the face features "
                      "(mustache, hair, glasses)")

# Samuel's core acceptance criterion: sheets for ANY animation style,
# reproduced EXACTLY as in the video — not inspired-by, not redesigned.
EXACTNESS_RULE = (
    "EXACT REPRODUCTION: generate the sheet exactly how it was in the "
    "video, for any animation style it sees. No beautifying, no "
    "proportion changes, no outfit simplification, no medium conversion "
    "(a flat stick character stays flat even inside a 3D environment). "
    "Capture and obey the exact rendering traits: proportions in "
    "head-units, line weight and colour, shading model, texture/grain, "
    "eye and mouth construction, face features (mustache, hair, glasses, "
    "hat), outfit details and exact hex colours, environment "
    "construction, lighting direction, temperature and shadow hardness. "
    "Use multiple source keyframes per character/location as references, "
    "generate the hero panel first, verify it against the source, and "
    "lock it as the identity anchor for every other panel.")

# v2 optional sections. A v1 master_sheet.json (single character_spec /
# environment_spec) stays valid; v2 adds lists for every recurring
# character/location plus props and channel branding/logo.
CHARACTER_ENTRY_FIELDS = ("name", "archetype", "proportions", "face_features",
                          "outfit_and_accessories", "signature_detail")
ENVIRONMENT_ENTRY_FIELDS = ("name", "setting", "architecture_and_props")
PROP_ENTRY_FIELDS = ("name", "description")

# Lighting/weather variants are first-class environment + lighting panels.
# Samuel asked for day / night / snow / rain (and sunset/golden hour when
# the spec suggests it): same environment geometry, composition and style,
# only the lighting/weather changes. Configurable per spec — top-level
# "lighting_variants", lighting_spec.variants / .lighting_variants, or a
# per-environment "lighting_variants" list; default below.
DEFAULT_LIGHTING_VARIANTS = ("day", "night", "snow", "rain")
LIGHTING_VARIANT_ALIASES = {
    "daytime": "day", "day": "day", "night": "night",
    "nighttime": "night", "snow": "snow", "snowy": "snow",
    "rain": "rain", "raining": "rain", "rainy": "rain",
    "sunset": "sunset", "golden_hour": "golden_hour",
    "golden-hour": "golden_hour", "golden hour": "golden_hour",
    "dawn": "dawn", "dusk": "dusk", "storm": "storm",
    "fog": "fog", "overcast": "overcast",
}
LIGHTING_VARIANT_DESCRIPTIONS = {
    "day": "bright clear daytime: the source daylight direction and "
           "temperature, full visibility, natural shadows",
    "night": "night: dark blue ambient, practical lights (lamps, windows, "
             "moonlight) carry the scene, deep but readable shadows",
    "snow": "snowfall: falling snow, snow settled on roofs/ground/props, "
            "cold pale light, breath-cold atmosphere",
    "rain": "rain: falling rain streaks, wet reflective surfaces, "
            "puddles, grey diffused light",
    "sunset": "sunset: low warm orange sun, long shadows, warm rim light",
    "golden_hour": "golden hour: low warm golden sunlight, long soft "
                   "shadows, glowing highlights",
    "dawn": "dawn: first pale light, cool shadows warming at the horizon",
    "dusk": "dusk: fading blue-orange light, practical lights coming on",
    "storm": "storm: dark heavy clouds, wind-blown rain, dramatic contrast",
    "fog": "fog: thick atmosphere, softened distant detail, muted palette",
    "overcast": "overcast: flat grey diffuse daylight, soft weak shadows",
}


def normalize_lighting_variants(value) -> list[str]:
    """Normalize a spec lighting-variant list; []/None -> the default set.

    Accepts a list or comma string. Unknown variants are kept as slugs so
    Samuel can ask for e.g. "hail" without a code change.
    """
    if value is None or value == [] or value == "":
        return list(DEFAULT_LIGHTING_VARIANTS)
    if isinstance(value, str):
        value = value.split(",")
    out: list[str] = []
    for item in value:
        key = str(item).strip().lower()
        if not key:
            continue
        variant = LIGHTING_VARIANT_ALIASES.get(
            key, re.sub(r"[^a-z0-9]+", "_", key).strip("_"))
        if variant and variant not in out:
            out.append(variant)
    return out or list(DEFAULT_LIGHTING_VARIANTS)


class SchemaError(ValueError):
    """Raised when a master_sheet dict does not match the schema."""


@dataclass
class MasterSheet:
    character_medium: str
    environment_medium: str
    character_spec: dict = field(default_factory=dict)
    environment_spec: dict = field(default_factory=dict)
    lighting_spec: dict = field(default_factory=dict)
    characters: list = field(default_factory=list)
    environments: list = field(default_factory=list)
    props: list = field(default_factory=list)
    branding: dict = field(default_factory=dict)
    extras: dict = field(default_factory=dict)

    @property
    def is_hybrid(self) -> bool:
        return self.character_branch != self.environment_branch

    @property
    def character_branch(self) -> str:
        return medium_branch(self.character_medium)

    @property
    def environment_branch(self) -> str:
        return medium_branch(self.environment_medium)

    def character_entries(self) -> list[dict]:
        """Every recurring character; falls back to the v1 single spec."""
        if self.characters:
            return self.characters
        entry = dict(self.character_spec)
        entry.setdefault("name", self.character_spec.get("archetype", "Main character"))
        entry.setdefault("face_features", self.character_spec.get("face_and_hair", ""))
        entry.setdefault("signature_detail",
                         self.character_spec.get("outfit_and_accessories", ""))
        entry.setdefault("expressions", ["neutral", "happy", "angry", "shocked"])
        entry.setdefault("rendering_traits",
                         f"{self.character_medium}; line art: "
                         f"{self.character_spec.get('line_art', '')}; shading: "
                         f"{self.character_spec.get('shading_style', '')}")
        return [entry]

    def environment_entries(self) -> list[dict]:
        """Every recurring location; falls back to the v1 single spec."""
        if self.environments:
            return self.environments
        entry = dict(self.environment_spec)
        entry.setdefault("name", self.environment_spec.get("setting", "Main location"))
        entry.setdefault("rendering_traits",
                         f"{self.environment_medium}; textures: "
                         f"{self.environment_spec.get('texture_detail', '')}")
        return [entry]

    def lighting_variants(self, entry: dict | None = None) -> list[str]:
        """Configured lighting/weather variants (default day/night/snow/rain).

        Per-environment list wins, then top-level, then lighting_spec.
        """
        for source in (entry or {}, self.extras, self.lighting_spec):
            for key in ("lighting_variants", "variants",
                        "lighting_weather_variants"):
                if source.get(key):
                    return normalize_lighting_variants(source[key])
        return list(DEFAULT_LIGHTING_VARIANTS)

    @property
    def has_branding(self) -> bool:
        return bool(self.branding.get("present")) and bool(
            str(self.branding.get("description", "")).strip())

    def to_dict(self) -> dict:
        out = {
            "character_medium": self.character_medium,
            "environment_medium": self.environment_medium,
            "character_spec": dict(self.character_spec),
            "environment_spec": dict(self.environment_spec),
            "lighting_spec": dict(self.lighting_spec),
        }
        if self.characters:
            out["characters"] = self.characters
        if self.environments:
            out["environments"] = self.environments
        if self.props:
            out["props"] = self.props
        if self.branding:
            out["branding"] = self.branding
        out.update(self.extras)
        # Always carry the configured variants so packs/manifests agree.
        out.setdefault("lighting_variants", self.lighting_variants())
        return out


def _check_section(data: dict, name: str, fields: tuple, errors: list) -> dict:
    section = data.get(name)
    if not isinstance(section, dict):
        errors.append(f"{name}: missing or not an object")
        return {}
    out = {}
    for f in fields:
        v = section.get(f)
        if not isinstance(v, str) or not v.strip():
            errors.append(f"{name}.{f}: missing or empty (must be a non-empty string)")
        else:
            out[f] = v.strip()
    return out


def validate_master_sheet(data) -> MasterSheet:
    """Validate a parsed master_sheet.json dict. Returns a MasterSheet.

    Raises SchemaError listing every problem found (not just the first).
    Extra keys are ignored so hand-edited files can carry notes.
    """
    if not isinstance(data, dict):
        raise SchemaError("master_sheet must be a JSON object")
    errors: list[str] = []

    cm = data.get("character_medium")
    if not isinstance(cm, str) or not cm.strip():
        errors.append("character_medium: must be a non-empty style descriptor "
                      f"(known examples: {list(CHARACTER_MEDIUMS)}; any other "
                      "animation style descriptor is accepted)")
    em = data.get("environment_medium")
    if not isinstance(em, str) or not em.strip():
        errors.append("environment_medium: must be a non-empty style descriptor "
                      f"(known examples: {list(ENVIRONMENT_MEDIUMS)}; any other "
                      "animation style descriptor is accepted)")

    character = _check_section(data, "character_spec", CHARACTER_FIELDS, errors)
    environment = _check_section(data, "environment_spec", ENVIRONMENT_FIELDS, errors)
    lighting = _check_section(data, "lighting_spec", LIGHTING_FIELDS, errors)

    palette = (data.get("lighting_spec") or {}).get("dominant_hex_palette")
    if not isinstance(palette, list) or not palette:
        errors.append("lighting_spec.dominant_hex_palette: must be a non-empty list of #RRGGBB strings")
    else:
        bad = [c for c in palette if not (isinstance(c, str) and _HEX_RE.match(c))]
        if bad:
            errors.append(f"lighting_spec.dominant_hex_palette: invalid hex colours {bad!r}")
        lighting["dominant_hex_palette"] = [c.upper() for c in palette if isinstance(c, str)]
    raw_lighting = data.get("lighting_spec") or {}
    for key in ("lighting_variants", "variants"):
        if raw_lighting.get(key):
            lighting["lighting_variants"] = normalize_lighting_variants(
                raw_lighting[key])
            break

    characters = _check_entries(data, "characters", CHARACTER_ENTRY_FIELDS, errors)
    environments = _check_entries(data, "environments",
                                  ENVIRONMENT_ENTRY_FIELDS, errors)
    props = _check_entries(data, "props", PROP_ENTRY_FIELDS, errors)
    branding = data.get("branding") or {}
    if not isinstance(branding, dict):
        errors.append("branding: must be an object")
        branding = {}
    elif branding.get("present") and not str(branding.get("description", "")).strip():
        errors.append("branding.description: required when branding.present is true")
    known = {"character_medium", "environment_medium", "character_spec",
             "environment_spec", "lighting_spec", "characters",
             "environments", "props", "branding", "lighting_variants"}
    extras = {k: v for k, v in data.items() if k not in known}
    if data.get("lighting_variants"):
        extras["lighting_variants"] = normalize_lighting_variants(
            data["lighting_variants"])

    if errors:
        raise SchemaError("Invalid master_sheet.json:\n  - " + "\n  - ".join(errors))
    return MasterSheet(cm, em, character, environment, lighting,
                       characters, environments, props, branding, extras)


def _check_entries(data: dict, name: str, fields: tuple, errors: list) -> list:
    """Validate an optional v2 list section (characters/environments/props)."""
    entries = data.get(name)
    if entries is None:
        return []
    if not isinstance(entries, list):
        errors.append(f"{name}: must be a list")
        return []
    out = []
    for i, entry in enumerate(entries):
        if not isinstance(entry, dict):
            errors.append(f"{name}[{i}]: must be an object")
            continue
        for f in fields:
            v = entry.get(f)
            if not isinstance(v, str) or not v.strip():
                errors.append(f"{name}[{i}].{f}: missing or empty "
                              "(must be a non-empty string)")
        out.append(dict(entry))
    return out


def todo_fields(sheet: MasterSheet) -> list[str]:
    """Fields still containing TODO placeholders from the manual template."""
    out = []

    def scan(prefix, node):
        if isinstance(node, dict):
            for k, v in node.items():
                scan(f"{prefix}.{k}" if prefix else k, v)
        elif isinstance(node, list):
            for i, v in enumerate(node):
                scan(f"{prefix}[{i}]", v)
        elif isinstance(node, str) and node.strip().upper().startswith("TODO"):
            out.append(prefix)

    scan("", sheet.to_dict())
    return out


def template_sheet(palette: list[str] | None = None) -> dict:
    """A fill-in-the-blanks master_sheet for manual / agent mode."""
    return {
        "character_medium": "3D_stylized",
        "environment_medium": "3D_stylized",
        "character_spec": {
            "archetype": "TODO: e.g. young adventurer hero",
            "proportions": "TODO: e.g. 3 heads tall, oversized blocky head",
            "line_art": "TODO: e.g. none, or uniform 4px solid black outline",
            "shading_style": "TODO: e.g. soft PBR subsurface, or completely flat unshaded fills",
            "face_and_hair": "TODO: eye shape, brow, hair silhouette, skin hex",
            "outfit_and_accessories": "TODO: every garment/prop with exact hex colours",
        },
        "environment_spec": {
            "setting": "TODO: where the scene takes place",
            "architecture_and_props": "TODO: buildings, background props",
            "camera_lens": "TODO: e.g. 35mm, eye-level, shallow depth of field",
            "texture_detail": "TODO: surface textures and detail level",
        },
        "lighting_spec": {
            "key_light": "TODO: direction, intensity, colour temperature",
            "rim_and_fill": "TODO: rim light and fill description",
            "shadow_quality": "TODO: e.g. soft ambient occlusion / hard crisp / none",
            "dominant_hex_palette": palette or ["#000000", "#FFFFFF"],
        },
        # Lighting/weather variants generated for every environment +
        # the lighting sheet (same geometry/composition/style, only
        # lighting/weather changes). Add "sunset"/"golden_hour" etc.
        # here, or per-environment, to change the set.
        "lighting_variants": list(DEFAULT_LIGHTING_VARIANTS),
        # v2: one entry per recurring character / location you can see in
        # the keyframes. Duplicate entries as needed; delete props/branding
        # entries that do not appear. Rule: every expression keeps the face
        # features (mustache, hair, glasses).
        "characters": [{
            "name": "TODO: character name or role, e.g. The Officer",
            "archetype": "TODO: e.g. stern police officer, main character",
            "proportions": "TODO: e.g. 2.5 heads tall, stick-thin limbs, oversized round head",
            "face_features": "TODO: mustache, hair, glasses, eyes, brows, skin hex — locked in every expression",
            "outfit_and_accessories": "TODO: every garment/prop with exact hex colours",
            "signature_detail": "TODO: the one detail to close-up, e.g. officer cap with gold badge",
            "rendering_traits": "TODO: exact rendering traits — proportions in head-units, line weight/colour, shading model, texture/grain, eye/mouth construction",
            "expressions": ["neutral", "happy", "angry", "shocked"],
            "source_keyframes": ["TODO: keyframe filenames this character appears in"],
        }],
        "environments": [{
            "name": "TODO: location name, e.g. Castle wall at night",
            "setting": "TODO: where it is, time of day",
            "architecture_and_props": "TODO: buildings, background props, materials",
            "camera_lens": "TODO: e.g. wide-angle 24mm, slight low angle",
            "texture_detail": "TODO: surface textures and detail level",
            "rendering_traits": "TODO: exact environment construction, materials, texture/grain, lighting direction/temperature/shadow hardness",
            "source_keyframes": ["TODO: keyframe filenames for this location"],
        }],
        "props": [{
            "name": "TODO: recurring prop, e.g. officer cap",
            "description": "TODO: shape, materials, exact hex colours",
            "owner": "TODO: which character carries it, or 'set dressing'",
        }],
        "branding": {
            "present": False,
            "name": "",
            "description": "none recorded yet — if a channel logo appears in "
                           "the keyframes, set present to true and describe "
                           "lettering, colours, outline and background here",
        },
    }


try:  # Optional: pydantic mirrors, only if the user installs pydantic.
    from pydantic import BaseModel

    class _CharacterSpec(BaseModel):
        archetype: str
        proportions: str
        line_art: str
        shading_style: str
        face_and_hair: str
        outfit_and_accessories: str

    class _EnvironmentSpec(BaseModel):
        setting: str
        architecture_and_props: str
        camera_lens: str
        texture_detail: str

    class _LightingSpec(BaseModel):
        key_light: str
        rim_and_fill: str
        shadow_quality: str
        dominant_hex_palette: list[str]

    class MasterSheetModel(BaseModel):
        character_medium: str
        environment_medium: str
        character_spec: _CharacterSpec
        environment_spec: _EnvironmentSpec
        lighting_spec: _LightingSpec

except Exception:  # pragma: no cover - pydantic is optional
    MasterSheetModel = None

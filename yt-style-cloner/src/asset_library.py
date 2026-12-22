"""Asset library — the final phase: sheets become versioned, rigged,
reusable assets that animation picks from, instead of regenerating (and
drifting) every shot. This is the Creatorize-style consistency layer.

    workspace sheets -> verify -> build_asset_library -> rig2d/rig3d
    -> asset_library/ (index.json + per-asset folders) -> plan_shot

Free/local only. The host agent (Antigravity/OpenCode) sees frames and
generates panels/parts via MCP; this module does registration,
versioning, search, rig packages, shot planning and pack export/import.
The MCP server is local code the host agent calls — it does not connect
the host to Muse personally.
"""
from __future__ import annotations

import hashlib
import io
import json
import os
import re
import shutil
import zipfile
from datetime import datetime, timezone
from pathlib import Path

from common import (PROJECT_ROOT, PipelineError, load_settings, read_json,
                    slugify, workspace_for, write_json)
from config.schemas import (EXACTNESS_RULE, FACE_FEATURES_RULE,
                            medium_branch, validate_master_sheet)
import rigs
from sheet_set import build_sheet_manifest, character_palette

LIBRARY_VERSION = 1
IMAGE_EXTS = (".png", ".jpg", ".jpeg", ".webp")
HEX_RE = re.compile(r"#[0-9A-Fa-f]{6}\b")


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def library_root(library_dir=None) -> Path:
    if library_dir:
        return Path(library_dir)
    override = os.environ.get("YT_STYLE_CLONER_LIBRARY_DIR", "").strip()
    if override:
        return Path(override)
    return PROJECT_ROOT / "asset_library"


def _index_path(root: Path) -> Path:
    return Path(root) / "index.json"


def _load_index(root: Path) -> dict:
    path = _index_path(root)
    if path.is_file():
        try:
            data = read_json(path)
            if isinstance(data, dict) and isinstance(data.get("assets"), list):
                return data
        except Exception:
            pass
    return {"version": LIBRARY_VERSION, "updated_at": None, "assets": []}


def _summary(asset: dict) -> dict:
    return {
        "asset_id": asset["asset_id"], "type": asset["type"],
        "name": asset["name"], "version": asset["version"],
        "medium": asset.get("medium"), "palette": asset.get("palette"),
        "verification_status": (asset.get("verification") or {}).get("status"),
        "identity_anchor": asset.get("identity_anchor"),
        "lighting_variants": [v.get("variant") for v in
                              asset.get("lighting_variants") or []],
        "tags": asset.get("tags") or [],
        "source": asset.get("source"),
        "rigs": {k: bool(v) for k, v in (asset.get("rigs") or {}).items()},
        "updated_at": asset.get("updated_at"),
        "folder": f"assets/{asset['asset_id']}",
    }


def _write_index(root: Path) -> dict:
    root = Path(root)
    assets = []
    assets_dir = root / "assets"
    if assets_dir.is_dir():
        for folder in sorted(assets_dir.iterdir()):
            asset_json = folder / "asset.json"
            if asset_json.is_file():
                try:
                    assets.append(_summary(read_json(asset_json)))
                except Exception:
                    continue
    index = {"version": LIBRARY_VERSION, "updated_at": _now(),
             "asset_count": len(assets), "assets": assets}
    write_json(_index_path(root), index)
    return index


def _asset_dir(root: Path, asset_id: str) -> Path:
    if not re.match(r"^[A-Za-z0-9._-]+$", asset_id or ""):
        raise PipelineError(f"Bad asset_id: {asset_id!r}")
    return Path(root) / "assets" / asset_id


def _hexes_from(obj) -> list[str]:
    found: list[str] = []
    for match in HEX_RE.findall(json.dumps(obj or {})):
        code = match.upper()
        if code not in found:
            found.append(code)
    return found


def _find_image(base: Path, rel: str) -> Path | None:
    if not rel:
        return None
    candidate = Path(base) / rel
    if candidate.is_file():
        return candidate
    stem = candidate.with_suffix("")
    for ext in IMAGE_EXTS:
        alt = stem.with_suffix(ext)
        if alt.is_file():
            return alt
    return None


def _verification_for(sheet_id: str, panel_id: str | None,
                      log: dict | None) -> dict:
    panels = [p for p in (log or {}).get("panels", [])
              if p.get("sheet_id") == sheet_id
              and (panel_id is None or p.get("panel_id") == panel_id)]
    counts = {"pass": 0, "fail": 0, "pending": 0,
              "pending_review": 0, "not_exact": 0}
    for panel in panels:
        status = str(panel.get("status", "pending")).lower()
        counts[status if status in counts else "pending"] += 1
    if not panels:
        status = "unverified"
    elif counts["not_exact"]:
        status = "not_exact"
    elif counts["fail"]:
        status = "failed"
    elif counts["pending_review"] and not counts["pending"]:
        status = "pending_review"
    elif counts["pending"] or counts["pending_review"]:
        status = "pending"
    else:
        status = "verified"
    return {"status": status, "counts": counts,
            "panels": [{"panel_id": p.get("panel_id"),
                        "status": p.get("status"),
                        "scores": p.get("scores"),
                        "correction_note": p.get("correction_note")}
                       for p in panels],
            "rule": ("verified = every panel passed the scored source "
                     "comparison (all checks >= 4); anything else must "
                     "not be picked for animation silently")}


def _content_hash(asset_core: dict, image_hashes: dict) -> str:
    payload = json.dumps({"core": asset_core, "images": image_hashes},
                         sort_keys=True, default=str)
    return hashlib.sha256(payload.encode()).hexdigest()[:16]


def _register(root: Path, asset: dict, copies: list[tuple[Path, str]],
              ) -> dict:
    """Write/update one asset folder with versioning. copies =
    [(source_path, relative_dest)] images to copy in."""
    folder = _asset_dir(root, asset["asset_id"])
    folder.mkdir(parents=True, exist_ok=True)
    image_hashes = {}
    for source, rel in copies:
        dest = folder / rel
        dest.parent.mkdir(parents=True, exist_ok=True)
        if Path(source).resolve() != dest.resolve():
            shutil.copyfile(source, dest)
        image_hashes[rel] = hashlib.sha256(
            dest.read_bytes()).hexdigest()[:16]
    core = {k: asset.get(k) for k in
            ("type", "name", "medium", "style_spec", "palette",
             "verification", "tags", "source", "lighting_variants")}
    asset["content_hash"] = _content_hash(core, image_hashes)
    existing_path = folder / "asset.json"
    action = "created"
    if existing_path.is_file():
        existing = read_json(existing_path)
        asset["created_at"] = existing.get("created_at") or asset["created_at"]
        # keep rig/package state across re-registration
        for key in ("rigs", "environment_package", "prop_package"):
            if existing.get(key) and not asset.get(key):
                asset[key] = existing[key]
        if existing.get("content_hash") == asset["content_hash"]:
            asset["version"] = existing.get("version", 1)
            action = "unchanged"
        else:
            asset["version"] = int(existing.get("version", 1)) + 1
            archive = folder / "versions" / f"v{existing.get('version', 1)}.json"
            archive.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(existing_path, archive)
            action = "updated"
    asset["updated_at"] = _now()
    write_json(existing_path, asset)
    return {"asset_id": asset["asset_id"], "type": asset["type"],
            "name": asset["name"], "version": asset["version"],
            "action": action,
            "verification_status": asset["verification"]["status"],
            "folder": str(folder)}


def _unique_asset_id(root: Path, base_id: str, workspace_id: str) -> str:
    """Stable id; disambiguate only when another source owns the name."""
    folder = _asset_dir(root, base_id)
    existing = folder / "asset.json"
    if existing.is_file():
        try:
            source = (read_json(existing).get("source") or {})
        except Exception:
            source = {}
        if source.get("workspace_id") not in (None, workspace_id):
            return f"{base_id}-{slugify(workspace_id)}"
    return base_id


def build_library(workspace_id: str, library_dir=None,
                  workspace_base=None, make_rigs: bool = True) -> dict:
    """Register every sheet in a workspace as a library asset.

    Characters/environments/lighting/branding: one asset per sheet.
    Props: one asset per prop. With make_rigs, character assets get
    rig2d + rig3d packages, environments get layers (+Blender blockout
    for 3D), props get attach/variant packages.
    """
    base = Path(workspace_base) if workspace_base else workspace_for(workspace_id)
    if not base.is_dir():
        raise PipelineError(f"Workspace not found: {base} — ingest first.")
    spec_path = base / "02_metadata" / "master_sheet.json"
    if not spec_path.is_file():
        raise PipelineError("No master_sheet.json — ingest + save_spec first.")
    spec_data = read_json(spec_path)
    sheet = validate_master_sheet(spec_data)
    manifest_path = base / "03_reference_sheets" / "sheet_manifest.json"
    manifest = read_json(manifest_path) if manifest_path.is_file() \
        else build_sheet_manifest(sheet, base)
    log_path = base / "02_metadata" / "verification_log.json"
    log = read_json(log_path) if log_path.is_file() else None
    root = library_root(library_dir)
    root.mkdir(parents=True, exist_ok=True)

    characters = {slugify(e.get("name", "")): e
                  for e in sheet.character_entries()}
    environments = {slugify(e.get("name", "")): e
                    for e in sheet.environment_entries()}
    props_by_slug = {slugify(p.get("name", "")): p for p in sheet.props}
    lighting_palette = (sheet.lighting_spec.get("dominant_hex_palette")
                        or [])
    registered = []

    for sheet_row in manifest.get("sheets", []):
        kind = sheet_row.get("kind")
        sheet_id = sheet_row.get("sheet_id", "")
        subject = sheet_row.get("subject") or sheet_id
        # (type, name, entry, panel_id_or_None, palette)
        items = []
        if kind == "character":
            entry = characters.get(slugify(subject), {})
            items.append(("character", subject, entry, None,
                          sheet_row.get("character_palette")
                          or character_palette(entry)))
        elif kind == "environment":
            entry = environments.get(slugify(subject), {})
            items.append(("environment", subject, entry, None,
                          _hexes_from(entry) or lighting_palette))
        elif kind == "lighting":
            items.append(("lighting", "Lighting", dict(sheet.lighting_spec),
                          None, lighting_palette))
        elif kind == "branding":
            items.append(("branding", subject or "Branding",
                          dict(sheet.branding), None,
                          _hexes_from(sheet.branding) or lighting_palette))
        elif kind == "props":
            for panel in sheet_row.get("panels", []):
                entry = props_by_slug.get(panel["panel_id"], {})
                items.append(("prop", entry.get("name") or panel["panel_id"],
                              entry, panel["panel_id"],
                              _hexes_from(entry)))
        else:
            continue

        for asset_type, name, entry, only_panel, palette in items:
            base_id = f"{asset_type}_{slugify(name)}"
            asset_id = _unique_asset_id(root, base_id, workspace_id)
            copies: list[tuple[Path, str]] = []
            panels = []
            for panel in sheet_row.get("panels", []):
                if only_panel and panel["panel_id"] != only_panel:
                    continue
                found = _find_image(base, panel.get("expected_image", ""))
                rel = f"panels/{panel['panel_id']}.png"
                if found:
                    copies.append((found, rel))
                panels.append({"panel_id": panel["panel_id"],
                               "label": panel.get("label"),
                               "path": rel if found else None,
                               "expected_path": panel.get("expected_image"),
                               "exists": bool(found)})
            sheet_image = _find_image(base, sheet_row.get("output_image", ""))
            if sheet_image:
                copies.append((sheet_image, "sheet.png"))
            hero = next((p for p in panels if p["panel_id"] == "hero"), None)
            anchor = None
            if asset_type == "character":
                anchor = {"panel_id": "hero",
                          "path": hero["path"] if hero and hero["exists"]
                          else None,
                          "exists": bool(hero and hero["exists"]),
                          "role": "identity anchor — locked reference for "
                                  "every shot this asset appears in"}
                if anchor["exists"]:
                    copies.append((_find_image(
                        base, next(p["expected_image"]
                                   for p in sheet_row["panels"]
                                   if p["panel_id"] == "hero")),
                        "identity_anchor.png"))
                    anchor["path"] = "identity_anchor.png"
            variant_rows = [{
                "variant": panel["lighting_variant"],
                "panel_id": panel["panel_id"],
                "label": panel.get("label"),
                "path": next((row["path"] for row in panels
                              if row["panel_id"] == panel["panel_id"]), None),
                "expected_path": panel.get("expected_image"),
                "exists": bool(_find_image(
                    base, panel.get("expected_image", ""))),
            } for panel in sheet_row.get("panels", [])
                if panel.get("lighting_variant")
                and (only_panel is None
                     or panel["panel_id"] == only_panel)]
            tags = sorted({asset_type, sheet.character_medium,
                           sheet.environment_medium,
                           sheet_row.get("branch", ""), workspace_id,
                           *slugify(name).split("-"),
                           *([slugify(entry.get("owner"))]
                             if entry.get("owner") else []),
                           *[f"lighting-{v['variant']}"
                             for v in variant_rows]} - {""})
            asset = {
                "asset_id": asset_id, "type": asset_type, "name": name,
                "version": 1, "created_at": _now(), "updated_at": _now(),
                "source": {"workspace_id": workspace_id,
                           "sheet_id": sheet_id,
                           "source_keyframes":
                               sheet_row.get("source_keyframes") or []},
                "medium": {
                    "character_medium": sheet.character_medium,
                    "environment_medium": sheet.environment_medium,
                    "character_branch": sheet.character_branch,
                    "environment_branch": sheet.environment_branch,
                    "branch": sheet_row.get("branch"),
                    "hybrid": sheet.is_hybrid,
                },
                "style_spec": entry,
                "palette": palette,
                "identity_anchor": anchor,
                "sheet": {"path": "sheet.png" if sheet_image else None,
                          "exists": bool(sheet_image),
                          "expected_path": sheet_row.get("output_image")},
                "panels": panels,
                # Environment + lighting assets carry their day/night/
                # snow/rain (etc.) variant panels; characters: [].
                "lighting_variants": variant_rows,
                "verification": _verification_for(sheet_id, only_panel, log),
                "tags": tags,
                "rigs": {},
                "exactness_rule": EXACTNESS_RULE,
                "face_features_rule": FACE_FEATURES_RULE,
            }
            result = _register(root, asset, copies)
            folder = _asset_dir(root, asset_id)
            if make_rigs:
                stored = read_json(folder / "asset.json")
                if asset_type == "character":
                    stored["rigs"] = {
                        "rig2d": rigs.build_rig2d(stored, folder),
                        "rig3d": rigs.build_rig3d(stored, folder),
                    }
                elif asset_type == "environment":
                    stored["environment_package"] = \
                        rigs.build_environment_package(
                            stored, folder, sheet.lighting_spec)
                elif asset_type == "prop":
                    stored["prop_package"] = rigs.build_prop_package(
                        stored, folder)
                write_json(folder / "asset.json", stored)
                result["rigs"] = list((stored.get("rigs") or {}).keys())
            registered.append(result)

    index = _write_index(root)
    return {"library_dir": str(root), "workspace_id": workspace_id,
            "registered": registered, "asset_count": index["asset_count"],
            "next_step": ("Assets are in the library. Animation picks "
                          "from here with plan_shot — verified assets "
                          "only, missing/unverified fails loudly instead "
                          "of regenerating identity. " + EXACTNESS_RULE)}


# ------------------------------------------------------------ list / search

def list_assets(library_dir=None, asset_type: str | None = None) -> dict:
    root = library_root(library_dir)
    index = _load_index(root)
    assets = index.get("assets", [])
    if asset_type:
        assets = [a for a in assets if a.get("type") == asset_type]
    return {"library_dir": str(root), "assets": assets,
            "count": len(assets)}


def search_assets(query: str = "", library_dir=None,
                  asset_type: str | None = None, tag: str | None = None,
                  medium: str | None = None) -> dict:
    root = library_root(library_dir)
    needle = str(query or "").lower()
    results = []
    for asset in _load_index(root).get("assets", []):
        if asset_type and asset.get("type") != asset_type:
            continue
        if tag and tag.lower() not in [t.lower()
                                       for t in asset.get("tags", [])]:
            continue
        if medium:
            mediums = json.dumps(asset.get("medium") or {}).lower()
            if medium.lower() not in mediums:
                continue
        haystack = " ".join([asset.get("asset_id", ""), asset.get("name", ""),
                             asset.get("type", ""),
                             " ".join(asset.get("tags", []))]).lower()
        if needle and needle not in haystack:
            continue
        results.append(asset)
    return {"library_dir": str(root), "query": query, "assets": results,
            "count": len(results)}


def resolve_asset(ref: str, library_dir=None,
                  asset_type: str | None = None) -> dict:
    """Resolve by exact asset_id, else unique name/slug match. Loud fail."""
    root = library_root(library_dir)
    assets = _load_index(root).get("assets", [])
    if asset_type:
        assets = [a for a in assets if a.get("type") == asset_type]
    ref = str(ref or "").strip()
    exact = [a for a in assets if a["asset_id"] == ref]
    if exact:
        return read_json(_asset_dir(root, exact[0]["asset_id"]) / "asset.json")
    slug = slugify(ref)
    matches = [a for a in assets
               if slugify(a["name"]) == slug
               or a["asset_id"].endswith("_" + slug)]
    if len(matches) == 1:
        return read_json(_asset_dir(root, matches[0]["asset_id"])
                         / "asset.json")
    available = ", ".join(f"{a['asset_id']} ({a['name']})" for a in assets) \
        or "(library is empty — build_asset_library first)"
    if not matches:
        raise PipelineError(
            f"Asset not in library: {ref!r}"
            + (f" (type={asset_type})" if asset_type else "")
            + f". Available: {available}. Animation picks from the "
              "library — build/verify the asset first instead of "
              "regenerating it silently.")
    raise PipelineError(
        f"Ambiguous asset {ref!r}: matches "
        + ", ".join(a["asset_id"] for a in matches)
        + ". Use the exact asset_id.")


def get_asset(ref: str, library_dir=None) -> dict:
    root = library_root(library_dir)
    asset = resolve_asset(ref, root)
    asset = dict(asset)
    asset["folder"] = str(_asset_dir(root, asset["asset_id"]))
    asset["library_dir"] = str(root)
    return asset


def make_rig(ref: str, kind: str, library_dir=None) -> dict:
    root = library_root(library_dir)
    asset = resolve_asset(ref, root, asset_type="character")
    folder = _asset_dir(root, asset["asset_id"])
    if kind == "rig2d":
        result = rigs.build_rig2d(asset, folder)
    elif kind == "rig3d":
        result = rigs.build_rig3d(asset, folder)
    else:
        raise PipelineError(f"Unknown rig kind: {kind!r} (rig2d|rig3d)")
    asset.setdefault("rigs", {})[kind] = result
    write_json(folder / "asset.json", asset)
    _write_index(root)
    return {"asset_id": asset["asset_id"], "kind": kind, **result,
            "folder": str(folder)}


def save_asset_part(ref: str, slot: str, data: bytes | None = None,
                    source_path: str | None = None,
                    library_dir=None) -> dict:
    """Save a host-generated part/layer/variant image into an asset.

    Slot names: rig2d part slots (head, torso_outfit, ...), expression
    faces (expression_happy), mouth shapes (mouth_open), environment
    layers (layer_background), prop variants (variant_held). Re-renders
    rig2d previews when a character part lands.
    """
    root = library_root(library_dir)
    asset = resolve_asset(ref, root)
    folder = _asset_dir(root, asset["asset_id"])
    if data is None and source_path:
        source = Path(source_path)
        if not source.is_file():
            raise PipelineError(f"source_path not found: {source}")
        data = source.read_bytes()
    if not data:
        raise PipelineError("Give image_base64 or source_path for the part.")
    from PIL import Image
    try:
        img = Image.open(io.BytesIO(data))
        img.verify()
    except Exception as exc:
        raise PipelineError(f"Part is not a readable image: {exc}")
    slot = str(slot or "").strip()
    if slot.startswith("expression_"):
        rel = f"rig2d/expressions/{slugify(slot[len('expression_'):])}.png"
    elif slot.startswith("mouth_"):
        rel = f"rig2d/expressions/{slot}.png"
    elif slot.startswith("layer_"):
        rel = f"environment/layers/{slot[len('layer_'):]}.png"
    elif slot.startswith("variant_"):
        rel = f"prop/variants/{slot[len('variant_'):]}.png"
    elif re.match(r"^[A-Za-z0-9._-]+$", slot):
        rel = f"rig2d/parts/{slot}.png"
    else:
        raise PipelineError(f"Bad slot name: {slot!r}")
    dest = folder / rel
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_bytes(data)
    result = {"ok": True, "asset_id": asset["asset_id"], "slot": slot,
              "path": rel, "folder": str(folder)}
    rig_path = folder / "rig2d" / "rig.json"
    if rig_path.is_file() and rel.startswith("rig2d/"):
        rig = read_json(rig_path)
        for row in rig.get("slots", []):
            if row["part_path"] == rel:
                row["part_exists"] = True
        for row in rig.get("expressions", []) + rig.get("mouth_shapes", []):
            if row.get("path") == rel:
                row["exists"] = True
        previews = {}
        for pose_name in ("idle", "walk_contact_l", "point", "hold_prop"):
            out = folder / "rig2d" / "previews" / f"{pose_name}.png"
            rigs.render_pose_preview(rig, rig["poses"][pose_name], out,
                                     asset_dir=folder)
            previews[pose_name] = f"rig2d/previews/{pose_name}.png"
        rig["previews"] = previews
        write_json(rig_path, rig)
        result["previews"] = previews
    return result


# --------------------------------------------------------- export / import

def export_pack(dest_path, refs: list[str] | None = None,
                library_dir=None) -> dict:
    root = library_root(library_dir)
    if refs:
        ids = [resolve_asset(ref, root)["asset_id"] for ref in refs]
    else:
        ids = [a["asset_id"] for a in _load_index(root).get("assets", [])]
    if not ids:
        raise PipelineError("Nothing to export — library is empty.")
    dest = Path(dest_path)
    dest.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(dest, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("asset_pack.json", json.dumps(
            {"version": LIBRARY_VERSION, "exported_at": _now(),
             "asset_ids": ids}, indent=2))
        for asset_id in ids:
            folder = _asset_dir(root, asset_id)
            for path in sorted(folder.rglob("*")):
                if path.is_file():
                    zf.write(path, f"assets/{asset_id}/"
                             + path.relative_to(folder).as_posix())
    return {"ok": True, "zip_path": str(dest), "asset_ids": ids,
            "bytes": dest.stat().st_size}


def import_pack(zip_path, library_dir=None) -> dict:
    root = library_root(library_dir)
    source = Path(zip_path)
    if not source.is_file():
        raise PipelineError(f"Asset pack not found: {source}")
    imported = []
    with zipfile.ZipFile(source) as zf:
        names = zf.namelist()
        asset_ids = sorted({n.split("/")[1] for n in names
                            if n.startswith("assets/")
                            and len(n.split("/")) > 2})
        if not asset_ids:
            raise PipelineError("Not an asset pack: no assets/<id>/ entries.")
        for asset_id in asset_ids:
            if not re.match(r"^[A-Za-z0-9._-]+$", asset_id):
                raise PipelineError(f"Bad asset id in pack: {asset_id!r}")
            folder = _asset_dir(root, asset_id)
            existing_version = 0
            existing_hash = None
            if (folder / "asset.json").is_file():
                existing = read_json(folder / "asset.json")
                existing_version = int(existing.get("version", 1))
                existing_hash = existing.get("content_hash")
            for name in names:
                if not name.startswith(f"assets/{asset_id}/") \
                        or name.endswith("/"):
                    continue
                rel = name[len(f"assets/{asset_id}/"):]
                dest = (folder / rel).resolve()
                if not str(dest).startswith(str(folder.resolve())):
                    raise PipelineError(f"Unsafe path in pack: {name}")
                dest.parent.mkdir(parents=True, exist_ok=True)
                dest.write_bytes(zf.read(name))
            asset = read_json(folder / "asset.json")
            if existing_hash and existing_hash != asset.get("content_hash"):
                asset["version"] = existing_version + 1
                asset["updated_at"] = _now()
                write_json(folder / "asset.json", asset)
                action = "updated"
            elif existing_hash:
                action = "unchanged"
            else:
                action = "created"
            imported.append({"asset_id": asset_id, "action": action,
                             "version": asset.get("version", 1)})
    index = _write_index(root)
    return {"ok": True, "library_dir": str(root), "imported": imported,
            "asset_count": index["asset_count"]}

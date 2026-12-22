"""Sheet-set definition, prompt rendering, verification log, agent packet.

The sheet set mirrors Samuel's screenshot canvas:
  - character sheet per recurring character: hero (large, left),
    turnaround front/3-4/side/back, 4 expression busts, signature-detail
    close-up, palette bar;
  - environment sheet per recurring location: empty plate + angle variants;
  - lighting sheet; props sheet; branding/logo sheet when a logo is present.

Verification is source comparison, per panel, with the tightened rule:
every expression keeps the face features (mustache, hair, glasses).
"""
from __future__ import annotations

import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from common import (PipelineError, load_prompt, read_json, rel_to,  # noqa: E402
                    render_prompt, slugify, write_json)
from config.schemas import (EXACTNESS_RULE, FACE_FEATURES_RULE,  # noqa: E402
                            LIGHTING_VARIANT_DESCRIPTIONS)

VERIFICATION_CHECKS = ("source_comparison", "face_features", "proportions",
                       "outfit", "palette", "line_shading", "medium")
# Scored checklist: each check 0-5 (5 = indistinguishable from source).
# A panel passes only when every check scores >= PASS_SCORE.
PASS_SCORE = 4
MAX_REGENERATIONS = 3  # retries per failing panel (settings: verify.max_regenerations)

CHARACTER_PANELS = [
    ("hero", "Hero pose",
     "Large full-body front-facing hero pose, neutral standing stance, "
     "whole character in frame with margin."),
    ("turnaround_front", "Turnaround — front",
     "Full-body front view, neutral stance, arms relaxed at sides."),
    ("turnaround_3q", "Turnaround — 3/4",
     "Full-body three-quarter view (turned 45 degrees), neutral stance."),
    ("turnaround_side", "Turnaround — side profile",
     "Full-body exact side profile view, neutral stance."),
    ("turnaround_back", "Turnaround — back",
     "Full-body back view, neutral stance; back of outfit/hat/hair exactly "
     "as the design implies."),
    ("expression_neutral", "Expression — neutral",
     "Close-up head bust, neutral expression."),
    ("expression_happy", "Expression — happy",
     "Close-up head bust, happy expression (smile, raised cheeks)."),
    ("expression_angry", "Expression — angry",
     "Close-up head bust, angry expression (lowered brows, tight mouth)."),
    ("expression_shocked", "Expression — shocked",
     "Close-up head bust, shocked expression (wide eyes, open mouth)."),
    ("signature_detail", "Signature detail close-up",
     "Extreme close-up of the signature detail only, filling the frame."),
    ("palette_bar", "Palette bar",
     "Horizontal colour palette bar with the exact hex colours, labelled."),
]

ENVIRONMENT_PANELS = [
    ("empty_plate", "Empty environment plate",
     "The location with NO characters, space behind them completed."),
    ("angle_wide", "Wide establishing angle", "Wider camera, same location."),
    ("angle_close", "Close detail angle", "Closer camera on key details."),
    ("angle_reverse", "Reverse angle", "Opposite/reverse camera direction."),
]

def lighting_variant_panels(sheet, entry=None):
    """First-class lighting/weather variant panels (Samuel: day, night,
    snow, raining, ...). Same environment geometry/composition/style —
    ONLY the lighting/weather changes. Configurable in the spec via
    lighting_variants (default day/night/snow/rain)."""
    panels = []
    for variant in sheet.lighting_variants(entry):
        description = LIGHTING_VARIANT_DESCRIPTIONS.get(
            variant, f"{variant.replace('_', ' ')} lighting/weather")
        panels.append((
            f"lighting_{variant}",
            f"Lighting variant — {variant.replace('_', ' ')}",
            f"Lighting/weather variant: {description}. Keep the EXACT "
            "same environment geometry, composition, camera, props, "
            "materials and rendering style as the empty plate / source "
            "keyframe — change ONLY the lighting and weather. No "
            "characters, no redesign, no medium conversion.",
            variant))
    return panels


LIGHTING_PANELS = [
    ("key_only", "Key light only", "Main environment, key light only."),
    ("key_fill", "Key + fill", "Main environment, key and fill."),
    ("full_lighting", "Full lighting with rim",
     "Main environment, full rig including rim light."),
    ("palette_groups", "Palette groups",
     "Base / highlight / shadow colour swatch groups from the source."),
]

BRANDING_PANELS = [
    ("logo_hero", "Logo hero", "Logo large on its original background."),
    ("logo_on_white", "Logo on white", "Logo on a white background."),
    ("logo_on_black", "Logo on black", "Logo on a black background."),
    ("logo_mono", "Monochrome versions",
     "Monochrome black and white versions side by side."),
    ("logo_clearspace", "Clear-space diagram",
     "Logo with minimum clear-space margin marked."),
]


_HEX_RE = re.compile(r"#[0-9A-Fa-f]{6}\b")


def character_palette(entry: dict) -> list[str]:
    """The CHARACTER's own colours, extracted from its spec fields.

    Bug fix (Ricks Clips live test): the palette bar previously used the
    scene's dominant palette, so a character sheet could show sky/mud
    colours instead of the outfit. Hex codes are collected, in order,
    from outfit, face features and signature detail; if the spec has
    none, the prompt instructs sampling the character only.
    """
    hexes: list[str] = []
    for field in ("outfit_and_accessories", "face_features",
                  "signature_detail", "rendering_traits"):
        for match in _HEX_RE.findall(str(entry.get(field, ""))):
            code = match.upper()
            if code not in hexes:
                hexes.append(code)
    return hexes


def _extra_for_character(entry: dict) -> dict:
    extra = {f"character.{k}": (", ".join(v) if isinstance(v, list) else v)
             for k, v in entry.items()}
    palette = character_palette(entry)
    extra["character.palette"] = (
        ", ".join(palette) if palette else
        "sampled from the character's own outfit, face and signature "
        "detail in the source keyframe only (never the scene/background "
        "colours)")
    return extra


def _extra_for_environment(entry: dict) -> dict:
    return {f"environment.{k}": (", ".join(v) if isinstance(v, list) else v)
            for k, v in entry.items()}


def build_sheet_manifest(sheet, base: Path) -> dict:
    """Define every sheet + panel to produce for this master_sheet.

    Paths are relative to the workspace. Panel images are expected at
    03_reference_sheets/panels/<sheet_id>/<panel_id>.png and finished
    sheets at 03_reference_sheets/<sheet_id>_sheet.png.
    """
    data = sheet.to_dict()
    sheets = []

    char_template_name = ("02_sheet_2d.txt" if sheet.character_branch == "2d"
                          else "03_sheet_3d.txt")
    for entry in sheet.character_entries():
        slug = slugify(entry.get("name", "character"))
        sheet_id = f"character_{slug}"
        extra = _extra_for_character(entry)
        panels = []
        for panel_id, label, instruction in CHARACTER_PANELS:
            prompt = render_prompt(
                load_prompt("09_character_panel.txt"), data,
                extra={**extra, "panel_label": label,
                       "panel_instruction": instruction})
            panels.append({
                "panel_id": panel_id, "label": label,
                "prompt": prompt,
                "expected_image": f"03_reference_sheets/panels/{sheet_id}/{panel_id}.png",
                "source_keyframes": entry.get("source_keyframes") or [],
                # Hero is generated first, verified, then locked as the
                # identity anchor reference for every other panel.
                "identity_anchor": (None if panel_id == "hero" else
                                    f"03_reference_sheets/panels/{sheet_id}/hero.png"),
                "generate_order": len(panels) + 1,
            })
        sheets.append({
            "sheet_id": sheet_id, "kind": "character",
            "title": f"{entry.get('name', 'Character')} — character sheet",
            "subject": entry.get("name"),
            "branch": sheet.character_branch,
            "character_palette": character_palette(entry),
            "full_sheet_prompt": render_prompt(
                load_prompt(char_template_name), data, extra=extra),
            "output_image": f"03_reference_sheets/{sheet_id}_sheet.png",
            "source_keyframes": entry.get("source_keyframes") or [],
            "panels": panels,
        })

    for entry in sheet.environment_entries():
        slug = slugify(entry.get("name", "location"))
        sheet_id = f"environment_{slug}"
        extra = _extra_for_environment(entry)
        env_panel_defs = [(pid, label, instr, None)
                          for pid, label, instr in ENVIRONMENT_PANELS]
        env_panel_defs += lighting_variant_panels(sheet, entry)
        panels = [{
            "panel_id": panel_id, "label": label,
            "prompt": render_prompt(load_prompt("05_environment_sheet.txt"),
                                    data, extra=extra)
            + f"\nTHIS PANEL ONLY: {label}. {instruction}",
            "expected_image": f"03_reference_sheets/panels/{sheet_id}/{panel_id}.png",
            "source_keyframes": entry.get("source_keyframes") or [],
            **({"lighting_variant": variant} if variant else {}),
        } for panel_id, label, instruction, variant in env_panel_defs]
        sheets.append({
            "sheet_id": sheet_id, "kind": "environment",
            "title": f"{entry.get('name', 'Location')} — environment sheet",
            "subject": entry.get("name"),
            "branch": sheet.environment_branch,
            "lighting_variants": sheet.lighting_variants(entry),
            "full_sheet_prompt": render_prompt(
                load_prompt("05_environment_sheet.txt"), data, extra=extra),
            "output_image": f"03_reference_sheets/{sheet_id}_sheet.png",
            "source_keyframes": entry.get("source_keyframes") or [],
            "panels": panels,
        })

    sheets.append({
        "sheet_id": "lighting", "kind": "lighting",
        "title": "Lighting sheet", "subject": "lighting",
        "branch": sheet.environment_branch,
        "full_sheet_prompt": render_prompt(
            load_prompt("06_lighting_sheet.txt"), data),
        "output_image": "03_reference_sheets/lighting_sheet.png",
        "source_keyframes": [],
        "lighting_variants": sheet.lighting_variants(),
        "panels": [{
            "panel_id": panel_id, "label": label,
            "prompt": render_prompt(load_prompt("06_lighting_sheet.txt"), data)
            + f"\nTHIS PANEL ONLY: {label}. {instruction}",
            "expected_image": f"03_reference_sheets/panels/lighting/{panel_id}.png",
            "source_keyframes": [],
            **({"lighting_variant": variant} if variant else {}),
        } for panel_id, label, instruction, variant in
            [(pid, label, instr, None)
             for pid, label, instr in LIGHTING_PANELS]
            + lighting_variant_panels(sheet)],
    })

    if sheet.props:
        props_list = "; ".join(
            f"{p.get('name')} ({p.get('description')}"
            + (f", carried by {p['owner']}" if p.get("owner") else "") + ")"
            for p in sheet.props)
        sheets.append({
            "sheet_id": "props", "kind": "props",
            "title": "Props sheet", "subject": "props",
            "branch": sheet.character_branch,
            "full_sheet_prompt": render_prompt(
                load_prompt("07_props_sheet.txt"), data,
                extra={"props_list": props_list}),
            "output_image": "03_reference_sheets/props_sheet.png",
            "source_keyframes": [],
            "panels": [{
                "panel_id": slugify(p.get("name", "prop")),
                "label": f"Prop — {p.get('name')}",
                "prompt": render_prompt(
                    load_prompt("07_props_sheet.txt"), data,
                    extra={"props_list": f"{p.get('name')} ({p.get('description')})"})
                + f"\nTHIS PANEL ONLY: the prop \"{p.get('name')}\" — full "
                  "view, 3/4 view and detail close-up in one panel.",
                "expected_image": "03_reference_sheets/panels/props/"
                                  f"{slugify(p.get('name', 'prop'))}.png",
                "source_keyframes": [],
            } for p in sheet.props],
        })

    if sheet.has_branding:
        extra = {f"branding.{k}": v for k, v in sheet.branding.items()}
        sheets.append({
            "sheet_id": "branding", "kind": "branding",
            "title": f"{sheet.branding.get('name') or 'Channel'} — branding sheet",
            "subject": sheet.branding.get("name"),
            "branch": sheet.character_branch,
            "full_sheet_prompt": render_prompt(
                load_prompt("08_branding_sheet.txt"), data, extra=extra),
            "output_image": "03_reference_sheets/branding_sheet.png",
            "source_keyframes": [],
            "panels": [{
                "panel_id": panel_id, "label": label,
                "prompt": render_prompt(load_prompt("08_branding_sheet.txt"),
                                        data, extra=extra)
                + f"\nTHIS PANEL ONLY: {label}. {instruction}",
                "expected_image": f"03_reference_sheets/panels/branding/{panel_id}.png",
                "source_keyframes": [],
            } for panel_id, label, instruction in BRANDING_PANELS],
        })

    return {
        "version": 2,
        "character_medium": sheet.character_medium,
        "environment_medium": sheet.environment_medium,
        "hybrid": sheet.is_hybrid,
        "face_features_rule": FACE_FEATURES_RULE,
        "exactness_rule": EXACTNESS_RULE,
        "lighting_variants": sheet.lighting_variants(),
        "sheets": sheets,
    }


def write_sheet_prompts(manifest: dict, base: Path) -> dict:
    """Write full-sheet + per-panel prompt files and sheet_manifest.json."""
    out_dir = base / "03_reference_sheets"
    prompt_paths = {}
    for sheet in manifest["sheets"]:
        sheet_dir = out_dir / "prompts" / sheet["sheet_id"]
        sheet_dir.mkdir(parents=True, exist_ok=True)
        full = sheet_dir / "full_sheet_prompt.txt"
        full.write_text(sheet["full_sheet_prompt"] + "\n", encoding="utf-8")
        prompt_paths[sheet["sheet_id"]] = str(full)
        for panel in sheet["panels"]:
            (sheet_dir / f"{panel['panel_id']}_prompt.txt").write_text(
                panel["prompt"] + "\n", encoding="utf-8")
    manifest_path = out_dir / "sheet_manifest.json"
    write_json(manifest_path, manifest)
    return {"manifest_path": str(manifest_path), "prompt_paths": prompt_paths}


# ---------------------------------------------------------- verification log

def verification_log_path(base: Path) -> Path:
    return base / "02_metadata" / "verification_log.json"


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def init_verification_log(base: Path, manifest: dict) -> dict:
    """Create/refresh the per-panel source-comparison log.

    Existing pass/fail results are preserved; new panels start pending.
    """
    path = verification_log_path(base)
    existing = {}
    if path.exists():
        try:
            for entry in read_json(path).get("panels", []):
                existing[(entry.get("sheet_id"), entry.get("panel_id"))] = entry
        except Exception:
            existing = {}
    panels = []
    for sheet in manifest["sheets"]:
        for panel in sheet["panels"]:
            key = (sheet["sheet_id"], panel["panel_id"])
            if key in existing:
                panels.append(existing[key])
                continue
            panels.append({
                "sheet_id": sheet["sheet_id"], "panel_id": panel["panel_id"],
                "label": panel["label"], "subject": sheet.get("subject"),
                "candidate": panel["expected_image"],
                "source_keyframes": panel.get("source_keyframes") or
                                    sheet.get("source_keyframes") or [],
                "status": "pending",
                "checks": {name: "pending" for name in VERIFICATION_CHECKS},
                "scores": {name: None for name in VERIFICATION_CHECKS},
                "score_average": None,
                "max_regenerations": MAX_REGENERATIONS,
                "correction_note": "", "attempts": 0, "updated_at": None,
            })
    log = {
        "version": 2,
        "required_source_comparison": True,
        "face_features_rule": FACE_FEATURES_RULE,
        "exactness_rule": EXACTNESS_RULE,
        "instruction": ("Side-by-side source-vs-generated comparison for "
                        "EVERY panel. Score each check 0-5 (face features, "
                        "proportions, outfit, palette, line/shading, "
                        "medium; 5 = indistinguishable from the source). "
                        f"A panel passes only when every check scores "
                        f">={PASS_SCORE}. On fail, regenerate ONLY that panel "
                        "with a correction note naming the exact drift "
                        f"appended to its prompt, up to {MAX_REGENERATIONS} "
                        "regenerations. A panel still failing after the cap "
                        "is flagged not_exact in the report — never silently "
                        "accepted."),
        "panels": panels,
    }
    log["summary"] = summarise_log(log)
    write_json(path, log)
    return log


def summarise_log(log: dict) -> dict:
    counts = {"pending": 0, "pending_review": 0, "pass": 0,
              "fail": 0, "not_exact": 0}
    for entry in log.get("panels", []):
        counts[entry.get("status", "pending")] = \
            counts.get(entry.get("status", "pending"), 0) + 1
    counts["total"] = len(log.get("panels", []))
    counts["all_passed"] = counts["total"] > 0 and counts["pass"] == counts["total"]
    return counts


def record_verification(base: Path, sheet_id: str, panel_id: str,
                        status: str, correction_note: str = "",
                        candidate: str | None = None,
                        checks: dict | None = None,
                        scores: dict | None = None) -> dict:
    """Record one panel's source-comparison verdict. Returns the log."""
    if status not in ("pass", "fail", "pending"):
        raise PipelineError(f"Status must be pass|fail|pending, got {status!r}")
    path = verification_log_path(base)
    if not path.exists():
        raise PipelineError(
            f"No verification log at {path} — run `generate` first to "
            "create the sheet manifest and log.")
    log = read_json(path)
    for entry in log.get("panels", []):
        if entry["sheet_id"] == sheet_id and entry["panel_id"] == panel_id:
            entry["attempts"] = int(entry.get("attempts", 0)) + 1
            # Retry cap: initial attempt + MAX_REGENERATIONS retries.
            # Still failing after that = flagged not_exact, never accepted.
            if status == "fail" and entry["attempts"] > MAX_REGENERATIONS:
                status = "not_exact"
                if not correction_note:
                    correction_note = ("Still drifting after "
                                       f"{MAX_REGENERATIONS} regenerations — "
                                       "flagged NOT EXACT.")
            entry["status"] = status
            entry["updated_at"] = _now()
            if correction_note:
                entry["correction_note"] = correction_note
            if candidate:
                entry["candidate"] = candidate
            if checks:
                for name, value in checks.items():
                    if name not in VERIFICATION_CHECKS:
                        raise PipelineError(
                            f"Unknown check {name!r}; valid: "
                            f"{', '.join(VERIFICATION_CHECKS)}")
                    if value not in ("pass", "fail", "pending"):
                        raise PipelineError(
                            f"Check {name} must be pass|fail|pending")
                    entry["checks"][name] = value
            elif status == "pass":
                entry["checks"] = {name: "pass" for name in VERIFICATION_CHECKS}
            if scores:
                entry.setdefault("scores", {n: None for n in VERIFICATION_CHECKS})
                for name, value in scores.items():
                    if name not in VERIFICATION_CHECKS:
                        raise PipelineError(
                            f"Unknown check {name!r}; valid: "
                            f"{', '.join(VERIFICATION_CHECKS)}")
                    value = float(value)
                    if not 0 <= value <= 5:
                        raise PipelineError(f"Score for {name} must be 0-5")
                    entry["scores"][name] = value
                    entry["checks"][name] = "pass" if value >= PASS_SCORE else "fail"
                given = [v for v in entry["scores"].values() if v is not None]
                entry["score_average"] = round(sum(given) / len(given), 2) if given else None
                # Scores are authoritative: any check below PASS_SCORE fails.
                if any(v < PASS_SCORE for v in given) and entry["status"] == "pass":
                    entry["status"] = ("not_exact" if entry["attempts"] > MAX_REGENERATIONS
                                       else "fail")
            log["summary"] = summarise_log(log)
            write_json(path, log)
            return log
    known = ", ".join(f"{e['sheet_id']}/{e['panel_id']}"
                      for e in log.get("panels", [])[:12])
    raise PipelineError(f"No panel {sheet_id}/{panel_id} in the verification "
                        f"log. Known panels include: {known} ...")


# ------------------------------------------------------------- agent packet

def write_agent_task(base: Path, ingest_report: dict | None = None,
                     manifest: dict | None = None) -> Path:
    """agent_task.md — the packet an Antigravity agent works from.

    Written at ingest (identify + fill JSON) and refreshed at generate
    (panels to produce + verification checklist).
    """
    base = Path(base)
    if ingest_report is None:
        report_path = base / "02_metadata" / "ingest_report.json"
        ingest_report = read_json(report_path) if report_path.exists() else {}
    if manifest is None:
        manifest_path = base / "03_reference_sheets" / "sheet_manifest.json"
        if manifest_path.exists():
            manifest = read_json(manifest_path)

    lines = [
        "# Agent task — YouTube Style Cloner",
        "",
        "You (the Antigravity agent) are the vision model and the image "
        "generator for this run. No external API keys are needed. Follow "
        "`.agents/skills/youtube-style-cloner/SKILL.md` in the project root.",
        "",
        f"**TOP RULE — {EXACTNESS_RULE}**",
        "",
        "Exact reproduction is for videos Samuel owns or has permission "
        "to use.",
        "",
        f"- Source: {ingest_report.get('source', '(see ingest_report.json)')}",
        f"- Workspace: `{base.name}/` (this folder)",
        f"- Scenes detected: {ingest_report.get('scenes_detected', '?')} · "
        f"keyframes kept: {len(ingest_report.get('keyframes', []))}",
        f"- Palette: {' '.join(ingest_report.get('dominant_hex_palette', []))}",
        "",
        "## 1. Look at the keyframes and identify",
        "",
    ]
    clusters = ingest_report.get("clusters") or []
    if clusters:
        lines.append("Keyframes are clustered by recurring location:")
        lines.append("")
        for cluster in clusters:
            frames = ", ".join(Path(k).name for k in cluster.get("keyframes", []))
            lines.append(f"- **{cluster['label']}** "
                         f"(`01_raw_frames/clusters/{cluster['label']}/`): {frames}")
        lines.append("")
    lines += [
        "View every image in `01_raw_frames/` (and the character-crop "
        "candidates in `01_raw_frames/crops/`). Identify:",
        "",
        "- every recurring character (name/role, proportions, face features,",
        "  outfit + hex colours, signature detail, expressions seen)",
        "- every recurring location (name, setting, architecture/props,",
        "  camera, textures) — note the cluster label for each",
        "- recurring props and who carries them",
        "- channel logo/branding, only if it actually appears",
        "- character medium and environment medium INDEPENDENTLY, as open "
        "style descriptors for ANY animation style (stick figure, pixel "
        "art, voxel, clay/stop-motion, paper cutout, anime cel, 2D, 3D, "
        "hybrid character-vs-environment) plus exact rendering_traits: "
        "proportions in head-units, line weight/colour, shading model, "
        "texture/grain, eye/mouth construction, face features (mustache, "
        "hair, glasses, hat), outfit hex colours, environment "
        "construction, lighting direction/temperature/shadow hardness",
        "",
        "## 2. Fill the spec",
        "",
        "Write your findings into `02_metadata/master_sheet.json` following "
        "`prompts/01_vlm_analyzer.txt` (characters[], environments[], "
        "props[], branding). Then validate:",
        "",
        "```bash",
        f"python main.py analyze {base.name} --provider validate",
        f"python main.py generate {base.name}",
        "```",
        "",
        "## 3. Generate the sheets",
        "",
    ]
    if manifest:
        lines.append("`generate` has rendered a prompt per panel under "
                     "`03_reference_sheets/prompts/`. For each panel below:")
        lines.append("")
        lines.append("1. Read the panel prompt file.")
        lines.append("2. Generate the HERO panel first for each character, "
                     "verify it against the source (step 4), and lock it as "
                     "the identity anchor: attach BOTH the source keyframes "
                     "(use several, varied poses/angles) AND the verified "
                     "hero as references for every other panel.")
        lines.append("3. Generate each panel image with your built-in image "
                     "generation, attaching the listed source keyframe(s) "
                     "as reference.")
        lines.append("4. Save it at the exact expected path.")
        lines.append("")
        for sheet in manifest["sheets"]:
            lines.append(f"### {sheet['title']}  (`{sheet['sheet_id']}`)")
            lines.append("")
            lines.append(f"- Finished sheet: `{sheet['output_image']}`")
            if sheet.get("source_keyframes"):
                lines.append("- Source keyframes: "
                             + ", ".join(sheet["source_keyframes"]))
            for panel in sheet["panels"]:
                lines.append(
                    f"- `{panel['panel_id']}` ({panel['label']}): prompt "
                    f"`03_reference_sheets/prompts/{sheet['sheet_id']}/"
                    f"{panel['panel_id']}_prompt.txt` → save to "
                    f"`{panel['expected_image']}`")
            lines.append("")
        lines.append("When all panels for a character exist, re-run "
                     f"`python main.py generate {base.name}` — it stitches "
                     "them into the screenshot layout (hero left, turnaround "
                     "top-right, expressions middle-right, signature detail "
                     "+ palette bottom-right).")
        lines.append("")
    else:
        lines += [
            "After step 2, `generate` renders prompts for: a character sheet "
            "per character (hero, turnaround front/3-4/side/back, 4 "
            "expression busts, signature-detail close-up, palette bar), an "
            "environment sheet per location (empty plate + angle variants), "
            "a lighting sheet, a props sheet, and a branding sheet if a "
            "logo is present. Generate each panel with your built-in image "
            "generation using its prompt + source keyframe as reference, "
            "saving to the expected path in `sheet_manifest.json`.",
            "",
        ]
    lines += [
        "## 4. Verify every panel against the source (tightened check)",
        "",
        f"Rule: **{FACE_FEATURES_RULE}** — identical mustache, hair, "
        "glasses, eyes and skin tone in every panel; only mouth, brows and "
        "eyelids change between expressions.",
        "",
"For EACH panel, view it side by side with its source keyframe and "
        "SCORE every check 0-5 (5 = indistinguishable from the source): "
        "face features, proportions, outfit, palette, line/shading, medium "
        "(2D/3D/hybrid preserved, no medium conversion). A panel passes "
        "only when every check scores >= 4. Record the verdict with scores:",
        "",
        "```bash",
f"python main.py verify-log {base.name} record --sheet <sheet_id> "
        "--panel <panel_id> --status pass --score face_features=5 "
        "--score proportions=5 --score outfit=5 --score palette=4 "
        "--score line_shading=5 --score medium=5",
        f"python main.py verify-log {base.name} record --sheet <sheet_id> "
        "--panel <panel_id> --status fail "
        "--correction \"what drifted and what to fix\"",
        "```",
        "",
"On fail: regenerate ONLY that panel with a correction note naming "
        "the exact drift (e.g. 'mustache missing, proportions stretched to "
        "4 heads, cap badge simplified') appended to its prompt, re-check, "
        f"and log the new attempt — up to {MAX_REGENERATIONS} "
        "regenerations. A panel still failing after the cap is flagged "
        "NOT EXACT in report.html; never silently accept drift. Do not "
        "accept a panel you have not compared with the source.",
        "",
        "## 5. Save and exit cleanly",
        "",
        "```bash",
        f"python main.py report {base.name}",
        f"python main.py verify-log {base.name} status",
        "```",
        "",
        "Open `report.html` to show Samuel the canvas: source keyframes "
        "beside the generated sheets, palette, spec and verification log. "
        "Summarise what passed, what was regenerated, and anything still "
        "pending — then stop. Do not start variations unless asked.",
        "",
    ]
    path = base / "agent_task.md"
    path.write_text("\n".join(lines), encoding="utf-8")
    return path

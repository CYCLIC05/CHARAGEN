"""report.html — the visual canvas for one workspace.

Self-contained HTML (inline CSS, local relative image paths): source
keyframes by location cluster beside the generated sheets, palette,
spec summary, and the per-panel verification log. Open it in any browser.
Only files that exist are referenced, so every link resolves.
"""
from __future__ import annotations

import html
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from common import load_settings, read_json, rel_to, workspace_for  # noqa: E402
from config.schemas import (EXACTNESS_RULE, FACE_FEATURES_RULE,  # noqa: E402
                            validate_master_sheet)

CSS = """
body{background:#141414;color:#eee;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;margin:0;padding:28px}
h1{font-size:26px;margin:0 0 4px} h2{font-size:19px;margin:34px 0 12px;border-bottom:1px solid #333;padding-bottom:6px}
h3{font-size:15px;margin:20px 0 8px;color:#ccc}
.sub{color:#999;margin-bottom:8px} .grid{display:flex;flex-wrap:wrap;gap:14px}
.card{background:#1e1e1e;border:1px solid #333;border-radius:12px;padding:10px;max-width:520px}
.card img{max-width:100%;border-radius:8px;display:block}
.cap{color:#aaa;font-size:12px;margin-top:6px;word-break:break-all}
.sheet img{max-width:900px} table{border-collapse:collapse;font-size:13px}
td,th{border:1px solid #333;padding:5px 9px;text-align:left;vertical-align:top}
th{background:#222} .pass{color:#6fdc73}.fail{color:#ff7b72}.pending{color:#e3b341}.not_exact{color:#ff7b72;font-weight:bold}
.sw{display:inline-block;width:54px;height:54px;border-radius:8px;margin:0 8px 4px 0;border:1px solid #444;vertical-align:middle}
code{background:#262626;padding:1px 5px;border-radius:4px} a{color:#7cc4ff}
.rule{background:#26221a;border:1px solid #6b5a2a;border-radius:10px;padding:10px 14px}
"""


def _img(base: Path, rel_or_abs, caption: str, cls: str = "card") -> str:
    path = Path(rel_or_abs)
    if not path.is_absolute():
        path = base / path
    if not path.exists():
        return ""
    return (f'<div class="{cls}"><img src="{html.escape(rel_to(path, base))}" '
            f'alt="{html.escape(caption)}">'
            f'<div class="cap">{html.escape(caption)}</div></div>')


def _table(rows: list[tuple[str, str]]) -> str:
    body = "".join(f"<tr><th>{html.escape(str(k))}</th>"
                   f"<td>{html.escape(str(v))}</td></tr>" for k, v in rows)
    return f"<table>{body}</table>"


def build_report(video_id: str, settings: dict | None = None) -> Path:
    settings = settings or load_settings()
    base = workspace_for(video_id, settings)
    ingest = {}
    ingest_path = base / "02_metadata" / "ingest_report.json"
    if ingest_path.exists():
        ingest = read_json(ingest_path)
    sheet = None
    sheet_path = base / "02_metadata" / "master_sheet.json"
    if sheet_path.exists():
        try:
            sheet = validate_master_sheet(read_json(sheet_path))
        except Exception:
            sheet = None
    manifest = {}
    manifest_path = base / "03_reference_sheets" / "sheet_manifest.json"
    if manifest_path.exists():
        manifest = read_json(manifest_path)
    log = {}
    log_path = base / "02_metadata" / "verification_log.json"
    if log_path.exists():
        log = read_json(log_path)

    title = ingest.get("title") or video_id
    parts = [f"<!DOCTYPE html><html lang=\"en\"><head><meta charset=\"utf-8\">",
             f"<title>{html.escape(str(title))} — style sheets</title>",
             f"<style>{CSS}</style></head><body>",
             f"<h1>{html.escape(str(title))}</h1>",
             f'<div class="sub">Source: {html.escape(str(ingest.get("source", "")))}'
             + (f' · channel: {html.escape(str(ingest["channel"]))}'
                if ingest.get("channel") else "")
             + "</div>",
             f'<div class="rule"><b>Top rule:</b> '
             f'{html.escape(EXACTNESS_RULE)}<br>Verification rule: <b>'
             f'{html.escape(FACE_FEATURES_RULE)}</b> — every panel is '
             "scored side-by-side against its source keyframe; panels "
             "still drifting after the regeneration cap are flagged "
             "NOT EXACT, never silently accepted. Exact reproduction is "
             "for videos Samuel owns or has permission to use.</div>"]

    # Palette
    palette = ingest.get("dominant_hex_palette") or (
        sheet.lighting_spec.get("dominant_hex_palette") if sheet else [])
    if palette:
        parts.append("<h2>Palette</h2><div>")
        for hexcode in palette:
            parts.append(f'<span class="sw" style="background:{html.escape(hexcode)}">'
                         f'</span><code>{html.escape(hexcode)}</code> ')
        parts.append("</div>")
        parts.append('<div class="grid">' + _img(
            base, "03_reference_sheets/palette_swatches.png",
            "palette swatches") + "</div>")

    # Source keyframes by cluster
    parts.append("<h2>Source keyframes</h2>")
    clusters = ingest.get("clusters") or []
    if clusters:
        for cluster in clusters:
            parts.append(f"<h3>{html.escape(cluster['label'])} "
                         f"({len(cluster.get('keyframes', []))} keyframes)</h3>")
            parts.append('<div class="grid">')
            for keyframe in cluster.get("keyframes", []):
                parts.append(_img(base, keyframe, Path(keyframe).name))
            parts.append("</div>")
    else:
        parts.append('<div class="grid">')
        for keyframe in sorted((base / "01_raw_frames").glob("keyframe_*.jpg")):
            parts.append(_img(base, keyframe, keyframe.name))
        parts.append("</div>")
    crops = sorted((base / "01_raw_frames" / "crops").glob("*.jpg"))
    if crops:
        parts.append("<h3>Character-crop candidates</h3>")
        parts.append('<div class="grid">')
        for crop in crops[:24]:
            parts.append(_img(base, crop, crop.name))
        parts.append("</div>")

    # Spec summary
    if sheet:
        parts.append("<h2>Spec summary (master_sheet.json)</h2>")
        parts.append(_table([
            ("Character medium", sheet.character_medium),
            ("Environment medium", sheet.environment_medium),
            ("Hybrid", "yes — preserve the 2D/3D contrast" if sheet.is_hybrid else "no"),
            ("Characters", ", ".join(c.get("name", "?")
                                     for c in sheet.character_entries())),
            ("Locations", ", ".join(e.get("name", "?")
                                    for e in sheet.environment_entries())),
            ("Props", ", ".join(p.get("name", "?") for p in sheet.props) or "—"),
            ("Branding", (sheet.branding.get("name") or "logo present")
             if sheet.has_branding else "none recorded"),
            ("Key light", sheet.lighting_spec.get("key_light", "")),
            ("Shadows", sheet.lighting_spec.get("shadow_quality", "")),
        ]))
        for entry in sheet.character_entries():
            parts.append(f"<h3>Character — {html.escape(str(entry.get('name')))}</h3>")
            parts.append(_table([
                ("Archetype", entry.get("archetype", "")),
                ("Proportions", entry.get("proportions", "")),
                ("Face features (locked)", entry.get("face_features", "")),
                ("Outfit", entry.get("outfit_and_accessories", "")),
                ("Signature detail", entry.get("signature_detail", "")),
                ("Rendering traits (exact)", entry.get("rendering_traits", "")),
            ]))

    # Generated sheets + panels, beside their prompts
    parts.append("<h2>Generated sheets</h2>")
    sheets = manifest.get("sheets") or []
    if not sheets:
        parts.append("<p>No sheet manifest yet — run "
                     f"<code>python main.py generate {html.escape(video_id)}</code>.</p>")
    for entry in sheets:
        parts.append(f"<h3>{html.escape(entry['title'])}</h3>")
        output = _img(base, entry["output_image"],
                      f"{entry['sheet_id']} sheet", cls="card sheet")
        if output:
            parts.append('<div class="grid">' + output + "</div>")
        else:
            parts.append('<p class="pending">Sheet image not generated yet — '
                         "panels below are what to produce.</p>")
        panel_cards = []
        for panel in entry.get("panels", []):
            card = _img(base, panel["expected_image"],
                        f"{panel['panel_id']} — {panel['label']}")
            if card:
                panel_cards.append(card)
        if panel_cards:
            parts.append('<div class="grid">' + "".join(panel_cards) + "</div>")
        prompt_rel = (f"03_reference_sheets/prompts/{entry['sheet_id']}/"
                      "full_sheet_prompt.txt")
        if (base / prompt_rel).exists():
            parts.append(f'<p>Prompt: <a href="{html.escape(prompt_rel)}">'
                         f"{html.escape(prompt_rel)}</a></p>")

    contact = _img(base, "03_reference_sheets/keyframe_contact_sheet.png",
                   "keyframe contact sheet", cls="card sheet")
    if contact:
        parts.append("<h2>Keyframe contact sheet</h2>")
        parts.append('<div class="grid">' + contact + "</div>")

    # Verification log
    parts.append("<h2>Verification log (source comparison)</h2>")
    panels = log.get("panels") or []
    if not panels:
        parts.append("<p>No verification log yet — run "
                     f"<code>python main.py generate {html.escape(video_id)}</code>.</p>")
    else:
        summary = log.get("summary") or {}
        parts.append(f"<p>{summary.get('pass', 0)} passed · "
                     f"{summary.get('fail', 0)} failed · "
                     f"{summary.get('not_exact', 0)} NOT EXACT · "
                     f"{summary.get('pending', 0)} pending · "
                     f"{summary.get('total', len(panels))} panels</p>")
        rows = ["<table><tr><th>Sheet</th><th>Panel</th><th>Status</th>"
                "<th>Scores (0-5)</th><th>Avg</th><th>Attempts</th>"
                "<th>Correction note</th></tr>"]
        for entry in panels:
            scores = entry.get("scores") or {}
            checks = ", ".join(
                f"{name}: {scores.get(name) if scores.get(name) is not None else value}"
                for name, value in (entry.get("checks") or {}).items())
            status = entry.get("status", "pending")
            rows.append(
                f"<tr><td>{html.escape(str(entry.get('sheet_id')))}</td>"
                f"<td>{html.escape(str(entry.get('panel_id')))}</td>"
                f'<td class="{html.escape(status)}">{html.escape(status)}</td>'
                f"<td>{html.escape(checks)}</td>"
                f"<td>{entry.get('score_average') if entry.get('score_average') is not None else '—'}</td>"
                f"<td>{entry.get('attempts', 0)}</td>"
                f"<td>{html.escape(str(entry.get('correction_note') or ''))}</td></tr>")
        rows.append("</table>")
        parts.append("".join(rows))

    if (base / "agent_task.md").exists():
        parts.append('<h2>Agent packet</h2><p><a href="agent_task.md">'
                     "agent_task.md</a> — what to identify, generate and "
                     "verify next.</p>")
    parts.append("</body></html>")
    out = base / "report.html"
    out.write_text("\n".join(parts), encoding="utf-8")
    return out

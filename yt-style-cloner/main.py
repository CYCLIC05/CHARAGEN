#!/usr/bin/env python3
"""yt-style-cloner v2 — YouTube video/channel -> character, environment,
lighting, props and branding sheets, verified against the source.

Antigravity flow (no API keys): open this folder in Antigravity and tell
the agent to use the youtube-style-cloner skill with a YouTube link or
channel name. The agent runs the CLI, views keyframes, fills the spec,
generates panels, verifies each against the source, and opens report.html.

Examples:
  python main.py youtube "https://www.youtube.com/watch?v=VIDEO_ID"
  python main.py youtube "@SomeChannel" --count 3
  python main.py youtube "Rick's Clips"            # plain channel name
  python main.py youtube "@SomeChannel" --list-only
  python main.py run-all my-video.mp4
  python main.py verify-log my-style status
  python main.py verify-log my-style record --sheet character_officer --panel hero --status pass
  python main.py report my-style
  python main.py ingest frames_folder/ --video-id my-style
  python main.py analyze my-style --provider manual
  python main.py analyze my-style --provider validate
  python main.py generate my-style
  python main.py verify my-style workspace/my-style/03_reference_sheets/char_sheet.png
  python main.py variations my-style --action "running, laughing" --action "sitting, reading"
  python main.py export-generation-pack my-style  # zip for Muse in chat
  python main.py import-generated-panels my-style my-style-generated-panels.zip
  python main.py assets build my-style        # sheets -> asset library + rigs
  python main.py assets list --type character
  python main.py assets search officer
  python main.py rig2d character_german-officer
  python main.py rig3d character_german-officer
  python main.py plan-shot --character "German Officer" --pose point \
      --environment "German dugout HQ" --action "points at the map"

Stage modules keep the blueprint's numbered filenames (src/01_ingest.py …);
they are loaded with importlib because Python cannot import modules whose
names start with a digit.
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parent / "src"))
from common import PipelineError, load_settings, load_stage, workspace_for  # noqa: E402
from config.schemas import SchemaError  # noqa: E402
import youtube_input  # noqa: E402
from report import build_report  # noqa: E402
from sheet_set import (init_verification_log, read_json,  # noqa: E402
                       record_verification, summarise_log, write_agent_task)
import asset_library  # noqa: E402
import generation_handoff  # noqa: E402
import shot_planner  # noqa: E402

ingest_mod = load_stage("01_ingest.py")
analyze_mod = load_stage("02_analyze.py")
generate_mod = load_stage("03_generate_sheets.py")
verify_mod = load_stage("04_verify.py")
variations_mod = load_stage("05_variations.py")


def _prepare_workspace(source, video_id, provider, image_provider, force,
                       title=None, channel=None) -> dict:
    """Ingest -> analyze -> generate -> report for one source."""
    print("== Stage 1: ingest ==")
    report = ingest_mod.ingest(source, video_id=video_id, title=title,
                               channel=channel)
    video_id = report["video_id"]
    print(f"Workspace {report['workspace']} | scenes {report['scenes_detected']} | "
          f"keyframes {len(report['keyframes'])} | "
          f"location clusters {len(report.get('clusters', []))} | "
          f"palette {' '.join(report['dominant_hex_palette'])}")
    print(f"Agent packet: {report.get('agent_task')}")

    print("\n== Stage 2: analyze ==")
    sheet_path = Path(report["workspace"]) / "02_metadata" / "master_sheet.json"
    if sheet_path.exists() and not force:
        result = analyze_mod.analyze(video_id, "validate")
        print(f"Existing master_sheet.json kept ({sheet_path}).")
    else:
        result = analyze_mod.analyze(video_id, provider, force=force)
        print(f"master_sheet.json: {result['path']}")
    if result.get("todo_fields"):
        print(f"TODO fields remaining: {len(result['todo_fields'])} — the "
              "agent fills them from the keyframes (see agent_task.md), "
              f"then re-run:\n  python main.py generate {video_id}")

    print("\n== Stage 3: generate sheets ==")
    generated = generate_mod.generate(video_id, image_provider)
    print(f"Routing: character={generated['character_branch']} "
          f"environment={generated['environment_branch']} "
          f"hybrid={generated['hybrid']}")
    print("Sheets: " + ", ".join(generated["sheets"]))
    summary = generated["verification_summary"]
    print(f"Verification: {summary['pass']} pass / {summary['fail']} fail / "
          f"{summary['pending']} pending of {summary['total']} panels")
    if generated.get("next_step"):
        print(generated["next_step"])
    print(f"\nReport: {generated['report']}")
    print(f"Done. Everything for this video is in {report['workspace']}")
    return {"ingest": report, "analyze": result, "generate": generated}


def run_all(args) -> int:
    prepared = _prepare_workspace(args.source, args.video_id, args.provider,
                                  args.image_provider, args.force)
    if args.action:
        video_id = prepared["ingest"]["video_id"]
        print("\n== Stage 5: variations ==")
        manifest = variations_mod.variations(video_id, args.action, args.camera,
                                             args.image_provider)
        for entry in manifest["variations"]:
            print(f"  {entry['action']!r} -> {entry['image_path'] or entry['prompt_path']}")
        build_report(video_id)
    return 0


def run_youtube(args) -> int:
    settings = load_settings()
    cfg = settings.get("youtube") or {}
    count = args.count or int(cfg.get("channel_count", 1))
    tab = args.tab or cfg.get("channel_tab", "videos")
    resolved = youtube_input.resolve_input(args.input, count=count, tab=tab)
    channel = resolved.get("channel") or {}
    if channel.get("channel"):
        print(f"Channel: {channel['channel']}"
              + (f" ({channel['channel_url']})" if channel.get("channel_url") else ""))
    candidates = channel.get("candidates") or []
    if len(candidates) > 1:
        print("Channel-name candidates (best match first — check this is "
              "the right channel; if not, re-run with its @handle):")
        for cand in candidates[:5]:
            mark = "verified" if cand.get("verified") else "unverified"
            print(f"  - {cand.get('channel')} {cand.get('handle') or ''} "
                  f"[{mark}, {cand.get('followers') or 0} followers] "
                  f"{cand.get('channel_url')}")
    print(f"Selected {len(resolved['videos'])} video(s):")
    for video in resolved["videos"]:
        print(f"  - {video.get('title') or video['video_id']}  {video['url']}"
              + ("  [Short]" if video.get("is_short") else ""))
    if args.list_only:
        print("\n--list-only: nothing downloaded.")
        return 0
    if args.video_id and len(resolved["videos"]) > 1:
        raise PipelineError("--video-id only works when one video is selected.")
    for video in resolved["videos"]:
        print(f"\n##### {video.get('title') or video['video_id']} #####")
        _prepare_workspace(video["url"], args.video_id or video["video_id"],
                           args.provider, args.image_provider, args.force,
                           title=video.get("title"),
                           channel=channel.get("channel") or video.get("channel"))
    return 0


def run_report(args) -> int:
    path = build_report(args.video_id)
    print(f"Report: {path}")
    print("Open it in a browser to see keyframes beside sheets.")
    return 0


def run_agent_task(args) -> int:
    base = workspace_for(args.video_id)
    print(f"Agent packet: {write_agent_task(base)}")
    return 0


def run_verify_log(args) -> int:
    base = workspace_for(args.video_id)
    if args.action == "init":
        manifest_path = base / "03_reference_sheets" / "sheet_manifest.json"
        if not manifest_path.exists():
            raise PipelineError("No sheet_manifest.json yet — run "
                                f"`python main.py generate {args.video_id}` first.")
        log = init_verification_log(base, read_json(manifest_path))
    elif args.action == "record":
        if not args.sheet or not args.panel or not args.status:
            raise PipelineError("record needs --sheet, --panel and --status.")
        checks, scores = {}, {}
        for item in args.check or []:
            name, _, value = item.partition("=")
            checks[name.strip()] = value.strip()
        for item in args.score or []:
            name, _, value = item.partition("=")
            try:
                scores[name.strip()] = float(value)
            except ValueError:
                raise PipelineError(f"--score must be name=0..5, got {item!r}")
        log = record_verification(base, args.sheet, args.panel, args.status,
                                  correction_note=args.correction or "",
                                  candidate=args.candidate,
                                  checks=checks or None,
                                  scores=scores or None)
        build_report(args.video_id)
    else:  # status
        log_path = base / "02_metadata" / "verification_log.json"
        if not log_path.exists():
            raise PipelineError("No verification log yet — run "
                                f"`python main.py generate {args.video_id}` first.")
        log = read_json(log_path)
        log["summary"] = summarise_log(log)
    summary = log["summary"]
    print(f"Verification: {summary['pass']} pass / {summary['fail']} fail / "
          f"{summary.get('not_exact', 0)} not-exact / "
          f"{summary['pending']} pending of {summary['total']} panels")
    for entry in log.get("panels", []):
        if entry["status"] != "pass":
            note = f" — {entry['correction_note']}" if entry.get("correction_note") else ""
            print(f"  [{entry['status']}] {entry['sheet_id']}/{entry['panel_id']}{note}")
    if summary["fail"] or summary.get("not_exact"):
        return 2
    if summary["pending"]:
        return 3
    return 0


def run_assets(args) -> int:
    import json as _json
    if args.action == "build":
        result = asset_library.build_library(
            args.target, library_dir=args.library,
            make_rigs=not args.no_rigs)
        for row in result["registered"]:
            print(f"  {row['asset_id']} v{row['version']} "
                  f"[{row['action']}] verification="
                  f"{row['verification_status']}")
        print(f"Library: {result['library_dir']} "
              f"({result['asset_count']} assets)")
    elif args.action == "list":
        result = asset_library.list_assets(library_dir=args.library,
                                           asset_type=args.type)
        for row in result["assets"]:
            print(f"  {row['asset_id']}  {row['name']}  "
                  f"v{row['version']}  {row['verification_status']}")
        print(f"{result['count']} assets in {result['library_dir']}")
    elif args.action == "search":
        result = asset_library.search_assets(
            args.target or "", library_dir=args.library,
            asset_type=args.type, tag=args.tag, medium=args.medium)
        for row in result["assets"]:
            print(f"  {row['asset_id']}  {row['name']}  "
                  f"v{row['version']}  {row['verification_status']}")
        print(f"{result['count']} matches")
    elif args.action == "get":
        print(_json.dumps(asset_library.get_asset(
            args.target, library_dir=args.library), indent=2, default=str))
    elif args.action == "export":
        result = asset_library.export_pack(
            args.dest or "asset_pack.zip",
            refs=[args.target] if args.target else None,
            library_dir=args.library)
        print(f"Exported {result['asset_ids']} -> {result['zip_path']} "
              f"({result['bytes']} bytes)")
    elif args.action == "import":
        result = asset_library.import_pack(args.target,
                                           library_dir=args.library)
        print(f"Imported {result['imported']} into "
              f"{result['library_dir']} ({result['asset_count']} assets)")
    return 0


def run_rig(args) -> int:
    result = asset_library.make_rig(args.asset, args.kind,
                                    library_dir=args.library)
    print(f"{args.kind} for {result['asset_id']}: {result['rig_path']} "
          f"in {result['folder']}")
    if args.kind == "rig2d":
        print(f"  {result['bones']} bones, {result['slots']} part slots, "
              f"poses: {', '.join(result['poses'])}")
        print(f"  previews: {result['previews']}")
    else:
        print(f"  Blender script: {result['blender_script']} "
              f"(free Blender: blender --background --python "
              f"{result['blender_script'].split('/')[-1]} -- --blockout)")
        print(f"  {result['honest_note']}")
    return 0


def run_plan_shot(args) -> int:
    import json as _json
    if args.file:
        shot = _json.loads(Path(args.file).read_text(encoding="utf-8"))
    else:
        characters = []
        for ref in args.character or []:
            characters.append({"asset": ref, "pose": args.pose,
                               "expression": args.expression,
                               "position": args.position})
        shot = {"shot_id": args.shot_id, "action": args.action,
                "camera": args.camera, "characters": characters,
                "environment": args.environment,
                "props": [{"asset": ref, "attach_to": args.attach_to}
                          for ref in args.prop or []],
                "lighting": args.lighting}
    manifest = shot_planner.plan_shot(
        shot, library_dir=args.library,
        allow_unverified=args.allow_unverified)
    print(f"Shot {manifest['shot_id']}: "
          f"{[c['asset_id'] for c in manifest['characters']]} in "
          f"{(manifest.get('environment') or {}).get('asset_id')}")
    if manifest["flagged_not_exact"]:
        print("FLAGGED NOT EXACT / UNVERIFIED:")
        for warning in manifest["warnings"]:
            print(f"  - {warning}")
    print(f"Manifest: {manifest['manifest_path']}")
    print(f"Prompt:   {manifest['prompt_path']}")
    return 0


def run_export_generation_pack(args) -> int:
    result = generation_handoff.export_generation_pack(
        args.video_id, dest_path=args.dest,
        max_keyframes=args.max_keyframes)
    print(f"Generation pack: {result['zip_path']} "
          f"({result['bytes']} bytes, {result['panel_count']} panels, "
          f"lighting variants: {', '.join(result['lighting_variants'])})")
    print(f"Spec: {result['spec_status']}")
    print("Upload this zip to Muse in chat with this message:\n"
          + result["message_to_claude"])
    return 0


def run_import_generated_panels(args) -> int:
    result = generation_handoff.import_generated_panels(
        args.video_id, args.source)
    print(f"Imported {result['imported_count']} panel(s); verification "
          f"status: {result['verification_status']} (not auto-passed)")
    for label, key in (("Missing from return", "missing_from_return"),
                       ("Still missing", "still_missing_after_import")):
        if result[key]:
            print(f"{label}: {', '.join(result[key])}")
    for row in result["extra_or_renamed"]:
        hint = f" — did you mean {row['suggestion']}?" if row["suggestion"] else ""
        print(f"  [extra/renamed] {row['file']}: {row['reason']}{hint}")
    for row in result["duplicates"]:
        print(f"  [duplicate] {row['file']} for {row['panel']} "
              f"(kept {row['kept']})")
    for row in result["rejected"]:
        print(f"  [rejected] {row['file']}: {row['reason']}")
    if result["verification_notes"]:
        print(f"Muse verification notes: {result['verification_notes']}")
    print(f"Stitched: {', '.join(result['stitched_sheets']) or '(none)'}")
    print(result["next_step"])
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="yt-style-cloner",
                                     description=__doc__.splitlines()[0])
    sub = parser.add_subparsers(dest="command", required=True)

    p = sub.add_parser("youtube",
                       help="video URL, channel URL/@handle, or channel name "
                            "-> ingest + spec template + sheet prompts + report")
    p.add_argument("input", help="video URL, channel URL, @handle, or channel name")
    p.add_argument("--count", type=int,
                   help="videos to take from a channel (default: settings, 1)")
    p.add_argument("--tab", choices=["videos", "shorts", "streams"],
                   help="channel tab to list (default: videos)")
    p.add_argument("--list-only", action="store_true",
                   help="resolve and list videos, download nothing")
    p.add_argument("--video-id", help="workspace name (single video only)")
    p.add_argument("--provider", default="manual",
                   choices=["manual", "gemini", "openai"],
                   help="stage 2 VLM provider (manual = agent fills JSON, no keys)")
    p.add_argument("--image-provider", default="none",
                   choices=["none", "comfyui", "openai"],
                   help="image provider (none = Antigravity agent generates panels)")
    p.add_argument("--force", action="store_true", help="overwrite master_sheet.json")
    p.set_defaults(func=run_youtube)

    p = sub.add_parser("run-all", help="ingest -> analyze -> generate (+ variations)")
    p.add_argument("source", help="local video/image/frame folder, or YouTube URL")
    p.add_argument("--video-id")
    p.add_argument("--provider", default="manual",
                   choices=["manual", "gemini", "openai"],
                   help="stage 2 VLM provider (manual = no keys)")
    p.add_argument("--image-provider", default="none",
                   choices=["none", "comfyui", "openai"],
                   help="stage 3/5 image provider (none = prompts only)")
    p.add_argument("--action", action="append", default=[],
                   help="variation action; repeatable")
    p.add_argument("--camera", default="eye-level medium shot")
    p.add_argument("--force", action="store_true", help="overwrite master_sheet.json")
    p.set_defaults(func=run_all)

    p = sub.add_parser("ingest", help="stage 1 only")
    p.add_argument("source")
    p.add_argument("--video-id")
    p.set_defaults(func=lambda a: ingest_mod.main(
        [a.source] + (["--video-id", a.video_id] if a.video_id else [])))

    p = sub.add_parser("analyze", help="stage 2 only")
    p.add_argument("video_id")
    p.add_argument("--provider", default="manual",
                   choices=["manual", "gemini", "openai", "validate"])
    p.add_argument("--force", action="store_true")
    p.set_defaults(func=lambda a: analyze_mod.main(
        [a.video_id, "--provider", a.provider] + (["--force"] if a.force else [])))

    p = sub.add_parser("generate", help="stage 3 only")
    p.add_argument("video_id")
    p.add_argument("--provider", default="none", choices=["none", "comfyui", "openai"])
    p.add_argument("--panels", nargs="+")
    p.set_defaults(func=lambda a: generate_mod.main(
        [a.video_id, "--provider", a.provider]
        + (["--panels", *a.panels] if a.panels else [])))

    p = sub.add_parser("verify", help="stage 4 only")
    p.add_argument("video_id")
    p.add_argument("candidate")
    p.add_argument("--reference")
    p.add_argument("--metric", default="auto",
                   choices=["auto", "histogram", "clip", "arcface"])
    p.add_argument("--panel", help="<sheet_id>/<panel_id> to log the verdict")
    p.set_defaults(func=lambda a: verify_mod.main(
        [a.video_id, a.candidate, "--metric", a.metric]
        + (["--reference", a.reference] if a.reference else [])
        + (["--panel", a.panel] if a.panel else [])))

    p = sub.add_parser("verify-log",
                       help="per-panel source-comparison log (init|record|status); "
                            "exit 2 = failures, 3 = pending, 0 = all pass")
    p.add_argument("video_id")
    p.add_argument("action", choices=["init", "record", "status"])
    p.add_argument("--sheet")
    p.add_argument("--panel")
    p.add_argument("--status", choices=["pass", "fail", "pending"])
    p.add_argument("--correction", help="what drifted and what to fix (on fail)")
    p.add_argument("--candidate", help="panel image path checked")
    p.add_argument("--check", action="append",
                   help="individual check, e.g. --check face_features=fail "
                        "(source_comparison|face_features|outfit|proportions|"
                        "palette|medium)")
    p.set_defaults(func=run_verify_log)

    p = sub.add_parser("report", help="build report.html canvas for a workspace")
    p.add_argument("video_id")
    p.set_defaults(func=run_report)

    p = sub.add_parser("agent-task", help="refresh agent_task.md packet")
    p.add_argument("video_id")
    p.set_defaults(func=run_agent_task)

    p = sub.add_parser("serve",
                       help="local web frontend (input, canvas, spec editor, "
                            "panel upload/stitch, verification, report)")
    p.add_argument("--host", default="127.0.0.1")
    p.add_argument("--port", type=int, default=8765)
    p.set_defaults(func=lambda a: __import__("webapp").serve(a.host, a.port))

    p = sub.add_parser("mcp",
                       help="MCP stdio server (PRIMARY free integration: "
                            "Antigravity/Claude Code/Cursor call the "
                            "algorithm as tools; no keys, no paid APIs)")
    p.set_defaults(func=lambda a: __import__("mcp_server").serve())

    p = sub.add_parser("variations", help="stage 5 only")
    p.add_argument("video_id")
    p.add_argument("--action", action="append", required=True)
    p.add_argument("--camera", default="eye-level medium shot")
    p.add_argument("--provider", default="none", choices=["none", "comfyui", "openai"])
    p.set_defaults(func=lambda a: variations_mod.main(
        [a.video_id, "--camera", a.camera, "--provider", a.provider]
        + [item for action in a.action for item in ("--action", action)]))

    p = sub.add_parser("export-generation-pack",
                       help="Muse generation handoff step 1: lean zip "
                            "(keyframes/spec/prompts/GENERATE_ME.md) "
                            "Samuel uploads to Muse in chat")
    p.add_argument("video_id")
    p.add_argument("--dest", help="output zip path")
    p.add_argument("--max-keyframes", type=int, default=24)
    p.set_defaults(func=run_export_generation_pack)

    p = sub.add_parser("import-generated-panels",
                       help="Muse generation handoff step 4: import "
                            "Muse's return panels zip/folder, stitch, "
                            "report missing/extra/renamed, "
                            "pending-review")
    p.add_argument("video_id")
    p.add_argument("source", help="*-generated-panels.zip or folder")
    p.set_defaults(func=run_import_generated_panels)

    p = sub.add_parser("assets",
                       help="asset library: build|list|search|get|export|"
                            "import (final phase — sheets become rigged, "
                            "versioned assets animation picks from)")
    p.add_argument("action", choices=["build", "list", "search", "get",
                                      "export", "import"])
    p.add_argument("target", nargs="?",
                   help="workspace id (build), query (search), asset "
                        "id/name (get/export), pack zip (import)")
    p.add_argument("--library", help="library folder "
                                     "(default asset_library/)")
    p.add_argument("--type", choices=["character", "environment",
                                      "lighting", "prop", "branding"])
    p.add_argument("--tag")
    p.add_argument("--medium")
    p.add_argument("--dest", help="export zip path")
    p.add_argument("--no-rigs", action="store_true",
                   help="register assets without rig packages")
    p.set_defaults(func=run_assets)

    for kind in ("rig2d", "rig3d"):
        p = sub.add_parser(kind, help=f"(re)build a character asset's "
                                      f"{kind} package")
        p.add_argument("asset", help="character asset_id or name")
        p.add_argument("--library")
        p.set_defaults(func=run_rig, kind=kind)

    p = sub.add_parser("plan-shot",
                       help="plan an animation shot from library assets "
                            "(fails loudly on missing/unverified)")
    p.add_argument("--file", help="shot description JSON file")
    p.add_argument("--shot-id")
    p.add_argument("--action", default="")
    p.add_argument("--camera", default="eye-level medium shot")
    p.add_argument("--character", action="append",
                   help="character asset_id/name; repeatable")
    p.add_argument("--pose", default="idle")
    p.add_argument("--expression")
    p.add_argument("--position", default="centre frame")
    p.add_argument("--environment")
    p.add_argument("--prop", action="append")
    p.add_argument("--attach-to", default="hand.R")
    p.add_argument("--lighting")
    p.add_argument("--library")
    p.add_argument("--allow-unverified", action="store_true",
                   help="plan anyway, shot flagged NOT EXACT / UNVERIFIED")
    p.set_defaults(func=run_plan_shot)
    return parser


def main(argv=None) -> int:
    args = build_parser().parse_args(argv)
    try:
        return args.func(args)
    except (PipelineError, SchemaError) as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())

"""Shared helpers for every pipeline stage. Stdlib + Pillow + numpy only."""
from __future__ import annotations

import importlib.util
import json
import math
import os
import re
import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(PROJECT_ROOT))
sys.path.insert(0, str(PROJECT_ROOT / "src"))


class PipelineError(RuntimeError):
    """A clear, user-facing failure (missing key, missing tool, bad input)."""


def load_stage(filename: str):
    """Import a src/NN_name.py module despite the leading digits."""
    path = PROJECT_ROOT / "src" / filename
    name = "stage_" + re.sub(r"\W", "_", path.stem)
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module
    spec.loader.exec_module(module)
    return module


def load_settings() -> dict:
    path = PROJECT_ROOT / "config" / "settings.yaml"
    text = path.read_text(encoding="utf-8")
    try:
        import yaml  # PyYAML, in requirements.txt
        settings = yaml.safe_load(text) or {}
    except ImportError:
        settings = _mini_yaml(text)
    # Test/CI override so runs can be isolated from the real workspace.
    override = os.environ.get("YT_STYLE_CLONER_WORKSPACE_DIR", "").strip()
    if override:
        settings.setdefault("output", {})["workspace_dir"] = override
    return settings


def _mini_yaml(text: str) -> dict:
    """Tiny fallback parser for this file's simple two-level structure."""
    root: dict = {}
    current = root
    for raw in text.splitlines():
        line = raw.split("#", 1)[0].rstrip()
        if not line.strip():
            continue
        indent = len(line) - len(line.lstrip())
        key, _, value = line.strip().partition(":")
        value = value.strip().strip('"').strip("'")
        if indent == 0 and value == "":
            current = root[key.strip()] = {}
        else:
            for cast in (int, float):
                try:
                    value = cast(value)
                    break
                except (TypeError, ValueError):
                    pass
            current[key.strip()] = value
    return root


def workspace_for(video_id: str, settings: dict | None = None) -> Path:
    settings = settings or load_settings()
    rel = (settings.get("output") or {}).get("workspace_dir", "workspace")
    safe = re.sub(r"[^A-Za-z0-9._-]", "_", video_id) or "video"
    base = PROJECT_ROOT / rel / safe
    for sub in ("01_raw_frames", "02_metadata", "03_reference_sheets", "04_variations"):
        (base / sub).mkdir(parents=True, exist_ok=True)
    return base


def read_json(path: Path):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def write_json(path: Path, data) -> Path:
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
    return path


def require_env(*names: str, purpose: str) -> str:
    for name in names:
        value = os.environ.get(name, "").strip()
        if value:
            return value
    raise PipelineError(
        f"{purpose} needs an API key in the environment variable "
        f"{' or '.join(names)} — it is not set, so this step cannot run. "
        f"Set it in your terminal (never paste keys into files or chat), "
        f"or use manual mode instead. See README.md."
    )


# ---------------------------------------------------------------- images

def sharpness(image_path) -> float:
    """Laplacian variance (higher = sharper). Numpy, no OpenCV needed."""
    import numpy as np
    from PIL import Image

    grey = np.asarray(Image.open(image_path).convert("L"), dtype=np.float64)
    if grey.shape[0] < 3 or grey.shape[1] < 3:
        return 0.0
    lap = (-4 * grey[1:-1, 1:-1] + grey[:-2, 1:-1] + grey[2:, 1:-1]
           + grey[1:-1, :-2] + grey[1:-1, 2:])
    return float(lap.var())


def dominant_palette(image_paths, colours: int = 5) -> list[str]:
    """Dominant hex colours across one or more images (Pillow quantize)."""
    from PIL import Image

    thumbs = []
    for p in image_paths:
        img = Image.open(p).convert("RGB")
        img.thumbnail((160, 160))
        thumbs.append(img)
    if not thumbs:
        raise PipelineError("No images supplied for palette extraction.")
    width = sum(t.width for t in thumbs)
    height = max(t.height for t in thumbs)
    strip = Image.new("RGB", (width, height))
    x = 0
    for t in thumbs:
        strip.paste(t, (x, 0))
        x += t.width
    quantized = strip.quantize(colors=max(colours * 4, colours), method=Image.Quantize.MEDIANCUT)
    palette = quantized.getpalette() or []
    counts = sorted(quantized.getcolors() or [], reverse=True)
    hexes: list[str] = []
    for _count, idx in counts:
        r, g, b = palette[idx * 3: idx * 3 + 3]
        hexcode = f"#{r:02X}{g:02X}{b:02X}"
        # Skip near-duplicates so the five swatches stay distinct.
        if all(_colour_distance(hexcode, seen) > 28 for seen in hexes):
            hexes.append(hexcode)
        if len(hexes) >= colours:
            break
    return hexes


def _colour_distance(a: str, b: str) -> float:
    pa = [int(a[i:i + 2], 16) for i in (1, 3, 5)]
    pb = [int(b[i:i + 2], 16) for i in (1, 3, 5)]
    return math.dist(pa, pb)


def histogram(image_path, bins: int = 16):
    import numpy as np
    from PIL import Image

    img = Image.open(image_path).convert("RGB").resize((128, 128))
    parts = []
    for channel in range(3):
        hist, _ = np.histogram(np.asarray(img)[:, :, channel], bins=bins, range=(0, 256))
        parts.append(hist / max(hist.sum(), 1))
    return np.concatenate(parts)


def histogram_similarity(a, b) -> float:
    """0..1 colour-histogram intersection. A local proxy, NOT CLIP/ArcFace."""
    import numpy as np

    return float(np.minimum(histogram(a), histogram(b)).sum() / 3.0)


def stitch_grid(panel_paths, out_path, columns: int | None = None,
                cell: tuple[int, int] = (512, 512), background=(255, 255, 255),
                gap: int = 12) -> Path:
    """Stitch panel images into a clean grid sheet with Pillow."""
    from PIL import Image

    panels = [Path(p) for p in panel_paths]
    if not panels:
        raise PipelineError("No panels supplied to stitch.")
    for p in panels:
        if not p.exists():
            raise PipelineError(f"Panel not found: {p}")
    cols = columns or math.ceil(math.sqrt(len(panels)))
    rows = math.ceil(len(panels) / cols)
    cw, ch = cell
    sheet = Image.new("RGB", (cols * cw + (cols + 1) * gap,
                              rows * ch + (rows + 1) * gap), background)
    for i, p in enumerate(panels):
        img = Image.open(p).convert("RGB")
        img.thumbnail((cw, ch))
        x = gap + (i % cols) * (cw + gap) + (cw - img.width) // 2
        y = gap + (i // cols) * (ch + gap) + (ch - img.height) // 2
        sheet.paste(img, (x, y))
    out_path = Path(out_path)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out_path)
    return out_path


def palette_swatch_image(hexes: list[str], out_path, swatch: int = 96) -> Path:
    from PIL import Image, ImageDraw

    img = Image.new("RGB", (swatch * len(hexes), swatch + 28), (255, 255, 255))
    draw = ImageDraw.Draw(img)
    for i, hexcode in enumerate(hexes):
        rgb = tuple(int(hexcode[j:j + 2], 16) for j in (1, 3, 5))
        draw.rectangle([i * swatch, 0, (i + 1) * swatch, swatch], fill=rgb)
        draw.text((i * swatch + 6, swatch + 7), hexcode, fill=(20, 20, 20))
    out_path = Path(out_path)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(out_path)
    return out_path


# ---------------------------------------------------------------- prompts

_PLACEHOLDER = re.compile(r"\{([A-Za-z0-9_.]+)\}")


def render_prompt(template: str, sheet_dict: dict, extra: dict | None = None) -> str:
    """Fill {section.field} / {field} placeholders from a master_sheet dict.

    Unknown placeholders are left visible and reported by the caller via
    unfilled_placeholders() — never silently dropped.
    """
    context = dict(extra or {})
    context.setdefault("dominant_hex_palette",
                       ", ".join(sheet_dict.get("lighting_spec", {})
                                 .get("dominant_hex_palette", [])))

    def lookup(match: re.Match) -> str:
        key = match.group(1)
        if key in context:
            return str(context[key])
        node = sheet_dict
        for part in key.split("."):
            if not isinstance(node, dict) or part not in node:
                return match.group(0)
            node = node[part]
        return ", ".join(node) if isinstance(node, list) else str(node)

    return _PLACEHOLDER.sub(lookup, template)


def unfilled_placeholders(text: str) -> list[str]:
    return sorted(set(_PLACEHOLDER.findall(text)))


def load_prompt(name: str) -> str:
    return (PROJECT_ROOT / "prompts" / name).read_text(encoding="utf-8")


def slugify(text: str, limit: int = 48) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", str(text).lower()).strip("-")
    return (slug[:limit].strip("-") or "item")


def rel_to(path, base) -> str:
    """Path relative to base (posix style) for HTML/markdown links."""
    path, base = Path(path), Path(base)
    try:
        return path.resolve().relative_to(base.resolve()).as_posix()
    except ValueError:
        return os.path.relpath(path, base).replace(os.sep, "/")


def stitch_character_sheet(panels: dict, out_path,
                           palette_hexes: list[str] | None = None,
                           background=(255, 255, 255)) -> Path:
    """Stitch character panels in the screenshot layout:

    hero large on the left; top-right turnaround x4; middle-right
    expressions x4; bottom-right signature detail + palette bar.
    `panels` maps panel id -> image path; missing panels leave blank cells
    (the caller reports which are missing — nothing is faked).
    """
    from PIL import Image

    width, height, gap = 1600, 1000, 16
    hero_w = 560
    right_x = hero_w + gap * 2
    right_w = width - right_x - gap
    cell_w = (right_w - gap * 3) // 4
    top_h, mid_h = 430, 270
    bottom_y = gap + top_h + gap + mid_h + gap
    bottom_h = height - bottom_y - gap
    sheet = Image.new("RGB", (width, height), background)

    def paste(panel_id, box):
        path = panels.get(panel_id)
        if not path or not Path(path).exists():
            return False
        x, y, w, h = box
        img = Image.open(path).convert("RGB")
        img.thumbnail((w, h))
        sheet.paste(img, (x + (w - img.width) // 2, y + (h - img.height) // 2))
        return True

    paste("hero", (gap, gap, hero_w, height - gap * 2))
    for i, pid in enumerate(("turnaround_front", "turnaround_3q",
                             "turnaround_side", "turnaround_back")):
        paste(pid, (right_x + i * (cell_w + gap), gap, cell_w, top_h))
    for i, pid in enumerate(("expression_neutral", "expression_happy",
                             "expression_angry", "expression_shocked")):
        paste(pid, (right_x + i * (cell_w + gap), gap + top_h + gap,
                    cell_w, mid_h))
    paste("signature_detail", (right_x, bottom_y, cell_w * 2 + gap, bottom_h))
    palette_box = (right_x + (cell_w + gap) * 2, bottom_y,
                   cell_w * 2 + gap, bottom_h)
    if not paste("palette_bar", palette_box) and palette_hexes:
        from PIL import ImageDraw
        x, y, w, h = palette_box
        draw = ImageDraw.Draw(sheet)
        sw = w // max(len(palette_hexes), 1)
        for i, hexcode in enumerate(palette_hexes):
            rgb = tuple(int(hexcode[j:j + 2], 16) for j in (1, 3, 5))
            draw.rectangle([x + i * sw, y + h // 3,
                            x + (i + 1) * sw, y + 2 * h // 3], fill=rgb)
            draw.text((x + i * sw + 4, y + 2 * h // 3 + 6), hexcode,
                      fill=(20, 20, 20))
    out_path = Path(out_path)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out_path)
    return out_path

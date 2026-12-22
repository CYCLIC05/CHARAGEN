"""YouTube input parsing + resolution via yt-dlp (no API key).

Accepts any of:
  - a video URL      https://www.youtube.com/watch?v=ID, youtu.be/ID,
                     youtube.com/shorts/ID, /live/ID, /embed/ID
  - a channel URL    youtube.com/@handle[/videos|/shorts|/streams],
                     youtube.com/channel/UC..., youtube.com/c/Name,
                     youtube.com/user/Name
  - a bare handle    @handle
  - a channel name   Rick's Clips            (searched, then resolved)

Resolution uses yt-dlp metadata only (--flat-playlist / -J). Downloads are
capped at <=1080p by default. Only download videos you own or have the
rights to use.
"""
from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path
from urllib.parse import quote_plus, urlparse

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import PipelineError  # noqa: E402

VIDEO_ID_RE = re.compile(r"^[A-Za-z0-9_-]{6,}$")
HANDLE_RE = re.compile(r"^@[A-Za-z0-9._-]{2,}$")
CHANNEL_ID_RE = re.compile(r"^UC[A-Za-z0-9_-]{10,}$")


# ------------------------------------------------------------------ parsing

def parse_youtube_input(text: str) -> dict:
    """Classify a user-supplied YouTube input. Pure function, unit-tested.

    Returns {"kind": video|channel_handle|channel_id|channel_url|
             channel_name, ...} with the fields needed to resolve it.
    """
    raw = (text or "").strip()
    if not raw:
        raise PipelineError("Empty YouTube input. Give a video URL, a channel "
                            "URL/@handle, or a channel name.")
    if HANDLE_RE.match(raw):
        return {"kind": "channel_handle", "handle": raw,
                "channel_url": f"https://www.youtube.com/{raw}"}
    if CHANNEL_ID_RE.match(raw):
        return {"kind": "channel_id", "channel_id": raw,
                "channel_url": f"https://www.youtube.com/channel/{raw}"}

    candidate = raw
    if not re.match(r"^https?://", candidate) and (
            "youtube.com/" in candidate or "youtu.be/" in candidate):
        candidate = "https://" + candidate
    if re.match(r"^https?://", candidate):
        parsed = urlparse(candidate)
        host = (parsed.netloc or "").lower().removeprefix("www.").removeprefix("m.")
        path = parsed.path or ""
        if host in ("youtube.com", "youtube-nocookie.com", "music.youtube.com"):
            match = re.search(r"/(?:shorts|live|embed|v)/([A-Za-z0-9_-]{6,})", path)
            if match:
                return {"kind": "video", "video_id": match.group(1),
                        "url": f"https://www.youtube.com/watch?v={match.group(1)}",
                        "is_short": "/shorts/" in path}
            if path == "/watch":
                from urllib.parse import parse_qs
                vid = (parse_qs(parsed.query).get("v") or [""])[0]
                if VIDEO_ID_RE.match(vid):
                    return {"kind": "video", "video_id": vid,
                            "url": f"https://www.youtube.com/watch?v={vid}",
                            "is_short": False}
                raise PipelineError(f"Could not find a video id in URL: {raw}")
            match = re.match(r"/(@[A-Za-z0-9._-]+)(?:/(videos|shorts|streams|featured))?/?$", path)
            if match:
                return {"kind": "channel_handle", "handle": match.group(1),
                        "channel_url": f"https://www.youtube.com/{match.group(1)}",
                        "tab": match.group(2)}
            match = re.match(r"/channel/(UC[A-Za-z0-9_-]+)(?:/(videos|shorts|streams|featured))?/?$", path)
            if match:
                return {"kind": "channel_id", "channel_id": match.group(1),
                        "channel_url": f"https://www.youtube.com/channel/{match.group(1)}",
                        "tab": match.group(2)}
            match = re.match(r"/(c|user)/([^/]+)(?:/(videos|shorts|streams|featured))?/?$", path)
            if match:
                return {"kind": "channel_url",
                        "channel_url": f"https://www.youtube.com/{match.group(1)}/{match.group(2)}",
                        "tab": match.group(3)}
            raise PipelineError(
                f"Unsupported YouTube URL: {raw}\nGive a video URL "
                "(watch/shorts/live), a channel URL (/@handle or /channel/UC...), "
                "a bare @handle, or a plain channel name.")
        if host == "youtu.be":
            vid = path.strip("/").split("/")[0]
            if VIDEO_ID_RE.match(vid):
                return {"kind": "video", "video_id": vid,
                        "url": f"https://www.youtube.com/watch?v={vid}",
                        "is_short": False}
            raise PipelineError(f"Could not find a video id in URL: {raw}")
        raise PipelineError(f"Not a YouTube URL: {raw}")

    # Plain text with no URL shape: treat as a channel name to search for.
    return {"kind": "channel_name", "name": raw}


def channel_tab_url(channel_url: str, tab: str | None = None) -> str:
    tab = tab or "videos"
    if tab == "featured":
        return channel_url.rstrip("/")
    return channel_url.rstrip("/") + f"/{tab}"


def channel_search_url(name: str) -> str:
    """YouTube search URL filtered to channels (sp=EgIQAg==)."""
    return ("https://www.youtube.com/results?search_query="
            + quote_plus(name) + "&sp=EgIQAg%3D%3D")


# --------------------------------------------------------------- yt-dlp runs

# YouTube sometimes answers yt-dlp with a bot check ("Sign in to confirm
# you're not a bot"), especially from flagged IPs. The fix chain, all
# free/local, applied to EVERY yt-dlp call below (metadata + download):
#   1. normal request
#   2. retry with alternative player clients (android,ios,tv)
#   3. if cookies are configured, retry with cookies
# Cookies come only from env vars naming a local browser or a cookies.txt
# path Samuel exported himself. Cookie VALUES are never read, logged, or
# stored by this code — yt-dlp reads them locally on his machine.
COOKIES_BROWSER_ENV = "YT_CLONER_COOKIES_FROM_BROWSER"
COOKIES_FILE_ENV = "YT_CLONER_COOKIES_FILE"
# Browsers yt-dlp supports for --cookies-from-browser (yt-dlp --help).
SUPPORTED_BROWSERS = ("brave", "chrome", "chromium", "edge", "firefox",
                      "opera", "safari", "vivaldi", "whale")
FALLBACK_PLAYER_CLIENTS = "android,ios,tv"
_BOT_CHECK_RE = re.compile(
    r"sign in to confirm|not a bot|confirm you.?re not|"
    r"use --cookies|cookies-from-browser.*authentication",
    re.IGNORECASE)


def cookie_args(env=None) -> list[str]:
    """yt-dlp cookie args from env vars, validated. [] when unset.

    YT_CLONER_COOKIES_FROM_BROWSER=chrome  -> --cookies-from-browser chrome
        (an optional :profile suffix is allowed, e.g. chrome:Default)
    YT_CLONER_COOKIES_FILE=C:\\path\\cookies.txt -> --cookies <path>
        (file must exist; its contents are never read here)
    Browser wins if both are set. Invalid values fail loudly and clearly.
    """
    env = os.environ if env is None else env
    browser = (env.get(COOKIES_BROWSER_ENV) or "").strip()
    if browser:
        name, _, profile = browser.partition(":")
        name = name.strip().lower()
        if name not in SUPPORTED_BROWSERS or (
                profile and not re.fullmatch(r"[A-Za-z0-9 _.\-]{1,64}",
                                             profile.strip())):
            raise PipelineError(
                f"{COOKIES_BROWSER_ENV}={browser!r} is not a supported "
                "browser. Use one of: " + ", ".join(SUPPORTED_BROWSERS) +
                " (the browser where you are signed into YouTube), "
                "optionally with a profile, e.g. chrome:Default.")
        value = name + (f":{profile.strip()}" if profile.strip() else "")
        return ["--cookies-from-browser", value]
    cookies_file = (env.get(COOKIES_FILE_ENV) or "").strip()
    if cookies_file:
        path = Path(cookies_file).expanduser()
        if not path.is_file():
            raise PipelineError(
                f"{COOKIES_FILE_ENV} points at {cookies_file!r}, which "
                "does not exist. Export a cookies.txt from your browser "
                "yourself and set the full path, or unset the variable "
                f"and use {COOKIES_BROWSER_ENV}=chrome instead. Never "
                "paste cookie contents into chat or files in this project.")
        return ["--cookies", str(path)]
    return []


def is_bot_check_error(text: str) -> bool:
    return bool(_BOT_CHECK_RE.search(text or ""))


def _redact(text: str) -> str:
    """Strip anything cookie-shaped from yt-dlp output before it is shown
    or logged. Cookie values must never end up in errors or logs."""
    text = re.sub(r"(--cookies(?:-from-browser)?[= ]+)\S+", r"\1<redacted>",
                  text or "")
    text = re.sub(r"(?i)\b(cookie|session|auth)[\w-]*\s*[:=]\s*\S+",
                  r"\1=<redacted>", text)
    return text


def _bot_check_error(attempts: list[str], last_output: str) -> PipelineError:
    tried = "\n".join(f"  {i}. {a}" for i, a in enumerate(attempts, 1))
    tail = _redact(last_output)[-400:].strip()
    return PipelineError(
        "YouTube blocked yt-dlp with a bot check (\"Sign in to confirm "
        "you're not a bot\"). This is YouTube flagging the connection, "
        "not a problem with the video link.\n"
        f"Attempts tried:\n{tried}\n"
        "Fix it with ONE of these, then run the same ingest again:\n"
        "1. Update yt-dlp (often enough on its own). In the "
        "yt-style-cloner folder:\n"
        "     Windows:   .venv\\Scripts\\python -m pip install -U yt-dlp\n"
        "     Mac/Linux: .venv/bin/python -m pip install -U yt-dlp\n"
        "   Then restart OpenCode/Antigravity so the MCP server reloads.\n"
        f"2. Let yt-dlp use your own YouTube sign-in: set "
        f"{COOKIES_BROWSER_ENV}=chrome (or edge/firefox/brave — the "
        "browser where you are signed into YouTube) in the MCP config "
        "environment (see README/INTEGRATION troubleshooting), restart "
        "OpenCode/Antigravity, and retry. On Windows, close that browser "
        "first if yt-dlp says the cookie database is locked. Cookies "
        "stay on your machine — never paste them into chat or any file "
        "in this project.\n"
        "3. Or download the video yourself in your browser and give the "
        "local file to ingest_file instead — no YouTube request needed.\n"
        f"Last yt-dlp output:\n{tail}")


def _with_extra_args(cmd: list[str], extra: list[str]) -> list[str]:
    """Insert extra yt-dlp options before the final URL argument."""
    if not extra:
        return list(cmd)
    return list(cmd[:-1]) + extra + [cmd[-1]]


def _run_ytdlp(cmd: list[str], runner=None, env=None):
    """Run one yt-dlp command with the bot-check fallback chain.

    Attempt 1: normal. On a bot-check/sign-in error only: attempt 2 with
    alternative player clients, then attempt 3 with cookies if configured
    (cookies + alternative clients). Any other error fails immediately,
    unchanged. Returns the successful CompletedProcess.
    """
    runner = runner or (lambda c: subprocess.run(c, capture_output=True,
                                                 text=True))
    cookies = cookie_args(env)  # validate up front, clear error if wrong
    attempts: list[tuple[str, list[str]]] = [("normal request", [])]
    attempts.append((
        f"alternative player clients ({FALLBACK_PLAYER_CLIENTS})",
        ["--extractor-args",
         f"youtube:player_client={FALLBACK_PLAYER_CLIENTS}"]))
    if cookies:
        source = ("cookies from browser " + cookies[1]
                  if cookies[0] == "--cookies-from-browser"
                  else "cookies file")
        attempts.append((f"{source} + alternative player clients",
                         cookies + attempts[1][1]))
    tried: list[str] = []
    for label, extra in attempts:
        result = runner(_with_extra_args(cmd, extra))
        if result.returncode == 0:
            return result
        output = (result.stderr or "") + (result.stdout or "")
        tried.append(label)
        if not is_bot_check_error(output):
            tail = _redact(result.stderr or result.stdout or "")[-800:]
            raise PipelineError(
                f"yt-dlp failed ({' '.join(cmd[:3])} ...):\n{tail}")
        last_output = output
    raise _bot_check_error(tried, last_output)

def ytdlp_command(required: bool = False) -> list[str]:
    """How to invoke yt-dlp here. With required=True, a clear install
    error if it is missing; otherwise the conventional name (so command
    construction stays pure/testable without yt-dlp installed)."""
    exe = shutil.which("yt-dlp")
    if exe:
        return [exe]
    try:
        import yt_dlp  # noqa: F401
        return [sys.executable, "-m", "yt_dlp"]
    except ImportError:
        if required:
            raise PipelineError(
                "YouTube input needs yt-dlp, which is not installed. Run:\n"
                "  pip install yt-dlp\n"
                "(it is in requirements.txt, so `pip install -r "
                "requirements.txt` also fixes this). Or pass a local video "
                "file instead. Only download videos you own or have the "
                "rights to use.")
        return ["yt-dlp"]


def _run_json(cmd: list[str], runner=None, env=None) -> dict:
    result = _run_ytdlp(cmd, runner=runner, env=env)
    try:
        return json.loads(result.stdout)
    except (json.JSONDecodeError, TypeError):
        raise PipelineError("yt-dlp did not return JSON metadata. "
                            f"Output starts: {(result.stdout or '')[:300]!r}")


def metadata_command(url: str, count: int | None = None) -> list[str]:
    # Generous timeout/retries: channel tabs can stall on first read
    # (observed live: one read timeout, success on retry).
    cmd = ytdlp_command() + ["--flat-playlist", "-J", "--no-warnings",
                             "--socket-timeout", "30", "--retries", "3",
                             "--extractor-retries", "3"]
    if count:
        cmd += ["--playlist-end", str(count)]
    return cmd + [url]


def download_command(url: str, dest_dir: Path, max_height: int = 1080) -> list[str]:
    """Download command, resolution capped (Shorts included: height cap
    applies to the vertical stream's height as reported by yt-dlp)."""
    fmt = (f"bv*[height<={max_height}]+ba/b[height<={max_height}]"
           f"/bv*+ba/b")
    return ytdlp_command() + [
        "-f", fmt, "--merge-output-format", "mp4", "--no-playlist",
        "--no-warnings", "--socket-timeout", "30", "--retries", "3",
        "--extractor-retries", "3",
        "-o", str(Path(dest_dir) / "%(id)s.%(ext)s"), url]


def _entry_video(entry: dict) -> dict | None:
    vid = entry.get("id") or ""
    url = entry.get("url") or entry.get("webpage_url") or ""
    if url and not url.startswith("http") and VIDEO_ID_RE.match(url):
        url = f"https://www.youtube.com/watch?v={url}"
    if not url and VIDEO_ID_RE.match(str(vid)):
        url = f"https://www.youtube.com/watch?v={vid}"
    if not url or "/channel/" in url or "/@" in url:
        return None
    match = re.search(r"(?:v=|youtu\.be/|shorts/)([A-Za-z0-9_-]{6,})", url)
    return {"video_id": match.group(1) if match else str(vid),
            "url": url,
            "title": entry.get("title"),
            "channel": entry.get("channel") or entry.get("uploader"),
            "channel_id": entry.get("channel_id") or entry.get("uploader_id"),
            "channel_url": entry.get("channel_url") or entry.get("uploader_url"),
            "duration": entry.get("duration"),
            "is_short": "/shorts/" in url}


def _entries(data: dict) -> list[dict]:
    if isinstance(data.get("entries"), list):
        return [e for e in data["entries"] if isinstance(e, dict)]
    return [data]


def _channel_candidates(entries: list[dict]) -> list[dict]:
    """Channel-shaped entries from a channel-filtered search."""
    out = []
    for entry in entries:
        url = entry.get("url") or entry.get("webpage_url") or ""
        channel_url = entry.get("channel_url") or entry.get("uploader_url") or ""
        if "/channel/" in url or "/@" in url:
            channel_url = url.split("?")[0]
        if not channel_url or ("/channel/" not in channel_url
                               and "/@" not in channel_url):
            continue
        out.append({
            "channel_url": channel_url,
            "channel": entry.get("channel") or entry.get("title"),
            "channel_id": entry.get("channel_id") or entry.get("id"),
            "handle": entry.get("uploader_id"),
            "verified": bool(entry.get("channel_is_verified")),
            "followers": entry.get("channel_follower_count") or 0,
        })
    return out


def rank_channel_candidates(name: str, candidates: list[dict]) -> list[dict]:
    """Exact title/handle match first, then verified, then followers.

    Live-tested: searching "YouTube" returns the exact @YouTube channel
    third, behind unrelated channels — never take entry 0 blindly.
    """
    wanted = re.sub(r"[^a-z0-9]", "", name.lower())

    def score(c):
        title = re.sub(r"[^a-z0-9]", "", str(c.get("channel") or "").lower())
        handle = re.sub(r"[^a-z0-9]", "",
                        str(c.get("handle") or "").lstrip("@").lower())
        exact = 2 if wanted and wanted in (title, handle) else \
            (1 if wanted and (wanted in title or title in wanted) else 0)
        return (exact, bool(c.get("verified")), c.get("followers") or 0)

    return sorted(candidates, key=score, reverse=True)


def resolve_channel_name(name: str, runner=None, env=None) -> dict:
    """Plain channel name -> channel_url, via channel-filtered search.

    Candidates are re-ranked (exact match > verified > followers) and the
    full candidate list is returned so the caller can show/confirm it.
    Falls back to a video search and takes the first result's channel.
    """
    data = _run_json(metadata_command(channel_search_url(name), count=10),
                     runner=runner, env=env)
    candidates = rank_channel_candidates(name, _channel_candidates(_entries(data)))
    if candidates:
        best = dict(candidates[0])
        best["via"] = "channel search"
        best["candidates"] = candidates
        return best
    # Fallback: plain video search, first result's channel.
    data = _run_json(metadata_command(f"ytsearch10:{name}", count=10),
                     runner=runner, env=env)
    for entry in _entries(data):
        channel_url = entry.get("channel_url") or entry.get("uploader_url")
        if channel_url:
            return {"channel_url": channel_url,
                    "channel": entry.get("channel") or entry.get("uploader"),
                    "channel_id": entry.get("channel_id") or entry.get("uploader_id"),
                    "via": "video search fallback", "candidates": []}
    raise PipelineError(
        f"Could not resolve channel name {name!r} to a YouTube channel. "
        "Try the exact @handle or channel URL instead.")


def resolve_input(text: str, count: int = 1, tab: str | None = None,
                  runner=None, env=None) -> dict:
    """Resolve any accepted input to a list of videos to ingest.

    Returns {"input": parsed, "channel": {...}|None, "videos": [video, ...]}.
    Metadata only — nothing is downloaded here.
    """
    parsed = parse_youtube_input(text)
    if runner is None:
        ytdlp_command(required=True)
    count = max(1, int(count))
    if parsed["kind"] == "video":
        data = _run_json(ytdlp_command() + ["-J", "--no-playlist",
                                            "--no-warnings", parsed["url"]],
                         runner=runner, env=env)
        video = _entry_video(data) or {"video_id": parsed["video_id"],
                                       "url": parsed["url"], "title": None,
                                       "is_short": parsed.get("is_short", False)}
        video.setdefault("is_short", parsed.get("is_short", False))
        return {"input": parsed, "channel": {
                    "channel": data.get("channel") or data.get("uploader"),
                    "channel_id": data.get("channel_id"),
                    "channel_url": data.get("channel_url") or data.get("uploader_url")},
                "videos": [video]}

    channel = {"channel_url": parsed.get("channel_url"),
               "channel": parsed.get("handle") or parsed.get("name"),
               "channel_id": parsed.get("channel_id"), "via": parsed["kind"]}
    if parsed["kind"] == "channel_name":
        channel = resolve_channel_name(parsed["name"], runner=runner, env=env)
    list_url = channel_tab_url(channel["channel_url"],
                               tab or parsed.get("tab") or "videos")
    data = _run_json(metadata_command(list_url, count=count), runner=runner, env=env)
    videos = [v for v in (_entry_video(e) for e in _entries(data)) if v][:count]
    if not videos:
        raise PipelineError(
            f"No videos found at {list_url}. The channel may have no public "
            f"{tab or parsed.get('tab') or 'videos'}, or YouTube blocked the "
            "metadata request. Try --tab shorts, or pass a direct video URL.")
    if data.get("channel") or data.get("uploader"):
        channel["channel"] = data.get("channel") or data.get("uploader")
    channel["listed_from"] = list_url
    return {"input": parsed, "channel": channel, "videos": videos}


def download_video(url: str, dest_dir: Path, max_height: int = 1080,
                   runner=None, env=None) -> Path:
    """Download one video (<=max_height) into dest_dir; return the file."""
    if runner is None:
        ytdlp_command(required=True)
    if not shutil.which("ffmpeg"):
        raise PipelineError(
            "ffmpeg is not installed or not on PATH — yt-dlp needs it to "
            "merge streams and the pipeline needs it to extract frames. "
            "Install it (https://ffmpeg.org/download.html), then re-run.")
    dest_dir = Path(dest_dir)
    dest_dir.mkdir(parents=True, exist_ok=True)
    # Bot-check fallback chain (alt player clients, then cookies) lives
    # in _run_ytdlp; it raises the plain-English fix-it error itself.
    result = _run_ytdlp(download_command(url, dest_dir, max_height),
                        runner=runner, env=env)
    exts = {".mp4", ".mov", ".mkv", ".webm", ".avi", ".m4v"}
    files = [p for p in dest_dir.iterdir() if p.suffix.lower() in exts]
    if not files:
        tail = _redact(result.stderr or "")[-800:]
        raise PipelineError(f"yt-dlp download failed for {url}:\n{tail}")
    return max(files, key=lambda p: p.stat().st_mtime)

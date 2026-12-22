#!/usr/bin/env python3
"""Preflight check for Samuel's YouTube Style Cloner MCP pack.

Put this file inside the unzipped yt-style-cloner folder and run it with
the project venv BEFORE opening Antigravity:

    Windows:      .venv\\Scripts\\python check_first_run.py
    macOS/Linux:  .venv/bin/python check_first_run.py

It checks Python, the free dependencies, ffmpeg, and that the MCP
server answers a real handshake with its 27 tools. No API keys, no
network, nothing paid. Every FAIL line says the exact fix.
"""
import importlib
import json
import shutil
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
fails = []


def check(label, ok, fix=""):
    print(("PASS  " if ok else "FAIL  ") + label)
    if not ok:
        fails.append(label)
        if fix:
            print("      fix: " + fix)
    return ok


# 1. Python version
v = sys.version_info
check(f"Python {v.major}.{v.minor}.{v.micro} (need 3.10+)",
      (v.major, v.minor) >= (3, 10),
      "install Python 3.10 or newer from python.org, then remake .venv")

# 2. Running inside the project venv (the MCP config points at it)
in_venv = sys.prefix != sys.base_prefix
check(f"running in a venv ({sys.executable})", in_venv,
      "run me with the venv python: .venv\\Scripts\\python (Windows) "
      "or .venv/bin/python (macOS/Linux)")

# 3. Free dependencies from requirements.txt
for mod, pkg in [("PIL", "Pillow"), ("numpy", "numpy"), ("yaml", "PyYAML"),
                 ("requests", "requests"), ("yt_dlp", "yt-dlp")]:
    try:
        importlib.import_module(mod)
        check(f"import {pkg}", True)
    except Exception as e:
        check(f"import {pkg}", False,
              f"activate .venv, then: pip install -r requirements.txt  ({e})")

# 4. ffmpeg on PATH (frame extraction needs it; it is not a pip package)
ff = shutil.which("ffmpeg")
check(f"ffmpeg found ({ff or 'not on PATH'})", bool(ff),
      "install free ffmpeg from ffmpeg.org/download.html and reopen the terminal")

# 5. MCP server present beside this script
server = HERE / "mcp_server.py"
check(f"mcp_server.py beside this script ({server})", server.exists(),
      "move check_first_run.py into the unzipped yt-style-cloner folder")

# 6. Real MCP handshake: initialize + tools/list over stdio
if server.exists():
    msgs = [
        {"jsonrpc": "2.0", "id": 1, "method": "initialize",
         "params": {"protocolVersion": "2024-11-05", "capabilities": {},
                    "clientInfo": {"name": "check_first_run", "version": "1"}}},
        {"jsonrpc": "2.0", "method": "notifications/initialized"},
        {"jsonrpc": "2.0", "id": 2, "method": "tools/list", "params": {}},
    ]
    payload = "\n".join(json.dumps(m) for m in msgs) + "\n"
    try:
        out = subprocess.run([sys.executable, str(server)], input=payload,
                             capture_output=True, text=True, timeout=20)
        tools = []
        for line in out.stdout.splitlines():
            try:
                obj = json.loads(line)
            except ValueError:
                continue
            if obj.get("id") == 2:
                tools = [t["name"] for t in obj["result"]["tools"]]
        check(f"MCP handshake answers, {len(tools)} tools listed (expect 27)",
              len(tools) == 27,
              "send Muse this whole output plus a screenshot of Antigravity's MCP panel")
        if tools:
            print("      tools: " + ", ".join(tools))
    except Exception as e:
        check("MCP handshake answers", False, f"send Muse this output ({e})")

print()
if fails:
    print(f"NOT READY: {len(fails)} check(s) failed above. Fix those first, "
          "then run me again. Do not debug inside Antigravity yet.")
    sys.exit(1)
print("ALL PASS. Now add the server to Antigravity's raw MCP config "
      "(path must point at THIS folder's .venv python + mcp_server.py), "
      "restart Antigravity, and give its agent the instruction in INTEGRATION.md.")

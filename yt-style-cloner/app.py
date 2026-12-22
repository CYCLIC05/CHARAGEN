#!/usr/bin/env python3
"""Frontend entry point: python app.py  ->  http://127.0.0.1:8765"""
import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent / "src"))
from webapp import serve  # noqa: E402

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="yt-style-cloner frontend")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8765)
    args = parser.parse_args()
    raise SystemExit(serve(args.host, args.port))

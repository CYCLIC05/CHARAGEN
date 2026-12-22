"""YouTube bot-check fallback: cookies env vars, retry order, friendly
error, and no cookie values ever reaching logs/errors. Mocked subprocess
— no network, no real cookies."""
import json
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "src"))

from common import PipelineError  # noqa: E402
import youtube_input  # noqa: E402

BOT = ("ERROR: [youtube] uvpU0esVoKc: Sign in to confirm you're not a "
       "bot. Use --cookies-from-browser or --cookies for the "
       "authentication.")
URL = "https://www.youtube.com/watch?v=uvpU0esVoKc"
SECRET = "FAKE-COOKIE-VALUE-DO-NOT-LEAK-12345"


def fail(stderr=BOT):
    return SimpleNamespace(returncode=1, stdout="", stderr=stderr)


def ok(payload=None):
    return SimpleNamespace(returncode=0,
                           stdout=json.dumps(payload or {"id": "x"}),
                           stderr="")


class CookieArgsTests(unittest.TestCase):
    def test_unset_means_no_cookie_args(self):
        self.assertEqual(youtube_input.cookie_args({}), [])

    def test_browser_env_builds_arg(self):
        for browser in ("chrome", "edge", "firefox", "brave", "Chrome"):
            self.assertEqual(
                youtube_input.cookie_args(
                    {"YT_CLONER_COOKIES_FROM_BROWSER": browser}),
                ["--cookies-from-browser", browser.lower()])

    def test_browser_with_profile(self):
        self.assertEqual(
            youtube_input.cookie_args(
                {"YT_CLONER_COOKIES_FROM_BROWSER": "chrome:Default"}),
            ["--cookies-from-browser", "chrome:Default"])

    def test_invalid_browser_rejected_clearly(self):
        with self.assertRaises(PipelineError) as ctx:
            youtube_input.cookie_args(
                {"YT_CLONER_COOKIES_FROM_BROWSER": "netscape; rm -rf"})
        self.assertIn("chrome", str(ctx.exception))

    def test_cookies_file_must_exist_and_is_never_read(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "cookies.txt"
            path.write_text(SECRET)
            self.assertEqual(
                youtube_input.cookie_args(
                    {"YT_CLONER_COOKIES_FILE": str(path)}),
                ["--cookies", str(path)])
            with self.assertRaises(PipelineError):
                youtube_input.cookie_args(
                    {"YT_CLONER_COOKIES_FILE": str(Path(tmp) / "nope.txt")})

    def test_browser_wins_over_file(self):
        args = youtube_input.cookie_args(
            {"YT_CLONER_COOKIES_FROM_BROWSER": "edge",
             "YT_CLONER_COOKIES_FILE": "/does/not/exist.txt"})
        self.assertEqual(args, ["--cookies-from-browser", "edge"])


class FallbackChainTests(unittest.TestCase):
    def test_bot_check_retries_alt_clients_then_cookies(self):
        calls = []

        def runner(cmd):
            calls.append(cmd)
            return fail() if len(calls) < 3 else ok()

        youtube_input._run_json(
            youtube_input.metadata_command(URL), runner=runner,
            env={"YT_CLONER_COOKIES_FROM_BROWSER": "chrome"})
        self.assertEqual(len(calls), 3)
        # 1: normal, no extras. 2: alt clients, no cookies.
        # 3: cookies + alt clients. URL always stays last.
        self.assertNotIn("--extractor-args", calls[0])
        self.assertNotIn("--cookies-from-browser", calls[0])
        self.assertIn("youtube:player_client=android,ios,tv", calls[1])
        self.assertNotIn("--cookies-from-browser", calls[1])
        self.assertIn("--cookies-from-browser", calls[2])
        self.assertIn("chrome", calls[2])
        self.assertIn("youtube:player_client=android,ios,tv", calls[2])
        for cmd in calls:
            self.assertEqual(cmd[-1], URL)

    def test_alt_client_retry_can_succeed_without_cookies(self):
        calls = []

        def runner(cmd):
            calls.append(cmd)
            return fail() if len(calls) == 1 else ok({"entries": []})

        data = youtube_input._run_json(
            youtube_input.metadata_command(URL), runner=runner, env={})
        self.assertEqual(data, {"entries": []})
        self.assertEqual(len(calls), 2)

    def test_non_bot_error_fails_immediately_no_retry(self):
        calls = []

        def runner(cmd):
            calls.append(cmd)
            return fail("ERROR: Private video. Sign in if you've been "
                        "granted access to this video")

        # "Sign in if..." is not the bot check: no retry chain.
        with self.assertRaises(PipelineError):
            youtube_input._run_json(
                youtube_input.metadata_command(URL), runner=runner, env={})
        self.assertEqual(len(calls), 1)

    def test_friendly_final_error_names_attempts_and_fixes(self):
        with self.assertRaises(PipelineError) as ctx:
            youtube_input._run_json(
                youtube_input.metadata_command(URL),
                runner=lambda cmd: fail(), env={})
        text = str(ctx.exception)
        self.assertIn("bot check", text)
        self.assertIn("1. normal request", text)
        self.assertIn("2. alternative player clients", text)
        self.assertIn("pip install -U yt-dlp", text)
        self.assertIn(".venv\\Scripts\\python", text)       # Windows
        self.assertIn("YT_CLONER_COOKIES_FROM_BROWSER=chrome", text)
        self.assertIn("close that browser", text)
        self.assertIn("ingest_file", text)
        self.assertIn("never paste them", text)

    def test_friendly_error_with_cookies_names_cookie_attempt(self):
        with self.assertRaises(PipelineError) as ctx:
            youtube_input._run_json(
                youtube_input.metadata_command(URL),
                runner=lambda cmd: fail(),
                env={"YT_CLONER_COOKIES_FROM_BROWSER": "edge"})
        self.assertIn("3. cookies from browser edge", str(ctx.exception))

    @unittest.skipUnless(__import__("shutil").which("ffmpeg"),
                         "ffmpeg prerequisite")
    def test_download_video_uses_same_chain(self):
        calls = []
        with tempfile.TemporaryDirectory() as tmp:
            dest = Path(tmp)

            def runner(cmd):
                calls.append(cmd)
                if len(calls) < 3:
                    return fail()
                (dest / "uvpU0esVoKc.mp4").write_bytes(b"fake")
                return ok()

            got = youtube_input.download_video(
                URL, dest, runner=runner,
                env={"YT_CLONER_COOKIES_FROM_BROWSER": "firefox"})
            self.assertEqual(got.name, "uvpU0esVoKc.mp4")
            self.assertEqual(len(calls), 3)
            self.assertIn("--cookies-from-browser", calls[2])
            self.assertIn("firefox", calls[2])

    def test_channel_resolution_uses_same_chain(self):
        calls = []

        def runner(cmd):
            calls.append(cmd)
            if len(calls) == 1:
                return fail()
            return ok({"channel": "Ricks Clips", "entries": [
                {"id": "vid12345678",
                 "url": "https://www.youtube.com/watch?v=vid12345678"}]})

        resolved = youtube_input.resolve_input(
            "@RicksClips", count=1, runner=runner, env={})
        self.assertEqual(resolved["videos"][0]["video_id"], "vid12345678")
        self.assertEqual(len(calls), 2)  # bot check, then alt clients


class NoCookieLeakTests(unittest.TestCase):
    def test_cookie_file_contents_never_in_error(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "cookies.txt"
            path.write_text(f".youtube.com\tTRUE\t/\tTRUE\t0\tSID\t{SECRET}")
            with self.assertRaises(PipelineError) as ctx:
                youtube_input._run_json(
                    youtube_input.metadata_command(URL),
                    runner=lambda cmd: fail(),
                    env={"YT_CLONER_COOKIES_FILE": str(path)})
            self.assertNotIn(SECRET, str(ctx.exception))

    def test_cookie_shaped_output_is_redacted(self):
        noisy = BOT + f"\nCookie: SID={SECRET} --cookies {SECRET}"
        with self.assertRaises(PipelineError) as ctx:
            youtube_input._run_json(
                youtube_input.metadata_command(URL),
                runner=lambda cmd: fail(noisy), env={})
        self.assertNotIn(SECRET, str(ctx.exception))

    def test_bot_check_detection(self):
        self.assertTrue(youtube_input.is_bot_check_error(BOT))
        self.assertTrue(youtube_input.is_bot_check_error(
            "Sign in to confirm you’re not a bot"))  # curly apostrophe
        self.assertFalse(youtube_input.is_bot_check_error(
            "ERROR: Video unavailable"))


if __name__ == "__main__":
    unittest.main()

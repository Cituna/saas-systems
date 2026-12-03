# Stdlib unittest for the social checker; runs offline.
import json, subprocess, sys, tempfile, unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CHECK = ROOT / "skill" / "social-posting" / "check_posts.py"
sys.path.insert(0, str(CHECK.parent))
import check_posts as cp  # noqa: E402


def run(*args, cwd=None):
    return subprocess.run([sys.executable, str(CHECK), *args], capture_output=True, text=True, cwd=cwd)


class XLength(unittest.TestCase):
    def test_link_counts_23(self):
        self.assertEqual(cp.x_length("see https://example.com/a/very/long/path/that/is/long"), 4 + 23)

    def test_emoji_counts_2(self):
        self.assertEqual(cp.x_length("hi \U0001F447"), 5)


class Checker(unittest.TestCase):
    def test_good_batch_passes(self):
        r = run(str(ROOT / "examples/posts.example.json"), "--now", "2027-02-01T00:00")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertIn("OK: 2 post(s), 7 versions.", r.stdout)

    def test_bad_batch_fails_each_way(self):
        r = run(str(ROOT / "examples/bad.example.json"), "--now", "2027-02-01T00:00")
        self.assertEqual(r.returncode, 1)
        for needle in ("already past", "x: 303 characters", "needs a picture or a video",
                       "em dash", "same text as bluesky"):
            self.assertIn(needle, r.stdout)

    def test_payload_maps_channels_and_defaults_to_draft(self):
        with tempfile.TemporaryDirectory() as d:
            r = run(str(ROOT / "examples/posts.example.json"), "--now", "2027-02-01T00:00",
                    "--payload", str(ROOT / "examples/channels.example.json"), cwd=d)
            self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
            p = json.loads((Path(d) / "payload.json").read_text())
        self.assertTrue(p["draft"])
        self.assertTrue(p["idempotency_prefix"].startswith("example-week-"))
        first, second = p["posts"]
        self.assertEqual(first["channels"], ["ch_x_example", "ch_li_example", "ch_th_example", "ch_bs_example"])
        self.assertEqual(first["first_comment"], "https://example.com/guide/cold-email")
        self.assertIn("one true thing", first["overrides"]["ch_x_example"]["text"])
        self.assertEqual(second["media"], ["md_example_video"])
        self.assertEqual(second["overrides"]["ch_yt_example"]["post_type"], "short")
        self.assertIn("title", second["overrides"]["ch_yt_example"]["options"])

    def test_payload_refuses_a_file_not_uploaded(self):
        doc = json.loads((ROOT / "examples/posts.example.json").read_text())
        del doc["posts"][1]["media"][0]["id"]
        with tempfile.TemporaryDirectory() as d:
            f = Path(d) / "p.json"
            f.write_text(json.dumps(doc))
            r = run(str(f), "--now", "2027-02-01T00:00", "--payload", str(ROOT / "examples/channels.example.json"), cwd=d)
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("upload renders/cold-email-short.mp4 first", r.stdout + r.stderr)


if __name__ == "__main__":
    unittest.main()

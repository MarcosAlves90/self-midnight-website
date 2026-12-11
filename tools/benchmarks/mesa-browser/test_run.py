"""Validate the Mesa benchmark runner without launching a browser."""
from contextlib import redirect_stderr
import io
import json
import unittest

from run import DEFAULT_URL, capture, fixture_visit, paired_summary, parse_args


CANDIDATE = DEFAULT_URL.replace("19502", "19503")


class RunnerTest(unittest.TestCase):
    def test_default_capture_remains_compatible(self):
        args = parse_args(["--sizes", "8", "--trials", "1"])
        records = []
        capture(args, lambda *_: {"turn": 17}, lambda data, **_: records.append(json.loads(data)))
        self.assertEqual(records, [
            {"size": 8, "trial": 1, "turn": 17},
            {"size": 8, "viewport": [1024, 720], "summaryMs": {
                "turn": {"median": 17, "min": 17, "max": 17},
            }},
        ])

    def test_pairs_alternate_order_and_use_same_fixture_dimensions(self):
        args = parse_args(["--sizes", "8", "64", "--width", "768", "--height", "900", "--compare-url", CANDIDATE])
        calls, records = [], []

        def trial(options, url, size, number):
            self.assertEqual((options.width, options.height, options.port), (768, 900, 29502))
            calls.append((url, size, number))
            return {"turn": 10 * number + (2 if url == CANDIDATE else 0)}

        capture(args, trial, lambda data, **_: records.append(json.loads(data)))
        for index, size in enumerate((8, 64)):
            self.assertEqual(calls[index * 6:(index + 1) * 6], [
                (DEFAULT_URL, size, 1), (CANDIDATE, size, 1),
                (CANDIDATE, size, 2), (DEFAULT_URL, size, 2),
                (DEFAULT_URL, size, 3), (CANDIDATE, size, 3),
            ])
            self.assertEqual([r["variant"] for r in records[index * 7:index * 7 + 6]],
                             ["baseline", "candidate", "candidate", "baseline", "baseline", "candidate"])
            summary = records[index * 7 + 6]
            self.assertEqual(summary["samplesPerVariant"], 3)
            self.assertEqual(summary["comparisonMs"]["turn"]["pairedMedianDelta"], 2)
            self.assertTrue(summary["comparisonMs"]["turn"]["rangesOverlap"])

    def test_comparison_reports_variation_and_the_median_of_paired_deltas(self):
        summary = paired_summary({
            "baseline": [{"turn": 40, "zoom": 8}, {"turn": 9, "zoom": 9}, {"turn": 41, "zoom": 7}],
            "candidate": [{"turn": 10, "zoom": 4}, {"turn": 50, "zoom": 6}, {"turn": 42, "zoom": 5}],
        })
        self.assertEqual(summary["turn"]["baseline"], {"median": 40, "min": 9, "max": 41})
        self.assertEqual(summary["turn"]["candidate"], {"median": 42, "min": 10, "max": 50})
        self.assertEqual(summary["turn"]["pairedMedianDelta"], 1)
        self.assertTrue(summary["turn"]["rangesOverlap"])
        self.assertFalse(summary["zoom"]["rangesOverlap"])

    def test_rejects_undersampled_same_url_or_screenshot_comparisons(self):
        cases = [
            ["--compare-url", CANDIDATE, "--trials", "2"],
            ["--compare-url", DEFAULT_URL + "?size=64"],
            ["--compare-url", CANDIDATE, "--screenshots", "."],
        ]
        for argv in cases:
            with self.subTest(argv=argv), redirect_stderr(io.StringIO()), self.assertRaises(SystemExit):
                parse_args(argv)

    def test_rejects_nonlocal_and_authenticated_fixture_urls(self):
        for url in ("https://example.test:19503/path", "http://user:secret@localhost:19502/path"):
            with self.subTest(url=url), redirect_stderr(io.StringIO()), self.assertRaises(SystemExit):
                parse_args(["--url", url])

    def test_visit_resets_only_runner_inputs(self):
        base = DEFAULT_URL + "?size=64&visit=warm&fixture=unchanged#marker"
        self.assertEqual(fixture_visit(base, 8), DEFAULT_URL + "?fixture=unchanged&size=8")
        self.assertEqual(fixture_visit(base, 64, warm=True), DEFAULT_URL + "?fixture=unchanged&size=64&visit=warm")


if __name__ == "__main__":
    unittest.main()

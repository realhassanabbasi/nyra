"""Offline regression tests. No MongoDB and no private data required."""

import unittest
import json
from pathlib import Path

from detector import Prompt, Span, detect
from ml.model import load


class Rules(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.model, cls.stats = load()

    def scan(self, text, **opts):
        result = detect(self.model, self.stats["version"], Prompt(text=text, **opts))
        source = "".join(v.original if isinstance(v, Span) else v for v in result.parts)
        self.assertEqual(source, text)
        return result

    def test_shared_cases(self):
        cases = json.loads(
            (Path(__file__).parents[1] / "tests/prompts.json").read_text()
        )
        for text, expected in cases:
            with self.subTest(text=text):
                result = self.scan(text)
                self.assertEqual(
                    [x.original for x in result.parts if isinstance(x, Span)], expected
                )

    def test_scores_and_placeholders(self):
        result = self.scan(
            "My name is Zoya Mir from Islamabad. Email ZOYA MIR.", style="placeholder"
        )
        self.assertEqual(
            result.revised, "My name is [NAME_1] from [LOCATION_1]. Email [NAME_1]."
        )
        self.assertEqual((result.original_safety, result.revised_safety), (55, 100))

    def test_no_match(self):
        self.assertEqual(self.scan("explain how rain forms").count, 0)

    def test_no_alias_collision(self):
        self.assertNotIn("Sara", self.scan("I am Sara from Bristol").revised)
        s = self.scan("Amina Khan and Sara Malik, email contact1@example.org")
        self.assertNotIn("Sara Malik", s.revised)
        self.assertNotIn("contact1@example.org", s.revised)

    def test_engineer(self):
        result = self.scan("API key: secret_test_42 and 192.0.2.19", profile="Engineer")
        self.assertEqual(result.count, 2)
        self.assertNotIn("secret_test_42", result.revised)

    def test_mixed(self):
        r = self.scan("Ali Raza ko call karo 0300-0000000. CNIC 00000-0000000-0 hai.")
        self.assertEqual(r.count, 3)
        self.assertIn("ko call karo", r.revised)

    def test_preset(self):
        self.assertEqual(
            self.scan("Amina Khan in Lahore", names=False, locations=False).count, 0
        )
        self.assertEqual(self.scan("student 123456", profile="Student").count, 1)

    def test_manual_with_regex_symbols(self):
        r = self.scan("📌 [a.b] and [a.b]", manual=["[a.b]"])
        self.assertEqual(r.revised, "📌 [Detail 1] and [Detail 1]")

    def test_no_sensitive_output(self):
        for value in [
            "password=secretDemo",
            "test@example.org",
            "4111 1111 1111 1111",
            "PK00TEST0000000000000000",
            "Address: 77 Example Road",
        ]:
            self.assertNotIn(value, self.scan(value).revised)

    def test_overlap(self):
        result = self.scan("Email kira@example.org", manual=["kira"])
        self.assertNotIn(
            "@example.org", result.revised.replace("contact1@example.org", "")
        )
        self.assertEqual(result.revised, "Email contact1@example.org")

    def test_classifier_runs(self):
        r = self.scan("reply to Thekla Denis now")
        self.assertTrue(
            any(isinstance(x, Span) and x.confidence is not None for x in r.parts)
        )


if __name__ == "__main__":
    unittest.main()

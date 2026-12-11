#!/usr/bin/env python3
"""Tests use temporary synthetic reports/media, never a publishable EP001.

The passing fixture demonstrates structural gate behavior, not tax correctness
or successful video generation. No fixture is saved into the delivered package.
"""
import copy
import hashlib
import json
import re
import subprocess
import sys
import tempfile
import unittest
from datetime import date
from pathlib import Path

from validate_episode import (PACKAGE_ROOT, REQUIRED_PUBLISH_CHECKS, REQUIRED_QA, REQUIRED_LOGO_CHECKS,
                              canonical_hash, idempotency_key, release_hash,
                              strict_json, validate)


class ReleaseGateTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="xiaodu_gate_test_")
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.episode = strict_json(PACKAGE_ROOT / "examples/EP001.json")
        self.character = strict_json(PACKAGE_ROOT / "config/character.json")
        self.voice = strict_json(PACKAGE_ROOT / "config/voice.json")
        self.ledger = {"schema_version": "0.1.0", "records": []}
        self.as_of = date(2026, 12, 12)

    def evidence(self, name):
        path = self.root / name
        payload = ("SYNTHETIC UNIT TEST ONLY. NOT A REAL QA REPORT OR MEDIA FILE. " + name).encode()
        path.write_bytes(payload)
        return {"path": name, "sha256": hashlib.sha256(payload).hexdigest()}

    def passing_fixture(self):
        # Explicitly fictitious provider IDs are restricted to this temp fixture.
        self.character.update(status="approved", master_reference=self.evidence("portrait.fixture"),
                              approval_evidence=self.evidence("visual_approval.fixture"),
                              generated_asset_status="approved",
                              brand_logo_reference=self.evidence("company_logo.fixture"))
        self.voice.update(status="approved", model_id="SYNTHETIC_TEST_MODEL_NOT_REAL",
                          voice_id="SYNTHETIC_TEST_VOICE_NOT_REAL", dictionary_version="fixture_v1",
                          rights_status="verified", rights_evidence=self.evidence("rights.fixture"),
                          approved_sample=self.evidence("sample.fixture"))
        self.episode["voice_snapshot"] = {name: copy.deepcopy(self.voice[name]) for name in
            ("version", "provider", "model_id", "voice_id", "dictionary_version", "brand_pronunciation")}
        self.episode["state"] = "READY_FOR_PUBLISH"
        self.episode["sources"][0]["snapshot"] = self.evidence("source.fixture")
        for kind in ("video", "audio", "subtitle"):
            self.episode["artifacts"][kind] = self.evidence(kind + ".fixture")
        publish = self.episode["publish"]
        publish.update(enabled=True, account_id="SYNTHETIC_TEST_ACCOUNT_NOT_REAL")
        publish["options"]["visibility"] = "public"
        self.episode["ai_label"].update(visible_status="verified", metadata_status="verified")
        targets = {"content": canonical_hash(self.episode["content"]),
                   "video": self.episode["artifacts"]["video"]["sha256"],
                   "audio": self.episode["artifacts"]["audio"]["sha256"],
                   "release": release_hash(self.episode)}
        for name, target in REQUIRED_QA.items():
            self.episode["qa"][name] = self.report(name, targets[target])
        self.episode["qa"]["logo_consistency"].update(
            checks={name: "pass" for name in REQUIRED_LOGO_CHECKS},
            reference_sha256=self.character["brand_logo_reference"]["sha256"])
        for name in REQUIRED_PUBLISH_CHECKS:
            publish["readiness"][name] = self.report(name, targets["release"])

    def report(self, name, binding):
        return {"status": "pass", "checker_id": "SYNTHETIC_TEST_CHECKER_NOT_REAL",
                "checked_at": "2026-12-12", "valid_until": "2026-12-13",
                "binding_sha256": binding, "evidence": self.evidence(name + ".report.fixture")}

    def check(self):
        return validate(self.episode, self.character, self.voice, self.ledger, self.as_of, self.root)

    def assert_blocked(self, code):
        result = self.check()
        self.assertFalse(result["allowed"])
        self.assertIn(code, {e["code"] for e in result["errors"]})
        return result

    def write_inputs(self):
        config = self.root / "config"
        config.mkdir(exist_ok=True)
        for file, content in ((config / "character.json", self.character),
                              (config / "voice.json", self.voice),
                              (self.root / "episode.json", self.episode),
                              (self.root / "ledger.json", self.ledger)):
            file.write_text(json.dumps(content, ensure_ascii=False), encoding="utf-8")
        return config

    def run_cli(self):
        config = self.write_inputs()
        before = (self.root / "ledger.json").read_bytes()
        result = subprocess.run([
            sys.executable, str(PACKAGE_ROOT / "scripts/validate_episode.py"),
            str(self.root / "episode.json"), "--as-of", self.as_of.isoformat(),
            "--ledger", str(self.root / "ledger.json"), "--config-dir", str(config),
            "--assets-root", str(self.root)], capture_output=True, text=True, check=False)
        self.assertEqual(before, (self.root / "ledger.json").read_bytes())
        return result, json.loads(result.stdout)

    def test_original_draft_rejected_with_exit_2(self):
        result, output = self.run_cli()
        self.assertEqual(result.returncode, 2)
        self.assertFalse(output["allowed"])
        codes = {e["code"] for e in output["errors"]}
        self.assertTrue({"STATE_NOT_READY", "VOICE_NOT_APPROVED", "CHARACTER_NOT_APPROVED", "PUBLISH_DISABLED"} <= codes)
        self.assertEqual(self.episode["state"], "SCRIPT_DRAFT")

    def test_valid_synthetic_fixture_passes_cli_without_writes(self):
        self.passing_fixture()
        result, output = self.run_cli()
        self.assertEqual(result.returncode, 0, result.stdout)
        self.assertTrue(output["allowed"], output["errors"])
        self.assertFalse(output["publishing_performed"])
        self.assertFalse(output["ledger_modified"])

    def test_expired_source_rejected(self):
        self.passing_fixture()
        self.episode["sources"][0]["evidence_expires_at"] = "2026-12-11"
        self.assert_blocked("EVIDENCE_EXPIRED")

    def test_stale_source_rejected_even_with_later_expiry(self):
        self.passing_fixture()
        self.episode["sources"][0]["verified_at"] = "2026-11-01"
        self.episode["sources"][0]["evidence_expires_at"] = "2027-01-01"
        self.assert_blocked("EVIDENCE_TOO_OLD")

    def test_unknown_conflict_failed_and_pending_qa_rejected(self):
        self.passing_fixture()
        for status in ("unknown", "conflict", "fail", "pending", True):
            with self.subTest(status=status):
                self.episode["qa"]["claim_support"]["status"] = status
                self.assert_blocked("CHECK_NOT_PASS")

    def test_missing_qa_cannot_be_replaced_by_unknown_check(self):
        self.passing_fixture()
        self.episode["qa"]["claim_support_typo"] = self.episode["qa"].pop("claim_support")
        self.assert_blocked("UNKNOWN_QA")

    def test_duplicate_key_rejected_even_for_failed_record(self):
        self.passing_fixture()
        self.ledger["records"].append({"episode_id": "EP001", "version": "0.1.0", "platform": "douyin",
            "idempotency_key": idempotency_key("EP001", "0.1.0", "douyin"), "status": "failed"})
        self.assert_blocked("DUPLICATE_RELEASE")

    def test_missing_ledger_rejected(self):
        self.passing_fixture()
        self.ledger = None
        self.assert_blocked("LEDGER_REQUIRED")

    def test_missing_scope_rejected(self):
        self.passing_fixture()
        self.episode["content"]["scope"]["subject"] = ""
        self.assert_blocked("VALUE_MISSING")

    def test_unconfirmed_brand_pronunciation_rejected(self):
        self.passing_fixture()
        self.voice["brand_pronunciation"] = {"text": "小都", "pinyin": None, "status": "pending"}
        self.assert_blocked("NAME_PRONUNCIATION_PENDING")

    def test_unknown_publish_confirmation_capability_rejected(self):
        self.passing_fixture()
        self.episode["publish"]["readiness"]["confirmation_capability"]["status"] = "unknown"
        self.assert_blocked("CHECK_NOT_PASS")

    def test_missing_ai_label_rejected(self):
        self.passing_fixture()
        self.episode["ai_label"]["visible_status"] = "pending"
        self.assert_blocked("AI_LABEL_UNVERIFIED")

    def test_unverified_voice_rights_rejected(self):
        self.passing_fixture()
        self.voice["rights_status"] = "pending"
        self.assert_blocked("VOICE_RIGHTS_PENDING")

    def test_changed_media_bytes_rejected(self):
        self.passing_fixture()
        (self.root / "video.fixture").write_bytes(b"CHANGED AFTER QA")
        self.assert_blocked("FILE_HASH_MISMATCH")

    def test_changed_script_rejected(self):
        self.passing_fixture()
        self.episode["content"]["segments"][0]["spoken_text"] = "changed after review"
        self.assert_blocked("CONTENT_HASH_MISMATCH")

    def test_source_reference_is_not_enough_without_local_evidence(self):
        self.passing_fixture()
        self.episode["sources"][0]["snapshot"] = {"path": None, "sha256": None}
        self.assert_blocked("FILE_EVIDENCE_MISSING")

    def test_unknown_claim_source_rejected(self):
        self.passing_fixture()
        self.episode["content"]["claims"][0]["source_ids"] = ["NONEXISTENT"]
        self.assert_blocked("CLAIM_EVIDENCE_MISSING")

    def test_schema_version_pattern_matches_actual_version(self):
        schema = strict_json(PACKAGE_ROOT / "config/episode.schema.json")
        self.assertIsNotNone(re.fullmatch(schema["properties"]["version"]["pattern"], "0.1.0"))

    def test_mirrored_or_missing_logo_rejected_even_if_report_says_pass(self):
        self.passing_fixture()
        for check in ("not_mirrored", "visible_when_uniform_visible"):
            with self.subTest(check=check):
                self.episode["qa"]["logo_consistency"]["checks"][check] = "fail"
                self.assert_blocked("LOGO_CHECK_NOT_PASS")
                self.episode["qa"]["logo_consistency"]["checks"][check] = "pass"

    def test_missing_logo_qa_rejected(self):
        self.passing_fixture()
        del self.episode["qa"]["logo_consistency"]
        self.assert_blocked("LOGO_CHECK_NOT_PASS")

    def test_old_logo_reference_qa_rejected(self):
        self.passing_fixture()
        self.episode["qa"]["logo_consistency"]["reference_sha256"] = "0" * 64
        self.assert_blocked("LOGO_REFERENCE_MISMATCH")

    def test_unapproved_comic_candidate_rejected(self):
        self.passing_fixture()
        self.character["generated_asset_status"] = "candidate_not_approved"
        self.assert_blocked("VISUAL_ASSET_NOT_APPROVED")


if __name__ == "__main__":
    unittest.main(verbosity=2)

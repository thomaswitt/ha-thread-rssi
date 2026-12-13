"""One-way exporter and snapshot reader tests with synthetic CLI responses."""

import json
import os
import runpy
import stat
import time
import unittest
from contextlib import chdir
from pathlib import Path
from subprocess import CompletedProcess
from tempfile import TemporaryDirectory
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
read_snapshot = runpy.run_path(ROOT / "custom_components/thread_rssi/snapshot.py")["read_snapshot"]
exporter = runpy.run_path(ROOT / "tools/export_otbr.py")
TABLE = """\
| Role | RLOC16 | Age | Avg RSSI | Last RSSI | LQ In |R|D|N| Extended MAC     | Version |
+------+--------+-----+----------+-----------+-------+-+-+-+------------------+---------+
|   C  | 0x0001 |  21 |      -78 |       -81 |     0 |1|1|1| 0000000000000002 |       5 |
|   R  | 0x0002 |   0 |      -20 |       -20 |     3 |1|1|1| 0000000000000003 |       5 |
Done
"""
RADIOS = """\
ExtAddr:0000000000000002, RLOC16:0x0001, Radios:[15.4(255)]
ExtAddr:0000000000000003, RLOC16:0x0002, Radios:[15.4(255), TREL(0)]
Done
"""


class SnapshotTest(unittest.TestCase):
    def setUp(self):
        directory = self.enterContext(TemporaryDirectory())
        self.enterContext(chdir(directory))
        self.path = Path(exporter["DESTINATION"])

    def export(self, table=TABLE, radios=RADIOS):
        replies = ["0000000000000001\nDone\n", table, radios]
        results = [CompletedProcess([], 0, stdout=value) for value in replies]
        with patch("subprocess.run", side_effect=results):
            exporter["export"]()

    def test_round_trip(self):
        self.assertIsNone(read_snapshot(str(self.path)))
        self.export()
        self.assertEqual(stat.S_IMODE(self.path.stat().st_mode), 0o600)
        ext, peers, remotes, router_id = read_snapshot(str(self.path))
        self.assertIsNone(router_id)
        self.assertEqual(remotes, [])
        self.assertEqual(ext, "0000000000000001")
        self.assertEqual(
            peers,
            [
                {
                    "ext": "0000000000000002",
                    "router": False,
                    "avg": -78,
                    "lqi": 0,
                    "trel": False,
                },
                {
                    "ext": "0000000000000003",
                    "router": True,
                    "avg": None,
                    "lqi": None,
                    "trel": True,
                },
            ],
        )

    def test_only_known_radio_peers(self):
        self.export(TABLE.replace("-78", "127"), RADIOS.replace("TREL", "unknown"))
        _, peers, _, _ = read_snapshot(str(self.path))
        self.assertEqual(len(peers), 1)
        self.assertIsNone(peers[0]["avg"])

    def test_only_unique_trel_peers_can_report_remote_tables(self):
        self.export()
        data = json.loads(self.path.read_bytes())
        child, router = data["neighbors"]
        row = child | {"error_rate": 4.29, "lqi": None}
        remote = {"ext": router["ext"], "partial": True, "neighbors": [row]}
        self.path.write_text(json.dumps(data | {"remotes": [remote]}))
        self.assertEqual(read_snapshot(str(self.path))[2], [remote])
        for invalid in (
            None,
            [None],
            [remote, remote],
            [remote | {"partial": 1}],
            [remote | {"ext": child["ext"]}],
            [remote | {"neighbors": [router]}],
            [remote | {"neighbors": [row | {"ext": data["ext"]}]}],
            *(
                [remote | {"neighbors": [row | {"error_rate": value}]}]
                for value in (True, float("nan"), -1, 101)
            ),
        ):
            with self.subTest(remotes=invalid), self.assertRaises(ValueError):
                self.path.write_text(json.dumps(data | {"remotes": invalid}))
                read_snapshot(str(self.path))

    def test_failed_cli_leaves_last_complete_file(self):
        self.export()
        previous = self.path.read_bytes()
        for radios in ("Done", "Error 7", RADIOS.removesuffix("Done\n")):
            with self.assertRaises(ValueError):
                self.export(radios=radios)
            self.assertEqual(self.path.read_bytes(), previous)

    def test_symlinks_are_never_followed(self):
        target = Path("target")
        target.write_text("unchanged")
        self.path.symlink_to(target)
        with self.assertRaises(ValueError):
            read_snapshot(str(self.path))
        self.export()
        self.assertFalse(self.path.is_symlink())
        self.assertEqual(target.read_text(), "unchanged")

    def test_reject_fifo(self):
        os.mkfifo(self.path, mode=0o600)
        with self.assertRaises(ValueError):
            read_snapshot(str(self.path))

    def test_reject_unsafe_and_malformed_files(self):
        self.export()
        data = json.loads(self.path.read_bytes())
        row = data["neighbors"][0]
        for update in (
            {"router_id": True},
            {"router_id": 63},
            {"timestamp": int(time.time()) - 151},
            {"timestamp": int(time.time()) + 60},
            {"ext": "bad"},
            {"neighbors": [row, row]},
            {"neighbors": [row | {"avg": True}]},
            {"neighbors": [row | {"trel": True}]},
            {"neighbors": [row | {"lqi": 4}]},
        ):
            with self.subTest(update=update), self.assertRaises(ValueError):
                self.path.write_text(json.dumps(data | update))
                read_snapshot(str(self.path))
        for payload in ("{", " " * 65536 + json.dumps(data)):
            self.path.write_text(payload)
            with self.assertRaises(ValueError):
                read_snapshot(str(self.path))
        self.path.write_text(json.dumps(data))
        self.path.chmod(0o644)
        with self.assertRaises(ValueError):
            read_snapshot(str(self.path))

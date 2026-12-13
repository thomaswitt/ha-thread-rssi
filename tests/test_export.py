"""Remote OpenThread readings, using synthetic command responses only."""

import runpy
import subprocess
import unittest
from pathlib import Path
from unittest.mock import patch

exporter = runpy.run_path(Path(__file__).resolve().parents[1] / "tools/export_otbr.py")
collect = exporter["collect"]
LOCAL = "0000000000000001"
REMOTE = "0000000000000002"
TABLE = """\
| Role | RLOC16 | Avg RSSI | LQ In | Extended MAC     |
+------+--------+----------+-------+------------------+
| R    | 0x0800 |      -20 |     3 | 0000000000000002 |
| R    | 0x1000 |      -70 |     2 | 0000000000000003 |
| C    | 0x0401 |      -83 |     1 | 0000000000000004 |
Done
"""
RADIOS = """\
ExtAddr:0000000000000002, RLOC16:0x0800, Radios:[15.4(255), TREL(255)]
ExtAddr:0000000000000003, RLOC16:0x1000, Radios:[15.4(255)]
ExtAddr:0000000000000004, RLOC16:0x0401, Radios:[TREL(255)]
Done
"""
CHILDREN = """\
rloc16:0x0801 ext-addr:0000000000000005 ver:5
   timeout:120 age:36 supvn:129 q-msg:0
   rx-on:no type:mtd full-net:no
   rss - ave:-72 last:-78 margin:28
   err-rate - frame:4.29% msg:0.00%
   conn-time:01:08:53
rloc16:0x0802 ext-addr:0000000000000006 ver:5
   rss - ave:127 last:127 margin:0
Done
"""
ROUTERS = """\
rloc16:0x0400 ext-addr:0000000000000001 ver:5
   rss - ave:-20 last:-20 margin:80
   err-rate - frame:1.04% msg:0.00%
rloc16:0x1000 ext-addr:0000000000000003 ver:5
   rss - ave:-51 last:-49 margin:49
   err-rate - frame:0.00% msg:0.00%
Done
"""


class MeshDiagTest(unittest.TestCase):
    def poll(self, *answers, enabled=True, table=TABLE, radios=RADIOS):
        replies = [LOCAL + "\nDone\n", table, radios, *answers]
        results = [
            subprocess.CompletedProcess([], 0, stdout=value) if isinstance(value, str) else value
            for value in replies
        ]
        with patch("subprocess.run", side_effect=results) as run:
            data = collect(meshdiag=enabled)
        self.commands = [call.args[0][4:] for call in run.call_args_list]
        return data

    def test_opt_in_only(self):
        data = self.poll(enabled=False)
        self.assertNotIn("remotes", data)
        self.assertNotIn("router_id", data)
        self.assertEqual(len(self.commands), 3)

    def test_tables_keep_error_rates_and_suppress_lan(self):
        data = self.poll(CHILDREN, ROUTERS, TABLE)
        self.assertEqual(
            self.commands[3:],
            [
                ["meshdiag", "childtable", "0x0800"],
                ["meshdiag", "routerneighbortable", "0x0800"],
                ["neighbor", "table"],
            ],
        )
        (remote,) = data["remotes"]
        self.assertEqual(remote["ext"], REMOTE)
        self.assertFalse(remote["partial"])
        child, unknown, local, router = remote["neighbors"]
        self.assertTrue(all(row["lqi"] is None for row in remote["neighbors"]))
        self.assertFalse(child["router"])
        self.assertEqual((child["avg"], child["error_rate"]), (-72, 4.29))
        self.assertEqual((unknown["avg"], unknown["error_rate"]), (None, None))
        self.assertTrue(local["trel"])
        self.assertEqual(data["router_id"], 1)
        self.assertNotIn("router_id", local)
        self.assertEqual((local["avg"], local["error_rate"]), (None, None))
        self.assertTrue(router["router"])
        self.assertEqual((router["avg"], router["error_rate"]), (-51, 0.0))

    def test_remote_pair_has_no_known_transport(self):
        radios = RADIOS.replace("15.4(255)]", "15.4(255), TREL(255)]")
        data = self.poll("Done", ROUTERS, "Done", "Done", TABLE, radios=radios)
        first, second = data["remotes"]
        self.assertEqual([row["ext"] for row in first["neighbors"]], [LOCAL])
        self.assertEqual(second["neighbors"], [])

    def test_local_router_id_includes_zero_and_highest_valid_id(self):
        for rloc, expected in (("0x0000", 0), ("0xf800", 62)):
            with self.subTest(rloc=rloc):
                data = self.poll("Done", ROUTERS.replace("0x0400", rloc), TABLE)
                self.assertEqual(data["router_id"], expected)
                self.assertEqual(len(self.commands), 6)

    def test_no_router_id_for_missing_invalid_or_already_claimed_locator(self):
        for rloc in ("0x0401", "0xfc00", "0x0800", "0x1000"):
            with self.subTest(rloc=rloc):
                data = self.poll("Done", ROUTERS.replace("0x0400", rloc), TABLE)
                self.assertNotIn("router_id", data)
        self.assertNotIn("router_id", self.poll("Done", "Done", TABLE))
        self.assertNotIn(
            "router_id", self.poll(CHILDREN.replace("0000000000000005", LOCAL), "Error 5", TABLE)
        )

    def test_router_id_requires_consensus_across_verified_reports(self):
        radios = RADIOS.replace("15.4(255)]", "15.4(255), TREL(255)]")
        other = ROUTERS.split("rloc16:0x1000")[0] + "Done"
        for rloc, expected in (("0x0400", 1), ("0x1400", None)):
            data = self.poll(
                "Done", ROUTERS, "Done", other.replace("0x0400", rloc), TABLE, radios=radios
            )
            self.assertEqual(len(data["remotes"]), 2)
            self.assertEqual(data.get("router_id"), expected)

    def test_skip_invalid_locators_and_mismatches(self):
        for rloc in ("0x0801", "0xfc00", "0x2000", "0x0800 x", "--help", "0x1000"):
            with self.subTest(rloc=rloc):
                self.assertEqual(self.poll(table=TABLE.replace("0x0800", rloc))["remotes"], [])
                self.assertEqual(len(self.commands), 3)

    def test_reassignment_and_failed_recheck_discard_remote_only(self):
        for reply in (TABLE.replace(REMOTE, "0000000000000007"), "Error 7"):
            data = self.poll(CHILDREN, ROUTERS, reply)
            self.assertEqual(data["remotes"], [])
            self.assertNotIn("router_id", data)
            self.assertEqual(len(data["neighbors"]), 3)

    def test_partial_and_failed_queries(self):
        for bad in (
            "Error 5",
            CHILDREN.replace("4.29", "101"),
            CHILDREN.replace("0x0801", "0x0401"),
            CHILDREN.replace("-72", "-999"),
            subprocess.TimeoutExpired([], 4),
        ):
            data = self.poll(bad, ROUTERS, TABLE)
            (remote,) = data["remotes"]
            self.assertTrue(remote["partial"])
            self.assertEqual(len(remote["neighbors"]), 2)
        self.assertEqual(self.poll("Error 5", "Error 6")["remotes"], [])

    def test_deadline_still_allows_identity_check(self):
        with patch("time.monotonic", side_effect=[0, 0, 21]):
            data = self.poll(CHILDREN, TABLE)
        self.assertEqual(self.commands[-1], ["neighbor", "table"])
        self.assertTrue(data["remotes"][0]["partial"])

    def test_slow_mesh_rotates_first_target(self):
        targets = {str(n): f"0x{n * 1024:04x}" for n in range(1, 5)}
        for minute, first in enumerate(targets.values()):
            with (
                patch("time.time", return_value=minute * 60),
                patch("time.monotonic", side_effect=[0, 0] + [21] * 4),
                patch("subprocess.run", side_effect=subprocess.TimeoutExpired([], 4)) as run,
            ):
                self.assertEqual(exporter["remote_tables"](LOCAL, targets, set()), ([], None))
                self.assertEqual(run.call_args.args[0][-1], first)

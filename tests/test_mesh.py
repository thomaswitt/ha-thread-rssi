"""Synthetic Matter and OTBR snapshots, independent of Home Assistant."""

import base64
import runpy
import unittest
from pathlib import Path

mesh = runpy.run_path(Path(__file__).resolve().parents[1] / "custom_components/thread_rssi/mesh.py")
Node = mesh["Node"]
Neighbor = mesh["Neighbor"]
build_mesh = mesh["build_mesh"]
matter_neighbors = mesh["matter_neighbors"]
quality = mesh["quality"]
thread_address = mesh["thread_address"]


class MeshTest(unittest.TestCase):
    def test_select_thread_only(self):
        wifi = {"7": 1, "4": "AAAAAAAA"}
        thread = {"7": 4, "4": base64.b64encode(b"abcdefgh").decode()}
        self.assertIsNone(thread_address({"0/51/0": [wifi, {"7": 4, "4": "!"}]}))
        self.assertEqual(thread_address({"0/51/0": [wifi, thread]}), "6162636465666768")

    def test_boundaries_and_partial(self):
        for local, remote, expected in (
            (-75, None, "good"),
            (-60, -76, "fair"),
            (-85, -72, "fair"),
            (None, -86, "poor"),
            (None, None, "unknown"),
        ):
            self.assertEqual(quality(local, remote), expected)

    def test_exact_address_zero_values_last_rssi_and_bad_data(self):
        rows = matter_neighbors(
            [
                {"0": (1 << 64) - 1, "5": 0, "6": None, "7": -53, "8": 0},
                {"0": 1, "6": 127},
                {},
                {"0": -1},
            ]
        )
        self.assertEqual(rows[0], Neighbor("ffffffffffffffff", -53, 0, 0))
        self.assertEqual(rows[1], Neighbor("0000000000000001", None, None))
        with self.assertRaises(ValueError):
            matter_neighbors([None, {}])

    def test_children_contribute_reverse_without_duplicate_rows(self):
        leaf = Node("a", "Shade", "01", "sleepy", "ok", [Neighbor("02", -60, 3, 5)])
        parent = Node("b", "Desk", "02", "router", "ok", [Neighbor("01", -88, 2, child=True)])
        readings = build_mesh([leaf, parent])
        self.assertEqual(readings["b"].status, "empty")
        link = readings["a"].links["b"]
        self.assertEqual((link.peer, link.reverse_rssi, link.quality), ("Desk", -88, "poor"))
        parent.neighbors.clear()
        parent.status = "timeout"
        readings = build_mesh([leaf, parent])
        self.assertIsNone(readings["a"].links["b"].reverse_rssi)
        self.assertEqual(readings["b"].status, "timeout")

    def test_parent_only_keeps_failed_read_and_rejects_ambiguous_parent(self):
        leaf = Node("a", "Shade", "01", "sleepy", "timeout")
        child = Neighbor("01", -79, 2, 4.29, child=True)
        hub = Node("b", "Hub", "02", "border_router", "ok", [child])
        other = Node("c", "Plug", "03", "router", "ok", [child])
        for status in ("timeout", "error", "not_polled", "offline", "ok"):
            leaf.status = status
            item = build_mesh([leaf, hub])["a"]
            self.assertEqual(item.status, status if status != "ok" else "partial")
            link = item.links["b"]
            self.assertEqual((link.rssi, link.reverse_rssi, link.quality), (None, -79, "fair"))
            self.assertIsNone(link.lqi)
            self.assertIsNone(link.error_rate)
            self.assertFalse(build_mesh([leaf, hub, other])["a"].links)
            self.assertFalse(build_mesh([leaf])["a"].links)

    def test_router_summary_joins_inbound_only_and_masks_trel_both_ways(self):
        hub = Node(
            "a",
            "Hub",
            "01",
            "border_router",
            "ok",
            [
                Neighbor("02", -20, 3, trel=True),
                Neighbor("03", -56, 3),
            ],
        )
        other = Node("b", "Hub", "02", "border_router", "ok", [Neighbor("01", -20, 3)])
        plug = Node("c", "Plug", "03", "router", "ok", [Neighbor("01", -75, 2)])
        leaf = Node("d", "Leaf", "04", "sleepy", "ok", [Neighbor("01", -81, 3)])
        readings = build_mesh([hub, other, plug, leaf])
        for source, target in (("a", "b"), ("b", "a")):
            link = readings[source].links[target]
            self.assertEqual(link.quality, "trel")
            self.assertIsNone(link.rssi)
            self.assertIsNone(link.reverse_rssi)
            self.assertIsNone(link.lqi)
        self.assertEqual(
            readings["a"].summary,
            {
                "radio_neighbors": 2,
                "weakest_rssi": -81,
                "weakest_peer": "Leaf",
                "trel_count": 1,
            },
        )
        hub.neighbors.clear()
        hub.status = "unmeasured"
        readings = build_mesh([hub, plug, leaf])
        self.assertEqual(readings["a"].status, "unmeasured")
        self.assertEqual(readings["a"].summary["radio_neighbors"], 2)

    def test_unknown_peer_and_statuses(self):
        device = Node("one", "Plug", "01", "router", "ok", [Neighbor("02", None, None)])
        link = build_mesh([device])["one"].links["02"]
        self.assertEqual(link.peer, "? 02")
        self.assertEqual(link.quality, "unknown")
        for status in ("offline", "error", "not_polled", "timeout", "stale", "unmeasured"):
            node = Node("a", "Test", None, "unknown", status)
            self.assertEqual(build_mesh([node])["a"].status, status)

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

    def test_only_skip_explicitly_unsupported_diagnostics(self):
        supports = mesh["supports_neighbor_table"]
        self.assertFalse(supports({"0/29/1": [29, 51]}))
        self.assertFalse(supports({"0/29/1": [29, 53], "0/53/65531": [1, 65531]}))
        for attrs in ({}, {"0/29/1": []}, {"0/29/1": [29, "53"]}, {"0/53/65531": [1, 7]}):
            self.assertTrue(supports(attrs))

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
        self.assertTrue(link.parent)
        self.assertEqual((link.peer, link.reverse_rssi, link.quality), ("Desk", -88, "poor"))
        parent.neighbors.clear()
        parent.status = "timeout"
        readings = build_mesh([leaf, parent])
        self.assertIsNone(readings["a"].links["b"].reverse_rssi)
        self.assertFalse(readings["a"].links["b"].parent)
        self.assertEqual(readings["b"].status, "timeout")

    def test_parent_is_the_unique_claiming_router_even_with_a_stronger_neighbor(self):
        for role in ("sleepy", "end_device", "reed"):
            with self.subTest(role=role):
                leaf = Node(
                    "a",
                    "Shade",
                    "01",
                    role,
                    "ok",
                    [
                        Neighbor("03", -40, 3),
                        Neighbor("02", -75, 2),
                    ],
                )
                hub = Node(
                    "b",
                    "Hub",
                    "02",
                    "border_router",
                    "partial",
                    [
                        Neighbor("01", -80, 2, child=True),
                    ],
                )
                other = Node("c", "Plug", "03", "router", "ok")
                links = build_mesh([leaf, other, hub])["a"].links
                self.assertEqual(list(links), ["b", "c"])
                self.assertTrue(links["b"].parent)
                self.assertEqual(links["b"].reverse_rssi, -80)
                self.assertFalse(links["c"].parent)

    def test_parent_requires_matching_and_unambiguous_radio_evidence(self):
        leaf = Node("a", "Shade", "01", "end_device", "ok", [Neighbor("02", -59, 3)])
        child = Neighbor("01", -70, 2, child=True)
        hub = Node("b", "Hub", "02", "leader", "ok", [child])
        other = Node("c", "Plug", "03", "router", "ok", [child])
        self.assertTrue(build_mesh([leaf, hub])["a"].links["b"].parent)
        # A previous parent may still list the child even after it has moved.
        self.assertFalse(build_mesh([leaf, hub, other])["a"].links["b"].parent)
        links = build_mesh([leaf, other])["a"].links
        self.assertEqual(list(links), ["02"])
        self.assertFalse(links["02"].parent)
        for address in ("01", "02"):
            duplicate = Node("d", "Duplicate", address, "unknown", "offline")
            links = build_mesh([duplicate, leaf, hub])["a"].links
            self.assertFalse(links["b"].parent)
        leaf.neighbors = [Neighbor("02", None, None, trel=True)]
        self.assertFalse(build_mesh([leaf, hub])["a"].links["b"].parent)
        leaf.neighbors.clear()
        hub.status = "stale"
        self.assertFalse(build_mesh([leaf, hub])["a"].links)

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

    def test_missing_role_requires_an_unambiguous_current_child_report(self):
        valve = Node("a", "Valve", "01", "unknown", "unsupported")
        child = Neighbor("01", -73, 2, child=True)
        router = Node("b", "Plug", "02", "router", "ok", [child])
        other = Node("c", "Other", "03", "leader", "ok", [child])
        reading = build_mesh([valve, router])["a"]
        self.assertEqual((reading.status, reading.node.role), ("unsupported", "unknown"))
        self.assertTrue(reading.links["b"].parent)
        self.assertEqual(reading.links["b"].reverse_rssi, -73)
        self.assertIsNone(reading.links["b"].rssi)
        self.assertFalse(build_mesh([valve, router, other])["a"].links)
        router.status = "stale"
        self.assertFalse(build_mesh([valve, router])["a"].links)
        for role in ("router", "leader", "detached"):
            valve.role = role
            self.assertFalse(build_mesh([valve, other])["a"].links)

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
                "weakest_peer_id": mesh["node_id"]("d"),
                "trel_count": 1,
            },
        )
        hub.neighbors.clear()
        hub.status = "unmeasured"
        readings = build_mesh([hub, plug, leaf])
        self.assertEqual(readings["a"].status, "unmeasured")
        self.assertEqual(readings["a"].summary["radio_neighbors"], 2)

    def test_weakest_peer_uses_same_identity_as_links(self):
        hub = Node("a", "Hub", "01", "border_router", "ok", [Neighbor("02", -77, 3)])
        leaf = Node("b", "Lamp", "02", "router", "ok", [])
        other = Node("c", "Lamp", "03", "sleepy", "ok", [Neighbor("01", -84, 3)])
        for peers, key in (([leaf, other], "c"), ([leaf], "b"), ([], "02")):
            reading = build_mesh([hub, *peers])["a"]
            self.assertEqual(reading.summary["weakest_peer_id"], mesh["node_id"](key))
        hub.neighbors.clear()
        self.assertIsNone(build_mesh([hub])["a"].summary["weakest_peer_id"])

    def test_router_hints_compare_whole_cost_and_resolve_local_destination(self):
        source = Node(
            "a",
            "Lamp",
            "0000000000000001",
            "router",
            "ok",
            [Neighbor("0000000000000002", -50, 3), Neighbor("0000000000000003", -87, 2)],
        )
        hub = Node("b", "Bridge", "0000000000000002", "border_router", "ok")
        outlet = Node("c", "Outlet", "0000000000000003", "router", "ok")
        local = Node(
            "d",
            "Local",
            "0000000000000004",
            "border_router",
            "ok",
            [Neighbor(hub.ext, None, None, trel=True)],
            router_id=0,
        )

        def link(rid, addr, hop, q):
            return {
                "0": addr,
                "1": rid << 10,
                "2": rid,
                "3": hop,
                "4": 1,
                "5": q,
                "6": q,
                "8": True,
                "9": bool(q),
            }

        first = link(2, 2, 3, 3)
        far = link(3, 3, 2, 1)
        remote = link(0, 0, 2, 0)
        source.routes = [first, far, remote, link(1, 1, 63, 0)]

        def links():
            return build_mesh([source, hub, outlet, local])["a"].links

        self.assertEqual(links()["b"].next_hop_for, ("Outlet", "Local"))
        self.assertFalse(links()["c"].next_hop_for)
        # Two identically named destinations must remain distinguishable without leaking keys.
        outlet.name = local.name = "Bridge"
        estimate = links()["b"]
        self.assertEqual(estimate.next_hop_for, ("Bridge", "Bridge"))
        self.assertEqual(estimate.next_hop_ids, (mesh["node_id"]("c"), mesh["node_id"]("d")))
        self.assertEqual(estimate.attributes()["next_hop_ids"], estimate.next_hop_ids)
        self.assertNotIn("key", estimate.attributes())
        # A tie stays direct. A local router ID on another network is not a match.
        far.update({"5": 2, "6": 2})
        local.neighbors.clear()
        self.assertEqual(links()["b"].next_hop_for, ("Router 0",))
        self.assertEqual(links()["b"].next_hop_ids, (None,))
        for bad in (
            {"3": 63},
            {"3": True},
            {"8": False},
            {"4": 0},
            {"4": 15},
            {"9": None},
            {"1": 3},
        ):
            source.routes = [first, remote | bad]
            self.assertFalse(links()["b"].next_hop_for)
        for invalid in ([], [first, first, remote], [first | {"9": False}, remote], [None, {}]):
            source.routes = invalid
            self.assertFalse(links()["b"].next_hop_for)

    def test_unknown_peer_and_statuses(self):
        device = Node("one", "Plug", "01", "router", "ok", [Neighbor("02", None, None)])
        link = build_mesh([device])["one"].links["02"]
        self.assertEqual(link.peer, "? 02")
        self.assertEqual(link.quality, "unknown")
        for status in ("offline", "error", "not_polled", "timeout", "stale", "unmeasured"):
            node = Node("a", "Test", None, "unknown", status)
            self.assertEqual(build_mesh([node])["a"].status, status)

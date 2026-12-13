# Optional local OpenThread measurements

This adds the radio readings **at one border router**, including how it hears
its children. It also flags links using Thread Radio Encapsulation Link (TREL)
over the LAN. Those links have no usable radio RSSI or LQI. The ordinary
Matter sensors work without the exporter.

The helper runs once a minute on a Linux Docker host with systemd, Python
3.11+ at `/usr/bin/python3`, Docker at `/usr/bin/docker`, and an OpenThread
Border Router container named `otbr`. Home Assistant Container needs read
access to the same configuration directory as root. The helper uses three
read-only [OpenThread CLI commands](https://openthread.io/reference/cli/commands)
inside that container. Check that the build supports all three.

```sh
sudo docker exec otbr ot-ctl extaddr
sudo docker exec otbr ot-ctl neighbor table
sudo docker exec otbr ot-ctl multiradio neighbor list
```

These commands print private network identifiers. Keep the output local.
The exporter skips any peer for which it cannot verify the transport.

## Install

Review the code before running it. The host service runs as root with Docker
access. Home Assistant only reads a file and needs no Docker socket.

From the repository root, set `HA_CONFIG` to the absolute **host directory**
mounted at `/config` in Home Assistant. The example uses `/srv/homeassistant`.
Replace that path with your own. Use a simple path without spaces.

```sh
HA_CONFIG=/srv/homeassistant
sudo install -m 0755 tools/export_otbr.py /usr/local/sbin/thread-rssi-otbr
sudo install -m 0644 tools/thread-rssi-otbr.timer /etc/systemd/system/
sed "s|^WorkingDirectory=.*|WorkingDirectory=$HA_CONFIG|" tools/thread-rssi-otbr.service \
  | sudo tee /etc/systemd/system/thread-rssi-otbr.service >/dev/null
sudo systemctl daemon-reload
sudo systemctl start thread-rssi-otbr.service
sudo stat "$HA_CONFIG/thread_rssi_otbr.json"
sudo systemctl enable --now thread-rssi-otbr.timer
```

A successful run atomically replaces `thread_rssi_otbr.json` in that directory
with a root-owned, mode-0600 file. It contains a timestamp, extended addresses,
router and TREL flags, average RSSI and inbound link quality. The integration
checks freshness each poll and discards files older than 150 seconds.
If measurements disappear, check `sudo journalctl -u thread-rssi-otbr.service -n 10`.

## Remove

Use the same host directory as during installation.

```sh
HA_CONFIG=/srv/homeassistant
sudo systemctl disable --now thread-rssi-otbr.timer
sudo systemctl stop thread-rssi-otbr.service
sudo rm /etc/systemd/system/thread-rssi-otbr.timer /etc/systemd/system/thread-rssi-otbr.service
sudo rm /usr/local/sbin/thread-rssi-otbr "$HA_CONFIG/thread_rssi_otbr.json"
sudo systemctl daemon-reload
```

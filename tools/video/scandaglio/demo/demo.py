#!/usr/bin/env python3
"""Scandaglio in modalità dimostrativa, per le riprese del video.

Avvia l'interfaccia vera dell'app (repository network-monitor, tag v1.3.0) ma sostituisce le sonde di rete con
valori simulati: latenze dei bersagli, esiti e durate dei dodici test, informazioni sulla rete. Nessun pacchetto
esce dal computer e nessun dato reale finisce nelle riprese.

Uso:  python3 demo.py <cartella-sorgenti-scandaglio> <cartella-dati> <porta>
"""

from __future__ import annotations

import json
import math
import os
import random
import shutil
import sys
import time

SRC, DATA, PORT = sys.argv[1], sys.argv[2], int(sys.argv[3])
sys.path.insert(0, SRC)

from netmon import checks, config, netinfo, probes  # noqa: E402
from netmon import monitor as monmod  # noqa: E402
from netmon.probes import ProbeResult  # noqa: E402

T0 = time.time()
GW = "192.168.1.1"

# ------------------------------------------------------------------ rete del computer (inventata)

probes.default_gateway = lambda: (GW, "en0")
probes.local_ip = lambda: "192.168.1.34"
netinfo.default_gateway = probes.default_gateway  # netinfo li importa per nome
netinfo.local_ip = probes.local_ip
netinfo.dns_servers = lambda: ["192.168.1.1", "1.1.1.1"]
netinfo.interfaces = lambda: [
    {"name": "en0", "ipv4": ["192.168.1.34/24"], "ipv6": ["fe80::1c2a:9bff:fe41:7d02/64"],
     "mac": "a4:83:e7:3c:51:0e", "status": "attiva"},
    {"name": "lo0", "ipv4": ["127.0.0.1/8"], "ipv6": ["::1/128"], "mac": "", "status": "attiva"},
]
netinfo.wifi_info = lambda: {"ssid": "Studio-Rossi", "bssid": "6c:3b:6b:a2:10:4f", "canale": "36 (5 GHz, 80 MHz)",
                             "rssi": -58, "rumore": -92, "snr": 34, "velocita": "866 Mbit/s", "sicurezza": "WPA3"}
netinfo.public_ip = lambda timeout=5.0: {"IPv4": "93.41.208.17"}
_collect = netinfo.collect


def collect(include_public: bool = True) -> dict:
    info = _collect(include_public)
    info.update(computer="MacBook-Studio", sistema="macOS 15.2 (arm64)", python="3.12.8")
    return info


netinfo.collect = collect

# ------------------------------------------------------------------ latenze dei bersagli


def wave(seed: float, t: float) -> float:
    return math.sin(t / 7.0 + seed) * .5 + math.sin(t / 2.3 + seed * 2) * .3 + math.sin(t / 19 + seed * 3) * .2


PROFILE = {  # base, ampiezza, rumore
    GW: (3.2, 1.1, .6),
    "192.168.1.20": (5.5, 2.0, 1.2),
    "1.1.1.1": (14.0, 3.0, 2.0),
    "8.8.8.8": (18.0, 3.5, 2.4),
    "google.com": (21.0, 4.0, 3.0),
}


def fake_probe(self: config.Target) -> ProbeResult:
    t = time.time() - T0
    key = GW if self.host.lower() == "gateway" else (self.host or self.url)
    if self.host.lower() == "gateway":
        self.address = GW
    rnd = random.Random(f"{key}-{int(t * 4)}")
    if self.type == "http":
        ms = 180 + 40 * wave(1.7, t) + rnd.gauss(0, 18)
    elif self.type == "dns":
        ms = 16 + 6 * wave(2.9, t) + rnd.gauss(0, 3)
    else:
        base, amp, noise = PROFILE.get(key, (12.0, 3.0, 2.0))
        ms = base + amp * wave(len(key), t) + abs(rnd.gauss(0, noise))
        if key == "192.168.1.20":
            # il server del gestionale rallenta per qualche decina di secondi, poi torna regolare
            cyc = t % 150
            if 40 < cyc < 95:
                ms += 70 * math.sin(math.pi * (cyc - 40) / 55) ** .7 + rnd.gauss(0, 9)
            if 66 < cyc < 69:
                time.sleep(min(self.timeout, 1.0))
                return ProbeResult(False, status="timeout", detail="nessuna risposta")
    ms = max(.4, ms)
    time.sleep(min(ms / 1000, .3))
    return ProbeResult(True, round(ms, 1), ttl=64)


config.Target.probe = fake_probe

# ------------------------------------------------------------------ esiti dei test diagnostici

SPEED = float(os.environ.get("DEMO_DIAG_SPEED", "0.55"))  # le attese reali sono più brevi della durata dichiarata


def row(ok, label, detail=""):
    return {"label": label, "ok": ok, "detail": detail}


CANNED = {
    "rete": (0.4, "IP 192.168.1.34 · gateway 192.168.1.1 (en0)",
             [row(True, "IP locale", "192.168.1.34"), row(True, "Gateway predefinito", "192.168.1.1 su en0"),
              row(True, "Server DNS", "192.168.1.1, 1.1.1.1")], {}, []),
    "wifi": (1.6, "Studio-Rossi · canale 36 · segnale -58 dBm",
             [row(True, "Rete", "Studio-Rossi (WPA3)"), row(True, "Segnale", "-58 dBm · rumore -92 dBm"),
              row(True, "Canale", "36 (5 GHz, 80 MHz)"), row(True, "Velocità di collegamento", "866 Mbit/s")],
             {"rssi": -58, "snr": 34, "rate": 866}, []),
    "ping": (4.2, "router 3,4 ms · Internet 15,8 ms · nessun pacchetto perso",
             [row(True, "Gateway (router) (192.168.1.1)", "perdita 0% · media 3,4 ms (min 2,1 · max 5,0) · jitter 0,8 ms"),
              row(True, "Cloudflare DNS (1.1.1.1)", "perdita 0% · media 14,2 ms (min 12,0 · max 17,9) · jitter 1,6 ms"),
              row(True, "Google DNS (8.8.8.8)", "perdita 0% · media 17,4 ms (min 15,1 · max 21,0) · jitter 1,9 ms")],
             {"gw_ms": 3.4, "gw_loss": 0, "inet_ms": 15.8, "inet_loss": 0, "jitter": 1.7}, []),
    "dns": (2.4, "sistema 18 ms · rete 21 ms · Cloudflare 12 ms",
            [row(True, "Resolver di sistema", "www.google.com in 18 ms"), row(True, "DNS della rete (192.168.1.1)", "21 ms"),
             row(True, "Cloudflare (1.1.1.1)", "12 ms"), row(True, "Google (8.8.8.8)", "16 ms"),
             row(True, "Nome inesistente", "risposta NXDOMAIN corretta")],
            {"sys_ms": 18, "net_ms": 21}, []),
    "porte": (1.9, "53, 80, 443 raggiungibili",
              [row(True, "DNS (53)", "aperta"), row(True, "HTTP (80)", "aperta"), row(True, "HTTPS (443)", "aperta")], {}, []),
    "web": (3.7, "3 siti su 3 · nessun captive portal",
            [row(True, "www.google.com", "200 in 182 ms"), row(True, "www.wikipedia.org", "200 in 214 ms"),
             row(True, "Captive portal", "nessuno")], {}, []),
    "ipv6": (2.1, "IPv6 non disponibile sulla linea",
             [row(None, "Indirizzo IPv6 globale", "nessuno")], {},
             [{"code": "no_ipv6", "level": "info", "text": "La linea non ha IPv6: per ora non è un problema."}]),
    "mtu": (6.8, "MTU 1492 (PPPoE)", [row(True, "MTU del percorso verso 1.1.1.1", "1492 byte")], {},
            [{"code": "mtu_low", "level": "warn",
              "text": "MTU 1492: tipico delle linee PPPoE. Le VPN possono frammentare i pacchetti."}]),
    "ip_pubblico": (0.7, "93.41.208.17", [row(True, "IPv4", "93.41.208.17")], {}, []),
    "orologio": (0.9, "scarto 0,12 s", [row(True, "Scarto dall'ora esatta", "0,12 s (pool.ntp.org)")], {}, []),
    "traceroute": (12.4, "9 salti fino a 1.1.1.1",
                   [row(True, "Salti", "9"), row(True, "Primo salto", "192.168.1.1 · 3 ms"),
                    row(True, "Destinazione", "1.1.1.1 · 15 ms")], {}, []),
    "velocita": (17.6, "download 284 Mbit/s · upload 41 Mbit/s",
                 [row(True, "Download", "284 Mbit/s"), row(True, "Upload", "41 Mbit/s"),
                  row(True, "Reattività sotto carico", "media")], {}, []),
}


def run_check(cid: str, ctx) -> dict:
    c = checks.CHECKS[cid]
    t0 = time.time()
    dur, summary, items, metrics, issues = CANNED[cid]
    time.sleep(dur * SPEED)
    out = {"id": cid, "name": c.name, "ts": round(t0, 3), "duration": dur, "status": None, "summary": summary,
           "items": items, "metrics": dict(metrics), "info": {}, "issues": [dict(i) for i in issues]}
    out["status"] = checks.status_of(out)
    return out


checks.run_check = run_check
monmod.DIAG_FIRST_DELAY = float(os.environ.get("DEMO_DIAG_DELAY", "2.5"))

# ------------------------------------------------------------------ cartella dati e configurazione

os.makedirs(DATA, exist_ok=True)
for name in ("logs",):
    shutil.rmtree(os.path.join(DATA, name), ignore_errors=True)
with open(os.path.join(DATA, "config.json"), "w", encoding="utf-8") as f:
    json.dump({
        "interval": 1, "timeout": 1, "down_after": 3, "slow_after": 3, "summary_every_min": 15,
        "log_dir": "logs", "csv_separator": ";", "csv_decimal": ",",
        "targets": [
            {"name": "Router", "host": "gateway", "warn_ms": 20},
            {"name": "Server gestionale", "host": "192.168.1.20", "warn_ms": 40},
            {"name": "Cloudflare DNS", "host": "1.1.1.1", "warn_ms": 80},
            {"name": "Google DNS", "host": "8.8.8.8", "warn_ms": 80},
            {"name": "Sito aziendale", "type": "http", "url": "https://gestionale.studio.lan", "interval": 5, "warn_ms": 800},
        ],
    }, f, ensure_ascii=False, indent=2)

from netmon.gui import server  # noqa: E402

server.serve(DATA, open_browser=False, port=PORT, window=False)

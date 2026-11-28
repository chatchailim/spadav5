#!/usr/bin/env python3
"""Generate one narration WAV per scene with Microsoft neural Thai voices (edge-tts).

Alternative to tts.py (Gemini). No API key needed. Requires: pip install edge-tts
and network access to speech.platform.bing.com. The connection is a WebSocket, so
behind an HTTPS proxy it is passed explicitly (--proxy) with the proxy's CA bundle.

usage: python3 tts-edge.py [scene_id ...]   (no ids = all scenes without audio yet)
env:   EDGE_VOICE (default th-TH-NiwatNeural, male) · EDGE_RATE (default -5%)
"""
import json, os, pathlib, subprocess, sys, tempfile

HERE = pathlib.Path(__file__).resolve().parent
cfg = json.loads((HERE / "scenes.json").read_text(encoding="utf-8"))
voice = os.environ.get("EDGE_VOICE", "th-TH-NiwatNeural")
rate = os.environ.get("EDGE_RATE", "-5%")
out_dir = HERE / "audio"
out_dir.mkdir(exist_ok=True)

env = dict(os.environ)
proxy = env.get("HTTPS_PROXY") or env.get("https_proxy")
ca = "/root/.ccr/ca-bundle.crt"
if proxy and os.path.exists(ca):
    env["SSL_CERT_FILE"] = ca

wanted = set(sys.argv[1:])
for s in cfg["scenes"]:
    wav = out_dir / f"{s['id']}.wav"
    if wanted and s["id"] not in wanted:
        continue
    if not wanted and wav.exists():
        continue
    with tempfile.TemporaryDirectory() as tmp:
        txt = pathlib.Path(tmp) / "t.txt"
        mp3 = pathlib.Path(tmp) / "t.mp3"
        txt.write_text(s["narration"], encoding="utf-8")
        cmd = ["edge-tts", "--voice", voice, f"--rate={rate}", "--file", str(txt), "--write-media", str(mp3)]
        if proxy:
            cmd += ["--proxy", proxy]
        r = subprocess.run(cmd, env=env, capture_output=True, text=True)
        if r.returncode or not mp3.exists() or mp3.stat().st_size == 0:
            sys.exit(f"[{s['id']}] TTS failed: {r.stderr.strip().splitlines()[-1:] }")
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(mp3), "-ar", "24000", "-ac", "1", str(wav)], check=True)
    d = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(wav)],
                       capture_output=True, text=True).stdout.strip()
    print(f"[{s['id']}] {float(d):.1f}s -> {wav.name}")

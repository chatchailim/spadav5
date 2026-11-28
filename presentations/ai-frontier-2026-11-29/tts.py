#!/usr/bin/env python3
"""Generate one narration WAV per scene with Gemini text-to-speech.

Key: the environment's network secret for generativelanguage.googleapis.com
(header x-goog-api-key) is injected by the proxy, or set GEMINI_API_KEY.
The key value is never printed or written to disk.

usage: python3 tts.py [scene_id ...]   (no ids = all scenes without audio yet)
"""
import base64, json, os, subprocess, sys, tempfile, pathlib

HERE = pathlib.Path(__file__).resolve().parent
cfg = json.loads((HERE / "scenes.json").read_text(encoding="utf-8"))
voice = cfg["voice"]
out_dir = HERE / "audio"
out_dir.mkdir(exist_ok=True)
key = os.environ.get("GEMINI_API_KEY", "placeholder-injected-by-proxy")
url = f"https://generativelanguage.googleapis.com/v1beta/models/{voice['model']}:generateContent"

wanted = set(sys.argv[1:])
for s in cfg["scenes"]:
    wav = out_dir / f"{s['id']}.wav"
    if wanted and s["id"] not in wanted:
        continue
    if not wanted and wav.exists():
        continue
    body = {
        "contents": [{"parts": [{"text": f"{voice['style']}:\n{s['narration']}"}]}],
        "generationConfig": {
            "responseModalities": ["AUDIO"],
            "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": voice["voiceName"]}}},
        },
    }
    with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as f:
        json.dump(body, f, ensure_ascii=False)
        req = f.name
    # Key goes in a header file so it never appears in the process list.
    with tempfile.NamedTemporaryFile("w", suffix=".hdr", delete=False) as h:
        h.write(f"x-goog-api-key: {key}\nContent-Type: application/json\n")
        hdr = h.name
    r = subprocess.run(["curl", "-sS", "-m", "180", "-H", f"@{hdr}", "--data-binary", f"@{req}", url],
                       capture_output=True, text=True)
    os.unlink(req); os.unlink(hdr)
    try:
        data = json.loads(r.stdout)
        part = data["candidates"][0]["content"]["parts"][0]["inlineData"]
    except Exception:
        msg = r.stdout[:300] if r.stdout else r.stderr[:300]
        sys.exit(f"[{s['id']}] TTS failed: {msg}")
    pcm = base64.b64decode(part["data"])
    rate = 24000
    mime = part.get("mimeType", "")
    if "rate=" in mime:
        rate = int(mime.split("rate=")[1].split(";")[0])
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "s16le", "-ar", str(rate), "-ac", "1",
                    "-i", "pipe:0", str(wav)], input=pcm, check=True)
    print(f"[{s['id']}] {len(pcm)/2/rate:.1f}s -> {wav.name}")

# AI Frontier 2026-11-29 — narrated explainer video

HTML composition (`index.html`) whose state is a pure function `seek(t)`; Playwright
screenshots each frame and ffmpeg encodes the MP4 with the narration soundtrack.

## Make the final video
Requires a Gemini API key, provided as the environment's network secret for
`generativelanguage.googleapis.com` (header `x-goog-api-key`) or as env var `GEMINI_API_KEY`.

    python3 tts.py        # one WAV per scene in audio/ (voice: Puck, casual male Thai)
    node build.mjs        # timeline from real durations + audio/narration.wav
    node render.mjs       # out/ai-frontier.mp4 (1920x1080, 30 fps)

Alternative without an API key — Microsoft neural Thai voice (used for the 2026-11-28 render):

    pip install edge-tts
    python3 tts-edge.py   # voice th-TH-NiwatNeural, rate -5% (override: EDGE_VOICE, EDGE_RATE)

Needs network access to `speech.platform.bing.com`; behind the session proxy the script passes
`--proxy` and the proxy CA bundle itself (the WebSocket client ignores `HTTPS_PROXY`).

Re-voice one scene: `rm audio/<id>.wav && python3 tts.py <id>` then rebuild.
Preview without audio: `node render.mjs out/preview.mp4 --fps 24 --from 0 --to 60`.
Single frame: `node render.mjs --still 78.4:stills/vault.png`.

Content lives in `scenes.json` (title, narration, visual data per scene).
Fonts: Prompt and Sarabun (SIL OFL), bundled in `fonts/`.

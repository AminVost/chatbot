"""Internal, signed server-side ASR function. No public anonymous inference."""
import asyncio
import base64
import hashlib
import hmac
import json
import os
import tempfile
import threading
import time
from pathlib import Path

os.environ["XDG_CACHE_HOME"] = "/tmp/vost-tinyasr-cache"
MAX_BODY = 4_100_000
MAX_BYTES = 3_000_000
MAX_SAMPLES = 120 * 16_000
_lock = threading.Lock()
_model = None

def authorized(headers, payload):
    secret = os.environ.get("NEON_AUTH_COOKIE_SECRET")
    ts = headers.get(b"x-tinyasr-time", b"")
    sig = headers.get(b"x-tinyasr-signature", b"")
    if not secret or not ts.isdigit() or len(ts) > 12 or len(sig) != 64:
        return False
    if abs(time.time() - int(ts)) > 60:
        return False
    expected = hmac.new(secret.encode(), b"vost-tinyasr-v1\n" + ts + b"\n" + payload, hashlib.sha256).hexdigest().encode()
    return hmac.compare_digest(sig, expected)

def infer(payload):
    global _model
    if not _lock.acquire(blocking=False):
        return 429, {"error": "Busy"}
    try:
        try:
            body = json.loads(payload)
            language = body.get("language", "")
            if language not in ("", "fa", "en"):
                return 400, {"error": "Invalid language"}
            audio = base64.b64decode(body["file"], validate=True)
            if not audio or len(audio) > MAX_BYTES:
                return 413, {"error": "Audio too large"}
        except (ValueError, KeyError, TypeError, AttributeError):
            return 400, {"error": "Invalid audio"}
        try:
            from tinyasr import Model, _audio
            import wave
            import struct
            with tempfile.TemporaryDirectory(prefix="vost-asr-", dir="/tmp") as directory:
                source = Path(directory) / "input.audio"
                source.write_bytes(audio)
                wav = Path(directory) / "bounded.wav"
                # Decode through the pinned package's restricted local-file decoder.
                count = 0
                try:
                    with wave.open(str(wav), "wb") as out:
                        out.setnchannels(1)
                        out.setsampwidth(2)
                        out.setframerate(16000)
                        for chunk in _audio.chunks(source):
                            count += len(chunk) // 4
                            if count > MAX_SAMPLES:
                                return 413, {"error": "Audio too long"}
                            samples = (int(max(-1.0, min(1.0, x[0])) * 32767) for x in struct.iter_unpack("<f", chunk))
                            out.writeframesraw(b"".join(struct.pack("<h", x) for x in samples))
                    if count == 0:
                        return 400, {"error": "Empty audio"}
                except (ValueError, OSError, struct.error):
                    return 400, {"error": "Invalid audio"}
                if _model is None:
                    _model = Model("en-fa", threads=1)
                result = _model.transcribe(wav, language=language or ["fa", "en"])
                return 200, {"text": result.text}
        except Exception as exc:
            print("TinyASR inference failed:", type(exc).__name__, flush=True)
            return 503, {"error": "Model unavailable"}
    finally:
        _lock.release()

async def app(scope, receive, send):
    if scope["type"] == "lifespan":
        while True:
            event = await receive()
            if event["type"] == "lifespan.startup":
                await send({"type": "lifespan.startup.complete"})
            elif event["type"] == "lifespan.shutdown":
                await send({"type": "lifespan.shutdown.complete"})
                return
    if scope["type"] != "http":
        return
    async def reply(status, body):
        data = json.dumps(body, ensure_ascii=False).encode("utf-8")
        await send({"type": "http.response.start", "status": status, "headers": [(b"content-type", b"application/json; charset=utf-8"), (b"cache-control", b"no-store")]})
        await send({"type": "http.response.body", "body": data})
    if scope["method"] != "POST":
        return await reply(405, {"error": "POST required"})
    headers = dict(scope.get("headers", []))
    if not headers.get(b"x-tinyasr-signature") or not headers.get(b"x-tinyasr-time"):
        return await reply(403, {"error": "Forbidden"})
    body = bytearray()
    while True:
        event = await receive()
        if event["type"] == "http.disconnect":
            return
        body.extend(event.get("body", b""))
        if len(body) > MAX_BODY:
            return await reply(413, {"error": "Request too large"})
        if not event.get("more_body"):
            break
    if not authorized(headers, body):
        return await reply(403, {"error": "Forbidden"})
    status, result = await asyncio.to_thread(infer, body)
    await reply(status, result)

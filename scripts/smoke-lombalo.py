"""End-to-end inference against pinned public Persian TTS sample, no credentials."""
import base64
import hashlib
import importlib.util
import json
import urllib.request
from pathlib import Path

root = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('vost_asr', root / 'api/tinyasr.py')
api = importlib.util.module_from_spec(spec)
spec.loader.exec_module(api)
url = 'https://raw.githubusercontent.com/mallahyari/tiny-ava/188fd27c7df8a3672f06ccc172885916256b87e6/samples/01_greeting.wav'
with urllib.request.urlopen(url, timeout=30) as resp:
    audio = resp.read(226861)
assert len(audio) == 226860
assert hashlib.sha1(b'blob 226860\0' + audio).hexdigest() == '08cc42fc31f363f452633212f3468627fe66d1c9'
body = json.dumps({'model': api.LOMBALO, 'language': 'fa', 'timestamps': True, 'file': base64.b64encode(audio).decode()}).encode()
status, result = api.infer(body)
assert status == 200, (status, result)
text = result['text']
assert result['words'] and all(0 <= w['start'] <= w['end'] <= 121 for w in result['words']), result
assert len(text.strip()) > 5 and any('\u0600' <= c <= '\u06ff' for c in text), repr(text)
assert 'سلام' in text or 'تهران' in text, repr(text)
print('Persian Lombalo real server inference smoke passed:', text, flush=True)

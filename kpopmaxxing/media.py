"""Spotify search with a week-long cache, and the pictures we serve: Spotify covers, YouTube thumbnails, our photos and logos."""
import base64
import json
import os
import re
import secrets
import sqlite3
import time
import urllib.error
import urllib.parse
import urllib.request

from .catalog import LOGOS, photo_of
from .settings import COVERS, DATA, LOGOS_DIR, MV_COVERS

TTL = 7 * 24 * 3600  # Spotify allows only temporary caching, and new releases should show up
db = lambda: sqlite3.connect(os.path.join(DATA, 'cache.db'), timeout=10)
with db() as _c: _c.executescript('PRAGMA journal_mode = WAL; CREATE TABLE IF NOT EXISTS search (key TEXT PRIMARY KEY, body TEXT, ts REAL);')

_token = {'v': None, 'exp': 0}

def token():
    if time.time() > _token['exp'] - 60:
        auth = base64.b64encode(f"{os.environ['SPOTIFY_CLIENT_ID']}:{os.environ['SPOTIFY_CLIENT_SECRET']}".encode()).decode()
        req = urllib.request.Request('https://accounts.spotify.com/api/token', b'grant_type=client_credentials',
                                     {'Authorization': 'Basic ' + auth, 'Content-Type': 'application/x-www-form-urlencoded'})
        r = json.load(urllib.request.urlopen(req, timeout=10))
        _token.update(v=r['access_token'], exp=time.time() + r['expires_in'])
    return _token['v']

def spotify(kind, q):
    url = 'https://api.spotify.com/v1/search?' + urllib.parse.urlencode({'q': q, 'type': kind, 'limit': 8})
    r = json.load(urllib.request.urlopen(urllib.request.Request(url, headers={'Authorization': 'Bearer ' + token()}), timeout=10))
    out = []
    for it in r[kind + 's']['items']:
        imgs = (it.get('album') or it).get('images') or []
        out.append({'name': it['name'], 'artist': ', '.join(a['name'] for a in it.get('artists', [])),
                    'img': imgs[0]['url'] if imgs else None})  # images[0] is the largest
    return out

def search(kind, q):
    key = kind + '\n' + q.lower()
    with db() as c:
        row = c.execute('SELECT body, ts FROM search WHERE key = ?', (key,)).fetchone()
    if row and time.time() - row[1] < TTL: return row[0]
    body = json.dumps(spotify(kind, q))
    with db() as c:
        c.execute('INSERT OR REPLACE INTO search VALUES (?, ?, ?)', (key, body, time.time()))
    return body

def sniff(data):  # covers are JPEG, idol photos may be PNG or WebP too
    return 'image/png' if data[:4] == b'\x89PNG' else 'image/webp' if data[8:12] == b'WEBP' else 'image/jpeg'

def cover(src):
    if src in LOGOS.values():
        with open(os.path.join(LOGOS_DIR, src.rsplit('/', 1)[1]), 'rb') as f: return f.read()
    if m := re.fullmatch(r'(idol|group):(.+)', src):  # one of our photos, named idol:<idol slug> or group:<group slug>
        if not (f := photo_of(m[2] if m[1] == 'idol' else 'group-' + m[2])): return None
        with open(f, 'rb') as fh: return fh.read()
    # Only Spotify covers and YouTube video thumbnails pass, so this is not an open proxy. The id from the url is a safe file name.
    m = re.fullmatch(r'https://i\.scdn\.co/image/([0-9a-f]{16,64})', src)
    yt = re.fullmatch(r'https://i\.ytimg\.com/vi/([\w-]{11})/maxresdefault\.jpg', src)
    if not (m or yt): return None
    if yt:
        if os.path.isfile(p := os.path.join(MV_COVERS, 'yt-' + yt[1])):
            with open(p, 'rb') as f: return f.read()
    path = os.path.join(COVERS, m[1] if m else 'yt-' + yt[1])
    if not os.path.exists(path):
        try: data = urllib.request.urlopen(src, timeout=10).read()
        except urllib.error.HTTPError as e:
            if not (yt and e.code == 404): raise
            data = urllib.request.urlopen(f'https://i.ytimg.com/vi/{yt[1]}/hqdefault.jpg', timeout=10).read()  # older uploads have no HD thumbnail
        tmp = f'{path}.{secrets.token_hex(4)}.tmp'
        with open(tmp, 'wb') as f: f.write(data)
        os.replace(tmp, path)  # A crash mid-write leaves a .tmp file, never a half-written cover.
    with open(path, 'rb') as f: return f.read()

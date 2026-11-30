"""Paths, environment and the deadline. Every other module reads its settings from here."""
import datetime
import os
import secrets
import zoneinfo

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))  # the repo root, /app in the image
WEB = os.path.join(ROOT, 'web')  # pages and scripts, the only directory served as static files
# All content data. It holds the source JSON of kpop.db and kpop.db itself, categories.json, logos, photos, MV covers and the player tracks
ASSETS = os.path.join(ROOT, 'assets')
AUDIO_DIR = os.path.join(ASSETS, 'audio')
LOGOS_DIR = os.path.join(ASSETS, 'logos')
MV_COVERS = os.path.join(ASSETS, 'mv_covers')
if os.path.exists(os.path.join(ROOT, '.env')):  # For local runs. In Docker, compose passes the variables.
    for line in open(os.path.join(ROOT, '.env'), encoding='utf-8'):
        k, _, v = line.strip().partition('=')
        if k and not k.startswith('#'): os.environ.setdefault(k, v.strip().strip('"\''))

DATA = os.environ.get('DATA_DIR', os.path.join(ROOT, 'data'))
COVERS = os.path.join(DATA, 'covers')
os.makedirs(COVERS, exist_ok=True)
KPOP = os.path.join(ASSETS, 'kpop.db')
PUBLISHED = os.path.join(DATA, 'published')  # the admin opens the results by hand after counting, so a file marks it

# The pages show the deadline in this zone, and a DEADLINE without an offset is read in it.
TIMEZONE = zoneinfo.ZoneInfo(os.environ.get('TIMEZONE') or 'Europe/Moscow')
DEADLINE = datetime.datetime.fromisoformat(os.environ.get('DEADLINE') or '2026-11-30T00:00')
DEADLINE = DEADLINE if DEADLINE.tzinfo else DEADLINE.replace(tzinfo=TIMEZONE)
# Callers use settings.closed() and settings.published(), not a copy of them, so tests can patch them here.
closed = lambda: datetime.datetime.now(datetime.UTC) >= DEADLINE
published = lambda: closed() and os.path.exists(PUBLISHED)

ADMIN_TOKEN = os.environ.get('ADMIN_TOKEN') or ''
assert not ADMIN_TOKEN or len(ADMIN_TOKEN) >= 20, 'ADMIN_TOKEN is too short to be a secret'
is_admin = lambda t: bool(ADMIN_TOKEN) and secrets.compare_digest(t.encode(), ADMIN_TOKEN.encode())

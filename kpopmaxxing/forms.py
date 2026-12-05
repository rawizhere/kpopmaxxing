"""Questionnaires in DATA_DIR/forms.db: the schema, the change log, cleaning untrusted state and the results cache."""
import collections
import hashlib
import json
import math
import os
import re
import sqlite3
import threading
import time

from .media import cover, sniff
from .settings import DATA, is_admin

FORM_ID, SLOT = re.compile(r'[A-Za-z0-9_-]{20,40}'), re.compile(r'[a-z0-9-]{1,40}')
IMAGE_TYPES = ('image/jpeg', 'image/png', 'image/webp', 'image/gif')  # No SVG, because an SVG file can carry a script.

forms_db = lambda: sqlite3.connect(os.path.join(DATA, 'forms.db'), timeout=10)
with forms_db() as _c:
    _c.executescript('''
        PRAGMA journal_mode = WAL;  -- readers do not wait for a save to finish
        CREATE TABLE IF NOT EXISTS forms (id TEXT PRIMARY KEY, state TEXT NOT NULL, created REAL NOT NULL, updated REAL NOT NULL,
                                          excluded INTEGER NOT NULL DEFAULT 0);
        -- A picked cover or photo is a link in src to the shared cache (cover()), and its data stays empty.
        CREATE TABLE IF NOT EXISTS images (form TEXT NOT NULL REFERENCES forms, slot TEXT NOT NULL, pub TEXT NOT NULL UNIQUE,
                                           mime TEXT NOT NULL, data BLOB NOT NULL, src TEXT, PRIMARY KEY (form, slot));
        -- Every change to a form, to find out later who changed what and when
        CREATE TABLE IF NOT EXISTS log (ts REAL NOT NULL, form TEXT NOT NULL, who TEXT NOT NULL, what TEXT NOT NULL, detail TEXT NOT NULL);
        CREATE INDEX IF NOT EXISTS log_form ON log (form, ts);
        -- A deleted form and its pictures move here, so a click by mistake can be undone by moving them back. The time is in log.
        CREATE TABLE IF NOT EXISTS deleted_forms AS SELECT * FROM forms WHERE 0;
        CREATE TABLE IF NOT EXISTS deleted_images AS SELECT * FROM images WHERE 0;''')
def log(c, form, request, what, **detail):  # who is the admin (by header or url) or the form's owner, the only two who can change a form
    who = 'admin' if request == 'admin' or request and is_admin(request.headers.get('x-admin') or '') else 'user'
    c.execute('INSERT INTO log VALUES (?, ?, ?, ?, ?)', (time.time(), form, who, what, json.dumps(detail, ensure_ascii=False)))
MAX_IMAGES, MAX_IMAGE = 150, 15 * 1024 * 1024  # per form and per picture. The poster has about 50 picture frames.

version = lambda state: hashlib.sha1(state.encode()).hexdigest()[:16]  # of the stored state text. Pictures live in their own table and do not change it.

def image(row):  # turns an images row (mime, data, src) into (mime, bytes)
    return (sniff(data := cover(row[2]) or b""), data) if row[2] else row[:2]

def admin_forms(gone=False):  # gone lists the deleted forms instead, each with the time it was deleted
    t = 'deleted_' if gone else ''
    with forms_db() as c:
        imgs = collections.Counter(f for f, in c.execute(f'SELECT form FROM {t}images'))
        dels = dict(c.execute("SELECT form, max(ts) FROM log WHERE what = 'delete' GROUP BY form")) if gone else {}
        return [{'id': fid, 'created': cr, 'updated': up, 'excluded': bool(ex), 'images': imgs[fid], **({'deleted': dels.get(fid) or up} if gone else {}), **json.loads(st)}
                for fid, st, cr, up, ex in c.execute(f'SELECT id, state, created, updated, excluded FROM {t}forms ORDER BY created')]

def public_forms():
    return [{k: v for k, v in f.items() if k != 'excluded'} for f in admin_forms()
            if not f['excluded'] and (f['texts'].get('avatar-cap') or '').strip()]

def clean_state(st):
    """Turn untrusted page state into what we store: short texts, numeric picture positions and a theme name."""
    if not isinstance(st, dict): raise ValueError('state must be an object')
    texts, slots = st.get('texts') or {}, st.get('slots') or {}
    if not (isinstance(texts, dict) and isinstance(slots, dict)) or len(texts) > 400 or len(slots) > 200: raise ValueError('too much')
    out = {'theme': str(st.get('theme') or '')[:20], 'texts': {}, 'slots': {}}
    for k, v in texts.items():
        if SLOT.fullmatch(k) and isinstance(v, str): out['texts'][k] = v[:300]
    for k, v in slots.items():
        if SLOT.fullmatch(k) and isinstance(v, dict):
            # json.loads accepts NaN and Infinity, but browsers cannot parse them back, so they never get stored
            entry = {f: float(v[f]) for f in ('iw', 'ih', 'z', 'ox', 'oy') if isinstance(v.get(f), (int, float)) and math.isfinite(v[f])}
            if v.get('auto'): entry['auto'] = 1
            out['slots'][k] = entry
    return out

WRAPPED, WRAPPED_LOCK = {}, threading.Lock()  # the public results as JSON. After the deadline only excluding a form changes them, and that clears this.

def stale(c=None):
    """Drop the cached results after a change. The change is committed first and the lock waits for a build in progress,
    so a build that read the old forms cannot store its results after this."""
    if c: c.commit()
    with WRAPPED_LOCK: WRAPPED.clear()

"""The HTTP app: API handlers, pages, static files, security headers and the routes."""
import contextlib
import hashlib
import json
import logging
import os
import re
import secrets
import time

import anyio
from starlette.applications import Starlette
from starlette.responses import FileResponse, PlainTextResponse, Response
from starlette.routing import Route

from . import settings
from .catalog import CATEGORIES, GROUP_PHOTOS, agencies, idols, mvs, squash
from .forms import FORM_ID, IMAGE_TYPES, MAX_IMAGE, MAX_IMAGES, SLOT, WRAPPED, WRAPPED_LOCK, admin_forms, clean_state, forms_db, image, log, public_forms, stale, version
from .media import cover, search, sniff
from .settings import AUDIO_DIR, LOGOS_DIR, WEB, is_admin
from .wrapped import wrapped

CATEGORIES_JS = ('const CATEGORIES = ' + json.dumps(CATEGORIES, ensure_ascii=False) + ';\n').encode()  # pages load it as a script

class _MaskAdminToken(logging.Filter):  # the admin token is the password, keep it out of uvicorn access logs
    def filter(self, record):
        if isinstance(record.msg, str):
            record.msg = re.sub(r'/admin/[^/\s?]+', '/admin/***', record.msg)
        if isinstance(record.args, tuple):
            record.args = tuple(re.sub(r'/admin/[^/\s?]+', '/admin/***', a) if isinstance(a, str) else a for a in record.args)
        return True

def _install_log_filter():
    lg = logging.getLogger('uvicorn.access')
    if not any(isinstance(f, _MaskAdminToken) for f in lg.filters): lg.addFilter(_MaskAdminToken())

@contextlib.asynccontextmanager
async def _lifespan(_app):
    _install_log_filter()
    yield

SECURITY_HEADERS = (
    (b'x-content-type-options', b'nosniff'),
    (b'referrer-policy', b'no-referrer'),
    (b'content-security-policy', b"frame-ancestors 'self'; object-src 'none'; base-uri 'none'"),
)

class _SecurityHeaders:
    def __init__(self, asgi_app): self.app = asgi_app
    async def __call__(self, scope, receive, send):
        if scope['type'] != 'http': return await self.app(scope, receive, send)
        async def send_with_headers(msg):
            if msg['type'] == 'http.response.start':
                hdrs = list(msg.get('headers', ()))
                present = {k.lower() for k, _ in hdrs}
                for k, v in SECURITY_HEADERS:
                    if k not in present: hdrs.append((k, v))
                msg = {**msg, 'headers': hdrs}
            await send(msg)
        await self.app(scope, receive, send_with_headers)

def _reply(body, ctype, max_age, status=200):
    hdrs = {}
    if max_age is not None:
        hdrs['Cache-Control'] = max_age if isinstance(max_age, str) else f'public, max-age={max_age}'
    return Response(body, status_code=status, media_type=ctype, headers=hdrs)

def _json(obj, max_age='no-store', status=200):
    return _reply(json.dumps(obj, ensure_ascii=False).encode(), 'application/json', max_age, status)

def _err(status, msg=''):
    return PlainTextResponse(msg, status_code=status)

async def _read_body(request, limit):
    cl = request.headers.get('content-length')
    if cl is not None:
        try: n = int(cl)
        except ValueError: raise ValueError('bad content-length') from None
        if not 0 <= n <= limit: raise ValueError('too large')
    chunks, total = [], 0
    async for chunk in request.stream():
        total += len(chunk)
        if total > limit: raise ValueError('too large')
        chunks.append(chunk)
    return b''.join(chunks)

# --- lookup and config endpoints (sync def runs in Starlette's threadpool) ---
def api_search(request):
    kind = request.query_params.get('type', '')
    q = request.query_params.get('q', '').strip()
    if kind not in ('album', 'track', 'artist') or not q: return _err(400)
    try:
        body = search(kind, q[:100])
        if kind == 'artist':  # add our group photo next to the Spotify picture
            body = json.dumps([{**r, 'photo': GROUP_PHOTOS.get(squash(r['name']))} for r in json.loads(body)])
        return _reply(body.encode(), 'application/json', 3600)
    except Exception as e:
        return _err(502, str(e)[:200])

def api_idols(request):
    q = request.query_params.get('q', '').strip()
    if not q: return _err(400)
    return _reply(json.dumps(idols(q[:50])).encode(), 'application/json', 3600)

def api_agencies(_request):
    return _reply(json.dumps(agencies()).encode(), 'application/json', 3600)

def api_mvs(_request):
    return _reply(json.dumps(mvs()).encode(), 'application/json', 3600)

def api_img(request):
    try:
        body = cover(request.query_params.get('u', ''))
    except Exception as e:
        return _err(502, str(e)[:200])
    if body is None: return _err(400)
    return _reply(body, sniff(body), 31536000)  # cover urls never change

def api_config(_request):
    return _json({'deadline': settings.DEADLINE.isoformat(), 'timezone': settings.TIMEZONE.key, 'closed': settings.closed(), 'published': settings.published()})

async def api_client_error(request):  # report.js sends the errors a visitor's browser hit. One json line in the container log, read with docker logs.
    try: d = json.loads(await _read_body(request, 4096))
    except ValueError: return _err(400)
    if not isinstance(d, dict): return _err(400)
    line = {k: str(d.get(k, ''))[:1000] for k in ('page', 'msg')} | {'ua': request.headers.get('user-agent', '')[:200]}
    line['page'] = re.sub(r'/admin/[^/\s?]+', '/admin/***', line['page'])
    logging.getLogger('uvicorn.error').warning('client error %s', json.dumps(line, ensure_ascii=False))  # json keeps a message with newlines on one line
    return Response(status_code=204)

def api_forms_list(_request):
    if not settings.published(): return _json({'error': 'not published yet'}, status=403)
    return _json(public_forms(), max_age=60)

def api_forms_create(_request):
    if settings.closed(): return _json({'error': 'closed'}, status=403)
    fid, now = secrets.token_urlsafe(18), time.time()
    with forms_db() as c:
        c.execute('INSERT INTO forms (id, state, created, updated) VALUES (?, ?, ?, ?)', (fid, json.dumps(clean_state({})), now, now))
        log(c, fid, None, 'create')
    return _json({'id': fid}, status=201)

def api_wrapped(_request):
    if not settings.published(): return _json({'error': 'not published yet'}, status=403)
    with WRAPPED_LOCK:  # the first viewers after publishing wait for one build instead of each making their own
        if 'body' not in WRAPPED: WRAPPED['body'] = json.dumps(wrapped(), ensure_ascii=False).encode()
        body = WRAPPED['body']  # read under the lock, because a clear right after it would leave no 'body'
    return _reply(body, 'application/json', 300)

def api_wrapped_img(request):
    pub, tok = request.path_params['pub'], request.path_params.get('tok')
    if not re.fullmatch(r'[\w-]{10,40}', pub): return _err(404)
    if not (settings.published() or (tok and is_admin(tok))): return _err(403)
    with forms_db() as c: row = c.execute('SELECT mime, data, src FROM images WHERE pub = ?', (pub,)).fetchone()
    if not row: return _err(404)
    try:
        mime, data = image(row)
    except Exception as e:
        return _err(502, str(e)[:200])
    return _reply(data, mime, ('private' if tok else 'public') + ', max-age=31536000, immutable')  # a new picture gets a new pub

# --- questionnaire CRUD ---
async def api_form(request):
    fid = request.path_params['fid']
    if not FORM_ID.fullmatch(fid): return _err(404)
    method = request.method
    if method in ('PUT', 'DELETE') and settings.closed() and not is_admin(request.headers.get('x-admin') or ''):
        return _json({'error': 'closed'}, status=403)
    if method == 'PUT':
        try: raw = await _read_body(request, 256 * 1024)
        except ValueError as e: return _json({'error': str(e)}, status=400)
        try: st = clean_state(json.loads(raw))
        except ValueError as e: return _json({'error': str(e)}, status=400)
        base = request.headers.get('x-version')
        def _save():
            with forms_db() as c:
                row = c.execute('SELECT state FROM forms WHERE id = ?', (fid,)).fetchone()
                if not row: return _err(404)
                # X-Version is the state the page last loaded or saved. A save from an older one (another tab, device or the admin)
                # would overwrite newer answers, so it is refused and the page reloads. The check sits in the UPDATE, so two saves cannot race past it.
                saved = json.dumps(st, ensure_ascii=False)
                if base and version(row[0]) != base: return _json({'error': 'changed'}, status=409)
                if not c.execute('UPDATE forms SET state = ?, updated = ? WHERE id = ? AND state = ?', (saved, time.time(), fid, row[0])).rowcount:
                    return _json({'error': 'changed'}, status=409)
                old = json.loads(row[0]); was, now = old.get('texts') or {}, st['texts']
                changed = {k: [was.get(k), now.get(k)] for k in sorted(was.keys() | now.keys()) if was.get(k) != now.get(k)}  # picture positions are left out, they change on every drag
                if old.get('theme') != st['theme']: changed['theme'] = [old.get('theme'), st['theme']]
                if changed: log(c, fid, request, 'texts', **changed)
                stale(c)
                return _json({'ok': True, 'version': version(saved)})
        return await anyio.to_thread.run_sync(_save)
    def _get_or_delete():
        with forms_db() as c:
            row = c.execute('SELECT state FROM forms WHERE id = ?', (fid,)).fetchone()
            if not row: return _err(404)
            if method in ('GET', 'HEAD'):
                img_rows = c.execute('SELECT slot, pub, src FROM images WHERE form = ?', (fid,)).fetchall()
                return _json({
                    'state': json.loads(row[0]),
                    'images': {s: pub for s, pub, _ in img_rows},
                    'auto': [s for s, _, src in img_rows if src is not None],
                    'version': version(row[0]),
                })
            for t, key in (('images', 'form'), ('forms', 'id')):
                c.execute(f'DELETE FROM deleted_{t} WHERE {key} = ?', (fid,))  # a form restored and deleted again keeps only its last copy
                c.execute(f'INSERT INTO deleted_{t} SELECT * FROM {t} WHERE {key} = ?', (fid,))
                c.execute(f'DELETE FROM {t} WHERE {key} = ?', (fid,))
            log(c, fid, request, 'delete')
            stale(c)
            return _json({'ok': True})
    return await anyio.to_thread.run_sync(_get_or_delete)

async def api_form_img(request):
    fid, slot = request.path_params['fid'], request.path_params['slot']
    if not FORM_ID.fullmatch(fid) or not SLOT.fullmatch(slot): return _err(404)
    method = request.method
    if method in ('PUT', 'DELETE') and settings.closed() and not is_admin(request.headers.get('x-admin') or ''):
        return _json({'error': 'closed'}, status=403)
    base = request.headers.get('x-version')
    if method == 'PUT':
        mime, src, data = (request.headers.get('content-type') or '').split(';')[0].strip(), None, None
        if mime == 'application/json':  # {src: cover url}, a cover from the suggestions, kept once for every form
            try: raw = await _read_body(request, 1024); src = json.loads(raw)['src']
            except (ValueError, KeyError, TypeError): return _json({'error': 'expected {src: cover url}'}, status=400)
            if not isinstance(src, str): return _json({'error': 'expected {src: cover url}'}, status=400)
        elif mime not in IMAGE_TYPES:
            return _json({'error': 'not an image'}, status=415)
        else:
            try: data = await _read_body(request, MAX_IMAGE)
            except ValueError as e: return _json({'error': str(e)}, status=413)
        def _put_img():
            nonlocal mime, data
            if src is not None:
                try: ok = cover(src) is not None
                except OSError: ok = False
                if not ok: return _json({'error': 'expected {src: cover url}'}, status=400)
                mime, data = 'image/jpeg', b''
            with forms_db() as c:
                row = c.execute('SELECT state FROM forms WHERE id = ?', (fid,)).fetchone()
                if not row: return _err(404)
                if base and version(row[0]) != base: return _json({'error': 'changed'}, status=409)
                if c.execute('SELECT count(*) FROM images WHERE form = ? AND slot != ?', (fid, slot)).fetchone()[0] >= MAX_IMAGES:
                    return _json({'error': 'too many pictures'}, status=413)
                pub = secrets.token_urlsafe(12)
                c.execute('INSERT OR REPLACE INTO images (form, slot, pub, mime, data, src) VALUES (?, ?, ?, ?, ?, ?)', (fid, slot, pub, mime, data, src))
                # A src means the picture came from the suggestions. An upload keeps its size and hash, and its pub opens it while Cloudflare still has it cached.
                log(c, fid, request, 'img', slot=slot, pub=pub, **({'src': src} if src else {'upload': mime, 'size': len(data), 'sha1': hashlib.sha1(data).hexdigest()[:12]}))
                c.execute('UPDATE forms SET updated = ? WHERE id = ?', (time.time(), fid))
                stale(c)
                return _json({'ok': True})
        return await anyio.to_thread.run_sync(_put_img)
    v_param = request.query_params.get('v')
    def _get_or_delete():
        with forms_db() as c:
            row = c.execute('SELECT state FROM forms WHERE id = ?', (fid,)).fetchone()
            if not row: return _err(404)
            if method in ('GET', 'HEAD'):
                img = c.execute('SELECT mime, data, src, pub FROM images WHERE form = ? AND slot = ?', (fid, slot)).fetchone()
                if not img: return _err(404)
                try: mime, data = image(img)
                except Exception as e: return _err(502, str(e)[:200])
                # A new picture gets a new pub, so the url with ?v=<pub> always means the same bytes, and the browser and Cloudflare
                # can keep them. Public caching is safe, because the url holds two random ids. Cloudflare may serve a deleted picture until it evicts it.
                return _reply(data, mime, 'public, max-age=31536000, immutable' if v_param == img[3] else 'no-cache')
            if base and version(row[0]) != base: return _json({'error': 'changed'}, status=409)
            gone = c.execute('SELECT pub FROM images WHERE form = ? AND slot = ?', (fid, slot)).fetchone()
            c.execute('DELETE FROM images WHERE form = ? AND slot = ?', (fid, slot))
            if gone: log(c, fid, request, 'img-del', slot=slot, pub=gone[0])
            stale(c)
            return _json({'ok': True})
    return await anyio.to_thread.run_sync(_get_or_delete)

# --- admin endpoints ---
def api_admin_forms(request):
    if not is_admin(request.path_params['tok']): return _err(404)
    return _json(admin_forms() + admin_forms(gone=True))

def api_admin_wrapped(request):
    tok = request.path_params['tok']
    if not is_admin(tok): return _err(404)
    return _json(wrapped(f'/api/admin/{tok}/wrapped/img/'))

async def api_admin_exclude(request):
    tok, fid = request.path_params['tok'], request.path_params['fid']
    if not is_admin(tok) or not FORM_ID.fullmatch(fid): return _err(404)
    try: excluded = bool(json.loads(await _read_body(request, 1024))['excluded'])
    except (ValueError, KeyError, TypeError): return _json({'error': 'expected {excluded: bool}'}, status=400)
    def _update():
        with forms_db() as c:
            n = c.execute('UPDATE forms SET excluded = ? WHERE id = ?', (excluded, fid)).rowcount
            if n: log(c, fid, 'admin', 'exclude' if excluded else 'include')
        stale()
        return _json({'ok': True}) if n else _err(404)
    return await anyio.to_thread.run_sync(_update)

def api_admin_restore(request):  # moves a deleted form and its pictures back
    tok, fid = request.path_params['tok'], request.path_params['fid']
    if not is_admin(tok) or not FORM_ID.fullmatch(fid): return _err(404)
    with forms_db() as c:
        if not c.execute('SELECT 1 FROM deleted_forms WHERE id = ?', (fid,)).fetchone(): return _err(404)
        if c.execute('SELECT 1 FROM forms WHERE id = ?', (fid,)).fetchone(): return _err(409)
        for t, key in (('forms', 'id'), ('images', 'form')):
            c.execute(f'INSERT INTO {t} SELECT * FROM deleted_{t} WHERE {key} = ?', (fid,))
            c.execute(f'DELETE FROM deleted_{t} WHERE {key} = ?', (fid,))
        log(c, fid, 'admin', 'restore')
        stale(c)
    return _json({'ok': True})

async def api_admin_publish(request):
    if not is_admin(request.path_params['tok']): return _err(404)
    try: on = bool(json.loads(await _read_body(request, 1024))['published'])
    except (ValueError, KeyError, TypeError): return _json({'error': 'expected {published: bool}'}, status=400)
    if not settings.closed(): return _json({'error': 'the deadline has not passed'}, status=409)
    if on: open(settings.PUBLISHED, 'w').close()
    elif os.path.exists(settings.PUBLISHED): os.remove(settings.PUBLISHED)
    return _json({'published': settings.published()})

# --- pages and static files ---
PAGES = {  # Each page path and its file in web/. Every path but / also answers with a trailing slash.
    '/': 'index.html', '/index.html': 'index.html', '/a/{fid}': 'editor.html', '/forms': 'forms.html', '/wrapped': 'wrapped.html',
    '/wrapped/details': 'wrapped-details.html', '/wrapped/forms': 'forms.html', '/admin/{tok}': 'forms.html', '/admin/{tok}/a/{fid}': 'editor.html',
    '/admin/{tok}/wrapped': 'wrapped.html', '/admin/{tok}/wrapped/details': 'wrapped-details.html',
}

def page(filename):
    def handler(request):
        p = request.path_params
        if 'tok' in p and not is_admin(p['tok']) or 'fid' in p and not FORM_ID.fullmatch(p['fid']): return _err(404)
        # A page opened from the address bar gets the shell instead. The shell keeps the player and loads the page
        # in a frame, so the music does not stop on navigation. Browsers without Sec-Fetch-Dest get the page directly.
        name = 'shell.html' if request.headers.get('sec-fetch-dest') == 'document' else filename
        with open(os.path.join(WEB, name), encoding='utf-8') as f: html = stamp(f.read())
        return Response(html, media_type='text/html; charset=utf-8', headers={'Vary': 'Sec-Fetch-Dest', 'Cache-Control': 'no-cache'})
    return handler

# Pages name their scripts as src="/x.js", and every page response adds ?v=<content hash>. A changed script gets a new url,
# so the browser and Cloudflare can keep each version for a year and nobody bumps a number by hand.
SCRIPT_SRC = re.compile(r'src="/([\w-]+\.js)"')
def script_version(name):
    if name == 'categories.js': data = CATEGORIES_JS
    else:
        with open(os.path.join(WEB, name), 'rb') as f: data = f.read()
    return hashlib.sha1(data).hexdigest()[:10]
stamp = lambda html: SCRIPT_SRC.sub(lambda m: f'src="/{m[1]}?v={script_version(m[1])}"', html)

def serve_categories_js(request):
    return _reply(CATEGORIES_JS, 'text/javascript; charset=utf-8', 'public, max-age=31536000, immutable' if 'v' in request.query_params else 'no-cache')

def serve_audio(request):
    name = request.path_params['name']
    if not re.fullmatch(r'[\w-]+\.mp3', name): return _err(404)
    path = os.path.join(AUDIO_DIR, name)
    if not os.path.isfile(path): return _err(404)
    return FileResponse(path, media_type='audio/mpeg', headers={'Cache-Control': 'public, max-age=604800'})

def serve_logo(request):
    name = request.path_params['name']
    if not re.fullmatch(r'\w+\.png', name) or not os.path.isfile(path := os.path.join(LOGOS_DIR, name)): return _err(404)
    return FileResponse(path, headers={'Cache-Control': 'public, max-age=604800'})

PAGE_FILES = set(PAGES.values()) | {'shell.html'}  # served only through their routes

def serve_static(request):
    path = request.path_params['path']
    if not path or any(seg.startswith('.') for seg in path.split('/')) or path in PAGE_FILES:
        return _err(404)
    web_real = os.path.realpath(WEB)
    real = os.path.realpath(os.path.join(WEB, path))
    if os.path.commonpath([web_real, real]) != web_real or not os.path.isfile(real):
        return _err(404)
    hdrs = {}
    if path.endswith(('.js', '.json')):  # a url without ?v= must not stay in Cloudflare after a deploy
        hdrs['Cache-Control'] = 'public, max-age=31536000, immutable' if 'v' in request.query_params else 'no-cache'
    return FileResponse(real, headers=hdrs)

app = Starlette(
    lifespan=_lifespan,
    routes=[
        Route('/api/search', api_search, methods=['GET']),
        Route('/api/idols', api_idols, methods=['GET']),
        Route('/api/agencies', api_agencies, methods=['GET']),
        Route('/api/mvs', api_mvs, methods=['GET']),
        Route('/api/img', api_img, methods=['GET']),
        Route('/api/config', api_config, methods=['GET']),
        Route('/api/client-error', api_client_error, methods=['POST']),
        Route('/api/forms', api_forms_list, methods=['GET']),
        Route('/api/forms', api_forms_create, methods=['POST']),
        Route('/api/forms/{fid}', api_form, methods=['GET', 'PUT', 'DELETE']),
        Route('/api/forms/{fid}/img/{slot}', api_form_img, methods=['GET', 'PUT', 'DELETE']),
        Route('/api/wrapped', api_wrapped, methods=['GET']),
        Route('/api/wrapped/img/{pub}', api_wrapped_img, methods=['GET']),
        Route('/api/admin/{tok}/forms', api_admin_forms, methods=['GET']),
        Route('/api/admin/{tok}/forms/{fid}', api_admin_exclude, methods=['POST']),
        Route('/api/admin/{tok}/forms/{fid}/restore', api_admin_restore, methods=['POST']),
        Route('/api/admin/{tok}/wrapped', api_admin_wrapped, methods=['GET']),
        Route('/api/admin/{tok}/wrapped/img/{pub}', api_wrapped_img, methods=['GET']),
        Route('/api/admin/{tok}/publish', api_admin_publish, methods=['POST']),
        Route('/categories.js', serve_categories_js, methods=['GET']),
        Route('/audio/{name}', serve_audio, methods=['GET']),
        Route('/logos/{name}', serve_logo, methods=['GET']),
        *(Route(p, page(f)) for path, f in PAGES.items() for p in dict.fromkeys((path, path.rstrip('/') + '/'))),
        Route('/{path:path}', serve_static, methods=['GET']),
    ],
)
app.add_middleware(_SecurityHeaders)

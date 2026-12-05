"""Checks for the scoring in wrapped(), the cleaning in clean_state() and the HTTP app. Run from the repo root: python3 -m unittest discover tests
Needs kpop.db, like the server. kpopmaxxing opens its databases in DATA_DIR on import, so the test points it at a temp folder first."""
import json
import os
import re
import sys
import tempfile
import time
import unittest

os.environ['DATA_DIR'] = tempfile.mkdtemp()
# A fixed future deadline keeps the forms open whatever today is. Tests that need it closed patch settings.closed.
os.environ['DEADLINE'] = '2099-01-01T00:00:00+03:00'
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from kpopmaxxing import app, catalog, forms, media, settings, wrapped  # noqa: E402


def form(fid, texts, excluded=False):
    with forms.forms_db() as c:
        c.execute('INSERT INTO forms (id, state, created, updated, excluded) VALUES (?, ?, ?, ?, ?)',
                  (fid, json.dumps({'theme': 'y2k', 'texts': texts, 'slots': {}}), time.time(), time.time(), excluded))

class Wrapped(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        form('a' * 24, {'avatar-cap': '@a', 'albums-1-artist': 'aespa', 'albums-1-name': 'Rich Man', 'albums-2-artist': 'IVE', 'albums-2-name': 'XOXZ',
                        'idol-cap': 'Karina', 'idol-group': 'aespa', 'event-cap': 'aespa tour', 'choreo-artist': 'aespa', 'choreo-name': 'Whiplash'})
        # the same album twice in one form counts once, at its first place. The spelling differs from form a.
        # a typed 'karina' with no idol group still counts for aespa and merges with form a
        form('b' * 24, {'avatar-cap': '@b', 'albums-1-artist': 'IVE', 'albums-1-name': 'XOXZ', 'albums-3-artist': 'AESPA', 'albums-3-name': 'rich man',
                        'albums-4-artist': 'aespa', 'albums-4-name': 'Rich Man', 'idol-cap': 'karina', 'flop-cap': 'IVE', 'flop-note': 'мало промо', 'agency-worst-cap': 'hybe', 'event-cap': 'aespa tour', 'choreo-artist': 'aespa', 'choreo-cap': 'Supernova'})
        form('c' * 24, {'avatar-cap': '@c', 'albums-1-artist': 'Junk', 'albums-1-name': 'Spam'}, excluded=True)
        form('n' * 24, {'albums-1-artist': 'Nobody', 'albums-1-name': 'No Author'})  # no author, does not count
        cls.w = wrapped.wrapped()
        cls.nom = {n['id']: n for n in cls.w['nominations']}

    def test_excluded_forms_do_not_count(self):
        self.assertEqual(self.w['forms'], 2)
        self.assertNotIn('Spam', [t['name'] for t in self.nom['albums']['top']])
        self.assertNotIn('No Author', [t['name'] for t in self.nom['albums']['top']])

    def test_points_by_place(self):  # a top-5 gives 100, 90, 80, 70, 60
        top = {t['name'].lower(): t for t in self.nom['albums']['top']}
        self.assertEqual((top['xoxz']['points'], top['xoxz']['votes']), (100 + 90, 2))
        self.assertEqual((top['rich man']['points'], top['rich man']['votes']), (100 + 80, 2))
        self.assertEqual(top['rich man']['voters'], [['@a', 1], ['@b', 3]])
        self.assertEqual(self.nom['albums']['top'][0]['name'], 'XOXZ')

    def test_one_vote_per_answer(self):
        idol = self.nom['idol']
        self.assertEqual((idol['respondents'], len(idol['top']), idol['top'][0]['votes']), (2, 1, 2))
        self.assertEqual(idol['top'][0]['name'], 'Karina (aespa)')
        # Karina counts for aespa (her group from kpop.db), and choreo counts too, so aespa has albums + idol + choreo votes
        self.assertEqual({a['name'].lower(): a['votes'] for a in self.w['artists']}, {'aespa': 6, 'ive': 2})  # IVE's flop vote does not count

    def test_artists_have_generation_and_agency(self):
        a = {a['name']: a for a in self.w['artists']}
        self.assertEqual((a['aespa']['gen'], a['aespa']['agency'], a['IVE']['gen']), (4, 'SM Entertainment', 4))
        self.assertEqual((self.nom['idol']['top'][0]['gen'], self.nom['flop']['top'][0]['gen']), (4, 4))  # the details page filters every artist list by generation
        self.assertNotIn('gen', self.nom['agency-worst']['top'][0])
        self.assertEqual(self.w['matches'], [])  # @a and @b share aespa and IVE only, a pair needs 3 shared artists

    def test_each_participant_share_sums_to_points(self):  # the details page shows one participant's share
        for x in self.w['artists'] + self.w['idols']:
            self.assertEqual(sum(p for p, _ in x['by'].values()), x['points'], x['name'])
            self.assertEqual(set(x['by']), set(x['voters']), x['name'])

    def test_price_covers_every_scoring_nomination(self):
        from kpopmaxxing.wrapped import PRICE
        ids = {n['id'] for c in catalog.CATEGORIES['categories'] for n in c['nominations']}
        self.assertLessEqual(set(PRICE), ids)
        a = {a['name'].lower(): a for a in self.w['artists']}
        self.assertEqual(sum(a['aespa']['pts'].values()), a['aespa']['points'])

    def test_notes_idols_and_holdings(self):
        self.assertEqual(self.nom['flop']['top'][0]['notes'], [['@b', 'мало промо']])
        self.assertNotIn('notes', self.nom['albums']['top'][0])
        self.assertEqual((self.nom['idol']['top'][0]['stage'], self.nom['idol']['top'][0]['group']), ('Karina', 'aespa'))
        self.assertEqual([(i['name'], i['group'], i['votes']) for i in self.w['idols']], [('Karina', 'aespa', 2)])
        self.assertEqual(self.w['idols'][0]['country'], 'Korea, Republic of')  # facts from kpop.db, for the passport slide
        self.assertEqual(self.nom['agency-worst']['top'][0]['name'], 'HYBE Corporation')  # typed 'hybe' finds the kpop.db name
        self.assertEqual(self.w['people']['@a']['noms'], 4)
        self.assertEqual(self.w['people']['@a']['fav'], ['aespa', 3])  # albums, idol Karina and choreo, IVE has one
        self.assertEqual(self.w['people']['@b']['own'], [['choreo', 'aespa · Supernova'], ['agency-worst', 'HYBE Corporation'], ['flop', 'IVE']])
        known = {a['name'] for a in catalog.agencies()}
        self.assertLessEqual(set(catalog.HOLDING) | set(catalog.HOLDING.values()), known)  # a typo would leave a label without its holding
        form('s' * 24, {'avatar-cap': '@s', 'idol-cap': 'somi', 'biases-1-cap': 'UnknownPerson'})
        try:
            w2 = wrapped.wrapped()
            somi = [x for x in w2['idols'] if x['name'] == 'Somi']
            self.assertEqual(len(somi), 1)
            self.assertEqual((somi[0]['group'], somi[0]['img']), ('', '/api/img?u=idol:somi'))
            self.assertIsNotNone(media.cover('idol:somi'))
            self.assertIn('Somi', [t['name'] for t in {n['id']: n for n in w2['nominations']}['idol']['top']])
            self.assertNotIn('UnknownPerson', [x['name'] for x in w2['idols']])
        finally:
            with forms.forms_db() as c: c.execute('DELETE FROM forms WHERE id = ?', ('s' * 24,))

    def test_free_nominations_not_counted(self):
        ev = self.nom['event']
        self.assertEqual(ev['top'], [
            {'name': 'aespa tour', 'img': None, 'voters': [['@a', 1]]},
            {'name': 'aespa tour', 'img': None, 'voters': [['@b', 1]]},
        ])
        ch = self.nom['choreo']
        self.assertEqual([t['name'] for t in ch['top']], ['Supernova', 'Whiplash'])  # a tie sorts by name
        self.assertTrue(all(t['artist'] == 'aespa' and t['votes'] == 1 and t['points'] == 100 for t in ch['top']))

    def test_public_forms_excludes_empty_and_excluded(self):
        form('d' * 24, {'avatar-cap': '   '})
        try:
            pub = forms.public_forms()
            self.assertEqual([f['id'] for f in pub], ['a' * 24, 'b' * 24])
            self.assertTrue(all('excluded' not in f for f in pub))
        finally:
            with forms.forms_db() as c:
                c.execute('DELETE FROM forms WHERE id = ?', ('d' * 24,))

    def test_agencies_logo_and_free_photo_in_wrapped(self):
        ag = {a['name']: a['logo'] for a in catalog.agencies()}
        self.assertEqual(ag['SM Entertainment'], '/logos/smentertainment.png')
        self.assertIsNotNone(media.cover('/logos/smentertainment.png'))
        self.assertIsNone(media.cover('/logos/nonexistent.png'))
        fid = 'e' * 24
        with forms.forms_db() as c:
            c.execute('INSERT INTO forms (id, state, created, updated, excluded) VALUES (?, ?, ?, ?, 0)',
                      (fid, json.dumps({'theme': 'neon', 'texts': {'avatar-cap': '@e', 'agency-best-cap': 'SM Entertainment'},
                                        'slots': {'agency-best-img': {'iw': 10, 'ih': 10, 'z': 1, 'ox': 0, 'oy': 0, 'auto': 1}}}),
                       time.time(), time.time()))
            c.execute('INSERT INTO images (form, slot, pub, mime, data, src) VALUES (?, ?, ?, ?, ?, ?)',
                      (fid, 'agency-best-img', 'pub-auto-sm-1', 'image/png', b'png', None))
            c.execute('INSERT INTO images (form, slot, pub, mime, data, src) VALUES (?, ?, ?, ?, ?, ?)',
                      (fid, 'outfit-img', 'pub-outfit-e1', 'image/png', b'png', None))
        try:
            nom = {n['id']: n for n in wrapped.wrapped()['nominations']}
            self.assertEqual(nom['outfit']['top'], [{'name': 'фото', 'img': '/api/wrapped/img/pub-outfit-e1', 'voters': [['@e', 1]]}])
            sm = [t for t in nom['agency-best']['top'] if t['name'] == 'SM Entertainment'][0]
            self.assertEqual(sm['img'], '/logos/smentertainment.png')
        finally:
            with forms.forms_db() as c:
                c.execute('DELETE FROM images WHERE form = ?', (fid,))
                c.execute('DELETE FROM forms WHERE id = ?', (fid,))

    def test_feat_guest_is_not_an_author(self):
        # Spotify's pick lists the guest as an artist and in the title. A typed answer has neither. Both are one song by LE SSERAFIM.
        form('f' * 24, {'avatar-cap': '@f', 'tracks-1-artist': "LE SSERAFIM, Aliyah's Interlude", 'tracks-1-name': "Saki (feat. Aliyah's Interlude)",
                        'tracks-2-artist': 'aespa, IVE', 'tracks-2-name': 'Duet (with you)'})  # a collab with a 'with' title keeps both authors
        form('g' * 24, {'avatar-cap': '@g', 'tracks-1-artist': 'LE SSERAFIM', 'tracks-1-name': 'Saki'})
        try:
            w = wrapped.wrapped()
            top = {n['id']: n for n in w['nominations']}['tracks']['top']
            saki = [t for t in top if t['name'].startswith('Saki')]
            self.assertEqual((len(saki), saki[0]['votes'], saki[0]['artist'], saki[0]['name']), (1, 2, 'LE SSERAFIM', 'Saki'))
            arts = {a['name'].lower(): a['votes'] for a in w['artists']}
            self.assertEqual(arts['le sserafim'], 2)
            self.assertNotIn("aliyah's interlude", arts)
            self.assertEqual(arts['ive'], 2 + 1)  # 'aespa, IVE' credits both
        finally:
            with forms.forms_db() as c:
                c.execute("DELETE FROM forms WHERE id IN (?, ?)", ('f' * 24, 'g' * 24))

class GroupsIn(unittest.TestCase):
    def test_spellings(self):
        names = lambda t: [g['name'] for g in catalog.groups_in(t)]
        self.assertEqual(names('IVE (JP)'), ['IVE'])
        self.assertEqual(names('LISA (BLACKPINK)'), ['Blackpink'])
        self.assertEqual(names('LE SSERAFIM, ILLIT'), ['Le Sserafim', 'Illit'])
        self.assertEqual(names('Bon Iver'), [])

class CleanState(unittest.TestCase):
    def test_keeps_only_safe_values(self):
        st = forms.clean_state(json.loads('{"theme": "y2k", "texts": {"a-cap": "' + 'x' * 400 + '", "Bad Key": "x", "n": 5},'
                                           '"slots": {"a-img": {"z": NaN, "ox": Infinity, "oy": 3, "iw": "7", "auto": 1}}}'))
        self.assertEqual(st['texts'], {'a-cap': 'x' * 300})
        self.assertEqual(st['slots'], {'a-img': {'oy': 3.0, 'auto': 1}})
        json.loads(json.dumps(st), parse_constant=lambda c: self.fail('stored ' + c))  # what browsers can read back

    def test_rejects_non_objects(self):
        for bad in ([], 'x', {'texts': ['x']}):
            with self.assertRaises(ValueError): forms.clean_state(bad)


def start_server():
    """Run the app in uvicorn on a free local port. Returns the port and a stop function."""
    import socket
    import threading

    import uvicorn
    sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    sock.bind(('127.0.0.1', 0))
    sock.listen(64)
    port = sock.getsockname()[1]
    srv = uvicorn.Server(uvicorn.Config(app.app, host='127.0.0.1', port=port, log_level='warning', access_log=False))
    srv.install_signal_handlers = lambda: None
    t = threading.Thread(target=srv.run, kwargs={'sockets': [sock]}, daemon=True)
    t.start()
    deadline = time.time() + 5
    while not srv.started and time.time() < deadline:
        time.sleep(0.01)
    assert srv.started, 'uvicorn server failed to start'
    def stop():
        srv.should_exit = True
        t.join(timeout=5)
        sock.close()
    return port, stop


class Versions(unittest.TestCase):
    def test_save_from_an_older_version_is_refused(self):  # a second device or the admin once overwrote newer answers
        import http.client
        port, stop = start_server()
        c, path = http.client.HTTPConnection('127.0.0.1', port), '/api/forms/' + 'v' * 24
        def put(texts, version=None):
            c.request('PUT', path, body=json.dumps({'texts': texts}), headers={'Content-Type': 'application/json', **({'X-Version': version} if version else {})})
            r = c.getresponse(); return r.status, json.loads(r.read())
        try:
            form('v' * 24, {'avatar-cap': '@v'})
            c.request('GET', path); old = json.loads(c.getresponse().read())['version']
            status, r = put({'avatar-cap': '@one'}, old)
            self.assertEqual(status, 200)
            self.assertEqual(put({'avatar-cap': '@stale'}, old)[0], 409)  # another page still holds the first version
            self.assertEqual(put({'avatar-cap': '@two'}, r['version'])[0], 200)
            self.assertEqual(put({'avatar-cap': '@no header'})[0], 200)  # pages opened before this change send no version
            c.request('PUT', path + '/img/idol-img', body=b'GIF89a', headers={'Content-Type': 'image/gif'}); c.getresponse().read()
            c.request('DELETE', path + '/img/idol-img'); c.getresponse().read()
            c.close()
            with forms.forms_db() as c2: logged = [(w, json.loads(d)) for w, d in c2.execute('SELECT what, detail FROM log WHERE form = ? ORDER BY ts', ('v' * 24,))]
            self.assertEqual([d['avatar-cap'] for w, d in logged if w == 'texts'], [['@v', '@one'], ['@one', '@two'], ['@two', '@no header']])  # the refused save is not logged
            self.assertEqual([(w, d['slot'], d.get('size')) for w, d in logged if w != 'texts'], [('img', 'idol-img', 6), ('img-del', 'idol-img', None)])
        finally:
            stop()
            with forms.forms_db() as c2: c2.execute('DELETE FROM forms WHERE id = ?', ('v' * 24,))

    def test_deleted_form_is_kept_aside_and_restored(self):  # a mistaken «Начать новую» once wiped a filled form for good
        import http.client
        import unittest.mock
        port, stop = start_server()
        fid, tok = 'k' * 24, 't' * 20
        c, path, admin = http.client.HTTPConnection('127.0.0.1', port), '/api/forms/' + fid, '/api/admin/' + tok + '/forms'
        def call(method, url):
            c.request(method, url); r = c.getresponse(); return r.status, r.read()
        try:
            form(fid, {'avatar-cap': '@k'})
            c.request('PUT', path + '/img/idol-img', body=b'GIF89a', headers={'Content-Type': 'image/gif'}); c.getresponse().read()
            self.assertEqual(call('DELETE', path)[0], 200)
            self.assertEqual(call('GET', path)[0], 404)
            with forms.forms_db() as c2:
                self.assertEqual(c2.execute('SELECT slot, data FROM deleted_images WHERE form = ?', (fid,)).fetchall(), [('idol-img', b'GIF89a')])
                self.assertIsNone(c2.execute('SELECT 1 FROM images WHERE form = ?', (fid,)).fetchone())
            self.assertNotIn(fid, [f['id'] for f in forms.public_forms()])
            with unittest.mock.patch.object(settings, 'ADMIN_TOKEN', tok):
                listed = {f['id']: f for f in json.loads(call('GET', admin)[1])}
                self.assertTrue(listed[fid]['deleted'])
                self.assertEqual((listed[fid]['texts']['avatar-cap'], listed[fid]['images']), ('@k', 1))
                self.assertEqual(call('POST', admin + '/' + fid + '/restore')[0], 200)
                self.assertEqual(call('POST', admin + '/' + fid + '/restore')[0], 404)  # nothing left to restore
            status, body = call('GET', path)
            self.assertEqual((status, json.loads(body)['state']['texts']['avatar-cap']), (200, '@k'))
            self.assertEqual(call('GET', path + '/img/idol-img')[1], b'GIF89a')
            c.close()
            with forms.forms_db() as c2:
                self.assertEqual([w for w, in c2.execute('SELECT what FROM log WHERE form = ? ORDER BY ts', (fid,)) if w in ('delete', 'restore')], ['delete', 'restore'])
                self.assertIsNone(c2.execute('SELECT 1 FROM deleted_forms WHERE id = ?', (fid,)).fetchone())
        finally:
            stop()
            with forms.forms_db() as c2:
                for t, key in (('deleted_images', 'form'), ('deleted_forms', 'id'), ('images', 'form'), ('forms', 'id'), ('log', 'form')):
                    c2.execute(f'DELETE FROM {t} WHERE {key} = ?', (fid,))

    def test_image_auto_slots_and_version_guard(self):
        import http.client
        port, stop = start_server()
        fid = 'w' * 24
        path = '/api/forms/' + fid
        c = http.client.HTTPConnection('127.0.0.1', port)
        try:
            form(fid, {'avatar-cap': '@w'})
            c.request('GET', path); v1 = json.loads(c.getresponse().read())['version']
            c.request('PUT', path + '/img/outfit-img', body=b'GIF89a', headers={'Content-Type': 'image/gif'})
            r = c.getresponse(); r.read(); self.assertEqual(r.status, 200)
            c.request('PUT', path + '/img/idol-img', body=json.dumps({'src': 'idol:somi'}), headers={'Content-Type': 'application/json'})
            r = c.getresponse(); r.read(); self.assertEqual(r.status, 200)
            c.request('GET', path); d = json.loads(c.getresponse().read())
            self.assertEqual(set(d['images']), {'outfit-img', 'idol-img'})
            self.assertEqual(d['auto'], ['idol-img'])
            orig_pub = d['images']['outfit-img']
            # a save moves the form to a new version, so v1 is stale
            c.request('PUT', path, body=json.dumps({'texts': {'avatar-cap': '@w2'}}), headers={'Content-Type': 'application/json', 'X-Version': v1})
            r = c.getresponse(); v2 = json.loads(r.read())['version']
            self.assertEqual(r.status, 200)
            for method, slot, body, ctype in (
                ('PUT', 'outfit-img', b'\x89PNG\r\n\x1a\n', 'image/png'),
                ('PUT', 'albums-1-img', json.dumps({'src': 'idol:somi'}).encode(), 'application/json'),
                ('DELETE', 'outfit-img', None, None),
            ):
                c.request(method, f'{path}/img/{slot}', body=body, headers={'X-Version': v1, **({'Content-Type': ctype} if ctype else {})})
                r = c.getresponse(); self.assertEqual((r.status, json.loads(r.read())), (409, {'error': 'changed'}))
            with forms.forms_db() as c2:
                self.assertEqual(c2.execute('SELECT slot, pub FROM images WHERE form = ? ORDER BY slot', (fid,)).fetchall(),
                                 [('idol-img', d['images']['idol-img']), ('outfit-img', orig_pub)])
                self.assertEqual([w for w, in c2.execute('SELECT what FROM log WHERE form = ? ORDER BY ts', (fid,))], ['img', 'img', 'texts'])
            # GET ignores X-Version. PUT and DELETE succeed with a matching X-Version or none.
            c.request('GET', path + '/img/outfit-img', headers={'X-Version': v1})
            r = c.getresponse(); self.assertEqual((r.status, r.read()), (200, b'GIF89a'))
            c.request('PUT', path + '/img/albums-1-img', body=b'\x89PNG\r\n\x1a\n', headers={'Content-Type': 'image/png', 'X-Version': v2})
            r = c.getresponse(); r.read(); self.assertEqual(r.status, 200)
            c.request('DELETE', path + '/img/albums-1-img', headers={'X-Version': v2})
            r = c.getresponse(); r.read(); self.assertEqual(r.status, 200)
            c.request('DELETE', path + '/img/outfit-img')
            r = c.getresponse(); r.read(); self.assertEqual(r.status, 200)
        finally:
            c.close()
            stop()
            with forms.forms_db() as c2:
                c2.execute('DELETE FROM log WHERE form = ?', (fid,))
                c2.execute('DELETE FROM images WHERE form = ?', (fid,))
                c2.execute('DELETE FROM forms WHERE id = ?', (fid,))

class Publish(unittest.TestCase):
    def test_results_wait_for_the_admin_after_the_deadline(self):
        import http.client
        import unittest.mock
        port, stop = start_server()
        c = http.client.HTTPConnection('127.0.0.1', port)
        def call(method, path, body=None):
            c.request(method, path, body=body and json.dumps(body), headers={'Content-Type': 'application/json'})
            r = c.getresponse(); return r.status, r.read()
        try:
            with unittest.mock.patch.object(settings, 'ADMIN_TOKEN', 't' * 20):
                self.assertEqual(call('POST', '/api/admin/' + 't' * 20 + '/publish', {'published': True})[0], 409)  # not before the deadline
                with unittest.mock.patch.object(settings, 'closed', lambda: True):
                    self.assertEqual(call('GET', '/api/wrapped')[0], 403)
                    self.assertEqual(call('GET', '/api/forms')[0], 403)
                    self.assertEqual(call('POST', '/api/admin/wrong-token-wrong-token/publish', {'published': True})[0], 404)
                    self.assertEqual(json.loads(call('POST', '/api/admin/' + 't' * 20 + '/publish', {'published': True})[1]), {'published': True})
                    self.assertEqual(call('GET', '/api/wrapped')[0], 200)
                    self.assertTrue(json.loads(call('GET', '/api/config')[1])['published'])
                    call('POST', '/api/admin/' + 't' * 20 + '/publish', {'published': False})
                    self.assertEqual(call('GET', '/api/forms')[0], 403)
                    form('p' * 24, {'avatar-cap': '@p'})
                    body = json.dumps({'texts': {'avatar-cap': '@q'}})
                    c.request('PUT', '/api/forms/' + 'p' * 24, body=body, headers={'Content-Type': 'application/json'})
                    r = c.getresponse(); r.read(); self.assertEqual(r.status, 403)  # people cannot edit after the deadline
                    c.request('PUT', '/api/forms/' + 'p' * 24, body=body, headers={'Content-Type': 'application/json', 'X-Admin': 't' * 20})
                    r = c.getresponse(); r.read(); self.assertEqual(r.status, 200)
                    self.assertEqual(json.loads(call('GET', '/api/forms/' + 'p' * 24)[1])['state']['texts'], {'avatar-cap': '@q'})
            c.close()
        finally:
            stop()
            if os.path.exists(settings.PUBLISHED): os.remove(settings.PUBLISHED)
            with forms.forms_db() as c2: c2.execute('DELETE FROM forms WHERE id = ?', ('p' * 24,))

class HttpBehavior(unittest.TestCase):
    def test_security_routing_and_log_masking(self):
        import http.client
        import logging
        port, stop = start_server()
        fid = 'r' * 24
        form(fid, {'avatar-cap': '@r'})
        c = http.client.HTTPConnection('127.0.0.1', port)
        try:
            c.request('GET', '/editor.html')  # a page file opens only through its route, which checks the id and the token
            r = c.getresponse(); r.read()
            self.assertEqual(r.status, 404)
            # every script url carries the hash of its content, so a deploy never serves an old script under a new page
            c.request('GET', f'/a/{fid}')
            r = c.getresponse(); html = r.read().decode()
            srcs = re.findall(r'src="(/[\w-]+\.js[^"]*)"', html)
            self.assertIn('/editor.js', [s.split('?')[0] for s in srcs])
            for src in srcs:
                name, _, v = src[1:].partition('?v=')
                self.assertEqual(v, app.script_version(name), src)
                c.request('GET', src)
                r = c.getresponse(); r.read()
                self.assertEqual((r.status, r.getheader('Cache-Control')), (200, 'public, max-age=31536000, immutable'), src)
            c.request('PUT', f'/api/forms/{fid}/img/albums-1-img', body=b'<svg/>', headers={'Content-Type': 'image/svg+xml'})
            r = c.getresponse(); r.read()
            self.assertEqual(r.status, 415)
            rec = logging.LogRecord('uvicorn.access', logging.INFO, '', 0, '%s - "%s %s HTTP/%s" %d',
                                    ('127.0.0.1', 'GET', '/admin/super-secret-token/wrapped', '1.1', 200), None)
            app._MaskAdminToken().filter(rec)
            self.assertNotIn('super-secret-token', rec.getMessage())
            self.assertIn('/admin/***/wrapped', rec.getMessage())
            # a browser error lands in the log as one line, without the admin token
            with self.assertLogs('uvicorn.error', 'WARNING') as logs:
                c.request('POST', '/api/client-error', body=json.dumps({'page': '/admin/tok123/a/x', 'msg': 'boom\nline2'}))
                r = c.getresponse(); r.read()
            self.assertEqual(r.status, 204)
            self.assertIn('boom\\nline2', logs.output[0])
            self.assertNotIn('tok123', logs.output[0])
            c.request('POST', '/api/client-error', body=b'[1]')
            r = c.getresponse(); r.read()
            self.assertEqual(r.status, 400)
        finally:
            c.close()
            stop()
            with forms.forms_db() as c2: c2.execute('DELETE FROM forms WHERE id = ?', (fid,))

if __name__ == '__main__':
    unittest.main()

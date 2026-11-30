"""Build assets/kpop.db (read-only reference data) from the JSON in assets/:
  kastden.json      - girl groups, subunits and idols (scripts/scrape_kastden.py)
  agencies.json     - our agency list
  mvs.json          - MVs of the year from the gemfactory release DB
  playlist_mvs.json - MVs from our YouTube playlists (artist and song parsed from the video title, hand-checked); title is the raw YouTube title
  mv_aliases.json   - hand-checked Spotify titles for MVs whose gemfactory name differs
  extra_groups.json - boy groups and soloists that kastden lacks, so the results can tell their agency and generation; a group may list members,
                      and "idols" adds soloist idols with no group
Run it from the repo root as python3 scripts/build_db.py. It writes assets/kpop.db.
"""
import json
import os
import re
import sqlite3

ref = lambda name: json.load(open(os.path.join('assets', name), encoding='utf-8'))
K = ref('kastden.json')
AGENCIES = ref('agencies.json')

# Maps a company spelling from kastden to our agency name. It covers old names, renames and spelling variants, all checked by hand.
# A company that is neither in our list nor here stays as raw text in groups.company with no agency link.
COMPANY = {
    'sm': 'SM Entertainment', 'hybe': 'HYBE Corporation', 'big hit entertainment': 'Big Hit Music', 'pledis': 'Pledis Entertainment',
    'belift lab': 'BELIFT LAB', 'the black label': 'THEBLACKLABEL', 'modhaus': 'MODHAUS', 'dsp': 'DSP Media',
    'kakao m': 'Kakao Entertainment', 'loen entertainment': 'Kakao Entertainment', 'cj e&m': 'CJ ENM',
    'mystic entertainment': 'Mystic Story', 'happy face entertainment': 'Happyface Entertainment',
    'innit entertaintment': 'INNIT Entertainment', 'wake one': 'WAKEONE', 'wake one entertainment': 'WAKEONE',
    'lapone girls': 'Lapone Entertainment', 'yuehua entertainment': 'Yuehua Entertainment',
    'k-tigers entertainment': 'K-Tigers E&C', 'fc enm': 'FCENM Entertainment',
}
squash = lambda s: re.sub(r'[^a-z0-9]', '', s.lower())
OURS = {squash(a): a for a in AGENCIES}

def agencies_of(company):
    out = []
    for part in (company or '').split(', '):
        a = COMPANY.get(part.strip().lower()) or OURS.get(squash(part))
        if a and a not in out: out.append(a)
    return out

assert agencies_of('Starship Entertainment, Yuehua Entertainment') == ['Starship Entertainment', 'Yuehua Entertainment']
assert agencies_of('Hybe') == ['HYBE Corporation'] and agencies_of('Belift Lab') == ['BELIFT LAB'] and agencies_of('Nope Ent') == []

if os.path.exists('assets/kpop.db'): os.remove('assets/kpop.db')
db = sqlite3.connect('assets/kpop.db')
db.executescript('''
CREATE TABLE agencies (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE);
CREATE TABLE groups (id INTEGER PRIMARY KEY, slug TEXT NOT NULL UNIQUE, name TEXT NOT NULL, name_ko TEXT, company TEXT,
  fandom TEXT, debut TEXT, disbanded TEXT, parent_id INTEGER REFERENCES groups);  -- parent_id is the main group of a subunit
CREATE TABLE group_agencies (group_id INTEGER NOT NULL REFERENCES groups, agency_id INTEGER NOT NULL REFERENCES agencies, PRIMARY KEY (group_id, agency_id));
CREATE TABLE idols (id INTEGER PRIMARY KEY, slug TEXT NOT NULL UNIQUE, stage TEXT NOT NULL, group_id INTEGER REFERENCES groups,  -- group_id is the idol's main group
  real TEXT, real_ko TEXT, birth TEXT, height_cm REAL, mbti TEXT, debut TEXT, country TEXT, city TEXT);
CREATE TABLE memberships (idol_id INTEGER NOT NULL REFERENCES idols, group_id INTEGER NOT NULL REFERENCES groups, PRIMARY KEY (idol_id, group_id));  -- only current members
CREATE TABLE mvs (yt TEXT NOT NULL, artist TEXT NOT NULL, name TEXT NOT NULL);
CREATE TABLE mv_aliases (yt TEXT NOT NULL, title TEXT NOT NULL);
CREATE INDEX idols_stage ON idols (stage COLLATE NOCASE);
CREATE INDEX groups_name ON groups (name COLLATE NOCASE);
''')
db.executemany('INSERT INTO agencies (name) VALUES (?)', [(a,) for a in AGENCIES])
agency_id = dict(db.execute('SELECT name, id FROM agencies'))
for g in K['groups']:
    db.execute('INSERT INTO groups (slug, name, name_ko, company, fandom, debut, disbanded) VALUES (?, ?, ?, ?, ?, ?, ?)',
               (g['slug'], g['name'], g['name_ko'], g['company'], g['fandom'], g['debut'], g['disbanded']))
known = {squash(n) for (n,) in db.execute('SELECT name FROM groups')}
EXTRA = [g for g in ref('extra_groups.json')['groups'] if squash(g['name']) not in known]
for g in EXTRA:
    db.execute('INSERT INTO groups (slug, name, company, debut) VALUES (?, ?, ?, ?)', ('x-' + squash(g['name']), g['name'], g.get('company'), g.get('debut')))
group_id = dict(db.execute('SELECT slug, id FROM groups'))
by_name = {squash(n): i for i, n in db.execute('SELECT id, name FROM groups')}
for g in EXTRA:
    if g.get('parent'): db.execute('UPDATE groups SET parent_id = ? WHERE slug = ?', (by_name[squash(g['parent'])], 'x-' + squash(g['name'])))
    db.executemany('INSERT INTO group_agencies VALUES (?, ?)', [(group_id['x-' + squash(g['name'])], agency_id[a]) for a in agencies_of(g.get('company'))])
for g in K['groups']:
    if g['parent']: db.execute('UPDATE groups SET parent_id = ? WHERE slug = ?', (group_id.get(g['parent']), g['slug']))
    db.executemany('INSERT INTO group_agencies VALUES (?, ?)', [(group_id[g['slug']], agency_id[a]) for a in agencies_of(g.get('company'))])
for i in K['idols']:
    db.execute('INSERT INTO idols (slug, stage, group_id, real, real_ko, birth, height_cm, mbti, debut, country, city) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
               (i['slug'], i['stage'], group_id.get(i['group']), i['real'], i['real_ko'], i['birth'], i['height_cm'], i['mbti'], i['debut'], i['country'], i['city']))
for g in EXTRA:  # members of extra groups, same fields as a kastden idol
    for i in g.get('members', []):
        db.execute('INSERT INTO idols (slug, stage, group_id, real, real_ko, birth, height_cm, mbti, debut, country, city) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                   (i['slug'], i['stage'], group_id['x-' + squash(g['name'])], i['real'], i['real_ko'], i['birth'], i['height_cm'], i['mbti'], i['debut'], i['country'], i['city']))
for i in ref('extra_groups.json').get('idols', []):  # soloists kastden lacks. They have no group, like a kastden soloist.
    db.execute('INSERT INTO idols (slug, stage, real, real_ko, birth, height_cm, mbti, debut, country, city) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
               (i['slug'], i['stage'], i['real'], i['real_ko'], i['birth'], i['height_cm'], i['mbti'], i['debut'], i['country'], i['city']))
idol_id = dict(db.execute('SELECT slug, id FROM idols'))
db.executemany('INSERT INTO memberships VALUES (?, ?)', [(idol_id[i['slug']], group_id['x-' + squash(g['name'])]) for g in EXTRA for i in g.get('members', [])])
db.executemany('INSERT OR IGNORE INTO memberships VALUES (?, ?)',
               [(idol_id[m], group_id[g['slug']]) for g in K['groups'] for m in g['members'] if m in idol_id])
# kastden keeps idols where it first listed them. These hand-checked moves map an idol slug to the group she is in now.
MOVED = {'illit_youngseo': 'x-alldayproject'}  # left ILLIT before its debut, debuted in ALLDAY PROJECT in 2025
for slug, g in MOVED.items():
    db.execute('UPDATE idols SET group_id = ? WHERE slug = ?', (group_id[g], slug))
    db.execute('DELETE FROM memberships WHERE idol_id = ?', (idol_id[slug],))
    db.execute('INSERT INTO memberships VALUES (?, ?)', (idol_id[slug], group_id[g]))
ALIASES = ref('mv_aliases.json')
DEAD_YT = {'9jpNMWmTLaE', 'q8wsaqfmnv4', 'u4sRhu-ZDyE', 'E5Az6Pb2xnA', 'gZmcTs2QL8A'}  # deleted or private on YouTube, or not the MV (gZmcTs2QL8A is TXT's motion teaser, not 'Angel Bite')
MVS = [m for m in ref('mvs.json') if m['yt'] not in DEAD_YT]
MVS += [m for m in ref('playlist_mvs.json') if m['yt'] not in {g['yt'] for g in MVS} | DEAD_YT]  # gemfactory wins when both have the video
db.executemany('INSERT INTO mvs VALUES (?, ?, ?)',
               [(m['yt'], f"{m['artist']} ({a['artist']})" if (a := ALIASES.get(m['yt'])) and a.get('artist') else m['artist'], m['name']) for m in MVS])
db.executemany('INSERT INTO mv_aliases VALUES (?, ?)', [(yt, t) for yt, a in ALIASES.items() for t in a['titles']])
db.commit()
db.execute('VACUUM')
for t in ('agencies', 'groups', 'group_agencies', 'idols', 'memberships', 'mvs', 'mv_aliases'):
    print(f'{t:15} {db.execute(f"SELECT count(*) FROM {t}").fetchone()[0]}')

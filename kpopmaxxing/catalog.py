"""Read-only reference data from kpop.db (scripts/build_db.py builds it): groups, idols, agencies, MVs, photos and logos.
It also matches the free-text answers to groups, so a member, a subunit or another spelling counts for the right group."""
import collections
import json
import os
import re
import sqlite3

from .settings import ASSETS, KPOP, LOGOS_DIR

if not os.path.exists(KPOP): raise SystemExit('kpop.db is missing: run python3 scripts/build_db.py')
kpop = lambda: sqlite3.connect(f'file:{KPOP}?mode=ro', uri=True)  # read-only reference data
# Idol and group photos from scripts/scrape_kprofiles.py, named <idol slug>.jpg and group-<group slug>.jpg. They are not in git.
PHOTOS = os.path.join(ASSETS, 'idol_photos') if os.path.isdir(os.path.join(ASSETS, 'idol_photos')) else None
photo_of = lambda slug: PHOTOS and re.fullmatch(r'[\w-]{1,80}', slug) and os.path.isfile(f := os.path.join(PHOTOS, slug + '.jpg')) and f
squash = lambda s: re.sub(r'\W+', '', s.casefold())  # a key that ignores case and punctuation, so 'IVE' and 'ive' match
variants = lambda s: (s, s + 'entertainment', s + 'music', s + 'corporation')  # 'JYP', 'Big Hit', 'HYBE' find their full agency name
def gen_of(debut):  # k-pop generation by debut year, as fans split it, with the 4th from 2018 and the 5th from 2023
    if not (debut and debut[:4].isdigit()): return None
    y = int(debut[:4]); return 5 if y >= 2023 else 4 if y >= 2018 else 3 if y >= 2012 else 2
with kpop() as _c:  # maps a squashed group name to group:<slug> for groups with a photo, so a Spotify artist finds its group photo
    GROUP_PHOTOS = {squash(n): 'group:' + slug for slug, n in _c.execute('SELECT slug, name FROM groups') if photo_of('group-' + slug)}
    # maps a squashed group name to the group the results credit. A subunit counts for its main group. Active groups win a name clash.
    GROUPS = {}
    for n, main, debut, agency in _c.execute('''
            SELECT g.name, COALESCE(p.name, g.name), COALESCE(p.debut, g.debut),
                   COALESCE((SELECT a.name FROM group_agencies ga JOIN agencies a ON a.id = ga.agency_id WHERE ga.group_id = COALESCE(p.id, g.id) LIMIT 1),
                            NULLIF(trim(substr(COALESCE(p.company, g.company) || ',', 1, instr(COALESCE(p.company, g.company) || ',', ',') - 1)), ''))
            FROM groups g LEFT JOIN groups p ON p.id = g.parent_id ORDER BY g.disbanded IS NOT NULL'''):
        GROUPS.setdefault(squash(n), {'key': squash(main), 'name': main, 'agency': agency, 'gen': gen_of(debut)})
    # maps a squashed stage name to her group, only for names one idol has. 'ROSÉ' finds Blackpink, 'Karina' alone finds nothing.
    _stages = collections.defaultdict(set)
    for stage, g in _c.execute('SELECT i.stage, g.name FROM idols i JOIN groups g ON g.id = i.group_id WHERE g.parent_id IS NULL'): _stages[squash(stage)].add(squash(g))
    STAGES = {k: next(iter(v)) for k, v in _stages.items() if len(v) == 1 and next(iter(v)) in GROUPS}
    AGENCIES = {squash(n): n for n, in _c.execute('SELECT name FROM agencies')}  # maps a squashed name to the name kpop.db gives it
    # maps (squashed stage, squashed group) to idol:<slug>, for answers like 'Seoyeon (tripleS)' that came without a picture
    IDOL_PHOTOS = {}
    for slug, stage, g in _c.execute('SELECT i.slug, i.stage, g.name FROM idols i JOIN groups g ON g.id = i.group_id'):
        if photo_of(slug): IDOL_PHOTOS.setdefault((squash(stage), squash(g)), 'idol:' + slug)
    SOLO_IDOLS = {}
    for slug, stage in _c.execute('SELECT slug, stage FROM idols WHERE group_id IS NULL'):
        SOLO_IDOLS.setdefault(squash(stage), stage)
        if photo_of(slug): IDOL_PHOTOS.setdefault((squash(stage), ''), 'idol:' + slug)
# Agency logos from kprofiles.com agency pages, named by the squashed agency name, like assets/logos/jypentertainment.png
LOGOS = {f.rsplit('.', 1)[0]: '/logos/' + f for f in os.listdir(LOGOS_DIR)} if os.path.isdir(LOGOS_DIR) else {}
def logo(name):  # 'JYP', 'JYP Entertainment', 'Big Hit', 'HYBE' all find their logo
    s = squash(name)
    return next((LOGOS[k] for k in variants(s) if k in LOGOS), None)

# shortcut: a hand list of labels inside the holdings people name as an agency, for the agency slide; add a label when a holding misses one
HOLDING = {**dict.fromkeys(('Big Hit Music', 'Pledis Entertainment', 'Source Music', 'BELIFT LAB', 'KOZ Entertainment', 'ADOR'), 'HYBE Corporation'),
           **dict.fromkeys(('Label V', 'ScreaM Records'), 'SM Entertainment'),
           **dict.fromkeys(('Starship Entertainment', 'EDAM Entertainment', 'IST Entertainment', 'Antenna', 'Flex M'), 'Kakao Entertainment'),
           **dict.fromkeys(('WAKEONE', 'Lapone Entertainment'), 'CJ ENM')}

def photo_for(name):
    """A picture for an answer nobody uploaded one for: the idol's own photo, else her group's."""
    m = re.fullmatch(r'(.+?)\s*\((.+)\)', name)
    if m and (p := IDOL_PHOTOS.get((squash(m[1]), squash(m[2])))): return '/api/img?u=' + p
    if p := IDOL_PHOTOS.get((squash(name), '')): return '/api/img?u=' + p
    g = groups_in(name)
    return '/api/img?u=' + GROUP_PHOTOS[g[0]['key']] if g and g[0]['key'] in GROUP_PHOTOS else None

def groups_in(text):
    """The groups an answer names: 'IVE (JP)', 'LISA (BLACKPINK)', 'LE SSERAFIM, ILLIT', 'Karina (aespa)', 'ROSÉ'. Unknown parts are skipped."""
    text = re.sub(r'\s*\((?:JP|KR|CN|EN|JPN)\)\s*$', '', text.strip(), flags=re.I)
    if squash(text) in GROUPS: return [GROUPS[squash(text)]]  # before splitting, for '&TEAM' and 'AMPERS&ONE'
    out = []
    for part in re.split(r'\s*(?:,|&| x | feat\.? | with )\s*', text, flags=re.I):
        m, g = re.fullmatch(r'(.+?)\s*\((.+)\)', part), None
        if m:  # 'Name (Group)' is a member, credited to her group. The bracket may hold more words, like '(Former BIGBANG Member)'.
            g = GROUPS.get(squash(m[2])) or next((GROUPS[squash(w)] for w in m[2].split() if squash(w) in GROUPS), None)
        g = g or GROUPS.get(squash(part)) or GROUPS.get(STAGES.get(squash(part), ''))
        if g and g not in out: out.append(g)
    return out

def idols(q):
    like = q.replace('\\', '').replace('%', '').replace('_', '')
    with kpop() as c:  # Prefer the group an idol is in now, not counting subunits. Fall back to her main group.
        return [{'name': n, 'group': g, 'photo': slug if photo_of(slug) else None} for slug, n, g in c.execute('''
            SELECT i.slug, i.stage, COALESCE((SELECT g2.name FROM memberships m JOIN groups g2 ON g2.id = m.group_id
                                      WHERE m.idol_id = i.id AND g2.disbanded IS NULL AND g2.parent_id IS NULL LIMIT 1), g.name)
            FROM idols i LEFT JOIN groups g ON g.id = i.group_id
            WHERE i.stage LIKE ?1 OR i.real LIKE ?1 OR i.real_ko LIKE ?1
            ORDER BY i.stage LIKE ?2 DESC, g.disbanded IS NULL DESC, i.stage LIMIT 12''', (f'%{like}%', f'{like}%'))]

def agencies():
    with kpop() as c:
        return [{'name': n, 'logo': logo(n), 'groups': gs.split('\x1f') if gs else []} for n, gs in c.execute('''
            SELECT a.name, (SELECT group_concat(g.name, char(31)) FROM group_agencies ga JOIN groups g ON g.id = ga.group_id
                            WHERE ga.agency_id = a.id AND g.disbanded IS NULL) FROM agencies a ORDER BY a.id''')]

def mvs():
    with kpop() as c:
        return [{'yt': yt, 'artist': a, 'name': n, 'alt': alt.split('\x1f') if alt else []} for yt, a, n, alt in c.execute('''
            SELECT m.yt, m.artist, m.name, (SELECT group_concat(title, char(31)) FROM mv_aliases WHERE yt = m.yt) FROM mvs m''')]

CATEGORIES = json.load(open(os.path.join(ASSETS, 'categories.json'), encoding='utf-8'))  # the questionnaire categories and their nominations

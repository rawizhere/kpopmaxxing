"""Download idol photos from kprofiles.com into assets/idol_photos/<idol slug>.jpg.
Covers idols born in 2000 or later who are in an active group. A member page (liv-rescene-profile) opens with an official
concept photo. Idols without one get the photo above "Stage Name: <name>" on their group page (vvup-members-profile).
robots.txt allows everything. Six workers send a few requests per second in all. Photos already on disk are skipped, so a rerun resumes.
Run it from the repo root as python3 scripts/scrape_kprofiles.py [--dry] [--only 'TWICE,IVE'] after kpop.db is built. --dry only prints the matches.
With --groups it downloads group photos instead, the first picture of each group page, as group-<group slug>.jpg.
"""
import concurrent.futures
import json
import os
import re
import sqlite3
import sys
import time
import urllib.request

UA = 'Mozilla/5.0 (compatible; kpopmaxxing-scraper)'
OUT, URLS = 'assets/idol_photos', 'assets/kprofiles_urls.txt'

def get(url, binary=False):
    for attempt in range(3):
        try:
            time.sleep(1)  # each of the six workers waits a second between requests, to be gentle with a fan-run site
            data = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA}), timeout=30).read()
            return data if binary else data.decode()
        except Exception as e:
            if attempt == 2: raise
            print('retry', url, e); time.sleep(10)

squash = lambda s: re.sub(r'[^a-z0-9]', '', s.lower().replace('&', 'and'))

if not os.path.exists(URLS):  # the post sitemaps list every page of the site, about 19 files
    index = get('https://kprofiles.com/sitemap_index.xml')
    pages = [u for sm in re.findall(r'<loc>(https://kprofiles\.com/post-sitemap\d*\.xml)</loc>', index)
             for u in re.findall(r'<loc>(https://kprofiles\.com/[^<]+)</loc>', get(sm))]
    open(URLS, 'w').write('\n'.join(pages) + '\n')
pages = [u for u in open(URLS).read().split() if re.search(r'-profile(-and)?(-facts)?/$', u)]
by_page = [(u, squash(re.sub(r'-profile(-and)?(-facts)?$', '', u.rstrip('/').rsplit('/', 1)[1]))) for u in pages]

def page_of(stage, group):
    """The member page is <stage>-<group>-profile, like liv-rescene-profile. The shortest match is the plainest one.
    A full name like 'Lee Saerom' also tries its given name, since the page is saerom-fromis9-profile."""
    g = squash(group)
    for s in dict.fromkeys([squash(stage), squash(stage.split()[-1])]):
        hits = [u for u, key in by_page if s and g and key.startswith(s) and g in key[len(s):]]
        # tripleS pages carry the family name, as in kim-nakyoung-triples. Allow a short family name before the stage name.
        hits = hits or [u for u, key in by_page if s and g and re.match(r'[a-z]{1,5}' + s + '.*' + g, key)]
        if hits: return min(hits, key=len)

SAME_NAME = {'vvs': 'vvsmzmc', 'ifeye': 'hihatgirls', 'tomorrowxtogether': 'txt'}  # The plain vvs-members-profile is the boy group, ours is the girl group. ifeye kept its pre-debut page. TXT goes by its short name.
def group_page(group):
    g = SAME_NAME.get(squash(group), squash(group))
    # Some groups and soloists have a plain <name>-profile page (nmixx-profile, iu-profile). A members page wins when both exist.
    hits = [u for u in pages if (m := re.search(r'/([^/]+?)(-members)?-profile(-and-facts)?/$', u)) and squash(m[1]) == g]
    return min(hits, key=lambda u: ('-members-' not in u, len(u))) if hits else None

UPLOAD = r'https://kprofiles\.com/wp-content/uploads/[^"]+\.(?:jpe?g|png|webp)'
plain = lambda h: ' '.join(re.sub(r'<[^>]+>', ' ', h).split())

def group_photos(url):
    """{squashed stage name: photo url} from a group page, where each member's photo comes right before her Stage Name line."""
    body, out = get(url).split('class="entry-content', 1)[-1], {}
    for m in re.finditer(r'<img[^>]+src="(' + UPLOAD + ')"', body):
        if n := re.match(r'Stage Name:\s*([^(<]+)', plain(body[m.end():m.end() + 600]).split('/>', 1)[-1].strip()):
            out.setdefault(squash(n[1]), m[1])
    # Other pages put the name in bold above the photo, as in <strong>Kim YooYeon<br /></strong><img ...>. Keyed by the given name too.
    for m in re.finditer(r'<strong>([^<]{2,40}?)\s*(?:<br\s*/>\s*)?</strong>\s*(?:<br\s*/>)?\s*<img[^>]+src="(' + UPLOAD + ')"', body):
        for k in (squash(m[1]), squash(m[1].split()[-1])): out.setdefault(k, m[2])
    return out

assert page_of.__doc__ and squash('LE SSERAFIM') == 'lesserafim' and squash('Ha & Ha') == 'haandha'

db = sqlite3.connect('assets/kpop.db')
if '--only' in sys.argv:  # --only 'TWICE,Red Velvet' takes every member of these groups, whatever her age
    only = [squash(n) for n in sys.argv[sys.argv.index('--only') + 1].split(',')]
    idols = [r for r in db.execute('SELECT i.slug, i.stage, g.name FROM idols i JOIN groups g ON g.id = i.group_id ORDER BY g.name, i.stage') if squash(r[2]) in only]
else: idols = db.execute('''SELECT DISTINCT i.slug, i.stage, g.name FROM idols i JOIN memberships m ON m.idol_id = i.id JOIN groups g ON g.id = m.group_id
                      WHERE i.birth >= '2000' AND g.disbanded IS NULL AND g.parent_id IS NULL ORDER BY g.name, i.stage''').fetchall()
os.makedirs(OUT, exist_ok=True)
def save(path, data):
    with open(path + '.tmp', 'wb') as f: f.write(data)
    os.replace(path + '.tmp', path)  # a stopped run leaves a .tmp file, never a half-written photo

if '--groups' in sys.argv:
    active = db.execute('SELECT slug, name FROM groups WHERE disbanded IS NULL AND parent_id IS NULL ORDER BY name').fetchall()
    have = [(slug, u) for slug, name in active if (u := group_page(name))]
    print(f'{len(have)} of {len(active)} groups have a page')
    def one_group(slug, url):
        path = os.path.join(OUT, f'group-{slug}.jpg')
        if os.path.exists(path): return
        try:
            body = get(url).split('class="entry-content', 1)[-1]
            if not (m := re.search(r'<img[^>]+src="(' + UPLOAD + ')"', body)): return print('no photo on', url)
            save(path, get(m[1], binary=True)); print(slug, flush=True)
        except Exception as e:
            print('failed', slug, url, e)
    with concurrent.futures.ThreadPoolExecutor(6) as pool: list(pool.map(lambda a: one_group(*a), have))
    sys.exit()
found, missing, groups = {}, [], {}
for slug, stage, group in idols:
    if (u := page_of(stage, group)): found.setdefault(slug, u)
    elif (g := group_page(group)): groups.setdefault(g, []).append((slug, stage))
    else: missing.append(f'{stage} ({group})')
print(f'{len(found)} of {len(idols)} idols have a member page, {sum(map(len, groups.values()))} more may be on {len(groups)} group pages')
if '--dry' in sys.argv:
    print('missing:', ', '.join(missing)); sys.exit()

photos = {}  # the photo url of each slug, from the group pages
def one_page(g, members):
    try: on_page = group_photos(g)
    except Exception as e: return print('failed', g, e)
    for slug, stage in members:
        if slug not in found and (src := on_page.get(squash(stage))): found[slug], photos[slug] = g, src
    print(g, f'{sum(s in photos for s, _ in members)}/{len(members)}', flush=True)
with concurrent.futures.ThreadPoolExecutor(6) as pool: list(pool.map(lambda a: one_page(*a), groups.items()))

def one_idol(slug, url):
    path = os.path.join(OUT, slug + '.jpg')
    if os.path.exists(path): return
    try:
        if not (src := photos.get(slug)):
            body = get(url).split('class="entry-content', 1)[-1]  # skip the logo and the header
            if not (m := re.search(r'<img[^>]+src="(' + UPLOAD + ')"', body)): return print('no photo on', url)
            src = m[1]
        save(path, get(src, binary=True)); print(slug, flush=True)
    except Exception as e:
        print('failed', slug, url, e)
with concurrent.futures.ThreadPoolExecutor(6) as pool: list(pool.map(lambda a: one_idol(*a), list(found.items())))
SRC = os.path.join(OUT, 'sources.json')  # merged, so an --only run keeps the other idols' sources
json.dump({**(json.load(open(SRC)) if os.path.exists(SRC) else {}), **found}, open(SRC, 'w'), indent=1)

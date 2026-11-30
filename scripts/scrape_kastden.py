"""Refresh assets/kastden.json (girl groups and idols) from selca.kastden.org/noona.
It reads the group list, the idol list and one page per group for its current members.
robots.txt allows /noona/ pages without query strings. The script sends one request per second.
Run it from the repo root as python3 scripts/scrape_kastden.py, then run python3 scripts/build_db.py.
"""
import html
import json
import re
import time
import urllib.request

BASE = 'https://selca.kastden.org/noona'
UA = 'Mozilla/5.0 (compatible; kpopmaxxing-scraper)'

def get(path):
    for attempt in range(3):
        try:
            time.sleep(1)  # be gentle with a fan-run site
            return urllib.request.urlopen(urllib.request.Request(BASE + path, headers={'User-Agent': UA}), timeout=30).read().decode()
        except Exception as e:
            if attempt == 2: raise
            print('retry', path, e); time.sleep(10)

text = lambda s: html.unescape(re.sub(r'\s+', ' ', re.sub(r'<.*?>', ' ', s, flags=re.S))).strip()
cells = lambda row: re.findall(r'<td[^>]*>(.*?)</td>', row, re.S)
num = lambda s: float(m[1]) if (m := re.search(r'([\d.]+)\s*cm', s)) else None
date = lambda s: m[0] if (m := re.search(r'\d{4}(-\d\d-\d\d)?', s)) else None

def table_rows(page, link):
    return [r for r in re.findall(r'<tr>(.*?)</tr>', page, re.S) if link in r]

# The list page has two tables, one for groups and one for subunits. The loop below reads every field from the group's own page.
listing = get('/group/')
groups = [{'slug': slug, 'subunit': i > 0} for i, t in enumerate(re.findall(r'<table.*?</table>', listing, re.S))
          for slug in dict.fromkeys(re.findall(r'href="/noona/group/([^/]+)/"', t))]
print(len(groups), 'groups and subunits')

idols = []
for r in table_rows(get('/idol/'), 'href="/noona/idol/'):
    c = cells(r)
    m, g = re.search(r'href="/noona/idol/([^/]+)/">(.*?)</a>', c[0]), re.search(r'href="/noona/group/([^/]+)/"', c[0])
    real = re.findall(r'<span class="nobr">(.*?)</span>', c[1], re.S)
    origin = re.search(r'title="(.*?)"', c[8])
    idols.append({'slug': m[1], 'stage': html.unescape(m[2]).strip(), 'group': g and g[1],
                  'real': text(real[0]) if real else None, 'real_ko': (text(real[1]).strip('()') if len(real) > 1 else None),
                  'birth': date(c[2]), 'height_cm': num(c[3]), 'mbti': text(c[6]) or None, 'debut': date(c[7]),
                  'country': origin and html.unescape(origin[1]), 'city': text(c[8]) or None})
print(len(idols), 'idols')

def info(page, label):
    m = re.search(rf'<td>{re.escape(label)}</td>\s*<td>(.*?)</td>', page, re.S)
    return (text(m[1]) or None) if m else None

for i, g in enumerate(groups):
    page = get(f"/group/{g['slug']}/")
    section = lambda h: page.split(f'<h2>{h}', 1)[1].split('<h2>', 1)[0] if f'<h2>{h}' in page else ''  # noqa: B023 - called right below, in the same iteration
    parent = re.search(r'href="/noona/group/([^/]+)/"', section('Main group'))
    g.update(name=info(page, 'Display name (romanized)'), name_ko=info(page, 'Display name (original)'),
             company=info(page, 'Company'), fandom=info(page, 'Fandom'), debut=date(info(page, 'Debut date') or ''),
             disbanded=date(info(page, 'Disbandment date') or ''), parent=parent and parent[1],
             members=list(dict.fromkeys(re.findall(r'href="/noona/idol/([^/]+)/"', section('Members')))))
    if i % 25 == 0: print(f'{i}/{len(groups)} groups')

# self-check before overwriting the committed file
assert len(groups) > 200 and len(idols) > 1000, 'the page layout probably changed'
assert any(g['slug'] == 'aespa' and 'aespa_karina' in g['members'] for g in groups)
json.dump({'source': BASE, 'scraped': time.strftime('%Y-%m-%d'), 'groups': groups, 'idols': idols},
          open('assets/kastden.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('assets/kastden.json written')

"""The community results: points, voters and matches over every counted questionnaire."""
import collections
import json
import re

from .catalog import AGENCIES, CATEGORIES, GROUP_PHOTOS, GROUPS, HOLDING, SOLO_IDOLS, STAGES, groups_in, kpop, logo, photo_for, squash, variants
from .forms import forms_db


def place_points(place, n):
    """Points of a 0-based place in a list of n: the 1st place is worth about twice the last, so two last places still beat one 1st."""
    return 100 - 50 * place // n


# The worth of an answer's 1st place, out of 100: an album of the year is worth ten tracks. Nominations missing here give artists and idols nothing.
PRICE = {'albums': 100, 'group': 100, 'solo': 100, 'idol': 100,
         'titles': 50, 'mvs': 50, 'biases': 50, 'debut': 50, 'rookie': 50,
         'choreo': 25, 'vocal': 25, 'dance': 25, 'visual': 25, 'stage-queen': 25,
         'tracks': 10, 'prettiest': 10, 'cutest': 10, 'horniest': 10, 'sluttiest': 10, 'tiktok-queen': 10, 'chat-wife': 10, 'maknae': 10, 'bully': 10, 'nugu': 10, 'shame': 10, 'no-shame': 10, 'hate-love': 10}


def own(by):
    """Each nick's share of an artist or idol: [points, [[nomination, answers], ...]], for the details page filtered by one participant."""
    return {nick: [p, c.most_common()] for nick, (p, c) in by.items()}


def wrapped(img_base='/api/wrapped/img/'):
    """Community results, after the nmeovv.github.io results of last year. Excluded forms and forms with no author do not count.
    Points: a ranked list of N gives 100 for the 1st place down to about 50 for the last (100 - 50 * place // N), a single answer gives 100.
    The top sorts by points, then votes, then the better places. Artists, idols, generations and agencies sum the points of every mention, each scaled by its nomination's PRICE, and put a pick of one person after the shared ones. pts: an artist's points per nomination. Loss, shame and flop of the year do not count for artists and matches.
    nominations: every answer with points, votes and voters, and the generation of the artist it names. A voter is [nick, place], the nick is the public name on the poster.
    An answer with notes under the picture carries them as notes: [[nick, note]].
    idols: idols with a known group, as {name, group, gen, born, height, mbti, country, ...}, summed over the nominations about one idol. Their answers carry stage and group. by: each nick's [points, [[nomination, answers]]] for her, and the same for artists.
    people: nick -> {answers, own: [[nomination id, answer]] nobody else gave, noms: nominations filled, fav: [artist, answers about her]}.
    artists: groups and soloists across all nominations about artists (a member counts for her group), with generation and agency.
    generations, agencies: those artists summed up. matches: pairs with 3+ shared artists, scored by the share of the artists and answers they have in common."""
    with forms_db() as c:
        forms = [(fid, json.loads(st)) for fid, st in c.execute('SELECT id, state FROM forms WHERE NOT excluded')]
        pics = {(f, s): pub for f, s, pub in c.execute('SELECT form, slot, pub FROM images')}
    text = lambda st, k: (st['texts'].get(k) or '').strip()
    forms = [(fid, st) for fid, st in forms if text(st, 'avatar-cap')]  # a form counts only with its author filled in
    noms, art, art_img, liked, taste = [], {}, {}, collections.defaultdict(set), collections.defaultdict(set)  # each nick's artist keys and answers, for the matches
    fan = collections.defaultdict(collections.Counter)  # each nick's answers per artist, for the fan of the year
    notes, picked = collections.defaultdict(list), {}  # idols with a known group, so 'Karina (aespa)' becomes ['Karina', 'aespa']
    spell = collections.defaultdict(collections.Counter)  # the most common spelling of an answer is shown
    for cat in CATEGORIES['categories']:
        for n in cat['nominations']:
            kind, count = n.get('kind', 'card'), n.get('count')
            keys = [f"{n['id']}-{i}" for i in range(1, count + 1)] if count else [n['id']]
            is_track = kind in ('covers', 'tracks') or n.get('placeholder') == 'трек'
            countable = is_track or n.get('placeholder') in ('исполнитель', 'группа', 'артист', 'имя', 'агентство') or n.get('suggest') == 'group'
            if not countable:
                top = []
                for fid, st in forms:
                    nick = text(st, 'avatar-cap')
                    for k in keys:
                        answer, pic = text(st, k + '-cap'), pics.get((fid, k + '-img'))
                        if answer or pic:
                            top.append({'name': answer or 'фото', 'img': pic and img_base + pic, 'voters': [[nick, 1]]})
                noms.append({'id': n['id'], 'category': cat['name'], 'title': n['title'], 'kind': 'free', 'respondents': len(top), 'top': top})
                continue
            about_artist = is_track or n.get('placeholder') in ('исполнитель', 'группа', 'артист', 'имя') or n.get('suggest') == 'group'
            score, votes, img, voters, respondents = collections.Counter(), collections.Counter(), {}, collections.defaultdict(list), 0
            for fid, st in forms:
                seen, nick = set(), text(st, 'avatar-cap')
                for place, k in enumerate(keys):
                    if is_track:
                        artist, name = text(st, k + '-artist'), text(st, k + '-name') or text(st, k + '-cap')
                        if not name: continue
                        # Spotify names a guest twice: 'LE SSERAFIM, Aliyah's Interlude' · 'Saki (feat. Aliyah's Interlude)'. The guest is not an author,
                        # so the track counts for LE SSERAFIM and merges with a typed 'LE SSERAFIM' · 'Saki'. The key leaves out the Spotify id, because a pre-release single and its album track are one song.
                        parts, title = [p for p in re.split(r'\s*,\s*', artist) if p], name
                        for m in re.finditer(r'\s*[(\[](?:feat|ft|with)\.?\s+([^)\]]+)[)\]]', name, flags=re.I):
                            guests = {squash(g) for g in re.split(r'\s*(?:,|&| x | and )\s*', m[1], flags=re.I)}
                            if any(squash(p) in guests for p in parts[1:]):
                                parts, title = [parts[0]] + [p for p in parts[1:] if squash(p) not in guests], title.replace(m[0], '')
                        who = ', '.join(parts)
                        main = groups_in(who)
                        key, spelled = (main[0]['key'] if main else squash(parts[0] if parts else '')) + '|' + squash(title), (who, title.strip())  # shown without the guest too
                    else:
                        answer, group = text(st, k + '-cap'), text(st, k + '-group')  # idols picked from suggestions carry their group
                        if not answer: continue
                        if not group and n.get('placeholder') == 'имя' and '(' not in answer:
                            if g := STAGES.get(squash(answer)): group = GROUPS[g]['name']
                            elif s := SOLO_IDOLS.get(squash(answer)): answer = s; picked[answer] = [answer, '']
                        if n.get('placeholder') == 'агентство':  # 'HYBE' and 'HYBE Corporation' are one agency, named as kpop.db names it
                            s = squash(answer); answer = next((AGENCIES[k] for k in variants(s) if k in AGENCIES), answer)
                        who = group or answer
                        if group: picked[f'{answer} ({group})'] = [answer, group]; answer = f'{answer} ({group})'
                        key, spelled = squash(answer) or answer, answer
                    if key in seen: continue  # the same answer twice in one form counts once, and so does its spelling
                    spell[key][spelled] += 1
                    points = place_points(place, len(keys))
                    seen.add(key); score[key] += points; votes[key] += 1; voters[key].append([nick, place + 1])
                    if n['id'] not in ('loss', 'shame-year', 'flop'): taste[nick].add((n['id'], key))  # the same track, video or bias, not only the same artist
                    if n.get('note') and (note := text(st, k + '-note')): notes[n['id'], key].append([nick, note])
                    pic = pics.get((fid, k + '-img'))
                    if pic and not (n['id'].startswith('agency') and st['slots'].get(k + '-img', {}).get('auto')): img.setdefault(key, pic)
                    if not about_artist or n['id'] in ('loss', 'shame-year', 'flop'): continue  # an artist one dislikes is not an artist of the year, nor a shared taste
                    found = groups_in(who)
                    if not found and (is_track or n.get('placeholder') in ('исполнитель', 'группа', 'артист')) and squash(who):
                        found = [{'key': squash(who), 'name': None, 'agency': None, 'gen': None}]  # an artist missing from kpop.db still counts, with no agency
                        spell['artist:' + squash(who)][who] += 1
                    for g in found:
                        a = art.setdefault(g['key'], {'g': g, 'votes': 0, 'points': 0, 'voters': set(), 'cats': collections.Counter(), 'pts': collections.Counter(), 'by': collections.defaultdict(lambda: [0, collections.Counter()])})
                        worth = round(points * PRICE.get(n['id'], 0) / 100)
                        a['votes'] += 1; a['points'] += worth; a['voters'].add(nick); a['cats'][n['title']] += 1; a['pts'][n['title']] += worth; a['by'][nick][0] += worth; a['by'][nick][1][n['title']] += 1; liked[nick].add(g['key']); fan[nick][g['key']] += 1
                        if pic and not is_track and n.get('placeholder') in ('исполнитель', 'группа', 'артист'): art_img.setdefault(g['key'], img_base + pic)  # a cover is not the artist's picture
                respondents += bool(seen)
            top = []
            for key in sorted(score, key=lambda k: (-score[k], -votes[k], sorted(p for _, p in voters[k]), spell[k].most_common(1)[0][0])):
                pts = score[key]
                shown = spell[key].most_common(1)[0][0]
                entry = {'artist': shown[0], 'name': shown[1]} if is_track else {'name': shown}
                if about_artist and (g := groups_in(shown[0] if is_track else shown)): entry['gen'] = g[0]['gen']  # an idol 'Karina (aespa)' takes her group's
                pic = img.get(key) and img_base + img[key]
                if not pic and not is_track:
                    pic = logo(shown) if n['id'].startswith('agency') else photo_for(shown) if about_artist else None
                entry.update(points=pts, votes=votes[key], img=pic, voters=voters[key])
                if notes[n['id'], key]: entry['notes'] = notes[n['id'], key]
                if not is_track and shown in picked: entry['stage'], entry['group'] = picked[shown]
                top.append(entry)
            noms.append({'id': n['id'], 'category': cat['name'], 'title': n['title'], 'kind': kind, 'ranked': bool(count), 'slots': count or 1, 'respondents': respondents, 'top': top})
    idols, about_idol = {}, {n['id'] for cat in CATEGORIES['categories'] for n in cat['nominations'] if n.get('placeholder') == 'имя'}
    slots = {n['id']: n.get('count') or 1 for cat in CATEGORIES['categories'] for n in cat['nominations']}
    for nm in noms:
        if nm['id'] not in about_idol: continue
        for t in nm['top']:
            if 'group' not in t: continue  # only known idols, the group members and soloists in kpop.db. An unknown bare name may be anyone.
            x = idols.setdefault(t['name'], {'name': t['stage'], 'group': t['group'], 'gen': t.get('gen'), 'votes': 0, 'points': 0, 'img': None, 'voters': set(), 'cats': [], 'by': collections.defaultdict(lambda: [0, collections.Counter()])})
            x['votes'] += t['votes']; x['img'] = x['img'] or t['img']; x['voters'].update(v[0] for v in t['voters']); x['cats'].append([nm['title'], t['votes']])
            for nick, place in t['voters']:
                worth = round(place_points(place - 1, slots[nm['id']]) * PRICE.get(nm['id'], 0) / 100)
                x['points'] += worth; x['by'][nick][0] += worth; x['by'][nick][1][nm['title']] += 1
    with kpop() as c:  # birth, height, MBTI and country, for the idols' passport. An idol is found by her stage name and any of her groups.
        facts = {}
        for stage, grp, solo, *f in c.execute('''SELECT i.stage, g.name, i.group_id IS NULL, i.birth, i.height_cm, i.mbti, i.country FROM idols i
                                                LEFT JOIN memberships m ON m.idol_id = i.id LEFT JOIN groups g ON g.id = COALESCE(m.group_id, i.group_id)'''):
            for k in {squash(grp or ''), ''} if solo else {squash(grp or '')}: facts.setdefault((squash(stage), k), f)  # a soloist is named without a group, though she was in one
    fact = lambda x: dict(zip(('born', 'height', 'mbti', 'country'), facts.get((squash(x['name']), squash(x['group'] or '')), [None] * 4), strict=True))
    idols = [{**x, **fact(x), 'voters': sorted(x['voters'], key=str.casefold), 'by': own(x['by'])} for x in sorted(idols.values(), key=lambda x: (len(x['voters']) < 2, -x['points'], -x['votes'], -len(x['cats'])))]  # one person's pick goes after the ones two or more people share
    people = {}  # each nick's answers, the ones nobody else gave and the nominations filled, for the participant plate and the own-taste slide
    for nm in noms:
        for t in nm['top']:
            for nick, _ in t['voters']:
                p = people.setdefault(nick, {'answers': 0, 'own': [], 'noms': set()})
                p['noms'].add(nm['id'])
                if nm['kind'] == 'free': continue
                p['answers'] += 1
                if len(t['voters']) == 1: p['own'].append([nm['id'], f"{t['artist']} · {t['name']}" if t.get('artist') else t['name']])
    people = {k: {**p, 'noms': len(p['noms'])} for k, p in people.items()}
    artists = sorted(art.items(), key=lambda kv: (len(kv[1]['voters']) < 2, -kv[1]['points'], -kv[1]['votes']))  # every mention counts, weighed by its place and PRICE. One person's pick goes last.
    artists = [{'name': a['g']['name'] or spell['artist:' + k].most_common(1)[0][0], 'votes': a['votes'], 'points': a['points'],
                'people': len(a['voters']), 'voters': sorted(a['voters'], key=str.casefold), 'cats': a['cats'].most_common(), 'pts': dict(a['pts']), 'by': own(a['by']),
                'gen': a['g']['gen'], 'agency': a['g']['agency'],
                'img': ('/api/img?u=' + GROUP_PHOTOS[k]) if k in GROUP_PHOTOS else art_img.get(k), 'key': k} for k, a in artists]
    name_of = {a['key']: a['name'] for a in artists}
    for nick, c in fan.items():
        if nick in people: k, n = c.most_common(1)[0]; people[nick]['fav'] = [name_of[k], n]
    gens, agencies = collections.defaultdict(list), collections.defaultdict(list)
    for a in artists:
        if a['gen']: gens[a['gen']].append(a)
        if a['agency']: agencies[a['agency']].append(a)
    sums = lambda xs: {'artists': len(xs), 'votes': sum(a['votes'] for a in xs), 'points': sum(a['points'] for a in xs), 'list': [[a['name'], a['points']] for a in xs]}
    nicks = sorted(liked, key=str.casefold)
    matches = []
    for i, x in enumerate(nicks):
        for y in nicks[i + 1:]:
            both = liked[x] & liked[y]
            if len(both) >= 3:  # fewer shared artists is chance, even when the two forms are short
                names, same = [a['name'] for a in artists if a['key'] in both], taste[x] & taste[y]
                a, b = liked[x] | taste[x], liked[y] | taste[y]  # artists and answers count together, so one shared artist and one shared track are two matches
                matches.append({'pair': [x, y], 'shared': len(both), 'same': len(same), 'score': round(100 * len(a & b) / len(a | b)), 'names': names})
    matches.sort(key=lambda m: (-m['score'], -m['shared']))  # closest first, as the % on the slide shows
    for a in artists: del a['key']
    return {'forms': len(forms), 'themes': collections.Counter(st.get('theme') or 'neon' for _, st in forms).most_common(),
            'artists': artists, 'idols': idols, 'people': people, 'nominations': noms,
            'generations': [{'gen': g, **sums(xs)} for g, xs in sorted(gens.items(), reverse=True)],
            'agencies': sorted(({'name': k, 'img': logo(k), 'holding': HOLDING.get(k), **sums(xs)} for k, xs in agencies.items()), key=lambda a: -a['points']),
            'matches': matches[:40]}

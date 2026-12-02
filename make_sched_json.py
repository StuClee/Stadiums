"""Parse a Schedule (GS styles) Word file into the spec reader structure used by the app.
Usage: python make_sched_json.py <schedule.docx> <out.json>
Works out Word's automatic numbering (sections 1., clauses 1.1, sub-clauses 1.1.1, lists a))."""
import json, re, sys
import docx
from docx.oxml.ns import qn

d = docx.Document(sys.argv[1])
numbering = d.part.numbering_part.element
styles = d.styles.element

W = lambda el: ''.join(t.text or '' for t in el.iter(qn('w:t')))


def style_id(p):
    s = p.find('.//' + qn('w:pStyle'))
    return s.get(qn('w:val')) if s is not None else ''


def style_numpr(sid, seen=None):
    st = styles.find(f"{qn('w:style')}[@{qn('w:styleId')}='{sid}']")
    if st is None:
        return None, None
    np = st.find('.//' + qn('w:numPr'))
    if np is not None:
        nid = np.find(qn('w:numId')); lvl = np.find(qn('w:ilvl'))
        return (nid.get(qn('w:val')) if nid is not None else None), (int(lvl.get(qn('w:val'))) if lvl is not None else 0)
    base = st.find(qn('w:basedOn'))
    if base is not None and (seen is None or base.get(qn('w:val')) not in seen):
        return style_numpr(base.get(qn('w:val')), (seen or set()) | {sid})
    return None, None


def numpr(p):
    np = p.find('.//' + qn('w:numPr'))
    nid = lvl = None
    if np is not None:
        a = np.find(qn('w:numId')); b = np.find(qn('w:ilvl'))
        nid = a.get(qn('w:val')) if a is not None else None
        lvl = int(b.get(qn('w:val'))) if b is not None else None
    if nid is None or lvl is None:
        snid, slvl = style_numpr(style_id(p))
        nid = nid if nid is not None else snid
        lvl = lvl if lvl is not None else (slvl or 0)
    return nid, lvl


abs_of, lvl_def = {}, {}
for n in numbering.findall(qn('w:num')):
    abs_of[n.get(qn('w:numId'))] = n.find(qn('w:abstractNumId')).get(qn('w:val'))
for a in numbering.findall(qn('w:abstractNum')):
    aid = a.get(qn('w:abstractNumId'))
    for l in a.findall(qn('w:lvl')):
        il = int(l.get(qn('w:ilvl')))
        fmt = l.find(qn('w:numFmt')); txt = l.find(qn('w:lvlText')); start = l.find(qn('w:start'))
        lvl_def[(aid, il)] = (fmt.get(qn('w:val')) if fmt is not None else 'decimal', txt.get(qn('w:val')) if txt is not None else '', int(start.get(qn('w:val'))) if start is not None else 1)

counters = {}


def fmt_num(v, f):
    if f == 'lowerLetter': return 'abcdefghijklmnopqrstuvwxyz'[(v - 1) % 26]
    if f == 'upperLetter': return 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[(v - 1) % 26]
    if f == 'lowerRoman':
        return ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii'][v - 1]
    if f == 'bullet': return '•'
    return str(v)


def label(p):
    nid, lvl = numpr(p)
    if not nid or nid == '0' or nid not in abs_of:
        return ''
    aid = abs_of[nid]
    c = counters.setdefault(aid, {})
    c[lvl] = c.get(lvl, lvl_def.get((aid, lvl), ('decimal', '', 1))[2] - 1) + 1
    for k in list(c):
        if k > lvl: del c[k]
    f, txt, _ = lvl_def.get((aid, lvl), ('decimal', '', 1))
    if f == 'bullet': return '•'
    out = txt
    for i in range(lvl + 1):
        fi = lvl_def.get((aid, i), ('decimal', '', 1))[0]
        out = out.replace('%' + str(i + 1), fmt_num(c.get(i, 1), fi))
    return out


SMALL = {'and', 'of', 'the', 'to', 'for', 'in', 'on', '&'}
def nice_case(t):
    out = []
    for i, w in enumerate(t.split()):
        if w.startswith('('):
            out.append(w)
        else:
            lw = w.lower(); out.append(lw if (i and lw in SMALL) else lw[:1].upper() + lw[1:])
    return ' '.join(out).replace('Agri-chemicals', 'Agrichemicals')


cover = [W(p) for p in d.element.body.iter(qn('w:p')) if style_id(p).startswith('GSCover') and W(p).strip()]
parts, part, sec, clause = [], None, None, None


def cell(tc):
    return '\n'.join(('• ' if style_id(p) == 'GSList' else '') + W(p).strip() for p in tc.findall(qn('w:p')) if W(p).strip())


for el in d.element.body.iterchildren():
    if el.tag == qn('w:p'):
        sid, t = style_id(el), W(el).strip()
        if sid.startswith('GSTOC') or sid.startswith('GSCover') or sid == 'GSContentsTitle':
            continue
        lab = label(el)
        if not t:
            continue
        if sid == 'GSPart':
            part = nice_case(t) if t.isupper() else t
            continue
        if sid == 'GSHeading':
            m = re.match(r'^Appendix\s+(\w+)\s*[–-]\s*(.*)$', t)
            if m:
                sec = {'n': '', 't': m.group(2), 'part': 'Appendices', 'app': m.group(1), 'subs': []}
            else:
                sec = {'n': lab.rstrip('.'), 't': t, 'part': part or '', 'app': '', 'subs': []}
            parts.append(sec); clause = None
            continue
        if sec is None:
            continue
        if sid == 'GSClauseHead':
            clause = {'n': lab.rstrip('.'), 't': t, 'b': []}; sec['subs'].append(clause)
            continue
        if sid in ('GSClause', 'GSSub'):
            # a numbered clause: its own entry, titled by its number
            if sid == 'GSSub' and clause is not None and clause['n'] and lab.startswith(clause['n'] + '.'):
                clause['b'].append(['c', lab.rstrip('.'), t]); continue
            clause = {'n': lab.rstrip('.'), 't': '', 'b': [['p', t]]}; sec['subs'].append(clause)
            continue
        if clause is None:
            clause = {'n': sec['n'], 't': '', 'b': []}; sec['subs'].append(clause)
        if sid == 'GSList':
            clause['b'].append(['l', (lab + ' ' if lab and lab != '•' else '') + t])
        elif sid == 'GSCaption':
            clause['b'].append(['h', t])
        else:
            clause['b'].append(['p', t])
    elif el.tag == qn('w:tbl') and sec is not None:
        rows = [[cell(tc) for tc in tr.findall(qn('w:tc'))] for tr in el.findall(qn('w:tr'))]
        if clause is None:
            clause = {'n': sec['n'], 't': '', 'b': []}; sec['subs'].append(clause)
        clause['b'].append(['t', rows])

# Merge untitled clauses: give each a short title from its first words
for s in parts:
    for u in s['subs']:
        if not u['t']:
            u['auto'] = True
            first = next((v for k, v in u['b'] if k == 'p'), '')
            u['t'] = (first[:70].rsplit(' ', 1)[0] + '…') if len(first) > 70 else first

date = next((re.sub(r'^(Draft|Final)\s+V\d+\s+', '', c) for c in cover if re.search(r'20\d\d', c)), '')
out = {'title': cover[0] if cover else '', 'site': cover[1].title() if len(cover) > 1 else '', 'date': date,
       'status': next((c.split(' ')[0] + ' ' + c.split(' ')[1] for c in cover if c.startswith('Draft') or c.startswith('Final')), ''), 'sections': parts}
json.dump(out, open(sys.argv[2], 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
print(sys.argv[2], len(parts), 'sections', sum(len(s['subs']) for s in parts), 'clauses', sorted(set(s['part'] for s in parts)))

/* User interface. State lives in this browser (localStorage); export/import JSON to move or back it up. */
(function () {
  'use strict';
  const M = window.MODEL, C = window.CORE;
  const KEY = 'stadium-performance-model.v1';
  const $ = (s, el = document) => el.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const f1 = v => v == null ? '–' : (+v).toFixed(1);
  const f0 = v => v == null ? '–' : Math.round(v).toString();
  const money = v => v == null ? '–' : (v < 0 ? '-$' : '$') + Math.abs(Math.round(v)).toLocaleString('en-NZ');
  const pc = v => v == null ? '–' : (Math.round(v * 1000) / 10) + '%';
  const MN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthOf = d => { if (!d) return ''; const [y, m] = d.split('-'); return MN[+m - 1] + '-' + y; };
  const uid = p => p + Math.random().toString(36).slice(2, 9);
  const KPI = Object.fromEntries(M.kpis.map(k => [k.id, k]));
  const SHORT = { 'KPI-M': 'Mowing', 'KPI-L': 'Line marking', 'KPI-I': 'Irrigation', 'KPI-G': 'Goal posts', 'KPI-N': 'Nutrition', 'KPI-R': 'Surface repair', 'KPI-T': 'Turf health', 'KPI-P': 'Playability', 'KPI-V': 'Renovation', 'KPI-O': 'Operations', 'KPI-C': 'Compliance', 'KPI-GD': 'Gardens', 'KPI-HS': 'Hard surfaces' };
  const shortName = id => SHORT[id] || (KPI[id] || {}).name || id;
  // Column heading with a short explanation underneath and a hover tip
  const th = (label, sub, tip) => `<th${tip ? ` title="${esc(tip)}"` : ''}>${label}${sub ? `<span class="th-sub">${sub}</span>` : ''}</th>`;
  // "How this page works" box: collapsible, remembers if closed per page
  const howTo = (page, intro, steps) => `<details class="card howto no-print" data-how="${page}" ${(S.ui.howOpen || {})[page] ? 'open' : ''}><summary><h2>How this page works</h2><span class="muted small">click to ${(S.ui.howOpen || {})[page] ? 'hide' : 'show'}</span></summary>
      <p class="small">${intro}</p><ol class="ov-cycle">${steps.map(([t, d]) => `<li><b>${t}</b><span class="muted">${d}</span></li>`).join('')}</ol></details>`;
  // Collapsible card: click the heading to open or close it; the choice is remembered in this browser
  const foldOpen = (id, def) => { const o = (S.ui.fold || {})[id]; return o == null ? !!def : !!o; };
  const fold = (id, title, body, def, attrs = '') => `<details class="card fold" data-fold="${id}" ${attrs} ${foldOpen(id, def) ? 'open' : ''}><summary><h2>${title}</h2><span class="fold-hint muted small no-print">${foldOpen(id, def) ? 'hide' : 'show'}</span></summary>${body}</details>`;
  const foldBtns = '<div class="row no-print"><button class="btn" data-act="foldAll">Open all</button><button class="btn" data-act="foldNone">Close all</button></div>';
  // Pick list: opts is [[value, label], ...]
  const pick = (attr, opts, cur) => `<select ${attr}>${opts.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(cur) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  const mLabel = m => String(m).replace('-', ' ');
  const RELIEF = ['Field closed by TAU', 'TAU decision or instruction', 'Declared extreme weather event', 'Failed TAU asset'];
  // Weight view shared by Model overview and Model: the average over the year, or one month
  const wView = () => months().includes(S.ui.wView) ? S.ui.wView : 'avg';
  const wAt = (c, k) => wView() === 'avg' ? C.avgWeight(c, k) : C.weightAt(c, months(), wView(), k);
  const wPick = () => `<label class="field">Weights shown for${pick('data-wview', [['avg', 'Average over the contract year']].concat(months().map(m => [m, mLabel(m)])), wView())}</label>`;
  const kth = k => th(k.id.replace('KPI-', ''), shortName(k.id), `${k.id} ${k.name}: event score out of 100`);

  /* ---------- state ---------- */
  function newYear(id, name, months) { return { id, name, months: months.slice() }; }
  function emptyData() { return { events: [], deductions: [], notAssessed: {}, bands: {}, lastReported: '', trendsImproving: false }; }
  function fresh() {
    const c = window.SAMPLE ? SAMPLE.contractor : 'Contractor';
    return { settings: { values: {}, weights: {}, pass: {}, categories: {} },
             contractors: [c], years: [newYear(M.contractYear.id, M.contractYear.name, M.contractYear.months)],
             data: {}, ui: { contractor: c, year: M.contractYear.id, month: M.contractYear.months[0], event: null, kfilter: 'all', q: '' } };
  }
  let S;
  try { S = JSON.parse(localStorage.getItem(KEY)) || fresh(); } catch (e) { S = fresh(); }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('Could not save in this browser'); } }
  let modelNotice = '';
  if (S.modelVersion !== M.version) {
    if (S.modelVersion !== undefined || Object.keys((S.settings || {}).weights || {}).length) {
      if (Object.keys((S.settings || {}).weights || {}).length || Object.keys((S.settings || {}).mweights || {}).length) { S.settings.weights = {}; S.settings.mweights = {}; modelNotice = 'The model was updated to V4 (21 November 2026): 13 scored KPIs weighted month by month, Sports Lighting removed and Usage Cameras reported only. Saved KPI weightings were reset to the new model weightings; your events and deductions are kept.'; }
    }
    S.modelVersion = M.version; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {}
  }
  const cfg = () => C.cfgFrom(S.settings);
  const yearObj = () => S.years.find(y => y.id === S.ui.year) || S.years[0];
  const months = () => yearObj().months;
  /* Venues in the contract. Events, deductions, work orders, budgets and claims carry a venue; the Performance Model scores all venues together. */
  const VENUES = [{ id: 'GMS', name: 'Go Media Stadium Mt Smart', short: 'Mt Smart' }, { id: 'NHS', name: 'North Harbour Stadium', short: 'North Harbour' }, { id: 'WSS', name: 'Western Springs Stadium', short: 'Western Springs' }];
  const venue = () => VENUES.some(v => v.id === S.ui.venue) ? S.ui.venue : 'all';
  const vName = id => (VENUES.find(v => v.id === id) || {}).name || id;
  /* Bands are declared and reconciled by venue (Schedule 3, Part E). Mt Smart keeps the original keys, so older data is treated as Mt Smart. */
  const bandKey = (v, id) => v === 'GMS' ? id : v + '|' + id;
  const bandOf = (d, v, id) => (d.bands || {})[bandKey(v, id)] || {};
  const bandSum = (c, d, vs) => (vs || VENUES.map(x => x.id)).reduce((a, v) => { M.bands.forEach(b => { const r = C.band(c, bandOf(d, v, b.id)); a.lump += r.lump || 0; a.extra += r.extra; a.credit += r.credit; a.net += r.net; }); return a; }, { lump: 0, extra: 0, credit: 0, net: 0 });
  const vOf = x => x.venue || 'GMS';
  // The data for the venue chosen in the top bar (same objects, filtered lists); writes still go to yd()
  const ydv = () => { const d = yd(), v = venue(); if (v === 'all') return d;
    return { ...d, events: (d.events || []).filter(x => vOf(x) === v), deductions: (d.deductions || []).filter(x => vOf(x) === v) }; };
  const vBadge = x => venue() === 'all' ? `<span class="ct-vb v-${vOf(x)}">${esc((VENUES.find(v => v.id === vOf(x)) || {}).short || '')}</span>` : '';
  const yd = (c = S.ui.contractor, y = S.ui.year) => (((S.data[c] = S.data[c] || {})[y] = S.data[c][y] || emptyData()));
  const hasData = () => Object.values(S.data).some(ys => Object.values(ys || {}).some(d => (d.events || []).length || (d.deductions || []).length));
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(() => t.hidden = true, 2200); }
  function defaultMonth() { const d = yd(); const ms = months(); if (d.lastReported && ms.includes(d.lastReported)) return d.lastReported; return ms[0]; }

  /* ---------- helpers ---------- */
  const statusOf = (r, pass, k, m) => {
    if (r.result != null) return r.result < pass ? `<span class="status s-below">Below ${pass}</span>` : '<span class="status s-pass">Pass</span>';
    if (!m.reported) return '<span class="status s-na">Not reported</span>';
    if (r.offMonth) return '<span class="status s-na">Not scored this month</span>';
    if (r.notAssessed) return '<span class="status s-na">Not assessed</span>';
    return '<span class="status s-na">–</span>';
  };
  // Hover card content (HTML escaped once more for use in a data-tip attribute)
  function tipCard(head, sub, rows, note) {
    return esc(`<div class="tip-h">${head}</div>${sub ? `<div class="tip-s">${sub}</div>` : ''}<dl>${(rows || []).filter(Boolean).map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>${note ? `<div class="tip-n">${note}</div>` : ''}`);
  }
  const tipList = items => items.length ? `<ul class="tip-ul">${items.slice(0, 6).join('')}${items.length > 6 ? `<li>and ${items.length - 6} more</li>` : ''}</ul>` : '';
  function heatColour(v, pass) {
    if (v == null) return '';
    const dark = matchMedia('(prefers-color-scheme: dark)').matches;
    if (v < pass) { const t = Math.min(1, (pass - v) / 20); return dark ? `background:rgba(236,138,120,${0.18 + 0.4 * t})` : `background:rgba(244,177,131,${0.35 + 0.65 * t})`; }
    const t = Math.min(1, (v - pass) / 10); return dark ? `background:rgba(108,196,184,${0.08 + 0.32 * t})` : `background:rgba(157,206,198,${0.15 + 0.7 * t})`;
  }

  /* ---------- top bar ---------- */
  function renderCtx() {
    $('#venueSel').innerHTML = `<option value="all">All venues</option>` + VENUES.map(v => `<option value="${v.id}" ${v.id === venue() ? 'selected' : ''} title="${esc(v.name)}">${esc(v.short)}</option>`).join('');
    $('#contractorSel').innerHTML = S.contractors.map(s => `<option ${s === S.ui.contractor ? 'selected' : ''}>${esc(s)}</option>`).join('');
    $('#yearSel').innerHTML = S.years.map(y => `<option value="${y.id}" ${y.id === S.ui.year ? 'selected' : ''}>${esc(y.name)}</option>`).join('');
    if (!months().includes(S.ui.month)) S.ui.month = defaultMonth();
    const last = yd().lastReported;
    $('#monthSel').innerHTML = months().map(m => `<option ${m === S.ui.month ? 'selected' : ''} value="${m}">${m}${last && months().indexOf(m) > months().indexOf(last) ? ' (not reported)' : ''}</option>`).join('');
  }

  /* ---------- dashboard ---------- */
  function vDashboard() {
    const c = cfg(), d = ydv(), Y = C.year(c, d, months()), m = Y.months.find(x => x.month === S.ui.month) || Y.months[0];
    const st = c.settings;
    const ytd = S.ui.dashView === 'ytd';
    // Year to date = months reported from the start of the year up to the month chosen in the top bar
    const upto = Y.months.slice(0, Y.months.indexOf(m) + 1), yms = upto.filter(x => x.reported && x.overall != null);
    const avgOf = a => a.length ? a.reduce((p, v) => p + v, 0) / a.length : null;
    const T = { score: avgOf(yms.map(x => x.overall)), fee: yms.reduce((a, x) => a + (x.fee || 0), 0), paid: yms.reduce((a, x) => a + (x.feePaid || 0), 0),
      abate: yms.reduce((a, x) => a + (x.abatement || 0), 0), below: yms.filter(x => x.below).length, rect: yms.filter(x => x.rectification).length,
      crit: yms.filter(x => x.critical.length).length, evf: yms.filter(x => x.eventFailure).length, inc: yms.filter(x => x.atIncentive).length,
      span: yms.length ? (yms.length > 1 ? `${yms[0].month} to ${yms[yms.length - 1].month}` : yms[0].month) : 'no months reported' };
    const yk = k => { const rs = yms.map(x => x.kpi[k]).filter(r => r.result != null);
      return { avg: avgOf(rs.map(r => r.result)), scored: rs.length, events: yms.reduce((a, x) => a + x.kpi[k].events, 0), ded: yms.reduce((a, x) => a + x.kpi[k].ded, 0),
        below: yms.filter(x => x.kpi[k].below).length, fails: yms.reduce((a, x) => a + x.failures.filter(f => f.s.kpi === k).length, 0),
        w: avgOf(yms.map(x => x.weights[k] || 0)) }; };
    const kRowsYtd = M.kpis.map(k => { const a = yk(k.id), pass = c.pass[k.id];
      return `<tr><td><span class="pill-k">${k.id}</span></td><td>${esc(k.name)}<div class="muted small">TS ${esc(k.ts)} ${esc(k.service)}</div></td>
        <td class="num">${pc(a.w)}</td><td class="num"><b>${f1(a.avg)}</b></td><td>${a.avg == null ? '<span class="status s-na">Not scored</span>' : a.avg < pass ? `<span class="status s-below">Below ${pass}</span>` : '<span class="status s-pass">Pass</span>'}</td>
        <td class="num">${a.scored} of ${yms.length}</td><td class="num">${a.events}</td><td class="num">${a.ded ? '−' + a.ded : '0'}</td><td class="num">${a.below}</td><td class="num">${a.fails}</td></tr>`; }).join('');
    const kRows = M.kpis.map(k => { const r = m.kpi[k.id], a = Y.kpiAvg[k.id], pass = c.pass[k.id];
      return `<tr><td><span class="pill-k">${k.id}</span></td><td>${esc(k.name)}<div class="muted small">TS ${esc(k.ts)} ${esc(k.service)}</div></td>
        <td class="num">${pc(m.weights[k.id])}</td><td class="num"><b>${f1(r.result)}</b></td><td>${statusOf(r, pass, k, m)}</td>
        <td class="num">${r.events ? f1(r.mean) : '<span class="muted">no event</span>'}</td><td class="num">${r.ded ? '−' + r.ded : '0'}</td>
        <td class="num">${f1(a.avg)}</td><td class="num">${a.below}</td><td class="num">${a.fails}</td></tr>`; }).join('');
    // Hover cards: built from the same month results the page shows
    const tipBox = tipCard;
    const refList = a => a.length ? ' <span class="tip-refs">' + [...new Set(a)].slice(0, 5).map(esc).join(', ') + (new Set(a).size > 5 ? ' …' : '') + '</span>' : '';
    const kTipMonth = (k, x) => {
      const r = x.kpi[k.id], pass = c.pass[k.id], w = x.weights[k.id] || 0, head = `${esc(k.id)} ${esc(k.name)}`;
      if (!x.reported) return tipBox(head, x.month, [], 'Not reported yet: this month is after the last month reported (Setup).');
      if (r.offMonth) return tipBox(head, x.month, [['Weight this month', '0%']], 'Not scored this month: this activity is not scheduled, so its weight goes to the other KPIs.');
      const reason = ((d.notAssessed || {})[x.month] || {})[k.id];
      if (r.notAssessed) return tipBox(head, x.month, [['Weight this month', pc(w) + ' (moved to other KPIs)']], 'Not assessed under Part F relief' + (typeof reason === 'string' && reason ? ': ' + esc(reason) : '.'));
      const fails = x.failures.filter(f => f.s.kpi === k.id), deds = (d.deductions || []).filter(z => z.month === x.month && z.confirmed && (C.STD[z.ref] || {}).kpi === k.id);
      const gap = r.result - pass;
      return tipBox(head, x.month, [
        ['Result', `<b>${f1(r.result)}</b> <span class="status ${gap < 0 ? 's-below' : 's-pass'}">${gap < 0 ? f1(-gap) + ' below pass' : 'Pass'}</span>`],
        ['Pass mark', pass],
        ['Weight this month', pc(w)],
        ['Events', r.events ? `${r.events} scored, mean ${f1(r.mean)}` : 'No event (starts at 100)'],
        ['Event failures', fails.length + refList(fails.map(f => f.ref))],
        ['Deductions', (r.ded ? '−' + r.ded + ' pts' : 'None') + refList(deds.map(z => z.ref))],
        x.weightAssessed ? ['Adds to overall', `${f1(w * r.result / x.weightAssessed)} of ${f1(x.overall)} pts`] : null]);
    };
    const kTipYtd = (k, a) => tipBox(`${esc(k.id)} ${esc(k.name)}`, 'Year to date · ' + esc(T.span), a.avg == null ? [] : [
      ['Average result', `<b>${f1(a.avg)}</b> (pass mark ${c.pass[k.id]})`], ['Months scored', `${a.scored} of ${yms.length}`], ['Months below pass', a.below],
      ['Average weight', pc(a.w)], ['Events scored', a.events], ['Event failures', a.fails], ['Deductions', a.ded ? '−' + a.ded + ' pts' : 'None']],
      a.avg == null ? 'Not scored in the months reported so far.' : '');
    const oTip = x => !x.reported || x.overall == null ? tipBox('Overall score', x.month, [], 'Not reported yet.') : tipBox('Overall score', x.month, [
      ['Score', `<b>${f1(x.overall)}</b> <span class="status ${x.below ? 's-below' : 's-pass'}">${x.below ? 'Below ' + st.passThreshold : 'Pass'}</span>`],
      ['Fee paid', `${money(x.feePaid)} of ${money(x.fee)}`], ['Abatement', money(x.abatement)], ['Events', x.events.length],
      ['Event failures', x.failures.length], ['Critical failures', x.critical.length + refList(x.critical.map(z => z.ref))],
      ['Rectification plan', x.rectification ? 'Required' : 'No'], x.consecutive ? ['Months below in a row', x.consecutive] : null]);
    const heat = `<table class="t heat"><thead><tr>${th('KPI', 'Key performance indicator')}${th('Avg weight', 'Across the year')}${Y.months.map(x => `<th class="${x.month === m.month ? 'sel' : ''}" style="text-align:center">${x.month.replace('-20', ' ')}</th>`).join('')}</tr></thead><tbody>
      ${M.kpis.map(k => `<tr><td><span class="pill-k">${k.id}</span> <span class="small">${esc(shortName(k.id))}</span></td><td class="num muted">${pc(C.avgWeight(c, k.id))}</td>${Y.months.map(x => { const v = x.kpi[k.id].result; return `<td class="h ${x.month === m.month ? 'sel' : ''}" style="${heatColour(v, c.pass[k.id])}" data-tip="${kTipMonth(k, x)}">${v == null ? (x.reported && x.kpi[k.id].offMonth ? '<span class="muted">–</span>' : '') : f0(v)}</td>`; }).join('')}</tr>`).join('')}
      <tr><td><b>Overall</b></td><td></td>${Y.months.map(x => `<td class="h ${x.month === m.month ? 'sel' : ''}" style="${heatColour(x.overall, st.passThreshold)}" data-tip="${oTip(x)}"><b>${x.overall == null ? '' : f1(x.overall)}</b></td>`).join('')}</tr></tbody></table>`;
    const failSrc = ytd ? yms.flatMap(x => x.failures) : m.failures;
    const fails = failSrc.map(f => `<tr><td style="white-space:nowrap">${esc(f.event.date)}</td><td>${esc(f.event.name)}</td><td><span class="pill-k">${f.ref}</span> ${esc(f.s.name)}${f.s.critical ? ' <span class="crit">CRITICAL</span>' : ''}</td><td>${esc(f.note || '')}</td></tr>`).join('');
    const ymSet = new Set(yms.map(x => x.month));
    const deds = (d.deductions || []).filter(x => ytd ? ymSet.has(x.month) : x.month === m.month).map(x => { const s = C.STD[x.ref] || {}; return `<tr><td><span class="pill-k">${esc(x.ref)}</span> ${esc(s.name || '')}${ytd ? `<div class="small muted">${esc(x.month)}</div>` : ''}</td><td class="num">${esc(x.count)}</td><td class="num">${x.confirmed ? (x.count * C.points(c, x.ref)) : '<span class="muted">not confirmed</span>'}</td><td>${esc(x.note || '')}</td></tr>`; }).join('');
    const yesNo = b => b ? '<span class="status s-below">Yes</span>' : '<span class="status s-pass">No</span>';
    const bandsTot = bandSum(c, d);
    // KPI result bars: one bar per KPI on a 0 to 100 scale, a tick at its pass mark
    const kBars = (rows, title) => `<div class="kbars" role="img" aria-label="${esc(title)}"><div class="kbar kbar-head muted small" aria-hidden="true"><span>KPI</span><span class="kbar-w">Weight</span><span>Result, 0 to 100 (tick = pass mark)</span><span>Score</span></div>${rows.map(r => {
      const off = r.v == null, below = !off && r.v < r.pass;
      return `<div class="kbar" data-tip="${r.tip}">
        <span class="kbar-lab"><span class="pill-k">${r.k.id}</span> ${esc(shortName(r.k.id))}</span>
        <span class="kbar-w">${pc(r.w)}</span>
        <span class="kbar-track">${off ? `<span class="kbar-off">${r.offText}</span>` : `<span class="kbar-fill ${below ? 'below' : ''}" style="width:${Math.max(1, r.v)}%"></span>`}<span class="kbar-pass" style="left:${r.pass}%"></span></span>
        <span class="kbar-val">${off ? '–' : `<b>${f1(r.v)}</b>${below ? ' <span class="status s-below">Below</span>' : ''}`}</span></div>`; }).join('')}
      <div class="kbar kbar-axis" aria-hidden="true"><span></span><span></span><span class="kbar-track axis"><span style="left:0">0</span><span style="left:50%">50</span>${[...new Set(rows.map(r => +r.pass))].filter(v => v > 0 && v < 100).map(v => `<span class="axis-pass" style="left:${v}%">${v}</span>`).join('')}<span style="left:100%">100</span></span><span></span></div></div>
      <p class="muted small">Teal = at or above the KPI's pass mark; orange = below. The dark tick on each bar is that KPI's pass mark. Hover over a bar for details.</p>`;
    const barsMonth = kBars(M.kpis.map(k => { const r = m.kpi[k.id]; return { k, v: r.result, pass: c.pass[k.id], w: m.weights[k.id] || 0,
      offText: !m.reported ? 'Not reported' : r.offMonth ? 'Not scored this month' : r.notAssessed ? 'Not assessed' : 'No result', tip: kTipMonth(k, m) }; }), 'KPI results for ' + m.month);
    const barsYtd = kBars(M.kpis.map(k => { const a = yk(k.id); return { k, v: a.avg, pass: c.pass[k.id], w: a.w || 0, offText: 'Not scored', tip: kTipYtd(k, a) }; }), 'KPI results year to date');
    // Part F: a dot per month plus warning lights
    const dot = x => { const cls = !x.reported || x.overall == null ? 'na' : x.overall >= st.incentiveScore ? 'inc' : x.below ? 'bad' : 'ok';
      return `<span class="mdot ${cls}" title="${esc(x.month)}: ${x.overall == null ? 'not reported' : f1(x.overall)}"><span>${esc(x.month.split('-')[0])}</span></span>`; };
    const light = (on, label, detail) => `<div class="light ${on ? 'on' : ''}"><span class="light-ic" aria-hidden="true">${on ? '!' : '✓'}</span><span><b>${label}</b><span class="small muted"> ${detail}</span></span><span class="status ${on ? 's-below' : 's-pass'}">${on ? 'Yes' : 'No'}</span></div>`;
    const incPct = Math.min(1, Y.atIncentive / st.incentiveMonths);
    const partF = `
      <div class="label">Months by score</div><div class="mdots">${Y.months.map(dot).join('')}</div>
      <div class="mdot-key small muted"><span class="mdot inc"></span> ${st.incentiveScore}+ <span class="mdot ok"></span> ${st.passThreshold} to ${st.incentiveScore} <span class="mdot bad"></span> below ${st.passThreshold} <span class="mdot na"></span> not reported</div>
      <div class="label" style="margin-top:14px">Incentive progress</div>
      <div class="inc-meter" title="${Y.atIncentive} of ${st.incentiveMonths} months at ${st.incentiveScore} or above"><span style="width:${incPct * 100}%"></span></div>
      <div class="small">${Y.atIncentive} of ${st.incentiveMonths} months at ${st.incentiveScore}+ · condition trends ${d.trendsImproving ? 'improving' : 'not confirmed'} · pool ${Y.incentive ? '<b>released</b>' : 'not yet released'}</div>
      <div class="lights">
        ${light(Y.threeInSix, 'Three months below in any six', 'formal performance review')}
        ${light(Y.sixInTwelve, 'Six months below in any twelve', 'notice of default')}
        ${light(Y.criticalMonths > 0, 'Critical failures', `${Y.criticalMonths} month${Y.criticalMonths === 1 ? '' : 's'}`)}
        ${light(Y.rectMonths > 0, 'Rectification plans', `${Y.rectMonths} month${Y.rectMonths === 1 ? '' : 's'} needed one`)}
      </div>`;
    // Fee waterfall: fee due, less abatement, bands, total paid
    const wfMax = Math.max(1, Y.feeTotal + bandsTot.extra);
    const wfRow = (label, from, to, cls, val) => { const lo = Math.min(from, to), w = Math.abs(to - from);
      return `<div class="wf-row" title="${esc(label)}: ${val}"><span class="wf-lab">${label}</span><span class="wf-track"><span class="wf-bar ${cls}" style="left:${lo / wfMax * 100}%;width:${Math.max(w ? 0.6 : 0, w / wfMax * 100)}%"></span></span><span class="wf-val">${val}</span></div>`; };
    const totalPaid = Y.feePaid + bandsTot.extra - bandsTot.credit;
    const waterfall = `<div class="wf" role="img" aria-label="Fee waterfall for the months reported">
      ${wfRow('Performance fee due', 0, Y.feeTotal, 'base', money(Y.feeTotal))}
      ${wfRow('Less abatement', Y.feeTotal, Y.feePaid, 'minus', Y.abatement ? '−' + money(Y.abatement) : '$0')}
      ${wfRow('Fee paid', 0, Y.feePaid, 'sub', money(Y.feePaid))}
      ${wfRow('Plus band extras', Y.feePaid, Y.feePaid + bandsTot.extra, 'plus', '+' + money(bandsTot.extra))}
      ${wfRow('Less band credits', Y.feePaid + bandsTot.extra, totalPaid, 'minus', bandsTot.credit ? '−' + money(bandsTot.credit) : '$0')}
      ${wfRow('<b>Total paid to contractor</b>', 0, totalPaid, 'total', `<b>${money(totalPaid)}</b>`)}</div>`;
    const tilesMonth = `
    <div class="tiles">
      <div class="card tile ${m.below ? 'bad' : ''}"><div class="label">Overall score · ${esc(m.month)}</div><div class="big">${m.overall == null ? '–' : f1(m.overall)}</div>
        <div class="small">${m.overall == null ? (m.reported ? 'No KPIs assessed' : (d.lastReported === 'none' ? 'No months reported yet (Setup)' : `After the last month reported (${esc(d.lastReported)})`)) : m.below ? `Below the pass threshold of ${st.passThreshold}` : `Pass (threshold ${st.passThreshold})`}</div></div>
      <div class="card tile"><div class="label">Fee paid</div><div class="big">${m.feePct == null ? '–' : pc(m.feePct)}</div><div class="small">${m.fee == null ? '' : `${money(m.feePaid)} of ${money(m.fee)}`}</div></div>
      <div class="card tile ${m.abatement ? 'bad' : ''}"><div class="label">Abatement</div><div class="big">${money(m.abatement)}</div><div class="small">Year to date ${money(Y.abatement)}</div></div>
      <div class="card tile ${m.rectification ? 'bad' : 'good'}"><div class="label">Rectification plan</div><div class="big" style="font-size:1.5rem">${m.reported ? (m.rectification ? 'Required' : 'Not required') : '–'}</div>
        <div class="small">Event failure: ${m.eventFailure ? 'Yes' : 'No'} · Critical: ${m.critical.length ? 'Yes' : 'No'} · Months below in a row: ${m.consecutive}</div></div>
      <div class="card tile"><div class="label">Year to date score</div><div class="big">${f1(Y.average)}</div><div class="small">${Y.reported} months reported · ${Y.monthsBelow} below ${st.passThreshold}</div></div>
      <div class="card tile ${Y.incentive ? 'good' : ''}"><div class="label">Incentive (Part F)</div><div class="big" style="font-size:1.5rem">${Y.incentive ? 'Released' : 'Not yet'}</div>
        <div class="small">${Y.atIncentive} of ${st.incentiveMonths} months at ${st.incentiveScore}+ · trends ${d.trendsImproving ? 'improving' : 'not confirmed'}</div></div>
    </div>
`;
    const tilesYtd = `
    <div class="tiles">
      <div class="card tile ${T.score != null && T.score < st.passThreshold ? 'bad' : ''}"><div class="label">Year to date score</div><div class="big">${f1(T.score)}</div>
        <div class="small">Average of ${yms.length} month${yms.length === 1 ? '' : 's'} reported (${esc(T.span)})</div></div>
      <div class="card tile"><div class="label">Fee paid, year to date</div><div class="big">${T.fee ? pc(T.paid / T.fee) : '–'}</div><div class="small">${money(T.paid)} of ${money(T.fee)}</div></div>
      <div class="card tile ${T.abate ? 'bad' : ''}"><div class="label">Abatement, year to date</div><div class="big">${money(T.abate)}</div><div class="small">Held in the incentive pool</div></div>
      <div class="card tile ${T.rect ? 'bad' : 'good'}"><div class="label">Rectification plans</div><div class="big">${T.rect}</div>
        <div class="small">Months needing a plan · event failures in ${T.evf} · critical in ${T.crit}</div></div>
      <div class="card tile ${T.below ? 'bad' : ''}"><div class="label">Months below ${st.passThreshold}</div><div class="big">${T.below}</div><div class="small">Three in any six: ${Y.threeInSix ? 'Yes' : 'No'} · six in twelve: ${Y.sixInTwelve ? 'Yes' : 'No'}</div></div>
      <div class="card tile ${Y.incentive ? 'good' : ''}"><div class="label">Incentive (Part F)</div><div class="big" style="font-size:1.5rem">${Y.incentive ? 'Released' : 'Not yet'}</div>
        <div class="small">${T.inc} of ${st.incentiveMonths} months at ${st.incentiveScore}+ · trends ${d.trendsImproving ? 'improving' : 'not confirmed'}</div></div>
    </div>
`;
    return `
    ${S.sample ? `<div class="card small no-print" style="background:var(--warn-soft);border-color:var(--warn-soft)"><b>Showing sample data for ${esc(SAMPLE.contractor)}.</b> These are illustrative results, not real assessments. Remove them with the button at the bottom of this page, or in Setup, before you start recording.</div>` : ''}
    ${!hasData() ? '<div class="card small no-print">Nothing recorded yet. <a href="#events">Record an event</a>, or <a href="#setup">load sample data</a> in Setup to see how the dashboard works.</div>' : ''}
    <div class="head"><div><div class="label">${esc(S.ui.contractor)} · ${esc(yearObj().name)} · ${esc(m.month)}</div><h1>Performance dashboard</h1></div>
      <div class="row no-print"><button class="btn primary" data-act="pdf">Save as PDF</button><button class="btn" data-act="print">Print</button></div></div>
    ${howTo('dashboard', 'This page is the <b>summary and report</b>. Nothing is entered here: results come from the <a href="#events">Events</a> and <a href="#deductions">Monthly</a> tabs.', [
      ['Choose the month and view', 'Pick the contractor, year and month in the top bar, then <b>This month</b> or <b>Year to date</b> (from the start of the year to the month chosen). Months after the last month reported (Setup) stay blank.'],
      ['Read the headline', 'The tiles show the overall score, fee paid, abatement, whether a rectification plan is needed, the year to date score and incentive progress.'],
      ['Check the KPIs', 'KPI results for the month show each KPI\'s weight, result and status. KPI results by month shows the whole year: orange is below the pass mark.'],
      ['Check escalation and report', 'Review the escalation tests, failures, deductions and fee totals, then click <b>Save as PDF</b> for the monthly report.']])}
    <div class="seg no-print" role="group" aria-label="Dashboard view"><button class="${ytd ? '' : 'on'}" data-act="dashMonth" aria-pressed="${!ytd}">This month · ${esc(m.month)}</button><button class="${ytd ? 'on' : ''}" data-act="dashYtd" aria-pressed="${ytd}">Year to date · ${esc(T.span)}</button></div>
    ${ytd ? tilesYtd : tilesMonth}
    <div class="charts">
      <figure class="card chart-card"><figcaption><div class="flex-between"><h2>Overall score by month</h2><div class="seg seg-sm no-print" role="group" aria-label="Chart type"><button class="${S.ui.scoreChart === 'line' ? '' : 'on'}" data-act="chartBar" aria-pressed="${S.ui.scoreChart !== 'line'}">Bar</button><button class="${S.ui.scoreChart === 'line' ? 'on' : ''}" data-act="chartLine" aria-pressed="${S.ui.scoreChart === 'line'}">Line</button></div></div><span class="muted small">Dashed lines mark the pass threshold (${st.passThreshold}) and incentive score (${st.incentiveScore})</span></figcaption><div class="chart-box"><canvas id="chScore" role="img" aria-label="Bar chart of the overall performance score by month"></canvas></div></figure>
      <figure class="card chart-card"><figcaption><h2>Fee paid and abatement by month</h2><span class="muted small">Monthly performance fee ${money(st.monthlyFee)}</span></figcaption><div class="chart-box"><canvas id="chFee" role="img" aria-label="Stacked bar chart of fee paid and abatement by month"></canvas></div></figure>
    </div>
    ${ytd ? `<div class="card"><div class="flex-between"><h2>KPI results · year to date</h2><span class="muted small">${esc(T.span)} · average of each month's result</span></div>${barsYtd}<details class="more"><summary>Show the full table</summary><div class="tablebox"><table class="t kt">
      <thead><tr>${th('KPI', 'Code')}${th('Name', 'Key performance indicator')}${th('Avg weight', 'Over the months reported')}${th('YTD result', 'Average of monthly results')}${th('Status', 'Against the KPI pass mark')}${th('Months scored', 'Of months reported')}${th('Events', 'Scored this year')}${th('Deductions', 'Confirmed points, all months')}${th('Months below', 'Below the pass mark')}${th('Event fails', 'Failed standards')}</tr></thead>
      <tbody>${kRowsYtd}</tbody></table></div></details></div>` : `<div class="card"><div class="flex-between"><h2>KPI results · ${esc(m.month)}</h2><span class="muted small">Result = mean event score less capped monthly deductions</span></div>${barsMonth}<details class="more"><summary>Show the full table</summary><div class="tablebox"><table class="t kt">
      <thead><tr>${th('KPI', 'Code')}${th('Name', 'Key performance indicator')}${th('Weight this month', 'Share of the overall score')}${th('Result', 'Out of 100')}${th('Status', 'Against the KPI pass mark')}${th('Event score', 'Average of the month\'s events')}${th('Deductions', 'Confirmed points taken off')}${th('Year avg', 'Months reported so far')}${th('Months below', 'Below the pass mark this year')}${th('Event fails', 'Failed standards this year')}</tr></thead>
      <tbody>${kRows}</tbody></table></div></details></div>`}
    <div class="card"><h2>KPI results by month</h2><p class="muted small">Orange below the pass threshold, teal towards 100. Blank = not reported or not assessed; – = not scored that month (0% weight). The month shown is in bold. Hover over a cell for details.</p><div class="tablebox">${heat}</div></div>
    <div class="grid">
      <div class="card"><h2>Event failures · ${ytd ? 'year to date' : esc(m.month)}</h2>${fails ? `<div class="tablebox"><table class="t tl"><thead><tr><th>Date</th><th>Event</th><th>Standard</th><th>Note</th></tr></thead><tbody>${fails}</tbody></table></div>` : `<p class="muted small">No failed event standards ${ytd ? 'this year' : 'this month'}.</p>`}</div>
      <div class="card"><h2>Monthly deductions · ${ytd ? 'year to date' : esc(m.month)}</h2>${deds ? `<div class="tablebox"><table class="t tl"><thead><tr><th>Standard</th><th class="num">Count</th><th class="num">Points</th><th>Note</th></tr></thead><tbody>${deds}</tbody></table></div>` : `<p class="muted small">No deductions logged ${ytd ? 'this year' : 'this month'}.</p>`}</div>
    </div>
    <div class="grid">
      <div class="card"><h2>Escalation and incentive (Part F)</h2>${partF}<details class="more"><summary>Show the full table</summary><table class="t"><tbody>
        <tr><td>Months below threshold</td><td class="num"><b>${Y.monthsBelow}</b></td></tr>
        <tr><td>Three months below in any rolling six?</td><td class="num">${yesNo(Y.threeInSix)}</td></tr>
        <tr><td>Six months below in any twelve?</td><td class="num">${yesNo(Y.sixInTwelve)}</td></tr>
        <tr><td>Months with a critical failure</td><td class="num"><b>${Y.criticalMonths}</b></td></tr>
        <tr><td>Months with a rectification plan required</td><td class="num"><b>${Y.rectMonths}</b></td></tr>
        <tr><td>Months at or above ${st.incentiveScore}</td><td class="num"><b>${Y.atIncentive}</b></td></tr>
        <tr><td>Incentive pool released?</td><td class="num">${Y.incentive ? '<span class="status s-pass">Yes</span>' : '<span class="status s-na">No</span>'}</td></tr></tbody></table></details></div>
      <div class="card"><h2>Fee and bands, months reported</h2>${waterfall}<details class="more"><summary>Show the full table</summary><table class="t"><tbody>
        <tr><td>Performance fee for months reported</td><td class="num">${money(Y.feeTotal)}</td></tr>
        <tr><td>Fee paid after abatement</td><td class="num">${money(Y.feePaid)}</td></tr>
        <tr><td>Abatements withheld (pool value if released)</td><td class="num">${money(Y.abatement)}</td></tr>
        <tr><td>Band extra payments to contractor</td><td class="num">${money(bandsTot.extra)}</td></tr>
        <tr><td>Band credits to Principal</td><td class="num">${money(bandsTot.credit)}</td></tr>
        <tr><td><b>Total paid to contractor</b></td><td class="num"><b>${money(Y.feePaid + bandsTot.extra - bandsTot.credit)}</b></td></tr></tbody></table></details>
        <p class="muted small">Bands are reconciled once a year (<a href="#bands">Bands</a>).</p></div>
    </div>
    ${S.sample ? `<div class="card no-print flex-between" style="background:var(--warn-soft);border-color:var(--warn-soft)"><div><b>Finished looking at the sample?</b><div class="small">Remove the ${esc(SAMPLE.contractor)} sample results to start recording real assessments. Settings and weightings are kept.</div></div><button class="btn danger" data-act="clearSample">Remove sample data</button></div>` : ''}`;
  }

  /* ---------- charts ---------- */
  let charts = [];
  function destroyCharts() { charts.forEach(c => c.destroy()); charts = []; }
  function palette(forceLight) {
    const dark = !forceLight && matchMedia('(prefers-color-scheme: dark)').matches;
    return dark ? { main: '#6cc4b8', bad: '#ec8a78', soft: '#2c5a55', ink: '#e3eceb', muted: '#97a8a5', grid: '#2c3a38', surface: '#18211f', ref: '#97a8a5', inc: '#e0b061' }
                : { main: '#1c6a64', bad: '#b3412f', soft: '#9dcec6', ink: '#172422', muted: '#5a6866', grid: '#e3eae9', surface: '#ffffff', ref: '#5a6866', inc: '#8a5a12' };
  }
  function drawCharts(target, forceLight) {
    if (!window.Chart) return [];
    const cv = target || { score: $('#chScore'), fee: $('#chFee') };
    const c = cfg(), Y = C.year(c, ydv(), months()), P = palette(forceLight), st = c.settings;
    const X = forceLight ? { animation: false, devicePixelRatio: 3, responsive: false } : {};
    Chart.defaults.font.family = '"Source Sans 3", "Segoe UI", system-ui, sans-serif'; Chart.defaults.color = P.muted;
    const labels = Y.months.map(m => m.month.replace('-20', ' '));
    const scaleX = { grid: { display: false }, border: { color: P.grid }, ticks: { color: P.muted } };
    const tip = { backgroundColor: P.ink, titleColor: P.surface, bodyColor: P.surface, padding: 10, cornerRadius: 6, boxPadding: 4 };
    const legend = { position: 'bottom', labels: { usePointStyle: true, pointStyle: 'rectRounded', boxWidth: 10, boxHeight: 10, color: P.ink, padding: 14 } };
    const ref = (v, txt, col) => ({ type: 'line', label: txt, data: labels.map(() => v), borderColor: col, borderWidth: 1.5, borderDash: [5, 4], pointRadius: 0, pointHoverRadius: 0, isRef: true });
    const made = [];
    const asLine = !target && S.ui.scoreChart === 'line';
    const sv = Y.months.map(m => m.overall == null ? null : +m.overall.toFixed(1)), lo = Math.min(...sv.filter(v => v != null), st.passThreshold);
    const yMin = asLine ? Math.max(0, Math.floor((lo - 10) / 10) * 10) : 0;
    const mainSet = asLine
      ? { type: 'line', label: 'Overall score', data: sv, borderColor: P.main, borderWidth: 2, tension: 0, spanGaps: false,
          pointRadius: 5, pointHoverRadius: 7, pointBackgroundColor: Y.months.map(m => m.below ? P.bad : P.main), pointBorderColor: P.surface, pointBorderWidth: 2 }
      : { label: 'Overall score', data: sv, backgroundColor: Y.months.map(m => m.below ? P.bad : P.main), borderRadius: 4, maxBarThickness: 34 };
    made.push(new Chart(cv.score, { type: 'bar',
      data: { labels, datasets: [mainSet,
        ref(st.passThreshold, `Pass ${st.passThreshold}`, P.ref), ref(st.incentiveScore, `Incentive ${st.incentiveScore}`, P.inc)] },
      options: { ...X, maintainAspectRatio: false, scales: { x: scaleX, y: { min: yMin, max: 100, ticks: { stepSize: asLine ? 10 : 20, color: P.muted }, grid: { color: P.grid }, border: { display: false } } },
        plugins: { legend: { ...legend, labels: { ...legend.labels, generateLabels: ch => Chart.defaults.plugins.legend.labels.generateLabels(ch).map((l, i) => i === 0 ? { ...l, fillStyle: P.main, strokeStyle: P.main } : l) } }, tooltip: { ...tip, filter: i => !i.dataset.isRef, callbacks: { label: x => ` Overall score: ${x.parsed.y == null ? 'not reported' : x.parsed.y.toFixed(1)}` } } } } }));
    made.push(new Chart(cv.fee, { type: 'bar',
      data: { labels, datasets: [
        { label: 'Fee paid', data: Y.months.map(m => m.feePaid == null ? null : Math.round(m.feePaid)), backgroundColor: P.soft, borderColor: P.surface, borderWidth: { top: 2 }, borderSkipped: 'bottom', maxBarThickness: 34 },
        { label: 'Abatement', data: Y.months.map(m => m.abatement == null ? null : Math.round(m.abatement)), backgroundColor: P.bad, borderRadius: { topLeft: 4, topRight: 4 }, borderSkipped: 'bottom', maxBarThickness: 34 }] },
      options: { ...X, maintainAspectRatio: false, scales: { x: { ...scaleX, stacked: true }, y: { stacked: true, min: 0, ticks: { color: P.muted, callback: v => '$' + (v / 1000) + 'k' }, grid: { color: P.grid }, border: { display: false } } },
        plugins: { legend, tooltip: { ...tip, callbacks: { label: x => ` ${x.dataset.label}: ${money(x.parsed.y)}` } } } } }));
    return made;
  }

  /* ---------- events ---------- */
  function vEvents() {
    const c = cfg(), d = ydv(), evs = (d.events || []).slice().sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    let ev = evs.find(e => e.id === S.ui.event);
    const evKpis = M.kpis.filter(k => C.eventKpi(k.id));
    const evTipKpi = (e, k) => {
      const head = `${esc(k.id)} ${esc(k.name)}`, sub = `${esc(e.name || 'Untitled event')} · ${esc(e.date || '')}`;
      if (k.id === 'KPI-V' && !e.firstAfterRenovation) return tipCard(head, sub, [], 'Scored only at the first event after renovation.');
      const res = e.results || {}, stds = M.standards.filter(x => x.kpi === k.id && x.event);
      const by = t => stds.filter(x => (res[x.ref] || {}).r === t), fails = by('fail'), nas = by('na'), passes = by('pass');
      const open = stds.length - fails.length - nas.length - passes.length, v = C.eventScore(c, e, k.id), pass = c.pass[k.id];
      if (v == null) return tipCard(head, sub, [['Standards', stds.length + ' all N/A']], 'Not scored at this event, so it is left out of the month\'s average.');
      return tipCard(head, sub, [
        ['Event score', `<b>${v}</b> <span class="status ${v < pass ? 's-below' : 's-pass'}">${v < pass ? 'Below ' + pass : 'Pass'}</span>`],
        ['Standards', `${stds.length}: ${passes.length} pass, ${fails.length} fail${nas.length ? ', ' + nas.length + ' N/A' : ''}${open ? ', ' + open + ' not checked' : ''}`]],
        (fails.length ? `Each failed standard takes ${c.settings.eventPoints} points:` + tipList(fails.map(x => `<li><span class="tip-refs">${esc(x.ref)}</span> ${esc(x.name)}${(res[x.ref] || {}).note ? ` <i>(${esc(res[x.ref].note)})</i>` : ''}${x.critical ? ' <b class="crit">CRITICAL</b>' : ''}</li>`)) : '')
        + (open ? `<div>${open} not checked yet (not counted as fails).</div>` : ''));
    };
    const evTipResult = e => {
      const res = e.results || {}, all = M.standards.filter(x => x.event && (x.kpi !== 'KPI-V' || e.firstAfterRenovation)), get = t => all.filter(x => (res[x.ref] || {}).r === t);
      const fails = get('fail'), nas = get('na');
      return tipCard(esc(e.name || 'Untitled event'), `${esc(e.date || '')}${e.tier ? ' · Tier ' + esc(e.tier) : ''}`, [
        ['Failed', fails.length], ['N/A', nas.length], ['Not checked', all.length - fails.length - nas.length - get('pass').length]],
        fails.length ? 'Failed standards:' + tipList(fails.map(x => `<li><span class="tip-refs">${esc(x.ref)}</span> ${esc(x.name)}${(res[x.ref] || {}).note ? ` <i>(${esc(res[x.ref].note)})</i>` : ''}${x.critical ? ' <b class="crit">CRITICAL</b>' : ''}</li>`)) : 'Every checked standard passed.');
    };
    const list = evs.map(e => { const nf = Object.values(e.results || {}).filter(r => r.r === 'fail').length, nna = Object.values(e.results || {}).filter(r => r.r === 'na').length;
      const ok = months().includes(e.month);
      return `<tr class="${e.id === S.ui.event ? 'ev-sel' : ''}"><td style="white-space:nowrap">${esc(e.date)}</td><td><a href="#events" data-event="${e.id}" title="Open the scorecard to mark or change results"><b>${esc(e.name || 'Untitled event')}</b></a>${vBadge(e)}${e.firstAfterRenovation ? ' <span class="chip">First after renovation</span>' : ''}${ok ? '' : ' <span class="warn-note">Date outside this contract year</span>'}</td>
        <td>${esc(e.tier ? 'Tier ' + e.tier : '')}</td><td class="num" data-tip="${evTipResult(e)}">${nf ? `<span class="status s-fail">${nf} fail${nf > 1 ? 's' : ''}</span>` : '<span class="status s-pass">All pass</span>'}${nna ? `<div class="small muted">${nna} N/A</div>` : ''}</td>
        ${evKpis.map(k => { const v = C.eventScore(c, e, k.id); return `<td class="num h" style="${heatColour(v, c.pass[k.id])}" data-tip="${evTipKpi(e, k)}">${v == null ? '' : v}</td>`; }).join('')}</tr>`; }).join('');
    let detail = '';
    if (ev) {
      const groups = evKpis.map(k => {
        const stds = M.standards.filter(s => s.kpi === k.id && s.event);
        const off = k.id === 'KPI-V' && !ev.firstAfterRenovation;
        const sc = C.eventScore(c, ev, k.id);
        return `<div class="card"><div class="flex-between"><h3><span class="pill-k">${k.id}</span> ${esc(k.name)}</h3>
          <span>${off ? '<span class="status s-na">Scored only at the first event after renovation</span>' : (sc == null ? '<span class="status s-na">All N/A: not scored at this event</span>' : `Event score <b>${sc}</b>`)}</span></div>
          ${off ? '' : stds.map(s => { const r = (ev.results || {})[s.ref] || {};
            return `<div class="std-row" data-ref="${s.ref}"><span class="pill-k">${s.ref}</span>
              <div><b>${esc(s.name)}</b>${s.critical ? ' <span class="crit">CRITICAL</span>' : ''}<div class="small muted">${esc(s.target || '')}</div>
                <details><summary>How it is measured</summary><dl class="info"><dt>Applies</dt><dd>${esc(s.applies || '')}</dd><dt>Measurement</dt><dd>${esc(s.measure || '')}</dd><dt>Measured by</dt><dd>${esc(s.by || '')}</dd><dt>KPI link</dt><dd>${esc(s.link)}</dd></dl></details></div>
              <div class="pf"><button class="p" data-pf="pass" aria-pressed="${r.r === 'pass'}">Pass</button><button class="f" data-pf="fail" aria-pressed="${r.r === 'fail'}">Fail</button><button class="na" data-pf="na" aria-pressed="${r.r === 'na'}" title="Not applicable at this event: left out of the score">N/A</button><button class="un" data-pf="" ${r.r ? '' : 'disabled'} title="Remove the result: back to not checked">Unmark</button></div>
              ${r.r === 'fail' ? `<input class="note" type="text" data-evnote placeholder="Reading or observation, photo reference" value="${esc(r.note || '')}">` : r.r === 'na' ? `<input class="note" type="text" data-evnote placeholder="Why it does not apply at this event (agreed with the Principal's Representative)" value="${esc(r.note || '')}">` : ''}</div>`; }).join('')}</div>`; }).join('');
      const checked = Object.keys(ev.results || {}).length, total = M.standards.filter(s => s.event && (s.kpi !== 'KPI-V' || ev.firstAfterRenovation)).length;
      detail = `
      <div class="card sticky-bar" id="scorecard"><div class="flex-between"><div><div class="label">Readiness sign-off scorecard</div><h2>${esc(ev.name || 'Untitled event')}</h2></div>
        <div class="row"><a href="#events" class="btn" data-act="toList">Back to event list</a><span class="muted small">${checked} of ${total} standards checked${Object.values(ev.results || {}).filter(r => r.r === 'na').length ? ` (${Object.values(ev.results || {}).filter(r => r.r === 'na').length} N/A)` : ''}</span><button class="btn" data-act="allPass">Mark unchecked as pass</button><button class="btn danger" data-act="delEvent">Delete event</button></div></div></div>
      <div class="card kv">
        <label class="field">Event date<input type="date" data-ev="date" value="${esc(ev.date || '')}"></label>
        <label class="field">Venue<select data-ev="venue">${VENUES.map(v => `<option value="${v.id}" ${v.id === vOf(ev) ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}</select></label>
        <label class="field">Event and code<input type="text" data-ev="name" value="${esc(ev.name || '')}" placeholder="e.g. NRL round 12"></label>
        <label class="field">Tier<select data-ev="tier"><option value="">–</option><option ${ev.tier === 'A' ? 'selected' : ''} value="A">Tier A: internationals, finals, marquee</option><option ${ev.tier === 'B' ? 'selected' : ''} value="B">Tier B: regular season</option></select></label>
        <label class="field">Signed off by<input type="text" data-ev="signedBy" value="${esc(ev.signedBy || '')}"></label>
        <label class="row small"><input type="checkbox" data-ev="firstAfterRenovation" ${ev.firstAfterRenovation ? 'checked' : ''}> First event after renovation (scores KPI-V)</label>
        <div class="small muted">Month: <b>${esc(ev.month || '–')}</b>. A standard fixed before kick-off still records the fail.</div></div>
      ${groups}`;
    }
    return `
    <div class="head"><div><div class="label">${esc(S.ui.contractor)} · ${esc(yearObj().name)}</div><h1>Events and readiness sign-off</h1></div>
      <div class="row"><button class="btn primary" data-act="addEvent">Add event</button></div></div>
    ${howTo('events', 'This page is where you <b>enter</b> the joint readiness sign-off for each event. Each KPI\'s event score feeds the <a href="#deductions">Monthly</a> results and the <a href="#dashboard">Dashboard</a>.', [
      ['Add the event', 'Click <b>Add event</b>, then enter the date, the event name and code, the tier and who signed it off. Tick First event after renovation when it applies (it scores KPI-V).'],
      ['Mark each standard', 'In the scorecard, click Pass, Fail or N/A for every standard. A Fail needs the reading or observation; an N/A needs the reason agreed with the Principal\'s Representative. <b>Mark unchecked as pass</b> fills in the rest.'],
      ['Change a result', 'Click an event name in the list to open its scorecard. Change any result, or click Unmark to set it back to not checked.'],
      ['Check the scores', `The list shows each KPI's event score: 100 less ${c.settings.eventPoints} per failed standard. Orange is below the KPI's pass mark.`]])}
    <div class="card"><div class="flex-between"><h2>Event list</h2><button class="btn primary" data-act="addEvent">Add event</button></div><p class="muted small">Each KPI with event-scored standards starts at 100 at every event and loses ${c.settings.eventPoints} points for each failed standard. Click an event name to open its scorecard below the list, where you mark or change each standard. Each KPI column shows that KPI's event score out of 100: 100 means every standard passed; orange means the score is below the KPI's pass mark. Hover over a heading for the full KPI name.</p>
      <div class="tablebox"><table class="t"><thead><tr>${th('Date', 'Event day')}${th('Event', 'Click to open the scorecard')}${th('Tier', 'Event tier')}${th('Result', 'Failed standards')}${evKpis.map(kth).join('')}</tr></thead>
      <tbody>${list || `<tr><td colspan="99" class="muted">No events yet. Click Add event to record one.</td></tr>`}</tbody></table></div></div>
    ${detail}`;
  }

  /* ---------- monthly deductions and relief ---------- */
  function vDeductions() {
    const c = cfg(), d = ydv(), mo = S.ui.month, Mx = C.month(c, d, months(), mo);
    const rows = (d.deductions || []).map((x, i) => ({ x, i })).filter(o => o.x.month === mo);
    const kWith = M.kpis.filter(k => M.standards.some(s => s.kpi === k.id && s.cat));
    const kOpts = cur => kWith.map(k => `<option value="${k.id}" ${k.id === cur ? 'selected' : ''}>${k.id} ${esc(k.name)}</option>`).join('') + `<option value="Report only" ${cur === 'Report only' ? 'selected' : ''}>Usage Cameras (report only, not scored)</option>`;
    const sOpts = (kp, cur) => M.standards.filter(s => s.kpi === kp && (kp === 'Report only' || s.cat)).map(s => `<option value="${s.ref}" ${s.ref === cur ? 'selected' : ''}>${s.ref} ${esc(s.name)}${kp === 'Report only' ? (s.critical ? ' (critical)' : '') : ` (cat ${s.cat}, ${C.points(c, s.ref)} pts)`}</option>`).join('');
    const dRows = rows.map(({ x }) => { const s = C.STD[x.ref] || {};
      return `<tr data-did="${x.id}"><td style="min-width:260px"><select data-d="kpi" aria-label="KPI" class="ded-kpi">${kOpts(s.kpi || '')}</select><select data-d="ref" aria-label="Standard">${sOpts(s.kpi || '', x.ref)}</select><select data-d="venue" aria-label="Venue" class="ded-venue">${VENUES.map(v => `<option value="${v.id}" ${v.id === vOf(x) ? 'selected' : ''}>${esc(v.short)}</option>`).join('')}</select><div class="small muted">${esc(s.link || '')}${s.critical ? ' · <span class="crit">CRITICAL</span>' : ''}</div></td>
        <td><input type="number" min="0" step="1" data-d="count" value="${esc(x.count)}" style="max-width:80px"></td>
        <td><label class="row small"><input type="checkbox" data-d="confirmed" ${x.confirmed ? 'checked' : ''}> Confirmed</label></td>
        <td class="num">${x.confirmed ? (Number(x.count) || 0) * C.points(c, x.ref) : '–'}</td>
        <td style="min-width:220px"><input type="text" data-d="note" value="${esc(x.note || '')}" style="width:100%"></td>
        <td><button class="btn danger" data-act="delDed">Remove</button></td></tr>`; }).join('');
    const kRows = M.kpis.map(k => { const r = Mx.kpi[k.id], na = ((d.notAssessed || {})[mo] || {})[k.id];
      const naS = typeof na === 'string' ? na : '', naSel = RELIEF.includes(naS) ? naS : naS ? 'Other' : '', naTxt = naSel === 'Other' ? naS.replace(/^Other(: )?/, '') : '';
      return `<tr><td><span class="pill-k">${k.id}</span> ${esc(k.name)}</td><td class="num">${r.events}</td><td class="num">${f1(r.mean)}</td><td class="num">${r.ded ? '−' + r.ded : 0}</td>
        <td class="num"><b>${f1(r.result)}</b></td><td>${statusOf(r, c.pass[k.id], k, Mx)}</td>
        <td><label class="row small"><input type="checkbox" data-na="${k.id}" ${na != null ? 'checked' : ''}> Not assessed</label>${na != null ? `<select data-narsel="${k.id}" aria-label="Relief reason (Part F)" style="width:100%;margin-top:4px"><option value="">Choose the relief reason</option>${RELIEF.map(x => `<option ${x === naSel ? 'selected' : ''}>${esc(x)}</option>`).join('')}<option value="Other" ${naSel === 'Other' ? 'selected' : ''}>Other (describe)</option></select>${naSel === 'Other' ? `<input type="text" data-nareason="${k.id}" value="${esc(naTxt)}" placeholder="Describe the reason" style="width:100%;margin-top:4px">` : ''}` : ''}</td></tr>`; }).join('');
    // Year to date: every month from the start of the contract year to the month chosen
    const ms = months(), upto = ms.slice(0, ms.indexOf(mo) + 1), Ys = upto.map(m2 => C.month(c, d, ms, m2));
    const all = (d.deductions || []).filter(x => upto.includes(x.month));
    const ptsOf = x => x.confirmed ? (Number(x.count) || 0) * C.points(c, x.ref) : 0;
    const sumRows = Ys.map(X => { const xs = all.filter(x => x.month === X.month), conf = xs.filter(x => x.confirmed);
      const capped = M.kpis.reduce((a, k) => a + (X.kpi[k.id].ded || 0), 0), raw = conf.reduce((a, x) => a + ptsOf(x), 0);
      const cat = t => conf.filter(x => (C.STD[x.ref] || {}).cat === t).reduce((a, x) => a + (Number(x.count) || 0), 0);
      const kp = [...new Set(conf.filter(x => ptsOf(x) > 0).map(x => (C.STD[x.ref] || {}).kpi).filter(Boolean))];
      return { X, n: xs.length, conf: conf.length, open: xs.length - conf.length, capped, raw, b: cat('B'), dd: cat('D'), g: cat('G'), kp }; });
    const tot = sumRows.reduce((a, r) => { ['n', 'conf', 'open', 'capped', 'raw', 'b', 'dd', 'g'].forEach(f => a[f] += r[f]); return a; }, { n: 0, conf: 0, open: 0, capped: 0, raw: 0, b: 0, dd: 0, g: 0 });
    const repd = sumRows.filter(r => r.X.reported && r.X.overall != null);
    const sumHtml = sumRows.map(r => `<tr class="${r.X.month === mo ? 'ev-sel' : ''}"><td><button class="linkbtn" data-gomonth="${r.X.month}" title="Show this month">${esc(r.X.month)}</button>${r.X.reported ? '' : ' <span class="small muted">not reported</span>'}</td>
      <td class="num">${r.n || '<span class="muted">0</span>'}</td><td class="num">${r.conf}</td><td class="num">${r.open ? `<span class="warn-note">${r.open}</span>` : 0}</td>
      <td class="num">${r.b}</td><td class="num">${r.dd}</td><td class="num">${r.g}</td>
      <td class="num"><b>${r.capped ? '−' + r.capped : 0}</b>${r.raw > r.capped ? `<div class="small muted">${r.raw} before cap</div>` : ''}</td>
      <td class="txt small">${r.kp.length ? r.kp.map(k => `<span class="pill-k">${esc(k)}</span>`).join(' ') : '<span class="muted">–</span>'}</td>
      <td class="num">${f1(r.X.overall)}</td><td class="num">${r.X.abatement ? money(r.X.abatement) : r.X.reported ? '$0' : '–'}</td></tr>`).join('')
      + `<tr class="sub"><td>Year to date</td><td class="num">${tot.n}</td><td class="num">${tot.conf}</td><td class="num">${tot.open}</td><td class="num">${tot.b}</td><td class="num">${tot.dd}</td><td class="num">${tot.g}</td>
      <td class="num">${tot.capped ? '−' + tot.capped : 0}</td><td></td><td class="num">${repd.length ? f1(repd.reduce((a, r) => a + r.X.overall, 0) / repd.length) : '–'}</td><td class="num">${money(repd.reduce((a, r) => a + (r.X.abatement || 0), 0))}</td></tr>`;
    // All deductions to date, sortable
    const so = S.ui.dedSort || { by: 'month', dir: -1 };
    const key = { month: x => ms.indexOf(x.month), standard: x => x.ref, kpi: x => (C.STD[x.ref] || {}).kpi || '', points: x => ptsOf(x), status: x => x.confirmed ? 1 : 0 }[so.by] || (x => ms.indexOf(x.month));
    const sorted = all.slice().sort((a, b) => { const ka = key(a), kb = key(b); return (ka < kb ? -1 : ka > kb ? 1 : ms.indexOf(a.month) - ms.indexOf(b.month)) * so.dir; });
    const sth = (by, label) => `<th${by === 'points' ? ' class="num"' : ''}><button class="sortbtn" data-dsort="${by}" aria-label="Sort by ${label}">${label} <span aria-hidden="true">${so.by === by ? (so.dir > 0 ? '▲' : '▼') : '↕'}</span></button></th>`;
    const df = S.ui.dedF || {}, dfK = df.kpi || 'all', dfS = df.status || 'all';
    const shown = sorted.filter(x => (dfK === 'all' || (C.STD[x.ref] || {}).kpi === dfK) && (dfS === 'all' || (dfS === 'confirmed') === !!x.confirmed));
    const allHtml = shown.map(x => { const s2 = C.STD[x.ref] || {}; return `<tr><td style="white-space:nowrap"><button class="linkbtn" data-gomonth="${x.month}" title="Show this month">${esc(x.month)}</button></td>
      <td class="txt"><span class="pill-k">${esc(x.ref)}</span> ${esc(s2.name || '')}${s2.critical ? ' <span class="crit">CRITICAL</span>' : ''}</td><td><span class="pill-k">${esc(s2.kpi || '')}</span></td>
      <td>${esc(s2.cat || '')}</td><td class="num">${esc(x.count)}</td><td>${x.confirmed ? '<span class="status s-pass">Confirmed</span>' : '<span class="status s-warn">Not confirmed</span>'}</td>
      <td class="num">${x.confirmed ? ptsOf(x) : '–'}</td><td class="txt small">${esc(x.note || '')}</td></tr>`; }).join('');
    const ytdCard = fold('mon-ytd', `Year to date by month · ${esc(mLabel(upto[0]))} to ${esc(mLabel(mo))}`, `
      <p class="muted small">Deductions logged each month and their effect; click a month to open it. Points are after the ${c.settings.capPerStandard}-point cap per standard. B = breaches (incidents, audits, monthly measured), D = late or incomplete, G = report only.</p>
      <div class="tablebox"><table class="t"><thead><tr>${th('Month')}${th('Logged', 'Rows')}${th('Confirmed', 'By PR')}${th('Not confirmed', 'Do not count')}${th('B', 'Breaches')}${th('D', 'Late or incomplete')}${th('G', 'Report only')}${th('Points', 'Taken off')}${th('KPIs affected')}${th('Overall', 'Score')}${th('Abatement')}</tr></thead><tbody>${sumHtml}</tbody></table></div>
      <details class="more"${S.ui.dedAllOpen ? ' open' : ''} data-dedall><summary>All deductions year to date (${shown.length === all.length ? all.length : shown.length + ' of ' + all.length}), sortable</summary>
      <div class="pick"><label class="field">KPI${pick('data-dedf="kpi"', [['all', 'All KPIs']].concat(M.kpis.map(k => [k.id, k.id + ' ' + k.name]), [['Report only', 'Usage Cameras (report only)']]), dfK)}</label>
        <label class="field">Status${pick('data-dedf="status"', [['all', 'Confirmed and not confirmed'], ['confirmed', 'Confirmed only'], ['open', 'Not confirmed only']], dfS)}</label></div>
      <div class="tablebox"><table class="t tl"><thead><tr>${sth('month', 'Month')}${sth('standard', 'Standard')}${sth('kpi', 'KPI')}<th>Cat</th><th class="num">Count</th>${sth('status', 'Status')}${sth('points', 'Points')}<th>Note</th></tr></thead>
      <tbody>${allHtml || `<tr><td colspan="8" class="muted">${all.length ? 'No deductions match these filters.' : 'No deductions logged this year so far.'}</td></tr>`}</tbody></table></div></details>`, false, 'id="dedYtd"');
    return `
    <div class="head"><div><div class="label">${esc(S.ui.contractor)} · ${esc(mo)}</div><h1>Monthly deductions and relief</h1></div><div class="row no-print"><a class="btn" href="#deductions" data-goytd="1">Year to date by month</a><button class="btn" data-act="foldAll">Open all</button><button class="btn" data-act="foldNone">Close all</button></div></div>
    <div class="card sticky-bar"><div class="row" style="gap:22px">
      <div><div class="label">Overall score</div><div class="big" style="font-size:1.8rem">${f1(Mx.overall)}</div></div>
      <div><div class="label">Fee paid</div><div><b>${Mx.feePct == null ? '–' : pc(Mx.feePct)}</b> · abatement ${money(Mx.abatement)}</div></div>
      <div>${Mx.rectification ? '<span class="status s-below">Rectification plan required</span>' : ''}${!Mx.reported ? `<span class="status s-na">${d.lastReported === 'none' ? 'No months reported yet' : `After the last month reported (${esc(d.lastReported)})`}; change it in Setup</span>` : ''}</div></div></div>
    ${howTo('monthly', `This page is where you <b>enter</b> everything for ${esc(mo)} that is not scored at an event. Event results are entered on the <a href="#events">Events</a> tab, and the full monthly report is on the <a href="#dashboard">Dashboard</a>.`, [
      ['Log deductions', 'Click <b>Add deduction</b> in Step 1. Choose the KPI, then the standard, enter the count and a note, then tick Confirmed once the Principal\'s Representative agrees; only confirmed rows count.'],
      ['Record any relief', 'In KPI results, tick Not assessed for a KPI covered by Part F relief (for example a field closed by TAU or a declared extreme weather event) and choose the reason from the list. Its weight moves to the other KPIs.'],
      ['Check the results', 'The KPI results table and the bar above update as you go: each KPI\'s mean event score less deductions, the overall score, the fee paid and whether a rectification plan is needed.'],
      ['Report', 'Go to the Dashboard to review the month and save the PDF report.']])}
    ${fold('mon-ded', `Step 1 · Deductions logged · ${esc(mLabel(mo))} (${rows.length})`, `<div class="flex-between"><p class="muted small" style="flex:1 1 420px">One row per confirmed incident, audit breach, late or incomplete item, or monthly measured standard outside tolerance. Pick the KPI, then the standard. Only rows confirmed by the Principal's Representative count. Each standard is capped at ${c.settings.capPerStandard} points a month.</p><button class="btn primary" data-act="addDed">Add deduction</button></div>
      <div class="tablebox"><table class="t"><thead><tr><th>KPI and standard</th><th>Count</th><th>Confirmed by PR</th><th class="num">Points</th><th>Note</th><th></th></tr></thead>
      <tbody>${dRows || '<tr><td colspan="6" class="muted">No deductions this month. Click Add deduction to log one.</td></tr>'}</tbody></table></div>`, true)}
    ${ytdCard}
    ${fold('mon-kpi', `Steps 2 and 3 · KPI results and relief · ${esc(mLabel(mo))}`, `<p class="muted small">Tick Not assessed for Part F relief and choose the reason (for example a field closed by TAU, a declared extreme weather event, or a failed TAU asset). That KPI's weight is reallocated to the KPIs assessed. A month with no event starts at ${c.settings.noEventScore}. A KPI with 0% weight this month (Setup, monthly weightings) shows Not scored this month.</p>
      <div class="tablebox"><table class="t"><thead><tr>${th('KPI', 'Key performance indicator')}${th('Events', 'Scored this month')}${th('Mean event score', 'Average of the event scores, out of 100')}${th('Deductions', 'Confirmed points taken off (capped)')}${th('Result', 'Mean event score less deductions')}${th('Status', 'Result against the KPI pass mark')}${th('Relief', 'Part F: tick if not assessed')}</tr></thead><tbody>${kRows}</tbody></table></div>`, true)}`;
  }

  /* ---------- bands ---------- */
  function vBands() {
    const c = cfg(), d = yd(), vn = venue(), all = vn === 'all'; d.bands = d.bands || {};
    let tot = { lump: 0, extra: 0, credit: 0, net: 0 };
    const inp = (b, f, w = 90) => `<input type="number" data-band="${bandKey(vn, b.id)}" data-bf="${f}" value="${esc(bandOf(d, vn, b.id)[f] ?? '')}" style="max-width:${w}px">`;
    const bname = b => `<td><b>${esc(b.ts)}</b><div class="small muted">${esc(b.band)} · ${esc(b.item)} · ${esc(b.unit)}</div></td>`;
    const st = r => `<span class="status ${r.status === 'Within band' ? 's-pass' : r.status === 'Not entered' ? 's-na' : 's-warn'}">${r.status}</span>`;
    const rows = all ? M.bands.map(b => { let net = 0, lump = 0;
      const cells = VENUES.map(x => { const r = C.band(c, bandOf(d, x.id, b.id)); net += r.net; lump += r.lump || 0; return `<td>${st(r)}<div class="small muted">${money(r.net)}</div></td>`; }).join('');
      return `<tr>${bname(b)}<td class="num">${money(lump)}</td>${cells}<td class="num"><b>${money(net)}</b></td></tr>`; }).join('')
      : M.bands.map(b => { const v = bandOf(d, vn, b.id), r = C.band(c, v);
      tot.lump += r.lump || 0; tot.extra += r.extra; tot.credit += r.credit; tot.net += r.net;
      return `<tr>${bname(b)}
        <td>${inp(b, 'lump', 110)}</td><td>${inp(b, 'min', 70)}</td><td>${inp(b, 'max', 70)}</td><td>${inp(b, 'rate')}</td><td>${inp(b, 'credit')}</td><td>${inp(b, 'logged', 70)}</td><td>${inp(b, 'principal', 70)}</td>
        <td><input type="checkbox" data-band="${bandKey(vn, b.id)}" data-bf="allMet" ${v.allMet ? 'checked' : ''} aria-label="All standards met"></td>
        <td>${st(r)}</td>
        <td class="num">${money(r.extra)}</td><td class="num">${money(r.credit)}</td><td class="num"><b>${money(r.net)}</b></td></tr>`; }).join('');
    const A = bandSum(c, d);
    const table = all
      ? `<table class="t"><thead><tr><th>Band</th><th class="num">Lump sum</th>${VENUES.map(x => `<th>${esc(x.short)}</th>`).join('')}<th class="num">Net</th></tr></thead>
      <tbody>${rows}<tr class="sub"><td>Total</td><td class="num">${money(A.lump)}</td>${VENUES.map(x => `<td class="num">${money(bandSum(c, d, [x.id]).net)}</td>`).join('')}<td class="num">${money(A.net)}</td></tr></tbody></table>`
      : `<table class="t"><thead><tr><th>Band</th><th>Lump sum</th><th>Min</th><th>Max</th><th>Rate above max</th><th>Credit below min</th><th>Logged</th><th>TAU-caused</th><th>All met</th><th>Status</th><th class="num">Extra</th><th class="num">Credit</th><th class="num">Net</th></tr></thead>
      <tbody>${rows}<tr class="sub"><td>Total</td><td class="num">${money(tot.lump)}</td><td colspan="8"></td><td class="num">${money(tot.extra)}</td><td class="num">${money(tot.credit)}</td><td class="num">${money(tot.net)}</td></tr></tbody></table>`;
    return `
    <div class="head"><div><div class="label">${esc(all ? 'All venues' : vName(vn))} · ${esc(S.ui.contractor)} · ${esc(yearObj().name)}</div><h1>Annual band reconciliation (Part E)</h1></div></div>
    ${howTo('bands', 'This page is where you <b>enter</b> the annual band reconciliation for each tendered band line (Part E). Bands are declared and reconciled venue by venue: pick a venue in the top bar to enter its bands, or All venues to see the result for each venue. The totals for all venues feed the fee and band totals on the <a href="#dashboard">Dashboard</a>.', [
      ['Enter the tendered band', 'At the start of the contract, pick the venue and enter each line\'s lump sum, minimum and maximum quantity, rate above the maximum and credit below the minimum, from the contractor\'s price schedule.'],
      ['Enter the year\'s quantities', 'At year end, enter the quantity logged for the year and the units above the maximum that TAU caused (for example extra events or changeovers TAU asked for).'],
      ['Tick All met', `Tick All met when every standard for that service was met at that venue for the year. It reduces any credit below the minimum to ${pc(c.settings.creditShare)}.`],
      ['Check the result', 'Status shows whether the line is within band, above or below. Extra, Credit and Net show what is paid or credited; the totals are at the bottom.']])}
    <div class="card small"><p>Enter the tendered band and rates for each line, the quantity logged for the year and the units above the maximum that TAU caused. Payable units are the lesser of units above the maximum and TAU-caused units; growth, weather or contractor-driven units above the maximum earn no payment. Units below the minimum earn a credit, reduced to ${pc(c.settings.creditShare)} where every standard in that service area was met at that venue all year. A shortfall at one venue is not set off against an excess at another. Renovation has no band and is reconciled against the approved programme and budget.</p></div>
    ${all ? '<div class="card fin-allnote small">Showing all venues. <b>Pick a venue in the top bar to enter or edit its bands.</b></div>' : ''}
    <div class="card"><div class="tablebox">${table}</div></div>`;
  }

  /* ---------- model ---------- */
  function vModel() {
    const c = cfg(), q = (S.ui.q || '').toLowerCase(), ct = S.ui.kcat || 'all';
    let f = S.ui.kfilter || 'all', ty = S.ui.ktype || 'all';
    if (f === 'event' || f === 'critical') { ty = f; f = 'all'; }
    const list = M.standards.filter(s => (f === 'all' || s.kpi === f) && (ty === 'all' || (ty === 'critical' && s.critical) || (ty === 'event' && s.event)) && (ct === 'all' || (ct === 'A' ? s.event : s.cat === ct)) && (!q || (s.ref + ' ' + s.name + ' ' + (s.target || '')).toLowerCase().includes(q)));
    const wTot = M.kpis.reduce((a, k) => a + wAt(c, k.id), 0), wv = wView();
    const filtered = f !== 'all' || ty !== 'all' || ct !== 'all' || q;
    return `
    <div class="head"><div><div class="label">${esc(M.version)}</div><h1>Model reference</h1></div>${foldBtns}</div>
    ${fold('mod-kpi', 'KPI scorecard (Part B)', `<div class="pick">${wPick()}</div><div class="tablebox"><table class="t kt"><thead><tr><th>KPI</th><th>Name</th><th>TS section</th><th class="num">Standards</th><th class="num">Event-scored</th><th class="num">${wv === 'avg' ? 'Avg weight' : 'Weight ' + esc(mLabel(wv))}</th><th class="num">Pass</th></tr></thead><tbody>
      ${M.kpis.map(k => `<tr><td><span class="pill-k">${k.id}</span></td><td>${esc(k.name)}</td><td>${String(k.ts).split(/,\s*/).map(n => `<a href="#spec" data-specsec="${esc(n)}" title="Open Technical Specification section ${esc(n)}">TS ${esc(n)}</a>`).join(', ')} ${esc(k.service)}</td><td class="num">${M.standards.filter(s => s.kpi === k.id).length}</td><td class="num">${M.standards.filter(s => s.kpi === k.id && s.event).length}</td><td class="num">${wAt(c, k.id) ? pc(wAt(c, k.id)) : '<span class="muted">Not scored</span>'}</td><td class="num">${c.pass[k.id]}</td></tr>`).join('')}
      <tr class="sub"><td colspan="5">Total</td><td class="num">${pc(wTot)}</td><td></td></tr></tbody></table></div>`, true)}
    <div class="grid">
      ${fold('mod-scoring', 'Scoring (Part C)', `<table class="t"><thead><tr><th>Cat.</th><th>Category</th><th class="num">Points</th></tr></thead><tbody>
        ${Object.entries(M.categories).sort().map(([k, v]) => `<tr><td><b>${k}</b></td><td class="txt">${esc(v.name)}<div class="small muted">${esc(v.wording)}</div></td><td class="num">${k === 'A' ? c.settings.eventPoints + ' per fail' : c.categories[k]}</td></tr>`).join('')}</tbody></table>
        <p class="muted small">KPI result = mean of the month's event scores (or ${c.settings.noEventScore} with no event) less confirmed deductions, capped at ${c.settings.capPerStandard} points per standard per month.</p>`, false)}
      ${fold('mod-fee', 'Score to fee (Part D)', `<table class="t"><thead><tr><th>Overall score</th><th>Fee paid</th><th>Other consequence</th></tr></thead><tbody>${M.scoreToFee.map(r => `<tr>${r.map(x => `<td>${esc(x)}</td>`).join('')}</tr>`).join('')}</tbody></table>`, false)}
    </div>
    ${fold('mod-esc', 'Escalation and incentive (Part F)', `<table class="t"><thead><tr><th>Trigger</th><th>Step</th><th>Who acts</th></tr></thead><tbody>${M.escalation.map(r => `<tr>${r.map(x => `<td class="txt">${esc(x)}</td>`).join('')}</tr>`).join('')}</tbody></table>`, false)}
    ${fold('mod-register', `Standards register (${list.length} of ${M.standards.length})`, `
      <div class="pick"><label class="field">KPI<select data-kfilter><option value="all">All KPIs</option>${M.kpis.map(k => `<option value="${k.id}" ${f === k.id ? 'selected' : ''}>${k.id} ${esc(k.name)}</option>`).join('')}<option value="Report only" ${f === 'Report only' ? 'selected' : ''}>Report only (Usage Cameras, not scored)</option></select></label>
      <label class="field">Type${pick('data-ktype', [['all', 'All standards'], ['event', 'Event-scored only'], ['critical', 'Critical only']], ty)}</label>
      <label class="field">Category${pick('data-kcat', [['all', 'All categories']].concat(Object.entries(M.categories).sort().map(([k, v]) => [k, k + ' · ' + v.name])), ct)}</label>
      <label class="field">Search<input type="text" data-q placeholder="Search standards" value="${esc(S.ui.q || '')}"></label>
      ${filtered ? '<button class="btn" data-act="kclear">Clear filters</button>' : ''}</div>
      <div class="tablebox"><table class="t"><thead><tr><th>Std</th><th>Standard and target</th><th>KPI link</th><th>Cat.</th><th class="num">Points</th></tr></thead><tbody>
      ${list.map(s => `<tr><td><span class="pill-k">${s.ref}</span>${s.critical ? '<div class="crit">CRITICAL</div>' : ''}</td><td class="txt"><b>${esc(s.name)}</b><div class="small">${esc(s.target || '')}</div><details><summary>Measurement</summary><dl class="info"><dt>Applies</dt><dd>${esc(s.applies || '')}</dd><dt>Method</dt><dd>${esc(s.measure || '')}</dd><dt>By</dt><dd>${esc(s.by || '')}</dd></dl></details></td><td class="small">${esc(s.link)}${specSecOfStd(s.ref) ? `<div><a href="#spec" data-specstd="${esc(s.ref)}" class="no-print">Read in spec</a></div>` : ''}</td><td>${s.event ? 'A' + (s.cat ? ' + ' + s.cat : '') : esc(s.cat)}</td><td class="num">${s.event ? c.settings.eventPoints : ''}${s.event && s.cat ? ' / ' : ''}${s.cat ? C.points(c, s.ref) : ''}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">No standards match these filters.</td></tr>'}</tbody></table></div>`, true)}`;
  }

  /* ---------- overview: the model in plain English ---------- */
  function vOverview() {
    const c = cfg(), st = c.settings, nStd = M.standards.length, nEv = M.standards.filter(s => s.event).length;
    const nCrit = M.standards.filter(s => s.critical).length;
    const W = k => Math.round(C.avgWeight(c, k) * 1000) / 10;
    const groups = [
      ['Event day', 'What players, officials and broadcasters see and feel at kick-off', ['KPI-M', 'KPI-P', 'KPI-O', 'KPI-L', 'KPI-R']],
      ['Surface between events', 'Keeping the surface healthy through the season', ['KPI-I', 'KPI-N', 'KPI-V', 'KPI-C']],
      ['Support services', 'Treatments and equipment', ['KPI-T', 'KPI-G']],
      ['Gardens and hard surfaces', 'Precinct presentation, cleanliness and safety', ['KPI-GD', 'KPI-HS']]];
    const Wv = k => Math.round(wAt(c, k) * 1000) / 10, wv = wView();
    const maxW = Math.max(...M.kpis.map(k => Wv(k.id)), 1);
    const coreW = Math.round((M.coreShare ? M.coreShare.kpis : M.kpis.map(k => k.id)).reduce((a, k) => a + W(k), 0) * 10) / 10;
    const weightBars = groups.map(([g, sub, ks]) => `
      <div class="ov-wgroup"><div class="ov-wg-head"><b>${g}</b><span class="muted small">${sub}</span><span class="ov-wg-tot">${Math.round(ks.reduce((a, k) => a + Wv(k), 0) * 10) / 10}%</span></div>
      ${ks.map(k => `<div class="ov-wbar"><span class="pill-k">${k}</span><span class="ov-wname">${esc(KPI[k].name)}</span><span class="ov-wtrack"><span style="width:${Wv(k) / maxW * 100}%"></span></span><span class="num">${Wv(k) ? Wv(k) + '%' : 'Not scored'}</span></div>`).join('')}</div>`).join('');

    // score to fee step chart (SVG): x = score 60..100, y = fee 80..100%
    const x = s => 40 + (s - 60) / 40 * 520, y = f => 20 + (100 - f) / 20 * 160;
    const pts = []; for (let s = 60; s <= 100; s += 0.5) { const fee = s >= st.passThreshold ? 100 : Math.max(100 - st.abatementCap * 100, 100 - Math.floor(st.passThreshold - s + 1e-9) * st.abatementPerPoint * 100); pts.push(`${x(s).toFixed(1)},${y(fee).toFixed(1)}`); }
    const capScore = st.passThreshold - st.abatementCap / st.abatementPerPoint;
    const feeSvg = `<svg viewBox="0 0 600 230" class="ov-svg" role="img" aria-label="Chart of fee paid against the overall score: 100% at ${st.passThreshold} or above, falling ${pc(st.abatementPerPoint)} per point below, never below ${pc(1 - st.abatementCap)}">
      ${[80, 85, 90, 95, 100].map(f => `<line x1="40" x2="560" y1="${y(f)}" y2="${y(f)}" stroke="var(--line)"/><text x="32" y="${y(f) + 4}" text-anchor="end" class="ov-t">${f}%</text>`).join('')}
      ${[60, 70, 75, 80, 90, 95, 100].map(s => `<text x="${x(s)}" y="204" text-anchor="middle" class="ov-t">${s}</text>`).join('')}
      <text x="300" y="224" text-anchor="middle" class="ov-t">Overall monthly score</text>
      <rect x="${x(st.passThreshold)}" y="20" width="${x(100) - x(st.passThreshold)}" height="160" fill="var(--good-soft)" opacity=".7"/>
      <rect x="${x(capScore)}" y="20" width="${x(st.passThreshold) - x(capScore)}" height="160" fill="var(--warn-soft)" opacity=".7"/>
      <rect x="40" y="20" width="${x(capScore) - 40}" height="160" fill="var(--bad-soft)" opacity=".7"/>
      <polyline points="${pts.join(' ')}" fill="none" stroke="var(--accent)" stroke-width="3" stroke-linejoin="round"/>
      <line x1="${x(st.incentiveScore)}" x2="${x(st.incentiveScore)}" y1="20" y2="180" stroke="var(--warn)" stroke-dasharray="5 4" stroke-width="1.5"/>
      <text x="${x(st.passThreshold) + 6}" y="36" class="ov-t ov-b">Full fee</text>
      <text x="${x(st.incentiveScore) - 6}" y="56" text-anchor="end" class="ov-t" style="fill:var(--warn)">Incentive ${st.incentiveScore}+</text>
      <text x="${x(capScore) + 6}" y="36" class="ov-t ov-b">−${pc(st.abatementPerPoint)} per point</text>
      <text x="46" y="36" class="ov-t ov-b">Capped at −${pc(st.abatementCap)}</text></svg>`;

    // escalation staircase (SVG)
    const steps = [['Rectification plan', 'Any event failure, critical failure, or ' + st.rectificationMonths + ' months below ' + st.passThreshold + ' in a row'],
      ['Formal review', '3 months below ' + st.passThreshold + ' in any 6'], ['Notice of default', '6 months below in any 12, or a failed plan'], ['Termination', 'Default not remedied']];
    const escSvg = `<div class="ov-stairs" role="img" aria-label="Escalation ladder: rectification plan, formal review, notice of default, termination">${steps.map(([t, d], i) => `<div class="ov-stair"><b>${t}</b><span class="small muted">${esc(d)}</span><div class="ov-bar" style="height:${24 + i * 26}px;opacity:${0.35 + i * 0.2}"></div></div>`).join('')}</div>
      <div class="ov-inc"><b>Incentive.</b> ${st.incentiveMonths} or more months at ${st.incentiveScore}+ with improving condition trends releases the incentive pool and earns an extension year.</div>`;

    // band diagram (SVG)
    const bandSvg = `<svg viewBox="0 0 600 150" class="ov-svg ov-narrow" role="img" aria-label="Annual band: below the minimum earns TAU a credit, within the band the price is unchanged, above the maximum is paid only for units TAU caused">
      <rect x="20" y="50" width="160" height="34" rx="6" fill="var(--warn-soft)"/><rect x="180" y="50" width="240" height="34" fill="var(--good-soft)"/><rect x="420" y="50" width="160" height="34" rx="6" fill="var(--soil-soft)"/>
      <line x1="180" x2="180" y1="40" y2="94" stroke="var(--ink)" stroke-width="2"/><line x1="420" x2="420" y1="40" y2="94" stroke="var(--ink)" stroke-width="2"/>
      <text x="180" y="32" text-anchor="middle" class="ov-t ov-b">Declared minimum</text><text x="420" y="32" text-anchor="middle" class="ov-t ov-b">Declared maximum</text>
      <text x="100" y="72" text-anchor="middle" class="ov-t ov-b">Below the band</text><text x="300" y="72" text-anchor="middle" class="ov-t ov-b">Within the band</text><text x="500" y="72" text-anchor="middle" class="ov-t ov-b">Above the band</text>
      <text x="100" y="112" text-anchor="middle" class="ov-t ov-s">Credit to TAU per unit,</text><text x="100" y="128" text-anchor="middle" class="ov-t ov-s">${pc(st.creditShare)} if every standard was met</text>
      <text x="300" y="112" text-anchor="middle" class="ov-t ov-s">Lump sum unchanged</text>
      <text x="500" y="112" text-anchor="middle" class="ov-t ov-s">Paid at the tendered rate only</text><text x="500" y="128" text-anchor="middle" class="ov-t ov-s">for extra units TAU caused</text></svg>`;

    // live example from the current data
    const Y = C.year(c, ydv(), months()), m = Y.months.find(z => z.month === S.ui.month) || Y.months[0];
    const exK = KPI[S.ui.exKpi] ? S.ui.exKpi : 'KPI-M', mK = m.kpi[exK], exN = shortName(exK);
    const example = fold('ov-example', `A worked example from ${esc(S.ui.contractor)}`, `
        <div class="pick"><label class="field">Month${pick('data-pagemonth', Y.months.map(z => [z.month, mLabel(z.month) + (z.overall == null ? ' (not reported)' : '')]), m.month)}</label>
          <label class="field">KPI to follow${pick('data-exkpi', M.kpis.map(k => [k.id, k.id + ' ' + k.name]), exK)}</label></div>
        ${m.overall == null ? `<p class="muted">${esc(mLabel(m.month))} has not been reported yet, so there is nothing to work through. Choose another month.</p>` : `<ol class="ov-ex">
          ${mK.result == null ? `<li>${esc(exN)} (${exK}) was not scored in ${esc(mLabel(m.month))}: ${mK.notAssessed ? 'it was not assessed under Part F relief, so its weight moved to the other KPIs' : 'its weight is 0% this month'}.</li>` : `<li>${esc(exN)} (${exK}) was checked at ${mK.events} event${mK.events === 1 ? '' : 's'} this month${mK.events ? `, averaging an event score of <b>${f1(mK.mean)}</b>` : `, so it started at <b>${f1(mK.mean)}</b>`}.</li>
          <li>${mK.ded ? `Confirmed monthly deductions took off <b>${mK.ded}</b> points` : `There were no confirmed ${esc(exN.toLowerCase())} deductions`}, so ${exK} scored <b>${f1(mK.result)}</b>${mK.below ? `, below its pass mark of ${c.pass[exK]}` : ''}.</li>`}
          <li>The ${M.kpis.length} KPI results, weighted, give an overall score of <b>${f1(m.overall)}</b>.</li>
          <li>${m.feePct >= 1 ? 'That is at or above ' + st.passThreshold + ', so the full fee is paid' : `That is ${Math.floor(st.passThreshold - m.overall + 1e-9)} full point${Math.floor(st.passThreshold - m.overall + 1e-9) === 1 ? '' : 's'} below ${st.passThreshold}, so <b>${pc(m.feePct)}</b> of the fee is paid (${money(m.abatement)} abatement)`}.</li>
          <li>${m.rectification ? `A rectification plan is required because ${[m.eventFailure ? 'an event standard failed' : '', m.critical.length ? 'a critical standard failed' : '', m.consecutive >= st.rectificationMonths ? 'the score has been below ' + st.passThreshold + ' for ' + m.consecutive + ' months in a row' : ''].filter(Boolean).join(' and ')}.` : 'No rectification plan is needed this month.'}</li>
        </ol>`}${S.sample ? '<p class="muted small">These are sample results, not a real assessment.</p>' : ''}`, true);

    return `
    <div class="head"><div><div class="label">Schedule 1 Performance Model, in plain English</div><h1>Model overview</h1></div>${foldBtns}</div>
    <div class="card ov-lead"><p>TAU pays the contractor a fixed monthly fee for the condition of the stadium surface and the services around it, not for how many times the field is mown or treated. Each month the contractor's work is checked against the standards in the Technical Specification, turned into a single score out of 100, and that score decides how much of the fee is paid and whether anything needs fixing.</p></div>
    <div class="ov-cards">
      <div class="card"><div class="label">Pay for outcomes</div><p>The specification says what a good result looks like. How the contractor gets there is up to them, set out in their Maintenance &amp; Operations Plan.</p></div>
      <div class="card"><div class="label">Event day matters most</div><p>Most points are won or lost at the joint readiness check before each event, and the event-day services carry ${Math.round(groups[0][2].reduce((a, k) => a + W(k), 0) * 10) / 10}% of the weight. The core sports turf services carry ${coreW}% in all.</p></div>
      <div class="card"><div class="label">Fair to both sides</div><p>The contractor is only scored on what they control. Quantities are settled once a year, and safety failures always trigger action.</p></div>
    </div>

    <div class="card"><h2>How the pieces fit together</h2><p class="muted small">Five steps every month, from the standards in the specification to the fee and any follow-up. Each step has its own tab in this app.</p>
      <div class="ov-flow">
        <div class="ov-step"><div class="ov-n">1</div><div class="ov-st">Measure</div><p>${nStd} standards across ${M.kpis.length} service areas, each with a set test or check.</p><div class="ov-k">Events tab · Monthly tab</div></div>
        <div class="ov-arr" aria-hidden="true"></div>
        <div class="ov-step"><div class="ov-n">2</div><div class="ov-st">Score each service area</div><p>Each of the ${M.kpis.length} KPIs starts the month at 100 and loses points for confirmed failures.</p><div class="ov-k">−${st.eventPoints} event failure · −10 incident · −5 late</div></div>
        <div class="ov-arr" aria-hidden="true"></div>
        <div class="ov-step"><div class="ov-n">3</div><div class="ov-st">Combine</div><p>The ${M.kpis.length} results are weighted into one overall score out of 100.</p><div class="ov-k">Core sports turf ${coreW}% · Gardens and hard surfaces ${Math.round((100 - coreW) * 10) / 10}%</div></div>
        <div class="ov-arr" aria-hidden="true"></div>
        <div class="ov-step ov-dark"><div class="ov-n">4</div><div class="ov-st">Pay</div><p>The overall score sets how much of the ${money(st.monthlyFee)} monthly fee is paid.</p><div class="ov-k">${st.passThreshold}+ pays 100%</div></div>
        <div class="ov-arr" aria-hidden="true"></div>
        <div class="ov-step"><div class="ov-n">5</div><div class="ov-st">Act</div><p>Failures trigger a fix, repeated failure escalates, sustained excellence is rewarded.</p><div class="ov-k">Dashboard tab</div></div>
      </div>
      <div class="ov-notes">
        <div class="ov-note n1"><b>Once a year.</b> Cuts, set-outs, passes and repairs are checked against the range declared at tender (Bands tab).</div>
        <div class="ov-note n2"><b>Always.</b> ${nCrit} critical safety and compliance standards trigger a rectification plan whatever the score.</div>
        <div class="ov-note n3"><b>Relief.</b> Months or KPIs affected by TAU decisions, closures or declared extreme weather are not assessed.</div>
      </div></div>

    ${fold('ov-kpi', 'How one KPI is scored', `<p class="muted small">Every service area has one KPI. Two kinds of evidence feed it.</p>
      <div class="ov-kpi">
        <div class="ov-src"><div class="label">At every event</div><b>Readiness sign-off</b><p>${nEv} standards are checked jointly before kick-off. Each KPI starts each event at 100 and loses ${st.eventPoints} for every standard that fails. A problem fixed before kick-off still counts.</p>
          <div class="ov-mini"><span>Event 1: <b>80</b></span><span>Event 2: <b>100</b></span><span>Average: <b>90</b></span></div></div>
        <div class="ov-op" aria-hidden="true">−</div>
        <div class="ov-src"><div class="label">During the month</div><b>Confirmed deductions</b><p>Incidents and audit breaches cost ${c.categories.B} points each; late or incomplete items cost ${c.categories.D}. No single standard can cost more than ${st.capPerStandard} points in a month.</p>
          <div class="ov-mini"><span>Late report: <b>5</b></span></div></div>
        <div class="ov-op" aria-hidden="true">=</div>
        <div class="ov-src ov-res"><div class="label">KPI result</div><b class="ov-big">85</b><p>Pass mark ${st.passThreshold}. With no event in the month the KPI starts at ${st.noEventScore}.</p></div>
      </div>`, false)}

    ${fold('ov-weights', 'Which service areas count most', `<div class="pick">${wPick()}</div><p class="muted small">${wv === 'avg' ? 'Average weight of each KPI over the contract year.' : 'Weight of each KPI in ' + esc(mLabel(wv)) + '.'} Weights are set month by month in Setup (each month totals 100%), so seasonal work such as renovations only counts in the months it is planned. Usage Cameras are reported, not scored.</p>
      <div class="ov-weights">${weightBars}</div>`, false)}

    <div class="grid">
      ${fold('ov-fee', 'How the score sets the fee', `<p class="muted small">At ${st.passThreshold} or above the full fee is paid. Below ${st.passThreshold} the fee drops ${pc(st.abatementPerPoint)} for each full point, but never by more than ${pc(st.abatementCap)}.</p>${feeSvg}`, false)}
      ${fold('ov-esc', 'What happens when performance slips', `<p class="muted small">Each step up the ladder is more serious. Nine months at ${st.incentiveScore} or above, with improving turf condition, releases an incentive instead.</p>${escSvg}`, false)}
    </div>

    ${fold('ov-bands', 'Quantities are settled once a year', `<p class="muted small">For mowing, line marking, goal post changeovers, peaking programmes, repairs, treatments and event attendance, the contractor declares a minimum and maximum at tender. Cutting more because of growth or weather is the contractor's risk; extra work TAU causes is paid.</p>${bandSvg}`, false)}

    ${example}

    ${fold('ov-routine', 'The monthly routine', `
      <ol class="ov-cycle">
        <li><b>Before each event</b><span>Contractor and the Principal's Representative complete the readiness sign-off (Events tab).</span></li>
        <li><b>During the month</b><span>Incidents, audit breaches and late items are logged and confirmed (Monthly tab).</span></li>
        <li><b>By the 5th working day</b><span>Contractor submits the monthly report; set the last month reported in Setup.</span></li>
        <li><b>Within 5 working days</b><span>The Principal's Representative verifies, applies any relief and certifies the fee (Dashboard, Save as PDF).</span></li>
        <li><b>Once a year</b><span>Bands reconciled, incentive tested, weightings and targets reviewed in time for the 30 September budget reports.</span></li>
      </ol>`, false)}`;
  }

  /* ---------- setup ---------- */
  function vSetup() {
    const c = cfg(), d = yd(), st = c.settings, y = yearObj();
    const num = (k, label, step = 1, pct) => `<label class="field">${label}<input type="number" step="${step}" data-setv="${k}" data-pct="${pct ? 1 : ''}" value="${pct ? +(st[k] * 100).toFixed(2) : st[k]}"></label>`;
    const wTot = M.kpis.reduce((a, k) => a + (c.weights[k.id] || 0), 0);
    const [sm, sy] = y.months[0].split('-'), smi = MN.indexOf(sm);
    const FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const mwv = S.ui.mwView != null && y.months[+S.ui.mwView] ? +S.ui.mwView : 'all';
    const mTot = i => M.kpis.reduce((a, k) => a + (c.mweights[k.id][i] || 0), 0);
    const mwIn = (k, i) => `<input type="number" step="0.1" min="0" style="width:${mwv === 'all' ? 58 : 90}px" data-mw="${k.id}|${i}" value="${+((c.mweights[k.id][i] || 0) * 100).toFixed(2)}" aria-label="${k.id} weight ${esc(mLabel(y.months[i]))} (%)">`;
    const pIn = k => `<input type="number" step="1" style="width:${mwv === 'all' ? 52 : 90}px" data-p="${k.id}" value="${c.pass[k.id]}" aria-label="${k.id} pass mark">`;
    const warn = t => Math.abs(t - 1) > 1e-6 ? ' <span class="warn-note">≠100%</span>' : '';
    const mwTable = mwv === 'all' ? `<table class="t"><thead><tr><th>KPI</th>${y.months.map(m => `<th class="num">${m.replace('-20', ' ')}</th>`).join('')}<th class="num">Pass</th></tr></thead><tbody>
      ${M.kpis.map(k => `<tr><td><span class="pill-k">${k.id}</span></td>${y.months.map((m, i) => `<td>${mwIn(k, i)}</td>`).join('')}<td>${pIn(k)}</td></tr>`).join('')}
      <tr class="sub"><td>Total</td>${y.months.map((m, i) => `<td class="num">${pc(mTot(i))}${warn(mTot(i))}</td>`).join('')}<td></td></tr></tbody></table>`
      : `<table class="t" style="max-width:640px"><thead><tr><th>KPI</th><th>Name</th><th>Weight ${esc(mLabel(y.months[mwv]))} (%)</th><th>Pass</th></tr></thead><tbody>
      ${M.kpis.map(k => `<tr><td><span class="pill-k">${k.id}</span></td><td>${esc(k.name)}</td><td>${mwIn(k, mwv)}</td><td>${pIn(k)}</td></tr>`).join('')}
      <tr class="sub"><td colspan="2">Total</td><td class="num">${pc(mTot(mwv))}${warn(mTot(mwv))}</td><td></td></tr></tbody></table>`;
    const badMonths = y.months.filter((m, i) => Math.abs(mTot(i) - 1) > 1e-6);
    return `
    <div class="head"><h1>Setup</h1>${foldBtns}</div>
    ${howTo('setup', 'This page holds the <b>settings</b> for this browser. Most are set once at the start of the contract; the one to update every month is Last month reported. Click a heading to open or close its section.', [
      ['Set up the contract', 'Rename the sample contractor to the appointed contractor and check the contract year and its first month.'],
      ['Each month', 'Set <b>Last month reported</b> to the month just assessed, so later months stay blank and do not count. Set Condition trends to Improving when that is confirmed (for the incentive).'],
      ['Settings and weightings', 'Fee, scoring settings and the KPI weightings by month follow Schedule 1 and the Calculation Sheet V4. Change them only if the contract changes; Restore model settings puts them back.'],
      ['Back up and share', 'Results are kept in this browser only. Export a backup each month, and send the file to anyone who needs the results; they use Import backup.']])}
    ${fold('set-report', `${esc(y.name)} reporting`, `<div class="kv">
      <label class="field">Last month reported<select data-last><option value="none" ${d.lastReported === 'none' ? 'selected' : ''}>None yet</option><option value="" ${!d.lastReported ? 'selected' : ''}>All months</option>${y.months.map(m => `<option value="${m}" ${m === d.lastReported ? 'selected' : ''}>${mLabel(m)}</option>`).join('')}</select></label>
      <label class="field">Condition trends (for the incentive)${pick('data-trends', [['0', 'Not confirmed as improving'], ['1', 'Improving (confirmed)']], d.trendsImproving ? '1' : '0')}</label>
      <label class="field">Year name<input type="text" data-yname value="${esc(y.name)}"></label>
      <div class="field">First month of the contract year<div class="row" style="gap:6px;flex-wrap:nowrap">${pick('data-ystartm aria-label="First month"', FULL.map((n, i) => [i, n]), smi)}${pick('data-ystarty aria-label="Year of the first month"', Array.from({ length: 9 }, (_, i) => +sy - 2 + i).map(v => [v, v]), sy)}</div></div></div>
      <p class="muted small">Months after the last month reported are left blank, so they do not score ${st.noEventScore} by default or count towards the incentive.</p>
      <div class="row"><button class="btn" data-act="addYear">Add next contract year</button></div>`, true)}
    ${fold('set-con', 'Contractor', `<div class="row">${S.contractors.map((s, i) => `<input type="text" data-con="${i}" value="${esc(s)}" aria-label="Contractor ${i + 1}">`).join('')}
      <button class="btn" data-act="addContractor">Add contractor</button></div>
      <p class="muted small">${esc(SAMPLE.contractor)} is the sample contractor. Rename it to the appointed contractor before recording real results.</p>`, false)}
    ${fold('set-fee', 'Fee and score settings (Part D)', `<div class="kv">
      ${num('monthlyFee', 'Monthly performance fee (NZD)', 100)}${num('passThreshold', 'Pass threshold')}${num('abatementPerPoint', 'Abatement per point (%)', 0.1, 1)}${num('abatementCap', 'Abatement cap (%)', 1, 1)}
      ${num('incentiveScore', 'Incentive score')}${num('incentiveMonths', 'Incentive months')}${num('rectificationMonths', 'Consecutive months below before a plan')}</div>`, false)}
    ${fold('set-score', 'Scoring settings (Part C)', `<div class="kv">
      ${num('eventPoints', 'Points per failed event standard (A)')}${num('capPerStandard', 'Cap per standard per month')}${num('noEventScore', 'Score for a month with no event')}${num('creditShare', 'Band credit share when all standards met (%)', 5, 1)}
      ${Object.entries(M.categories).filter(([k]) => k !== 'A').sort().map(([k, v]) => `<label class="field">Category ${k}: ${esc(v.name)}<input type="number" step="1" data-cat="${k}" value="${c.categories[k]}"></label>`).join('')}</div>`, false)}
    ${fold('set-weights', `KPI weightings by month (Part B)${badMonths.length ? ' <span class="warn-note">check totals</span>' : ''}`, `<div class="pick"><label class="field">Show${pick('data-mwview', [['all', 'All months (grid)']].concat(y.months.map((m, i) => [i, mLabel(m) + (Math.abs(mTot(i) - 1) > 1e-6 ? ' (≠100%)' : '')])), mwv)}</label></div>
      <p class="muted small">Each KPI's weight in each month, in %. A KPI at 0% is not scored that month. Each month should total 100%; if it does not, the score uses the weights entered as shares of their total. Choose one month to edit it as a simple list.</p><div class="tablebox">${mwTable}</div>
      <div class="row" style="margin-top:10px"><button class="btn" data-act="resetSettings">Restore model settings</button></div>`, false)}
    ${fold('set-data', 'Data', `<p class="muted small">Results are saved in this browser only and are not uploaded to Netlify. Export a backup file to share with a colleague or move to another computer, then import it there.</p>
      <div class="row"><button class="btn primary" data-act="exportXlsx">Export to Excel</button><button class="btn" data-act="exportJson">Export backup (JSON)</button>
      <button class="btn" data-act="importJson">Import backup</button><input id="importFile" type="file" accept=".json" hidden>
      <button class="btn danger" data-act="reset">Clear all data</button></div>`, false)}
    ${fold('set-sample', 'Sample data', `<p class="muted small">Fill ${esc(SAMPLE.contractor)} with illustrative events, deductions and band rates for July to October 2026 to see how the dashboard, charts and PDF report work. This replaces any results saved in this browser.</p>
      <div class="row"><button class="btn" data-act="sample">Load sample data</button></div>`, false)}`;
  }

  /* ---------- PDF ---------- */
  async function chartImages() {
    const box = document.createElement('div'); box.style.cssText = 'position:fixed;left:-10000px;top:0;width:640px';
    const mk = () => { const c = document.createElement('canvas'); c.width = 640; c.height = 270; c.style.cssText = 'width:640px;height:270px'; box.appendChild(c); return c; };
    const cv = { score: mk(), fee: mk() }; document.body.appendChild(box);
    const made = drawCharts(cv, true); await new Promise(r => setTimeout(r, 60));
    const white = c => { const o = document.createElement('canvas'); o.width = c.width; o.height = c.height; const x = o.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, o.width, o.height); x.drawImage(c, 0, 0); return o.toDataURL('image/png'); };
    const imgs = { score: white(cv.score), fee: white(cv.fee) }; made.forEach(c => c.destroy()); box.remove(); return imgs;
  }
  async function savePdf(btn) {
    if (!window.jspdf || !window.Chart) return toast('PDF library not loaded. Check your connection and try again.');
    btn.disabled = true; const old = btn.textContent; btn.textContent = 'Preparing...';
    try {
      const { jsPDF } = window.jspdf, c = cfg(), d = ydv(), Y = C.year(c, d, months()), m = Y.months.find(x => x.month === S.ui.month) || Y.months[0], st = c.settings;
      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), mg = 14;
      const teal = [28, 106, 100], ink = [23, 36, 34], muted = [90, 104, 102], line = [213, 223, 221], red = [179, 65, 47], green = [46, 125, 79];
      const stamp = new Date().toLocaleDateString('en-NZ', { day: 'numeric', month: 'long', year: 'numeric' });
      doc.setFillColor(...teal); doc.rect(0, 0, W, 4, 'F');
      doc.setTextColor(...muted); doc.setFontSize(9); doc.text('TATAKI AUCKLAND UNLIMITED · STADIUMS MAINTENANCE PERFORMANCE MODEL', mg, 13);
      doc.setTextColor(...ink); doc.setFont('helvetica', 'bold'); doc.setFontSize(20); doc.text('Monthly Performance Report', mg, 22);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(11); doc.setTextColor(...muted); doc.text(`${S.ui.contractor} · ${yearObj().name} · ${m.month}${S.sample ? ' · SAMPLE DATA' : ''}`, mg, 29);
      const tiles = [['Overall score', m.overall == null ? '–' : f1(m.overall), m.overall == null ? 'Not reported' : m.below ? `Below threshold ${st.passThreshold}` : `Pass (threshold ${st.passThreshold})`, m.below ? red : teal],
        ['Fee paid', m.feePct == null ? '–' : pc(m.feePct), m.fee == null ? '' : `${money(m.feePaid)} of ${money(m.fee)}`, ink],
        ['Abatement', money(m.abatement), `Year to date ${money(Y.abatement)}`, m.abatement ? red : ink],
        ['Rectification plan', m.reported ? (m.rectification ? 'Required' : 'Not required') : '–', `Event failure ${m.eventFailure ? 'Yes' : 'No'} · Critical ${m.critical.length ? 'Yes' : 'No'}`, m.rectification ? red : green],
        ['Year to date score', f1(Y.average), `${Y.reported} months · ${Y.monthsBelow} below ${st.passThreshold}`, ink]];
      const tw = (W - 2 * mg - 16) / 5, ty = 34;
      tiles.forEach(([lab, val, sub, col], i) => { const x = mg + i * (tw + 4);
        doc.setDrawColor(...line); doc.setFillColor(255, 255, 255); doc.roundedRect(x, ty, tw, 26, 2, 2, 'FD');
        doc.setFontSize(7.5); doc.setTextColor(...muted); doc.text(lab.toUpperCase(), x + 3.5, ty + 6);
        doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.setTextColor(...col); doc.text(String(val), x + 3.5, ty + 15);
        doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(...ink); doc.text(doc.splitTextToSize(sub, tw - 7).slice(0, 2), x + 3.5, ty + 21); });
      const img = await chartImages(); const cw = (W - 2 * mg - 6) / 2, ch = cw * 270 / 640, cy = 70;
      [['Overall score by month', img.score], ['Fee paid and abatement by month', img.fee]].forEach(([t, im], i) => { const x = mg + i * (cw + 6);
        doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(...ink); doc.text(t, x, cy); doc.setFont('helvetica', 'normal'); doc.addImage(im, 'PNG', x, cy + 2, cw, ch); });
      const kpiStatus = r => r.result == null ? (m.reported ? (r.notAssessed ? 'Not assessed' : r.offMonth ? 'Not scored this month' : '–') : 'Not reported') : r.below ? 'Below' : 'Pass';
      doc.addPage(); doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor(...ink); doc.text(`KPI results · ${m.month}`, mg, 16);
      doc.autoTable({ startY: 20, margin: { left: mg, right: mg }, theme: 'grid',
        head: [['KPI', 'Name', 'Weight', 'Event score', 'Deductions', 'Result', 'Status', 'Year avg', 'Months below']],
        body: M.kpis.map(k => { const r = m.kpi[k.id], a = Y.kpiAvg[k.id]; return [k.id, k.name, pc(m.weights[k.id]), r.events ? f1(r.mean) : 'no event', r.ded || 0, f1(r.result), kpiStatus(r), f1(a.avg), a.below]; }),
        styles: { fontSize: 8.5, cellPadding: 1.8, lineColor: line, textColor: ink }, headStyles: { fillColor: teal, textColor: 255 },
        didParseCell: x => { if (x.section === 'body' && x.column.index === 6) x.cell.styles.textColor = x.cell.raw === 'Below' ? red : x.cell.raw === 'Pass' ? green : muted; } });
      doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.text('KPI results by month', mg, doc.lastAutoTable.finalY + 10);
      doc.autoTable({ startY: doc.lastAutoTable.finalY + 13, margin: { left: mg, right: mg }, theme: 'grid',
        head: [['KPI'].concat(Y.months.map(x => x.month.replace('-20', ' ')))],
        body: M.kpis.map(k => [k.id].concat(Y.months.map(x => x.kpi[k.id].result == null ? '' : f0(x.kpi[k.id].result)))).concat([['Overall'].concat(Y.months.map(x => x.overall == null ? '' : f1(x.overall)))]),
        styles: { fontSize: 8, cellPadding: 1.4, halign: 'center', lineColor: line, textColor: ink }, headStyles: { fillColor: teal, textColor: 255 }, columnStyles: { 0: { halign: 'left', fontStyle: 'bold' } },
        didParseCell: x => { if (x.section === 'body' && x.column.index > 0 && x.cell.raw !== '') { const v = +x.cell.raw; const k = M.kpis[x.row.index]; const pass = k ? c.pass[k.id] : st.passThreshold; x.cell.styles.fillColor = v < pass ? [248, 210, 190] : [214, 238, 234]; } } });
      const fails = m.failures.map(f => [f.event.date, f.event.name, `${f.ref} ${f.s.name}${f.s.critical ? ' (critical)' : ''}`, f.note || '']);
      const deds = (d.deductions || []).filter(x => x.month === m.month).map(x => [x.ref + ' ' + ((C.STD[x.ref] || {}).name || ''), x.count, x.confirmed ? x.count * C.points(c, x.ref) : 'not confirmed', x.note || '']);
      doc.addPage(); doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.text(`Event failures · ${m.month}`, mg, 16);
      doc.autoTable({ startY: 20, margin: { left: mg, right: mg }, theme: 'grid', head: [['Date', 'Event', 'Standard', 'Note']], body: fails.length ? fails : [['', 'No failed event standards this month', '', '']],
        styles: { fontSize: 8.5, cellPadding: 1.8, lineColor: line, textColor: ink }, headStyles: { fillColor: teal, textColor: 255 } });
      doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.text(`Monthly deductions · ${m.month}`, mg, doc.lastAutoTable.finalY + 10);
      doc.autoTable({ startY: doc.lastAutoTable.finalY + 13, margin: { left: mg, right: mg }, theme: 'grid', head: [['Standard', 'Count', 'Points', 'Note']], body: deds.length ? deds : [['No deductions logged this month', '', '', '']],
        styles: { fontSize: 8.5, cellPadding: 1.8, lineColor: line, textColor: ink }, headStyles: { fillColor: teal, textColor: 255 } });
      doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.text('Escalation and incentive (Part F), year to date', mg, doc.lastAutoTable.finalY + 10);
      doc.autoTable({ startY: doc.lastAutoTable.finalY + 13, margin: { left: mg, right: W / 2 }, theme: 'grid', body: [
        ['Months below threshold', Y.monthsBelow], ['Three months below in any rolling six?', Y.threeInSix ? 'Yes' : 'No'], ['Six months below in any twelve?', Y.sixInTwelve ? 'Yes' : 'No'],
        ['Months with a critical failure', Y.criticalMonths], ['Months at or above ' + st.incentiveScore, Y.atIncentive], ['Incentive pool released?', Y.incentive ? 'Yes' : 'No'], ['Abatements withheld', money(Y.abatement)]],
        styles: { fontSize: 8.5, cellPadding: 1.8, lineColor: line, textColor: ink }, columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } } });
      const n = doc.getNumberOfPages();
      for (let i = 1; i <= n; i++) { doc.setPage(i); doc.setFontSize(8); doc.setTextColor(...muted);
        doc.text(`Stadium Performance Model · ${S.ui.contractor} · ${m.month} · produced ${stamp}${S.sample ? ' · sample data, not real results' : ''}`, mg, H - 7); doc.text(`Page ${i} of ${n}`, W - mg, H - 7, { align: 'right' }); }
      doc.save(`Stadium Performance Report - ${S.ui.contractor} - ${m.month}.pdf`); toast('PDF saved');
    } catch (e) { console.error(e); toast('Could not create the PDF'); }
    finally { btn.disabled = false; btn.textContent = old; }
  }

  /* ---------- Excel export ---------- */
  function exportXlsx() {
    if (!window.XLSX) return toast('Excel library not loaded');
    const c = cfg(), wb = XLSX.utils.book_new();
    S.contractors.forEach(con => S.years.forEach(y => {
      const d = ((S.data[con] || {})[y.id]) || emptyData(), Y = C.year(c, d, y.months);
      const tag = `${con} ${y.id}`.slice(0, 22);
      const sum = [[`${con} · ${y.name} · Stadium Performance Model`], [], ['Month', 'Overall score', 'Fee paid %', 'Fee paid', 'Abatement', 'Below threshold', 'Event failure', 'Critical failure', 'Rectification plan'].concat(M.kpis.map(k => k.id))];
      Y.months.forEach(m => sum.push([m.month, m.overall, m.feePct, m.feePaid, m.abatement, m.below ? 'Yes' : '', m.eventFailure ? 'Yes' : '', m.critical.length ? 'Yes' : '', m.rectification ? 'Yes' : ''].concat(M.kpis.map(k => m.kpi[k.id].result))));
      sum.push([], ['Year to date score', Y.average], ['Fee paid', Y.feePaid], ['Abatements', Y.abatement], ['Months below threshold', Y.monthsBelow], ['Three in any six', Y.threeInSix ? 'Yes' : 'No'], ['Incentive released', Y.incentive ? 'Yes' : 'No']);
      const ws1 = XLSX.utils.aoa_to_sheet(sum); ws1['!cols'] = [{ wch: 14 }].concat(Array(30).fill({ wch: 11 })); XLSX.utils.book_append_sheet(wb, ws1, `${tag} Summary`.slice(0, 31));
      const ev = [['Event date', 'Month', 'Event', 'Tier', 'First after renovation', 'Standard', 'KPI', 'Result', 'Note']];
      (d.events || []).forEach(e => Object.entries(e.results || {}).forEach(([ref, r]) => ev.push([e.date, e.month, e.name, e.tier, e.firstAfterRenovation ? 'Yes' : '', ref, (C.STD[ref] || {}).kpi, r.r === 'fail' ? 'Fail' : 'Pass', r.note || ''])));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(ev), `${tag} Events`.slice(0, 31));
      const de = [['Month', 'Standard', 'KPI', 'Category', 'Count', 'Confirmed', 'Points', 'Note']];
      (d.deductions || []).forEach(x => de.push([x.month, x.ref, (C.STD[x.ref] || {}).kpi, (C.STD[x.ref] || {}).cat, x.count, x.confirmed ? 'Yes' : 'No', x.confirmed ? x.count * C.points(c, x.ref) : 0, x.note || '']));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(de), `${tag} Deductions`.slice(0, 31));
      const bd = [['Band', 'Item', 'Unit', 'Lump sum', 'Min', 'Max', 'Rate', 'Credit', 'Logged', 'TAU-caused', 'All met', 'Extra', 'Credit to TAU', 'Net']];
      VENUES.forEach(x => M.bands.forEach(b => { const v = bandOf(d, x.id, b.id), r = C.band(c, v); bd.push([x.short + ': ' + b.ts + ' ' + b.band, b.item, b.unit, v.lump, v.min, v.max, v.rate, v.credit, v.logged, v.principal, v.allMet ? 'Yes' : 'No', r.extra, r.credit, r.net]); }));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(bd), `${tag} Bands`.slice(0, 31));
    }));
    XLSX.writeFile(wb, `Stadium Performance Model - ${new Date().toISOString().slice(0, 10)}.xlsx`);
  }
  function download(name, text) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }

  /* ---------- help and user manual ---------- */
  const HELP_EMAIL = 'stu@greenspaceconsulting.co.nz';
  function helpSections() {
    const c = cfg(), st = c.settings, cat = k => c.categories[k];
    const mw = k => { const a = (c.mweights[k] || []).map((v, i) => [months()[i], v]); return a; };
    const onMonths = k => mw(k).filter(([, v]) => v > 0.031).map(([m]) => m.split('-')[0]).join(', ');
    return [
      { id: 'start', title: 'Getting started', body: `
        <p>This app scores the stadium maintenance contractor each month under Schedule 1 (the Performance Model). It follows the Performance Model Calculation Sheet V4 and the Stadiums Maintenance Technical Specification (21 November 2026), so the numbers match the Excel workbook.</p>
        <ol><li>Choose the <b>contractor</b>, <b>contract year</b> and <b>month</b> in the top bar. The month list only shows on the Dashboard and Monthly tabs.</li>
        <li>Record each event in <b>Events</b> and mark every event-scored standard Pass or Fail.</li>
        <li>Log incidents, audit breaches, late items and monthly measured standards in <b>Monthly</b> (choose the KPI, then the standard), and tick <b>Confirmed</b> once the Principal's Representative agrees.</li>
        <li>Check the result on the <b>Dashboard</b> and save the monthly report with <b>Save as PDF</b>.</li>
        <li>At year end, complete the <b>Bands</b> reconciliation.</li></ol>
        <p>The first time you open the app it shows sample data for FieldTurf NZ (July to October 2026) so the screens are not empty. Click <b>Remove sample data</b> at the bottom of the Dashboard (or use Setup) before recording real results. Settings and weightings are kept, and no month counts as reported until you set <b>Last month reported</b> in Setup.</p>` },
      { id: 'folds', title: 'Opening and closing sections, and pick lists', body: `
        <p>On the <b>Model overview</b>, <b>Monthly</b>, <b>Model</b> and <b>Setup</b> pages each section is a card you can open or close, so the page only shows what you are working on.</p>
        <ul><li><b>Click a section heading</b> (the small arrow beside it) to open or close it. The word on the right shows whether a click will show or hide it.</li>
        <li><b>Open all</b> and <b>Close all</b> at the top right of each page do every section at once.</li>
        <li>The app remembers what you left open, in this browser. A link that goes to a closed section (for example Year to date by month, or a standard opened from the Technical spec) opens it for you.</li>
        <li>What starts open: on Model overview, How the pieces fit together and the worked example; on Monthly, Step 1 and the KPI results; on Model, the KPI scorecard and the standards register; on Setup, the reporting section.</li>
        <li><b>Pick lists</b> replace typing and long lists where they can: KPI then standard for a deduction, the relief reason, the register filters, the month a weight is shown for, and the month shown in the Setup weightings. Each is explained under its page below.</li>
        <li>Before printing one of these pages, click <b>Open all</b> so every section is on the printout.</li></ul>` },
      { id: 'data', title: 'Where your data is kept', body: `
        <p>Results are saved in <b>this browser on this computer only</b>. Nothing is uploaded to the website, and other people cannot see your entries.</p>
        <ul><li>To share results or move to another computer, use <b>Setup &gt; Export backup (JSON)</b>, send the file, then <b>Import backup</b> on the other computer. Importing replaces what is in that browser.</li>
        <li>Export a backup at the end of each month. Clearing browser data, or using a private window, removes saved results.</li>
        <li><b>Export to Excel</b> gives a workbook of the year's results for filing or checking against the Calculation Sheet.</li></ul>` },
      { id: 'monthly-steps', title: 'The monthly routine', body: `
        <ol><li><b>During the month:</b> after each event, open it in Events, mark the readiness sign-off scorecard and record the person signing off.</li>
        <li><b>Month end:</b> enter confirmed deductions in Monthly. Only rows ticked Confirmed count.</li>
        <li>Tick <b>Not assessed</b> for any KPI covered by Part F relief (for example the field closed by TAU, a declared extreme weather event or a failed TAU asset) and choose the reason from the list.</li>
        <li>In Setup, set <b>Last month reported</b> to this month so later months stay blank.</li>
        <li>Review the Dashboard: overall score, fee paid, rectification test and escalation tests.</li>
        <li>Save the PDF report and export a backup.</li></ol>` },
      { id: 'dashboard', title: 'Dashboard', body: `
        <p>The Dashboard summarises the month chosen in the top bar and the year to date.</p>
        <dl><dt>Overall score</dt><dd>The weighted score for the month, out of 100.</dd>
        <dt>Fee paid and abatement</dt><dd>The share of the monthly performance fee paid, and the amount withheld.</dd>
        <dt>Rectification plan</dt><dd>Shows when a plan is required: any event failure, any critical standard failure, or ${st.rectificationMonths} consecutive months below ${st.passThreshold}.</dd>
        <dt>KPI results table</dt><dd>One row per KPI: its weight this month, result, status, event score, deductions, year average, months below and failed event standards this year.</dd>
        <dt>KPI results by month</dt><dd>A heat map of every KPI for every month. Orange is below the pass mark, teal is towards 100. Blank means not reported or not assessed; a dash means the KPI has 0% weight that month. Hover over any cell, or any bar in KPI results, to see the result, pass mark, weight, events, failures and deductions behind it.</dd>
        <dt>Escalation and incentive</dt><dd>The Part F tests for the year: months below the threshold, three in any six, six in any twelve, critical months and incentive progress.</dd></dl>` },
      { id: 'events', title: 'Events and readiness sign-off', body: `
        <p><b>Add event</b>, enter the date, name and tier, then mark each standard Pass or Fail. To change an existing event, click its name in the events list: the page moves down to its scorecard, where you can change any Pass or Fail, or Unmark it to go back to not checked. <b>Back to event list</b> returns to the top.</p><p> A failed standard asks for a reading or observation (for example a photo reference).</p>
        <ul><li>Each KPI with event-scored standards starts at 100 at every event and loses ${st.eventPoints} points per failed standard (not below 0).</li>
        <li>The KPI columns in the events list (M, L, I, G and so on) show each KPI's event score. Hover over a heading for the full KPI name.</li>
        <li><b>Mark unchecked as pass</b> fills in every standard you have not marked yet.</li>
        <li><b>N/A</b> leaves a standard out of this event's score when it does not apply (for example no goal posts used, or no lighting at a day event). Record why, and agree it with the Principal's Representative at sign-off. If every standard of a KPI is N/A, that KPI is not scored at the event and the event is left out of its monthly average.</li>
        <li><b>Unmark</b> removes a Pass, Fail or N/A so the standard is back to not checked. It is greyed out when there is nothing to remove.</li>
        <li>KPI-V Renovation is scored only at the <b>first event after renovation</b>; tick that box on the event.</li>
        <li>A standard fixed before kick-off still records the fail.</li></ul>` },
      { id: 'deductions', title: 'Monthly deductions and relief', body: `
        <p>The page has three sections that open and close: <b>Step 1 Deductions logged</b>, <b>Year to date by month</b> and <b>Steps 2 and 3 KPI results and relief</b>.</p>
        <p>Use <b>Add deduction</b> for each confirmed item. Choose the <b>KPI</b> first, then the <b>standard</b> from the short list for that KPI (Usage Cameras is at the bottom of the KPI list), then the venue and the count, and tick Confirmed by the Principal's Representative. Changing the KPI moves the row to that KPI's first standard, so pick the standard again.</p>
        <p><b>Relief (Part F):</b> in the KPI results table tick <b>Not assessed</b>, then choose the reason: ${RELIEF.map(esc).join(', ')}, or <b>Other (describe)</b>, which opens a box to type the reason. The reason shows when you hover over that KPI on the Dashboard.</p>
        <p><b>Year to date by month</b> (closed to start with; click its heading or the button at the top) totals each month from the start of the year to the month chosen: rows logged, confirmed and not confirmed, B, D and G counts, points taken off after the cap, the KPIs affected, the overall score and abatement. Click a month to open it. Open <b>All deductions year to date</b> to see every row; click a column heading to sort by month, standard, KPI, status or points, and click again to reverse. The <b>KPI</b> and <b>Status</b> pick lists above it narrow the list, for example to rows not yet confirmed.</p>
        <dl><dt>Category B Breach (${cat('B')} points each)</dt><dd>Incidents, audit breaches, items missed or not corrected, and monthly measured standards outside target and tolerance.</dd>
        <dt>Category D Timeliness and records (${cat('D')} points each)</dt><dd>Late responses, repairs or quotes, missed test rounds, late or incomplete records.</dd>
        <dt>Category G Report only (${cat('G')} points)</dt><dd>KPI-U Usage Cameras: logged and reported, not scored. U1.7 and U1.9 are still critical, so a confirmed breach still triggers a rectification plan.</dd></dl>
        <p>Deductions for one standard are capped at ${st.capPerStandard} points a month.</p>
        <p>In the KPI results table, <b>Events</b> is the number of events scored, <b>Mean event score</b> is their average (${st.noEventScore} when there is no event), <b>Deductions</b> is the confirmed points taken off, and <b>Result</b> is the mean less deductions.</p>` },
      { id: 'weights', title: 'KPI weightings by month', body: `
        <p>Not every activity happens every month, so each KPI has a weight for each month (Setup, KPI weightings by month). The overall score uses that month's weights. Each month should total 100%.</p>
        <ul><li><b>KPI-V Renovation:</b> counts in ${onMonths('KPI-V') || 'the renovation months'} only.</li>
        <li><b>KPI-GD Gardens:</b> higher weight in ${onMonths('KPI-GD')} (the main garden rounds), a lower weight in other months.</li>
        <li><b>KPI-HS Hard Surfaces:</b> higher weight in ${onMonths('KPI-HS')} (the main hard surface rounds), a lower weight in other months.</li>
        <li>The other turf KPIs share the rest of each month in proportion to their base weights.</li></ul>
        <p>A KPI with 0% weight in a month shows <b>Not scored this month</b> and does not affect the score. Change weights in Setup, where the <b>Show</b> pick list gives the whole year as a grid or one month as a simple list; <b>Restore model settings</b> returns to the V4 weights.</p>
        <p>To <b>see</b> the weights for a month without changing them, use the <b>Weights shown for</b> pick list on the Model tab (KPI scorecard) or the Model overview (Which service areas count most). It shows the average over the contract year or any one month, and the choice applies to both pages.</p>` },
      { id: 'scoring', title: 'How the score and fee are worked out', body: `
        <ol><li><b>Event score</b> for each KPI at each event: 100 less ${st.eventPoints} per failed standard.</li>
        <li><b>KPI result</b> for the month: average event score (${st.noEventScore} with no event) less confirmed deductions, capped at ${st.capPerStandard} points per standard.</li>
        <li><b>Overall score:</b> KPI results multiplied by this month's weights, divided by the weights of the KPIs assessed (relief moves a KPI's weight to the others).</li>
        <li><b>Fee:</b> ${st.passThreshold} or above pays 100%. Below ${st.passThreshold} the fee reduces ${pc(st.abatementPerPoint)} per full point, capped at ${pc(st.abatementCap)}.</li></ol>
        <p><b>Example:</b> an overall score of 87.0 is 3 full points below ${st.passThreshold}, so ${pc(1 - 3 * st.abatementPerPoint)} of the ${money(st.monthlyFee)} fee is paid and ${money(3 * st.abatementPerPoint * st.monthlyFee)} is withheld.</p>` },
      { id: 'status', title: 'What the status labels mean', body: `
        <dl><dt>Pass</dt><dd>The KPI result is at or above that KPI's pass mark.</dd>
        <dt>Below (number)</dt><dd>The result is below the KPI's pass mark shown.</dd>
        <dt>Not scored this month</dt><dd>The KPI has 0% weight this month, so it is not scored.</dd>
        <dt>Not assessed</dt><dd>Part F relief was ticked for this KPI this month.</dd>
        <dt>Not reported</dt><dd>The month is after the last month reported (Setup).</dd>
        <dt>CRITICAL</dt><dd>A critical standard: any confirmed failure needs a rectification plan whatever the score.</dd></dl>` },
      { id: 'escalation', title: 'Rectification, escalation and incentive', body: `
        <ul><li><b>Rectification plan</b> within 5 working days: any event failure, any critical failure, or ${st.rectificationMonths} consecutive months below ${st.passThreshold}.</li>
        <li><b>Formal performance review:</b> three months below ${st.passThreshold} in any six.</li>
        <li><b>Notice of default:</b> six months below ${st.passThreshold} in any twelve, or a failed rectification plan.</li>
        <li><b>Incentive:</b> ${st.incentiveMonths} or more months at ${st.incentiveScore} or above, with condition trends improving (set this in Setup), releases the incentive pool.</li></ul>
        <p>The full ladder is in the Model tab (Part F).</p>` },
      { id: 'bands', title: 'Annual band reconciliation', body: `
        <p>Bands are declared and reconciled by venue (Schedule 3, Part E). Pick a venue in the top bar, then for each band line enter the tendered lump sum, minimum and maximum quantities, the rate above the maximum and the credit below the minimum, then the quantity logged for the year and the units above the maximum that TAU caused.</p>
        <ul><li>Units above the maximum are paid only where TAU caused them (the lesser of the two).</li>
        <li>Units below the minimum earn the Principal a credit, reduced to ${pc(st.creditShare)} when <b>All met</b> is ticked.</li><li>A shortfall at one venue is not set off against an excess at another. <b>All venues</b> shows each venue's result and the contract total. Bands entered before this change are treated as Mt Smart.</li></ul>` },
      { id: 'venues', title: 'Venues: Mt Smart, North Harbour and Western Springs', body: `
        <p>The contract covers Go Media Stadium Mt Smart, North Harbour Stadium and Western Springs Stadium. Choose a venue in the top bar, or <b>All venues</b> for the contract view.</p>
        <ul><li><b>Performance Model:</b> every event and deduction carries a venue (set on the scorecard and the deduction row). The contract score, fee and abatement always use all three venues together. With one venue chosen, the Dashboard, Events, Monthly and Model overview pages show that venue’s events and deductions only, as a venue score; the Dashboard (All venues) has a Results by venue table.</li>
        <li><b>Financials:</b> each venue has its own budget and claim amounts, which add up to the contract totals. The Monthly Performance Fee is split by the venue shares on the Budget page. Pick a venue to edit its budget or claim amounts; All venues shows the totals and a By venue table. Claim status, dates and evidence apply to the whole monthly claim. Bands are entered and reconciled by venue on the Bands page and the net of all venues is the contract band adjustment; the claim accrual is contract-wide.</li>
        <li><b>Contract dashboard:</b> events, renovation, garden and hard surface work are shown and ticked off venue by venue; turnarounds are measured between events at the same stadium. The indicative event list in Schedule 3 is for Mt Smart; add North Harbour and Western Springs events on the Events page.</li>
        <li>Data entered before venues were added is treated as Mt Smart.</li></ul>` },
      { id: 'home', title: 'Contract dashboard', body: `
        <p>The Contract dashboard opens first and shows the contract at a glance for the contractor and year in the top bar.</p>
        <ul><li><b>Tiles:</b> events delivered, upcoming events, the year-to-date score, programme work done, work orders completed and the value certified.</li>
        <li><b>Needs attention:</b> past events with no readiness scorecard, annual submissions overdue, upcoming events in a renovation window, quick turnarounds and back-to-backs, submissions due in the next 45 days, overdue claims and rectification plans.</li>
        <li><b>Year plan:</b> events, renovation windows, the garden programme, hard surface cleans (from the Monthly Weights), key dates and the monthly score. Click a renovation, garden or hard surface block to mark that month’s work done.</li>
        <li><b>Upcoming events and event history:</b> the indicative event list in Schedule 3, Appendix 1 merged with the events logged on the Events page, with the turnaround type, the date to confirm details (10 working days before) and, for past events, the readiness score.</li>
        <li><b>Key dates:</b> the annual submissions from the Technical Specification (renovation programme, condition reports, budget input reports, the Maintenance &amp; Operations Plan review, the Annual Spray Plan). Tick each one when received.</li></ul>` },
      { id: 'finance', title: 'Financials menu', body: `
        <p>The Financials menu tracks the contract money for the contractor and year chosen in the top bar. All amounts exclude GST.</p>
        <ul><li><b>Summary:</b> annual budget, spend to date, variance, commitments, the year-end forecast and abatement, with a list of items needing attention (claims overdue or awaiting certification, late quotes, missing claim evidence, price items running over budget).</li>
        <li><b>Budget:</b> the year’s budget by price item and month. The Monthly Performance Fee defaults to the fee in Setup; event services can be filled from the event calendar at a rate per event.</li>
        <li><b>Claims:</b> each monthly claim from received to certified to paid, line by line. The Monthly Performance Fee is certified at the Part D percentage from the Performance Model. Payment is due on the chosen day of the month after the claim is received.</li>
        <li><b>Work orders:</b> unscheduled work, event-day works, variations and provisional sums from request to claim, with the 1 working day acknowledgement and 3 working day quote times checked (Schedule 3, cl. 46.7).</li>
        <li><b>Rate adjustments:</b> the annual cost fluctuation adjustment (cl. 52) and the rate card CPI adjustment with its 2% cap (cl. 51).</li></ul>
        <p>Forecast year end = spend to date (certified, or claimed where not yet certified) + the latest accrual + the budget for the months left + approved work orders not yet claimed. Export to Excel saves the summary, budget, claims and work orders.</p>` },
      { id: 'spec', title: 'Specifications menu (Schedules 1, 2 and 3)', body: `
        <p>The Specifications menu holds the three contract schedules, word for word from the Word documents and laid out like the design-led editions: the General Specification (Schedule 1), the Technical Specification (Schedule 2, ${esc((window.SPEC || {}).date || '')}) and the Contract Specific Specification (Schedule 3, including the Contract Performance Model).</p>
        <ul><li><b>Search:</b> type a clause number (16.3), a standard (M1.4) or words (no surprises). Every clause containing all the words is listed, best match first, and the other two schedules show how many matches they have. Click a result to open it with the words highlighted; Back to results returns to the list.</li>
        <li><b>Browse:</b> pick a section from the <b>Go to a section</b> pick list beside the search box, or from the contents. The Technical Specification is grouped into Sports Turf, Gardens, Hard Surfaces, Events and Capital Works; the Contract Specific Specification by its parts. On the contents page each group opens and closes; click its heading to show its sections, or use Open all. The buttons at the bottom of a section turn to the previous or next section.</li>
        <li><b>Clauses open and close:</b> a section first shows its clause headings only (with the number of standards in each). Click a heading to read that clause, choose it from <b>Jump to a clause</b>, or use <b>Open all clauses</b> and <b>Close all</b>; that choice is kept for the schedule. A clause opened from a search result, a link or the Model register opens by itself, and <b>Print section</b> prints every clause.</li>
        <li><b>Links:</b> every “Schedule 1, 2 or 3” reference and every standard number (such as O1.8) in the text is a link. In the Technical Specification each standard links to the Model register, and in the Model tab, Read in spec and the TS section links go the other way.</li>
        <li><b>Appendices:</b> drawings and schedules not in the Word text (Technical Specification Appendices A to D) are in the Word documents and the design-led PDFs.</li></ul>
        <p class="muted small">When a Word document changes, regenerate: <code>python make_ts.py "&lt;Schedule 2&gt;.docx" ts.json</code> then <code>python make_spec_js.py ts.json spec.js</code>; and <code>python make_sched_js.py "&lt;Schedule 1&gt;.docx" "&lt;Schedule 3&gt;.docx" sched.js</code>. Upload spec.js or sched.js.</p>` },
      { id: 'model', title: 'Model and Model overview tabs', body: `
        <p><b>Model</b> lists the KPIs, scoring categories, score to fee table, escalation ladder and all ${M.standards.length} performance standards with their targets and how they are measured. Each part is a section that opens and closes; the KPI scorecard and the standards register start open.</p>
        <ul><li><b>KPI scorecard:</b> the <b>Weights shown for</b> pick list changes the weight column from the year average to any one month. A KPI at 0% that month shows Not scored.</li>
        <li><b>Standards register:</b> narrow it with the <b>KPI</b>, <b>Type</b> (event-scored or critical only) and <b>Category</b> pick lists, or type in <b>Search</b>. The heading shows how many standards match. <b>Clear filters</b> shows all ${M.standards.length} again.</li></ul>
        <p><b>Model overview</b> explains the model in pictures: how a month is scored, the weightings and the escalation steps. It is useful for briefing new staff. Open the sections you want to talk through.</p>
        <ul><li><b>Which service areas count most:</b> use <b>Weights shown for</b> to see the year average or one month, for example a renovation month.</li>
        <li><b>A worked example:</b> choose the <b>Month</b> and the <b>KPI to follow</b> to see that KPI's result worked through to the overall score, the fee and any rectification plan, using the results in this browser.</li></ul>` },
      { id: 'setup', title: 'Setup', body: `
        <p>Each group of settings is a section that opens and closes. Only the reporting section starts open, because it is the one used every month.</p>
        <ul><li><b>Reporting:</b> pick lists for <b>Last month reported</b> and <b>Condition trends</b> (set to Improving once confirmed, for the incentive), the year name, and the first month of the contract year as a month and a year.</li>
        <li><b>Contractor:</b> rename the sample contractor or add another.</li>
        <li><b>Fee, score and scoring settings:</b> monthly fee, pass threshold, abatement, incentive, points and caps.</li>
        <li><b>KPI weightings by month</b> and each KPI's pass mark. The <b>Show</b> pick list gives all months as a grid, or one month as a list with the KPI names, which is easier on a small screen. A month that does not total 100% is marked in the list, and the heading shows <b>check totals</b>.</li>
        <li><b>Data:</b> export to Excel, export and import backups, clear all data, load sample data.</li></ul>
        <p>Settings changed here apply only in this browser. When the model is updated, saved weightings reset once to the new model and a notice explains this; events, deductions and bands are kept.</p>` },
      { id: 'faq', title: 'Common questions', body: `
        <dl><dt>Why does a KPI show 100 when nothing happened?</dt><dd>With no event in a month the event score starts at ${st.noEventScore}; only confirmed deductions reduce it.</dd>
        <dt>Why is the month blank?</dt><dd>It is after the last month reported. Change it in Setup.</dd>
        <dt>My deduction is not counting.</dt><dd>Tick Confirmed by PR, check the month in the top bar, and remember the ${st.capPerStandard}-point cap per standard.</dd>
        <dt>A colleague cannot see my results.</dt><dd>Results stay in your browser. Send them a backup file (Setup &gt; Export backup).</dd>
        <dt>Does the app match the Excel Calculation Sheet?</dt><dd>Yes, it uses the same rules and weights as Calculation Sheet V4. Export to Excel to compare.</dd>
        <dt>A section I used before has gone.</dt><dd>It is closed, not removed. Click its heading, or use Open all at the top right of the page.</dd>
        <dt>I cannot find a standard in the deduction list.</dt><dd>Choose its KPI first; the standard list only shows that KPI's standards. The Model tab register search finds which KPI a standard belongs to.</dd>
        <dt>How do I print the manual?</dt><dd>Use the Print manual button at the top of this page.</dd></dl>` }
    ];
  }
  const helpText = h => (h.title + ' ' + h.body.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ');
  function helpMatches(q) {
    const words = q.toLowerCase().split(/[^a-z0-9-]+/).filter(w => w.length > 2 && !['the', 'and', 'what', 'how', 'why', 'does', 'can', 'for', 'this', 'that', 'with', 'are', 'not', 'when', 'where', 'which', 'who', 'you', 'our', 'have', 'from', 'there', 'will', 'should', 'would'].includes(w));
    if (!words.length) return [];
    return helpSections().map(h => { const t = helpText(h).toLowerCase(); const sc = words.reduce((a, w) => a + (t.split(w).length - 1) + (h.title.toLowerCase().includes(w) ? 3 : 0), 0);
      let snip = ''; const w = words.find(w => t.includes(w)); if (w) { const full = helpText(h), i = full.toLowerCase().indexOf(w); snip = (i > 60 ? '… ' : '') + full.slice(Math.max(0, i - 60), i + 120) + ' …'; }
      return { h, sc, snip, words }; }).filter(x => x.sc > 0).sort((a, b) => b.sc - a.sc).slice(0, 4);
  }
  function renderHits(q) {
    const box = $('#helpHits'); if (!box) return;
    const ask = $('#ask'); if (ask) ask.classList.toggle('has-q', !!q.trim());
    const hits = helpMatches(q);
    const mark = (txt, words) => words.reduce((a, w) => a.replace(new RegExp('(' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'ig'), '<mark>$1</mark>'), esc(txt));
    box.innerHTML = !q.trim() ? '' : hits.length ? `<div class="small muted">These parts of the manual may answer your question:</div>${hits.map(x => `<a href="#help" data-helpgo="${x.h.id}"><b>${esc(x.h.title)}</b><div class="small">${mark(x.snip, x.words)}</div></a>`).join('')}`
      : '<div class="small muted">No matching section in the manual. Send the question below.</div>';
  }
  function vHelp() {
    const secs = helpSections();
    return `
    <div class="card help-ask" id="ask"><div class="help-topics-head"><h2>Help: ask a question</h2><button class="btn" data-act="print">Print manual</button></div>
      <textarea id="helpQ" placeholder="Type your question, e.g. why is KPI-V not scored in October? Matching help topics appear below as you type." aria-label="Your question"></textarea>
      <div id="helpHits" class="help-hits" aria-live="polite"></div>
      <div class="help-send"><label class="field">Your name<input type="text" id="helpName" autocomplete="name"></label><label class="field">Your email (for the reply)<input type="email" id="helpEmail" autocomplete="email"></label><button class="btn primary" data-act="sendQ" title="Sent to Greenspace Consulting with the page and month you were on">Send question</button></div></div>
    <div class="help-topics">
      <div class="help-topics-head"><h2>Help topics</h2><div class="row"><button class="btn" data-act="helpOpenAll">Expand all</button><button class="btn" data-act="helpCloseAll">Collapse all</button></div></div>
      <div class="help-list">${secs.map(h => `<details class="help-sec" id="help-${h.id}"><summary><span>${esc(h.title)}</span></summary><div class="help-body">${h.body}</div></details>`).join('')}</div>
    </div>`;
  }
  let lastView = 'dashboard';
  async function sendQuestion(btn) {
    const q = ($('#helpQ').value || '').trim(), name = ($('#helpName').value || '').trim(), email = ($('#helpEmail').value || '').trim();
    if (!q) { toast('Type your question first'); $('#helpQ').focus(); return; }
    const ctx = `Page: ${lastView} · Contractor: ${S.ui.contractor} · Year: ${yearObj().name} · Month: ${S.ui.month} · App: ${M.version}`;
    const body = new URLSearchParams({ 'form-name': 'app-question', 'bot-field': '', name, email, question: q, context: ctx });
    btn.disabled = true;
    try {
      const r = await fetch('/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: body.toString() });
      if (!r.ok) throw new Error(r.status);
      $('#helpQ').value = ''; renderHits(''); toast('Question sent. Thank you.');
    } catch (e) {
      location.href = `mailto:${HELP_EMAIL}?subject=${encodeURIComponent('Stadium Performance Model question')}&body=${encodeURIComponent(q + '\n\n' + (name ? 'From: ' + name + (email ? ' <' + email + '>' : '') + '\n' : '') + ctx)}`;
      toast('Opening your email to send the question');
    } finally { btn.disabled = false; }
  }

  /* ---------- contract documents: magazine-style readers with search
     Schedule 1 General Specification and Schedule 3 Contract Specific Specification (sched.js),
     Schedule 2 Technical Specification (spec.js); all built from the Word files ---------- */
  const SP = window.SPEC || { sections: [] }, SCH = window.SCHEDS || {};
  const STD = Object.fromEntries(M.standards.map(s => [s.ref, s]));
  const specKpis = s => s.n ? M.kpis.filter(k => String(k.ts).split(/,\s*/).includes(s.n)) : [];
  const partGroups = data => [...new Set((data.sections || []).map(s => s.part))].map((p, i) => ({ id: 'p' + i, name: p || 'Sections', note: '', has: s => s.part === p }));
  const DOCS = {
    general: { id: 'general', data: SCH.general || { sections: [] }, sched: 'Schedule 1', name: 'General Specification', short: 'General spec',
      intro: 'The general requirements for the contract: relationship, personnel, communication, reporting, site rules, waste, records and completion.', groups: null },
    spec: { id: 'spec', data: SP, sched: 'Schedule 2', name: 'Technical Specification', short: 'Technical spec',
      intro: 'The outcome, performance standards, measurement method and KPI link for each service area.',
      groups: [
        { id: 'turf', name: 'Sports Turf', note: 'Sections 1 to 13 and Appendices A to D', has: s => (s.n && +s.n <= 13) || !!s.app },
        { id: 'gardens', name: 'Gardens', note: 'Section 14', has: s => s.n === '14' },
        { id: 'hard', name: 'Hard Surfaces', note: 'Section 15', has: s => s.n === '15' },
        { id: 'events', name: 'Events', note: 'Section 16', has: s => s.n === '16' },
        { id: 'capital', name: 'Capital Works', note: 'Section 17', has: s => s.n === '17' }] },
    contract: { id: 'contract', data: SCH.contract || { sections: [] }, sched: 'Schedule 3', name: 'Contract Specific Specification', short: 'Contract specific spec',
      intro: 'The services, health and safety, environment, management plans, work management, price and payment, the Contract Performance Model, auditing and term.', groups: null }
  };
  DOCS.contract.groups = partGroups(DOCS.contract.data);
  Object.values(DOCS).forEach(doc => {
    doc.secs = doc.data.sections || [];
    doc.groups = doc.groups || [{ id: 'all', name: doc.name, note: `Sections 1 to ${doc.secs.filter(s => s.n).length}`, has: () => true }];
    doc.order = doc.groups.flatMap(g => doc.secs.filter(g.has).sort((x, y) => (x.app ? 1 : 0) - (y.app ? 1 : 0)));
    doc.secs.forEach((s, i) => { s.key = s.n || 'A' + s.app; s.i = i; });
    const subText = u => ((u.n || '') + ' ' + (u.auto ? '' : u.t) + ' ' + u.b.map(b => b[0] === 't' ? b[1].map(r => r.join(' ')).join(' ') : b[0] === 'c' ? b[1] + ' ' + b[2] : b[1]).join(' ')).replace(/\s+/g, ' ');
    doc.idx = doc.secs.flatMap(s => s.subs.map((u, j) => { const text = subText(u); return { s, u, j, text, low: text.toLowerCase() }; }));
  });
  const docSt = id => { S.ui.docs = S.ui.docs || {}; return (S.ui.docs[id] = S.ui.docs[id] || { sec: '', q: '', hl: '' }); };
  const groupOf = (doc, s) => doc.groups.find(g => g.has(s)) || doc.groups[0];
  const secLabel = (doc, s) => s.n ? 'Section ' + s.n : 'Appendix ' + s.app;
  const secNum = s => s.n || s.app;
  const findSec = (doc, key) => key ? (doc.secs.find(s => s.key === key) || doc.secs.find(s => s.n === key || s.app === key)) : null;
  const subId = (doc, s, j) => `${doc.id}-${s.i}-${j}`;
  const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const qWords = q => (q || '').toLowerCase().split(/\s+/).filter(w => w.length > 1);
  function hl(text, ws) {
    let h = esc(text);
    if (ws && ws.length) h = h.replace(new RegExp('(' + ws.map(w => reEsc(esc(w))).join('|') + ')', 'gi'), '<mark>$1</mark>');
    return h;
  }
  // Links between the schedules, and standard numbers to the Technical Specification
  const XREF = /(Schedule\s*1\s*[-–]\s*General Specification|Schedule\s*2\s*[-–]\s*Technical Specification(?:,\s*(?:Section|Appendix)\s+[0-9A-D]+)?|Schedule\s*3\s*[-–]\s*Contract[- ]Specific Specification|\b(?:GD|HS|[MLIGNRTPVOCU])\d{1,2}\.\d{1,2}\b)/g;
  function rich(text, ws, docId) {
    const parts = String(text || '').split(XREF);
    return parts.map((p, i) => {
      if (i % 2 === 0) return hl(p, ws);
      let m;
      if (/^Schedule\s*1/.test(p)) return docId === 'general' ? hl(p, ws) : `<a href="#general" data-docgo="general|">${hl(p, ws)}</a>`;
      if (/^Schedule\s*3/.test(p)) return docId === 'contract' ? hl(p, ws) : `<a href="#contract" data-docgo="contract|">${hl(p, ws)}</a>`;
      if ((m = p.match(/^Schedule\s*2.*?(?:Section|Appendix)\s+([0-9A-D]+)$/))) return `<a href="#spec" data-docgo="spec|${esc(m[1])}">${hl(p, ws)}</a>`;
      if (/^Schedule\s*2/.test(p)) return `<a href="#spec" data-docgo="spec|">${hl(p, ws)}</a>`;
      if (STD[p] && docId !== 'spec') return `<a href="#spec" data-specstd="${esc(p)}" title="${esc(STD[p].name)}">${hl(p, ws)}</a>`;
      return hl(p, ws);
    }).join('');
  }
  const cellHtml = (t, ws, docId) => {
    const lines = String(t || '').split('\n'), items = lines.filter(l => l.startsWith('• '));
    if (!items.length) return lines.map(l => rich(l, ws, docId)).join('<br>');
    return lines.filter(l => !l.startsWith('• ')).map(l => `<div>${rich(l, ws, docId)}</div>`).join('') + `<ul>${items.map(l => `<li>${rich(l.slice(2), ws, docId)}</li>`).join('')}</ul>`;
  };
  function docBlocks(blocks, ws, docId) {
    let h = '', list = [];
    const flush = () => { if (list.length) { h += `<ul class="sp-list">${list.map(t => { const m = t.match(/^([a-z]{1,3}|[ivx]+)\)\s+(.*)$/); return m ? `<li class="lab"><span>${m[1]})</span><span>${rich(m[2], ws, docId)}</span></li>` : `<li>${rich(t, ws, docId)}</li>`; }).join('')}</ul>`; list = []; } };
    for (const [type, v, v2] of blocks) {
      if (type === 'l') { list.push(v); continue; }
      flush();
      if (type === 'p') { h += `<p class="${/:$/.test(v) && v.length < 110 ? 'sp-lead' : ''}">${rich(v, ws, docId)}</p>`; continue; }
      if (type === 'c') { h += `<div class="sp-subcl"><span class="sp-subn">${esc(v)}</span><p>${rich(v2, ws, docId)}</p></div>`; continue; }
      if (type === 'h') { h += `<div class="sp-caption">${hl(v, ws)}</div>`; continue; }
      const rows = v, head = rows[0] || [];
      if (head.length >= 6 && /ref/i.test(head[0])) {
        h += `<div class="sp-stds">${rows.slice(1).map(r => {
          const st = STD[r[0]];
          return `<article class="sp-std" id="spec-std-${esc(r[0])}"><header><span class="sp-ref">${hl(r[0], ws)}</span><b>${hl(r[1], ws)}</b>${st && st.critical ? '<span class="sp-crit">Critical</span>' : ''}${st && st.event ? '<span class="sp-tag">Event-scored</span>' : ''}</header>
            <div class="sp-target">${cellHtml(r[2], ws, docId)}</div>
            <dl class="sp-meta"><dt>${esc(head[3] || 'Applies')}</dt><dd>${cellHtml(r[3], ws, docId)}</dd><dt>${esc(head[4] || 'Method')}</dt><dd>${cellHtml(r[4], ws, docId)}</dd><dt>${esc(head[5] || 'By')}</dt><dd>${cellHtml(r[5], ws, docId)}</dd>${r[6] ? `<dt>${esc(head[6] || 'KPI link')}</dt><dd>${cellHtml(r[6], ws, docId)}</dd>` : ''}</dl>
            ${st ? `<a class="sp-go no-print" href="#model" data-stdgo="${esc(r[0])}">See in the Model register</a>` : ''}</article>`;
        }).join('')}</div>`;
      } else if (head.length === 2 && /^item$/i.test(head[0])) {
        h += `<dl class="sp-facts">${rows.slice(1).map(r => `<dt>${hl(r[0], ws)}</dt><dd>${cellHtml(r[1], ws, docId)}</dd>`).join('')}</dl>`;
      } else {
        // Group rows: a first cell with the other cells empty becomes a band across the table
        h += `<div class="tablebox"><table class="t sp-table"><thead><tr>${head.map(c => `<th>${hl(c, ws)}</th>`).join('')}</tr></thead><tbody>${rows.slice(1).map(r => r.length > 1 && r[0] && r.slice(1).every(c => !c) ? `<tr class="sp-band"><td colspan="${head.length}">${hl(r[0], ws)}</td></tr>` : `<tr>${r.map(c => `<td class="txt">${cellHtml(c, ws, docId)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
      }
    }
    flush();
    return h;
  }
  function docSearch(doc, q) {
    const ws = qWords(q); if (!ws.length) return [];
    const code = (q || '').trim().toUpperCase(), qt = (q || '').trim();
    return doc.idx.map(x => {
      if (!ws.every(w => x.low.includes(w))) return null;
      const score = ws.reduce((a, w) => a + x.low.split(w).length - 1, 0) + (ws.every(w => ((x.u.auto ? '' : x.u.t) + ' ' + x.s.t).toLowerCase().includes(w)) ? 20 : 0) + (x.u.n === qt ? 50 : 0) + (STD[code] && x.text.includes(code) ? 30 : 0);
      return { ...x, score };
    }).filter(Boolean).sort((a, b) => b.score - a.score);
  }
  function snippet(text, ws) {
    const low = text.toLowerCase(), i = Math.max(0, Math.min(...ws.map(w => { const j = low.indexOf(w); return j < 0 ? Infinity : j; })));
    const a = Math.max(0, i - 70), b = Math.min(text.length, i + 170);
    return (a ? '… ' : '') + hl(text.slice(a, b), ws) + (b < text.length ? ' …' : '');
  }
  function hitsHtml(doc, q) {
    const ws = qWords(q); if (!ws.length) return '';
    const hits = docSearch(doc, q);
    const others = Object.values(DOCS).filter(d => d !== doc).map(d => [d, docSearch(d, q).length]).filter(([, n]) => n);
    const elsewhere = others.length ? `<div class="sp-else small">Also found in ${others.map(([d, n]) => `<a href="#${d.id}" data-docsearch="${d.id}">${esc(d.short)} (${n})</a>`).join(', ')}</div>` : '';
    if (!hits.length) return `<p class="muted small sp-nohit">No clause in the ${esc(doc.name)} contains ${ws.map(w => `“${esc(w)}”`).join(' and ')}.</p>${elsewhere}`;
    return `<div class="sp-hits-head small muted">${hits.length} clause${hits.length === 1 ? '' : 's'} found${hits.length > 40 ? ', showing the best 40' : ''}</div>${elsewhere}
      <ol class="sp-hits">${hits.slice(0, 40).map(x => `<li><a href="#${doc.id}" data-docgo="${doc.id}|${esc(x.s.key)}|${x.j}" data-fromhits="1"><span class="sp-hit-ref">${esc(x.u.n || secNum(x.s))}</span><span><b>${x.u.auto ? esc(x.s.t) : hl(x.u.t, ws)}</b> <span class="muted small">${esc(secLabel(doc, x.s))}${x.u.auto ? '' : ' · ' + esc(x.s.t)}</span><span class="sp-snip">${snippet(x.text, ws)}</span></span></a></li>`).join('')}</ol>`;
  }
  function renderDocHits(id, q) {
    const st = docSt(id); st.q = q; save();
    const box = $('#docHits'); if (box) box.innerHTML = hitsHtml(DOCS[id], q);
    const lay = $('.sp-layout'); if (lay) lay.hidden = !!qWords(q).length;
  }
  function vDoc(id) {
    const doc = DOCS[id], st = docSt(id), cur = findSec(doc, st.sec) || null, q = st.q || '', ws = qWords(st.hl || '');
    const curG = cur ? groupOf(doc, cur) : null, multi = doc.groups.length > 1;
    const tocLink = s => `<a href="#${id}" data-docgo="${id}|${esc(s.key)}" class="${cur === s ? 'on' : ''}${s.subs.length ? '' : ' empty'}"><span class="sp-num">${esc(secNum(s))}</span><span>${esc(s.t)}</span></a>`;
    const tocGroup = g => { const ss = doc.secs.filter(g.has), main = ss.filter(s => s.n), apps = ss.filter(s => s.app);
      const inner = main.map(tocLink).join('') + (apps.length ? `<div class="sp-tsub">Appendices</div>${apps.map(tocLink).join('')}` : '');
      return multi ? `<details class="sp-tg" ${!cur || curG === g ? 'open' : ''}><summary>${esc(g.name)}${g.note ? `<span>${esc(g.note)}</span>` : ''}</summary>${inner}</details>` : inner; };
    const idx = cur ? doc.order.indexOf(cur) : -1, prev = doc.order[idx - 1], next = doc.order[idx + 1];
    const kNote = g => {
      if (id !== 'spec') return '';
      const ids = [...new Set(doc.secs.filter(g.has).flatMap(s => specKpis(s).map(k => k.id)))]; if (!ids.length) return '';
      if (ids.length > 1) return ` · ${ids.length} KPIs`;
      const others = String(KPI[ids[0]].ts).split(/,\s*/).filter(n => !g.has({ n }));
      return others.length ? ` · feeds ${ids[0]} with Section${others.length > 1 ? 's' : ''} ${others.join(' and ')}` : ` · ${ids[0]}, ${pc(C.avgWeight(cfg(), ids[0]))} avg weight`;
    };
    const card = s => { const ks = id === 'spec' ? specKpis(s) : [];
      return `<a href="#${id}" data-docgo="${id}|${esc(s.key)}" class="sp-ccard${s.subs.length ? '' : ' empty'}${s.app ? ' app' : ''}"><span class="sp-cnum">${esc(secNum(s))}</span><span class="sp-ctitle">${esc(s.t)}</span><span class="sp-cmeta">${s.n ? '' : 'Appendix · '}${s.subs.length ? s.subs.length + ' clause' + (s.subs.length === 1 ? '' : 's') : 'In the Word document'}${ks.length ? ' · ' + ks.map(k => k.id).join(', ') : ''}</span></a>`; };
    let pane;
    if (!cur) {
      pane = `<div class="sp-contents"><div class="flex-between"><h2 class="sp-h2">Contents</h2>${multi ? foldBtns : ''}</div>${multi ? '<p class="muted small no-print" style="margin:0 0 10px">Click a heading to show its sections, or use the Go to pick list above.</p>' : ''}${doc.groups.map(g => { const ss = doc.secs.filter(g.has), main = ss.filter(s => s.n), apps = ss.filter(s => s.app);
        const nCl = ss.reduce((a, s) => a + s.subs.length, 0);
        const body = `${main.length ? `<div class="sp-cgrid${id !== 'spec' ? ' compact' : ''}">${main.map(card).join('')}</div>` : ''}${apps.length ? `${main.length ? '<div class="sp-tsub">Appendices</div>' : ''}<div class="sp-cgrid${id !== 'spec' ? ' compact' : ''}">${apps.map(card).join('')}</div>` : ''}`;
        const fid = 'doc-' + id + '-' + doc.groups.indexOf(g);
        return multi ? `<details class="sp-group" data-fold="${fid}" ${foldOpen(fid, false) ? 'open' : ''}><summary class="sp-ghead"><h3>${esc(g.name)}</h3><span class="muted small">${g.note ? esc(g.note) + ' · ' : ''}${(n => n + ' section' + (n === 1 ? '' : 's'))(ss.filter(x => x.subs.length).length)} · ${nCl} clauses${kNote(g)}</span></summary>${body}</details>` : `<section class="sp-group">${body}</section>`; }).join('')}</div>`;
    } else {
      const ks = id === 'spec' ? specKpis(cur) : [];
      pane = `<article class="sp-section">
        <header class="sp-banner"><div class="sp-bnum">${esc(secNum(cur))}</div><div><div class="sp-kicker">${esc(multi ? groupOf(doc, cur).name : doc.sched)} · ${esc(secLabel(doc, cur))}</div><h2>${esc(cur.t)}</h2>
          ${ks.length ? `<div class="sp-kpis">${ks.map(k => `<a href="#model" data-kpigo="${k.id}" class="sp-kchip">${k.id} ${esc(k.name)} · ${pc(C.avgWeight(cfg(), k.id))} avg weight</a>`).join('')}</div>` : ''}</div></header>
        ${cur.subs.some(u => !u.auto) ? `<nav class="sp-subnav no-print"><select data-docclause aria-label="Jump to a clause in this section"><option value="">Jump to a clause (${cur.subs.filter(u => !u.auto).length})</option>${cur.subs.map((u, j) => u.auto ? '' : `<option value="${subId(doc, cur, j)}">${esc(u.n)} ${esc(u.t)}</option>`).join('')}</select><button class="btn" data-act="docOpenAll" data-doc="${id}">Open all clauses</button><button class="btn" data-act="docCloseAll" data-doc="${id}">Close all</button></nav>` : ''}
        ${cur.subs.length ? '' : `<p class="muted sp-empty">${cur.n ? 'This section is not used in this contract.' : 'This appendix is drawings and schedules. Open it in the Word document or the design-led PDF.'}</p>`}
        ${cur.subs.map((u, j) => u.auto
          ? `<section class="sp-clause sp-auto" id="${subId(doc, cur, j)}">${u.n ? `<span class="sp-cn">${esc(u.n)}</span>` : ''}<div>${docBlocks(u.b, ws, id)}</div></section>`
          : (() => { const body = docBlocks(u.b, ws, id), tt = hl(u.t, ws), nStd = u.b.reduce((a, b) => a + (b[0] === 't' && (b[1][0] || []).length >= 6 && /ref/i.test(b[1][0][0]) ? b[1].length - 1 : 0), 0);
            return `<details class="sp-clause" id="${subId(doc, cur, j)}" ${st.open === 'all' || (ws.length && (body + tt).includes('<mark>')) ? 'open' : ''}><summary><h3>${u.n ? `<span class="sp-cn">${esc(u.n)}</span>` : ''}<span>${tt}</span>${nStd ? `<span class="sp-cmeta">${nStd} standard${nStd === 1 ? '' : 's'}</span>` : ''}</h3></summary>${body}</details>`; })()).join('')}
        <footer class="sp-pager no-print">${prev ? `<a class="btn" href="#${id}" data-docgo="${id}|${esc(prev.key)}">← ${esc(secNum(prev))} ${esc(prev.t)}</a>` : '<span></span>'}<a class="btn" href="#${id}" data-docgo="${id}|">Contents</a>${next ? `<a class="btn" href="#${id}" data-docgo="${id}|${esc(next.key)}">${esc(secNum(next))} ${esc(next.t)} →</a>` : '<span></span>'}</footer>
      </article>`;
    }
    const nClause = doc.idx.length, nSec = doc.secs.filter(s => s.n && s.subs.length).length;
    const others = Object.values(DOCS).filter(d => d !== doc);
    return `
    <header class="sp-cover sp-${id}">
      <div><div class="sp-kicker">${esc(doc.sched)} · Auckland Stadiums Maintenance</div><h1>${esc(doc.name.replace(/ Specification$/, ''))} <em>Specification</em></h1>
        <p>${esc(doc.data.status || '')} · ${esc(doc.data.date || '')} · Tātaki Auckland Unlimited</p><p class="sp-intro">${esc(doc.intro)}</p>
        <div class="sp-others no-print">${others.map(d => `<a href="#${d.id}">${esc(d.sched)} · ${esc(d.short)}</a>`).join('')}</div></div>
      <dl class="sp-stats"><div><dt>Sections</dt><dd>${nSec}</dd></div><div><dt>Clauses</dt><dd>${nClause}</dd></div>${id === 'spec' ? `<div><dt>Standards</dt><dd>${M.standards.length}</dd></div>` : `<div><dt>Appendices</dt><dd>${doc.secs.filter(s => s.app).length}</dd></div>`}</dl>
    </header>
    ${howTo('doc', `The ${doc.name} (${doc.sched}), word for word from the Word document. References to another schedule, and standard numbers such as M1.4, are links.`,
      [['Search', 'Type a clause number (e.g. 16.3), a standard (e.g. GD1.5) or words (e.g. no surprises). Every matching clause is listed with the words highlighted, and the other schedules show how many matches they have.'],
       ['Browse', 'Pick a section from the <b>Go to a section</b> list beside the search box, or from the contents. In a section, clauses start closed: click a clause heading to read it, use <b>Jump to a clause</b>, or <b>Open all clauses</b>. The buttons at the bottom turn to the previous or next section.'],
       ['Move between schedules', 'Use the links under the title, the Specifications menu, or any “Schedule 1, 2 or 3” reference in the text.'],
       ['Print', 'Print section prints the whole section on screen, with every clause open.']])}
    <div class="card sp-search no-print"><input type="search" id="docQ" data-doc="${id}" placeholder="Search the ${esc(doc.name)}: a clause (16.3), a standard (GD1.5) or words" value="${esc(q)}" aria-label="Search the ${esc(doc.name)}" autocomplete="off">
      <select data-docsec="${id}" aria-label="Go to a section of the ${esc(doc.name)}"><option value="">${cur ? 'Contents' : 'Go to a section'}</option>${doc.groups.map(g => { const ss = doc.secs.filter(g.has).filter(x => x.subs.length); const o = ss.map(x => `<option value="${esc(x.key)}" ${cur === x ? 'selected' : ''}>${esc(secNum(x))} ${esc(x.t)}</option>`).join(''); return multi ? `<optgroup label="${esc(g.name)}">${o}</optgroup>` : o; }).join('')}</select>
      ${cur ? '<button class="btn" data-act="docPrint">Print section</button>' : ''}<div id="docHits" aria-live="polite">${hitsHtml(doc, q)}</div></div>
    <div class="sp-layout${cur ? '' : ' full'}" ${qWords(q).length ? 'hidden' : ''}>
      ${cur ? `<nav class="sp-toc no-print" aria-label="${esc(doc.name)} sections"><a href="#${id}" data-docgo="${id}|"><span class="sp-num">≡</span><span>Contents</span></a>${doc.groups.map(tocGroup).join('')}</nav>` : ''}
      <div class="sp-pane">${ws.length && cur ? `<div class="sp-hlnote no-print">Highlighting <mark>${esc(st.hl)}</mark> <button class="btn" data-act="docClearHl" data-doc="${id}">Clear</button> <button class="btn" data-act="docBack" data-doc="${id}">Back to results</button></div>` : ''}${pane}</div>
    </div>`;
  }
  const vGeneral = () => vDoc('general'), vSpec = () => vDoc('spec'), vContract = () => vDoc('contract');
  // Open a document at a section and clause
  function docGo(id, key, j, hlFromSearch) {
    const st = docSt(id), found = findSec(DOCS[id], key); key = found ? found.key : '';
    if (hlFromSearch) { st.hl = st.q; st.q = ''; } else if (key !== st.sec || j == null) { st.hl = ''; st.q = ''; }
    st.sec = key; save();
    if (location.hash !== '#' + id) history.replaceState(null, '', '#' + id);
    route();
    const doc = DOCS[id], s = findSec(doc, key);
    const el = s && j != null && j !== '' ? (typeof j === 'string' && j.startsWith('spec-std-') ? document.getElementById(j) : document.getElementById(subId(doc, s, +j))) : document.querySelector('.sp-layout');
    if (el) { const dt = el.closest('details.sp-clause'); if (dt) dt.open = true; el.scrollIntoView({ behavior: 'smooth', block: 'start' }); if (j != null && j !== '') { el.classList.add('help-flash'); setTimeout(() => el.classList.remove('help-flash'), 1600); } }
  }
  const specSecOfStd = ref => { const s = SP.sections.find(s => s.subs.some(u => u.b.some(([t, v]) => t === 't' && v.some(r => r[0] === ref)))); return s ? (s.n || s.app) : ''; };

  /* ---------- Financials: budget, claims, work orders and variations, rate adjustments
     Built on Schedule 3 Price & Basis of Payment (clauses 42 to 52) and the Performance Model fee results. ---------- */
  const FIN_LINES = [
    { id: 'fee', name: 'Monthly Performance Fee', note: 'Annual lump sums ÷ 12, abated under Part D (cl. 43.2a, 46.1)' },
    { id: 'events', name: 'Event services', note: 'Rate per event within the event band (cl. 43.2b)' },
    { id: 'sor', name: 'Schedule of Rates work', note: 'Unit, staff and plant rates (cl. 43.2d)' },
    { id: 'prod', name: 'Products and materials', note: 'Tendered product rates (cl. 43.2e)' },
    { id: 'unsched', name: 'Unscheduled works and variations', note: 'Quoted or rate card work (cl. 46.5, 50)' },
    { id: 'prov', name: 'Provisional sums', note: 'At the Principal’s discretion (cl. 43.2f)' },
    { id: 'band', name: 'Band adjustments', note: 'Annual, after the Part E review (cl. 49.4)' }];
  const CLAIM_ST = ['Not received', 'Received', 'Under review', 'Certified', 'Paid'];
  const WO_TYPES = ['Unscheduled work', 'Event-day works', 'Variation', 'Provisional sum', 'Schedule of Rates'];
  const WO_ST = ['Requested', 'Quoted', 'Approved', 'Declined', 'Completed', 'Claimed'];
  const WO_LINE = { 'Unscheduled work': 'unsched', 'Event-day works': 'unsched', 'Variation': 'unsched', 'Provisional sum': 'prov', 'Schedule of Rates': 'sor' };
  const num = v => (v === '' || v == null || isNaN(+v)) ? null : +v;
  const sum = a => a.reduce((x, y) => x + (num(y) || 0), 0);
  const MON = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };
  const monthEnd = mo => { const [m, y] = mo.split('-'); return new Date(+y, MON[m] + 1, 0); };
  const isoD = d => d ? new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10) : '';
  const fmtD = s => s ? new Date(s + 'T00:00').toLocaleDateString('en-NZ', { day: 'numeric', month: 'short', year: 'numeric' }) : '–';
  const today = () => isoD(new Date());
  function workDays(a, b) { // working days from a to b (Mon to Fri, excluding a)
    if (!a || !b) return null; let d = new Date(a + 'T00:00'), e = new Date(b + 'T00:00'), n = 0; if (e < d) return 0;
    while (d < e) { d.setDate(d.getDate() + 1); const w = d.getDay(); if (w && w < 6) n++; } return n;
  }
  function fin() {
    const d = yd();
    if (!d.fin) d.fin = { budget: {}, claims: {}, wos: [], adj: { base: {}, now: {} }, payDay: 20, eventRate: '' };
    finMigrate(d.fin);
    if (!d.fin.seeded && !S.sampleCleared && window.SAMPLE && S.ui.contractor === SAMPLE.contractor && !d.fin.wos.length && !Object.keys(d.fin.claims).length) seedFin(d.fin);
    return d.fin;
  }
  // Older single-venue data: budget lines and claim amounts at the top level belong to Mt Smart
  function finMigrate(f) {
    const isLine = k => FIN_LINES.some(l => l.id === k);
    if (f.budget && Object.keys(f.budget).some(isLine)) f.budget = { GMS: f.budget };
    Object.values(f.claims || {}).forEach(c => { if (c.amounts && Object.keys(c.amounts).some(isLine)) c.amounts = { GMS: c.amounts }; });
    (f.wos || []).forEach(w => { if (!w.venue) w.venue = 'GMS'; });
    if (!f.feeSplit) f.feeSplit = { GMS: 0.45, NHS: 0.3, WSS: 0.25 };
  }
  const VSCALE = { GMS: 1, NHS: 0.6, WSS: 0.45 };
  function seedFin(f) {
    const ms = months(), fee = cfg().settings.monthlyFee || 0;
    const evN = mo => (yd().events || []).filter(e => e.month === mo).length;
    f.eventRate = 4200;
    const base = { events: ms.map(mo => Math.max(1, evN(mo)) * 4200), sor: ms.map((_, i) => [6000, 6000, 9000, 14000, 22000, 9000, 6000, 6000, 18000, 6000, 6000, 6000][i] || 6000),
      prod: ms.map((_, i) => [3000, 3000, 6000, 9000, 15000, 4000, 3000, 3000, 12000, 3000, 3000, 3000][i] || 3000), unsched: ms.map(() => 4000), prov: ms.map(() => 2500), band: ms.map((_, i) => i === ms.length - 1 ? 15000 : 0) };
    f.feeSplit = { GMS: 0.45, NHS: 0.3, WSS: 0.25 };
    f.budget = Object.fromEntries(VENUES.map(v => [v.id, { fee: ms.map(() => Math.round(fee * f.feeSplit[v.id])),
      ...Object.fromEntries(Object.entries(base).map(([k, arr]) => [k, k === 'events' && v.id !== 'GMS' ? ms.map((_, i) => [0, 4200, 0, 4200, 0, 0, 4200, 0, 4200, 0, 4200, 0][i] * (v.id === 'NHS' ? 1 : 0.5)) : k === 'band' && v.id !== 'GMS' ? ms.map(() => 0) : arr.map(x => Math.round(x * (k === 'events' ? 1 : VSCALE[v.id]) / 100) * 100)]))}]));
    const st = ['Paid', 'Paid', 'Certified', 'Under review', 'Received'];
    ms.slice(0, 5).forEach((mo, i) => {
      const e = monthEnd(mo), rec = new Date(e); rec.setDate(rec.getDate() + 5);
      if (rec > new Date()) return;  // no sample claim before it could have been received
      const cert = new Date(rec); cert.setDate(cert.getDate() + 9); const paid = new Date(e.getFullYear(), e.getMonth() + 1, 20);
      const a = { events: Math.max(1, evN(mo)) * 4200, sor: [5400, 7100, 10250, 16900, 8800][i], prod: [2600, 3900, 6400, 11800, 5200][i], unsched: [0, 6850, 3200, 12400, 0][i], prov: [0, 0, 2500, 0, 0][i] };
      const certd = i < 3 ? { ...a, sor: a.sor - [0, 450, 0][i], unsched: a.unsched - [0, 0, 600][i] } : {};
      f.claims[mo] = { status: st[i], received: isoD(rec), certified: i < 3 ? isoD(cert) : '', paid: i < 2 ? isoD(paid) : '', accrual: i === 4 ? 3800 : '',
        amounts: Object.fromEntries(VENUES.map(vn => [vn.id, Object.fromEntries(Object.entries(a).map(([k, v]) => { const x = k === 'events' ? (vn.id === 'GMS' ? v : vn.id === 'NHS' && i % 2 ? 4200 : 0) : Math.round(v * VSCALE[vn.id] / 10) * 10, cx = certd[k] == null ? '' : k === 'events' ? x : Math.round(certd[k] * VSCALE[vn.id] / 10) * 10; return [k, { claimed: x, certified: cx }]; }))])),
        checks: { nc: i < 4, asset: i < 4, accrual: i !== 3 }, note: ['', 'SoR R4.2 coring quantity reduced to the measured area.', 'Provisional sum for drainage investigation released.', '', ''][i] };
    });
    const m = ms;
    f.wos = [
      { id: 'wo1', ref: 'WO-001', title: 'Replace worn goalmouth turf, GMS #1 (south)', type: 'Unscheduled work', requested: isoD(new Date(monthEnd(m[0]).getTime() - 12 * 864e5)), acked: '', quoted: '', quote: 6850, approved: 6850, status: 'Claimed', claimed: m[1], note: '' },
      { id: 'wo2', ref: 'WO-002', title: 'Event-day divot crew, double header', type: 'Event-day works', requested: isoD(new Date(monthEnd(m[2]).getTime() - 20 * 864e5)), acked: '', quoted: '', quote: 3200, approved: 3200, status: 'Claimed', claimed: m[2], note: '' },
      { id: 'wo3', ref: 'WO-003', title: 'Drainage repair at the northern touchline', type: 'Variation', requested: isoD(new Date(monthEnd(m[3]).getTime() - 18 * 864e5)), acked: '', quoted: '', quote: 12400, approved: 12400, status: 'Claimed', claimed: m[3], note: 'Valued from the Schedule of Rates (cl. 50.1a).' },
      { id: 'wo4', ref: 'WO-004', title: 'Concert turf protection: lay and lift flooring', type: 'Event-day works', requested: isoD(new Date(monthEnd(m[4]).getTime() - 25 * 864e5)), acked: '', quoted: '', quote: 18600, approved: 17900, status: 'Approved', claimed: '', note: 'Negotiated down from the quote.' },
      { id: 'wo5', ref: 'WO-005', title: 'Hedge renewal, main entrance garden', type: 'Unscheduled work', requested: isoD(new Date(monthEnd(m[4]).getTime() - 6 * 864e5)), acked: '', quoted: '', quote: '', approved: '', status: 'Requested', claimed: '', note: '' }];
    ['GMS', 'GMS', 'NHS', 'GMS', 'WSS'].forEach((v, i) => { f.wos[i].venue = v; });
    f.wos[2].title = 'Drainage repair at the northern touchline, North Harbour';
    f.wos.forEach((w, i) => { const r = new Date(w.requested + 'T00:00'); const ak = new Date(r); ak.setDate(ak.getDate() + [1, 1, 3, 1, 1][i]); const q = new Date(r); q.setDate(q.getDate() + [3, 2, 7, 4, 0][i]);
      w.acked = isoD(ak); w.quoted = i === 4 ? '' : isoD(q); });
    f.adj = { base: { labour: 1450, transport: 1200, fuel: 1300, cpi: 1310 }, now: { labour: 1495, transport: 1222, fuel: 1255, cpi: 1342 }, cardBase: 1310, cardNow: 1342 };
    f.seeded = true;
  }
  // Fee results from the Performance Model for this contractor and year
  const feeYear = () => C.year(cfg(), yd(), months());
  function bandNet() { return bandSum(cfg(), yd()).net; }
  const vIds = (v = venue()) => v === 'all' ? VENUES.map(x => x.id) : [v];
  const share = (f, v = venue()) => vIds(v).reduce((a, id) => a + (num((f.feeSplit || {})[id]) ?? 0), 0);
  function budgetOf(f, line, v = venue()) { const ms = months();
    return ms.map((_, i) => vIds(v).reduce((a, id) => { const b = ((f.budget || {})[id] || {})[line];
      if (line === 'fee' && !b) return a + Math.round((cfg().settings.monthlyFee || 0) * (num((f.feeSplit || {})[id]) ?? 0));
      return a + (num((b || [])[i]) || 0); }, 0)); }
  // Actuals for a month: certified amounts once certified, otherwise the claimed amounts; the fee comes from the model
  function monthActual(f, mo, Y, v = venue()) {
    const cl = f.claims[mo] || {}, certified = ['Certified', 'Paid'].includes(cl.status), sh = share(f, v), ids = vIds(v);
    const amt = (line, k) => ids.reduce((s, id) => s + (num((((cl.amounts || {})[id] || {})[line] || {})[k]) || 0), 0);
    const certAmt = line => ids.reduce((s, id) => { const x = (((cl.amounts || {})[id] || {})[line] || {}); const c = num(x.certified); return s + (c == null ? (num(x.claimed) || 0) : c); }, 0);
    const fm = Y.months.find(x => x.month === mo) || {};
    const out = { claimed: {}, certified: {}, status: cl.status || 'Not received', certifiedFlag: certified };
    FIN_LINES.forEach(l => {
      if (l.id === 'fee') { const hasClaim = cl.status && cl.status !== 'Not received';
        out.claimed.fee = hasClaim ? (fm.fee ?? cfg().settings.monthlyFee) * sh : 0; out.certified.fee = certified ? (fm.feePaid ?? fm.fee ?? cfg().settings.monthlyFee) * sh : 0; return; }
      if (l.id === 'band') { const last = mo === months()[months().length - 1] && v === 'all'; out.claimed.band = last && cl.status && cl.status !== 'Not received' ? bandNet() : 0; out.certified.band = last && certified ? bandNet() : 0; return; }
      out.claimed[l.id] = amt(l.id, 'claimed');
      out.certified[l.id] = certified ? certAmt(l.id) : 0;
    });
    out.claimedTotal = sum(Object.values(out.claimed)); out.certTotal = sum(Object.values(out.certified));
    out.abatement = certified && fm.abatement ? fm.abatement * sh : 0;
    return out;
  }
  function dueDate(f, mo) { const cl = f.claims[mo] || {}; if (!cl.received) return ''; const r = new Date(cl.received + 'T00:00'); return isoD(new Date(r.getFullYear(), r.getMonth() + 1, f.payDay || 20)); }
  function finCalc(v = venue()) {
    const f = fin(), ms = months(), Y = feeYear(), act = ms.map(mo => monthActual(f, mo, Y, v)), td = today();
    const budget = Object.fromEntries(FIN_LINES.map(l => [l.id, budgetOf(f, l.id, v)]));
    const wos = (f.wos || []).filter(w => v === 'all' || (w.venue || 'GMS') === v);
    const budMonth = ms.map((_, i) => sum(FIN_LINES.map(l => budget[l.id][i])));
    const lastIdx = ms.reduce((a, mo, i) => (f.claims[mo] && f.claims[mo].status && f.claims[mo].status !== 'Not received') ? i : a, -1);
    const committed = wos.filter(w => ['Approved', 'Completed'].includes(w.status)).reduce((a, w) => a + (num(w.approved) ?? num(w.quote) ?? 0), 0);
    const accrual = lastIdx >= 0 && v === 'all' ? num((f.claims[ms[lastIdx]] || {}).accrual) || 0 : 0;
    const certYtd = sum(act.map(a => a.certTotal)), claimYtd = sum(act.map(a => a.claimedTotal));
    const budYtd = sum(budMonth.slice(0, lastIdx + 1)), budYear = sum(budMonth), budRest = sum(budMonth.slice(lastIdx + 1));
    // Claimed-not-certified counts at claimed value for the forecast
    const spentYtd = sum(act.map(a => a.certifiedFlag ? a.certTotal : a.claimedTotal));
    const forecast = spentYtd + accrual + budRest + committed;
    const overdue = ms.filter(mo => { const cl = f.claims[mo] || {}; const due = dueDate(f, mo); return cl.status && cl.status !== 'Paid' && cl.status !== 'Not received' && due && due < td; });
    const awaiting = ms.filter(mo => ['Received', 'Under review'].includes((f.claims[mo] || {}).status));
    const lateWo = wos.filter(w => { const a = workDays(w.requested, w.acked || td), q = workDays(w.requested, w.quoted || td); return (a != null && a > 1) || (q != null && q > 3 && ['Requested', 'Quoted'].includes(w.status) || (w.quoted && q > 3)); });
    const byLine = FIN_LINES.map(l => { const b = budget[l.id], by = sum(b.slice(0, lastIdx + 1)), c = sum(act.map(a => a.certified[l.id])), cl = sum(act.map(a => a.claimed[l.id]));
      const spent = sum(act.map(a => a.certifiedFlag ? a.certified[l.id] : a.claimed[l.id]));
      return { ...l, year: sum(b), ytd: by, claimed: cl, certified: c, spent, varYtd: by - spent, rest: sum(b) - spent }; });
    return { f, v, wos, ms, Y, act, budget, budMonth, lastIdx, committed, accrual, certYtd, claimYtd, spentYtd, budYtd, budYear, budRest, forecast, overdue, awaiting, lateWo, byLine };
  }
  const finHead = (title, sub) => `<div class="fin-head"><div><div class="label">Financials · ${esc(venue() === 'all' ? 'All venues' : vName(venue()))} · ${esc(S.ui.contractor)} · ${esc(yearObj().name)}</div><h1>${title}</h1><p class="muted">${sub}</p></div>
    <div class="row no-print"><button class="btn" data-fa="xlsx">Export to Excel</button></div></div>`;
  const pill = s => `<span class="fin-pill fp-${s.replace(/\s+/g, '-').toLowerCase()}">${esc(s)}</span>`;

  function vFinance() {
    const R = finCalc(), { ms, act } = R, varY = R.budYear - R.forecast;
    const lastMo = R.lastIdx >= 0 ? ms[R.lastIdx] : null;
    const notes = [];
    R.byLine.forEach(l => { if (l.ytd > 0 && l.spent > l.ytd * 1.1) notes.push(['bad', `${l.name} is ${pc(l.spent / l.ytd)} of its year-to-date budget (${money(l.spent)} against ${money(l.ytd)}).`]); });
    if (R.overdue.length) notes.push(['bad', `${R.overdue.length} claim${R.overdue.length > 1 ? 's are' : ' is'} past the payment date: ${R.overdue.join(', ')}.`]);
    if (R.awaiting.length) notes.push(['warn', `${R.awaiting.length} claim${R.awaiting.length > 1 ? 's' : ''} waiting for certification: ${R.awaiting.join(', ')}.`]);
    if (R.lateWo.length) notes.push(['warn', `${R.lateWo.length} work order${R.lateWo.length > 1 ? 's' : ''} outside the 1 working day acknowledgement or 3 working day quote time (cl. 46.7).`]);
    const missingChecks = ms.filter(mo => { const c = R.f.claims[mo]; return c && c.status && c.status !== 'Not received' && !(c.checks && c.checks.nc && c.checks.asset && c.checks.accrual); });
    if (missingChecks.length) notes.push(['warn', `Claim evidence incomplete for ${missingChecks.join(', ')} (non-compliance summary, asset ID itemisation or accruals).`]);
    if (R.Y.abatement > 0) notes.push(['info', `Abatement under the Performance Model so far this year: ${money(R.Y.abatement)}.`]);
    if (varY < 0) notes.push(['bad', `The year-end forecast is ${money(-varY)} over budget.`]); else if (R.lastIdx >= 0) notes.push(['good', `The year-end forecast is ${money(varY)} under budget.`]);
    const maxBar = Math.max(1, ...R.budMonth, ...act.map(a => a.certifiedFlag ? a.certTotal : a.claimedTotal));
    const bars = ms.map((mo, i) => { const a = act[i], v = a.certifiedFlag ? a.certTotal : a.claimedTotal, b = R.budMonth[i];
      return `<div class="fb-col" title="${esc(mo)}: budget ${money(b)}, ${a.certifiedFlag ? 'certified' : 'claimed'} ${money(v)}"><div class="fb-bars"><i class="fb-b" style="height:${b / maxBar * 100}%"></i><i class="fb-a ${a.certifiedFlag ? '' : 'pend'}" style="height:${v / maxBar * 100}%"></i></div><span>${esc(mo.slice(0, 3))}</span></div>`; }).join('');
    let cb = 0, ca = 0; const cum = ms.map((_, i) => { cb += R.budMonth[i]; if (i <= R.lastIdx) { const a = act[i]; ca += a.certifiedFlag ? a.certTotal : a.claimedTotal; } return [cb, i <= R.lastIdx ? ca : null]; });
    const cmax = Math.max(1, cb, R.forecast), W = 600, H = 200, x = i => 20 + i * (W - 40) / Math.max(1, ms.length - 1), yv = v => H - 10 - v / cmax * (H - 30);
    const line = pts => pts.map((p, i) => p == null ? '' : `${i && pts[i - 1] != null ? 'L' : 'M'}${x(i).toFixed(1)},${yv(p).toFixed(1)}`).join('');
    const fcPts = ms.map((_, i) => i < R.lastIdx ? null : i === R.lastIdx ? cum[i][1] : null); if (R.lastIdx >= 0) fcPts[ms.length - 1] = R.forecast;
    const cumSvg = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" class="fin-cum" role="img" aria-label="Cumulative budget, spend to date and forecast">
      <path d="${line(cum.map(c => c[0]))}" class="cb"/><path d="${line(cum.map(c => c[1]))}" class="ca"/>
      ${R.lastIdx >= 0 ? `<path d="M${x(R.lastIdx)},${yv(cum[R.lastIdx][1])}L${x(ms.length - 1)},${yv(R.forecast)}" class="cf"/><circle cx="${x(ms.length - 1)}" cy="${yv(R.forecast)}" r="4" class="cfd"/>` : ''}
      ${ms.map((mo, i) => `<text x="${x(i)}" y="${H}" text-anchor="middle">${esc(mo.slice(0, 1))}</text>`).join('')}</svg>`;
    return `${finHead('Financial summary', 'Budget, claims, commitments and forecast for the contract year, with abatement taken from the Performance Model.')}
    ${howTo('finance', 'A one-page view of the contract money: what was budgeted, what has been claimed and certified, what is committed and where the year will finish. It reads the Budget, Claims and Work orders pages and the Performance Model fee results.',
      [['Set the budget', 'Enter the year’s budget by price item and month on the <a href="#budget">Budget</a> page.'], ['Record each claim', 'Log the monthly claim on the <a href="#claims">Claims</a> page as it moves from received to certified to paid.'], ['Track work orders', 'Log quotes, approvals and variations on <a href="#workorders">Work orders</a>; approved work not yet claimed counts as committed.'], ['Read the forecast', 'Forecast = spend to date + latest accrual + budget for the months left + committed work orders.']])}
    <div class="tiles">
      <div class="card tile"><div class="label">Annual budget</div><div class="big">${money(R.budYear)}</div><div class="small">${money(R.budYtd)} to ${lastMo ? esc(lastMo) : 'date'}</div></div>
      <div class="card tile"><div class="label">Spent to date</div><div class="big">${money(R.spentYtd)}</div><div class="small">${money(R.certYtd)} certified · ${money(R.spentYtd - R.certYtd)} awaiting certification</div></div>
      <div class="card tile ${R.spentYtd > R.budYtd * 1.02 ? 'bad' : 'good'}"><div class="label">Variance to date</div><div class="big">${money(R.budYtd - R.spentYtd)}</div><div class="small">${R.spentYtd > R.budYtd ? 'over' : 'under'} the year-to-date budget</div></div>
      <div class="card tile"><div class="label">Committed</div><div class="big">${money(R.committed)}</div><div class="small">Approved work orders not yet claimed · accrual ${money(R.accrual)}</div></div>
      <div class="card tile ${varY < 0 ? 'bad' : 'good'}"><div class="label">Forecast year end</div><div class="big">${money(R.forecast)}</div><div class="small">${varY < 0 ? money(-varY) + ' over' : money(varY) + ' under'} budget</div></div>
      <div class="card tile ${R.Y.abatement ? 'bad' : ''}"><div class="label">Abatement to date${R.v === 'all' ? '' : ' (venue share)'}</div><div class="big">${money(R.Y.abatement * share(R.f))}</div><div class="small">Performance Fee ${R.Y.feeTotal ? pc(R.Y.feePaid / R.Y.feeTotal) : '–'} paid · <a href="#dashboard">Dashboard</a></div></div>
    </div>
    ${notes.length ? `<div class="card fin-notes"><h2>Needs attention</h2><ul>${notes.map(([c, t]) => `<li class="fn-${c}">${esc(t)}</li>`).join('')}</ul></div>` : ''}
    <div class="grid2">
      <figure class="card"><figcaption><h2>Budget and spend by month</h2><span class="muted small"><i class="lg lg-b"></i>Budget <i class="lg lg-a"></i>Certified <i class="lg lg-p"></i>Claimed, not yet certified</span></figcaption><div class="fin-bars">${bars}</div></figure>
      <figure class="card"><figcaption><h2>Cumulative spend and forecast</h2><span class="muted small"><i class="lg lg-cb"></i>Budget <i class="lg lg-ca"></i>Spent <i class="lg lg-cf"></i>Forecast to year end</span></figcaption>${cumSvg}</figure>
    </div>
    ${R.v === 'all' ? `<div class="card"><h2>By venue</h2><div class="tablebox"><table class="t"><thead><tr><th class="txt">Venue</th>${th('Annual budget')}${th('Budget to date')}${th('Spent to date')}${th('Variance to date')}${th('Committed')}${th('Forecast year end', '', 'Venue forecast excludes the contract accrual and band adjustments')}<th>Used</th></tr></thead><tbody>
      ${VENUES.map(x => { const r = finCalc(x.id); return `<tr><td class="txt"><b>${esc(x.name)}</b><div class="small muted">Fee share ${pc(share(R.f, x.id))}</div></td><td class="num">${money(r.budYear)}</td><td class="num">${money(r.budYtd)}</td><td class="num">${money(r.spentYtd)}</td><td class="num ${r.budYtd - r.spentYtd < 0 ? 'neg' : ''}">${money(r.budYtd - r.spentYtd)}</td><td class="num">${money(r.committed)}</td><td class="num">${money(r.forecast)}</td><td><span class="fin-use"><i style="width:${Math.min(100, r.budYear ? r.spentYtd / r.budYear * 100 : 0)}%"></i></span><span class="small">${r.budYear ? pc(r.spentYtd / r.budYear) : '–'}</span></td></tr>`; }).join('')}
      </tbody></table></div></div>` : ''}
    <div class="card"><h2>By price item</h2><div class="tablebox"><table class="t"><thead><tr><th class="txt">Price item</th>${th('Annual budget')}${th('Budget to date')}${th('Claimed')}${th('Certified')}${th('Variance to date', '', 'Budget to date less spend to date; negative is over budget')}${th('Remaining', '', 'Annual budget less spend to date')}<th>Used</th></tr></thead><tbody>
      ${R.byLine.map(l => `<tr><td class="txt"><b>${esc(l.name)}</b><div class="small muted">${esc(l.note)}</div></td><td class="num">${money(l.year)}</td><td class="num">${money(l.ytd)}</td><td class="num">${money(l.claimed)}</td><td class="num">${money(l.certified)}</td><td class="num ${l.varYtd < 0 ? 'neg' : ''}">${money(l.varYtd)}</td><td class="num">${money(l.rest)}</td><td><span class="fin-use"><i style="width:${Math.min(100, l.year ? l.spent / l.year * 100 : 0)}%" class="${l.year && l.spent > l.year ? 'over' : ''}"></i></span><span class="small">${l.year ? pc(l.spent / l.year) : '–'}</span></td></tr>`).join('')}
      </tbody><tfoot><tr><td class="txt"><b>Total</b></td><td class="num"><b>${money(R.budYear)}</b></td><td class="num"><b>${money(R.budYtd)}</b></td><td class="num"><b>${money(R.claimYtd)}</b></td><td class="num"><b>${money(R.certYtd)}</b></td><td class="num ${R.budYtd - R.spentYtd < 0 ? 'neg' : ''}"><b>${money(R.budYtd - R.spentYtd)}</b></td><td class="num"><b>${money(R.budYear - R.spentYtd)}</b></td><td></td></tr></tfoot></table></div>
      <p class="small muted">All amounts exclude GST (cl. 43.3). The Monthly Performance Fee is the amount certified after abatement; band adjustments are taken from the <a href="#bands">Bands</a> page in the last month of the year.</p></div>`;
  }

  function vBudget() {
    const f = fin(), ms = months(), st = cfg().settings, v = venue(), all = v === 'all';
    const evsV = (yd().events || []).filter(x => all || (x.venue || 'GMS') === v);
    const rows = FIN_LINES.map(l => { const b = budgetOf(f, l.id);
      if (all) return `<tr><td class="txt"><b>${esc(l.name)}</b><div class="small muted">${VENUES.map(x => `${esc(x.short)} ${money(sum(budgetOf(f, l.id, x.id)))}`).join(' · ')}</div></td>${b.map(x => `<td class="num">${x ? money(x) : '–'}</td>`).join('')}<td class="num"><b>${money(sum(b))}</b></td></tr>`;
      return `<tr><td class="txt"><b>${esc(l.name)}</b><div class="small muted">${esc(l.note)}</div>
        ${l.id === 'band' ? '' : `<div class="fin-fill no-print"><input type="number" min="0" step="100" placeholder="Annual $" data-annual="${l.id}" aria-label="Annual amount for ${esc(l.name)}"><button class="btn sm" data-fa="spread" data-line="${l.id}">Spread evenly</button>${l.id === 'events' ? `<button class="btn sm" data-fa="fromEvents">From event calendar</button>` : ''}${l.id === 'fee' ? `<button class="btn sm" data-fa="feeFromSetup">From Setup × ${pc(share(f))}</button>` : ''}</div>`}</td>
        ${b.map((x, i) => `<td><input type="number" min="0" step="100" value="${x || ''}" data-f="budget|${v}|${l.id}|${i}" aria-label="${esc(l.name)} ${esc(ms[i])}"></td>`).join('')}<td class="num"><b>${money(sum(b))}</b></td></tr>`; }).join('');
    const tot = ms.map((_, i) => sum(FIN_LINES.map(l => budgetOf(f, l.id)[i])));
    const splitTot = VENUES.reduce((a, x) => a + (num((f.feeSplit || {})[x.id]) || 0), 0);
    return `${finHead('Budget', 'The contract year’s budget by price item (Schedule 3, Table 6 and Appendix 2), venue and month.')}
    ${howTo('budget', 'Each venue has its own budget, which adds up to the contract budget. Pick a venue in the top bar to edit it; All venues shows the totals.',
      [['Monthly Performance Fee', 'Split across the venues by the shares below (the contract fee is in Setup).'], ['Event services', `Enter the tendered rate per event, then <b>From event calendar</b> budgets each month’s events at the venue at that rate.`], ['Seasonal work', 'Load renovation months (Schedule of Rates, products) more heavily than the rest.'], ['Band adjustments', 'Budget the expected net band adjustment in the last month (paid once a year after the annual review, contract-wide).']])}
    <div class="card no-print fin-rate">
      <div><div class="label">Monthly Performance Fee split by venue</div><div class="fin-split">${VENUES.map(x => `<label class="field">${esc(x.short)} %<input type="number" min="0" max="100" step="1" value="${Math.round((num((f.feeSplit || {})[x.id]) || 0) * 1000) / 10}" data-split="${x.id}"></label>`).join('')}</div>
        <div class="small ${Math.abs(splitTot - 1) > 0.001 ? 'neg' : 'muted'}">Total ${pc(splitTot)}${Math.abs(splitTot - 1) > 0.001 ? ': the shares should add up to 100%' : ''} · contract fee ${money(st.monthlyFee)} a month</div></div>
      ${all ? '' : `<label class="field">Event rate ($ per event)<input type="number" min="0" step="50" value="${esc(f.eventRate)}" data-f="eventRate"></label><span class="small muted">${evsV.length} events at ${esc(vName(v))} this year.</span>`}</div>
    ${all ? '<div class="card fin-allnote small">Showing all venues. <b>Pick a venue in the top bar to edit its budget.</b></div>' : ''}
    <div class="card"><div class="tablebox fin-grid"><table class="t"><thead><tr><th class="txt">Price item${all ? '' : ' · ' + esc(vName(v))}</th>${ms.map(m => `<th>${esc(m.slice(0, 3))}</th>`).join('')}<th>Year</th></tr></thead><tbody>${rows}</tbody>
      <tfoot><tr><td class="txt"><b>Total</b></td>${tot.map(x => `<td class="num"><b>${money(x)}</b></td>`).join('')}<td class="num"><b>${money(sum(tot))}</b></td></tr></tfoot></table></div></div>`;
  }

  function vClaims() {
    const R = finCalc(), { f, ms, act } = R; const sel = ms.includes(S.ui.claim) ? S.ui.claim : (ms[Math.max(0, R.lastIdx)] || ms[0]);
    const i = ms.indexOf(sel), cl = f.claims[sel] || {}, a = act[i], fm = R.Y.months[i] || {}, due = dueDate(f, sel);
    const td = today(), overdue = due && cl.status && !['Paid', 'Not received'].includes(cl.status) && due < td;
    const cards = ms.map((mo, j) => { const c = f.claims[mo] || {}, x = act[j];
      return `<button class="fin-mcard ${mo === sel ? 'on' : ''}" data-fa="claim" data-m="${esc(mo)}"><b>${esc(mo)}</b>${pill(c.status || 'Not received')}<span class="small">${x.claimedTotal ? money(x.certifiedFlag ? x.certTotal : x.claimedTotal) : '–'}</span></button>`; }).join('');
    const v = venue(), all = v === 'all', amt = l => (((cl.amounts || {})[v] || {})[l]) || {};
    const rows = FIN_LINES.map(l => {
      if (l.id === 'fee') return `<tr><td class="txt"><b>${esc(l.name)}</b><div class="small muted">Claimed at 100%; certified at ${fm.feePct == null ? 'the Part D percentage once the month is reported' : pc(fm.feePct) + ' (Performance Model)'}</div></td><td class="num">${money(a.claimed.fee)}</td><td class="num">${a.certifiedFlag ? money(a.certified.fee) : '–'}</td><td class="num ${a.certifiedFlag && a.certified.fee < a.claimed.fee ? 'neg' : ''}">${a.certifiedFlag ? money(a.certified.fee - a.claimed.fee) : ''}</td></tr>`;
      if (l.id === 'band') return `<tr><td class="txt"><b>${esc(l.name)}</b><div class="small muted">${i === ms.length - 1 ? 'Net of the <a href="#bands">Bands</a> page' : 'Only in the last month of the year'}</div></td><td class="num">${money(a.claimed.band)}</td><td class="num">${a.certifiedFlag ? money(a.certified.band) : '–'}</td><td></td></tr>`;
      if (all) return `<tr><td class="txt"><b>${esc(l.name)}</b><div class="small muted">${VENUES.map(x => { const z = (((cl.amounts || {})[x.id] || {})[l.id]) || {}; return `${esc(x.short)} ${money(num(z.claimed) || 0)}`; }).join(' · ')}</div></td><td class="num">${money(a.claimed[l.id])}</td><td class="num">${a.certifiedFlag ? money(a.certified[l.id]) : '–'}</td><td class="num ${a.certifiedFlag && a.certified[l.id] < a.claimed[l.id] ? 'neg' : ''}">${a.certifiedFlag ? money(a.certified[l.id] - a.claimed[l.id]) : ''}</td></tr>`;
      const c = amt(l.id);
      return `<tr><td class="txt"><b>${esc(l.name)}</b><div class="small muted">${esc(l.note)}</div></td><td><input type="number" step="10" value="${esc(c.claimed ?? '')}" data-f="claims|${sel}|amounts|${v}|${l.id}|claimed" aria-label="${esc(l.name)} claimed"></td>
        <td><input type="number" step="10" value="${esc(c.certified ?? '')}" placeholder="${a.certifiedFlag ? '' : 'as claimed'}" data-f="claims|${sel}|amounts|${v}|${l.id}|certified" aria-label="${esc(l.name)} certified"></td><td class="num ${a.certifiedFlag && a.certified[l.id] < a.claimed[l.id] ? 'neg' : ''}">${a.certifiedFlag ? money(a.certified[l.id] - a.claimed[l.id]) : ''}</td></tr>`; }).join('');
    const chk = (k, label, ref) => `<label class="fin-chk"><input type="checkbox" data-f="claims|${sel}|checks|${k}" ${(cl.checks || {})[k] ? 'checked' : ''}> ${label} <span class="muted small">${ref}</span></label>`;
    const dateF = (k, label) => `<label class="field">${label}<input type="date" value="${esc(cl[k] || '')}" data-f="claims|${sel}|${k}"></label>`;
    const log = ms.map((mo, j) => { const c = f.claims[mo] || {}, x = act[j], d = dueDate(f, mo), late = d && c.status && !['Paid', 'Not received'].includes(c.status) && d < td;
      const days = c.received && c.certified ? workDays(c.received, c.certified) : null;
      return c.status && c.status !== 'Not received' ? `<tr><td class="txt"><button class="linkbtn" data-fa="claim" data-m="${esc(mo)}">${esc(mo)}</button></td><td>${pill(c.status)}</td><td>${fmtD(c.received)}</td><td>${fmtD(c.certified)}${days != null ? `<div class="small muted">${days} working days</div>` : ''}</td><td class="${late ? 'neg' : ''}">${fmtD(d)}${late ? '<div class="small">Overdue</div>' : ''}</td><td>${fmtD(c.paid)}</td><td class="num">${money(x.claimedTotal)}</td><td class="num">${x.certifiedFlag ? money(x.certTotal) : '–'}</td><td class="num">${x.abatement ? money(x.abatement) : ''}</td></tr>` : ''; }).join('');
    return `${finHead('Claims', 'Monthly payment claims from receipt to payment (Schedule 3, clauses 46 to 49).')}
    ${howTo('claims', 'Record each monthly claim as it comes in, certify it line by line and mark it paid. The Monthly Performance Fee is certified automatically at the Part D percentage from the Performance Model.',
      [['Receive', 'Choose the month, set the status to Received and enter the date and the claimed amounts (itemised by asset ID, cl. 49.1).'], ['Check the evidence', 'Tick the three items the claim must include (cl. 46.9, 49.1, 49.5) and note the accrual for completed but unclaimed work.'], ['Certify', 'Enter certified amounts where they differ from the claim, set Certified and the date. Leave blank to certify as claimed.'], ['Pay', `Payment is due on the ${f.payDay}th of the month after the claim is received. Set Paid and the date.`]])}
    <div class="fin-months no-print">${cards}</div>
    <div class="grid2 fin-claim">
      <div class="card"><h2>${esc(sel)} claim ${pill(cl.status || 'Not received')}</h2>${all ? '<p class="small muted">All venues: amounts are the venue totals. Pick a venue in the top bar to enter or certify its amounts. Status and dates apply to the whole claim.</p>' : `<p class="small muted">Amounts for <b>${esc(vName(v))}</b>; the fee line is its ${pc(share(f))} share. Status and dates apply to the whole claim.</p>`}
        <div class="fin-form">
          <label class="field">Status<select data-f="claims|${sel}|status">${CLAIM_ST.map(s => `<option ${s === (cl.status || 'Not received') ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
          ${dateF('received', 'Received')}${dateF('certified', 'Certified')}${dateF('paid', 'Paid')}
        </div>
        <p class="small ${overdue ? 'neg' : 'muted'}">Payment due ${due ? fmtD(due) : 'once the claim date is entered'}${overdue ? ' · overdue' : ''}.</p>
        <div class="tablebox"><table class="t"><thead><tr><th class="txt">Price item</th><th>Claimed</th><th>Certified</th><th>Difference</th></tr></thead><tbody>${rows}</tbody>
          <tfoot><tr><td class="txt"><b>Total excl GST${all ? '' : ', ' + esc(VENUES.find(x => x.id === v).short)}</b></td><td class="num"><b>${money(a.claimedTotal)}</b></td><td class="num"><b>${a.certifiedFlag ? money(a.certTotal) : '–'}</b></td><td class="num"><b>${a.certifiedFlag ? money(a.certTotal - a.claimedTotal) : ''}</b></td></tr>
          <tr><td class="txt small muted">GST 15%</td><td class="num small muted">${money(a.claimedTotal * 0.15)}</td><td class="num small muted">${a.certifiedFlag ? money(a.certTotal * 0.15) : ''}</td><td></td></tr></tfoot></table></div></div>
      <div class="card"><h2>Evidence and accruals</h2>
        ${chk('nc', 'Summary of non-compliances, deductions proposed and relief claimed', 'cl. 46.9')}
        ${chk('asset', 'Itemised by asset ID with supporting data', 'cl. 49.1, 47.4')}
        ${chk('accrual', 'Completed unclaimed works and commitments provided', 'cl. 49.5')}
        <label class="field">Accrual: completed work not yet claimed ($)<input type="number" step="10" value="${esc(cl.accrual ?? '')}" data-f="claims|${sel}|accrual"></label>
        <label class="field">Notes<textarea data-f="claims|${sel}|note" rows="3">${esc(cl.note || '')}</textarea></label>
        <div class="fin-perf"><div class="label">Performance Model, ${esc(sel)}</div>${fm.overall == null ? '<p class="small muted">Month not reported yet.</p>' : `<p>Score <b>${fm.overall.toFixed(1)}</b> · fee ${pc(fm.feePct)} · abatement <b>${money(fm.abatement)}</b></p>`}<a href="#dashboard" class="small">Open the Dashboard</a></div>
        <label class="field">Payment due day (of the month after the claim)<input type="number" min="1" max="28" value="${esc(f.payDay)}" data-f="payDay"></label>
      </div>
    </div>
    <div class="card"><h2>Claims register</h2>${log ? `<div class="tablebox"><table class="t"><thead><tr><th class="txt">Month</th><th>Status</th><th>Received</th><th>Certified</th><th>Payment due</th><th>Paid</th><th>Claimed</th><th>Certified</th><th>Abatement</th></tr></thead><tbody>${log}</tbody></table></div>` : '<p class="muted">No claims recorded yet.</p>'}</div>`;
  }

  function vWorkOrders() {
    const f = fin(), td = today(), ms = months(), flt = S.ui.woFilter || 'open';
    const vv = venue(), wosV = (f.wos || []).filter(w => vv === 'all' || (w.venue || 'GMS') === vv);
    const list = wosV.filter(w => flt === 'all' || (flt === 'open' ? !['Declined', 'Claimed'].includes(w.status) : w.status === flt));
    const tot = st => wosV.filter(w => st.includes(w.status)).reduce((a, w) => a + (num(w.approved) ?? num(w.quote) ?? 0), 0);
    const turn = w => { const a = workDays(w.requested, w.acked || (w.acked ? '' : td)), q = workDays(w.requested, w.quoted || td);
      const aOk = w.acked ? a <= 1 : a <= 1, qOk = w.quoted ? q <= 3 : (q <= 3 || !['Requested', 'Quoted'].includes(w.status));
      return `<span class="fin-sla ${aOk ? 'ok' : 'late'}" title="Acknowledged within 1 working day (cl. 46.7)">Ack ${w.acked ? a + 'd' : aOk ? 'due' : 'overdue'}</span><span class="fin-sla ${qOk ? 'ok' : 'late'}" title="Quoted within 3 working days (cl. 46.7)">Quote ${w.quoted ? q + 'd' : qOk ? 'due' : 'overdue'}</span>`; };
    const rows = list.map(w => `<tr>
      <td class="txt"><input type="text" value="${esc(w.ref)}" data-f="wos|${w.id}|ref" class="fin-ref" aria-label="Reference"><input type="text" value="${esc(w.title)}" data-f="wos|${w.id}|title" class="fin-title" aria-label="Description" placeholder="Description"><input type="text" value="${esc(w.note || '')}" data-f="wos|${w.id}|note" class="fin-note" placeholder="Notes" aria-label="Notes"></td>
      <td><select data-f="wos|${w.id}|type">${WO_TYPES.map(t => `<option ${t === w.type ? 'selected' : ''}>${t}</option>`).join('')}</select><select data-f="wos|${w.id}|venue" aria-label="Venue">${VENUES.map(x => `<option value="${x.id}" ${x.id === (w.venue || 'GMS') ? 'selected' : ''}>${esc(x.short)}</option>`).join('')}</select></td>
      <td class="fin-dates"><label>Requested<input type="date" value="${esc(w.requested || '')}" data-f="wos|${w.id}|requested"></label><label>Acknowledged<input type="date" value="${esc(w.acked || '')}" data-f="wos|${w.id}|acked"></label><label>Quoted<input type="date" value="${esc(w.quoted || '')}" data-f="wos|${w.id}|quoted"></label><div>${turn(w)}</div></td>
      <td><input type="number" step="10" value="${esc(w.quote ?? '')}" data-f="wos|${w.id}|quote" aria-label="Quote"></td>
      <td><input type="number" step="10" value="${esc(w.approved ?? '')}" data-f="wos|${w.id}|approved" aria-label="Approved"></td>
      <td><select data-f="wos|${w.id}|status">${WO_ST.map(t => `<option ${t === w.status ? 'selected' : ''}>${t}</option>`).join('')}</select>${w.status === 'Claimed' ? `<select data-f="wos|${w.id}|claimed" aria-label="Claim month"><option value="">Claim month</option>${ms.map(m => `<option ${m === w.claimed ? 'selected' : ''}>${m}</option>`).join('')}</select>` : ''}</td>
      <td><button class="btn ghost sm" data-fa="woDel" data-id="${w.id}" title="Delete">✕</button></td></tr>`).join('');
    return `${finHead('Work orders and variations', 'Quotes, approvals and variations for work outside the lump sums (Schedule 3, clauses 46.5 to 46.8, 47 and 50).')}
    ${howTo('workorders', 'Log every request for unscheduled work, event-day works, variations and provisional sum releases, from request to claim. Approved and completed work not yet claimed is the commitment used in the forecast.',
      [['Request', 'Add a work order with the request date. The contractor must acknowledge within 1 working day and quote within 3 (cl. 46.7); late steps show red.'], ['Approve', 'Enter the approved amount (it can differ from the quote) and set Approved. No payment beyond the approved scope (cl. 47.1).'], ['Value variations', 'Use Schedule of Rates prices where they apply (cl. 50.1a); otherwise a fair valuation (cl. 50.1b).'], ['Close', 'When the work is claimed, set Claimed and pick the claim month.']])}
    <div class="tiles">
      <div class="card tile"><div class="label">Awaiting quote</div><div class="big">${wosV.filter(w => w.status === 'Requested').length}</div></div>
      <div class="card tile"><div class="label">Quoted, awaiting approval</div><div class="big">${money(tot(['Quoted']))}</div></div>
      <div class="card tile"><div class="label">Committed</div><div class="big">${money(tot(['Approved', 'Completed']))}</div><div class="small">Approved or completed, not claimed</div></div>
      <div class="card tile"><div class="label">Claimed this year</div><div class="big">${money(tot(['Claimed']))}</div></div>
    </div>
    <div class="card"><div class="fin-bar"><div class="fin-seg no-print">${[['open', 'Open'], ['all', 'All'], ...WO_ST.map(s => [s, s])].map(([k, l]) => `<button class="btn sm ${flt === k ? 'primary' : ''}" data-fa="woFilter" data-v="${k}">${l}</button>`).join('')}</div><button class="btn primary no-print" data-fa="woAdd">Add work order</button></div>
      ${rows ? `<div class="tablebox"><table class="t fin-wo"><thead><tr><th class="txt">Work order</th><th>Type and venue</th><th>Dates and response</th><th>Quote</th><th>Approved</th><th>Status</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>` : '<p class="muted">No work orders in this view.</p>'}</div>`;
  }

  function vRates() {
    const f = fin(), a = f.adj || (f.adj = { base: {}, now: {} }), st = cfg().settings;
    const W = [['labour', 'Labour', 0.6, 'Labour Cost Index (series to be confirmed by TAU)'], ['transport', 'Transport', 0.1, 'CPI Transport Index (SE9NS2060)'], ['fuel', 'Fuel', 0.05, 'CPI Diesel Index (SAP0730)'], ['cpi', 'CPI', 0.25, 'Consumers Price Index (all groups)']];
    const parts = W.map(([k, l, w, s]) => { const b = num(a.base[k]), n = num(a.now[k]); const ch = b && n != null ? (n - b) / b : null; return { k, l, w, s, b, n, ch, contrib: ch == null ? null : w * ch }; });
    const ready = parts.every(p => p.contrib != null), factor = ready ? sum(parts.map(p => p.contrib)) : null;
    const cb = num(a.cardBase), cn = num(a.cardNow), cpiCh = cb && cn != null ? (cn - cb) / cb : null, cardAdj = cpiCh == null ? null : Math.min(0.02, Math.max(0, cpiCh));
    const lump = (st.monthlyFee || 0) * 12;
    return `${finHead('Rate adjustments', 'The annual adjustment calculations from 1 July (Schedule 3, clauses 51 and 52).')}
    ${howTo('rates', 'Work out the annual adjustments before the contract anniversary. Enter the March-quarter index values from Statistics New Zealand for the base date and this year.',
      [['Cost fluctuation (cl. 52)', 'Lump sums and Schedule of Prices unit rates move by the weighted change in four indices: New Rate = Base Rate × (1 + Weighted Factor).'], ['Rate card CPI (cl. 51)', 'Unscheduled Works Rate Card rates move by CPI, capped at 2% a year and never down.'], ['Check the contractor’s figure', 'The contractor sends its calculation one month before 1 July (cl. 52.1d); compare it with the result here.']])}
    <div class="grid2">
      <div class="card"><h2>Cost fluctuation adjustment <span class="muted small">cl. 52</span></h2>
        <div class="tablebox"><table class="t"><thead><tr><th class="txt">Index</th><th>Weight</th><th>Base</th><th>Now</th><th>Change</th><th>Weighted</th></tr></thead><tbody>
        ${parts.map(p => `<tr><td class="txt"><b>${p.l}</b><div class="small muted">${esc(p.s)}</div></td><td class="num">${pc(p.w)}</td><td><input type="number" step="any" value="${esc(a.base[p.k] ?? '')}" data-f="adj|base|${p.k}" aria-label="${p.l} base"></td><td><input type="number" step="any" value="${esc(a.now[p.k] ?? '')}" data-f="adj|now|${p.k}" aria-label="${p.l} now"></td><td class="num">${p.ch == null ? '–' : (p.ch * 100).toFixed(2) + '%'}</td><td class="num">${p.contrib == null ? '–' : (p.contrib * 100).toFixed(3) + '%'}</td></tr>`).join('')}
        </tbody><tfoot><tr><td class="txt" colspan="5"><b>Weighted factor</b></td><td class="num"><b>${factor == null ? '–' : (factor * 100).toFixed(3) + '%'}</b></td></tr></tfoot></table></div>
        ${factor == null ? '<p class="muted small">Enter all eight index values to see the result.</p>' : `<dl class="info fin-res"><dt>Annual lump sums now</dt><dd>${money(lump)}</dd><dt>Adjusted from 1 July</dt><dd><b>${money(lump * (1 + factor))}</b> (${factor >= 0 ? '+' : ''}${money(lump * factor)})</dd><dt>Monthly Performance Fee</dt><dd>${money(st.monthlyFee)} → <b>${money(st.monthlyFee * (1 + factor))}</b></dd><dt>Unit rates</dt><dd>× ${(1 + factor).toFixed(4)}</dd></dl>
<p class="small muted">Use the adjusted figures when setting next year’s budget.</p>`}
      </div>
      <div class="card"><h2>Rate card CPI adjustment <span class="muted small">cl. 51</span></h2>
        <div class="fin-form"><label class="field">CPI, base (March quarter)<input type="number" step="any" value="${esc(a.cardBase ?? '')}" data-f="adj|cardBase"></label><label class="field">CPI, this year (March quarter)<input type="number" step="any" value="${esc(a.cardNow ?? '')}" data-f="adj|cardNow"></label></div>
        ${cpiCh == null ? '<p class="muted small">Enter both CPI values.</p>' : `<dl class="info fin-res"><dt>CPI change</dt><dd>${(cpiCh * 100).toFixed(2)}%</dd><dt>Adjustment applied</dt><dd><b>${(cardAdj * 100).toFixed(2)}%</b>${cpiCh > 0.02 ? ' (capped at 2%)' : cpiCh < 0 ? ' (no reduction)' : ''}</dd><dt>Example: $100 rate</dt><dd>${money(100 * (1 + cardAdj))}.${String(Math.round(100 * (1 + cardAdj) * 100) % 100).padStart(2, '0')}</dd></dl>`}
        <p class="small muted">Applies only to the Unscheduled Works Rate Card (Appendix 2). Rates change from the Contract Anniversary Date of 1 July once the Principal gives notice.</p>
      </div>
    </div>`;
  }

  function finXlsx() {
    if (!window.XLSX) { toast('The Excel library has not loaded; check the connection'); return; }
    const R = finCalc(), { f, ms, act } = R, wb = XLSX.utils.book_new();
    const add = (name, rows) => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), name);
    add('Summary', [['Price item', 'Annual budget', 'Budget to date', 'Claimed', 'Certified', 'Variance to date', 'Remaining'], ...R.byLine.map(l => [l.name, l.year, l.ytd, l.claimed, l.certified, l.varYtd, l.rest]),
      [], ['Committed (work orders)', R.committed], ['Latest accrual', R.accrual], ['Forecast year end', R.forecast], ['Abatement to date', R.Y.abatement]]);
    add('Budget', [['Venue', 'Price item', ...ms, 'Year'], ...(venue() === 'all' ? VENUES.map(x => x.id) : [venue()]).flatMap(id => FIN_LINES.map(l => { const b = budgetOf(f, l.id, id); return [vName(id), l.name, ...b, sum(b)]; }))]);
    add('Claims', [['Month', 'Status', 'Received', 'Certified', 'Payment due', 'Paid', 'Claimed', 'Certified amount', 'Abatement', 'Accrual', 'Notes'], ...ms.map((mo, i) => { const c = f.claims[mo] || {}; return [mo, c.status || 'Not received', c.received || '', c.certified || '', dueDate(f, mo), c.paid || '', act[i].claimedTotal, act[i].certifiedFlag ? act[i].certTotal : '', act[i].abatement, num(c.accrual) || '', c.note || '']; })]);
    add('Work orders', [['Ref', 'Venue', 'Description', 'Type', 'Requested', 'Acknowledged', 'Quoted', 'Quote', 'Approved', 'Status', 'Claim month', 'Notes'], ...R.wos.map(w => [w.ref, vName(w.venue || 'GMS'), w.title, w.type, w.requested, w.acked, w.quoted, num(w.quote), num(w.approved), w.status, w.claimed || '', w.note || ''])]);
    XLSX.writeFile(wb, `Financials ${venue() === 'all' ? 'All venues' : vName(venue())} ${S.ui.contractor} ${yearObj().name}.xlsx`);
  }
  // Inputs and buttons on the Financials pages
  function finSet(path, val) {
    const keys = path.split('|'); let o = fin();
    if (keys[0] === 'wos') { o = (fin().wos || []).find(w => w.id === keys[1]); keys.splice(0, 2); }
    for (let i = 0; i < keys.length - 1; i++) { const k = keys[i]; if (o[k] == null) o[k] = /^\d+$/.test(keys[i + 1]) ? [] : {}; o = o[k]; }
    o[keys[keys.length - 1]] = val;
  }
  document.addEventListener('change', e => {
    const sp = e.target.closest('[data-split]');
    if (sp) { const f = fin(); f.feeSplit = f.feeSplit || {}; f.feeSplit[sp.dataset.split] = sp.value === '' ? 0 : +sp.value / 100; save(); route(true); return; }
    const t = e.target.closest('[data-f]'); if (!t) return;
    if (t.dataset.f.startsWith('budget|')) { const f = fin(), [, vid, l] = t.dataset.f.split('|'); f.budget[vid] = f.budget[vid] || {}; if (!Array.isArray(f.budget[vid][l])) f.budget[vid][l] = budgetOf(f, l, vid); }
    const v = t.type === 'checkbox' ? t.checked : t.type === 'number' ? (t.value === '' ? '' : +t.value) : t.value;
    finSet(t.dataset.f, v);
    if (t.dataset.f.endsWith('|status') && t.dataset.f.startsWith('claims|') && ['Received', 'Certified', 'Paid'].includes(v)) {
      const mo = t.dataset.f.split('|')[1], c = fin().claims[mo], k = { Received: 'received', Certified: 'certified', Paid: 'paid' }[v]; if (!c[k]) c[k] = today();
      if (v !== 'Received' && !c.received) c.received = today();
    }
    save(); route(true);
  });
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-fa]'); if (!t) return; e.preventDefault();
    const f = fin(), ms = months(), a = t.dataset.fa, vb = () => (f.budget[venue()] = f.budget[venue()] || {});
    if (a === 'xlsx') return finXlsx();
    if (a === 'claim') { S.ui.claim = t.dataset.m; save(); route(true); return; }
    if (a === 'spread') { const inp = document.querySelector(`[data-annual="${t.dataset.line}"]`), v = num(inp && inp.value); if (v == null) { toast('Type the annual amount first'); return; }
      vb()[t.dataset.line] = ms.map(() => Math.round(v / ms.length)); }
    if (a === 'fromEvents') { const r = num(f.eventRate); if (!r) { toast('Enter the event rate first'); return; } vb().events = ms.map(mo => (yd().events || []).filter(x => x.month === mo && (x.venue || 'GMS') === venue()).length * r); }
    if (a === 'feeFromSetup') vb().fee = ms.map(() => Math.round((cfg().settings.monthlyFee || 0) * share(f)));
    if (a === 'woAdd') { const n = (f.wos || []).length + 1; f.wos.unshift({ id: 'wo' + Date.now(), ref: 'WO-' + String(n).padStart(3, '0'), title: '', type: 'Unscheduled work', requested: today(), acked: '', quoted: '', quote: '', approved: '', status: 'Requested', claimed: '', note: '', venue: venue() === 'all' ? 'GMS' : venue() }); S.ui.woFilter = 'open'; }
    if (a === 'woDel') { if (!confirm('Delete this work order?')) return; f.wos = f.wos.filter(w => w.id !== t.dataset.id); }
    if (a === 'woFilter') S.ui.woFilter = t.dataset.v;
    save(); route(true);
  });

  /* ---------- Contract dashboard: work completed, events, programme windows and key dates
     Events: the indicative event list (Schedule 3, Appendix 1, Table A1.2) merged with the events logged on the Events page.
     Windows: the seasonal months in the Monthly Weights (renovations, gardens, hard surfaces).
     Key dates: the annual submissions in the Technical Specification. ---------- */
  const MONS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const moOfDate = iso => { const d = new Date(iso + 'T00:00'); return MONS[d.getMonth()] + '-' + d.getFullYear(); };
  const dayName = iso => new Date(iso + 'T00:00').toLocaleDateString('en-NZ', { weekday: 'short', day: 'numeric', month: 'short' });
  const daysBetween = (a, b) => Math.round((new Date(b + 'T00:00') - new Date(a + 'T00:00')) / 864e5);
  function addWorkDays(iso, n) { const d = new Date(iso + 'T00:00'); let k = 0; while (k < Math.abs(n)) { d.setDate(d.getDate() + Math.sign(n)); const w = d.getDay(); if (w && w < 6) k++; } return isoD(d); }
  function calendarRows() {
    const sec = ((window.SCHEDS || {}).contract || { sections: [] }).sections.find(s => s.app === '1'); if (!sec) return [];
    const tbl = sec.subs.flatMap(u => u.b).find(b => b[0] === 't' && /^No/.test(b[1][0][0])); if (!tbl) return [];
    return tbl[1].slice(1).map(r => { const m = String(r[1]).match(/(\d{1,2}) (\w{3}) (\d{4})/); if (!m) return null;
      const d = new Date(+m[3], MONS.indexOf(m[2]), +m[1]); return { date: isoD(d), ko: r[2], name: r[3], comp: r[4], tier: r[5], note: r[7], src: 'Calendar', venue: 'GMS' }; }).filter(Boolean);
  }
  function eventList() {
    const v = venue(), logged = (ydv().events || []).filter(e => e.date).map(e => ({ date: e.date, name: e.name, tier: e.tier, logged: e, src: 'Logged', venue: e.venue || 'GMS' }));
    const key = e => e.venue + '|' + e.date, byDate = new Map(logged.map(e => [key(e), e]));
    calendarRows().filter(c => v === 'all' || c.venue === v).forEach(c => { const l = byDate.get(key(c)); if (l) Object.assign(l, { ko: c.ko, comp: c.comp, note: c.note, calName: c.name }); else byDate.set(key(c), c); });
    const all = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
    const lastAt = {};  // turnaround is measured at the same stadium
    all.forEach(e => { const prev = lastAt[e.venue]; lastAt[e.venue] = e; e.gap = prev ? daysBetween(prev.date, e.date) : null;
      e.turn = e.gap == null ? 'Standard' : e.gap === 0 ? 'Double header' : e.gap === 1 ? 'Back-to-back' : e.gap <= 3 ? 'Quick turnaround' : 'Standard'; });
    return all;
  }
  function seasonalMonths(k) { const c = cfg(), ms = months(), w = ms.map(mo => C.weightAt ? C.weightAt(c, ms, mo, k) : 0), lo = Math.min(...w);
    return ms.filter((mo, i) => w[i] > lo + 1e-9); }
  function keyDates() {
    const ms = months(), y1 = +ms[0].split('-')[1], y2 = +ms[ms.length - 1].split('-')[1];
    const D = (y, m, d) => isoD(new Date(y, m - 1, d));
    return [
      { id: 'reno-prog', date: D(y1, 7, 31), title: 'Renovation programme approved', ref: 'TS 10.2', who: 'Supplier submits; Principal’s Representative approves' },
      { id: 'irr-report', date: D(y1, 8, 31), title: 'Irrigation Condition Reports (sports turf and gardens)', ref: 'TS 3.2, 14.3', who: 'Supplier' },
      { id: 'garden-irr', date: D(y1, 9, 14), title: 'Garden irrigation system check', ref: 'TS 14.2', who: 'Supplier' },
      { id: 'budget-input', date: D(y1, 9, 29), title: 'Budget input reports: costed recommendations and capital works', ref: 'TS 11.4, 17.2', who: 'Supplier, for TAU’s operating budget' },
      { id: 'compliance-annual', date: D(y1, 9, 29), title: 'Annual compliance testing report', ref: 'TS 12.2', who: 'Supplier' },
      { id: 'mop-review', date: D(y2, 6, 1), title: 'Maintenance & Operations Plan annual review', ref: 'TS 11.2 (O1.2)', who: 'Supplier submits by 1 June' },
      { id: 'spray-plan', date: D(y2, 6, 30), title: 'Annual Spray Plan and Sensitive Areas Register', ref: 'TS 8.2 (T1.12)', who: 'Supplier, before 1 July' },
      { id: 'band-review', date: D(y2, 6, 30), title: 'Annual review and band reconciliation', ref: 'Schedule 3, Part E', who: 'Principal and Supplier' }];
  }
  function vHome() {
    const td = today(), d = yd(), c = cfg(), ms = months(), Y = C.year(c, ydv(), ms), evs = eventList(), prog = d.prog || (d.prog = {});
    const vv = venue(), allV = vv === 'all', vlist = allV ? VENUES : VENUES.filter(x => x.id === vv);
    Object.keys(prog).forEach(k => { const p = k.split('|'); if (p.length === 2) { prog[p[0] + '|GMS|' + p[1]] = prog[k]; delete prog[k]; } });  // older keys belong to Mt Smart
    if (!d.progSeeded && !S.sampleCleared && window.SAMPLE && S.ui.contractor === SAMPLE.contractor) {  // sample progress for the demonstration contractor
      const ms0 = months(); Object.assign(prog, { 'reno-prog': isoD(new Date(+ms0[0].split('-')[1], 6, 28)), 'irr-report': isoD(new Date(+ms0[0].split('-')[1], 7, 29)), 'garden-irr': isoD(new Date(+ms0[0].split('-')[1], 8, 10)) });
      prog['gard|GMS|' + ms0[1]] = prog['reno-prog']; prog['hard|GMS|' + ms0[2]] = prog['garden-irr']; prog['gard|NHS|' + ms0[1]] = prog['reno-prog']; d.progSeeded = true; save(); }
    const R = finCalc();
    const past = evs.filter(e => e.date < td), next = evs.filter(e => e.date >= td);
    const evScore = ev => { const v = M.kpis.map(k => C.eventScore(c, ev, k.id)).filter(x => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
    const fails = ev => Object.values(ev.results || {}).filter(r => r && r.r === 'fail').length;
    const delivered = past.filter(e => e.logged), notLogged = past.filter(e => !e.logged);
    const evPass = delivered.filter(e => fails(e.logged) === 0).length;
    const reno = seasonalMonths('KPI-V'), gard = seasonalMonths('KPI-GD'), hard = seasonalMonths('KPI-HS');
    const inReno = next.filter(e => reno.includes(moOfDate(e.date)));
    const tight = next.filter(e => e.turn !== 'Standard');
    const kd = keyDates(), kdDue = kd.filter(k => !prog[k.id] && k.date < td), kdSoon = kd.filter(k => !prog[k.id] && k.date >= td && daysBetween(td, k.date) <= 45);
    const woDone = (R.f.wos || []).filter(w => ['Completed', 'Claimed'].includes(w.status));
    const progMonths = [['Renovations', reno, 'reno'], ['Garden programme', gard, 'gard'], ['Hard surface cleans', hard, 'hard']];
    const doneCount = (key, list) => vlist.reduce((a, x) => a + list.filter(mo => prog[key + '|' + x.id + '|' + mo]).length, 0);
    const dueCount = list => vlist.length * list.filter(mo => monthEnd(mo) < new Date(td + 'T00:00')).length;
    // Alerts
    const notes = [];
    if (notLogged.length) notes.push(['bad', `${notLogged.length} past event${notLogged.length > 1 ? 's have' : ' has'} no readiness scorecard: ${notLogged.slice(0, 4).map(e => dayName(e.date) + ' ' + (e.calName || e.name)).join('; ')}.`]);
    if (kdDue.length) notes.push(['bad', `${kdDue.length} annual submission${kdDue.length > 1 ? 's are' : ' is'} past due and not marked received: ${kdDue.map(k => k.title).join('; ')}.`]);
    if (inReno.length) notes.push(['warn', `${inReno.length} upcoming event${inReno.length > 1 ? 's fall' : ' falls'} in a renovation window (${[...new Set(inReno.map(e => moOfDate(e.date)))].join(', ')}): plan the renovation around ${inReno.length > 1 ? 'them' : 'it'}.`]);
    if (tight.length) notes.push(['warn', `${tight.length} upcoming event${tight.length > 1 ? 's are' : ' is a'} quick turnaround${tight.length > 1 ? 's' : ''} or back-to-back; changeover plans are due 10 working days before (Schedule 3, Appendix 1).`]);
    if (kdSoon.length) notes.push(['info', `Due in the next 45 days: ${kdSoon.map(k => `${k.title} (${fmtD(k.date)})`).join('; ')}.`]);
    if (R.overdue.length) notes.push(['bad', `${R.overdue.length} claim${R.overdue.length > 1 ? 's' : ''} past the payment date (Financials).`]);
    if (allV) VENUES.forEach(x => { if (!evs.some(e => e.venue === x.id)) notes.push(['info', `${x.name} has no events in the calendar or on the Events page yet: add them on the Events page with this venue selected.`]); });
    if (Y.months.some(m => m.rectification)) notes.push(['bad', `A rectification plan is required for ${Y.months.filter(m => m.rectification).map(m => m.month).join(', ')} (Performance Model).`]);
    // Year timeline
    const cols = ms.map(mo => `<div class="ct-h ${mo === moOfDate(td) ? 'now' : ''}">${esc(mo.slice(0, 3))}</div>`).join('');
    const evIn = mo => evs.filter(e => moOfDate(e.date) === mo);
    const kdIn = mo => kd.filter(k => moOfDate(k.date) === mo);
    const trow = (label, cell) => `<div class="ct-l">${label}</div>${ms.map((mo, i) => `<div class="ct-c ${mo === moOfDate(td) ? 'now' : ''}">${cell(mo, i)}</div>`).join('')}`;
    const timeline = `<div class="ct-grid"><div></div>${cols}
      ${trow('Events', mo => evIn(mo).map(e => `<i class="ct-ev t-${esc(String(e.tier || 'B')[0])} ${e.date < td ? (e.logged ? (fails(e.logged) ? 'fail' : 'ok') : 'miss') : 'up'}" title="${esc(dayName(e.date) + ' · ' + (e.calName || e.name) + ' · ' + vName(e.venue) + ' · Tier ' + (e.tier || ''))}"></i>`).join(''))}
      ${progMonths.map(([l, list, key]) => vlist.map(x => trow(`${esc(l)}${allV ? `<span class="ct-v">${esc(x.short)}</span>` : ''}`, mo => { const pk = key + '|' + x.id + '|' + mo; return list.includes(mo) ? `<button class="ct-win ${key} ${prog[pk] ? 'done' : ''}" data-hprog="${esc(pk)}" title="${esc(l)}, ${esc(x.short)}, ${esc(mo)}: click to mark ${prog[pk] ? 'not done' : 'done'}">${prog[pk] ? '✓' : ''}</button>` : ''; })).join('')).join('')}
      ${trow('Key dates', mo => kdIn(mo).map(k => `<i class="ct-kd ${prog[k.id] ? 'done' : k.date < td ? 'late' : ''}" title="${esc(fmtD(k.date) + ' · ' + k.title)}">◆</i>`).join(''))}
      ${trow('Score', mo => { const m = Y.months.find(x => x.month === mo); return m && m.overall != null ? `<span class="ct-sc ${m.below ? 'bad' : ''}">${m.overall.toFixed(0)}</span>` : ''; })}
    </div>`;
    const evRow = (e, up) => { const L = e.logged, sc = L ? evScore(L) : null, f = L ? fails(L) : 0, days = daysBetween(td, e.date);
      const confirm = addWorkDays(e.date, -10);
      return `<tr><td class="txt"><b>${esc(dayName(e.date))}</b>${e.ko && !/TBC/.test(e.ko) ? ` <span class="muted small">${esc(e.ko)}</span>` : ''}${up ? `<div class="small muted">in ${days} day${days === 1 ? '' : 's'}</div>` : ''}</td>
        <td class="txt">${esc(e.calName || e.name)}${allV ? `<span class="ct-vb v-${esc(e.venue)}">${esc((VENUES.find(x => x.id === e.venue) || {}).short || e.venue)}</span>` : ''}${e.comp ? `<div class="small muted">${esc(e.comp)}${e.note ? ' · ' + esc(e.note) : ''}</div>` : ''}</td><td>${esc(e.tier || '')}</td>
        <td><span class="ct-turn ${e.turn === 'Standard' ? '' : 'tight'}">${esc(e.turn)}</span>${e.gap != null ? `<div class="small muted">${e.gap} day gap</div>` : ''}</td>
        ${up ? `<td>${fmtD(confirm)}<div class="small muted">${confirm < td ? 'confirm now' : 'confirm details' + (e.turn !== 'Standard' ? ' and changeover plan' : '')}</div></td><td>${reno.includes(moOfDate(e.date)) ? '<span class="ct-turn tight">Renovation window</span>' : ''}</td>`
             : `<td>${L ? (sc == null ? '–' : `<b class="${f ? 'neg' : ''}">${sc.toFixed(0)}</b>`) : '<span class="neg small">No scorecard</span>'}</td><td>${L ? (f ? `<span class="neg">${f} failure${f > 1 ? 's' : ''}</span>` : '<span class="ok-t">All passed</span>') + (L.firstAfterRenovation ? '<div class="small muted">First after renovation</div>' : '') : ''}</td><td>${L ? `<a href="#events" class="small" data-goevent="${esc(L.id)}">Scorecard</a>` : '<a href="#events" class="small">Log it</a>'}</td>`}</tr>`; };
    return `
    <div class="fin-head"><div><div class="label">Contract dashboard · ${esc(S.ui.contractor)} · ${esc(yearObj().name)}</div><h1>${allV ? 'Auckland Stadiums Maintenance' : esc(vName(vv))}</h1><p class="muted">Work completed, events, programme windows and key dates for the contract year, as at ${fmtD(td)}.</p></div></div>
    ${howTo('home', 'The contract at a glance. It brings together the Performance Model, the event calendar (Schedule 3, Appendix 1), the seasonal programme in the Monthly Weights, the annual submissions in the Technical Specification and the Financials.',
      [['Read the alerts', 'Needs attention lists anything late or coming up: missing event scorecards, overdue submissions, events in a renovation window, tight turnarounds and claims.'], ['Use the year plan', 'Each row is a month. Dots are events (green passed, red with failures, grey upcoming, hollow red no scorecard). Click a renovation, garden or hard surface block to mark that work done.'], ['Tick off key dates', 'Mark each annual submission received; overdue ones turn red.'], ['Drill in', 'Open an event’s scorecard, or go to the Dashboard and Financials for detail.']])}
    <div class="tiles">
      <div class="card tile"><div class="label">Events delivered</div><div class="big">${delivered.length}</div><div class="small">${delivered.length ? `${evPass} with every standard passed (${pc(evPass / delivered.length)})` : 'None logged yet'}${notLogged.length ? ` · ${notLogged.length} not logged` : ''}</div></div>
      <div class="card tile"><div class="label">Upcoming events</div><div class="big">${next.length}</div><div class="small">${next.length ? `Next: ${esc(dayName(next[0].date))}, ${esc(next[0].calName || next[0].name)}` : 'None in the calendar'}</div></div>
      <div class="card tile ${Y.average != null && Y.average < c.settings.passThreshold ? 'bad' : 'good'}"><div class="label">Performance score, year to date</div><div class="big">${Y.average == null ? '–' : Y.average.toFixed(1)}</div><div class="small">${allV ? '' : 'This venue’s events and deductions · '}${Y.reported} month${Y.reported === 1 ? '' : 's'} reported · <a href="#dashboard">Dashboard</a></div></div>
      <div class="card tile"><div class="label">Programme work done</div><div class="big">${progMonths.reduce((a, [, l, k]) => a + doneCount(k, l.filter(mo => monthEnd(mo) < new Date(td + 'T00:00'))), 0)} of ${progMonths.reduce((a, [, l]) => a + dueCount(l), 0)}</div><div class="small">Renovations, garden programme and hard surface cleans due so far</div></div>
      <div class="card tile"><div class="label">Work orders completed</div><div class="big">${woDone.length}</div><div class="small">${money(woDone.reduce((a, w) => a + (num(w.approved) ?? num(w.quote) ?? 0), 0))} · <a href="#workorders">Work orders</a></div></div>
      <div class="card tile"><div class="label">Certified to date</div><div class="big">${money(R.certYtd)}</div><div class="small">Forecast ${money(R.forecast)} of ${money(R.budYear)} budget · <a href="#finance">Financials</a></div></div>
    </div>
    ${notes.length ? `<div class="card fin-notes"><h2>Needs attention</h2><ul>${notes.map(([k, t]) => `<li class="fn-${k}">${esc(t)}</li>`).join('')}</ul></div>` : ''}
    <div class="card"><h2>Year plan</h2><p class="small muted">Renovation windows ${esc(reno.join(', ') || 'none')}; garden programme ${esc(gard.join(', '))}; hard surface cleans ${esc(hard.join(', '))} (from the Monthly Weights). Click a block to mark the work done.</p>${timeline}
      <div class="ct-key small muted"><span><i class="ct-ev ok"></i>Passed</span><span><i class="ct-ev fail"></i>Failures</span><span><i class="ct-ev miss"></i>No scorecard</span><span><i class="ct-ev up"></i>Upcoming</span><span><i class="ct-win reno"></i>Renovation</span><span><i class="ct-win gard"></i>Gardens</span><span><i class="ct-win hard"></i>Hard surfaces</span><span><i class="ct-kd">◆</i>Key date</span></div></div>
    <div class="grid2">
      <div class="card"><h2>Upcoming events</h2>${next.length ? `<div class="tablebox"><table class="t"><thead><tr><th class="txt">Date</th><th class="txt">Event</th><th>Tier</th><th>Turnaround</th><th>Confirm by</th><th></th></tr></thead><tbody>${next.slice(0, 8).map(e => evRow(e, true)).join('')}</tbody></table></div>${next.length > 8 ? `<p class="small muted">and ${next.length - 8} more in the calendar.</p>` : ''}` : '<p class="muted">No upcoming events in the calendar.</p>'}
        <p class="small muted">From the indicative event list in Schedule 3, Appendix 1 (to be confirmed by the TAU Events team) and the Events page. Confirm by = 10 working days before (readiness protocol).</p></div>
      <div class="card"><h2>Key dates</h2><ul class="ct-kdl">${kd.map(k => { const done = prog[k.id], late = !done && k.date < td;
        return `<li class="${done ? 'done' : late ? 'late' : ''}"><label><input type="checkbox" data-hkd="${k.id}" ${done ? 'checked' : ''}><span><b>${esc(k.title)}</b><span class="small muted">${fmtD(k.date)} · ${esc(k.ref)} · ${esc(k.who)}${done ? ` · received ${fmtD(done)}` : late ? ' · overdue' : ''}</span></span></label></li>`; }).join('')}</ul></div>
    </div>
    <div class="card"><h2>Event history</h2>${past.length ? `<div class="tablebox"><table class="t"><thead><tr><th class="txt">Date</th><th class="txt">Event</th><th>Tier</th><th>Turnaround</th><th>Readiness score</th><th>Result</th><th></th></tr></thead><tbody>${past.slice().reverse().map(e => evRow(e, false)).join('')}</tbody></table></div>` : '<p class="muted">No events yet this year.</p>'}</div>`;
  }
  document.addEventListener('change', e => {
    const t = e.target; if (!t.matches('[data-hkd]')) return;
    const p = yd().prog || (yd().prog = {}); if (t.checked) p[t.dataset.hkd] = today(); else delete p[t.dataset.hkd]; save(); route(true);
  });
  document.addEventListener('click', e => {
    const g = e.target.closest('[data-goevent]');
    if (g) { e.preventDefault(); S.ui.event = g.dataset.goevent; save(); location.hash = '#events'; setTimeout(() => { const el = document.getElementById('scorecard'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 80); return; }
    const t = e.target.closest('[data-hprog]'); if (!t) return; e.preventDefault();
    const p = yd().prog || (yd().prog = {}); if (p[t.dataset.hprog]) delete p[t.dataset.hprog]; else p[t.dataset.hprog] = today(); save(); route(true);
  });

  // Dashboard, All venues: results venue by venue (the contract score uses all venues together)
  function venueSplit() {
    const c = cfg(), d = yd(), ms = months(), Yall = C.year(c, d, ms);
    const rows = VENUES.map(v => { const dv = { ...d, events: (d.events || []).filter(x => vOf(x) === v.id), deductions: (d.deductions || []).filter(x => vOf(x) === v.id) };
      const Y = C.year(c, dv, ms), fails = dv.events.reduce((a, e) => a + Object.values(e.results || {}).filter(r => r && r.r === 'fail').length, 0);
      const pts = dv.deductions.filter(x => x.confirmed).reduce((a, x) => a + (Number(x.count) || 0) * C.points(c, x.ref), 0);
      return `<tr><td class="txt"><b>${esc(v.name)}</b></td><td class="num">${dv.events.length}</td><td class="num">${fails}</td><td class="num">${pts}</td><td class="num">${Y.average == null || !dv.events.length && !dv.deductions.length ? '–' : Y.average.toFixed(1)}</td><td><button class="linkbtn" data-govenue="${v.id}">View</button></td></tr>`; }).join('');
    return `<div class="card"><h2>Results by venue</h2><p class="small muted">The contract score (${Yall.average == null ? '–' : Yall.average.toFixed(1)} year to date) and the fee use all venues together. The venue score is what the score would be on that venue’s events and deductions alone.</p>
      <div class="tablebox"><table class="t"><thead><tr><th class="txt">Venue</th><th>Events</th><th>Event failures</th><th>Deduction points</th><th>Venue score, year to date</th><th></th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
  }
  document.addEventListener('click', e => { const b = e.target.closest('[data-govenue]'); if (!b) return; S.ui.venue = b.dataset.govenue; save(); route(); window.scrollTo({ top: 0 }); });

  /* ---------- drop-down menus in the top bar (Performance Model, Specifications) ---------- */
  function menuToggle(m, open) {
    if (!m) return; const btn = m.querySelector('.tab-btn'), list = m.querySelector('.tab-list');
    if (open == null) open = list.hidden; list.hidden = !open; btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) { document.querySelectorAll('.tab-menu').forEach(o => { if (o !== m) menuToggle(o, false); }); (list.querySelector('[aria-current="page"]') || list.querySelector('a')).focus(); }
  }
  const closeMenus = () => document.querySelectorAll('.tab-menu').forEach(m => menuToggle(m, false));
  document.addEventListener('click', e => {
    const b = e.target.closest('.tab-menu .tab-btn'); if (b) { e.preventDefault(); menuToggle(b.closest('.tab-menu')); return; }
    document.querySelectorAll('.tab-menu').forEach(m => { if (!m.contains(e.target) || e.target.closest('.tab-list a')) menuToggle(m, false); }); });
  document.addEventListener('keydown', e => { const list = document.querySelector('.tab-list:not([hidden])'); if (!list) return;
    const items = [...list.querySelectorAll('a')], i = items.indexOf(document.activeElement);
    if (e.key === 'Escape') { const m = list.closest('.tab-menu'); menuToggle(m, false); m.querySelector('.tab-btn').focus(); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus(); } });

  /* ---------- routing & events ---------- */
  const views = { dashboard: vDashboard, events: vEvents, deductions: vDeductions, bands: vBands, model: vModel, overview: vOverview, setup: vSetup, help: vHelp, spec: vSpec, general: vGeneral, contract: vContract, home: vHome, finance: vFinance, budget: vBudget, claims: vClaims, workorders: vWorkOrders, rates: vRates };
  function route(keepScroll) {
    const v = (location.hash || '#home').slice(1), name = views[v] ? v : 'home';
    document.querySelectorAll('.tabs a').forEach(a => a.setAttribute('aria-current', a.dataset.view === name ? 'page' : 'false'));
    document.querySelectorAll('.tab-menu').forEach(m => { const it = m.querySelector(`.tab-list a[data-view="${name}"]`);
      m.classList.toggle('on', !!it); m.querySelector('.tab-cur').textContent = it && name !== 'overview' ? it.firstChild.textContent : ''; });
    closeMenus();
    $('#monthSel').hidden = !(name === 'dashboard' || name === 'deductions');
    const y = window.scrollY; destroyCharts(); renderCtx();
    const note = modelNotice ? `<div class="card small" role="status"><div class="label">Model updated</div><p>${esc(modelNotice)}</p></div>` : '';
    modelNotice = '';
    const pmView = ['dashboard', 'events', 'deductions', 'overview'].includes(name);
    const vnote = pmView && venue() !== 'all' ? `<div class="card venue-note small" role="status"><b>${esc(vName(venue()))} only.</b> Scores and results on this page use this venue’s events and deductions. The contract score, fee and abatement use all three venues: choose <b>All venues</b> in the top bar.</div>` : '';
    $('#app').innerHTML = `<section class="view">${note}${vnote}${views[name]()}${name === 'dashboard' && venue() === 'all' ? venueSplit() : ''}</section>`;
    if (name === 'dashboard') charts = drawCharts();
    if (name !== 'help') lastView = name;
    if (keepScroll) window.scrollTo(0, y);
  }
  const toScorecard = () => { const el = document.getElementById('scorecard'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  const curEvent = () => (yd().events || []).find(e => e.id === S.ui.event);
  const dirty = () => {};
  document.addEventListener('click', e => {
    const t = e.target.closest('button, a'); if (!t) return;
    if (t.dataset.event) { e.preventDefault(); S.ui.event = t.dataset.event; save(); route(); toScorecard(); return; }
    if ('pf' in t.dataset) { const ev = curEvent(), ref = t.closest('[data-ref]').dataset.ref; ev.results = ev.results || {};
      if (!t.dataset.pf) delete ev.results[ref]; else ev.results[ref] = { ...(ev.results[ref] || {}), r: t.dataset.pf };
      dirty(); save(); route(true); return; }
    if (t.dataset.dsort) { e.preventDefault(); const so = S.ui.dedSort || { by: 'month', dir: -1 }; S.ui.dedSort = so.by === t.dataset.dsort ? { by: so.by, dir: -so.dir } : { by: t.dataset.dsort, dir: t.dataset.dsort === 'standard' || t.dataset.dsort === 'kpi' ? 1 : -1 }; S.ui.dedAllOpen = true; save(); route(true); return; }
    if (t.dataset.gomonth) { e.preventDefault(); S.ui.month = t.dataset.gomonth; save(); route(); window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    if (t.dataset.goytd) { e.preventDefault(); const el = document.getElementById('dedYtd'); if (el) el.open = true; if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    if (t.dataset.docgo != null) { e.preventDefault(); const [id, key, j] = t.dataset.docgo.split('|'); docGo(id, key || '', j == null || j === '' ? null : j, !!t.dataset.fromhits); return; }
    if (t.dataset.docsearch) { e.preventDefault(); const from = docSt($('#docQ').dataset.doc).q, st = docSt(t.dataset.docsearch); st.q = from; st.hl = ''; save(); location.hash = '#' + t.dataset.docsearch; return; }
    if (t.dataset.stdgo) { e.preventDefault(); S.ui.kfilter = 'all'; S.ui.ktype = 'all'; S.ui.kcat = 'all'; S.ui.fold = { ...(S.ui.fold || {}), 'mod-register': true }; S.ui.q = t.dataset.stdgo; save(); location.hash = '#model'; return; }
    if (t.dataset.kpigo) { e.preventDefault(); S.ui.kfilter = t.dataset.kpigo; S.ui.ktype = 'all'; S.ui.kcat = 'all'; S.ui.fold = { ...(S.ui.fold || {}), 'mod-register': true }; S.ui.q = ''; save(); location.hash = '#model'; return; }
    if (t.dataset.specstd) { e.preventDefault(); const ref = t.dataset.specstd; docGo('spec', specSecOfStd(ref), 'spec-std-' + ref); return; }
    if (t.dataset.specsec) { e.preventDefault(); docGo('spec', t.dataset.specsec, null); return; }
    if (t.dataset.helpgo) { e.preventDefault(); const el = document.getElementById(t.dataset.helpgo === 'ask' ? 'ask' : 'help-' + t.dataset.helpgo); if (el) { if (el.tagName === 'DETAILS') el.open = true; el.scrollIntoView({ behavior: 'smooth', block: 'start' }); el.classList.add('help-flash'); setTimeout(() => el.classList.remove('help-flash'), 1500); } return; }
    const act = t.dataset.act; if (!act) return;
    const d = yd();
    if (act === 'foldAll' || act === 'foldNone') { S.ui.fold = S.ui.fold || {}; document.querySelectorAll('details[data-fold]').forEach(x => { S.ui.fold[x.dataset.fold] = act === 'foldAll'; }); save(); route(true); return; }
    if (act === 'kclear') { S.ui.kfilter = 'all'; S.ui.ktype = 'all'; S.ui.kcat = 'all'; S.ui.q = ''; save(); route(true); return; }
    if (act === 'toList') { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    if (act === 'dashMonth' || act === 'dashYtd') { S.ui.dashView = act === 'dashYtd' ? 'ytd' : 'month'; save(); route(true); return; }
    if (act === 'chartBar' || act === 'chartLine') { S.ui.scoreChart = act === 'chartLine' ? 'line' : 'bar'; save(); route(true); return; }
    if (act === 'helpOpenAll' || act === 'helpCloseAll') { document.querySelectorAll('details.help-sec').forEach(d => d.open = act === 'helpOpenAll'); return; }
    if (act === 'print') { const ds = [...document.querySelectorAll('details.help-sec')], was = ds.map(d => d.open); ds.forEach(d => d.open = true); window.print(); ds.forEach((d, i) => d.open = was[i]); }
    if (act === 'pdf') savePdf(t);
    if (act === 'addEvent') { const ev = { id: uid('e'), date: '', month: '', name: '', tier: 'B', firstAfterRenovation: false, results: {}, venue: venue() === 'all' ? 'GMS' : venue() }; (d.events = d.events || []).push(ev); S.ui.event = ev.id; dirty(); save(); route(); toScorecard(); toast('Event added: enter its date and name'); }
    if (act === 'delEvent' && confirm('Delete this event and its scorecard?')) { d.events = d.events.filter(x => x.id !== S.ui.event); S.ui.event = null; save(); route(); }
    if (act === 'allPass') { const ev = curEvent(); M.standards.filter(s => s.event && (s.kpi !== 'KPI-V' || ev.firstAfterRenovation)).forEach(s => { if (!ev.results[s.ref]) ev.results[s.ref] = { r: 'pass', note: '' }; }); dirty(); save(); route(true); }
    if (act === 'addDed') { (d.deductions = d.deductions || []).push({ id: uid('d'), month: S.ui.month, ref: M.standards.find(s => s.cat).ref, count: 1, confirmed: false, note: '', venue: venue() === 'all' ? 'GMS' : venue() }); dirty(); save(); route(true); }
    if (act === 'delDed') { const id = t.closest('[data-did]').dataset.did; d.deductions = d.deductions.filter(x => x.id !== id); save(); route(true); }
    if (act === 'sendQ') sendQuestion(t);
    if (act === 'docClearHl') { docSt(t.dataset.doc).hl = ''; save(); route(true); return; }
    if (act === 'docBack') { const st = docSt(t.dataset.doc); st.q = st.hl; st.hl = ''; save(); route(); const b = $('#docQ'); if (b) b.focus(); return; }
    if (act === 'docPrint') { const ds = [...document.querySelectorAll('details.sp-clause')], was = ds.map(x => x.open); ds.forEach(x => x.open = true); window.print(); ds.forEach((x, i) => x.open = was[i]); return; }
    if (act === 'docOpenAll' || act === 'docCloseAll') { docSt(t.dataset.doc).open = act === 'docOpenAll' ? 'all' : ''; save(); document.querySelectorAll('details.sp-clause').forEach(x => x.open = act === 'docOpenAll'); return; }
    if (act === 'exportXlsx') exportXlsx();
    if (act === 'exportJson') download(`stadium-performance-model-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(S, null, 1));
    if (act === 'importJson') $('#importFile').click();
    if (act === 'clearSample' && confirm('Remove the sample results (events, deductions, relief and bands)? Settings and weightings are kept. You can load the sample again from Setup.')) {
      const keep = S.settings; S = fresh(); S.settings = keep; S.contractors = ['Contractor']; S.ui.contractor = 'Contractor'; S.ui.month = M.contractYear.months[0]; S.sampleCleared = true; yd().lastReported = 'none'; save(); route(); window.scrollTo({ top: 0 }); toast('Sample data removed. Rename the contractor in Setup.'); }
    if (act === 'reset' && confirm('Clear all results and settings saved in this browser?')) { S = fresh(); S.sampleCleared = true; save(); route(); toast('Cleared'); }
    if (act === 'resetSettings' && confirm('Restore the model weightings and settings?')) { S.settings = { values: {}, weights: {}, mweights: {}, pass: {}, categories: {} }; save(); route(); }
    if (act === 'sample' && (!hasData() || confirm('Replace the results saved in this browser with sample data?'))) loadSample(true);
    if (act === 'addContractor') { S.contractors.push('New contractor'); save(); route(); }
    if (act === 'addYear') { const last = S.years[S.years.length - 1], n = S.years.length + 1;
      const ms = last.months.map(m => { const [mm, yy] = m.split('-'); return mm + '-' + (+yy + 1); });
      S.years.push(newYear('Y' + n, 'Year ' + n, ms)); S.ui.year = 'Y' + n; S.ui.month = ms[0]; save(); route(); toast(`Year ${n} added`); }
  });
  document.addEventListener('input', e => {
    const t = e.target, d = yd();
    if (t.id === 'helpQ') { renderHits(t.value); return; }
    if (t.id === 'docQ') { renderDocHits(t.dataset.doc, t.value); return; }
    if (t.matches('[data-evnote]')) { const ev = curEvent(), ref = t.closest('[data-ref]').dataset.ref; ev.results[ref].note = t.value; save(); }
    else if (t.matches('[data-ev="name"], [data-ev="signedBy"]')) { curEvent()[t.dataset.ev] = t.value; dirty(); save(); }
    else if (t.matches('[data-d="note"]')) { const x = d.deductions.find(x => x.id === t.closest('[data-did]').dataset.did); x.note = t.value; save(); }
    else if (t.matches('[data-nareason]')) { d.notAssessed[S.ui.month][t.dataset.nareason] = t.value ? 'Other: ' + t.value : 'Other'; save(); }
    else if (t.matches('[data-con]')) { const i = +t.dataset.con, old = S.contractors[i]; S.contractors[i] = t.value; if (S.data[old]) { S.data[t.value] = S.data[old]; delete S.data[old]; } if (S.ui.contractor === old) S.ui.contractor = t.value; save(); renderCtx(); }
    else if (t.matches('[data-yname]')) { yearObj().name = t.value; save(); renderCtx(); }
  });
  document.addEventListener('change', e => {
    const t = e.target, d = yd(), num = v => v === '' ? '' : +v;
    if (t.id === 'contractorSel') { S.ui.contractor = t.value; S.ui.event = null; save(); route(); }
    else if (t.id === 'yearSel') { S.ui.year = t.value; S.ui.month = defaultMonth(); S.ui.event = null; save(); route(); }
    else if (t.id === 'monthSel') { S.ui.month = t.value; save(); route(); }
    else if (t.matches('[data-ev="date"]')) { const ev = curEvent(); ev.date = t.value; ev.month = monthOf(t.value); dirty(); save(); route(true); }
    else if (t.matches('[data-ev="tier"]')) { curEvent().tier = t.value; save(); }
    else if (t.matches('[data-ev="venue"]')) { curEvent().venue = t.value; save(); route(true); }
    else if (t.id === 'venueSel') { S.ui.venue = t.value; S.ui.event = null; save(); route(); }
    else if (t.matches('[data-ev="firstAfterRenovation"]')) { curEvent().firstAfterRenovation = t.checked; dirty(); save(); route(true); }
    else if (t.matches('[data-d]') && t.dataset.d !== 'note') { const x = d.deductions.find(x => x.id === t.closest('[data-did]').dataset.did);
      if (t.dataset.d === 'confirmed') x.confirmed = t.checked; else if (t.dataset.d === 'count') x.count = num(t.value); else if (t.dataset.d === 'venue') x.venue = t.value; else if (t.dataset.d === 'kpi') { const s1 = M.standards.find(s => s.kpi === t.value && (t.value === 'Report only' || s.cat)); if (s1) x.ref = s1.ref; } else x.ref = t.value; dirty(); save(); route(true); }
    else if (t.matches('[data-na]')) { d.notAssessed = d.notAssessed || {}; const mo = (d.notAssessed[S.ui.month] = d.notAssessed[S.ui.month] || {});
      if (t.checked) mo[t.dataset.na] = ''; else delete mo[t.dataset.na]; dirty(); save(); route(true); }
    else if (t.matches('[data-band]')) { d.bands = d.bands || {}; const b = (d.bands[t.dataset.band] = d.bands[t.dataset.band] || {});
      b[t.dataset.bf] = t.type === 'checkbox' ? t.checked : num(t.value); dirty(); save(); route(true); }
    else if (t.matches('[data-docsec]')) { docGo(t.dataset.docsec, t.value, null); }
    else if (t.matches('[data-docclause]')) { const el = t.value && document.getElementById(t.value); if (el) { el.open = true; el.scrollIntoView({ behavior: 'smooth', block: 'start' }); el.classList.add('help-flash'); setTimeout(() => el.classList.remove('help-flash'), 1600); } t.value = ''; }
    else if (t.matches('[data-kfilter]')) { if (S.ui.kfilter === 'event' || S.ui.kfilter === 'critical') S.ui.ktype = S.ui.kfilter; S.ui.kfilter = t.value; save(); route(true); }
    else if (t.matches('[data-ktype]')) { if (S.ui.kfilter === 'event' || S.ui.kfilter === 'critical') S.ui.kfilter = 'all'; S.ui.ktype = t.value; save(); route(true); }
    else if (t.matches('[data-kcat]')) { S.ui.kcat = t.value; save(); route(true); }
    else if (t.matches('[data-wview]')) { S.ui.wView = t.value; save(); route(true); }
    else if (t.matches('[data-mwview]')) { S.ui.mwView = t.value === 'all' ? null : +t.value; save(); route(true); }
    else if (t.matches('[data-exkpi]')) { S.ui.exKpi = t.value; save(); route(true); }
    else if (t.matches('[data-pagemonth]')) { S.ui.month = t.value; save(); route(true); }
    else if (t.matches('[data-dedf]')) { S.ui.dedF = { ...(S.ui.dedF || {}), [t.dataset.dedf]: t.value }; S.ui.dedAllOpen = true; save(); route(true); }
    else if (t.matches('[data-narsel]')) { d.notAssessed = d.notAssessed || {}; (d.notAssessed[S.ui.month] = d.notAssessed[S.ui.month] || {})[t.dataset.narsel] = t.value; save(); route(true); }
    else if (t.matches('[data-q]')) { S.ui.q = t.value; save(); route(true); }
    else if (t.matches('[data-last]')) { d.lastReported = t.value; S.ui.month = defaultMonth(); save(); route(true); }
    else if (t.matches('[data-trends]')) { d.trendsImproving = t.value === '1'; save(); }
    else if (t.matches('[data-ystartm], [data-ystarty]')) { const yy = +$('[data-ystarty]').value, mm = +$('[data-ystartm]').value + 1; const ms = [];
      for (let i = 0; i < 12; i++) { const mi = (mm - 1 + i) % 12, yi = yy + Math.floor((mm - 1 + i) / 12); ms.push(MN[mi] + '-' + yi); }
      if (hasData() && !confirm('Changing the contract year months may hide results recorded against the old months. Continue?')) { route(); return; }
      yearObj().months = ms; S.ui.month = ms[0]; save(); route(true); }
    else if (t.matches('[data-setv]')) { if (t.value === '') return; S.settings.values[t.dataset.setv] = t.dataset.pct ? +t.value / 100 : +t.value; save(); route(true); }
    else if (t.matches('[data-cat]')) { S.settings.categories[t.dataset.cat] = +t.value; save(); route(true); }
    else if (t.matches('[data-w]')) { S.settings.weights[t.dataset.w] = +t.value / 100; save(); route(true); }
    else if (t.matches('[data-mw]')) { const [k, i] = t.dataset.mw.split('|'); S.settings.mweights = S.settings.mweights || {}; (S.settings.mweights[k] = S.settings.mweights[k] || [])[+i] = +t.value / 100; save(); route(true); }
    else if (t.matches('[data-p]')) { S.settings.pass[t.dataset.p] = +t.value; save(); route(true); }
    else if (t.id === 'importFile' && t.files[0]) {
      t.files[0].text().then(txt => { const x = JSON.parse(txt); if (!x.settings || !x.data) throw new Error(); S = x; save(); route(); toast('Backup imported'); }).catch(() => toast('That file is not a valid backup'));
    }
  });
  document.addEventListener('toggle', e => { const t = e.target;
    if (t.matches && t.matches('details[data-fold]')) { S.ui.fold = S.ui.fold || {}; if (S.ui.fold[t.dataset.fold] !== t.open) { S.ui.fold[t.dataset.fold] = t.open; save(); }
      const h = t.querySelector('summary .fold-hint'); if (h) h.textContent = t.open ? 'hide' : 'show'; return; }
    if (t.matches && t.matches('details[data-dedall]')) { S.ui.dedAllOpen = t.open; save(); return; } if (!t.matches || !t.matches('details[data-how]')) return;
    S.ui.howOpen = S.ui.howOpen || {}; S.ui.howOpen[t.dataset.how] = t.open; save();
    const h = t.querySelector('summary .small'); if (h) h.textContent = 'click to ' + (t.open ? 'hide' : 'show'); }, true);
  // Hover cards for [data-tip] (dashboard bars and heat map)
  const tipEl = document.createElement('div'); tipEl.className = 'tip'; tipEl.hidden = true; tipEl.setAttribute('role', 'tooltip'); document.body.appendChild(tipEl);
  let tipFor = null;
  const placeTip = (x, y) => { const r = tipEl.getBoundingClientRect(), pad = 14;
    let l = x + pad, t = y + pad; if (l + r.width > innerWidth - 8) l = x - r.width - pad; if (t + r.height > innerHeight - 8) t = y - r.height - pad;
    tipEl.style.left = Math.max(8, l) + 'px'; tipEl.style.top = Math.max(8, t) + 'px'; };
  document.addEventListener('mouseover', e => { const t = e.target.closest && e.target.closest('[data-tip]');
    if (!t) { if (tipFor) { tipEl.hidden = true; tipFor = null; } return; }
    if (t !== tipFor) { tipFor = t; tipEl.innerHTML = t.dataset.tip; tipEl.hidden = false; } placeTip(e.clientX, e.clientY); });
  document.addEventListener('mousemove', e => { if (tipFor) placeTip(e.clientX, e.clientY); });
  document.addEventListener('scroll', () => { tipEl.hidden = true; tipFor = null; }, true);
  window.addEventListener('hashchange', () => { tipEl.hidden = true; tipFor = null; });
  window.addEventListener('hashchange', () => route());
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => route(true));
  function loadSample(go) {
    const c = SAMPLE.contractor; if (!S.contractors.includes(c)) S.contractors.unshift(c);
    S.data[c] = { [S.years[0].id]: SAMPLE.build(M) }; S.ui.contractor = c; S.ui.year = S.years[0].id; S.ui.month = 'Oct-2026'; S.ui.event = null; S.sample = true; save();
    if (go) { location.hash = '#dashboard'; route(); toast('Sample data loaded'); }
  }
  // First visit: show the sample so the dashboard is not empty.
  if (window.SAMPLE && !hasData() && !S.sampleCleared) loadSample(false);
  route();
})();

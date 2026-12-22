/* AAP-Portal Mobile — smart search: name matching, index and detail look-ups (pure, testable in Node) */
(function (root) {
  'use strict';
  var A = root.AAP || (typeof require !== 'undefined' ? require('./app.js') : null);

  // ---------- text ----------
  function sq(s) { return String(s == null ? '' : s).toLowerCase().replace(/[^a-z0-9฀-๿]/g, ''); }
  function words(s) { return String(s == null ? '' : s).toLowerCase().split(/[^a-z0-9฀-๿]+/).filter(Boolean); }
  function code(s) { return String(s == null ? '' : s).toUpperCase().replace(/[^A-Z0-9]/g, ''); }

  /** "rangbu" → true for ["rangsit","business","park"]: the query is made of word beginnings, in order */
  function initials(q, ws) {
    if (!q) return true;
    for (var i = 0; i < ws.length; i++) {
      var n = 0, w = ws[i]; while (n < w.length && n < q.length && w[n] === q[n]) n++;
      for (; n > 0; n--) if (initials(q.slice(n), ws.slice(i + 1))) return true;
    }
    return false;
  }
  /** Edit distance, stops early above max */
  function dist(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    var p = [], i, j; for (j = 0; j <= b.length; j++) p[j] = j;
    for (i = 1; i <= a.length; i++) {
      var c = [i], low = i;
      for (j = 1; j <= b.length; j++) { c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (c[j] < low) low = c[j]; }
      if (low > max) return max + 1; p = c;
    }
    return p[b.length];
  }

  /** 0 = no match, 100 = exact. `f` = prepared field {q: squashed, w: words} */
  function scoreField(Q, f) {
    if (!f.q) return 0;
    if (f.q === Q.q) return 100;
    if (f.q.indexOf(Q.q) === 0) return 90;
    for (var i = 0; i < f.w.length; i++) if (f.w[i].indexOf(Q.q) === 0) return 80;
    if (Q.q.length >= 2 && f.q.indexOf(Q.q) !== -1) return 70;
    if (Q.w.length > 1 && Q.w.every(function (w) { return f.q.indexOf(sq(w)) !== -1; })) return 66;
    if (Q.q.length >= 4 && initials(Q.q, f.w)) return 60;
    return 0;
  }
  function typoField(Q, f) {
    if (Q.q.length < 4) return 0;
    var max = Q.q.length >= 8 ? 2 : 1;
    if (/\d/.test(Q.q)) return 0;                             // codes must be right: K7021 is not K7024
    return f.w.concat([f.q]).some(function (w) { return dist(Q.q, w.slice(0, Q.q.length), max) <= max || dist(Q.q, w.slice(0, Q.q.length + 1), max) <= max; }) ? 40 : 0;
  }
  function scoreEntry(Q, e, fn) {
    var best = 0;
    for (var i = 0; i < e.f.length; i++) { var s = fn(Q, e.f[i]) - (i ? 3 : 0); if (s > best) best = s; }   // first field = the name itself
    if (!best && Q.w.length > 1 && fn === scoreField) {        // words spread over different fields: "km8 duraclean"
      var ok = Q.w.every(function (w) { var k = sq(w); return !k || e.f.some(function (f) { return f.q.indexOf(k) !== -1; }); });
      if (ok) best = 55;
    }
    return best;
  }

  // ---------- paint names: "SuperShield <Sheen>", "Supershield #Sheen", "TOA Supershield Sheen" → the same paint ----------
  var FAM = [
    [/s8000/, 'Pro Primer S8000'], [/s9000/, 'Ultimate S9000'], [/hydroquick/, 'Hydro Quick Primer'], [/quickprimer/, 'Quick Primer'], [/duraclean.*รองพื้น|รองพื้นปูนเก่าduraclean/, 'Duraclean รองพื้นปูนเก่า'],
    [/duracleana\+/, 'Duraclean A+'], [/duraclean/, 'Duraclean'], [/timbershield/, 'Timbershield'], [/acryco[at]/, 'Supershield Acrycoat'], [/aquagloss/, 'Supershield AquaGloss'], [/aquashield/, 'Aqua Shield'],
    [/supershieldprimer/, 'Supershield Primer'], [/supershield/, 'Supershield'], [/shield1primer|shield1รองพื้น/, 'Shield-1 Primer'], [/sh[il]+[el]*d1(?!0)/, 'Shield-1'], [/4seasonsprimer/, '4 Seasons Primer'],
    [/5in1/, '4 Seasons 5in1'], [/4seasons.*เคลือบ/, '4 Seasons สีเคลือบ'], [/4seasons/, '4 Seasons'], [/7in1/, '7 in 1'], [/glipton/, 'Glipton'], [/roadline/, 'Roadline Paint'], [/floorguard1000/, 'Floorguard 1000 SL'], [/floorguardputty/, 'Floorguard Putty'],
    [/floorguardpu/, 'Floorguard PU 100'], [/floorguardprimer/, 'Floorguard Primer'], [/floorguard100/, 'Floorguard 100'], [/hybrid.*wallsealer/, 'Hybridshield Wall Sealer'], [/hybrids/, 'Hybridshield'], [/5100/, '5100 Wall Sealer'], [/5200/, '5200 Wall Sealer'],
    [/h-?90/, 'H-90 Wall Sealer'], [/healthcare/, 'Healthcare'], [/aircare/, 'Aircare'], [/weatherbond(advance|beyond)/, 'Weatherbond Advance'], [/weatherbond/, 'Weatherbond'], [/vinilexcontact/, 'Vinilex Contact Primer'], [/vinilex/, 'Vinilex Acrylic'],
    [/undercoat|u\/?cwhite/, 'Undercoat White'], [/bodelacal/, 'Bodelac Aluminium Primer'], [/bodelacflat/, 'Bodelac Flat'], [/bodelac.*lv|bodelaclv/, 'Bodelac LV'], [/bodelac/, 'Bodelac'], [/redoxid.*lv/, 'Red Oxide Primer LV'], [/redoxid/, 'Red Oxide Primer'],
    [/greyoxide|greyprimer/, 'Grey Oxide Primer'], [/thinner/, ''], [/trafficpaint/, 'Traffic Paint'], [/excelprimer/, 'Excel Primer'], [/tileprimer/, 'Tile Primer'], [/contactprimer/, 'Contact Primer'], [/washprimer/, 'Wash Primer'], [/walltex/, 'Walltex'],
    [/superflex/, 'Superflex Primer'], [/stuccobond|สตัคโคบอนด์/, 'Stucco Bond'], [/stuccostyle|สตัคโคสไตล์/, 'Stucco Style'], [/roofpaint/, 'Roof Paint'], [/penetratingsealer/, 'Penetrating Sealer'], [/ultrablock/, 'Ultra Block'],
    [/acrylicfinish/, 'Acrylic Finish Topcoat'], [/acrylicfiller/, 'Acrylic Filler'], [/floor-?1030/, 'Floor-1030 Epoxy Primer'], [/floor-?3010/, 'Floor-3010 Epoxy SB'], [/floor-?4120/, 'Floor-4120 PUR'], [/skimcoat/, 'Skim Coat'], [/topguard/, 'Topguard PU']
  ];
  var memo = {};
  function paint(name) {
    name = String(name == null ? '' : name);
    if (memo[name]) return memo[name];
    var s = ' ' + name.toLowerCase().replace(/semi[\s-]*gloss|กึ่งเงา/g, ' sg ').replace(/super\s*matt|soft\s*matt|ด้าน/g, ' matt ').replace(/non[\s-]*reflective|ไม่สะท้อนแสง/g, ' nonref ').replace(/reflective|สะท้อนแสง/g, ' ref ')
      .replace(/ext\.?\s*&\s*int\.?/g, ' ').replace(/exterior|ภายนอก/g, ' ext ').replace(/interior|ภายใน/g, ' int ').replace(/ceil+ing|ฝ้า/g, ' ceiling ') + ' ';
    var tok = function (t) { return new RegExp('(^|[^a-z])' + t + '([^a-z]|$)').test(s); };
    var fin = tok('nonref') ? 'Non-Reflective' : tok('ref') ? 'Reflective' : tok('sg') ? 'SG' : tok('sheen') ? 'Sheen' : tok('matt?') ? 'Matt' : tok('flat') ? 'Flat' : tok('gloss') ? 'Gloss' : '';
    var loc = tok('ceiling') ? 'Ceiling' : tok('ext') ? 'Ext' : tok('int') ? 'Int' : '';
    if (loc === 'Ceiling') fin = '';                          // ceiling paint is always matt; sheets write it both ways
    var c = s.replace(/[^a-z0-9+ก-๙\/-]/g, '').replace(/shield-1/g, 'shield1').replace(/shiled-1/g, 'shield1').replace(/4-seasons/g, '4seasons'), fam = '', known = false;
    var hp = c.match(/hi-?pon(\d\d)-?(\d\d)/);
    if (hp && !/thinner/.test(c)) { fam = 'Hi-Pon ' + hp[1] + '-' + hp[2]; known = true; fin = ''; loc = ''; }
    else for (var i = 0; i < FAM.length; i++) if (FAM[i][0].test(c)) { fam = FAM[i][1]; known = !!fam; break; }
    if (/beger/.test(c)) known = false;
    if (!known) { fam = name.replace(/\s+/g, ' ').trim(); fin = ''; loc = ''; }
    if (/^(Bodelac Flat|Floorguard|Floor-|Stucco|Penetrating|Undercoat)/.test(fam)) { fin = ''; loc = ''; }
    return (memo[name] = { fam: fam, fin: fin, loc: loc, known: known, key: sq(fam) + (/\+/.test(fam) ? '+' : '') + '|' + loc + '|' + fin, label: [fam, loc, fin].filter(Boolean).join(' ') });
  }
  function brand(b) { b = String(b || '').toUpperCase(); return /TOA/.test(b) ? 'TOA' : /NIPPON|^NP/.test(b) ? 'NIPPON' : /BEGER/.test(b) ? 'BEGER' : b.trim(); }
  /** Same paint? A detail that one side does not mention (finish, inside/outside, brand) does not count as a difference. */
  function same(a, ab, b, bb) {
    ab = brand(ab); bb = brand(bb);
    var fam = function (x) { return sq(x.fam) + (/\+/.test(x.fam) ? '+' : ''); };
    return fam(a) === fam(b) && (!a.fin || !b.fin || a.fin === b.fin) && (!a.loc || !b.loc || a.loc === b.loc) && (!ab || !bb || ab === bb);
  }

  // ---------- index ----------
  var TYPES = [['site', 'ไซท์', '📍'], ['wage', 'ค่าแรง', '💰'], ['shade', 'รหัสสี', '🎨'], ['paint', 'ชื่อสี', '🪣'], ['po', 'PO', '📦'], ['quote', 'ใบเสนอราคา', '📄'], ['worker', 'คนงาน', '👷']];
  function build(D) {
    var out = [], sites = {}, kwOf = {};
    var F = function (list) { return list.filter(Boolean).map(function (x) { return { q: sq(x), w: words(x) }; }); };
    var add = function (t, id, title, sub, fields, x) { out.push({ t: t, id: id, title: title, sub: sub, f: F(fields), x: x || {} }); };

    (D.sites || []).forEach(function (s) { sites[s.name] = { active: s.active, client: s.client }; kwOf[s.name] = [s.code, s.nick].concat(s.kw || []); });
    [[D.uses, 's'], [D.prices, 'site'], [D.quotes, 's'], [D.tx, 's'], [D.pos, 'site']].forEach(function (p) {
      (p[0] || []).forEach(function (r) { var n = r[p[1]]; if (n && n !== '(ราคากลาง)' && !sites[n]) { sites[n] = { active: false }; kwOf[n] = []; } });
    });
    Object.keys(sites).forEach(function (n) {
      var s = sites[n];
      add('site', n, n, [s.active ? 'เปิดอยู่' : 'ปิดแล้ว/อื่นๆ', s.client].filter(Boolean).join(' · '), [n].concat(kwOf[n]), { on: s.active });
      if (D.role === 'owner') add('wage', n, 'ค่าแรง ' + n, 'รายสัปดาห์ + สะสม', [n, 'ค่าแรง ' + n].concat(kwOf[n]), { on: s.active });
    });

    var shades = {};
    var sh = function (raw, p, site) { var k = code(raw); if (k.length < 3 || k.length > 16 || !/\d/.test(k)) return; var e = shades[k] || (shades[k] = { raw: String(raw).trim(), p: {}, s: {} }); if (p) e.p[paint(p).label] = 1; if (site) e.s[site] = 1; };
    (D.stock || []).forEach(function (r) { sh(r.c, r.p); });
    (D.tx || []).forEach(function (r) { sh(r.c, r.p, r.s); });
    (D.uses || []).forEach(function (r) { sh(r.c, r.p, r.s); });
    (D.pos || []).forEach(function (p) { p.items.forEach(function (i) { sh(i.code, i.product, p.site); }); });
    Object.keys(shades).forEach(function (k) { var e = shades[k], q = stockOfShade(D, k); add('shade', k, e.raw, [q ? 'สต็อก ' + A.fmt(q) + ' ถัง' : 'ไม่มีสต็อก', Object.keys(e.s).length ? 'ใช้ที่ ' + Object.keys(e.s).slice(0, 2).join(', ') + (Object.keys(e.s).length > 2 ? ' +' + (Object.keys(e.s).length - 2) : '') : ''].filter(Boolean).join(' · '), [k, e.raw], { q: q }); });

    var sitesOf = siteCounter(D);
    paints(D).forEach(function (p) { var n = sitesOf(p.names[0], p.brand); add('paint', p.id, p.label, [p.brand, n ? 'ใช้ ' + n + ' ไซท์' : '', p.q ? 'สต็อก ' + A.fmt(p.q) + ' ถัง' : ''].filter(Boolean).join(' · '), [p.label, p.brand + ' ' + p.label].concat(p.names.slice(0, 6)), { q: p.q }); });

    (D.pos || []).forEach(function (p) {
      add('po', p.key, 'PO ' + (p.no || '(ร่าง)') + ' · ' + p.site, [p.status, p.brand, p.items.length + ' รายการ'].filter(Boolean).join(' · '),
        [p.no, 'PO ' + p.no, p.site].concat(kwOf[p.site] || [], p.items.map(function (i) { return i.code; }), p.items.map(function (i) { return i.product; })), { d: p.ordered, open: p.status !== 'ส่งแล้ว' });
    });
    quoteGroups(D.quotes || []).forEach(function (g) {
      var q = g.top; add('quote', g.id, q.no, [q.s, '฿' + A.baht(q.tot), q.x ? 'ยกเลิก' : ''].filter(Boolean).join(' · '), [q.no, q.s].concat(kwOf[q.s] || [], [q.subj, q.who, q.file]), { d: q.d, off: q.x });
    });
    (D.workers || []).forEach(function (w) { add('worker', w.id, w.id + ' ' + (w.nick || w.name), [w.name, w.on ? w.s : 'ไม่ทำงานแล้ว'].filter(Boolean).join(' · '), [w.id, w.nick, w.name, w.s].concat(kwOf[w.s] || []), { on: w.on }); });
    return out;
  }

  function tier(n) { return n >= 97 ? 2 : n >= 77 ? 1 : 0; }
  /** Search while typing. Returns [{t, label, icon, items (best first), total}], best group first. */
  function search(index, text, limit) {
    var Q = { q: sq(text), w: words(text) }; if (!Q.q) return [];
    var run = function (fn) { return index.map(function (e) { return { e: e, s: scoreEntry(Q, e, fn) }; }).filter(function (r) { return r.s > 0; }); };
    var hits = run(scoreField), typo = false;
    if (!hits.length) { hits = run(typoField); typo = hits.length > 0; }
    var groups = TYPES.map(function (t, n) {
      var list = hits.filter(function (r) { return r.e.t === t[0]; }).sort(function (a, b) {
        return b.s - a.s || (b.e.x.on ? 1 : 0) - (a.e.x.on ? 1 : 0) || (b.e.x.open ? 1 : 0) - (a.e.x.open ? 1 : 0) || (a.e.x.off ? 1 : 0) - (b.e.x.off ? 1 : 0) || (b.e.x.q ? 1 : 0) - (a.e.x.q ? 1 : 0) ||
          String(b.e.x.d || '').localeCompare(String(a.e.x.d || '')) || a.e.title.localeCompare(b.e.title, 'th');
      });
      return { t: t[0], label: t[1], icon: t[2], n: n, best: list.length ? list[0].s : 0, total: list.length, typo: typo, items: list.slice(0, limit || 5).map(function (r) { return r.e; }) };
    }).filter(function (g) { return g.total; });
    // exact or "starts with" groups come first, otherwise the fixed order
    return groups.sort(function (a, b) { return tier(b.best) - tier(a.best) || a.n - b.n; });
  }

  // ---------- look-ups ----------
  function stockOfShade(D, k) { return (D.stock || []).reduce(function (n, r) { return n + (code(r.c) === k ? r.q : 0); }, 0); }
  function openItems(D, fn, now) {
    var out = [];
    (D.pos || []).forEach(function (p) { if (p.status === 'รอสั่ง') return; p.items.forEach(function (i) { if (!i.shipped && fn(p, i)) out.push({ p: p, i: i, late: lateDays(p, now) }); }); });
    return out.sort(function (a, b) { return b.late - a.late; });
  }
  function lateDays(p, now) { var d = A.daysUntil(p.due, now); return d === null ? 0 : -d; }
  /** Undelivered items after their due date, most late first */
  function overdue(D, now) { return openItems(D, function () { return true; }, now).filter(function (x) { return x.late > 0; }); }

  /** Newest price per project for one paint, with the cheapest of each size marked */
  function pricesFor(D, name, br) {
    var P = paint(name), list = (D.prices || []).filter(function (x) { return same(P, br, paint(x.product), x.brand); }), min = {}, cnt = {};
    list.forEach(function (x) { var k = sq(x.product + x.size); cnt[k] = cnt[k] || {}; cnt[k][x.site] = 1; if (min[k] === undefined || x.price < min[k]) min[k] = x.price; });
    return A.newestFirst(list).map(function (x) { var k = sq(x.product + x.size); return { x: x, low: Object.keys(cnt[k]).length > 1 && x.price === min[k] }; });
  }

  function isSite(s) { return !!s && !/^(ออฟฟิศ|โกดัง|-)$/.test(s); }
  /** Fast site count per paint for the index: names are compared once, not once per row */
  function siteCounter(D) {
    var by = {}, add = function (p, b, s) { if (!isSite(s)) return; var k = b + '|' + p; (by[k] = by[k] || { P: paint(p), b: b, s: {} }).s[s] = 1; };
    (D.uses || []).forEach(function (r) { add(r.p, '', r.s); });
    (D.pos || []).forEach(function (p) { if (p.status !== 'รอสั่ง') p.items.forEach(function (i) { add(i.product, brand(p.brand), p.site); }); });
    (D.tx || []).forEach(function (r) { if (/นำออก|เบิก/.test(r.t)) add(r.p, brand(r.b), r.s); });
    var list = Object.keys(by).map(function (k) { return by[k]; });
    return function (name, br) { var P = paint(name), all = {}; list.forEach(function (x) { if (same(P, br, x.P, x.b)) for (var s in x.s) all[s] = 1; }); return Object.keys(all).length; };
  }
  /** Where a paint / colour is used, one row per site: สีโครงการ (colour tables + quotations) joined with POs and stock taken out */
  function usage(D, test) {
    var map = {}, open = {}, out = [];
    (D.sites || []).forEach(function (s) { open[s.name] = s.active; });
    var at = function (s) { if (!isSite(s)) return null; if (!map[s]) { map[s] = { s: s, on: !!open[s], codes: {}, areas: [], prods: [], ordered: {}, out: 0 }; out.push(map[s]); } return map[s]; };
    var put = function (u, p, c) { var l = paint(p).label; if (u.prods.indexOf(l) === -1) u.prods.push(l); if (/\d/.test(code(c))) u.codes[code(c)] = String(c).trim(); };
    (D.uses || []).forEach(function (r) { if (!test(r.p, '', r.c)) return; var u = at(r.s); if (!u) return; put(u, r.p, r.c); r.a.forEach(function (x) { if (u.areas.indexOf(x) === -1) u.areas.push(x); }); });
    (D.pos || []).forEach(function (p) { if (p.status === 'รอสั่ง') return; p.items.forEach(function (i) { if (!test(i.product, p.brand, i.code)) return; var u = at(p.site); if (!u) return; put(u, i.product, i.code); var z = String(i.size).replace(/\s+/g, ''); u.ordered[z] = (u.ordered[z] || 0) + i.qty; }); });
    (D.tx || []).forEach(function (r) { if (!/นำออก|เบิก/.test(r.t) || !test(r.p, r.b, r.c)) return; var u = at(r.s); if (!u) return; put(u, r.p, r.c); u.out += r.q; });
    return out.sort(function (a, b) { return (b.on ? 1 : 0) - (a.on ? 1 : 0) || a.s.localeCompare(b.s, 'th'); });
  }
  function usageOfPaint(D, name, br) { var P = paint(name); return usage(D, function (n, b) { return same(P, br, paint(n), b); }); }
  function usageOfShade(D, k) { return usage(D, function (n, b, c) { return code(c) === k; }); }
  /** What belongs under one PO item in the tree */
  function itemInfo(D, p, i) {
    var P = paint(i.product), c = code(i.code), areas = [];
    (D.uses || []).forEach(function (r) { if (r.s === p.site && code(r.c) === c && same(P, p.brand, paint(r.p), '')) r.a.forEach(function (x) { if (areas.indexOf(x) === -1) areas.push(x); }); });
    var pr = (D.prices || []).filter(function (x) { return x.site === p.site && sq(x.size) === sq(i.size) && same(P, p.brand, paint(x.product), x.brand); })[0];
    var others = usage(D, function (n, b, cc) { return code(cc) === c && same(P, p.brand, paint(n), b); }).map(function (u) { return u.s; }).filter(function (s) { return s !== p.site; });
    return { have: inStock(D, i, p.brand), areas: areas, price: pr ? pr.price : 0, others: others };
  }

  function shade(D, k, now) {
    var prods = {}, order = [], hit = function (c) { return code(c) === k; };
    var note = function (p, b) { var l = paint(p).label; if (!prods[l]) { prods[l] = { name: p, label: l, brand: '' }; order.push(l); } if (b && !prods[l].brand) prods[l].brand = brand(b); };
    var stock = (D.stock || []).filter(function (r) { return hit(r.c); }), tx = (D.tx || []).filter(function (r) { return hit(r.c); }), uses = (D.uses || []).filter(function (r) { return hit(r.c); });
    var pos = (D.pos || []).filter(function (p) { return p.items.some(function (i) { return hit(i.code); }); }).map(function (p) { return { p: p, items: p.items.filter(function (i) { return hit(i.code); }) }; });
    stock.forEach(function (r) { note(r.p, r.b); }); tx.forEach(function (r) { note(r.p, r.b); }); pos.forEach(function (x) { x.items.forEach(function (i) { note(i.product, x.p.brand); }); }); uses.forEach(function (r) { note(r.p, ''); });
    var raw = (stock[0] || tx[0] || uses[0] || {}).c || (pos[0] && pos[0].items[0].code) || k;
    return { id: k, raw: raw, sites: usageOfShade(D, k), stock: stock, tx: tx, uses: uses, pos: pos, wait: openItems(D, function (p, i) { return hit(i.code); }, now), paints: order.map(function (l) { return prods[l]; }), qty: stock.reduce(function (n, r) { return n + r.q; }, 0) };
  }

  /** One entry per paint (brand + name), joined over every sheet */
  function paints(D) {
    var map = {}, order = [], brandsOf = {};
    var see = function (name, b, src, q) {
      var P = paint(name); if (!P.fam || (!P.known && src === 'use')) return;
      b = brand(b); var fk = sq(P.fam); if (b) { brandsOf[fk] = brandsOf[fk] || {}; brandsOf[fk][b] = 1; }
      order.push({ P: P, b: b, fk: fk, name: name, q: q || 0 });
    };
    (D.products || []).forEach(function (r) { see(r.name, r.brand, 'db'); }); (D.prices || []).forEach(function (r) { see(r.product, r.brand, 'price'); });
    (D.stock || []).forEach(function (r) { see(r.p, r.b, 'stock', r.q); }); (D.pos || []).forEach(function (p) { p.items.forEach(function (i) { see(i.product, p.brand, 'po'); }); });
    (D.uses || []).forEach(function (r) { see(r.p, '', 'use'); });
    order.forEach(function (o) {
      var bs = Object.keys(brandsOf[o.fk] || {}), b = o.b || (bs.length === 1 ? bs[0] : ''); if (!b && bs.length) return;      // same name at two makers: skip rows that don't say which
      var id = b + '|' + o.P.key, e = map[id] || (map[id] = { id: id, brand: b, label: o.P.label, names: [], q: 0 });
      e.q += o.q; if (e.names.indexOf(o.name) === -1) e.names.push(o.name);
    });
    return Object.keys(map).map(function (k) { return map[k]; });
  }
  function paintInfo(D, id, now) {
    var e = paints(D).filter(function (p) { return p.id === id; })[0]; if (!e) return null;
    var P = paint(e.names[0]), m = function (n, b) { return same(P, e.brand, paint(n), b); };
    var uses = (D.uses || []).filter(function (r) { return m(r.p, ''); }), codes = {};
    uses.forEach(function (r) { if (code(r.c)) codes[code(r.c)] = r.c; });
    return { id: id, label: e.label, brand: e.brand, name: e.names[0], sites: usageOfPaint(D, e.names[0], e.brand), stock: (D.stock || []).filter(function (r) { return m(r.p, r.b); }), tx: (D.tx || []).filter(function (r) { return m(r.p, r.b); }), uses: uses, codes: codes,
      pos: (D.pos || []).filter(function (p) { return p.items.some(function (i) { return m(i.product, p.brand); }); }).map(function (p) { return { p: p, items: p.items.filter(function (i) { return m(i.product, p.brand); }) }; }),
      wait: openItems(D, function (p, i) { return m(i.product, p.brand); }, now), prices: pricesFor(D, e.names[0], e.brand) };
  }

  /** Quotation revisions → one group, newest revision on top. Same number without a revision = separate documents. */
  function quoteGroups(quotes) {
    var by = {}, order = [];
    quotes.forEach(function (q, i) { var k = q.s + '|' + q.no.replace(/\s*Rev\.?\s*\d+.*$/i, ''); if (!by[k]) { by[k] = []; order.push(k); } by[k].push({ q: q, i: i }); });
    var out = [];
    order.forEach(function (k) {
      var g = by[k];
      if (g.some(function (x) { return x.q.rev > 0; })) { g = g.slice().sort(function (a, b) { return b.q.rev - a.q.rev || b.q.d.localeCompare(a.q.d); }); out.push({ id: k, top: g[0].q, old: g.slice(1).map(function (x) { return x.q; }) }); }
      else g.forEach(function (x, n) { out.push({ id: k + (n ? '#' + n : ''), top: x.q, old: [] }); });
    });
    return out.sort(function (a, b) { return b.top.d.localeCompare(a.top.d); });
  }

  function site(D, name, now) {
    var info = (D.sites || []).filter(function (s) { return s.name === name; })[0] || { name: name };
    return { name: name, info: info, pos: (D.pos || []).filter(function (p) { return p.site === name; }), wait: openItems(D, function (p) { return p.site === name; }, now), drops: (D.drops || []).filter(function (d) { return d.site === name; }),
      uses: (D.uses || []).filter(function (r) { return r.s === name; }), tx: (D.tx || []).filter(function (r) { return r.s === name; }), prices: (D.prices || []).filter(function (x) { return x.site === name; }),
      quotes: quoteGroups((D.quotes || []).filter(function (q) { return q.s === name; })), workers: (D.workers || []).filter(function (w) { return w.on && w.s === name; }) };
  }
  /** Stock we already have of an item somebody is about to order (same colour code when there is one) */
  function inStock(D, item, br) {
    var P = paint(item.product), c = code(item.code);
    return (D.stock || []).filter(function (r) { return r.q > 0 && same(P, br, paint(r.p), r.b) && code(r.c) === c; }).reduce(function (n, r) { return n + r.q; }, 0);
  }

  var api = { sq: sq, code: code, initials: initials, dist: dist, paint: paint, same: same, build: build, search: search, TYPES: TYPES, overdue: overdue, pricesFor: pricesFor, shade: shade, paints: paints, paintInfo: paintInfo,
    quoteGroups: quoteGroups, site: site, inStock: inStock, usageOfPaint: usageOfPaint, usageOfShade: usageOfShade, itemInfo: itemInfo, lateDays: lateDays };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.AAPS = api;
})(typeof window !== 'undefined' ? window : globalThis);

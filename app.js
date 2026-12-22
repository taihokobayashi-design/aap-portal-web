/* AAP-Portal Mobile — data layer + pure helpers (testable in Node) */
(function (root) {
  'use strict';

  // Google Apps Script web app (gas/Code.gs) — real data from POList + AAP · ฐานข้อมูลกลาง
  var API_URL = 'https://script.google.com/macros/s/AKfycbxAyybUUKiDVoMPItPAsSQ4raUOS4tow0y4aiq5UMBa_4Q9A7-qzgkLKu2i9s4vHzP4/exec';
  var LS_PIN = 'aap.pin', LS_DATA = 'aap.data', LS_RECENT = 'aap.recent', LS_PINS = 'aap.pins', LS_TOKEN = 'aap.token';

  var STATUS = {
    'รอสั่ง': { bg: '#fef3c7', fg: '#92400e', n: 1 },
    'สั่งแล้ว': { bg: '#eef3fd', fg: '#2c5aa0', n: 2 },
    'ส่งแล้ว': { bg: '#e7f5ee', fg: '#166534', n: 3 }
  };
  var TH_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

  // ---------- pure helpers ----------
  function norm(s) { return String(s == null ? '' : s).toLowerCase().trim(); }

  function filterPOs(list, status, query) {
    var q = norm(query);
    return list.filter(function (p) {
      if (status && status !== 'all' && p.status !== status) return false;
      if (!q) return true;
      var hay = [p.no, p.site, p.brand, p.to].concat((p.items || []).map(function (i) { return i.product + ' ' + i.code; }));
      return hay.some(function (f) { return norm(f).indexOf(q) !== -1; });
    });
  }

  function countByStatus(list) {
    var c = { all: list.length };
    Object.keys(STATUS).forEach(function (k) { c[k] = 0; });
    list.forEach(function (p) { if (c[p.status] !== undefined) c[p.status]++; });
    return c;
  }

  function openPoCount(list, site) {
    return list.filter(function (p) { return p.site === site && p.status !== 'ส่งแล้ว'; }).length;
  }

  /** "2026-11-30" → "30 พ.ย." (adds the year "69" when not this year) */
  function thDate(iso, now) {
    var m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return '';
    var y = Number(m[1]), thisYear = (now || new Date()).getFullYear();
    return Number(m[3]) + ' ' + TH_MONTHS[Number(m[2]) - 1] + (y !== thisYear ? ' ' + String(y + 543).slice(2) : '');
  }

  /** Days from today to an ISO date (negative = overdue) */
  function daysUntil(iso, now) {
    var m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return null;
    var d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    var t = now || new Date(); t = new Date(t.getFullYear(), t.getMonth(), t.getDate());
    return Math.round((d - t) / 86400000);
  }

  function colorSummary(colors) {
    var ordered = colors.filter(function (c) { return c.orderedQty > 0; }).length;
    return { total: colors.length, ordered: ordered, notOrdered: colors.length - ordered };
  }

  function groupBy(list, key) {
    var out = {}, order = [];
    list.forEach(function (x) { var k = x[key] || '-'; if (!out[k]) { out[k] = []; order.push(k); } out[k].push(x); });
    return order.map(function (k) { return { key: k, items: out[k] }; });
  }

  // ---------- paint prices ----------
  function hit(q, fields) { q = norm(q); return !q || q.split(/\s+/).every(function (w) { return fields.some(function (f) { return norm(f).indexOf(w) !== -1; }); }); }
  function byText(a, b) { return String(a).localeCompare(String(b), 'th'); }

  /** Sites that have prices: open sites first. The search matches the site name. */
  function priceSites(prices, query) {
    return groupBy(prices || [], 'site').filter(function (g) { return hit(query, [g.key]); })
      .map(function (g) { return { site: g.key, active: !!g.items[0].active, count: g.items.length, date: g.items.reduce(function (m, x) { return x.date > m ? x.date : m; }, '') }; })
      .sort(function (a, b) { return (b.active - a.active) || byText(a.site, b.site); });
  }

  /** Paints that have prices, with the newest price of any site. The search matches brand + name. */
  function priceProducts(prices, query) {
    var map = {}, order = [];
    (prices || []).forEach(function (x) {
      var k = x.brand + '|' + x.product;
      if (!map[k]) { map[k] = { key: k, brand: x.brand, product: x.product, items: [] }; order.push(k); }
      map[k].items.push(x);
    });
    return order.map(function (k) {
      var p = map[k]; p.items = newestFirst(p.items); p.latest = p.items[0];
      p.sites = groupBy(p.items, 'site').length; return p;
    }).filter(function (p) { return hit(query, [p.brand, p.product]); })
      .sort(function (a, b) { return byText(a.brand, b.brand) || byText(a.product, b.product); });
  }
  function newestFirst(list) {
    return list.slice().sort(function (a, b) { return String(b.date).localeCompare(String(a.date)) || byText(a.site, b.site) || a.price - b.price; });
  }
  function baht(n) { return Number(n).toLocaleString('en-US', { minimumFractionDigits: Number(n) % 1 ? 2 : 0, maximumFractionDigits: 2 }); }

  function fmt(n) { return Number(n).toLocaleString('en-US'); }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  /** true when the server has a different deployed build than the one running */
  function isNewBuild(current, latest) {
    current = String(current || ''); latest = String(latest || '');
    if (!latest || /^__/.test(latest)) return false;
    if (!current || /^__/.test(current)) return false;   // bundled copy: can't compare
    return current !== latest;
  }
  function reloadPage(url) { root.location.replace(url); }

  function validPayload(d) {
    return !!(d && d.ok && Array.isArray(d.pos) && Array.isArray(d.sites) && Array.isArray(d.projectColors));
  }

  // ---------- storage + network ----------
  function store() { try { return root.localStorage; } catch (e) { return null; } }
  // opened from the AK-ANAN PORTAL menu: the portal's login token replaces the PIN
  function embedded() { return !!root.AAP_TOKEN; }
  function portal() { var s; return String(root.AAP_TOKEN || ((s = store()) && s.getItem(LS_TOKEN)) || ''); }     // or logged in to this app with the portal user name
  function logout() { var s = store(); if (s) { var k = dataKey(); [k, LS_TOKEN, LS_PIN, LS_DATA, LS_RECENT, LS_PINS].forEach(function (x) { s.removeItem(x); }); } }
  function login(user, pass, opts) {
    var fetchFn = (opts && opts.fetch) || root.fetch, slow;
    var late = new Promise(function (ok, no) { slow = setTimeout(function () { no(new Error('ระบบตอบช้า กรุณากดเข้าใช้งานอีกครั้ง')); }, (opts && opts.wait) || 25000); });
    return Promise.race([late, fetchFn(API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'login', user: user, pass: pass }) })])
      .then(function (r) { clearTimeout(slow); return r; }, function (x) { clearTimeout(slow); throw x; })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (d) { if (!d || d.ok !== true || !d.token) throw new Error((d && d.message) || 'เข้าสู่ระบบไม่สำเร็จ'); var s = store(); if (s) { s.removeItem(LS_PIN); s.setItem(LS_TOKEN, d.token); } return d; });
  }
  function cred(pin, more) { var o = portal() ? { t: portal() } : { pin: pin }; Object.keys(more).forEach(function (k) { o[k] = more[k]; }); return JSON.stringify(o); }
  function dataKey() { return LS_DATA + (portal() ? '.' + portal().split('.')[0] : ''); }     // separate copy per portal user
  function getPin() { if (portal()) return 'portal'; var s = store(); return s ? s.getItem(LS_PIN) || '' : ''; }
  function setPin(p) { if (portal()) return; var s = store(); if (s) { if (p) s.setItem(LS_PIN, p); else s.removeItem(LS_PIN); } }
  function cached() {
    var s = store(); if (!s) return null;
    try { var d = JSON.parse(s.getItem(dataKey()) || 'null'); return validPayload(d) ? d : null; } catch (e) { return null; }
  }
  function saveCache(d) { var s = store(); if (s) try { s.setItem(dataKey(), JSON.stringify(d)); } catch (e) { /* quota */ } }

  // recent searches and pinned items: lists of {t, id, title} kept on this phone only
  function getList(k) { var s = store(); try { var l = JSON.parse((s && s.getItem(k)) || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; } }
  function setList(k, l) { var s = store(); if (s) try { s.setItem(k, JSON.stringify(l)); } catch (e) { /* quota */ } }
  function sameItem(a, b) { return a.t === b.t && a.id === b.id; }
  function recent() { return getList(LS_RECENT); }
  function addRecent(x) { setList(LS_RECENT, [x].concat(recent().filter(function (y) { return !sameItem(x, y); })).slice(0, 8)); }
  function clearRecent() { setList(LS_RECENT, []); }
  function pins() { return getList(LS_PINS); }
  function isPinned(x) { return pins().some(function (y) { return sameItem(x, y); }); }
  function togglePin(x) { var on = isPinned(x), l = pins().filter(function (y) { return !sameItem(x, y); }); setList(LS_PINS, on ? l : l.concat([x]).slice(-12)); return !on; }

  /** Owner only: wages of one site or one worker. Never stored on the phone. */
  function wages(pin, what, opts) {
    opts = opts || {};
    return (opts.fetch || root.fetch)(API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: cred(pin, { action: 'wages', site: what.site || '', worker: what.worker || '', fresh: !!opts.fresh }) })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (d) { if (!d || d.ok !== true || !Array.isArray(d.weeks)) { var e = new Error((d && d.message) || 'โหลดค่าแรงไม่สำเร็จ'); e.code = d && d.error; throw e; } return d; });
  }

  /** POST {pin} → payload. text/plain avoids a CORS preflight on Apps Script. */
  function load(pin, opts) {
    opts = opts || {};
    if (/^__/.test(API_URL)) return Promise.reject(new Error('ยังไม่ได้ตั้งค่า API_URL'));
    var fetchFn = opts.fetch || root.fetch, pre = !opts.fresh && root.AAP_PRE; root.AAP_PRE = null;   // the portal page starts this request before the screens are loaded
    return pre ? pre.then(keep) : fetchFn(API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: cred(pin, { fresh: !!opts.fresh }) })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(keep);
    function keep(d) {
        if (!d || d.ok !== true) { var e = new Error((d && d.message) || 'โหลดข้อมูลไม่สำเร็จ'); e.code = d && d.error; throw e; }
        if (!validPayload(d)) throw new Error('ข้อมูลที่ได้รับไม่ครบ');
        saveCache(d);
        return d;
    }
  }

  var api = {
    STATUS: STATUS, API_URL: API_URL, filterPOs: filterPOs, countByStatus: countByStatus, openPoCount: openPoCount,
    thDate: thDate, daysUntil: daysUntil, colorSummary: colorSummary, groupBy: groupBy, priceSites: priceSites, priceProducts: priceProducts, newestFirst: newestFirst, hit: hit, baht: baht, fmt: fmt, esc: esc,
    isNewBuild: isNewBuild, reloadPage: function (u) { api._reload(u); }, _reload: reloadPage,
    validPayload: validPayload, portal: portal, embedded: embedded, login: login, logout: logout, getPin: getPin, setPin: setPin, cached: cached, saveCache: saveCache, load: load, wages: wages, recent: recent, addRecent: addRecent, clearRecent: clearRecent, pins: pins, isPinned: isPinned, togglePin: togglePin,
    _setApiUrl: function (u) { API_URL = u; api.API_URL = u; }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.AAP = api;
})(typeof window !== 'undefined' ? window : globalThis);

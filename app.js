/* AAP-Portal Mobile — data + logic (pure functions are testable in Node) */
(function (root) {
  'use strict';

  // ---------- SAMPLE DATA (replace with real data / API later) ----------
  var STATUS = {
    'รอสั่ง': { bg: '#fef3c7', fg: '#92400e', n: 1 },
    'สั่งแล้ว': { bg: '#eef3fd', fg: '#2c5aa0', n: 2 },
    'ส่งแล้ว': { bg: '#e7f5ee', fg: '#166534', n: 3 }
  };

  var POS = [
    { no: 'PO.2569-0412', site: 'Mercure รังสิต', brand: 'TOA', items: 6, to: 'ไซท์', status: 'รอสั่ง', when: 'ขอเมื่อ 30 พ.ย. 10:42 · ด่วน' },
    { no: 'PO.2569-0411', site: 'LAM แหลมฉบัง', brand: 'Jotun', items: 4, to: 'LAM2', status: 'สั่งแล้ว', when: 'สั่ง 29 พ.ย. · นัดส่ง 2 ธ.ค.' },
    { no: 'PO.2569-0410', site: 'LAM แหลมฉบัง', brand: 'Jotun', items: 3, to: 'LAM1', status: 'สั่งแล้ว', when: 'สั่ง 29 พ.ย. · นัดส่ง 1 ธ.ค.' },
    { no: 'PO.2569-0408', site: 'LCB1 อาคาร 4', brand: 'Nippon', items: 5, to: 'ไซท์', status: 'ส่งแล้ว', when: 'ส่งถึง 28 พ.ย. 14:20' },
    { no: 'PO.2569-0407', site: 'Mercure รังสิต', brand: 'Beger', items: 2, to: 'คลัง', status: 'รอสั่ง', when: 'ขอเมื่อ 28 พ.ย. 16:05' },
    { no: 'PO.2569-0405', site: 'LCB1 อาคาร 4', brand: 'TOA', items: 8, to: 'ไซท์', status: 'ส่งแล้ว', when: 'ส่งถึง 26 พ.ย. 09:30' }
  ];

  var SITES = [
    { name: 'Mercure รังสิต', client: 'CES', ref: 'JO-[เลขที่]', state: 'กำลังทำ', workers: 12, drops: ['ไซท์ Mercure รังสิต'] },
    { name: 'LAM แหลมฉบัง', client: '[ลูกค้า]', ref: '[เลขสัญญา]', state: 'กำลังทำ', workers: 14, drops: ['LAM1 แหลมฉบัง1 — Laem Chabang, Bang Lamung', 'LAM2 แหลมฉบัง2 — Nong Khla Mai Rd, Si Racha'] },
    { name: 'LCB1 อาคาร 4', client: '[ลูกค้า]', ref: '[เลขสัญญา]', state: 'กำลังทำ', workers: 9, drops: ['ไซท์ LCB1 อาคาร 4'] }
  ];

  var BRANDS = [
    { name: 'TOA', colors: [
      { name: 'ขาวเนียน', code: 'TOA-0001', type: 'ภายใน', hex: '#f4f2ec' },
      { name: 'เทาหมอก', code: 'TOA-7214', type: 'ภายนอก', hex: '#b9bcbd' }] },
    { name: 'Jotun', colors: [
      { name: 'Classic White', code: 'JOTUN-9918', type: 'ภายนอก', hex: '#efece4' },
      { name: 'Sand Beige', code: 'JOTUN-1024', type: 'ภายนอก', hex: '#d8c6a8' },
      { name: 'Harbour Grey', code: 'JOTUN-0394', type: 'ภายนอก', hex: '#7d8589' }] }
  ];

  var VENDORS = [
    { ini: 'TOA', name: 'TOA Paint', contact: '[ผู้ติดต่อ]', credit: '[วัน]', tel: '' },
    { ini: 'JO', name: 'Jotun Thailand', contact: '[ผู้ติดต่อ]', credit: '[วัน]', tel: '' },
    { ini: 'NP', name: 'Nippon Paint', contact: '[ผู้ติดต่อ]', credit: '[วัน]', tel: '' },
    { ini: 'BG', name: 'Beger', contact: '[ผู้ติดต่อ]', credit: '[วัน]', tel: '' }
  ];

  var PROJECT_COLORS = [
    { site: 'Mercure รังสิต', colors: [
      { name: 'ขาวเนียน', brand: 'TOA', code: 'TOA-0001', zone: 'ผนังภายใน ชั้น 1–4', hex: '#f4f2ec', ordered: 360, used: 290 },
      { name: 'เทาหมอก', brand: 'TOA', code: 'TOA-7214', zone: 'ผนังทางเดิน', hex: '#b9bcbd', ordered: 90, used: 82 },
      { name: 'รองพื้นปูนใหม่', brand: 'Beger', code: 'BG-PRIMER', zone: 'ทุกพื้นที่', hex: '#e8e6df', ordered: 200, used: 120 }] },
    { site: 'LAM แหลมฉบัง', colors: [
      { name: 'Classic White', brand: 'Jotun', code: 'JOTUN-9918', zone: 'ภายนอก LAM1', hex: '#efece4', ordered: 540, used: 310 },
      { name: 'Harbour Grey', brand: 'Jotun', code: 'JOTUN-0394', zone: 'ภายนอก LAM2', hex: '#7d8589', ordered: 180, used: 160 }] },
    { site: 'LCB1 อาคาร 4', colors: [
      { name: 'Sand Beige', brand: 'Nippon', code: 'NP-1024', zone: 'ผนังภายนอก อาคาร 4', hex: '#d8c6a8', ordered: 270, used: 140 }] }
  ];

  // ---------- PURE LOGIC ----------
  var LOW_THRESHOLD = 0.15;

  function norm(s) { return String(s == null ? '' : s).toLowerCase().trim(); }

  function filterPOs(list, status, query) {
    var q = norm(query);
    return list.filter(function (p) {
      if (status && status !== 'all' && p.status !== status) return false;
      if (!q) return true;
      return [p.no, p.site, p.brand, p.to].some(function (f) { return norm(f).indexOf(q) !== -1; });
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

  function colorStats(c) {
    var ordered = Number(c.ordered) || 0, used = Math.max(0, Number(c.used) || 0);
    var left = ordered - used;
    var pct = ordered > 0 ? Math.min(100, Math.round((used / ordered) * 100)) : 0;
    var low = ordered > 0 ? left / ordered < LOW_THRESHOLD : false;
    return { left: left, pct: pct, low: low, over: left < 0 };
  }

  function siteTotals(colors) {
    return colors.reduce(function (a, c) {
      var s = colorStats(c);
      a.ordered += Number(c.ordered) || 0; a.used += Number(c.used) || 0; a.left += s.left;
      return a;
    }, { ordered: 0, used: 0, left: 0 });
  }

  function fmt(n) { return Number(n).toLocaleString('en-US'); }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  var api = {
    STATUS: STATUS, POS: POS, SITES: SITES, BRANDS: BRANDS, VENDORS: VENDORS, PROJECT_COLORS: PROJECT_COLORS,
    LOW_THRESHOLD: LOW_THRESHOLD, filterPOs: filterPOs, countByStatus: countByStatus, openPoCount: openPoCount,
    colorStats: colorStats, siteTotals: siteTotals, fmt: fmt, esc: esc
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.AAP = api;
})(typeof window !== 'undefined' ? window : globalThis);

// เทสหน้าจอของแท็บ "สถานะการผลิตรายขั้น" (ใบ 2 — การ์ดราย PO · ยังไม่มีสี ยังไม่มีปุ่มแท็บ)
//
// ใบนี้ยังไม่มีปุ่มแท็บ (มาใบ 4) จึงเปิดหน้าด้วย openStatus() ที่สลับ .view.active แล้วเรียก renderStatusReport()
// ข้อมูลทุกตัวเป็นของสมมติ (PO-A1 · PN-DEMO-… · SUB-A) · repo เป็น public (F3)
//
// ⚠️ ทุกฉากใส่รายการสลับลำดับโดยเจตนา และมีใบที่ poNo เป็น number จริง (บทเรียน #142)
// ⚠️ วันที่ที่ขึ้นกับ "วันนี้" เอามาจาก todayISO ของหน้าเว็บ ไม่ใช่นาฬิกาของ node

const { test, expect } = require('@playwright/test');
const { waitReady } = require('./app-state');

const APP = '/production_plan_tracker.html';
const K_STATE = 'tue_order_tracker_v1';

const order = (id, poNo, qty, extra = {}) => Object.assign({
  id, week: 'WK 01', poNo, pn: 'PN-DEMO-' + id, subName: 'TUE-U', orderQty: qty,
  orderDate: '2026-11-02', status: 'active',
  importedAt: '2026-11-02T00:00:00.000Z', updatedAt: '2026-11-02T00:00:00.000Z', _dirty: false
}, extra);
const rec = (id, orderId, process, qty, date, extra = {}) => Object.assign({
  id, date, orderId, process, qty, note: '', deviceName: 'เครื่องทดสอบ',
  createdAt: '2026-11-02T00:00:00.000Z', updatedAt: '2026-11-02T00:00:00.000Z',
  voided: false, _dirty: false
}, extra);

/* ขั้นที่เพิ่มเอง (trim) และขั้นนับแยก (repair) ตั้งไว้จริง (A3) */
const PROCS = [
  { id: 'winding', label: 'Winding', short: 'Winding' },
  { id: 'trim', label: 'Trimming', short: 'Trim' },
  { id: 'repair', label: 'งานซ่อม (นับแยก)', short: 'ซ่อม', standalone: true },
  { id: 'assembly', label: 'Assembly', short: 'Assembly' },
  { id: 'support', label: 'Support', short: 'Support' },
  { id: 'inspection', label: 'Inspection', short: 'Inspection' },
  { id: 'shipping', label: 'ส่งของ (Shipping)', short: 'Shipping' }
];

async function boot(page, orders, records, processes = PROCS) {
  await page.setViewportSize({ width: 1400, height: 1000 });
  await page.addInitScript(([k, o, r, p]) => localStorage.setItem(k, JSON.stringify({
    version: 1, deviceName: 't', processes: p,
    deadlineOffsets: { winding: 10, assembly: 17, support: null, inspection: 24, shipping: 28 },
    chartPref: { mode: '14', from: '', to: '', hidden: [] },
    orders: o, records: r, deliveryNotes: [], deltaWip: [], importHistory: []
  })), [K_STATE, orders, records, processes]);
  await page.goto(APP);
  await waitReady(page);
}

/** ยังไม่มีปุ่มแท็บจนใบ 4 — สลับ view เองแล้ววาด (ใบ 4 เปลี่ยนเป็น page.click ที่ปุ่มแท็บ) */
const openStatus = page => page.evaluate(() => {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.getElementById('view-status').classList.add('active');
  renderStatusReport();
});
/** วันที่ห่างจากวันนี้ของหน้าเว็บ n วัน */
const dayOf = (page, n) => page.evaluate(n => addDaysISO(todayISO(), n), n);
const pickProc = (page, p) => page.locator(`#srProcBtns button[data-proc="${p}"]`).click();
const pickSt = (page, st) => page.locator(`#srStatus button[data-st="${st}"]`).click();
const pressedProc = page => page.locator('#srProcBtns button[aria-pressed="true"]').getAttribute('data-proc');
/** การ์ดบนจอ ย่อเหลือของที่คนอ่านเห็น */
const cards = page => page.$$eval('#srList .sr-c', cs => cs.map(c => ({
  ids: [...c.querySelectorAll('.sr-tv')].map(x => x.textContent),
  nums: [...c.querySelectorAll('.sr-k b')].map(b => b.textContent),
  oqTitle: c.querySelector('.sr-k b').getAttribute('title'),
  x: (c.querySelector('.sr-x') || {}).textContent || null,
  body: c.querySelector('.sr-body').innerText.trim(),
  boxes: [...c.querySelectorAll('.sr-d')].map(d => ({
    cls: d.className, h: d.querySelector('.sr-h').textContent, dd: d.dataset.d,
    q: (d.querySelector('.sr-q') || {}).textContent || null,
    t: [...d.querySelectorAll('.sr-t')].map(t => t.innerText.replace(/\n/g, ' '))
  }))
})));
const cardOf = async (page, po) => (await cards(page)).find(c => c.ids[0] === 'PO: ' + po);
const counts = page => page.$$eval('#srStatus button', bs => Object.fromEntries(bs.map(b => [b.dataset.st, b.querySelector('.sr-cnt').textContent])));

// ── ก. ปุ่มขั้นและปุ่มสถานะ ──────────────────────────────────────

test('ปุ่มขั้นมาจากรายการขั้นของโปรแกรม — ขั้นที่เพิ่มเองมีปุ่ม ขั้นที่ซ่อนไม่มี ไม่มีตัวเลขบนปุ่ม', async ({ page }) => {
  const procs = PROCS.map(p => p.id === 'support' ? Object.assign({}, p, { hidden: true }) : p);
  await boot(page, [order('a', 'PO-A1', 500)], [rec('r1', 'a', 'trim', 40, '2026-11-04')], procs);
  await openStatus(page);
  const btns = await page.$$eval('#srProcBtns button', bs => bs.map(b => [b.dataset.proc, b.textContent, b.type]));
  expect(btns.map(b => b[0])).toEqual(await page.evaluate(() => PROCESSES.slice()));
  expect(btns.map(b => b[0]), 'ขั้นที่เพิ่มเองมีปุ่ม · ขั้นที่ซ่อนไม่มี').toEqual(expect.arrayContaining(['trim', 'repair']));
  expect(btns.map(b => b[0])).not.toContain('support');
  for (const [p, t, type] of btns) {
    expect(t, `${p}: ไม่มีตัวเลขบนปุ่ม (Mira 7.10)`).not.toMatch(/\d/);
    expect(type).toBe('button');
  }
  expect(await pressedProc(page), 'เปิดมาที่ขั้นแรกของสายหลัก').toBe('winding');
});

test('ขั้นที่กำลังดูถูกซ่อนจากเครื่องอื่น — ตกกลับขั้นแรกของสายหลัก และยอดรวมบนการ์ดยังเท่ากล่องที่เห็น', async ({ page }) => {
  await boot(page, [order('a', 'PO-A1', 500), order('b', 300, 500)], [
    rec('r2', 'a', 'support', 30, '2026-11-05'),
    rec('r1', 'a', 'support', 20, '2026-11-04'),
    rec('r3', 'b', 'winding', 70, '2026-11-04'),
    rec('r4', 'b', 'support', 10, '2026-11-04')
  ]);
  await openStatus(page);
  await pickProc(page, 'support');
  await pickSt(page, 'all');
  expect((await cardOf(page, 'PO-A1')).nums[1]).toBe('50');
  // เครื่องอื่นซ่อนขั้น support แล้วซิงค์มา — ทางเดียวกับรอบซิงค์จริง (applyProcessList + renderAll)
  await page.evaluate(() => {
    state.processes = state.processes.map(p => p.id === 'support' ? Object.assign({}, p, { hidden: true }) : p);
    applyProcessList(composeProcesses(state.processes));
    renderAll();
  });
  expect(await pressedProc(page)).toBe('winding');
  expect(await page.locator('#srProcBtns button[data-proc="support"]').count()).toBe(0);
  /* 🚨 ด่านนี้ถอดแล้วไม่ใช่แค่ "ไม่พัง" — การ์ดยังวาดขั้นที่ซ่อน แต่ยอดรวมกลายเป็น 0 ขณะกล่องมียอด (Tess 2) */
  const cs = await cards(page);
  expect(cs.length).toBe(2);
  for (const c of cs) {
    const sum = c.boxes.map(b => Number((b.q || '').replace(/,/g, ''))).filter(Number.isFinite).reduce((a, b) => a + b, 0);
    if (c.boxes.some(b => b.q)) expect(c.nums[1], `${c.ids[0]}: ยอดรวมต้องเท่าผลบวกของกล่อง`).toBe(String(sum));
  }
});

test('เลือกขั้นที่นี่ไม่ลาก dayProcess และ currentProcess ไปด้วย', async ({ page }) => {
  await boot(page, [order('a', 'PO-A1', 500)], [rec('r1', 'a', 'assembly', 40, '2026-11-04')]);
  await page.click('.tab-btn[data-tab="daily"]');
  const before = await page.evaluate(() => [currentProcess, dayProcess]);
  await openStatus(page);
  await pickProc(page, 'assembly');
  await pickProc(page, 'repair');
  expect(await pressedProc(page)).toBe('repair');
  expect(await page.evaluate(() => [currentProcess, dayProcess])).toEqual(before);
  expect(before).toEqual(['winding', 'winding']);
});

test('เปิดมาที่กำลังทำ · เลขบนปุ่มสถานะสามกลุ่มรวมกันเท่าทั้งหมด · ทุกปุ่มมีเลขแม้เป็น 0', async ({ page }) => {
  await boot(page, [order('c', 'PO-C3', 500), order('a', 300, 500), order('b', 'PO-B2', 500)], [
    rec('r1', 'a', 'winding', 100, '2026-11-04')
  ]);
  await openStatus(page);
  expect(await page.locator('#srStatus button[aria-pressed="true"]').getAttribute('data-st')).toBe('doing');
  const n = await counts(page);
  expect(n).toEqual({ doing: '1', none: '2', done: '0', all: '3' });
  expect(Number(n.doing) + Number(n.none) + Number(n.done)).toBe(Number(n.all));
  expect((await cards(page)).map(c => c.ids[0]), 'poNo ที่เป็น number ยังเรียงและขึ้นได้').toEqual(['PO: 300']);
  await pickSt(page, 'none');
  expect((await cards(page)).map(c => c.ids[0])).toEqual(['PO: PO-B2', 'PO: PO-C3']);
  expect(await page.locator('#srStatus button[aria-pressed="true"]').getAttribute('data-st')).toBe('none');
});

// ── ข. การ์ด ───────────────────────────────────────────────────

test('การ์ดบอกยอดสั่ง ยอดรวม คงเหลือ · "—" กับ "0" ต่างกัน · เกิน N · ไม่รวม N วัน · ยอดรวมติดลบโชว์เลขจริง', async ({ page }) => {
  await boot(page, [
    order('a', 'PO-A1', 500), order('e', 'PO-E5', 100), order('z', 'PO-Z0', 400), order('k', 'PO-K1', 200),
    order('q', 'PO-Q1', ''), order('m', 'PO-M1', '1,500'), order('n', 'PO-N1', 100)
  ], []);
  const d = [await dayOf(page, -2), await dayOf(page, -1)];
  await page.evaluate(([r]) => { state.records = r; }, [[
    rec('a2', 'a', 'winding', 150, d[1]), rec('a1', 'a', 'winding', 50, d[0]),
    rec('e1', 'e', 'winding', 150, d[0]),
    rec('z1', 'z', 'winding', 0, d[0], { note: 'รองาน' }),
    rec('k1', 'k', 'winding', 'abc', d[0]), rec('k2', 'k', 'winding', 80, d[1]),
    rec('q1', 'q', 'winding', 30, d[0]), rec('m1', 'm', 'winding', 30, d[0]),
    rec('n2', 'n', 'winding', -70, d[1]), rec('n1', 'n', 'winding', 20, d[0])
  ]]);
  await openStatus(page);
  await pickSt(page, 'all');
  expect((await cardOf(page, 'PO-A1')).nums, '(ก) คงเหลือ = ยอดสั่ง − ยอดรวม').toEqual(['500', '200', '300']);
  expect((await cardOf(page, 'PO-E5')).nums, 'เกินยอดสั่ง = คำ "เกิน N" ไม่ครอบที่ 0').toEqual(['100', '150', 'เกิน 50']);
  expect((await cardOf(page, 'PO-Z0')).nums, 'มีรายการแต่รวมได้ศูนย์ = "0" ไม่ใช่ "—"').toEqual(['400', '0', '400']);
  const k = await cardOf(page, 'PO-K1');
  expect(k.nums).toEqual(['200', '80', '120']);
  expect(k.x).toBe('ไม่รวม 1 วัน');
  for (const po of ['PO-Q1', 'PO-M1']) {
    const c = await cardOf(page, po);
    expect(c.nums, `${po}: ยอดสั่งอ่านไม่ได้ → "—" ทั้งยอดสั่งและคงเหลือ ไม่มี NaN`).toEqual(['—', '30', '—']);
  }
  expect((await cardOf(page, 'PO-Q1')).oqTitle).toBe('ไม่มียอดสั่งในข้อมูล');
  expect((await cardOf(page, 'PO-M1')).oqTitle).toBe('ยอดสั่งในข้อมูลคือ "1,500" อ่านเป็นตัวเลขไม่ได้');
  expect(await page.locator('#srList').innerText()).not.toContain('NaN');

  // (ข) ยอดรวมติดลบอยู่กลุ่มยังไม่เริ่ม (ข้อ 24) แต่หัวการ์ดต้องไม่อ่านว่า "ยังไม่คีย์" (Tess 4)
  await pickSt(page, 'none');
  const n = await cardOf(page, 'PO-N1');
  expect(n.nums).toEqual(['100', '-50', '150']);
  expect(n.boxes.map(b => b.q), 'กล่องทั้งสองขึ้น (+ วันนี้ไม่มียอด)').toEqual(['20', '-70', null]);

  // ใบที่ไม่มีรายการเลย = "—" และไม่มีกล่อง
  await page.evaluate(() => { state.records = []; renderStatusReport(); });
  const a = await cardOf(page, 'PO-A1');
  expect(a.nums).toEqual(['500', '—', '500']);
  expect(a.boxes).toEqual([]);
  expect(a.body).toBe('ยังไม่มีการคีย์ยอดของขั้นนี้');
});

test('ยอดรวมบนการ์ดเท่าช่องสะสมของหน้ายอดรายวันทุกขั้น — อ่านจากจอทั้งสองฝั่ง', async ({ page }) => {
  await boot(page, [order('b', 4321, 1000), order('a', 'PO-A1', 1000)], [
    rec('r2', 'a', 'winding', '120', '2026-11-05'),
    rec('r1', 'a', 'winding', 100, '2026-11-04'),
    rec('r3', 'a', 'winding', 999, '2026-11-06', { voided: true }),
    rec('r4', 'b', 'winding', 300, '2026-11-04'),
    rec('r5', 'b', 'assembly', 50, '2026-11-04')
  ]);
  await page.click('.tab-btn[data-tab="daily"]');
  await page.check('#dayShowAll');
  const onDaily = {};
  for (const po of ['4321', 'PO-A1']) {
    onDaily[po] = (await page.locator('#dayTable tbody tr', { hasText: po }).locator('td').nth(6).innerText()).trim();
  }
  await openStatus(page);
  await pickSt(page, 'all');
  for (const po of ['4321', 'PO-A1']) expect((await cardOf(page, po)).nums[1], po).toBe(onDaily[po]);
  expect(onDaily).toEqual({ 4321: '300', 'PO-A1': '220' });
});

test('กล่องสี่แบบมีคำบนกล่อง — ไม่มียอด · 0 กับเหตุผล · ค่าดิบ · วันที่ผิดโชว์วันที่ดิบ ไม่ผ่าน srDay', async ({ page }) => {
  await boot(page, [order('a', 'PO-A1', 100000)], []);
  const d = [];
  for (const n of [-3, -2, -1, 0]) d.push(await dayOf(page, n));
  await page.evaluate(([r]) => { state.records = r; }, [[
    rec('b3', 'a', 'winding', 10, 'abc'),
    rec('r4', 'a', 'winding', 'abc', d[3]),
    rec('b1', 'a', 'winding', 10, '1901-01-01'),
    rec('r3', 'a', 'winding', 0, d[2], { note: ' เครื่องเสีย ' }),
    rec('b2', 'a', 'winding', 10, '2026-02-30'),
    rec('r1', 'a', 'winding', 50, d[0])
  ]]);
  const heads = await page.evaluate(d => d.map(x => srDay(x).head), d);
  await openStatus(page);
  const c = await cardOf(page, 'PO-A1');
  expect(c.boxes.length, 'สี่วันในเส้นเวลา + สามกล่องวันที่ผิด · ไม่มีกล่องงอกจากวันที่ผิด').toBe(7);
  expect(c.boxes.map(b => b.h)).toEqual([...heads, 'วันที่ผิด', 'วันที่ผิด', 'วันที่ผิด']);
  expect(c.boxes[0]).toMatchObject({ q: '50', t: [] });
  expect(c.boxes[1]).toMatchObject({ q: null, t: ['ไม่มียอด'] });
  expect(c.boxes[1].cls).toContain('gap');
  expect(c.boxes[2]).toMatchObject({ q: '0', t: ['เครื่องเสีย'] });
  expect(c.boxes[2].cls).toContain('zero');
  expect(c.boxes[3]).toMatchObject({ q: 'abc', t: ['อ่านเป็นตัวเลขไม่ได้ ไม่นับในยอดรวม'] });
  expect(c.boxes[3].cls).toContain('bad');
  // Tess 3: แต่ละกล่องวันที่ผิดมีวันที่ดิบของตัวเอง · ทั้งรายการไม่มี "จ. -" ของ srDay('abc')
  expect(c.boxes.slice(4).map(b => [b.t[0], b.dd, b.q])).toEqual([
    ['1901-01-01', '1901-01-01', '10'], ['2026-02-30', '2026-02-30', '10'], ['abc', 'abc', '10']]);
  for (const b of c.boxes.slice(4)) expect(b.cls).toContain('bad');
  expect(c.boxes.slice(0, 4).map(b => b.dd)).toEqual(d);
  expect(await page.locator('#srList').innerText()).not.toMatch(/[ก-๙]+\. -/);
  // ยอดรวมของการ์ด = ทุกกล่องที่อ่านเป็นเลขได้ รวมวันที่ผิด (buildCumMap นับอยู่แล้ว)
  expect(c.nums[1]).toBe('80');
  expect(c.x).toBe('ไม่รวม 1 วัน');
});

test('กล่อง 0 ของขั้นส่งของไม่โชว์ "จากใบส่งสินค้า" หรือ "นำเข้าจากใบส่งงาน" เป็นเหตุผล', async ({ page }) => {
  await boot(page, [order('a', 'PO-A1', 500)], []);
  const words = await page.evaluate(() => [SOURCE_DELIVERY, SOURCE_SHIP_IMPORT]);
  const d = [await dayOf(page, -2), await dayOf(page, -1), await dayOf(page, 0)];
  await page.evaluate(([r]) => { state.records = r; }, [[
    rec('s2', 'a', 'shipping', 0, d[1], { note: words[1] }),
    rec('s1', 'a', 'shipping', 0, d[0], { note: words[0] }),
    rec('s3', 'a', 'shipping', 0, d[2], { note: 'รอรถ' })
  ]]);
  await openStatus(page);
  await pickProc(page, 'shipping');
  await pickSt(page, 'all');
  const c = await cardOf(page, 'PO-A1');
  expect(c.boxes.map(b => [b.q, b.t])).toEqual([['0', []], ['0', []], ['0', ['รอรถ']]]);
  const txt = await page.locator('#srList').innerText();
  for (const w of words) expect(txt).not.toContain(w);
});

test('ข้อความตอนไม่มีการ์ดตรงกับปุ่มสถานะที่กด', async ({ page }) => {
  await boot(page, [order('a', 'PO-A1', 100)], [rec('r1', 'a', 'winding', 100, '2026-11-04')]);
  await openStatus(page);
  const empty = () => page.locator('#srList .sr-empty').innerText();
  expect(await empty()).toBe('ไม่มีใบที่กำลังทำขั้น Winding');
  await pickSt(page, 'none');
  expect(await empty()).toBe('ทุกใบเริ่มขั้น Winding แล้ว');
  await pickSt(page, 'done');
  expect(await page.locator('#srList .sr-c').count()).toBe(1);
  await pickProc(page, 'assembly');
  expect(await empty()).toBe('ยังไม่มีใบที่ทำขั้น Assembly ครบ');
  await page.evaluate(() => { state.orders = []; });
  await pickSt(page, 'all');
  expect(await empty()).toBe('ไม่มีใบที่ตรงกับตัวกรอง');
});

test('ในรายการการ์ดไม่มีช่องกรอก ช่องเลือก contenteditable หรือปุ่ม · กล่องวันที่ไม่รับโฟกัสและไม่ชวนกด', async ({ page }) => {
  await boot(page, [order('a', 'PO-A1', 500)], []);
  const d = [await dayOf(page, -2), await dayOf(page, 0)];
  await page.evaluate(([r]) => { state.records = r; }, [[
    rec('r1', 'a', 'winding', 50, d[0]), rec('r2', 'a', 'winding', 0, d[1], { note: 'รองาน' }),
    rec('r3', 'a', 'winding', 'abc', d[1]), rec('r4', 'a', 'winding', 5, 'abc')
  ]]);
  await openStatus(page);
  expect(await page.locator('#srList .sr-d').count()).toBe(5);
  expect(await page.locator('#srList :is(input, select, textarea, button, [contenteditable], [tabindex])').count()).toBe(0);
  const cursors = await page.$$eval('#srList .sr-d, #srList .sr-d *', es => [...new Set(es.map(e => getComputedStyle(e).cursor))]);
  expect(cursors).not.toContain('pointer');
  // กด Tab ไล่ทั้งหน้า — โฟกัสต้องไม่เคยตกในรายการการ์ด
  await page.locator('#srProcBtns button').first().focus();
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => !!document.activeElement.closest('#srList'))).toBe(false);
  }
});

test('G3 — PO · P/N · Sub-Name · สัปดาห์ · ชื่อขั้น · ค่าดิบของยอด · เหตุผล · วันที่ดิบใน data-d แตกหน้าไม่ได้', async ({ page }) => {
  const x = n => `<img src=x onerror="window.__sr=${n}">`;
  const procs = PROCS.map(p => p.id === 'trim' ? Object.assign({}, p, { label: x(1) }) : p);
  await boot(page, [order('a', x(2), 500, { pn: x(3), subName: x(4), week: x(5) })], [], procs);
  const d = await dayOf(page, -1);
  const badDate = `"><img src=x onerror="window.__sr=6">`;
  await page.evaluate(([r]) => { state.records = r; }, [[
    rec('r1', 'a', 'trim', x(7), d),
    rec('r2', 'a', 'trim', 0, d, { note: x(8) }),
    rec('r3', 'a', 'trim', 5, badDate)
  ]]);
  await openStatus(page);
  await pickProc(page, 'trim');
  await pickSt(page, 'all');
  expect(await page.locator('#view-status img').count()).toBe(0);
  const c = await cardOf(page, x(2));
  expect(c.ids).toEqual(['PO: ' + x(2), 'P/N: ' + x(3), x(4), x(5)]);
  expect(await page.locator('#srProcBtns button[data-proc="trim"]').textContent()).toContain(x(1));
  expect(c.boxes.map(b => b.q), 'วันเดียวสองรายการ → สองกล่อง · วันนี้ไม่มียอด · วันที่ผิดท้ายสุด').toEqual([x(7), '0', null, '5']);
  expect(c.boxes[1].t).toEqual([x(8)]);
  expect(c.boxes[3]).toMatchObject({ dd: badDate, h: 'วันที่ผิด', t: [badDate] });
  expect(await page.locator('#srList .sr-k small').nth(1).textContent()).toBe('ยอดรวม ' + x(1));
  // ข้อความตอนว่างของขั้นนั้น (เคยหลุดจริงบนหน้ายอดรายวันทุกขั้น)
  await pickSt(page, 'done');
  expect(await page.locator('#srList .sr-empty').textContent()).toBe(`ยังไม่มีใบที่ทำขั้น ${x(1)} ครบ`);
  expect(await page.evaluate(() => window.__sr)).toBeUndefined();
});

test('วาดใหม่จากรอบซิงค์ไม่เปลี่ยนขั้นและสถานะที่เลือก · โฟกัสบนปุ่มไม่หลุด', async ({ page }) => {
  await boot(page, [order('a', 'PO-A1', 100)], [rec('r1', 'a', 'assembly', 100, '2026-11-04')]);
  await openStatus(page);
  await pickProc(page, 'assembly');
  await pickSt(page, 'done');
  await page.locator('#srStatus button[data-st="done"]').focus();
  await page.evaluate(() => renderAll());
  expect(await pressedProc(page)).toBe('assembly');
  expect(await page.locator('#srStatus button[aria-pressed="true"]').getAttribute('data-st')).toBe('done');
  expect(await page.evaluate(() => document.activeElement.dataset.st)).toBe('done');
  expect((await cards(page)).map(c => c.ids[0])).toEqual(['PO: PO-A1']);
});

test('บรรทัดตัวตนมีป้ายแค่ PO: กับ P/N: · Sub-Name กับสัปดาห์ไม่มีป้าย · ทั้งแถวตัวหนา', async ({ page }) => {
  await boot(page, [order('a', 'PO-A1', 500, { subName: 'SUB-A', week: 'WK 46 09.11.26' })],
    [rec('r1', 'a', 'winding', 50, '2026-11-04')]);
  await openStatus(page);
  await pickSt(page, 'all');
  const c = await cardOf(page, 'PO-A1');
  expect(c.ids).toEqual(['PO: PO-A1', 'P/N: PN-DEMO-a', 'SUB-A', 'WK 46 09.11.26']);
  const top = await page.locator('#srList .sr-top').innerText();
  expect(top).not.toContain('Sub-Name');
  expect(top).not.toContain('สัปดาห์');
  const w = await page.$$eval('#srList .sr-tv', es => es.map(e => Number(getComputedStyle(e).fontWeight)));
  expect(w.length).toBe(4);
  for (const v of w) expect(v).toBeGreaterThanOrEqual(600);
  expect(await page.$$eval('#srList .sr-tv', es => es.map(e => getComputedStyle(e).fontSize))).toEqual(['18px', '18px', '18px', '18px']);
});

// เทสหน้าจอของแท็บ "สถานะการผลิตรายขั้น" (ใบ 2 — การ์ดราย PO · ใบ 3 — สี บับเบิล ความเร็ว · ใบ 3ข — ทยอยวาด · ยังไม่มีปุ่มแท็บ)
//
// ⚠️ ใบ 3ข: การ์ดถูกทยอยวาด (#srList aria-busy="true" ระหว่างวาด) — ทุกครั้งที่เรียก renderStatusReport()/renderAll()
//    หรือกดปุ่ม ต้อง srSettle(page) ก่อนอ่านการ์ด · และการ์ดนอกจอใช้ content-visibility:auto ซึ่ง innerText ได้ค่าว่าง
//    จึงอ่านด้วย textContent (ไม่ขึ้นกับการจัดหน้า)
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

/** รอจนทยอยวาดครบ (ใบ 3ข) */
const srSettle = page => page.waitForSelector('#srList[aria-busy="false"]', { state: 'attached' });
/** ยังไม่มีปุ่มแท็บจนใบ 4 — สลับ view เองแล้ววาด (ใบ 4 เปลี่ยนเป็น page.click ที่ปุ่มแท็บ) */
const openStatus = async page => {
  await page.evaluate(() => {
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    document.getElementById('view-status').classList.add('active');
    renderStatusReport();
  });
  await srSettle(page);
};
/** วันที่ห่างจากวันนี้ของหน้าเว็บ n วัน */
const dayOf = (page, n) => page.evaluate(n => addDaysISO(todayISO(), n), n);
const pickProc = (page, p) => page.locator(`#srProcBtns button[data-proc="${p}"]`).click().then(() => srSettle(page));
const pickSt = (page, st) => page.locator(`#srStatus button[data-st="${st}"]`).click().then(() => srSettle(page));
const pressedProc = page => page.locator('#srProcBtns button[aria-pressed="true"]').getAttribute('data-proc');
/** การ์ดบนจอ ย่อเหลือของที่คนอ่านเห็น */
const cards = page => page.$$eval('#srList .sr-c', cs => cs.map(c => ({
  ids: [...c.querySelectorAll('.sr-tv')].map(x => x.textContent),
  nums: [...c.querySelectorAll('.sr-k b')].map(b => b.textContent),
  oqTitle: c.querySelector('.sr-k b').getAttribute('title'),
  x: (c.querySelector('.sr-x') || {}).textContent || null,
  body: c.querySelector('.sr-body').textContent.trim(),
  boxes: [...c.querySelectorAll('.sr-d')].map(d => ({
    cls: d.className, h: d.querySelector('.sr-h').textContent, dd: d.dataset.d,
    q: (d.querySelector('.sr-q') || {}).textContent || null,
    t: [...d.querySelectorAll('.sr-t')].map(t => [...t.childNodes].map(n => n.nodeName === 'BR' ? ' ' : n.textContent).join(''))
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
  await srSettle(page);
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

test('การ์ดบอกยอดสั่ง ยอดรวม คงเหลือ · "—" กับ "0" ต่างกัน · เกิน N · ไม่รวม N รายการ · ยอดรวมติดลบโชว์เลขจริง', async ({ page }) => {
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
  expect(k.x).toBe('ไม่รวม 1 รายการ');
  for (const po of ['PO-Q1', 'PO-M1']) {
    const c = await cardOf(page, po);
    expect(c.nums, `${po}: ยอดสั่งอ่านไม่ได้ → "—" ทั้งยอดสั่งและคงเหลือ ไม่มี NaN`).toEqual(['—', '30', '—']);
  }
  expect((await cardOf(page, 'PO-Q1')).oqTitle).toBe('ไม่มียอดสั่งในข้อมูล');
  expect((await cardOf(page, 'PO-M1')).oqTitle).toBe('ยอดสั่งในข้อมูลคือ "1,500" อ่านเป็นตัวเลขไม่ได้');
  expect(await page.locator('#srList').textContent()).not.toContain('NaN');

  // (ข) ยอดรวมติดลบอยู่กลุ่มยังไม่เริ่ม (ข้อ 24) แต่หัวการ์ดต้องไม่อ่านว่า "ยังไม่คีย์" (Tess 4)
  await pickSt(page, 'none');
  const n = await cardOf(page, 'PO-N1');
  expect(n.nums).toEqual(['100', '-50', '150']);
  expect(n.boxes.map(b => b.q), 'กล่องทั้งสองขึ้น (+ วันนี้ไม่มียอด)').toEqual(['20', '-70', null]);

  // ใบที่ไม่มีรายการเลย = "—" และไม่มีกล่อง
  await page.evaluate(() => { state.records = []; renderStatusReport(); });
  await srSettle(page);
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
  // กล่องวันนี้เขียน "วันนี้ DD/MM" แทนชื่อวันย่อ (ใบ 3)
  const heads = await page.evaluate(d => d.map((x, i) => i === 3 ? 'วันนี้ ' + srDay(x).head.split(' ')[1] : srDay(x).head), d);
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
  expect(await page.locator('#srList').textContent()).not.toMatch(/[ก-๙]+\. -/);
  // ยอดรวมของการ์ด = ทุกกล่องที่อ่านเป็นเลขได้ รวมวันที่ผิด (buildCumMap นับอยู่แล้ว)
  expect(c.nums[1]).toBe('80');
  expect(c.x).toBe('ไม่รวม 1 รายการ');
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
  const txt = await page.locator('#srList').textContent();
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
  await srSettle(page);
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

// ── ค. ใบ 3: สี · บับเบิล ─────────────────────────────────────────

/** สูตรผสมขาวเดียวกับ srTint() แต่เขียนแยกในเทส — ค่าที่คาดต้องไม่ได้มาจากโค้ดที่กำลังตรวจ */
const tint = (hex, pct) => 'rgb(' + [1, 3, 5].map(i => Math.round(255 + (parseInt(hex.slice(i, i + 2), 16) - 255) * pct / 100)).join(', ') + ')';
const lum = rgb => {
  const [r, g, b] = rgb.match(/\d+/g).slice(0, 3).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
/** สไตล์ที่คำนวณแล้วของทุกกล่องในการ์ดแรก */
const boxStyles = page => page.$$eval('#srList .sr-c:first-child .sr-d', ds => ds.map(d => {
  const h = getComputedStyle(d.querySelector('.sr-h')), s = getComputedStyle(d);
  return { cls: d.className.replace('sr-d', '').trim(), hBg: h.backgroundColor, hImg: h.backgroundImage, hColor: h.color,
    hWeight: Number(h.fontWeight), hLine: h.borderBottomStyle, border: s.borderTopStyle, borderColor: s.borderTopColor,
    bg: s.backgroundColor, shadow: s.boxShadow, text: d.innerText.replace(/\n/g, ' '), title: d.getAttribute('title') };
}));

test('27 — หัววันที่บอกความหมาย: ผลิตได้ · 0 · ไม่มียอด · อ่านไม่ได้ · เกินยอดสั่ง · วันที่ผิด · กล่องหลังจุดเกินที่เป็น 0/ค่าดิบไม่แดง', async ({ page }) => {
  await boot(page, [order('a', 'PO-A1', 100), order('q', 'PO-Q1', '')], []);
  const d = [];
  for (const n of [-6, -5, -4, -3, -2, -1, 0]) d.push(await dayOf(page, n));
  await page.evaluate(([r]) => { state.records = r; }, [[
    rec('r7', 'a', 'winding', 5, 'xyz'),
    rec('r6', 'a', 'winding', 'abc', d[5]),
    rec('r1', 'a', 'winding', 60, d[0]),
    rec('r5', 'a', 'winding', 0, d[4], { note: 'รองาน' }),
    rec('r2', 'a', 'winding', 0, d[1], { note: 'รองาน' }),
    rec('r4', 'a', 'winding', 50, d[3]),
    rec('r8', 'a', 'winding', 10, d[6]),
    rec('q1', 'q', 'winding', 500, d[0])
  ]]);
  await openStatus(page);
  await pickSt(page, 'all');
  const day = tint(await page.evaluate(() => PROCESS_BY_ID.winding.color), 24);
  const s = await boxStyles(page);
  expect(s.map(b => b.cls)).toEqual(['', 'zero', 'gap', 'over', 'zero', 'bad', 'over today', 'bad']);
  expect(s[0]).toMatchObject({ hBg: day, hImg: 'none', hColor: 'rgb(31, 41, 55)', border: 'solid' });
  expect(s[1]).toMatchObject({ hBg: 'rgb(209, 213, 219)', hColor: 'rgb(31, 41, 55)' });
  expect(s[2]).toMatchObject({ hBg: 'rgb(255, 255, 255)', border: 'dashed', borderColor: 'rgb(156, 163, 175)', hLine: 'dashed' });
  expect(s[3]).toMatchObject({ hBg: 'rgb(185, 28, 28)', hColor: 'rgb(255, 255, 255)', border: 'solid' });
  expect(s[3].hWeight).toBeGreaterThanOrEqual(600);
  expect(s[3].text, 'สะสม 110 เกินยอดสั่ง 100 → คำบนกล่อง').toContain('เกินยอดสั่ง');
  expect(s[4].cls, 'ยอด 0 หลังจุดเกินยังเป็นหัวเทา ไม่แดง').toBe('zero');
  expect(s[6].cls, 'กล่องที่มียอดหลังจุดเกินแดงต่อ').toContain('over');
  for (const b of [s[5], s[7]]) {
    expect(b.hImg, 'อ่านไม่ได้และวันที่ผิด = ลายขีด').toContain('repeating-linear-gradient');
    expect(b).toMatchObject({ border: 'dashed', borderColor: 'rgb(185, 28, 28)', hLine: 'dashed', hColor: 'rgb(31, 41, 55)' });
    expect(b.hWeight).toBeGreaterThanOrEqual(600);
    expect(b.hBg, 'แยกจาก "เกินยอดสั่ง" ที่เป็นแดงทึบ').not.toBe(s[3].hBg);
  }
  expect(s[7].text, 'วันที่ผิดไม่ร่วมสะสม จึงไม่มีคำเกินยอดสั่ง').not.toContain('เกินยอดสั่ง');
  // ยอดสั่ง — : ไม่มีกล่องแดง และ "—" เป็นเทาเข้ม ไม่ใช่แดง
  const q = await page.$$eval('#srList .sr-c', cs => cs.map(c => ({ po: c.querySelector('.sr-tv').textContent,
    over: c.querySelectorAll('.sr-d.over').length, dash: getComputedStyle(c.querySelector('.sr-k b')).color })));
  expect(q.find(c => c.po === 'PO: PO-Q1')).toEqual({ po: 'PO: PO-Q1', over: 0, dash: 'rgb(75, 85, 99)' });
});

test('28 — คงเหลือ 0 เขียว · "เกิน N" แดงเข้ม · "ไม่รวม N รายการ" น้ำตาล · "—" เทาเข้ม', async ({ page }) => {
  await boot(page, [order('a', 'PO-A1', 100), order('b', 'PO-B2', 100), order('c', 'PO-C3', 100)], [
    rec('a1', 'a', 'winding', 100, '2026-11-04'),
    rec('b1', 'b', 'winding', 130, '2026-11-04'),
    rec('c1', 'c', 'winding', 'abc', '2026-11-04'), rec('c2', 'c', 'winding', 'x', '2026-11-04')
  ]);
  await openStatus(page);
  await pickSt(page, 'all');
  const k = await page.$$eval('#srList .sr-c', cs => cs.map(c => [c.querySelector('.sr-tv').textContent,
    [...c.querySelectorAll('.sr-k b, .sr-k .sr-x')].map(b => [b.textContent, getComputedStyle(b).color])]));
  const by = Object.fromEntries(k);
  expect(by['PO: PO-A1'][2]).toEqual(['0', 'rgb(22, 101, 52)']);
  expect(by['PO: PO-B2'][2]).toEqual(['เกิน 30', 'rgb(153, 27, 27)']);
  expect(by['PO: PO-C3'], 'Tess #157: นับรายการ ไม่ใช่วัน — สองรายการวันเดียวกัน').toEqual([
    ['100', 'rgb(31, 41, 55)'], ['0', 'rgb(31, 41, 55)'], ['ไม่รวม 2 รายการ', 'rgb(146, 64, 14)'], ['100', 'rgb(31, 41, 55)']]);
  await page.evaluate(() => { state.records = []; renderStatusReport(); });
  await srSettle(page);
  expect((await page.$$eval('#srList .sr-c:first-child .sr-k b', bs => bs.map(b => [b.textContent, getComputedStyle(b).color])))[1])
    .toEqual(['—', 'rgb(75, 85, 99)']);
});

test('29 — บับเบิลบอกวันเต็ม ยอด และที่มา · ไม่มีชื่อเครื่องขึ้น — · ส่งของขึ้นที่มาแทนเครื่อง', async ({ page }) => {
  await boot(page, [order('a', 'PO-A1', 1000)], []);
  const words = await page.evaluate(() => [SOURCE_DELIVERY, SOURCE_SHIP_IMPORT]);
  const d = [await dayOf(page, -5), await dayOf(page, -4), await dayOf(page, -3), await dayOf(page, -1), await dayOf(page, -2)];
  const full = await page.evaluate(d => d.map(x => srDay(x).full), d);
  await page.evaluate(([r]) => { state.records = r; }, [[
    rec('s4', 'a', 'shipping', 0, d[3], { note: 'รอรถ', deviceName: '' }),
    rec('s1', 'a', 'shipping', 1200, d[0], { note: words[0] }),
    rec('s2', 'a', 'shipping', 30, d[1], { note: words[1] }),
    rec('s3', 'a', 'shipping', 'abc', d[2], { deviceName: 'เครื่อง ข' })
  ]]);
  await openStatus(page);
  await pickProc(page, 'shipping');
  await pickSt(page, 'all');
  const t = (await boxStyles(page)).map(b => b.title);
  expect(t).toEqual([
    `${full[0]} · 1,200 ชิ้น · จากใบส่งสินค้า · ยอดสะสมถึงวันนี้ 1,200 เกินยอดสั่ง`,
    `${full[1]} · 30 ชิ้น · นำเข้าจากไฟล์ใบส่งงาน (ยอดเก่า) · ยอดสะสมถึงวันนี้ 1,230 เกินยอดสั่ง`,
    `${full[2]} · ค่าที่คีย์ "abc" อ่านเป็นตัวเลขไม่ได้ · เครื่องที่คีย์ เครื่อง ข`,
    `${full[4]} · ไม่มีรายการของขั้นนี้`,
    `${full[3]} · คีย์ไว้ว่าผลิต 0 · เหตุผล รอรถ · เครื่องที่คีย์ —`]);
});

test('30 — G3: ชื่อเครื่อง เหตุผล และค่าดิบใน title แตก attribute ไม่ได้', async ({ page }) => {
  await boot(page, [order('a', 'PO-A1', 500)], []);
  const d = await dayOf(page, -1);
  const x = n => `"><img src=x onerror="window.__sr3=${n}">`;
  await page.evaluate(([r]) => { state.records = r; }, [[
    rec('r1', 'a', 'winding', 5, d, { deviceName: x(1) }),
    rec('r2', 'a', 'winding', 0, d, { note: x(2), deviceName: x(3) }),
    rec('r3', 'a', 'winding', x(4), d)
  ]]);
  await openStatus(page);
  expect(await page.locator('#view-status img').count()).toBe(0);
  const t = (await boxStyles(page)).map(b => b.title);
  expect(t[0]).toContain('เครื่องที่คีย์ ' + x(1));
  expect(t[1]).toContain('เหตุผล ' + x(2) + ' · เครื่องที่คีย์ ' + x(3));
  expect(t[2]).toContain(`ค่าที่คีย์ "${x(4)}"`);
  expect(await page.evaluate(() => window.__sr3)).toBeUndefined();
});

test('73 — สีขั้นอยู่ที่พื้นหัวการ์ดอย่างเดียว: ขอบการ์ดสีกลางทุกด้าน · ปุ่มขั้นสีไม่ขึ้นกับขั้น · ไม่มีแถบความคืบหน้าหรือ %', async ({ page }) => {
  await boot(page, [order('a', 'PO-A1', 500)], [rec('r1', 'a', 'winding', 50, '2026-11-04'), rec('r2', 'a', 'assembly', 50, '2026-11-04')]);
  await openStatus(page);
  // ปุ่มมี transition .15s และเมาส์ค้างบนปุ่มที่เพิ่งกด (hover) — ปิดทั้งสองอย่างก่อนอ่านสี ไม่งั้นอ่านได้ค่ากลางทาง
  await page.addStyleTag({ content: '#view-status *{transition:none!important}' });
  const look = () => page.mouse.move(0, 0).then(() => page.evaluate(() => {
    const c = getComputedStyle(document.querySelector('#srList .sr-c')), top = getComputedStyle(document.querySelector('#srList .sr-top'));
    const btn = s => { const b = getComputedStyle(document.querySelector(`#srProcBtns button${s}`)); return [b.backgroundColor, b.color, b.borderTopColor]; };
    return { edge: ['Top', 'Right', 'Bottom', 'Left'].map(k => [c['border' + k + 'Width'], c['border' + k + 'Color']]),
      topEdge: [top.borderTopWidth, top.borderTopStyle], head: top.backgroundColor,
      on: btn('[aria-pressed="true"]'), off: btn('[aria-pressed="false"]') };
  }));
  const w = await look();
  expect(new Set(w.edge.map(String)).size, 'ขอบการ์ดเท่ากันทุกด้าน ไม่มีแถบสีด้านบน').toBe(1);
  expect(w.edge[0]).toEqual(['1px', 'rgb(201, 208, 218)']);
  expect(w.topEdge[1]).toBe('none');
  await pickProc(page, 'assembly');
  const a = await look();
  expect(a.head, 'หัวการ์ดเปลี่ยนตามขั้น').not.toBe(w.head);
  expect([a.on, a.off, a.edge], 'ปุ่มและขอบไม่เปลี่ยนตามขั้น').toEqual([w.on, w.off, w.edge]);
  expect(await page.locator('#view-status :is(progress, [role=progressbar])').count()).toBe(0);
  expect(await page.locator('#view-status').innerText()).not.toContain('%');
});

test('74 — หัววันที่ผลิตได้สีเดียวทุกกล่องไม่ว่ายอดมากน้อย · ตัวกล่องพื้นขาวทุกแบบ', async ({ page }) => {
  await boot(page, [order('a', 'PO-A1', 100)], []);
  const d = [];
  for (const n of [-4, -3, -2, -1]) d.push(await dayOf(page, n));
  await page.evaluate(([r]) => { state.records = r; }, [[
    rec('r1', 'a', 'winding', 1, d[0]), rec('r2', 'a', 'winding', 0, d[1], { note: 'รองาน' }),
    rec('r3', 'a', 'winding', 'abc', d[2]), rec('r4', 'a', 'winding', 5000, d[3]), rec('r5', 'a', 'winding', 5, 'bad')
  ]]);
  await openStatus(page);
  await page.evaluate(() => { state.orders[0].orderQty = 100000; renderStatusReport(); });
  await srSettle(page);
  const s = await boxStyles(page);
  expect(s.map(b => b.cls)).toEqual(['', 'zero', 'bad', '', 'gap today', 'bad']);
  expect(s[3].hBg, 'ยอด 1 กับ 5,000 หัวสีเดียวกัน').toBe(s[0].hBg);
  for (const b of s) expect(b.bg, b.cls).toBe('rgb(255, 255, 255)');
});

test('75 — เปลี่ยนขั้นแล้วสีหัวการ์ด หัววันที่ และตัวอย่างในแถบสัญลักษณ์เปลี่ยนตาม · ขั้นที่เพิ่มเองใช้สีของมัน · คอนทราสต์ ≥ 7:1', async ({ page }) => {
  const procs = PROCS.map(p => p.id === 'trim' ? Object.assign({}, p, { color: '#0d9488' }) : p);
  await boot(page, [order('a', 'PO-A1', 500)], [], procs);
  const d = await dayOf(page, -1);
  await page.evaluate(([r]) => { state.records = r; }, [[
    rec('r1', 'a', 'winding', 50, d), rec('r2', 'a', 'trim', 40, d), rec('r3', 'a', 'shipping', 30, d)]]);
  await openStatus(page);
  const legend = await page.locator('#view-status .sr-lg').elementHandle();
  const look = () => page.evaluate(() => ({
    card: getComputedStyle(document.querySelector('#srList .sr-top')).backgroundColor,
    day: getComputedStyle(document.querySelector('#srList .sr-d .sr-h')).backgroundColor,
    sw: getComputedStyle(document.querySelector('#view-status .sr-lg .sr-sw')).backgroundColor,
    ink: [...document.querySelectorAll('#srList .sr-top *, #srList .sr-h')].filter(e => e.firstChild && e.firstChild.nodeType === 3)
      .map(e => getComputedStyle(e).color)
  }));
  for (const [p, hex] of [['winding', '#2a78d6'], ['trim', '#0d9488'], ['shipping', '#d6409f']]) {
    await pickProc(page, p);
    const v = await look();
    expect([v.card, v.day, v.sw], p).toEqual([tint(hex, 20), tint(hex, 24), tint(hex, 24)]);
    for (const c of new Set(v.ink)) {
      expect(contrast(c, v.card), `${p}: ${c} บนหัวการ์ด`).toBeGreaterThanOrEqual(c === 'rgb(146, 64, 14)' || c === 'rgb(22, 101, 52)' || c === 'rgb(153, 27, 27)' ? 5 : 7);
    }
    expect(contrast('rgb(31, 41, 55)', v.day), `${p}: ตัวหนังสือบนหัววันที่`).toBeGreaterThanOrEqual(7);
  }
  expect(await legend.evaluate(e => e.isConnected), 'แถบสัญลักษณ์เป็น HTML คงที่ ไม่ถูกวาดใหม่').toBe(true);
  expect(await page.locator('#view-status .sr-lg li').allInnerTexts()).toEqual(
    ['ผลิตได้', 'คีย์ไว้ว่าผลิต 0', 'ไม่มียอด', 'เกินยอดสั่ง', 'อ่านไม่ได้ / วันที่ผิด', 'วันนี้']);
});

test('Tess #158 — ยอด 0 ที่ไม่มีเหตุผลก็หัวเทา · แถบสัญลักษณ์เรียกหัวเทาว่า "คีย์ไว้ว่าผลิต 0" ไม่อ้างว่ามีเหตุผล', async ({ page }) => {
  await boot(page, [order('a', 'PO-A1', 500)], []);
  const d = await dayOf(page, -1);
  await page.evaluate(([r]) => { state.records = r; }, [[rec('r1', 'a', 'winding', 0, d)]]);
  await openStatus(page);
  await pickSt(page, 'all');
  const c = await cardOf(page, 'PO-A1');
  expect(c.boxes[0]).toMatchObject({ q: '0', t: [] });
  expect(c.boxes[0].cls.split(' '), 'ไม่มีเหตุผลก็ได้คลาส zero').toContain('zero');
  const sw = await page.evaluate(() => [
    getComputedStyle(document.querySelector('#srList .sr-d.zero .sr-h')).backgroundColor,
    getComputedStyle(document.querySelector('#view-status .sr-lg .sr-sw.zero')).backgroundColor]);
  expect(sw[0], 'หัวกล่องสีเดียวกับตัวอย่างในแถบสัญลักษณ์').toBe(sw[1]);
  const zeroItem = await page.locator('#view-status .sr-lg li:has(.sr-sw.zero)').innerText();
  expect(zeroItem).toBe('คีย์ไว้ว่าผลิต 0');
  expect(await page.locator('#view-status .sr-lg').innerText()).not.toContain('มีเหตุผล');
});

test('76 — G3: สีขั้นที่ซิงค์มาผิดรูปแบบใช้เทาแทน · ไม่แตกหน้า · ไม่ยิงคำขอออกเน็ต · สีไม่อยู่ใน HTML ของการ์ด', async ({ page }) => {
  const evil = ['#111;background-image:url(http://example.invalid/x)', '#111" onmouseover="window.__sr4=1" x="'];
  const procs = PROCS.map(p => p.id === 'trim' ? Object.assign({}, p, { color: evil[0] })
    : p.id === 'repair' ? Object.assign({}, p, { color: evil[1] }) : p);
  const out = [];
  page.on('request', r => { if (!r.url().startsWith('http://127.0.0.1')) out.push(r.url()); });
  await boot(page, [order('a', 'PO-A1', 500)], [rec('r1', 'a', 'trim', 40, '2026-11-04'), rec('r2', 'a', 'repair', 4, '2026-11-04')], procs);
  await openStatus(page);
  for (const p of ['trim', 'repair']) {
    await pickProc(page, p);
    await pickSt(page, 'all');
    const v = await page.evaluate(() => ({ html: document.getElementById('view-status').innerHTML,
      card: getComputedStyle(document.querySelector('#srList .sr-top')).backgroundColor,
      day: getComputedStyle(document.querySelector('#srList .sr-d .sr-h')).backgroundColor,
      img: getComputedStyle(document.querySelector('#srList .sr-d .sr-h')).backgroundImage }));
    expect([v.card, v.day, v.img], p).toEqual([tint('#6b7280', 20), tint('#6b7280', 24), 'none']);
    for (const e of evil) expect(v.html).not.toContain(e.slice(0, 12));
    await page.locator('#srList .sr-d').first().hover();
  }
  await page.waitForTimeout(200);
  expect(out, 'ไม่มีคำขอออกนอกเครื่อง').toEqual([]);
  expect(await page.evaluate(() => window.__sr4)).toBeUndefined();
});

test('77 — ตัวหนังสือในแท็บไม่เล็กกว่า 14 px และอยู่ในชุดสีที่กำหนด · บรรทัดตัวตนตัวหนา', async ({ page }) => {
  await boot(page, [order('a', 'PO-A1', 100, { subName: 'SUB-A' }), order('b', 'PO-B2', 100)], []);
  const d = [];
  for (const n of [-4, -3, -2, -1]) d.push(await dayOf(page, n));
  await page.evaluate(([r]) => { state.records = r; }, [[
    rec('r1', 'a', 'winding', 60, d[0]), rec('r2', 'a', 'winding', 0, d[1], { note: 'รองาน' }),
    rec('r3', 'a', 'winding', 'abc', d[2]), rec('r4', 'a', 'winding', 50, d[3]), rec('r5', 'a', 'winding', 5, 'bad'),
    rec('b1', 'b', 'winding', 100, d[0])
  ]]);
  await openStatus(page);
  await pickSt(page, 'all');
  const ok = ['rgb(31, 41, 55)', 'rgb(55, 65, 81)', 'rgb(255, 255, 255)', 'rgb(22, 101, 52)', 'rgb(153, 27, 27)', 'rgb(146, 64, 14)', 'rgb(75, 85, 99)'];
  const bad = await page.evaluate(ok => [...document.querySelectorAll('#view-status *')]
    .filter(e => [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && e.offsetParent)
    .map(e => { const s = getComputedStyle(e); return [e.className || e.tagName, e.textContent.trim().slice(0, 20), parseFloat(s.fontSize), s.color]; })
    .filter(([, , f, c]) => f < 14 || !ok.includes(c)), ok);
  expect(bad).toEqual([]);
  const w = await page.$$eval('#srList .sr-tv', es => es.map(e => Number(getComputedStyle(e).fontWeight)));
  for (const v of w) expect(v).toBeGreaterThanOrEqual(600);
});

// ── ง. ข้อสังเกตของ Tess บน #157 ───────────────────────────────────

test('Tess #157 ข้อ 3 — รายการที่ date เป็น null ไม่โชว์คำว่า null ทั้งบนกล่องและใน data-d', async ({ page }) => {
  await boot(page, [order('a', 'PO-A1', 500)], []);
  await page.evaluate(([r]) => { state.records = r; }, [[rec('r1', 'a', 'winding', 5, null), rec('r2', 'a', 'winding', 7, '2026-11-04')]]);
  await openStatus(page);
  await pickSt(page, 'all');
  const c = await cardOf(page, 'PO-A1');
  const last = c.boxes[c.boxes.length - 1];
  expect(last).toMatchObject({ h: 'วันที่ผิด', dd: '', q: '5' });
  expect(await page.locator('#srList').innerHTML()).not.toContain('null');
});

test('Tess #157 ข้อ 4 — ขั้นที่โฟกัสอยู่ถูกซ่อนจากเครื่องอื่น → โฟกัสถอยไปปุ่มแรกของแถบ ไม่ตก BODY และจอไม่เลื่อน', async ({ page }) => {
  await boot(page, [order('a', 'PO-A1', 500)], [rec('r1', 'a', 'support', 5, '2026-11-04')]);
  await openStatus(page);
  await pickProc(page, 'support');
  await page.locator('#srProcBtns button[data-proc="support"]').focus();
  const y = await page.evaluate(() => scrollY);
  await page.evaluate(() => {
    state.processes = state.processes.map(p => p.id === 'support' ? Object.assign({}, p, { hidden: true }) : p);
    applyProcessList(composeProcesses(state.processes));
    renderAll();
  });
  await srSettle(page);
  expect(await page.evaluate(() => [document.activeElement.tagName, document.activeElement.dataset.proc]))
    .toEqual(['BUTTON', await page.evaluate(() => PROCESSES[0])]);
  expect(await page.evaluate(() => scrollY)).toBe(y);
});

test('Tess #157 ข้อ 5 — Sub-Name หรือสัปดาห์ว่าง ไม่วาดช่องเปล่ากลางบรรทัดตัวตน', async ({ page }) => {
  await boot(page, [order('a', 'PO-A1', 500, { subName: '', week: '  ' }), order('b', 'PO-B2', 500, { subName: null, week: 'WK 02' })],
    [rec('r1', 'a', 'winding', 5, '2026-11-04'), rec('r2', 'b', 'winding', 5, '2026-11-04')]);
  await openStatus(page);
  expect((await cardOf(page, 'PO-A1')).ids).toEqual(['PO: PO-A1', 'P/N: PN-DEMO-a']);
  expect((await cardOf(page, 'PO-B2')).ids).toEqual(['PO: PO-B2', 'P/N: PN-DEMO-b', 'WK 02']);
  expect(await page.$$eval('#srList .sr-tv', es => es.filter(e => !e.textContent.trim()).length)).toBe(0);
});

// ── จ. ใบ 3: แก้การ์ดในที่ (3-grant §5.2 ข้อ 4) ───────────────────────

const cardEls = page => page.evaluateHandle(() => [...document.querySelectorAll('#srList > *')]);
const sameAs = (page, h) => page.evaluate(old => { const now = [...document.querySelectorAll('#srList > *')];
  return now.map(e => old.indexOf(e)); }, h);

test('31 — รอบซิงค์ที่ข้อมูลไม่เปลี่ยน: การ์ดทุกใบเป็น element ตัวเดิม · หน้าไม่เด้ง · โฟกัสบนปุ่มขั้นไม่หลุด', async ({ page }) => {
  const os = [], rs = [];
  for (let i = 0; i < 30; i++) { os.push(order('o' + i, 'PO-' + String(i).padStart(2, '0'), 1000)); rs.push(rec('r' + i, 'o' + i, 'winding', 10, '2026-11-04')); }
  await boot(page, os, rs);
  await openStatus(page);
  await page.evaluate(() => scrollTo(0, 900));
  // locator.focus() เลื่อนปุ่มเข้าจอเอง — ต้องโฟกัสแบบไม่เลื่อน ไม่งั้นด่าน scrollY ไม่มีฟัน
  await page.evaluate(() => document.querySelector('#srProcBtns button[data-proc="winding"]').focus({ preventScroll: true }));
  const y = await page.evaluate(() => scrollY);
  expect(y).toBeGreaterThan(0);
  const h = await cardEls(page);
  const btn = await page.locator('#srProcBtns button[data-proc="winding"]').elementHandle();
  await page.evaluate(() => renderAll());
  await srSettle(page);
  expect(await sameAs(page, h)).toEqual([...Array(30).keys()]);
  expect(await page.evaluate(() => scrollY)).toBe(y);
  expect(await btn.evaluate(b => b.isConnected && document.activeElement === b), 'ปุ่มตัวเดิมและยังโฟกัสอยู่').toBe(true);
});

test('32 · 33 — แก้รายการเดียว: เปลี่ยนเฉพาะการ์ดของใบนั้น · ใบที่เพิ่งคีย์ครบหลุดจากกลุ่มและลำดับที่เหลือยังถูก', async ({ page }) => {
  await boot(page, [order('c', 'PO-C3', 100), order('a', 'PO-A1', 100), order('b', 300, 100), order('d', 'PO-D4', 100)], [
    rec('r1', 'a', 'winding', 10, '2026-11-04'), rec('r2', 'b', 'winding', 10, '2026-11-04'),
    rec('r3', 'c', 'winding', 10, '2026-11-04'), rec('r4', 'd', 'winding', 10, '2026-11-04')]);
  await openStatus(page);
  const ids = () => cards(page).then(cs => cs.map(c => c.ids[0]));
  const order0 = await ids();
  expect(order0).toEqual(['PO: 300', 'PO: PO-A1', 'PO: PO-C3', 'PO: PO-D4']);
  let h = await cardEls(page);
  await page.evaluate(() => { state.records.find(r => r.id === 'r3').qty = 20; renderAll(); });
  await srSettle(page);
  expect(await sameAs(page, h), 'ใบ 3ข: ทุกการ์ดเป็นกรอบเดิม รวม PO-C3 ที่ข้อมูลเปลี่ยน (แก้ข้างในแทนการแทน element)').toEqual([0, 1, 2, 3]);
  expect((await cardOf(page, 'PO-C3')).nums[1]).toBe('20');
  h = await cardEls(page);
  await page.evaluate(() => { state.records.find(r => r.id === 'r1').qty = 100; renderAll(); });
  await srSettle(page);
  expect(await ids()).toEqual(['PO: 300', 'PO: PO-C3', 'PO: PO-D4']);
  expect(await sameAs(page, h)).toEqual([0, 2, 3]);
  // กลับมาอยู่กลุ่มเดิมก็ต้องกลับมาที่เดิมในลำดับ
  await page.evaluate(() => { state.records.find(r => r.id === 'r1').qty = 50; renderAll(); });
  await srSettle(page);
  expect(await ids()).toEqual(order0);
  // ทุกใบครบ → ข้อความตอนว่างแทนการ์ด และกลับมาเป็นการ์ดได้
  await page.evaluate(() => { state.records.forEach(r => { r.qty = 100; }); renderAll(); });
  await srSettle(page);
  expect(await page.locator('#srList > *').count()).toBe(1);
  expect(await page.locator('#srList .sr-empty').innerText()).toBe('ไม่มีใบที่กำลังทำขั้น Winding');
  await page.evaluate(() => { state.records.forEach(r => { r.qty = 10; }); renderAll(); });
  await srSettle(page);
  expect(await ids()).toEqual(order0);
});

test('34 — 700 ใบ 24,000 กล่อง: รอบซิงค์และแก้หนึ่งรายการเร็วกว่าวาดใหม่ทั้งหมดตามเพดาน · การ์ดอื่นเป็นตัวเดิม', async ({ page }) => {
  test.setTimeout(180000);
  await boot(page, [], []);
  await page.setViewportSize({ width: 819, height: 900 });
  await page.evaluate(() => {
    const t = todayISO(), os = [], rs = [], mk = (id, i) => ({ id, week: 'WK 01', poNo: 'PO-' + String(i).padStart(4, '0'), pn: 'PN-DEMO-' + i,
      subName: 'TUE-U', orderQty: 100000, orderDate: '2026-01-01', status: 'active', importedAt: '2026-01-01T00:00:00.000Z' });
    const r = (id, o, q, date) => ({ id, orderId: o, process: 'winding', qty: q, date, note: '', deviceName: 'เครื่องทดสอบ', voided: false });
    for (let i = 0; i < 700; i++) {
      os.push(mk('o' + i, i));
      if (i < 400) for (let k = 59; k > 0; k -= 2) rs.push(r('r' + i + '_' + k, 'o' + i, 10 + (i % 7), addDaysISO(t, -k)));
      else if (i < 550) rs.push(r('d' + i, 'o' + i, 100000, addDaysISO(t, -3)));
    }
    state.orders = os; state.records = rs.reverse();
  });
  await openStatus(page);
  expect(await page.locator('#srList .sr-c').count()).toBe(400);
  expect(await page.locator('#srList .sr-d').count()).toBe(24000);
  /* ใบ 3ข (3-grant-r5 §8.3): เพดานสัดส่วนวัด "เวลาทำงาน" ไม่ใช่เวลานาฬิกา — ระหว่างจับเวลาแทน window.setTimeout ชั่วคราว
     ให้งานหน่วง 0 (ชุดถัดไปของ srPaint) เข้าคิวแล้ววนจนหมดในงานเดียว · หน่วงอื่นส่งต่อตัวจริง · คืนตัวจริงใน finally เสมอ
     (ไม่คืน = ตัวตั้งเวลาซิงค์ของแอปพังทั้งเทสที่เหลือ) · เวลานาฬิกาถึง aria-busy="false" กับงานยาวสุดพิมพ์ไว้อย่างเดียว (CI ไม่นิ่ง) */
  const m = await page.evaluate(async () => {
    const L = document.getElementById('srList'), lay = () => void document.documentElement.offsetHeight, real = window.setTimeout;
    let long = 0; new PerformanceObserver(l => l.getEntries().forEach(e => { long = Math.max(long, e.duration); })).observe({ type: 'longtask' });
    const settle = () => new Promise(res => { if (L.getAttribute('aria-busy') === 'false') return res();
      const mo = new MutationObserver(() => { if (L.getAttribute('aria-busy') === 'false') { mo.disconnect(); res(); } });
      mo.observe(L, { attributes: true, attributeFilter: ['aria-busy'] }); });
    const wall = async f => { lay(); const a = performance.now(); f(); lay(); const b = performance.now(); await settle(); lay(); return [performance.now() - a, b - a]; };
    const work = f => {
      const q = [];
      window.setTimeout = (fn, d, ...x) => d ? real(fn, d, ...x) : (q.push(() => fn(...x)), 0);
      try { lay(); const a = performance.now(); f(); while (q.length) q.shift()(); lay(); return [performance.now() - a]; }
      finally { window.setTimeout = real; }
    };
    const med = a => a.slice().sort((x, y) => x[0] - y[0])[2], wcold = [], cold = [], warm = [], one = [];
    const reset = () => { L.innerHTML = ''; srBars = ''; scrollTo(0, 0); renderStatusReport(); };
    for (let i = 0; i < 5; i++) wcold.push(await wall(reset));
    await new Promise(r => real(r, 50)); const longWall = long;   // งานยาวสุดนับเฉพาะรอบนาฬิกา — รอบวัดเวลาทำงานเป็นงานก้อนเดียวโดยตั้งใจ
    for (let i = 0; i < 5; i++) cold.push(work(reset));
    const busy = L.getAttribute('aria-busy');
    scrollTo(0, 20000);
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    const y = scrollY, before = [...L.children];
    for (let i = 0; i < 5; i++) warm.push(work(() => renderStatusReport()));
    const warmSame = L.firstElementChild === before[0] && L.lastElementChild === before[399];
    const rec = state.records.find(r => r.orderId === 'o200'), card = before.find(e => e.dataset.srKey === 'winding|o200'), html0 = card.innerHTML;
    for (let i = 0; i < 5; i++) one.push(work(() => { rec.qty = Number(rec.qty) + 1; renderStatusReport(); }));
    const after = [...L.children], kept = after.filter((e, i) => e === before[i]).length;
    return { wall: med(wcold)[0], first: med(wcold)[1], cold: med(cold)[0], warm: med(warm)[0], one: med(one)[0], long: longWall, warmSame, kept, busy,
      restored: window.setTimeout === real, changed: card.isConnected && card.innerHTML !== html0, scrolled: scrollY - y };
  });
  const msg = `เวลาทำงาน: เย็น ${m.cold.toFixed(0)} · อุ่น ${m.warm.toFixed(0)} · แก้หนึ่ง ${m.one.toFixed(0)} ms | นาฬิกา: เฟรมแรก ${m.first.toFixed(0)} · เย็นถึงวาดครบ ${m.wall.toFixed(0)} · งานยาวสุด ${m.long.toFixed(0)} ms`;
  console.log('[34] 24,000 กล่อง · ' + msg);
  expect(m.restored, 'คืน setTimeout ตัวจริงแล้ว').toBe(true);
  expect(m.busy, 'วนคิวจนหมด = วาดครบในงานเดียว').toBe('false');
  expect(m.cold, msg).toBeLessThan(5000);
  expect(m.warm / m.cold, msg).toBeLessThan(0.5);
  expect(m.one / m.cold, msg).toBeLessThan(0.6);
  expect(m.warmSame, 'รอบซิงค์: การ์ดแรกและสุดท้ายเป็นตัวเดิม').toBe(true);
  expect(m.kept, 'แก้หนึ่งรายการ: ทุกการ์ดเป็นกรอบเดิม (ใบ 3ข แก้ข้างใน)').toBe(400);
  expect(m.changed, 'การ์ดที่ข้อมูลเปลี่ยนเป็นกรอบเดิมแต่เนื้อในใหม่').toBe(true);
  expect(m.scrolled, 'จอไม่เลื่อน').toBe(0);
});

// ── ใบ 3ข: ทยอยวาด · content-visibility (3-grant-r5 ข้อ 5 เทส 84–91) ──────────
/* ฉากใหญ่พอให้แบ่งหลายชุด (ชุดละ ~40 ms): n ใบกำลังทำ Winding ใบละ 30 กล่อง · ครึ่งแรกมียอด Trimming ด้วย (เทส 85)
   ใส่ state ตรงแบบเทส 34 — ไม่วาด ให้แต่ละเทสเปิดแท็บเองเพื่อจับจังหวะก่อนวาดครบ */
const bigScene = async (page, n = 600) => {
  await boot(page, [], []);
  await page.setViewportSize({ width: 819, height: 900 });
  await page.evaluate(n => {
    const t = todayISO(), os = [], rs = [];
    const r = (id, o, p, q, date) => ({ id, orderId: o, process: p, qty: q, date, note: '', deviceName: 'เครื่องทดสอบ', voided: false });
    for (let i = 0; i < n; i++) {
      os.push({ id: 'o' + i, week: 'WK 01', poNo: 'PO-' + String(i).padStart(4, '0'), pn: 'PN-DEMO-' + i, subName: 'TUE-U',
        orderQty: 100000, orderDate: '2026-01-01', status: 'active', importedAt: '2026-01-01T00:00:00.000Z' });
      for (let k = 59; k > 0; k -= 2) rs.push(r('r' + i + '_' + k, 'o' + i, 'winding', 10 + (i % 7), addDaysISO(t, -k)));
      if (i < n / 2) for (let k = 9; k > 0; k -= 2) rs.push(r('t' + i + '_' + k, 'o' + i, 'trim', 5, addDaysISO(t, -k)));
    }
    state.orders = os; state.records = rs.reverse();
  }, n);
};
/** เปิดแท็บแล้วคืนทันทีหลังงานแรก (ยังไม่รอวาดครบ) */
const startStatus = page => page.evaluate(() => {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.getElementById('view-status').classList.add('active');
  renderStatusReport();
  const L = document.getElementById('srList');
  return { busy: L.getAttribute('aria-busy'), n: L.children.length,
    cnt: [...document.querySelectorAll('#srStatus .sr-cnt')].map(c => c.textContent) };
});
/** กุญแจการ์ดตามลำดับบนจอ เทียบกับลำดับที่ควรเป็น (srLast เรียงตาม srRows) */
const keysNow = page => page.evaluate(() => ({ got: [...document.querySelectorAll('#srList > *')].map(e => e.dataset.srKey),
  want: [...srLast.byId.keys()].map(id => srProc + '|' + id) }));

test('84 — ทยอยวาด: ปุ่มและเลขครบตั้งแต่เฟรมแรก · การ์ดครบเมื่อวาดเสร็จ ลำดับตรง · ค้นด้วย Ctrl+F เจอทุก PO', async ({ page }) => {
  await bigScene(page);
  const s = await startStatus(page);
  expect(s.busy, 'ระหว่างวาดต้องบอก aria-busy="true"').toBe('true');
  expect(s.n, 'งานแรกวาดแค่ชุดแรก').toBeGreaterThan(0);
  expect(s.n, 'งานแรกวาดแค่ชุดแรก').toBeLessThan(600);
  await srSettle(page);
  expect(await counts(page), 'เลขบนปุ่มเท่ากันตั้งแต่เฟรมแรก').toEqual({ doing: s.cnt[0], none: s.cnt[1], done: s.cnt[2], all: s.cnt[3] });
  expect(s.cnt[0]).toBe('600');
  const k = await keysNow(page);
  expect(k.got.length).toBe(600);
  expect(k.got).toEqual(k.want);
  // การ์ดนอกจอยังอยู่ใน DOM ครบ (content-visibility ข้ามแค่การจัดหน้า) — textContent มี PO ทุกใบ
  const miss = await page.evaluate(() => { const t = document.getElementById('srList').textContent;
    return state.orders.filter(o => !t.includes(o.poNo)).length; });
  expect(miss).toBe(0);
});

test('85 — สลับขั้นกลางคันยกเลิกรอบเก่า: ทุกการ์ดเป็นของขั้นใหม่ ไม่มีกุญแจซ้ำ', async ({ page }) => {
  await bigScene(page);
  const s = await page.evaluate(() => {
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    document.getElementById('view-status').classList.add('active');
    renderStatusReport();
    const n = document.getElementById('srList').children.length;
    document.querySelector('#srProcBtns button[data-proc="trim"]').click();   // กดขั้นใหม่ก่อนชุดที่สองของ Winding
    return n;
  });
  expect(s).toBeLessThan(600);
  await srSettle(page);
  await page.waitForTimeout(200);   // ให้ชุดค้างของรอบเก่า (ถ้ามี) ได้วิ่ง — มันต้องเลิกเอง
  const k = await keysNow(page);
  expect(k.got.every(x => x.startsWith('trim|')), 'ไม่มีการ์ด Winding ต่อท้าย').toBe(true);
  expect(new Set(k.got).size).toBe(k.got.length);
  expect(k.got).toEqual(k.want);
  expect(k.got.length).toBe(300);
});

test('86 — รอบซิงค์แทรกระหว่างทยอย: ผลสุดท้ายเป็นข้อมูลใหม่ ไม่มีการ์ดซ้ำ ลำดับถูก', async ({ page }) => {
  await bigScene(page);
  await startStatus(page);
  await page.evaluate(() => {   // แก้ใบท้ายรายการ (ยังไม่ถึงคิว) แล้วรอบซิงค์มาก่อนวาดครบ
    state.records.find(r => r.orderId === 'o599' && r.process === 'winding').qty = 7777;
    renderAll();
  });
  await srSettle(page);
  await page.waitForTimeout(200);
  const k = await keysNow(page);
  expect(new Set(k.got).size).toBe(600);
  expect(k.got).toEqual(k.want);
  const m = await page.evaluate(() => [...document.querySelectorAll('#srList > *')].filter(el => {
    const row = srLast.byId.get(el.dataset.srKey.split('|')[1]);
    return el.innerHTML !== srCardHtml(row, srLast.P, srLast.today, true);
  }).length);
  expect(m, 'ทุกการ์ดตรงกับข้อมูลรอบล่าสุด').toBe(0);
  expect(await page.evaluate(() => document.querySelector('#srList [data-sr-key="winding|o599"]').textContent)).toContain('7,777');
});

test('87 — ออกจากแท็บระหว่างทยอย: งานหยุด · กลับมาแล้ววาดครบ', async ({ page }) => {
  await bigScene(page);
  const s = await page.evaluate(() => {
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    document.getElementById('view-status').classList.add('active');
    renderStatusReport();
    document.getElementById('view-status').classList.remove('active');
    document.getElementById('view-daily').classList.add('active');
    return document.getElementById('srList').children.length;
  });
  expect(s).toBeLessThan(600);
  await page.waitForTimeout(300);
  expect(await page.locator('#srList > *').count(), 'ออกจากแท็บแล้วไม่วาดต่อเบื้องหลัง').toBe(s);
  await openStatus(page);
  const k = await keysNow(page);
  expect(k.got.length).toBe(600);
  expect(k.got).toEqual(k.want);
});

test('88 — ด่านเด้ง: การ์ดสูงไม่เท่าค่าเดา · ข้อมูลเปลี่ยนทุกใบและใบเหนือจอกล่องเพิ่ม → การ์ดบนสุดที่เห็นขยับไม่เกิน 1 px', async ({ page }) => {
  /* บทเรียน wtLd #150: element ใหม่ไม่เคยถูกวาด เบราว์เซอร์ใช้ค่าเดาแทนความสูงจริง → จอเด้ง
     ⚠️ ทำให้การ์ดสูงต่างจากค่าเดาเอง (ค่าเดา 60px) และเลื่อนผ่านทีละช่วงก่อน ให้การ์ดที่เคยถูกวาดจำความสูงจริงไว้
     ⚠️ แก้ทุกใบ (เหมือนข้ามวัน) — ถ้า srPaint กลับไปแทน element การ์ดทุกใบจะเป็นตัวใหม่ ข้อนี้ต้องแดง */
  await bigScene(page, 80);
  await openStatus(page);
  await page.addStyleTag({ content: '#view-status .sr-c{contain-intrinsic-size:auto 60px !important}' });
  for (let y = 0; y <= 6000; y += 600) {
    await page.evaluate(y => scrollTo(0, y), y);
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  }
  const h = await page.evaluate(() => document.querySelector('#srList .sr-c').getBoundingClientRect().height);
  expect(h, 'การ์ดต้องสูงต่างจากค่าเดาจริง ไม่งั้นข้อนี้ไม่ได้ตรวจอะไร').toBeGreaterThan(200);
  const where = () => { const c = [...document.querySelectorAll('#srList .sr-c')].find(x => x.getBoundingClientRect().bottom > 0.5);
    return { key: c.dataset.srKey, top: c.getBoundingClientRect().top }; };
  const before = await page.evaluate(where);
  const above = await page.evaluate(() => {
    const top = [...document.querySelectorAll('#srList .sr-c')].findIndex(x => x.getBoundingClientRect().bottom > 0.5);
    const o = 'o' + (top - 3), t = todayISO();
    state.records.forEach(r => { r.qty = Number(r.qty) + 1; });
    for (let k = 1; k <= 8; k++) state.records.push({ id: 'x' + k, orderId: o, process: 'winding', qty: 3, date: addDaysISO(t, -60 - k),
      note: '', deviceName: 'เครื่องทดสอบ', voided: false });
    renderAll();
    return top;
  });
  expect(above, 'ต้องมีการ์ดเหนือจออย่างน้อย 3 ใบ').toBeGreaterThan(3);
  await srSettle(page);
  const now = await page.evaluate(where);
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  await page.waitForTimeout(150);
  const later = await page.evaluate(where);
  for (const [label, m] of [['ทันทีหลังวาดครบ', now], ['หลังเบราว์เซอร์วาดการ์ดจริง', later]]) {
    expect(m.key, label + ': การ์ดบนสุดต้องเป็นใบเดิม').toBe(before.key);
    expect(Math.abs(m.top - before.top), label + ': การ์ดบนสุดต้องไม่ขยับ').toBeLessThanOrEqual(1);
  }
});

test('89 — การ์ดที่ข้อมูลเปลี่ยนท้ายรายการ (นอกชุดแรก) ยังเป็นกรอบเดิม เนื้อในใหม่', async ({ page }) => {
  await bigScene(page);
  await openStatus(page);
  const el = await page.evaluateHandle(() => document.querySelector('#srList [data-sr-key="winding|o590"]'));
  const html0 = await el.evaluate(e => e.innerHTML);
  await page.evaluate(() => { state.records.find(r => r.orderId === 'o590').qty = 4321; renderAll(); });
  await srSettle(page);
  expect(await el.evaluate(e => e.isConnected && e === document.querySelector('#srList [data-sr-key="winding|o590"]'))).toBe(true);
  expect(await el.evaluate((e, h) => e.innerHTML !== h && e.textContent.includes('4,321'), html0)).toBe(true);
});

test('90 — การ์ดใช้ content-visibility:auto · ค่าเดาเป็นตัวเลขล้วน · PO แปลก ๆ ไม่แตะ style (G3)', async ({ page }) => {
  await boot(page, [order('a', 'PO-A1', 100), order('z', '"; background:url(//x.invalid/a); x:"', 100), order('q', "a'b<i>c</i>", 100)], [
    rec('r1', 'a', 'winding', 10, '2026-11-04'), rec('r2', 'z', 'winding', 10, '2026-11-04'), rec('r3', 'q', 'winding', 10, '2026-11-05')]);
  await openStatus(page);
  const m = await page.$$eval('#srList .sr-c', cs => cs.map(c => [getComputedStyle(c).contentVisibility, c.getAttribute('style')]));
  expect(m.length).toBe(3);
  for (const [cv, st] of m) {
    expect(cv).toBe('auto');
    expect(st).toMatch(/^contain-intrinsic-size:\s*auto \d+px;?$/);
  }
});

test('91 — โหมดพิมพ์ไม่ข้ามการ์ด (content-visibility: visible)', async ({ page }) => {
  await boot(page, [order('a', 'PO-A1', 100)], [rec('r1', 'a', 'winding', 10, '2026-11-04')]);
  await openStatus(page);
  await page.emulateMedia({ media: 'print' });
  expect(await page.$eval('#srList .sr-c', c => getComputedStyle(c).contentVisibility)).toBe('visible');
});

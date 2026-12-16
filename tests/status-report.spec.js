// เทสหน้าจอของแท็บ "สถานะการผลิตรายขั้น" (ใบ 2 — การ์ดราย PO · ใบ 3 — สี บับเบิล ความเร็ว · ใบ 3ข — ทยอยวาด · ใบ 4 — ปุ่มแท็บ + ตัวกรอง)
//
// ⚠️ ใบ 3ข: การ์ดถูกทยอยวาด (#srList aria-busy="true" ระหว่างวาด) — ทุกครั้งที่เรียก renderStatusReport()/renderAll()
//    หรือกดปุ่ม ต้อง srSettle(page) ก่อนอ่านการ์ด · และการ์ดนอกจอใช้ content-visibility:auto ซึ่ง innerText ได้ค่าว่าง
//    จึงอ่านด้วย textContent (ไม่ขึ้นกับการจัดหน้า)
//
// เปิดหน้าด้วย openStatus() ซึ่งกดปุ่มแท็บจริง (ใบ 4) — ตัวจับปุ่มแท็บต้องวาดใหม่ทุกครั้ง (Tess #160 ข้อ 1 · เทส 92)
// ⚠️ srSettle นับ .sr-err (การ์ดที่วาดพัง) = 0 ทุกครั้งโดยปริยาย — มีแค่เทส 93 ที่ตั้งใจให้มี
// ข้อมูลทุกตัวเป็นของสมมติ (PO-A1 · PN-DEMO-… · SUB-A) · repo เป็น public (F3)
//
// ⚠️ ทุกฉากใส่รายการสลับลำดับโดยเจตนา และมีใบที่ poNo เป็น number จริง (บทเรียน #142)
// ⚠️ วันที่ที่ขึ้นกับ "วันนี้" เอามาจาก todayISO ของหน้าเว็บ ไม่ใช่นาฬิกาของ node

const { test, expect } = require('@playwright/test');
const { waitReady, readSaved } = require('./app-state');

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

/** รอจนทยอยวาดครบ (ใบ 3ข) · การ์ดบอกเหตุ (วาดพัง · Tess #160 ข้อ 3) ต้องมีเท่า errs — ปกติ 0 */
const srSettle = async (page, errs = 0) => {
  await page.waitForSelector('#srList[aria-busy="false"]', { state: 'attached' });
  expect(await page.locator('#srList .sr-err').count(), 'การ์ดที่วาดพัง (.sr-err)').toBe(errs);
};
/** เปิดแท็บด้วยปุ่มจริง (ใบ 4) */
const openStatus = async page => {
  await page.click('.tab-btn[data-tab="status"]');
  await srSettle(page);
};
/** พิมพ์ค้นหาแล้วรอให้พ้นหน่วง 250 ms ก่อนรอวาดครบ */
const typeSearch = async (page, v) => { await page.fill('#srSearch', v); await page.waitForTimeout(400); await srSettle(page); };
const pickFilter = (page, id, v) => page.selectOption('#' + id, v).then(() => srSettle(page));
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
  // ไม่มีตัวกรอง → ไม่ใช่ "ตรงกับตัวกรอง" (Tess #162 · คำตามข้อตกลง 30)
  expect(await empty()).toBe('ไม่มีใบในขั้นนี้');
});

// ใบ 5ค พลิกตามคำตัดสิน 1ข (กล่องเป็นปุ่มพร้อมตัวจับ) — ส่วน "ไม่มีช่องกรอกในรายการ" คงเดิมครบ
test('24 — ในรายการการ์ดไม่มีช่องกรอก ช่องเลือก หรือ contenteditable · กล่องทุกแบบเป็นปุ่ม type="button" มี aria-haspopup ชวนกด', async ({ page }) => {
  await boot(page, [order('a', 'PO-A1', 500)], []);
  const d = [await dayOf(page, -2), await dayOf(page, 0)];
  await page.evaluate(([r]) => { state.records = r; }, [[
    rec('r1', 'a', 'winding', 50, d[0]), rec('r2', 'a', 'winding', 0, d[1], { note: 'รองาน' }),
    rec('r3', 'a', 'winding', 'abc', d[1]), rec('r4', 'a', 'winding', 5, 'abc')
  ]]);
  await openStatus(page);
  expect(await page.locator('#srList .sr-d').count()).toBe(5);
  expect(await page.locator('#srList :is(input, select, textarea, [contenteditable], [tabindex])').count()).toBe(0);
  const b = await page.$$eval('#srList .sr-d', ds => [...new Set(ds.map(d => [d.tagName, d.type, d.getAttribute('aria-haspopup'), d.getAttribute('aria-expanded'), getComputedStyle(d).cursor].join(' ')))]);
  expect(b).toEqual(['BUTTON button dialog false pointer']);
  expect(await page.locator('#srList button:not(.sr-d)').count()).toBe(0);
  // กด Tab ไล่ทั้งหน้า — ผ่านช่องค้นหา ตัวเลือก (ใบ 4) และกล่อง
  await page.locator('#srProcBtns button').first().focus();
  const seen = new Set();
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Tab');
    seen.add(await page.evaluate(() => document.activeElement.id || (document.activeElement.classList.contains('sr-d') ? 'box' : '')));
  }
  for (const id of ['srSearch', 'srWeek', 'srSub', 'box']) expect(seen.has(id), id).toBe(true);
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
  const top = await page.locator('#srList .sr-top').textContent();   // innerText ของการ์ดนอกจอว่าง (content-visibility · Tess #160 ข้อ 5)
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
    bg: s.backgroundColor, shadow: s.boxShadow, text: d.textContent, title: d.getAttribute('title') };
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
  // Tess #158: วันที่ผิดร่วมสะสมท้ายสุด (ฐานเดียวกับหัว "เกิน N") — หลังจุดเกินจึงบอก "เกินยอดสั่ง" แต่หัวยังลายขีด (cls bad ข้างบน)
  expect(s[7].text, 'วันที่ผิดหลังจุดเกินบอกเกินยอดสั่ง').toContain('เกินยอดสั่ง');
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
  expect(await page.locator('#view-status').textContent(), 'textContent — innerText ข้ามการ์ดนอกจอ ข้อนี้จะเขียวเอง').not.toContain('%');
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
    // ป้าย ⚠ ต้องตรวจใหม่ (ใบ 5ข) มีพื้นเทาเข้มของตัวเอง ไม่ได้อยู่บนสีขั้น — เทส 54 คุมสีของมัน
    ink: [...document.querySelectorAll('#srList .sr-top *, #srList .sr-h')].filter(e => e.firstChild && e.firstChild.nodeType === 3 && !e.closest('.sr-rec'))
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
    ['ผลิตได้', 'คีย์ไว้ว่าผลิต 0', 'ไม่มียอด', 'เกินยอดสั่ง', 'อ่านไม่ได้ / วันที่ผิด', 'วันนี้', '✓\nตรวจแล้ว', 'ต้องตรวจใหม่']);   // ใบ 5ค เติมสองคำ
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

/** ฉากและเพดานของเทส 34 · `withChecks` = ทุกกล่องมีแถวผู้ตรวจ (เทส 62 · ใบ 5ข) — ใบที่ i % 10 === 0 กล่องแรกต้องตรวจใหม่
 *  คืนจำนวนครั้งที่เรียก state.dayChecks.find ระหว่างวาด (ต้องเป็น 0 — หาชื่อจากดัชนีที่สร้างครั้งเดียว) */
async function perf34(page, withChecks) {
  await boot(page, [], []);
  await page.setViewportSize({ width: 819, height: 900 });
  await page.evaluate(withChecks => {
    const t = todayISO(), os = [], rs = [], mk = (id, i) => ({ id, week: 'WK 01', poNo: 'PO-' + String(i).padStart(4, '0'), pn: 'PN-DEMO-' + i,
      subName: 'TUE-U', orderQty: 100000, orderDate: '2026-01-01', status: 'active', importedAt: '2026-01-01T00:00:00.000Z' });
    const r = (id, o, q, date) => ({ id, orderId: o, process: 'winding', qty: q, date, note: '', deviceName: 'เครื่องทดสอบ', voided: false });
    for (let i = 0; i < 700; i++) {
      os.push(mk('o' + i, i));
      if (i < 400) for (let k = 59; k > 0; k -= 2) rs.push(r('r' + i + '_' + k, 'o' + i, 10 + (i % 7), addDaysISO(t, -k)));
      else if (i < 550) rs.push(r('d' + i, 'o' + i, 100000, addDaysISO(t, -3)));
    }
    state.orders = os; state.records = rs.reverse();
    window.__finds = 0;
    if (!withChecks) return;
    const cs = [], at = '2026-12-01T02:05:00.000Z';
    for (let i = 0; i < 400; i++) for (let k = 59; k >= 0; k--) {
      const date = addDaysISO(t, -k), qtyAt = i % 10 === 0 && k === 59 ? '999' : k % 2 ? String(10 + (i % 7)) : '';
      cs.push({ id: `o${i}|winding|${date}`, orderId: 'o' + i, process: 'winding', date, checker: 'ผู้ตรวจสมมติ ' + (i % 3), qtyAt,
        checkedAt: at, deviceName: 'เครื่องตรวจสมมติ', createdAt: at, updatedAt: at, voided: false, _dirty: false });
    }
    state.dayChecks = cs;
    cs.find = function () { window.__finds++; return Array.prototype.find.apply(this, arguments); };
  }, withChecks);
  await openStatus(page);
  expect(await page.locator('#srList .sr-c').count()).toBe(400);
  expect(await page.locator('#srList .sr-d').count()).toBe(24000);
  if (withChecks) {
    expect(await page.locator('#srList .sr-ft.ok').count()).toBe(24000 - 40);
    expect(await page.locator('#srList .sr-ft.re').count()).toBe(40);
  }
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
  console.log(`[${withChecks ? '62 ทุกกล่องมีชื่อ' : '34'}] 24,000 กล่อง · ` + msg);
  expect(m.restored, 'คืน setTimeout ตัวจริงแล้ว').toBe(true);
  expect(m.busy, 'วนคิวจนหมด = วาดครบในงานเดียว').toBe('false');
  expect(m.cold, msg).toBeLessThan(5000);
  expect(m.warm / m.cold, msg).toBeLessThan(0.5);
  expect(m.one / m.cold, msg).toBeLessThan(0.6);
  expect(m.warmSame, 'รอบซิงค์: การ์ดแรกและสุดท้ายเป็นตัวเดิม').toBe(true);
  expect(m.kept, 'แก้หนึ่งรายการ: ทุกการ์ดเป็นกรอบเดิม (ใบ 3ข แก้ข้างใน)').toBe(400);
  expect(m.changed, 'การ์ดที่ข้อมูลเปลี่ยนเป็นกรอบเดิมแต่เนื้อในใหม่').toBe(true);
  expect(m.scrolled, 'จอไม่เลื่อน').toBe(0);
  return page.evaluate(() => window.__finds);
}
test('34 — 700 ใบ 24,000 กล่อง: รอบซิงค์และแก้หนึ่งรายการเร็วกว่าวาดใหม่ทั้งหมดตามเพดาน · การ์ดอื่นเป็นตัวเดิม', async ({ page }) => {
  test.setTimeout(180000);
  await perf34(page, false);
});
test('62 — 700 ใบทุกกล่องมีชื่อ (มีกล่องต้องตรวจใหม่ปน): เพดานเดียวกับเทส 34 ผ่าน · ไม่หาชื่อต่อกล่อง', async ({ page }) => {
  test.setTimeout(180000);
  expect(await perf34(page, true), 'ห้าม state.dayChecks.find() ต่อกล่อง — ใช้ srCheckIndex()').toBe(0);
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
    return el.innerHTML !== srCardHtml(row, srLast.P, srLast.today, true, srCheckIndex());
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

// ── ใบ 4: ปุ่มแท็บ · ตัวกรอง · ข้อตกลง 26 · Tess #158 #160 (3-grant-r6) ─────────

test('35 — แท็บชื่อ "📋 สถานะการผลิตรายขั้น" อยู่ต่อจากยอดรายวันทุกขั้น · กดแล้ววาดทันทีที่กำลังทำ · ไม่มีปุ่มพับและหน้าพิมพ์', async ({ page }) => {
  await boot(page, [order('a', 'PO-A1', 100)], [rec('r1', 'a', 'winding', 10, '2026-11-04')]);
  const tabs = await page.locator('.tab-btn').evaluateAll(b => b.map(x => x.dataset.tab));
  expect(tabs.indexOf('status')).toBe(tabs.indexOf('daily') + 1);
  expect((await page.locator('.tab-btn[data-tab="status"]').textContent()).trim()).toBe('📋 สถานะการผลิตรายขั้น');
  await openStatus(page);
  await expect(page.locator('#view-status')).toBeVisible();
  expect(await page.locator('#srStatus button[aria-pressed="true"]').getAttribute('data-st')).toBe('doing');
  expect((await cards(page)).map(c => c.ids[0])).toEqual(['PO: PO-A1']);
  expect(await page.locator('#view-status details, #view-status [onclick*="print"]').count()).toBe(0);
});

test('36 — ค้นหา PO หรือ P/N กรองการ์ดและเลขบนปุ่มสถานะพร้อมกัน · P/N ที่เป็น number ค้นได้ · ไม่สนตัวพิมพ์', async ({ page }) => {
  await boot(page, [order('a', 'PO-A1', 100), order('b', 4321, 100, { pn: 778899 }), order('c', 'PO-C3', 100)], [
    rec('r1', 'a', 'winding', 10, '2026-11-04'), rec('r2', 'b', 'winding', 10, '2026-11-04'), rec('r3', 'c', 'winding', 100, '2026-11-04')]);
  await openStatus(page);
  expect(await counts(page)).toEqual({ doing: '2', none: '0', done: '1', all: '3' });
  await typeSearch(page, '  po-a ');
  expect((await cards(page)).map(c => c.ids[0])).toEqual(['PO: PO-A1']);
  expect(await counts(page)).toEqual({ doing: '1', none: '0', done: '0', all: '1' });
  await typeSearch(page, '7788');
  expect((await cards(page)).map(c => c.ids[0])).toEqual(['PO: 4321']);
  await typeSearch(page, '432');
  expect((await cards(page)).map(c => c.ids[0])).toEqual(['PO: 4321']);
  await typeSearch(page, 'ไม่มีแน่');
  expect(await page.locator('#srList .sr-empty').textContent()).toBe('ไม่มีใบที่ตรงกับตัวกรอง');
  expect(await counts(page)).toEqual({ doing: '0', none: '0', done: '0', all: '0' });
});

test('37 — สัปดาห์และ Sub-Name กรองแบบตรงตัว · ตัวเลือกมาจากข้อมูล · สัปดาห์ที่ซิงค์มาเป็น number เลือกได้และอยู่รอดรอบซิงค์', async ({ page }) => {
  await boot(page, [order('a', 'PO-A1', 100, { week: 46, subName: 'SUB-A' }), order('b', 'PO-B2', 100, { week: 'WK 47', subName: 'SUB-AB' }),
    order('c', 'PO-C3', 100, { week: 'WK 47', subName: 'SUB-A' })], [
    rec('r1', 'a', 'winding', 10, '2026-11-04'), rec('r2', 'b', 'winding', 10, '2026-11-04'), rec('r3', 'c', 'winding', 10, '2026-11-04')]);
  await openStatus(page);
  const opts = id => page.$$eval(`#${id} option`, os => os.map(o => o.value));
  expect(await opts('srWeek')).toEqual(['', '46', 'WK 47']);
  expect(await opts('srSub')).toEqual(['', 'SUB-A', 'SUB-AB']);
  await pickFilter(page, 'srWeek', '46');
  expect((await cards(page)).map(c => c.ids[0])).toEqual(['PO: PO-A1']);
  await page.evaluate(() => renderAll());   // รอบซิงค์เติมตัวเลือกใหม่ — ค่าที่เลือก (number) ต้องไม่หลุด
  await srSettle(page);
  expect(await page.inputValue('#srWeek')).toBe('46');
  expect((await cards(page)).map(c => c.ids[0])).toEqual(['PO: PO-A1']);
  await pickFilter(page, 'srWeek', '');
  await pickFilter(page, 'srSub', 'SUB-A');
  expect((await cards(page)).map(c => c.ids[0]), 'SUB-A ไม่ติด SUB-AB').toEqual(['PO: PO-A1', 'PO: PO-C3']);
  expect(await counts(page)).toEqual({ doing: '2', none: '0', done: '0', all: '2' });
  await pickFilter(page, 'srWeek', 'WK 47');
  expect((await cards(page)).map(c => c.ids[0])).toEqual(['PO: PO-C3']);
  await pickSt(page, 'done');
  expect(await page.locator('#srList .sr-empty').textContent(), 'มีตัวกรองค้าง → คำเดียวทุกสถานะ').toBe('ไม่มีใบที่ตรงกับตัวกรอง');
});

test('38 — ตัวกรองทั้งหมดไม่ถูกจำ — โหลดหน้าใหม่กลับมาที่ขั้นแรก กำลังทำ ช่องว่าง', async ({ page }) => {
  await boot(page, [order('a', 'PO-A1', 100, { week: 'WK 46', subName: 'SUB-A' })], [rec('r1', 'a', 'trim', 10, '2026-11-04')]);
  await openStatus(page);
  await pickProc(page, 'trim');
  await pickSt(page, 'all');
  await pickFilter(page, 'srWeek', 'WK 46');
  await pickFilter(page, 'srSub', 'SUB-A');
  await typeSearch(page, 'PO-A');
  await page.reload();
  await waitReady(page);
  await openStatus(page);
  expect(await pressedProc(page)).toBe('winding');
  expect(await page.locator('#srStatus button[aria-pressed="true"]').getAttribute('data-st')).toBe('doing');
  for (const id of ['srSearch', 'srWeek', 'srSub']) expect(await page.inputValue('#' + id), id).toBe('');
});

test('39 — เล่นปุ่มขั้น ปุ่มสถานะ และตัวกรองทุกตัวแล้ว state ไม่ขยับแม้ตัวอักษรเดียว และไม่เรียก saveState หรือ doSync', async ({ page }) => {
  await boot(page, [order('a', 'PO-A1', 100, { week: 'WK 46', subName: 'SUB-A' }), order('b', 'PO-B2', 100)], [rec('r1', 'a', 'winding', 10, '2026-11-04')]);
  await openStatus(page);
  await page.waitForTimeout(300);
  const saved0 = await readSaved(page, K_STATE, { raw: true });
  const st0 = await page.evaluate(() => {
    window.__calls = { save: 0, sync: 0 };
    const s = window.saveState, y = window.doSync;
    window.saveState = function () { window.__calls.save++; return s.apply(this, arguments); };
    window.doSync = function () { window.__calls.sync++; return y.apply(this, arguments); };
    return JSON.stringify(state);
  });
  for (const p of ['trim', 'assembly', 'winding']) await pickProc(page, p);
  for (const st of ['none', 'done', 'all', 'doing']) await pickSt(page, st);
  await pickFilter(page, 'srWeek', 'WK 46');
  await pickFilter(page, 'srSub', 'SUB-A');
  await typeSearch(page, 'PO-A');
  await typeSearch(page, '');
  await pickFilter(page, 'srWeek', '');
  await pickFilter(page, 'srSub', '');
  expect(await page.evaluate(() => JSON.stringify(state))).toBe(st0);
  expect(await page.evaluate(() => window.__calls)).toEqual({ save: 0, sync: 0 });
  expect(await readSaved(page, K_STATE, { raw: true })).toBe(saved0);
});

test('40 — คำค้นและโฟกัสในช่องค้นหาอยู่รอดรอบซิงค์', async ({ page }) => {
  await boot(page, [order('a', 'PO-A1', 100), order('b', 'PO-B2', 100)], [
    rec('r1', 'a', 'winding', 10, '2026-11-04'), rec('r2', 'b', 'winding', 10, '2026-11-04')]);
  await openStatus(page);
  await page.click('#srSearch');
  await page.keyboard.type('PO-B');
  await page.waitForTimeout(400);
  await srSettle(page);
  const el = await page.$('#srSearch');
  await page.evaluate(() => { renderStatusReport(); renderAll(); });
  await srSettle(page);
  expect(await el.evaluate(e => e.isConnected && document.activeElement === e && e.value)).toBe('PO-B');
  expect((await cards(page)).map(c => c.ids[0])).toEqual(['PO: PO-B2']);
});

test('41 — จอหน้างาน 819: ไม่มีแถบเลื่อนแนวนอน · ป้ายตัวตนไม่ตัดกลางคู่ · หัวการ์ดเห็นครบสามเลข · แถวตัวกรองไม่ล้น · เหตุผลยาวไม่ดันการ์ดล้น', async ({ page }) => {
  await boot(page, [order('a', 'PO-DEMO-0000000001', 1000000, { pn: 'PN-DEMO-LONG-REV-C', subName: 'SUB-DEMO-LONG', week: 'WK 46 09.11.26' })], []);
  const d = [await dayOf(page, -2), await dayOf(page, -1)];
  await page.evaluate(([r]) => { state.records = r; }, [[rec('r1', 'a', 'shipping', 0, d[0], { note: 'รองาน/รอชิ้นส่วนจากขั้นก่อน' }),
    rec('r2', 'a', 'shipping', 123456, d[1])]]);
  await page.setViewportSize({ width: 819, height: 900 });
  await openStatus(page);
  await pickProc(page, 'shipping');
  const m = await page.evaluate(() => {
    const v = document.getElementById('view-status'), f = v.querySelector('.sr-flt'), c = v.querySelector('.sr-c').getBoundingClientRect();
    return { view: v.scrollWidth <= v.clientWidth, doc: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
      flt: f.scrollWidth <= f.clientWidth && [...f.children].every(x => x.getBoundingClientRect().right <= f.getBoundingClientRect().right + 0.5),
      tv: [...v.querySelectorAll('.sr-tv')].map(t => t.getBoundingClientRect().height / parseFloat(getComputedStyle(t).lineHeight)),
      k: [...v.querySelectorAll('.sr-c .sr-k')].map(k => k.getBoundingClientRect().right <= c.right + 0.5),
      box: [...v.querySelectorAll('.sr-d')].every(x => x.getBoundingClientRect().right <= c.right + 0.5) };
  });
  expect(m).toMatchObject({ view: true, doc: true, flt: true, box: true });
  expect(m.k).toEqual([true, true, true]);
  for (const h of m.tv) expect(h, 'ป้ายตัวตนอยู่บรรทัดเดียว').toBeLessThanOrEqual(1.5);
});

test('78 — ไม่มีปุ่มที่กดแล้วไม่มีอะไรเกิด: นอกจากกล่องมีแค่ปุ่มขั้นกับปุ่มสถานะ · กดกล่องทุกแบบเปิดช่องลงชื่อ · กดทุกปุ่มแล้วปุ่มนั้นถูกเลือก', async ({ page }) => {
  await boot(page, [order('a', 'PO-A1', 100)], []);
  const d = [await dayOf(page, -5), await dayOf(page, -4), await dayOf(page, -3), await dayOf(page, -1)];
  await page.evaluate(([r]) => { state.records = r; }, [[rec('r1', 'a', 'winding', 50, d[0]), rec('r2', 'a', 'winding', 0, d[1], { note: 'รองาน' }),
    rec('r3', 'a', 'winding', 'abc', d[2]), rec('r4', 'a', 'winding', 80, d[3]), rec('r5', 'a', 'winding', 5, 'xyz')]]);
  await openStatus(page);
  await pickSt(page, 'all');
  const kinds = await page.$$eval('#srList .sr-d', ds => ds.map(x => x.className.replace('sr-d', '').trim() || 'made'));
  expect(kinds).toEqual(['made', 'zero', 'bad', 'gap', 'over', 'bad']);   // ใบครบแล้วจบวันสุดท้ายที่คีย์ · กล่องวันนี้อยู่เทส 80
  for (let i = 0; i < kinds.length; i++) {
    await page.locator('#srList .sr-d').nth(i).click();
    expect([await page.$eval('#srPop', e => !e.hidden && getComputedStyle(e).display), await page.locator('#srList .sr-d').nth(i).getAttribute('aria-expanded')], kinds[i]).toEqual(['block', 'true']);
    await page.keyboard.press('Escape');
  }
  const n = await page.evaluate(() => PROCESSES.length + 4);
  const vis = () => page.$$eval('#view-status button:not(.sr-d)', bs => bs.filter(b => b.offsetParent !== null).map(b => b.dataset.proc ? 'p:' + b.dataset.proc : 's:' + b.dataset.st));
  const all = await vis();
  expect(all.length).toBe(n);
  for (const k of all) {
    const sel = k.startsWith('p:') ? `#srProcBtns button[data-proc="${k.slice(2)}"]` : `#srStatus button[data-st="${k.slice(2)}"]`;
    await page.click(sel);
    await srSettle(page);
    expect(await page.getAttribute(sel, 'aria-pressed'), k).toBe('true');
  }
});

test('81 — ข้อตกลง 26: รายการก่อนวันสั่งเกิน 30 วัน หรือหลังวันนี้ เป็นกล่องวันที่ผิดท้ายการ์ด ยอดยังนับ', async ({ page }) => {
  await boot(page, [order('a', 'PO-A1', 100000, { orderDate: '2026-11-01' }), order('n', 'PO-N2', 100000, { orderDate: '' })], []);
  const tmr = await dayOf(page, 1);
  await page.evaluate(([r]) => { state.records = r; }, [[
    rec('r1', 'a', 'winding', 10, '2026-11-03'), rec('r2', 'a', 'winding', 20, '2026-11-04'), rec('r3', 'a', 'winding', 30, '2026-11-05'),
    rec('r4', 'a', 'winding', 1, '2000-01-01'), rec('r5', 'a', 'winding', 2, '2026-09-15'), rec('r6', 'a', 'winding', 4, tmr),
    rec('r7', 'a', 'winding', 8, '2026-10-05'), rec('n1', 'n', 'winding', 5, tmr)
  ]].map(x => x.reverse()));
  await page.click('.tab-btn[data-tab="daily"]');
  await page.check('#dayShowAll');
  const onDaily = (await page.locator('#dayTable tbody tr', { hasText: 'PO-A1' }).locator('td').nth(6).innerText()).trim();
  await openStatus(page);
  const c = await cardOf(page, 'PO-A1');
  const span = await page.evaluate(() => daysBetween('2026-10-05', todayISO()) + 1);
  expect(c.boxes.length, 'ไม่มีเส้นเวลาจากปี 2000 (แดงถ้าถอดเงื่อนไขใหม่)').toBeLessThan(200);
  const tl = c.boxes.filter(b => !b.cls.includes('bad'));
  expect(tl.length, 'เส้นเวลาเริ่ม 5 ต.ค. (ก่อนวันสั่ง 27 วัน = ปกติ) ถึงวันนี้').toBe(span);
  expect(tl[0].dd).toBe('2026-10-05');
  const bad = c.boxes.slice(tl.length);
  expect(bad.map(b => b.dd)).toEqual(['2000-01-01', '2026-09-15', tmr]);
  expect(bad.every(b => b.cls.includes('bad') && b.h === 'วันที่ผิด')).toBe(true);
  // ใบไม่มีวันสั่งเรียงขึ้นก่อน (วันสั่งว่าง) — หาการ์ดจากกุญแจ ไม่ใช่ลำดับ
  const titles = await page.$$eval('#srList [data-sr-key="winding|a"] .sr-d.bad', ds => ds.map(d => d.getAttribute('title')));
  expect(titles[0]).toContain('ก่อนวันสั่ง (01/11/2026) เกิน 30 วัน');
  expect(titles[1]).toContain('ก่อนวันสั่ง (01/11/2026) เกิน 30 วัน');
  expect(titles[2]).toContain('เป็นวันหลังวันนี้');
  expect(c.nums[1], 'ยอดรวมยังนับทุกรายการ').toBe('75');
  expect(c.nums[1]).toBe(onDaily);
  const n = await cardOf(page, 'PO-N2');
  expect(n.boxes.map(b => [b.h, b.dd]), 'ใบไม่มีวันสั่ง: ใช้แค่หลังวันนี้').toEqual([['วันที่ผิด', tmr]]);
  expect(await page.$eval('#srList [data-sr-key="winding|n"] .sr-d.bad', d => d.getAttribute('title'))).toContain('เป็นวันหลังวันนี้');
});

test('83 — Sub-Name บนการ์ดขึ้นเฉพาะตอนตัวกรอง Sub-Name เป็นทั้งหมด · สัปดาห์ขึ้นตลอด · การ์ดเป็นกรอบเดิม', async ({ page }) => {
  await boot(page, [order('a', 'PO-A1', 100, { subName: 'SUB-A', week: 'WK 46' }), order('b', 'PO-B2', 100, { subName: 'SUB-A', week: 'WK 47' })], [
    rec('r1', 'a', 'winding', 10, '2026-11-04'), rec('r2', 'b', 'winding', 10, '2026-11-04')]);
  await openStatus(page);
  const ids = async () => (await cards(page)).map(c => c.ids);
  expect(await ids()).toEqual([['PO: PO-A1', 'P/N: PN-DEMO-a', 'SUB-A', 'WK 46'], ['PO: PO-B2', 'P/N: PN-DEMO-b', 'SUB-A', 'WK 47']]);
  const h = await cardEls(page);
  await pickFilter(page, 'srSub', 'SUB-A');
  expect(await ids()).toEqual([['PO: PO-A1', 'P/N: PN-DEMO-a', 'WK 46'], ['PO: PO-B2', 'P/N: PN-DEMO-b', 'WK 47']]);
  expect(await sameAs(page, h)).toEqual([0, 1]);
  await pickFilter(page, 'srSub', '');
  expect((await ids())[0]).toContain('SUB-A');
  expect(await sameAs(page, h)).toEqual([0, 1]);
});

test('92 — กลับเข้าแท็บกลางคันทยอยวาด: ตัวจับปุ่มแท็บวาดใหม่ รายการครบเท่าเลขบนปุ่ม (Tess #160 ข้อ 1)', async ({ page }) => {
  await bigScene(page);
  const mid = await page.evaluate(() => {
    const t = n => document.querySelector(`.tab-btn[data-tab="${n}"]`).click();
    t('status'); const a = document.getElementById('srList').children.length;
    t('daily'); t('status');
    return a;
  });
  expect(mid, 'ฉากต้องใหญ่พอให้ยังวาดไม่ครบตอนออกจากแท็บ').toBeLessThan(600);
  await page.waitForSelector('#srList[aria-busy="false"]', { state: 'attached', timeout: 5000 })
    .catch(() => { throw new Error('aria-busy ค้าง true — กลับเข้าแท็บแล้วไม่ได้เริ่มรอบใหม่'); });
  const c = await counts(page);
  expect(await page.locator('#srList article.sr-c').count()).toBe(Number(c.doing));
  expect(c.doing).toBe('600');
});

test('93 — การ์ดที่วาดพังเป็นการ์ดบอกเหตุ ใบอื่นวาดต่อครบ aria-busy ถึง false (Tess #160 ข้อ 3)', async ({ page }) => {
  await bigScene(page);
  await page.evaluate(() => {
    window.__srCardHtml = srCardHtml;
    window.srCardHtml = function (row) { if (row.o.id === 'o150') throw new Error('ทดสอบการ์ดพัง'); return window.__srCardHtml.apply(this, arguments); };
  });
  try {
    await page.click('.tab-btn[data-tab="status"]');
    await srSettle(page, 1);
    expect(await page.locator('#srList article.sr-c').count()).toBe(Number((await counts(page)).doing));
    const err = page.locator('#srList [data-sr-key="winding|o150"]');
    expect(await err.locator('.sr-err').count()).toBe(1);
    expect(await err.textContent()).toContain('PO-0150');
    expect(await err.textContent()).toContain('แสดงใบนี้ไม่ได้');
    expect(await err.getAttribute('style')).toMatch(/^contain-intrinsic-size:\s*auto \d+px;?$/);
  } finally {
    await page.evaluate(() => { window.srCardHtml = window.__srCardHtml; });
  }
});

test('94 — "เกิน N" บนหัวการ์ดมีกล่องที่อธิบายเสมอ — รายการวันที่ผิดที่ทำให้เกินบอก "เกินยอดสั่ง" แต่หัวยังลายขีด (Tess #158)', async ({ page }) => {
  await boot(page, [order('a', 'PO-A1', 1000), order('b', 'PO-B2', 1000)], []);
  const d = [await dayOf(page, -3), await dayOf(page, -2), await dayOf(page, 1)];
  await page.evaluate(([r]) => { state.records = r; }, [[
    rec('a1', 'a', 'winding', 300, d[0]), rec('a2', 'a', 'winding', 300, d[1]), rec('a3', 'a', 'winding', 600, d[2]),
    rec('b1', 'b', 'winding', 700, d[0]), rec('b2', 'b', 'winding', 500, d[1]), rec('b3', 'b', 'winding', 100, 'xyz')
  ]]);
  await openStatus(page);
  await pickSt(page, 'all');
  const look = po => page.$$eval('#srList .sr-c', (cs, po) => {
    const c = cs.find(x => x.querySelector('.sr-tv').textContent === 'PO: ' + po);
    return { left: c.querySelectorAll('.sr-k b')[2].textContent,
      boxes: [...c.querySelectorAll('.sr-d')].map(d => ({ cls: d.className.replace('sr-d', '').trim(), over: d.textContent.includes('เกินยอดสั่ง'),
        img: getComputedStyle(d.querySelector('.sr-h')).backgroundImage, title: d.getAttribute('title') })) };
  }, po);
  const a = await look('PO-A1');
  expect(a.left).toBe('เกิน 200');
  const an = a.boxes.filter(b => !b.cls.includes('bad'));
  expect(an.some(b => b.over || b.cls.includes('over')), 'กล่องปกติรวม 600 ไม่เกิน').toBe(false);
  const ab = a.boxes.find(b => b.cls.includes('bad'));
  expect(ab.over, 'กล่องวันที่ผิดที่ทำให้เกินบอกตัวเอง').toBe(true);
  expect(ab.cls).not.toContain('over');
  expect(ab.img, 'หัวยังลายขีด ไม่ใช่แดงทึบ').toContain('repeating-linear-gradient');
  expect(ab.title).toContain('ยอดสะสมถึงรายการนี้ 1,200 เกินยอดสั่ง');
  const b = await look('PO-B2');
  expect(b.left).toBe('เกิน 300');
  expect(b.boxes.map(x => x.cls), 'ครบแล้ว → เส้นเวลาจบวันสุดท้ายที่คีย์').toEqual(['', 'over', 'bad']);
  expect(b.boxes[2].over, 'วันที่ผิดหลังจุดเกินก็บอกเกินยอดสั่ง').toBe(true);
});

// ── ใบ 5ข: ชื่อผู้ตรวจบนกล่อง · ช่องลงชื่อแบบซ่อน (3-grant §12.12 เทส 53–62 · 79) ──────────
// ชื่อผู้ตรวจและชื่อเครื่องเป็นชื่อสมมติ · ใส่ state.dayChecks ตรง ๆ (ช่องลงชื่อเปิดใบ 5ค)
const chk = (oid, proc, date, checker, qtyAt, extra = {}) => Object.assign({ id: `${oid}|${proc}|${date}`, orderId: oid, process: proc, date,
  checker, qtyAt, checkedAt: '2026-12-01T02:05:00.000Z', deviceName: 'เครื่องตรวจสมมติ',
  createdAt: '2026-12-01T02:05:00.000Z', updatedAt: '2026-12-01T02:05:00.000Z', voided: false, _dirty: false }, extra);
const setChecks = (page, c) => page.evaluate(c => { state.dayChecks = c; }, c);
/** ส่วนล่างของทุกกล่องในการ์ดใบแรก: null = ไม่มีส่วนล่าง */
const feet = (page, n = 1) => page.$$eval(`#srList .sr-c:nth-child(${n}) .sr-d`, ds => ds.map(d => {
  const f = d.querySelector('.sr-ft'); return f ? f.className.replace('sr-ft ', '') + ':' + f.textContent : null; }));
const recBadge = (page, n = 1) => page.$eval(`#srList .sr-c:nth-child(${n}) .sr-rec`, s => ({ hidden: s.hidden, disp: getComputedStyle(s).display, text: s.textContent }));
const redraw = page => page.evaluate(() => renderStatusReport()).then(() => srSettle(page));

test('53 — ชื่อขึ้นใต้ยอด "✓ ชื่อ" เมื่อยอดตรง · กล่องที่ยังไม่ตรวจไม่มีส่วนล่าง สูงเท่าเดิม · ส่วนล่างชิดล่างกล่อง', async ({ page }) => {
  await boot(page, [order('a', 'PO-A1', 500), order('b', 'PO-B2', 500)], []);
  const d = [await dayOf(page, -3), await dayOf(page, -2), await dayOf(page, -1)];
  // เหตุผลยาวทำให้กล่อง 0 สูงกว่า — กล่องอื่นในแถวถูกยืดตาม ส่วนล่างต้องยังชิดล่าง
  await page.evaluate(([r]) => { state.records = r; }, [[rec('r1', 'a', 'winding', 50, d[0]), rec('r2', 'a', 'winding', 0, d[1], { note: 'รองาน รอชิ้นส่วนจากขั้นก่อน ตามแผนเดิมของสัปดาห์' }),
    rec('b1', 'b', 'winding', 40, d[0]), rec('b2', 'b', 'winding', 30, d[2])]]);
  await openStatus(page);
  const hB = () => page.$$eval('#srList .sr-c:nth-child(2) .sr-d', ds => ds.map(x => x.getBoundingClientRect().height));
  const before = await hB();
  await setChecks(page, [chk('a', 'winding', d[0], 'ผู้ตรวจ ก', '50'), chk('a', 'winding', d[2], 'ผู้ตรวจ ข', '')]);
  await redraw(page);
  expect(await feet(page)).toEqual(['ok:✓ ผู้ตรวจ ก', null, 'ok:✓ ผู้ตรวจ ข', null]);
  expect(await feet(page, 2)).toEqual([null, null, null, null]);
  expect(await hB(), 'การ์ดที่ไม่มีใครตรวจต้องสูงเท่าเดิม').toEqual(before);
  const s = await page.$eval('#srList .sr-c:first-child .sr-d .sr-ft.ok', f => {
    const ck = f.firstElementChild, b = f.parentElement.getBoundingClientRect(), r = f.getBoundingClientRect(), cs = getComputedStyle(f);
    return { ck: [ck.textContent, ck.getAttribute('aria-hidden'), getComputedStyle(ck).color], bg: cs.backgroundColor, size: cs.fontSize, bottom: Math.round(b.bottom - r.bottom) };
  });
  expect(s).toEqual({ ck: ['✓', 'true', 'rgb(22, 101, 52)'], bg: 'rgb(255, 255, 255)', size: '14px', bottom: 1 });
  expect((await recBadge(page)).disp, 'ไม่มีวันต้องตรวจใหม่ ป้ายหัวการ์ดต้องไม่โผล่').toBe('none');
});

test('54 — ยอดเปลี่ยนหลังตรวจ: ไม่มีชื่อบนกล่อง · แถบต้องตรวจใหม่ ก่อน → หลัง พื้นเทาเข้มตัวขาว · หัวการ์ดนับวันถูก', async ({ page }) => {
  await boot(page, [order('a', 'PO-A1', 5000)], []);
  const d = [await dayOf(page, -3), await dayOf(page, -2), await dayOf(page, -1)];
  await page.evaluate(([r]) => { state.records = r; }, [[rec('r1', 'a', 'winding', 140, d[0]), rec('r2', 'a', 'winding', 1300, d[1]), rec('r3', 'a', 'winding', 10, d[2])]]);
  await setChecks(page, [chk('a', 'winding', d[0], 'ผู้ตรวจ ก', '120'), chk('a', 'winding', d[1], 'ผู้ตรวจ ข', '1250'), chk('a', 'winding', d[2], 'ผู้ตรวจ ค', '10')]);
  await openStatus(page);
  expect(await feet(page)).toEqual(['re:⚠ ต้องตรวจใหม่120 → 140', 're:⚠ ต้องตรวจใหม่1,250 → 1,300', 'ok:✓ ผู้ตรวจ ค', null]);   // กล่องท้าย = วันนี้
  const st = await page.$$eval('#srList .sr-d.sr-re', ds => ds.map(x => { const f = getComputedStyle(x.querySelector('.sr-ft')), ev = x.querySelector('.sr-ev');
    return [x.textContent.includes('ผู้ตรวจ'), f.backgroundColor, f.color, getComputedStyle(ev).display]; }));
  expect(st).toEqual([[false, 'rgb(31, 41, 55)', 'rgb(255, 255, 255)', 'block'], [false, 'rgb(31, 41, 55)', 'rgb(255, 255, 255)', 'block']]);
  expect(await recBadge(page)).toEqual({ hidden: false, disp: 'block', text: '⚠ ต้องตรวจใหม่ 2 วัน' });   // อยู่ใน .sr-id ที่เป็น flex
  const rc = await page.$eval('#srList .sr-rec', s => [getComputedStyle(s).backgroundColor, getComputedStyle(s).color]);
  expect(rc).toEqual(['rgb(31, 41, 55)', 'rgb(255, 255, 255)']);
});

test('55 — แก้ยอดกลับแล้วชื่อกลับมา · เปลี่ยนเหตุผลอย่างเดียวไม่ขึ้นป้าย · "1,250" กับ 1250 ขึ้นป้าย · "120" กับ 120 ไม่ขึ้น', async ({ page }) => {
  await boot(page, [order('a', 'PO-A1', 5000)], []);
  const d = [await dayOf(page, -3), await dayOf(page, -2), await dayOf(page, -1)];
  await page.evaluate(([r]) => { state.records = r; }, [[rec('r1', 'a', 'winding', 140, d[0]), rec('r2', 'a', 'winding', '1,250', d[1]), rec('r3', 'a', 'winding', '120', d[2])]]);
  await setChecks(page, [chk('a', 'winding', d[0], 'ผู้ตรวจ ก', '120'), chk('a', 'winding', d[1], 'ผู้ตรวจ ข', 1250), chk('a', 'winding', d[2], 'ผู้ตรวจ ค', 120)]);
  await openStatus(page);
  expect(await feet(page)).toEqual(['re:⚠ ต้องตรวจใหม่120 → 140', 're:⚠ ต้องตรวจใหม่1,250 → "1,250"', 'ok:✓ ผู้ตรวจ ค', null]);
  await page.evaluate(() => { const r = state.records.find(x => x.id === 'r1'); r.qty = 120; r.note = 'เหตุผลใหม่'; });
  await redraw(page);
  expect((await feet(page))[0], 'แก้กลับเป็นยอดตอนตรวจ ชื่อกลับมาเอง (ข้อ 15)').toBe('ok:✓ ผู้ตรวจ ก');
  await page.evaluate(() => { state.records.find(x => x.id === 'r3').note = 'เหตุผลอื่น'; });
  await redraw(page);
  expect((await feet(page))[2], 'เทียบยอดอย่างเดียว ไม่เทียบเหตุผล').toBe('ok:✓ ผู้ตรวจ ค');
  expect((await recBadge(page)).text).toBe('⚠ ต้องตรวจใหม่ 1 วัน');
});

test('56 — รายการถูกยกเลิกหลังตรวจ: 120 → ไม่มียอด · กู้คืนแล้วชื่อกลับ · แถวผู้ตรวจที่ยกเลิกไม่ขึ้นชื่อ', async ({ page }) => {
  await boot(page, [order('a', 'PO-A1', 5000)], []);
  const d = [await dayOf(page, -3), await dayOf(page, -2), await dayOf(page, -1)];
  await page.evaluate(([r]) => { state.records = r; }, [[rec('r1', 'a', 'winding', 5, d[0]), rec('r2', 'a', 'winding', 120, d[1], { voided: true }), rec('r3', 'a', 'winding', 7, d[2])]]);
  // วันที่ 3: แถวผู้ตรวจที่ยกเลิก · วันนี้: ชื่อว่าง (แก้มือบนชีต) = ยังไม่ตรวจ
  await setChecks(page, [chk('a', 'winding', d[1], 'ผู้ตรวจ ก', '120'), chk('a', 'winding', d[2], 'ผู้ตรวจ ข', '7', { voided: true }),
    chk('a', 'winding', await dayOf(page, 0), '  ', '')]);
  await openStatus(page);
  expect(await feet(page)).toEqual([null, 're:⚠ ต้องตรวจใหม่120 → ไม่มียอด', null, null]);
  await page.evaluate(() => { state.records.find(x => x.id === 'r2').voided = false; });
  await redraw(page);
  expect(await feet(page)).toEqual([null, 'ok:✓ ผู้ตรวจ ก', null, null]);
  expect(await page.locator('#srList').textContent(), 'ชื่อจากแถวที่ยกเลิกต้องไม่ขึ้นที่ไหน').not.toContain('ผู้ตรวจ ข');
});

test('57 — กล่องทุกแบบแสดงชื่อได้ (ไม่มียอด · 0 · ค่าดิบ · ส่งของ · วันที่ผิด) · วันเดียวหลายรายการ ชื่อขึ้นกล่องสุดท้ายของวัน', async ({ page }) => {
  await boot(page, [order('a', 'PO-A1', 5000)], []);
  const [ship] = await page.evaluate(() => [SOURCE_DELIVERY]);
  const d = [await dayOf(page, -5), await dayOf(page, -4), await dayOf(page, -3), await dayOf(page, -2), await dayOf(page, -1)];
  await page.evaluate(([r]) => { state.records = r; }, [[
    rec('r1', 'a', 'winding', 0, d[0], { note: 'รองาน' }), rec('r3', 'a', 'winding', 'abc', d[2]),
    rec('m2', 'a', 'winding', 20, d[3]), rec('m1', 'a', 'winding', 10, d[3]), rec('r5', 'a', 'winding', 5, 'xyz'),
    rec('s1', 'a', 'shipping', 30, d[4], { note: ship })]]);
  await setChecks(page, [chk('a', 'winding', d[0], 'ผู้ตรวจ ก', '0'), chk('a', 'winding', d[1], 'ผู้ตรวจ ข', ''),
    chk('a', 'winding', d[2], 'ผู้ตรวจ ค', 'abc'), chk('a', 'winding', d[3], 'ผู้ตรวจ ง', '10 + 20'),
    chk('a', 'winding', 'xyz', 'ผู้ตรวจ จ', '5'), chk('a', 'shipping', d[4], 'ผู้ตรวจ ฉ', '30')]);
  await openStatus(page);
  // d[3] มีสองกล่อง (m1 m2 เรียงตาม id) · ชื่ออยู่กล่องที่สอง · ยอดทั้งวันเทียบเป็น "10 + 20" · d[4] กับวันนี้ไม่มียอด · วันที่ผิดต่อท้าย
  expect(await feet(page)).toEqual(['ok:✓ ผู้ตรวจ ก', 'ok:✓ ผู้ตรวจ ข', 'ok:✓ ผู้ตรวจ ค', null, 'ok:✓ ผู้ตรวจ ง', null, null, 'ok:✓ ผู้ตรวจ จ']);
  // ยอดทั้งวันเรียงตาม id เสมอ · ค่าที่อ่านเป็นเลขได้เทียบแบบตัวเลข (' 120 ' = 120) · ค่าดิบคงรูป
  expect(await page.evaluate(() => [srCur([{ id: 'b', qty: ' 120 ' }, { id: 'a', qty: '1,250' }]), srCur([])])).toEqual(['1,250 + 120', '']);
  await page.evaluate(() => { state.records.find(x => x.id === 'm1').qty = 11; });
  await redraw(page);
  expect((await feet(page))[4]).toBe('re:⚠ ต้องตรวจใหม่"10 + 20" → "11 + 20"');
  await pickProc(page, 'shipping');
  await pickSt(page, 'all');
  expect(await feet(page)).toEqual(['ok:✓ ผู้ตรวจ ฉ', null]);
});

test('58 — จอ 819: ชื่อยาว 40 ตัวตัดไม่เกิน 2 บรรทัด กล่องไม่กว้างขึ้น · แถบต้องตรวจใหม่ไม่เกิน 176 · การ์ดไม่ล้น', async ({ page }) => {
  await boot(page, [order('a', 'PO-A1', 5000000)], []);
  const d = [];
  for (let n = -12; n < 0; n++) d.push(await dayOf(page, n));
  await page.evaluate(([r]) => { state.records = r; }, [d.map((x, i) => rec('r' + i, 'a', 'winding', i === 1 ? 1234567 : 50, x))]);
  const long = 'ผู้ตรวจสมมติ ชื่อยาวมาก นามสกุลยาวมาก'.padEnd(40, 'ก');
  await setChecks(page, d.map((x, i) => chk('a', 'winding', x, i ? 'ผู้ตรวจ ข' : long, i === 1 ? '9876543' : '50')));
  await page.setViewportSize({ width: 819, height: 900 });
  await openStatus(page);
  const m = await page.evaluate(() => {
    const c = document.querySelector('.sr-c').getBoundingClientRect(), ds = [...document.querySelectorAll('.sr-c .sr-d')];
    const lines = f => (f.getBoundingClientRect().height - 9) / parseFloat(getComputedStyle(f).lineHeight);
    return { w: ds.map(x => Math.round(x.getBoundingClientRect().width)), nameLines: lines(ds[0].querySelector('.sr-ft')),
      clipped: ds[0].querySelector('.sr-ft').scrollHeight > ds[0].querySelector('.sr-ft').clientHeight,
      in: ds.every(x => x.getBoundingClientRect().right <= c.right + 0.5),
      doc: document.documentElement.scrollWidth <= document.documentElement.clientWidth };
  });
  expect(m.w[0], 'กล่องชื่อยาวกว้างเท่ากล่องปกติ').toBe(100);
  expect(m.w.slice(2).every(w => w === 100)).toBe(true);
  expect(m.w[1]).toBeGreaterThan(100);
  expect(m.w[1]).toBeLessThanOrEqual(176);
  expect(m.nameLines).toBeLessThanOrEqual(2.05);
  expect(m.clipped, 'ชื่อ 40 ตัวยาวกว่าสองบรรทัด ต้องถูกตัด').toBe(true);
  expect(m.in && m.doc).toBe(true);
});

test('59 — G3: ชื่อผู้ตรวจ ชื่อเครื่อง และยอดตอนตรวจที่เป็นค่าดิบ แตกกล่องและ title ไม่ได้', async ({ page }) => {
  await boot(page, [order('a', 'PO-A1', 500)], []);
  const d = [await dayOf(page, -2), await dayOf(page, -1)];
  const x = n => `"><img src=x onerror="window.__sr5=${n}">`;
  await page.evaluate(([r]) => { state.records = r; }, [[rec('r1', 'a', 'winding', 5, d[0]), rec('r2', 'a', 'winding', 6, d[1])]]);
  await setChecks(page, [chk('a', 'winding', d[0], x(1), '5', { deviceName: x(2) }), chk('a', 'winding', d[1], x(3), x(4))]);
  await openStatus(page);
  expect(await page.locator('#view-status img').count()).toBe(0);
  expect(await feet(page)).toEqual(['ok:✓ ' + x(1), `re:⚠ ต้องตรวจใหม่"${x(4)}" → 6`, null]);
  const t = (await boxStyles(page)).map(b => b.title);
  expect(t[0]).toContain(`ผู้ตรวจ ${x(1)} · `);
  expect(t[0]).toContain(`เครื่อง ${x(2)}`);
  expect(t[1]).toContain(`ตอนตรวจ "${x(4)}" (${x(3)} · `);
  expect(await page.evaluate(() => window.__sr5)).toBeUndefined();
});

test('60 — บับเบิลต่อท้ายผู้ตรวจ วันเวลาท้องถิ่นถึงนาที เครื่อง (ไม่มี = —) · เขตเวลาอื่นไม่ทำวันเลื่อน', async ({ browser }) => {
  for (const [tz, day, hm] of [['Asia/Bangkok', '2026-12-02', '01:30'], ['America/New_York', '2026-12-01', '13:30']]) {
    const ctx = await browser.newContext({ timezoneId: tz });
    const page = await ctx.newPage();
    await boot(page, [order('a', 'PO-A1', 5000)], []);
    const d = [await dayOf(page, -3), await dayOf(page, -2), await dayOf(page, -1)];
    await page.evaluate(([r]) => { state.records = r; }, [[rec('r1', 'a', 'winding', 120, d[0]), rec('r2', 'a', 'winding', 140, d[1]), rec('r3', 'a', 'winding', 9, d[2])]]);
    const at = '2026-12-01T18:30:00.000Z';
    await setChecks(page, [chk('a', 'winding', d[0], 'ผู้ตรวจ ก', '120', { checkedAt: at }), chk('a', 'winding', d[1], 'ผู้ตรวจ ข', '120', { checkedAt: at, deviceName: '' }),
      chk('a', 'winding', d[2], 'ผู้ตรวจ ค', '9', { checkedAt: 'ไม่ใช่เวลา', deviceName: '' })]);
    await openStatus(page);
    const head = await page.evaluate(x => srDay(x).head, day);
    const t = (await boxStyles(page)).map(b => b.title);
    expect(t[0], tz).toMatch(new RegExp(` · 120 ชิ้น · เครื่องที่คีย์ เครื่องทดสอบ · ผู้ตรวจ ผู้ตรวจ ก · ${head} ${hm} · เครื่อง เครื่องตรวจสมมติ$`));
    expect(t[1], tz).toMatch(new RegExp(` · ยอดเปลี่ยนหลังตรวจ ต้องตรวจใหม่ · ตอนตรวจ 120 \\(ผู้ตรวจ ข · ${head} ${hm}\\) · ตอนนี้ 140$`));
    expect(t[2], tz).toMatch(/ · ผู้ตรวจ ผู้ตรวจ ค · — · เครื่อง —$/);
    await ctx.close();
  }
});

test('61 — คำบนจอ ในบับเบิล และในช่องลงชื่อที่ซ่อนอยู่ ไม่มี ลายเซ็น อนุมัติ ผ่านการตรวจสอบ', async ({ page }) => {
  await boot(page, [order('a', 'PO-A1', 5000)], []);
  const d = [await dayOf(page, -2), await dayOf(page, -1)];
  await page.evaluate(([r]) => { state.records = r; }, [[rec('r1', 'a', 'winding', 120, d[0]), rec('r2', 'a', 'winding', 140, d[1])]]);
  await setChecks(page, [chk('a', 'winding', d[0], 'ผู้ตรวจ ก', '120'), chk('a', 'winding', d[1], 'ผู้ตรวจ ข', '120')]);
  await openStatus(page);
  const all = await page.evaluate(() => { const v = document.getElementById('view-status');
    return v.textContent + [...v.querySelectorAll('[title],[placeholder],[aria-label]')].map(e => [e.title, e.placeholder, e.getAttribute('aria-label')].join(' ')).join(' '); });
  expect(all).toContain('ต้องตรวจใหม่');
  expect(all).toContain('ชื่อผู้ตรวจ');
  for (const w of ['ลายเซ็น', 'อนุมัติ', 'ผ่านการตรวจสอบ']) expect(all, w).not.toContain(w);
});

test('79 — ช่องลงชื่อซ่อนอยู่จนกดกล่อง: hidden + display:none · Tab ไม่ตกในช่อง', async ({ page }) => {
  await boot(page, [order('a', 'PO-A1', 500)], [rec('r1', 'a', 'winding', 10, '2026-11-04')]);
  await openStatus(page);
  const p = await page.$eval('#srPop', e => ({ hidden: e.hidden, disp: getComputedStyle(e).display, role: e.getAttribute('role'),
    inList: !!e.closest('#srList'), inView: !!e.closest('#view-status'), max: e.querySelector('#srPopName').maxLength,
    label: e.querySelector('label[for="srPopName"]').textContent, btns: [...e.querySelectorAll('button')].map(b => b.textContent) }));
  expect(p).toEqual({ hidden: true, disp: 'none', role: 'dialog', inList: false, inView: true, max: 40, label: 'ชื่อผู้ตรวจ', btns: ['บันทึก', 'ยกเลิก'] });
  await page.locator('#srProcBtns button').first().focus();
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => !!document.activeElement.closest('#srPop'))).toBe(false);
  }
});

test('Tess #162 — ข้อความว่าง: ทั้งหมด + ไม่มีตัวกรอง ไม่ขึ้น "ตรงกับตัวกรอง" · มีตัวกรองแล้วขึ้น', async ({ page }) => {
  await boot(page, [order('a', 'PO-A1', 100, { status: 'closed' })], []);
  await openStatus(page);
  await pickSt(page, 'all');
  expect(await page.locator('#srList .sr-empty').innerText()).toBe('ไม่มีใบในขั้นนี้');   // ข้อตกลง 30
  await typeSearch(page, 'PO-ไม่มี');
  expect(await page.locator('#srList .sr-empty').innerText()).toBe('ไม่มีใบที่ตรงกับตัวกรอง');
});

test('Tess #162 — พิมพ์ค้นหาแล้วสลับแท็บก่อนครบ 250 ms: #srList ไม่ค้าง aria-busy=true · กลับมาแล้วกรองตามคำค้น', async ({ page }) => {
  await boot(page, [order('a', 'PO-A1', 100), order('b', 'PO-B2', 100)], [rec('r1', 'a', 'winding', 10, '2026-11-04'), rec('r2', 'b', 'winding', 10, '2026-11-04')]);
  await openStatus(page);
  await page.fill('#srSearch', 'PO-A');
  await page.click('.tab-btn[data-tab="daily"]');
  await page.waitForTimeout(400);
  expect(await page.getAttribute('#srList', 'aria-busy')).toBe('false');
  await openStatus(page);
  expect((await cards(page)).map(c => c.ids[0])).toEqual(['PO: PO-A1']);
});

// ── ใบ 5ค: กดกล่องลงชื่อ (3-grant §12.12 เทส 63–72 · 80 · Tess #164) ──────────
const popState = page => page.$eval('#srPop', e => ({ open: !e.hidden && getComputedStyle(e).display !== 'none',
  h: [...e.querySelectorAll('#srPopH span')].map(s => s.textContent), v: e.querySelector('#srPopV').textContent,
  m: e.querySelector('#srPopM').innerText, name: e.querySelector('#srPopName').value }));
const focusIs = page => page.evaluate(() => { const a = document.activeElement;
  return a.id || (a.classList.contains('sr-d') ? 'box:' + [...a.closest('.sr-c').querySelectorAll('.sr-d')].indexOf(a) : a.tagName); });
const box = (page, i, card = 1) => page.locator(`#srList .sr-c:nth-child(${card}) .sr-d`).nth(i);
/** นับการเขียน: ห่อ saveState กับ doSync ด้วยตัวนับ (ฟังก์ชันระดับบนสุด ผู้เรียกหาชื่อตอนเรียก) */
const countWrites = page => page.evaluate(() => { window.__w = { save: 0, sync: 0 };
  const s = saveState, d = doSync; window.saveState = function () { __w.save++; return s.apply(this, arguments); };
  window.doSync = function () { __w.sync++; return d.apply(this, arguments); }; });
const writes = page => page.evaluate(() => window.__w);
const toastText = page => page.evaluate(() => { const t = document.getElementById('toast'); return t.classList.contains('show') ? t.textContent : ''; });
const scene3 = async (page) => {
  await boot(page, [order('a', 'PO-A1', 5000)], []);
  const d = [await dayOf(page, -3), await dayOf(page, -2), await dayOf(page, -1)];
  await page.evaluate(([r]) => { state.records = r; }, [[rec('r1', 'a', 'winding', 50, d[0]), rec('r2', 'a', 'winding', 0, d[1], { note: 'รองาน' }),
    rec('r3', 'a', 'winding', 140, d[2])]]);
  return d;
};

test('63 — กดกล่องแล้วช่องเปิดใต้กล่อง เคอร์เซอร์ในช่อง บอกวัน ขั้น PO ยอด · Enter บันทึก ชื่อขึ้น โฟกัสกลับกล่อง · แป้นพิมพ์เปิดได้ Esc ปิด', async ({ page }) => {
  const d = await scene3(page);
  await openStatus(page);
  await box(page, 1).click();
  const full = await page.evaluate(x => srDay(x).full, d[1]);
  expect(await popState(page)).toEqual({ open: true, h: [full, 'Winding', 'PO-A1'], v: 'ยอด 0 เหตุผล: รองาน', m: '', name: '' });
  expect(await focusIs(page)).toBe('srPopName');
  expect(await box(page, 1).getAttribute('aria-expanded')).toBe('true');
  const [b, p] = [await box(page, 1).boundingBox(), await page.locator('#srPop').boundingBox()];
  expect(p.y).toBeGreaterThanOrEqual(b.y + b.height);
  expect(Math.abs(p.x - b.x)).toBeLessThanOrEqual(1);
  await page.keyboard.type('  ผู้ตรวจ   ก ');
  await page.keyboard.press('Enter');
  expect((await popState(page)).open).toBe(false);
  expect((await feet(page))[1]).toBe('ok:✓ ผู้ตรวจ ก');
  expect(await focusIs(page)).toBe('box:1');
  expect(await box(page, 1).getAttribute('aria-expanded')).toBe('false');
  expect(await toastText(page), 'บันทึกสำเร็จไม่ขึ้นข้อความ').toBe('');
  const rows = await page.evaluate(() => JSON.parse(JSON.stringify(state.dayChecks)));
  expect(rows.map(r => [r.id, r.checker, r.qtyAt, r._dirty])).toEqual([[`a|winding|${d[1]}`, 'ผู้ตรวจ ก', '0', true]]);
  // แป้นพิมพ์: Enter/Space บนกล่องเปิด · Esc ปิดแล้วโฟกัสกลับกล่อง (G2)
  for (const k of ['Enter', ' ']) {
    await box(page, 0).focus();
    await page.keyboard.press(k);
    expect((await popState(page)).open, k).toBe(true);
    await page.keyboard.press('Escape');
    expect((await popState(page)).open).toBe(false);
    expect(await focusIs(page)).toBe('box:0');
  }
});

test('64 — ออกจากช่อง = บันทึก · Esc และยกเลิก = ไม่บันทึก · ช่องว่างไม่ลบชื่อเดิม · เปิดแล้วปิดไม่เขียนอะไร · ชื่อเดิมไม่เขียน · กดบันทึกซ้ำเร็ว ๆ ได้แถวเดียว', async ({ page }) => {
  await scene3(page);
  await openStatus(page);
  await countWrites(page);
  // เปิดแล้วปิดโดยไม่พิมพ์ — Esc · ยกเลิก · ออกจากช่อง
  await box(page, 0).click(); await page.keyboard.press('Escape');
  await box(page, 0).click(); await page.click('#srPopCancel');
  expect(await focusIs(page)).toBe('box:0');
  await box(page, 0).click(); await page.click('#view-status h2');
  await page.waitForTimeout(50);
  expect(await writes(page)).toEqual({ save: 0, sync: 0 });
  // Esc กับยกเลิกทิ้งชื่อที่พิมพ์
  await box(page, 0).click(); await page.keyboard.type('ไม่บันทึก'); await page.keyboard.press('Escape');
  await box(page, 0).click(); await page.keyboard.type('ไม่บันทึก'); await page.click('#srPopCancel');
  expect(await page.evaluate(() => state.dayChecks.length)).toBe(0);
  // ออกจากช่อง = บันทึก
  await box(page, 0).click(); await page.keyboard.type('ผู้ตรวจ ก'); await page.click('#view-status h2');
  await expect.poll(() => feet(page).then(f => f[0])).toBe('ok:✓ ผู้ตรวจ ก');
  expect(await writes(page)).toEqual({ save: 1, sync: 1 });
  // ช่องว่างไม่ลบชื่อเดิม · ชื่อเดิมไม่เขียน
  await box(page, 0).click();
  expect((await popState(page)).name, 'กล่องตรวจแล้ว ช่องมีชื่อเดิม').toBe('ผู้ตรวจ ก');
  expect((await popState(page)).m).toContain('ลงไว้แล้ว: ผู้ตรวจ ก');
  await page.fill('#srPopName', '   '); await page.keyboard.press('Enter');
  expect(await toastText(page)).toBe('ช่องว่าง ไม่ได้บันทึก · ชื่อเดิมยังอยู่');
  await box(page, 0).click(); await page.keyboard.press('Enter');
  expect(await toastText(page)).toBe('ชื่อเดิม ไม่มีอะไรเปลี่ยน');
  await box(page, 1).click(); await page.click('#srPopSave');
  expect(await toastText(page)).toBe('ช่องว่าง ไม่ได้บันทึก');
  expect(await writes(page)).toEqual({ save: 1, sync: 1 });
  expect((await feet(page))[0]).toBe('ok:✓ ผู้ตรวจ ก');
  // กดบันทึกสองครั้งติด และ Enter สองครั้งในงานเดียว — แถวเดียว เขียนครั้งเดียว
  await box(page, 1).click(); await page.keyboard.type('ผู้ตรวจ ข');
  await page.locator('#srPopSave').dblclick();
  await box(page, 2).click(); await page.keyboard.type('ผู้ตรวจ ค');
  await page.evaluate(() => { const i = document.getElementById('srPopName'), k = () => i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); k(); k(); });
  expect(await page.evaluate(() => state.dayChecks.map(c => c.checker))).toEqual(['ผู้ตรวจ ก', 'ผู้ตรวจ ข', 'ผู้ตรวจ ค']);
  expect(await writes(page)).toEqual({ save: 3, sync: 3 });
});

test('65 — ชื่อเดิมบนกล่องต้องตรวจใหม่ = ลงใหม่ ป้ายหาย · พิมพ์ทับ = แถวเดิม id createdAt คง', async ({ page }) => {
  const d = await scene3(page);
  await setChecks(page, [chk('a', 'winding', d[2], 'ผู้ตรวจ ก', '120')]);
  await openStatus(page);
  expect((await recBadge(page)).text).toBe('⚠ ต้องตรวจใหม่ 1 วัน');
  await box(page, 2).click();
  const p = await popState(page), when = await page.evaluate(() => srWhen('2026-12-01T02:05:00.000Z'));
  expect(p.name, 'กล่องต้องตรวจใหม่ ช่องว่าง').toBe('');
  expect(p.m).toBe(`⚠ ยอดเปลี่ยนหลังตรวจ ต้องตรวจใหม่\nตอนตรวจ 120 (ผู้ตรวจ ก ${when})\nตอนนี้ 140`);
  await page.keyboard.type('ผู้ตรวจ ก'); await page.keyboard.press('Enter');
  expect((await feet(page))[2]).toBe('ok:✓ ผู้ตรวจ ก');
  expect((await recBadge(page)).disp).toBe('none');
  await box(page, 2).click(); await page.fill('#srPopName', 'ผู้ตรวจ ข'); await page.keyboard.press('Enter');
  const rows = await page.evaluate(() => JSON.parse(JSON.stringify(state.dayChecks)));
  expect(rows.map(r => [r.id, r.createdAt, r.checker, r.qtyAt])).toEqual([[`a|winding|${d[2]}`, '2026-12-01T02:05:00.000Z', 'ผู้ตรวจ ข', '140']]);
});

test('66 — ลงชื่อไม่แตะ state ส่วนอื่นนอก dayChecks แม้ตัวอักษรเดียว · ไม่ใช้ note · deviceName ของรายการไม่เปลี่ยน', async ({ page }) => {
  await scene3(page);
  await openStatus(page);
  const snap = () => page.evaluate(() => JSON.stringify(Object.assign({}, state, { dayChecks: null })));
  const before = await snap();
  for (const i of [0, 1, 2, 3]) { await box(page, i).click(); await page.keyboard.type('ผู้ตรวจ ' + i); await page.keyboard.press('Enter'); }
  expect(await page.evaluate(() => state.dayChecks.length)).toBe(4);
  expect(await snap()).toBe(before);
});

test('67 — หลังบันทึก การ์ดอื่นและกล่องอื่นเป็นตัวเดิม · เรียก renderStatusReport() ต่อ กล่องที่ลงชื่อยังเป็นตัวเดิม (srMemo ของการ์ดถูกอัปเดต)', async ({ page }) => {
  await boot(page, [order('a', 'PO-A1', 5000), order('b', 'PO-B2', 5000)], []);
  const d = [await dayOf(page, -2), await dayOf(page, -1)];
  await page.evaluate(([r]) => { state.records = r; }, [[rec('r1', 'a', 'winding', 5, d[0]), rec('r2', 'a', 'winding', 6, d[1]), rec('b1', 'b', 'winding', 7, d[0])]]);
  await openStatus(page);
  await page.evaluate(() => { window.__els = [...document.querySelectorAll('#srList .sr-c, #srList .sr-d')]; });
  await box(page, 0).click(); await page.keyboard.type('ผู้ตรวจ ก'); await page.keyboard.press('Enter');
  const same = () => page.evaluate(() => { const now = [...document.querySelectorAll('#srList .sr-c, #srList .sr-d')]; return now.length === __els.length && now.every((e, i) => e === __els[i]); });
  expect(await same(), 'หลังบันทึก').toBe(true);
  await page.evaluate(() => renderStatusReport()); await srSettle(page);
  expect(await same(), 'วาดต่อแล้วกล่องที่ลงชื่อยังเป็นตัวเดิม').toBe(true);
  expect((await feet(page))[0]).toBe('ok:✓ ผู้ตรวจ ก');
});

test('68 — กดกล่องแถวล่างขณะช่องของกล่องแถวบนเปิดอยู่: บันทึกกล่องแรกและเปิดกล่องใหม่ในการกดครั้งเดียว (เมาส์และจอสัมผัส)', async ({ browser }) => {
  for (const touch of [false, true]) {
    const ctx = await browser.newContext({ hasTouch: touch });
    const page = await ctx.newPage();
    await boot(page, [order('a', 'PO-A1', 5000000)], []);
    const d = [];
    for (let n = -20; n < 0; n++) d.push(await dayOf(page, n));
    await page.evaluate(([r]) => { state.records = r; }, [d.map((x, i) => rec('r' + i, 'a', 'winding', 10 + i, x))]);
    await page.setViewportSize({ width: 819, height: 900 });
    await openStatus(page);
    await box(page, 0).click(); await page.keyboard.type('ผู้ตรวจ ก');
    // กล่องแถวที่สองที่ช่องลงชื่อไม่บัง (ช่องกว้าง 280 ชิดซ้ายใต้กล่องแรก)
    const right = (await page.locator('#srPop').boundingBox()).x + 290;
    const rs = await page.$$eval('#srList .sr-d', ds => ds.map(x => [x.getBoundingClientRect().top, x.getBoundingClientRect().left]));
    const low = rs.findIndex(([t, l]) => t > rs[0][0] + 20 && l > right);
    expect(low, 'ต้องมีกล่องแถวที่สองที่ช่องไม่บัง').toBeGreaterThan(0);
    const b = await box(page, low).boundingBox(), x = b.x + b.width / 2, y = b.y + 12;   // วัดก่อนกด
    if (touch) await page.touchscreen.tap(x, y);
    else {
      await page.mouse.move(x, y); await page.mouse.down();
      await page.waitForTimeout(80);
      expect((await feet(page))[0], 'ระหว่างกดค้าง กล่องแรกยังไม่ถูกแก้ (แถวล่างไม่เลื่อน)').toBe(null);
      await page.mouse.up();
    }
    await expect.poll(() => feet(page).then(f => f[0])).toBe('ok:✓ ผู้ตรวจ ก');
    const p = await popState(page);
    expect([p.open, p.h[0]], touch ? 'จอสัมผัส' : 'เมาส์').toEqual([true, await page.evaluate(x => srDay(x).full, d[low])]);
    expect(await box(page, low).getAttribute('aria-expanded')).toBe('true');
    await ctx.close();
  }
});

test('69 — รอบซิงค์ขณะพิมพ์: ข้อความ โฟกัส เคอร์เซอร์อยู่ครบ ช่องเกาะกล่องเดิม · ยอดเปลี่ยนระหว่างพิมพ์ บันทึกแล้วขึ้นต้องตรวจใหม่ทันที', async ({ page }) => {
  await scene3(page);
  await openStatus(page);
  await box(page, 2).click(); await page.keyboard.type('ผู้ตรวจ กข');
  await page.evaluate(() => document.getElementById('srPopName').setSelectionRange(3, 3));
  await page.evaluate(() => { state.records.find(r => r.id === 'r3').qty = 150; state.records.find(r => r.id === 'r1').qty = 55; renderAll(); });
  await srSettle(page);
  expect(await page.evaluate(() => { const i = document.getElementById('srPopName'); return [document.activeElement === i, i.value, i.selectionStart]; }))
    .toEqual([true, 'ผู้ตรวจ กข', 3]);
  expect(await box(page, 2).getAttribute('aria-expanded')).toBe('true');
  expect((await popState(page)).open).toBe(true);
  await page.keyboard.press('Enter');
  expect((await feet(page))[2]).toBe('re:⚠ ต้องตรวจใหม่140 → 150');
  expect(await page.evaluate(() => state.dayChecks[0].qtyAt), 'ยอดตอนตรวจ = ค่าตอนเปิดช่อง').toBe('140');
});

test('70 — กล่องหายจากรายการขณะพิมพ์: ช่องปิด ไม่บันทึก มีข้อความบอก', async ({ page }) => {
  await scene3(page);
  await openStatus(page);
  await box(page, 0).click(); await page.keyboard.type('ผู้ตรวจ ก');
  await page.evaluate(() => { state.orders[0].status = 'closed'; renderAll(); });
  await srSettle(page);
  expect((await popState(page)).open).toBe(false);
  expect(await toastText(page)).toBe('กล่องที่กำลังลงชื่อไม่อยู่ในรายการแล้ว · ยังไม่ได้บันทึก');
  expect(await page.evaluate(() => state.dayChecks.length)).toBe(0);
});

test('71 — กล่องขวาสุดที่จอ 819: ช่องไม่ล้นขอบ อยู่ในจอ', async ({ page }) => {
  await boot(page, [order('a', 'PO-A1', 5000000)], []);
  const d = [];
  for (let n = -12; n < 0; n++) d.push(await dayOf(page, n));
  await page.evaluate(([r]) => { state.records = r; }, [d.map((x, i) => rec('r' + i, 'a', 'winding', 10, x))]);
  await page.setViewportSize({ width: 819, height: 900 });
  await openStatus(page);
  const xs = await page.$$eval('#srList .sr-d', ds => ds.map(x => x.getBoundingClientRect().right));
  await box(page, xs.indexOf(Math.max(...xs))).click();
  const m = await page.evaluate(() => { const p = document.getElementById('srPop').getBoundingClientRect(), v = document.getElementById('view-status').getBoundingClientRect();
    return { in: p.left >= v.left && p.right <= v.right && p.right <= innerWidth, w: Math.round(p.width), doc: document.documentElement.scrollWidth <= document.documentElement.clientWidth }; });
  expect(m).toEqual({ in: true, w: 280, doc: true });
});

test('80 — กล่องวันนี้ที่เปิดช่อง: กรอบโฟกัสไม่ถูกกรอบวันนี้บัง · แถบสัญลักษณ์มีคำ ตรวจแล้ว และ ต้องตรวจใหม่', async ({ page }) => {
  await boot(page, [order('a', 'PO-A1', 500)], []);
  const t = await dayOf(page, 0);
  await page.evaluate(([r]) => { state.records = r; }, [[rec('r1', 'a', 'winding', 5, t)]]);
  await openStatus(page);
  await page.locator('#srList .sr-d.today').click();
  const s = await page.$eval('#srList .sr-d.today', b => [getComputedStyle(b).outlineStyle, getComputedStyle(b).outlineWidth, getComputedStyle(b).boxShadow]);
  expect(s[0]).not.toBe('none');
  expect(s[1]).toBe('3px');
  expect(s[2]).toContain('2px');
  expect(await page.locator('#view-status .sr-lg li').allInnerTexts()).toEqual(
    ['ผลิตได้', 'คีย์ไว้ว่าผลิต 0', 'ไม่มียอด', 'เกินยอดสั่ง', 'อ่านไม่ได้ / วันที่ผิด', 'วันนี้', '✓\nตรวจแล้ว', 'ต้องตรวจใหม่']);
});

test('ช่องลงชื่อ G3 — PO ชื่อเดิม ชื่อเครื่อง ค่าดิบ และวันที่ผิด แตกช่องไม่ได้', async ({ page }) => {
  const x = n => `"><img src=x onerror="window.__sr6=${n}">`;
  await boot(page, [order('a', x(1), 500)], []);
  const d = await dayOf(page, -1);
  await page.evaluate(([r]) => { state.records = r; }, [[rec('r1', 'a', 'winding', x(2), d), rec('r2', 'a', 'winding', 5, x(3))]]);
  await setChecks(page, [chk('a', 'winding', d, x(4), x(2), { deviceName: x(5) })]);
  await openStatus(page);
  await box(page, 0).click();
  const p = await popState(page);
  expect(p.h[2]).toBe(x(1));
  expect(p.v).toBe(`ยอด "${x(2)}" อ่านเป็นตัวเลขไม่ได้`);
  expect(p.m).toContain('ลงไว้แล้ว: ' + x(4));
  expect(p.m).toContain('เครื่อง ' + x(5));
  await page.keyboard.press('Escape');
  await page.locator('#srList .sr-d.bad').last().click();
  expect((await popState(page)).h[0]).toBe(`วันที่ผิด "${x(3)}"`);
  expect(await page.locator('#view-status img').count()).toBe(0);
  expect(await page.evaluate(() => window.__sr6)).toBeUndefined();
});

test('Tess #164 — ค่าเดาความสูงการ์ดนับแถวชื่อและแถบต้องตรวจใหม่ · หัวการ์ดไม่นับกล่องวันที่ผิดเป็นวัน', async ({ page }) => {
  await boot(page, [order('a', 'PO-A1', 5000000), order('b', 'PO-B2', 5000000)], []);
  const d = [];
  for (let n = -40; n <= 0; n++) d.push(await dayOf(page, n));
  await page.evaluate(([r]) => { state.records = r; }, [d.slice(0, 40).map((x, i) => rec('r' + i, 'a', 'winding', 10, x))
    .concat([rec('b1', 'b', 'winding', 7, d[38]), rec('b2', 'b', 'winding', 8, 'xyz')])]);
  await setChecks(page, d.map((x, i) => chk('a', 'winding', x, 'ผู้ตรวจ ก', i % 9 ? (i < 40 ? '10' : '') : '99'))
    .concat([chk('b', 'winding', 'xyz', 'ผู้ตรวจ ข', '9')]));
  await page.setViewportSize({ width: 819, height: 900 });
  await openStatus(page);
  const m = await page.$eval('#srList .sr-c', c => [parseFloat(c.style.containIntrinsicSize.replace('auto', '')), c.getBoundingClientRect().height]);
  expect(Math.abs(m[0] - m[1]) / m[1], `เดา ${m[0]} จริง ${m[1]}`).toBeLessThan(0.08);
  // ใบ b: กล่องวันที่ผิดต้องตรวจใหม่ — แถบของกล่องยังขึ้น แต่หัวการ์ดนับ "วัน" จึงไม่นับ
  expect((await feet(page, 2)).pop()).toBe('re:⚠ ต้องตรวจใหม่9 → 8');
  expect((await recBadge(page, 2)).disp).toBe('none');
});

test('กดกล่องที่เปิดช่องอยู่ซ้ำ = บันทึกแล้วปิด ไม่เปิดซ้ำ · รอบซิงค์แก้การ์ดที่โฟกัสกล่องอยู่ โฟกัสไม่หลุด (G2)', async ({ page }) => {
  await scene3(page);
  await openStatus(page);
  await box(page, 0).click(); await page.keyboard.type('ผู้ตรวจ ก');
  await box(page, 0).click();
  await expect.poll(() => feet(page).then(f => f[0])).toBe('ok:✓ ผู้ตรวจ ก');
  await page.waitForTimeout(50);
  expect((await popState(page)).open, 'กดกล่องเดิม = ปิด ไม่เปิดซ้ำ').toBe(false);
  expect(await focusIs(page)).toBe('box:0');
  await page.evaluate(() => { state.records.find(r => r.id === 'r3').qty = 999; renderAll(); });
  await srSettle(page);
  expect(await page.locator('#srList .sr-c').first().textContent()).toContain('999');
  expect(await focusIs(page), 'การ์ดถูกวาดใหม่ โฟกัสต้องกลับกล่องเดิม').toBe('box:0');
});

// ── ใบ 5ง: เก็บงานจาก Tess #165 ──────────────────────────────────────────

test('5ง ข้อ 1 — วันเดียวหลายรายการ: กดอีกกล่องของวันเดียวกันขณะช่องเปิด = บันทึกช่องเดิมแล้วเปิดช่องกล่องใหม่ ไม่ปิดเงียบ', async ({ page }) => {
  await boot(page, [order('a', 'PO-A1', 5000)], []);
  const d = [await dayOf(page, -2), await dayOf(page, -1)];
  await page.evaluate(([r]) => { state.records = r; }, [[rec('r1', 'a', 'winding', 50, d[0]), rec('r2', 'a', 'winding', 30, d[0]),
    rec('r3', 'a', 'winding', 10, d[1])]]);
  await openStatus(page);
  expect((await page.$$eval('#srList .sr-d', ds => ds.map(x => x.dataset.d))).slice(0, 2), 'สองกล่องแรกเป็นวันเดียวกัน').toEqual([d[0], d[0]]);
  await box(page, 0).click(); await page.keyboard.type('ผู้ตรวจ ก');
  await box(page, 1).click();
  const st = await popState(page);
  expect(st.open, 'ช่องของกล่องใหม่ต้องเปิด').toBe(true);
  expect(st.name, 'ชื่อที่เพิ่งบันทึกขึ้นในช่องของกล่องใหม่').toBe('ผู้ตรวจ ก');
  expect(await focusIs(page)).toBe('srPopName');
  expect([await box(page, 0).getAttribute('aria-expanded'), await box(page, 1).getAttribute('aria-expanded')]).toEqual(['false', 'true']);
  const [b, p] = [await box(page, 1).boundingBox(), await page.locator('#srPop').boundingBox()];
  expect(Math.abs(p.x - b.x), 'ช่องอยู่ใต้กล่องใหม่').toBeLessThanOrEqual(1);
  await expect.poll(() => feet(page).then(f => f[1])).toBe('ok:✓ ผู้ตรวจ ก');
  const [b2, p2] = [await box(page, 1).boundingBox(), await page.locator('#srPop').boundingBox()];
  expect(p2.y, 'กล่องสูงขึ้นหลังเติม ✓ — ช่องต้องเลื่อนตาม ไม่ทับกล่อง (Tess #166)').toBeGreaterThanOrEqual(b2.y + b2.height);
  const rows = await page.evaluate(() => state.dayChecks.map(r => [r.id, r.checker, r.qtyAt]));
  expect(rows).toEqual([[`a|winding|${d[0]}`, 'ผู้ตรวจ ก', '50 + 30']]);
  expect((await feet(page)).slice(0, 2), 'ชื่ออยู่กล่องสุดท้ายของวัน').toEqual([null, 'ok:✓ ผู้ตรวจ ก']);
  // กดกล่องที่เปิดอยู่ (element เดิม) ซ้ำ = ปิด ไม่เปิดซ้ำ
  await box(page, 1).click();
  await page.waitForTimeout(50);
  expect((await popState(page)).open).toBe(false);
  expect(await focusIs(page)).toBe('box:1');
});

test('5ง ข้อ 2 — Enter ระหว่างตัวช่วยพิมพ์ (IME) ไม่บันทึก ไม่ปิดช่อง · Enter จริงบันทึก', async ({ page }) => {
  await scene3(page);
  await openStatus(page);
  await box(page, 0).click(); await page.keyboard.type('ผู้ตรวจ ก');
  const imeEnter = how => page.evaluate(how => {
    const ev = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, isComposing: how === 'composing' });
    if (how === '229') Object.defineProperty(ev, 'keyCode', { get: () => 229 });
    document.getElementById('srPopName').dispatchEvent(ev);
    return [ev.isComposing, ev.keyCode];
  }, how);
  expect(await imeEnter('composing')).toEqual([true, 0]);
  expect(await imeEnter('229')).toEqual([false, 229]);
  expect((await popState(page)).open, 'ยังพิมพ์ไม่จบ ช่องต้องเปิดอยู่').toBe(true);
  expect(await page.evaluate(() => state.dayChecks.length)).toBe(0);
  await page.keyboard.press('Enter');
  expect((await popState(page)).open).toBe(false);
  expect(await page.evaluate(() => state.dayChecks.map(r => r.checker))).toEqual(['ผู้ตรวจ ก']);
});

test('5ง ข้อ 3 · 6 — ช่องที่เปิดค้างไม่ขึ้นตอนพิมพ์ · แถบสัญลักษณ์บอกว่าอธิบายทั้งสีและป้าย', async ({ page }) => {
  await scene3(page);
  await openStatus(page);
  expect(await page.getAttribute('.sr-lg', 'aria-label')).toBe('ความหมายของสีและป้ายบนกล่องวันที่');
  await box(page, 0).click();
  expect((await popState(page)).open).toBe(true);
  await page.emulateMedia({ media: 'print' });
  expect(await page.$eval('#srPop', e => getComputedStyle(e).display), 'ตอนพิมพ์').toBe('none');
  await page.emulateMedia({ media: 'screen' });
  // จำลองสื่อพิมพ์บนหน้าจริงทำให้ช่องที่โฟกัสอยู่หายจากจอ เบราว์เซอร์ย้ายโฟกัส → ออกจากช่อง (ช่องว่าง) = ปิดไม่บันทึก
  expect(await page.evaluate(() => state.dayChecks.length), 'ช่องว่างไม่เขียน').toBe(0);
});

test('5ง ข้อ 5 — ชื่อยาวเกิน NAME_MAX: ไม่ตัดเงียบ ขึ้นข้อความ ช่องไม่ปิด ไม่เขียน · ย่อแล้วบันทึกได้', async ({ page }) => {
  await scene3(page);
  await openStatus(page);
  await countWrites(page);
  const max = await page.evaluate(() => NAME_MAX);
  expect(await page.$eval('#srPopName', e => e.maxLength), 'maxlength ของช่อง = NAME_MAX').toBe(max);
  await box(page, 0).click();
  // ช่องมี maxlength พิมพ์เกินไม่ได้ — ใส่ค่าตรง (วางข้อความ/สคริปต์อื่น) เพื่อทดสอบด่าน
  const long = 'ก'.repeat(max + 1);
  await page.evaluate(v => { document.getElementById('srPopName').value = v; }, long);
  await page.keyboard.press('Enter');
  expect(await popState(page)).toMatchObject({ open: true, name: long });
  expect(await toastText(page)).toBe(`ชื่อยาวเกิน ${max} ตัวอักษร — ไม่ได้บันทึก`);
  await page.click('#srPopSave');
  expect((await popState(page)).open, 'ปุ่มบันทึกก็ไม่ปิด').toBe(true);
  await box(page, 2).click();
  expect((await popState(page)).open, 'กดกล่องอื่น ช่องเดิมค้างไว้ให้แก้').toBe(true);
  expect([await box(page, 0).getAttribute('aria-expanded'), await box(page, 2).getAttribute('aria-expanded')]).toEqual(['true', 'false']);
  expect(await focusIs(page), 'โฟกัสกลับช่องชื่อ แก้ต่อได้ทันที (Tess #166)').toBe('srPopName');
  expect(await page.evaluate(() => state.dayChecks.length), 'ไม่มีแถวถูกเขียน').toBe(0);
  expect((await writes(page)).save).toBe(0);
  await page.keyboard.press('Escape');
  expect((await popState(page)).open, 'Esc ปิดได้').toBe(false);
  expect(await focusIs(page)).toBe('box:0');
  await box(page, 0).click();
  // ย่อเหลือ NAME_MAX หลังยุบเว้นวรรค → บันทึกเต็มความยาว ไม่ถูกตัด
  const ok = 'ข'.repeat(20) + '   ' + 'ค'.repeat(max - 21);
  await page.locator('#srPopName').focus();
  await page.evaluate(v => { document.getElementById('srPopName').value = v; }, ok);
  await page.keyboard.press('Enter');
  expect((await popState(page)).open).toBe(false);
  expect(await page.evaluate(() => state.dayChecks.map(r => r.checker))).toEqual(['ข'.repeat(20) + ' ' + 'ค'.repeat(max - 21)]);
});

test('Tess #166 — ช่องค้างเพราะชื่อยาวเกิน แล้วสลับแท็บและย่อขยายจอ: ไม่มี error · กลับเข้าแท็บช่องเกาะกล่องเดิม aria-expanded ตรง', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await scene3(page);
  await openStatus(page);
  const long = 'ก'.repeat(await page.evaluate(() => NAME_MAX) + 1);
  await box(page, 0).click();
  await page.evaluate(v => { document.getElementById('srPopName').value = v; }, long);
  await page.keyboard.press('Enter');
  expect((await popState(page)).open).toBe(true);
  await page.click('.tab-btn[data-tab="entry"]');
  await page.setViewportSize({ width: 1000, height: 900 });
  await page.setViewportSize({ width: 1400, height: 1000 });
  await page.waitForTimeout(100);
  expect(errs, 'ย่อขยายจอตอนแท็บซ่อน').toEqual([]);
  await openStatus(page);
  expect(await popState(page)).toMatchObject({ open: true, name: long });
  const exp = await page.$$eval('#srList .sr-d', ds => ds.map(d => d.getAttribute('aria-expanded')));
  expect([exp[0], exp.filter(x => x === 'true').length], 'aria-expanded=true เฉพาะกล่องที่มีช่อง').toEqual(['true', 1]);
  const [b, q] = [await box(page, 0).boundingBox(), await page.locator('#srPop').boundingBox()];
  expect(q.y).toBeGreaterThanOrEqual(b.y + b.height);
  expect(Math.abs(q.x - b.x)).toBeLessThanOrEqual(1);
  expect(await page.evaluate(() => state.dayChecks.length)).toBe(0);
  expect(errs).toEqual([]);
});

test('5ง ข้อ 7 — ลงชื่อระหว่างทยอยวาด: การ์ดที่ยังไม่ถึงคิวไม่ถูกทับด้วยดัชนีเก่า ชื่อไม่หาย', async ({ page }) => {
  await boot(page, ['a', 'b', 'c', 'd'].map((x, i) => order(x, 'PO-' + x.toUpperCase() + (i + 1), 5000)), []);
  const d = await dayOf(page, -1);
  await page.evaluate(([r]) => { state.records = r; }, [['a', 'b', 'c', 'd'].map(x => rec('r' + x, x, 'winding', 10, d))]);
  await openStatus(page);
  expect(await page.locator('#srList .sr-c').count()).toBe(4);
  await box(page, 0, 4).click(); await page.keyboard.type('ผู้ตรวจ ง');
  // นาฬิกาปลอมเดินชุดละการ์ดเดียว แล้วกด Enter กลางรอบวาด (หลังชุดแรก ก่อนถึงการ์ดที่ 4) ในจังหวะเดียวกัน
  const busy = await page.evaluate(() => {
    let t = 0; window.__now = performance.now; performance.now = () => (t += 25);
    renderStatusReport();
    const mid = document.getElementById('srList').getAttribute('aria-busy');
    document.getElementById('srPopName').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    return mid;
  });
  expect(busy, 'กด Enter ตอนรอบวาดยังไม่ครบ').toBe('true');
  await srSettle(page);
  await page.evaluate(() => { performance.now = window.__now; });
  expect((await feet(page, 4))[0], 'ชื่อที่เพิ่งลงต้องยังอยู่หลังรอบวาดจบ').toBe('ok:✓ ผู้ตรวจ ง');
  await redraw(page);
  expect((await feet(page, 4))[0]).toBe('ok:✓ ผู้ตรวจ ง');
});

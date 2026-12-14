// เทสตัวคิดข้อมูลของแท็บ "สถานะการผลิตรายขั้น" (ใบ 1 — ยังไม่มีจอ)
//
// แท็บนี้แทนใบกระดาษ Status Report ที่แยกชีตตามขั้น: แต่ละ PO มีกล่อง "วันที่ / ยอด" เรียงกันทุกวัน
// ใบนี้มีแค่ srRows · srTimeline · srDay จึงเรียกตรงใน page.evaluate (ยังไม่มีปุ่มแท็บให้กด)
// ข้อมูลทุกตัวเป็นของสมมติ (PO-A1 · PN-DEMO-…) · repo เป็น public (F3)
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

/* ขั้นนับแยกตั้งไว้จริง (Dean 7) — ห้าขั้นตั้งต้นเอาชื่อ/สีจากโค้ด ส่วน repair มาจากรายการนี้ */
const PROCS = [
  { id: 'winding', label: 'Winding/Trimming', short: 'Winding' },
  { id: 'repair', label: 'งานซ่อม (นับแยก)', short: 'ซ่อม', standalone: true },
  { id: 'assembly', label: 'Assembly', short: 'Assembly' },
  { id: 'support', label: 'Support', short: 'Support' },
  { id: 'inspection', label: 'Inspection', short: 'Inspection' },
  { id: 'shipping', label: 'ส่งของ (Shipping)', short: 'Shipping' }
];

async function boot(page, orders, records, processes = null) {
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

/** srRows ของขั้นนั้น ย่อเหลือฟิลด์ที่เทสอ่าน · recs/badDates เหลือ [วันที่, ยอด] */
const rowsOf = (page, proc) => page.evaluate(p => srRows(p).map(x => ({
  po: x.o.poNo, tot: x.tot, oq: x.oq, st: x.st, has: x.has, badN: x.badN,
  recs: x.recs.map(r => [r.date, r.qty]), bad: x.badDates.map(r => [r.date, r.qty]),
  dev: x.recs.map(r => r.deviceName)
})), proc);
const rowOf = async (page, proc, po) => (await rowsOf(page, proc)).find(x => x.po === po);
/** srTimeline ของใบหนึ่ง เหลือ [วันที่, ยอดหรือ null] · today มาจากหน้าเว็บ */
const timelineOf = (page, proc, po) => page.evaluate(([p, po]) => {
  const row = srRows(p).find(x => x.o.poNo === po);
  return srTimeline(row, todayISO()).map(b => [b.d, b.r ? b.r.qty : null]);
}, [proc, po]);
/** วันที่ห่างจากวันนี้ของหน้าเว็บ n วัน */
const dayOf = (page, n) => page.evaluate(n => addDaysISO(todayISO(), n), n);

// ── ก. สิ่งที่ตัวคิดคืน ────────────────────────────────────────────

test('ตัวคิดคืนยอดสั่ง ยอดรวม สถานะ และรายการของขั้นที่เลือกครบทุกใบ', async ({ page }) => {
  await boot(page, [order('a', 'PO-A1', 500), order('b', 'PO-B2', 300)], [
    rec('r2', 'a', 'winding', 150, '2026-11-05'),
    rec('r1', 'a', 'winding', 100, '2026-11-04', { deviceName: 'เครื่องหน้าไลน์' }),
    rec('r3', 'a', 'assembly', 999, '2026-11-04'),     // คนละขั้น ต้องไม่ปน
    rec('r4', 'b', 'winding', 300, '2026-11-04')
  ]);
  const before = await page.evaluate(() => JSON.stringify(state));
  const rows = await rowsOf(page, 'winding');
  expect(rows.map(r => r.po)).toEqual(['PO-A1', 'PO-B2']);
  const a = rows[0];
  expect(a).toMatchObject({ tot: 250, oq: 500, st: 'doing', has: true, badN: 0 });
  expect(a.recs, 'เรียงเก่า → ใหม่ · ไม่มีรายการของขั้นอื่น').toEqual([['2026-11-04', 100], ['2026-11-05', 150]]);
  expect(a.dev, 'รายการพกชื่อเครื่องที่คีย์มาด้วย').toEqual(['เครื่องหน้าไลน์', 'เครื่องทดสอบ']);
  expect(rows[1]).toMatchObject({ tot: 300, oq: 300, st: 'done' });
  expect(await page.evaluate(() => JSON.stringify(state)), 'ตัวคิดต้องไม่แตะ state').toBe(before);
});

test('ยอดรวมของขั้นเท่ากับช่องสะสมของหน้าบันทึกยอดรายวันและหน้ายอดรายวันทุกขั้น — ทุกขั้นรวมส่งของและขั้นนับแยก', async ({ page }) => {
  /* Dean 2 — อ่านเลขจากสองหน้านั้นจริง ไม่เทียบกับเลขที่เขียนไว้ในเทส
     ฉาก: ยอดเป็นสตริงตัวเลข '120' · สตริงมีลูกคิด '1,234' (buildCumMap นับเป็น 0) · รายการยกเลิก · ใบยกเลิก */
  const orders = [
    order('a', 'PO-A1', 2000),
    order('n', 4321, 800),                          // poNo เป็น number จริง
    order('v', 'PO-V9', 100, { voided: true })
  ];
  const records = [
    rec('w1', 'a', 'winding', '120', '2026-11-04'),
    rec('w2', 'a', 'winding', '1,234', '2026-11-05'),
    rec('w3', 'a', 'winding', 500, '2026-11-06', { voided: true }),
    rec('w4', 'n', 'winding', 300, '2026-11-04'),
    rec('x1', 'a', 'repair', 7, '2026-11-04'),
    rec('x2', 'n', 'repair', 5, '2026-11-05'),
    rec('s1', 'a', 'shipping', 40, '2026-11-07'),
    rec('s2', 'n', 'shipping', 0, '2026-11-07', { note: 'จากใบส่งสินค้า' }),
    rec('i1', 'n', 'inspection', 60, '2026-11-06'),
    rec('v1', 'v', 'winding', 50, '2026-11-04')
  ];
  await boot(page, orders, records, PROCS);
  const procs = await page.evaluate(() => PROCESSES.slice());
  expect(procs, 'ฉากต้องมีขั้นนับแยกและขั้นส่งของจริง').toEqual(expect.arrayContaining(['repair', 'shipping']));

  const model = {};
  for (const p of procs) {
    model[p] = await page.evaluate(p => srRows(p).map(x => [String(x.o.poNo), numFmt(x.tot)]), p);
    expect(model[p].map(x => x[0]), `${p}: ใบยกเลิกต้องไม่อยู่ในรายการ`).toEqual(['4321', 'PO-A1']);
  }
  expect(model.winding).toEqual([['4321', '300'], ['PO-A1', '120']]);

  // ช่องสะสมเป็นคอลัมน์ที่ 7 ของทั้งสองหน้า · หน้าคีย์ยอดอ่านที่ span.cum เพราะช่องนั้นมีป้าย ⚠ ต่อท้ายได้
  const cumOn = async (tbl, po, inner = null) => {
    const td = page.locator(`${tbl} tbody tr`, { hasText: po }).locator('td').nth(6);
    return (await (inner ? td.locator(inner) : td).innerText()).trim();
  };
  await page.click('.tab-btn[data-tab="entry"]');
  for (const p of procs) {
    await page.click(`#procBtn-${p}`);
    await page.waitForTimeout(150);
    for (const [po, tot] of model[p]) expect(await cumOn('#entryTable', po, '.cum'), `หน้าคีย์ยอด ${p} ${po}`).toBe(tot);
  }
  await page.click('.tab-btn[data-tab="daily"]');
  await page.check('#dayShowAll');
  for (const p of procs) {
    await page.locator(`#dayProcBtns button[data-proc="${p}"]`).click();
    await page.waitForTimeout(150);
    for (const [po, tot] of model[p]) expect(await cumOn('#dayTable', po), `หน้ายอดรายวันทุกขั้น ${p} ${po}`).toBe(tot);
  }
});

test('A1 — รายการที่ยกเลิกไม่เป็นกล่องและไม่นับ · ใบที่ยกเลิกไม่อยู่ในรายการแม้มีรายการค้าง', async ({ page }) => {
  await boot(page, [order('a', 'PO-A1', 500), order('v', 'PO-V9', 500, { voided: true })], [
    rec('r1', 'a', 'winding', 100, '2026-11-04'),
    rec('r2', 'a', 'winding', 400, '2026-11-05', { voided: true }),
    rec('r3', 'v', 'winding', 200, '2026-11-04')
  ]);
  const rows = await rowsOf(page, 'winding');
  expect(rows.map(r => r.po)).toEqual(['PO-A1']);
  expect(rows[0].tot).toBe(100);
  expect(rows[0].recs).toEqual([['2026-11-04', 100]]);
  expect(rows[0].st, 'รายการที่ยกเลิกไม่ทำให้ครบแล้ว').toBe('doing');
});

test('ใบที่กดปิดแล้วไม่อยู่ในรายการ', async ({ page }) => {
  await boot(page, [order('a', 'PO-A1', 500), order('c', 'PO-C3', 500, { status: 'closed' })], [
    rec('r1', 'c', 'winding', 100, '2026-11-04')
  ]);
  expect((await rowsOf(page, 'winding')).map(r => r.po)).toEqual(['PO-A1']);
});

test('ยอด 0 เป็นกล่อง ยอดติดลบและค่าที่อ่านไม่ได้ไม่หายเงียบ · ยอดว่างไม่นับเป็นรายการ', async ({ page }) => {
  await boot(page, [order('a', 'PO-A1', 500), order('e', 'PO-E5', 500)], [
    rec('r3', 'a', 'winding', 'abc', '2026-11-06'),
    rec('r1', 'a', 'winding', 0, '2026-11-04', { note: 'รองาน' }),
    rec('r2', 'a', 'winding', -5, '2026-11-05'),
    rec('r4', 'a', 'winding', '', '2026-11-07'),
    rec('r5', 'a', 'winding', null, '2026-11-08'),
    rec('r6', 'e', 'winding', '', '2026-11-04'),
    rec('r7', 'e', 'winding', null, '2026-11-05')
  ]);
  const a = await rowOf(page, 'winding', 'PO-A1');
  expect(a.recs).toEqual([['2026-11-04', 0], ['2026-11-05', -5], ['2026-11-06', 'abc']]);
  expect(a.badN, 'ค่าที่อ่านเป็นตัวเลขไม่ได้ต้องถูกนับไว้บอก "ไม่รวม N วัน"').toBe(1);
  expect(a.tot, 'ยอดรวมตาม buildCumMap: 0 + (−5) + abc→0').toBe(-5);
  const e = await rowOf(page, 'winding', 'PO-E5');
  expect(e, 'ใบที่มีแต่ยอดว่างยังอยู่ในรายการ').toBeTruthy();
  expect(e.recs).toEqual([]);
  expect(e.has, 'ยอดว่างไม่นับเป็นรายการ → การ์ดขึ้น "—" ไม่ใช่ 0').toBe(false);
  expect(e.st).toBe('none');
});

test('สามสถานะไม่ซ้อนกัน — เท่ายอดสั่งพอดีและเกินอยู่ในครบแล้ว · ยอดรวม 0 คือยังไม่เริ่ม', async ({ page }) => {
  await boot(page, [
    order('n0', 'PO-N0', 100), order('z0', 'PO-Z0', 100), order('d1', 'PO-D1', 100),
    order('e1', 'PO-E1', 100), order('o1', 'PO-O1', 100), order('m1', 'PO-M1', 100)
  ], [
    rec('r1', 'z0', 'winding', 0, '2026-11-04'),
    rec('r2', 'd1', 'winding', 40, '2026-11-04'),
    rec('r3', 'e1', 'winding', 100, '2026-11-04'),
    rec('r4', 'o1', 'winding', 130, '2026-11-04'),
    rec('r5', 'm1', 'winding', -10, '2026-11-04')
  ]);
  const rows = await rowsOf(page, 'winding');
  const st = Object.fromEntries(rows.map(r => [r.po, r.st]));
  expect(st).toEqual({
    'PO-N0': 'none', 'PO-Z0': 'none', 'PO-D1': 'doing',
    'PO-E1': 'done', 'PO-O1': 'done', 'PO-M1': 'none'
  });
  const n = s => rows.filter(r => r.st === s).length;
  expect(n('none') + n('doing') + n('done'), 'ทุกใบอยู่สถานะเดียว').toBe(rows.length);
});

test('ยอดสั่งอ่านเป็นเลขไม่ได้ ไม่มีทางครบแล้ว และไม่มี NaN', async ({ page }) => {
  await boot(page, [order('a', 'PO-A1', '1,500'), order('b', 'PO-B2', ''), order('c', 'PO-C3', '900')], [
    rec('r1', 'a', 'winding', 2000, '2026-11-04'),
    rec('r2', 'b', 'winding', 10, '2026-11-04'),
    rec('r3', 'c', 'winding', 900, '2026-11-04')
  ]);
  const rows = await rowsOf(page, 'winding');
  const by = Object.fromEntries(rows.map(r => [r.po, r]));
  expect(by['PO-A1']).toMatchObject({ oq: null, st: 'doing', tot: 2000 });
  expect(by['PO-B2']).toMatchObject({ oq: null, st: 'doing', tot: 10 });
  expect(by['PO-C3'], 'สตริงตัวเลขล้วนยังอ่านได้').toMatchObject({ oq: 900, st: 'done' });
  for (const r of rows) {
    expect(Number.isNaN(r.tot), `${r.po} ยอดรวม`).toBe(false);
    expect(Number.isNaN(r.oq), `${r.po} ยอดสั่ง`).toBe(false);
  }
});

test('เรียงสัปดาห์ → วันที่สั่ง → PO ไม่ตามลำดับที่เก็บ — PO ที่เป็น number เรียงได้', async ({ page }) => {
  /* ใบ PO-B2 · 4321 · PO-A1 สัปดาห์และวันที่สั่งเท่ากัน ตัวเรียงจึงต้องไปถึงชั้นเลข PO
     ⚠️ 4321 เป็น number จริง — สตริง '4321' มี localeCompare อยู่แล้ว ด่าน cmpText จะไม่ถูกพิสูจน์ */
  await boot(page, [
    order('b', 'PO-B2', 100),
    order('w2', 'PO-W2', 100, { week: 'WK 02' }),
    order('n', 4321, 100),
    order('late', 'PO-L1', 100, { orderDate: '2026-11-03' }),
    order('a', 'PO-A1', 100)
  ], []);
  expect((await rowsOf(page, 'winding')).map(r => r.po)).toEqual([4321, 'PO-A1', 'PO-B2', 'PO-L1', 'PO-W2']);
});

// ── ข. เส้นเวลาของการ์ด ────────────────────────────────────────────

test('กล่องเรียงเก่า → ใหม่ ทุกวันไม่ข้ามอาทิตย์และไม่รวบ', async ({ page }) => {
  // 4 ธ.ค. 2569 เป็นวันศุกร์ · เว้น 5 วัน (ส. อา. จ. อ. พ.) แล้วคีย์อีกทีวันพฤหัส 10 ธ.ค.
  await boot(page, [order('a', 'PO-A1', 300)], [
    rec('r2', 'a', 'winding', 200, '2026-12-10'),
    rec('r1', 'a', 'winding', 100, '2026-12-04')
  ]);
  expect(await timelineOf(page, 'winding', 'PO-A1')).toEqual([
    ['2026-12-04', 100], ['2026-12-05', null], ['2026-12-06', null], ['2026-12-07', null],
    ['2026-12-08', null], ['2026-12-09', null], ['2026-12-10', 200]
  ]);
  const heads = await page.evaluate(() => ['2026-12-05', '2026-12-06'].map(d => srDay(d).head));
  expect(heads, 'วันอาทิตย์เป็นกล่องของตัวเอง').toEqual(['ส. 05/12', 'อา. 06/12']);
});

test('ยังไม่ครบจบที่วันนี้ · ครบแล้วจบที่วันสุดท้ายที่คีย์ · รายการลงวันหน้าเป็นวันที่ผิด เส้นเวลายังจบที่วันนี้ (ข้อตกลง 26)', async ({ page }) => {
  await boot(page, [], []);
  const [m5, m3, m1, today, p2] = await Promise.all([-5, -3, -1, 0, 2].map(n => dayOf(page, n)));
  await page.evaluate(([m5, m3, m1, p2]) => {
    const o = (id, q) => ({ id, week: 'WK 01', poNo: id, pn: 'PN-DEMO-1', subName: 'TUE-U', orderQty: q,
      orderDate: '2026-11-02', status: 'active' });
    const r = (id, orderId, qty, date) => ({ id, orderId, process: 'winding', qty, date, voided: false });
    state.orders = [o('PO-D1', 500), o('PO-E1', 100), o('PO-F1', 500)];
    state.records = [r('r1', 'PO-D1', 10, m3), r('r2', 'PO-E1', 60, m5), r('r3', 'PO-E1', 40, m3),
      r('r4', 'PO-F1', 10, m1), r('r5', 'PO-F1', 10, p2)];
  }, [m5, m3, m1, p2]);
  const last = async po => (await timelineOf(page, 'winding', po)).slice(-1)[0][0];
  expect(await last('PO-D1'), 'กำลังทำ → วิ่งถึงวันนี้').toBe(today);
  expect((await timelineOf(page, 'winding', 'PO-D1')).length).toBe(4);
  expect(await last('PO-E1'), 'ครบแล้ว → จบวันสุดท้ายที่คีย์').toBe(m3);
  // ข้อตกลง 26 (14 ธ.ค. 2569): หลังวันนี้ = วันที่ผิด ต่อท้ายการ์ด ไม่ยืดเส้นเวลา (เดิมจบที่วันนั้น)
  expect(await last('PO-F1'), 'รายการลงวันหน้าไม่ยืดเส้นเวลา').toBe(today);
  expect(await page.evaluate(() => srRows('winding').find(x => x.o.poNo === 'PO-F1').badDates.map(r => r.id))).toEqual(['r5']);
});

test('วันแรกนับรายการยอด 0 ด้วย · ใบไม่มีรายการไม่มีกล่อง', async ({ page }) => {
  await boot(page, [], []);
  const [m5, m2] = await Promise.all([-5, -2].map(n => dayOf(page, n)));
  await page.evaluate(([m5, m2]) => {
    const o = id => ({ id, week: 'WK 01', poNo: id, pn: 'PN-DEMO-1', subName: 'TUE-U', orderQty: 500,
      orderDate: '2026-11-02', status: 'active' });
    state.orders = [o('PO-A1'), o('PO-Z9')];
    state.records = [
      { id: 'r2', orderId: 'PO-A1', process: 'winding', qty: 10, date: m2, voided: false },
      { id: 'r1', orderId: 'PO-A1', process: 'winding', qty: 0, date: m5, note: 'รองาน', voided: false }
    ];
  }, [m5, m2]);
  const tl = await timelineOf(page, 'winding', 'PO-A1');
  expect(tl[0], 'กล่องแรกคือวันที่คีย์ 0').toEqual([m5, 0]);
  expect(tl.length).toBe(6);
  expect(await timelineOf(page, 'winding', 'PO-Z9')).toEqual([]);
  expect((await rowOf(page, 'winding', 'PO-Z9')).has).toBe(false);
});

test.describe('เขตเวลาห่างจากไทย', () => {
  test.use({ timezoneId: 'America/Los_Angeles' });
  test('หัวกล่องบอกวันในสัปดาห์ถูก ไม่เลื่อนตามเขตเวลา', async ({ page }) => {
    await boot(page, [], []);
    const days = await page.evaluate(() => ['2026-12-11', '2026-12-13', '2026-12-14', '2027-01-01']
      .map(d => [srDay(d).head, srDay(d).full, srDay(d).next]));
    expect(days).toEqual([
      ['ศ. 11/12', 'ศ. 11/12/2026', '2026-12-12'],
      ['อา. 13/12', 'อา. 13/12/2026', '2026-12-14'],
      ['จ. 14/12', 'จ. 14/12/2026', '2026-12-15'],
      ['ศ. 01/01', 'ศ. 01/01/2027', '2027-01-02']
    ]);
  });
});

test('วันที่ผิดรูปหรือปี 1901 ไม่ทำให้เส้นเวลายาวหลายหมื่นวัน และยังโชว์ไม่หายเงียบ', async ({ page }) => {
  await boot(page, [order('a', 'PO-A1', 100)], [      // ครบแล้ว → จบวันสุดท้าย เส้นเวลาไม่ยาวขึ้นตามวันที่รันเทส
    rec('r1', 'a', 'winding', 100, '2026-11-04'),
    rec('r2', 'a', 'winding', 7, '1901-03-04'),
    rec('r3', 'a', 'winding', 8, 'abc'),
    rec('r4', 'a', 'winding', 9, '2026-02-30'),        // รูปถูกแต่ไม่มีวันนี้จริง
    rec('r5', 'a', 'winding', 3, '2026-11-05')
  ]);
  const a = await rowOf(page, 'winding', 'PO-A1');
  expect(a.recs).toEqual([['2026-11-04', 100], ['2026-11-05', 3]]);
  expect(a.bad.map(x => x[0]).sort()).toEqual(['1901-03-04', '2026-02-30', 'abc']);
  expect(a.tot, 'ยอดของวันที่ผิดยังถูกนับตาม buildCumMap').toBe(127);
  const tl = await timelineOf(page, 'winding', 'PO-A1');
  expect(tl.length).toBeLessThan(100);
  expect(tl[0][0]).toBe('2026-11-04');
});

test('ขั้นนับแยกใช้ยอดของขั้นตัวเองเท่านั้น และตัดสินสถานะแบบเดียวกับขั้นปกติ', async ({ page }) => {
  await boot(page, [order('a', 'PO-A1', 100), order('b', 'PO-B2', 100)], [
    rec('r1', 'a', 'repair', 30, '2026-11-04'),
    rec('r2', 'a', 'winding', 100, '2026-11-04'),
    rec('r3', 'b', 'repair', 120, '2026-11-04')
  ], PROCS);
  expect(await page.evaluate(() => PROCESS_BY_ID.repair.standalone), 'ฉากต้องมีขั้นนับแยกจริง').toBe(true);
  const repair = await rowsOf(page, 'repair');
  expect(repair.find(r => r.po === 'PO-A1')).toMatchObject({ tot: 30, st: 'doing', recs: [['2026-11-04', 30]] });
  expect(repair.find(r => r.po === 'PO-B2')).toMatchObject({ tot: 120, st: 'done' });
  const winding = await rowsOf(page, 'winding');
  expect(winding.find(r => r.po === 'PO-A1')).toMatchObject({ tot: 100, st: 'done' });
  expect(winding.find(r => r.po === 'PO-B2'), 'ยอดของงานซ่อมต้องไม่ไหลเข้าสายหลัก').toMatchObject({ tot: 0, st: 'none' });
});

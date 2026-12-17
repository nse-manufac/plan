// เทสสีของช่อง Aging — ต้องเทียบกับกำหนดของ "ขั้นที่หน้านั้นเลือกดู" ไม่ใช่กำหนดส่ง
//
// เจ้าของสั่ง 3 ธ.ค. 2569 · ของเดิม `agingCell()` ยึด `deadlineOffsets.shipping` ตัวเดียว
// ทุกหน้าทุกแท็บ · ค่าตั้งต้น winding 10 · shipping 28 จึงมีช่วง 18 วันที่ใบเลยกำหนด
// ขั้นต้นน้ำมาแล้วแต่ช่องยังเขียว ซึ่งเป็นช่องว่างที่ CLAUDE.md จดไว้ตั้งแต่ 14 พ.ย. 2569
//
// เจ้าของสั่งต่อเมื่อ 4 ธ.ค. 2569 ว่า **"ทำครบแล้ว" ห้ามทาเขียว** เพราะเขียวจะแปลได้สองอย่าง
// ในคอลัมน์เดียว — "ยังไม่เลยกำหนด" กับ "ขั้นนี้ปิดยอดแล้ว" · ตอนนี้เขียวมีความหมายเดียว
//
// ⚠️ ทุกข้อในไฟล์นี้พิสูจน์แล้วว่าแดงถ้าถอดการแก้ออก · อย่าแก้ฉากให้ "ง่ายขึ้น"
//    โดยไม่รันทั้งสองทิศซ้ำ

const { test, expect } = require('@playwright/test');
const { waitReady, showDoneEntryRows } = require('./app-state');

const APP = '/production_plan_tracker.html';
const K_STATE = 'tue_order_tracker_v1';
const PN = '9000000002';

/** วันที่ย้อนหลัง n วันตามเวลาเครื่อง — แอปนับอายุงานถึง "วันนี้" ตามเวลาเครื่องเหมือนกัน */
const daysAgo = n => {
  const d = new Date(); d.setDate(d.getDate() - n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const order = (poNo, qty, orderDate) => ({
  id: poNo, week: 'WK 34', poNo, pn: PN, subName: 'TUE-U', orderQty: qty,
  orderDate, status: 'active',
  importedAt: '2026-08-01T00:00:00.000Z', updatedAt: '2026-08-01T00:00:00.000Z', _dirty: false
});
const rec = (id, orderId, process, qty) => {
  const date = daysAgo(1);
  return {
    id, date, orderId, process, qty, note: '', deviceName: 't',
    createdAt: date + 'T00:00:00.000Z', updatedAt: date + 'T00:00:00.000Z',
    voided: false, _dirty: false
  };
};

async function boot(page, orders, records, extra = {}) {
  await page.setViewportSize({ width: 1400, height: 1000 });
  await page.addInitScript(([k, o, r, ex]) => localStorage.setItem(k, JSON.stringify(Object.assign({
    version: 1, deviceName: 't',
    // support เป็น null ตามค่าตั้งต้นของแอป — เป็นฉากของข้อ "ขั้นที่ยังไม่ตั้งจำนวนวัน"
    deadlineOffsets: { winding: 10, assembly: 17, support: null, inspection: 24, shipping: 28 },
    chartPref: { mode: '14', from: '', to: '', hidden: [] },
    orders: o, records: r, deliveryNotes: [], deltaWip: [], importHistory: []
  }, ex))), [K_STATE, orders, records, extra]);
  await page.goto(APP);
  await waitReady(page);
}

async function openEntry(page, orders, records = []) {
  await boot(page, orders, records);
  await page.click('.tab-btn[data-tab="entry"]');
  await page.waitForTimeout(250);
}
/** หน้ายอดรายวันทุกขั้น · ติ๊ก "แสดงทุกใบ" เพราะฉากพวกนี้ไม่มียอดของวันนี้ให้คีย์
 *  (ตั้งต้นหน้านั้นโชว์เฉพาะใบที่วันนั้นผลิตได้จริง — 18 พ.ย. 2569) */
async function openDaily(page, orders, records = []) {
  await boot(page, orders, records);
  await page.click('.tab-btn[data-tab="daily"]');
  await page.locator('#dayShowAll').setChecked(true);
  await page.waitForTimeout(250);
}

const COL_ENTRY = 5, COL_DAY = 9;
const entryAging = (page, po) =>
  page.locator('#entryTable tbody tr', { hasText: po }).locator('td').nth(COL_ENTRY);
const dayAging = (page, po) =>
  page.locator('#dayTable tbody tr', { hasText: po }).locator('td').nth(COL_DAY);
const cls = cell => cell.locator('.badge').getAttribute('class');
/* ⚠️ ปุ่มขั้นของหน้ายอดรายวันอ้างด้วยลำดับ ไม่ใช่ชื่อ — ชื่อขั้นเปลี่ยนได้จากแผงจัดการขั้น (A3) */
const dayPick = async (page, i) => {
  await page.locator('#dayProcBtns button').nth(i).click();
  await page.waitForTimeout(250);
};

test('หน้าคีย์ยอด — สีเทียบกับกำหนดของขั้นที่เลือกอยู่ ไม่ใช่กำหนดส่ง', async ({ page }) => {
  /* ใบอายุ 15 วัน · winding 10 วัน = เลยมาแล้ว 5 วัน · shipping 28 วัน = ยังเหลืออีก 13 วัน
     ของเดิมยึด 28 ตัวเดียว ใบนี้จึงเขียวทั้งสองแท็บ — คือกลางช่วง 18 วันที่ไม่มีอะไรฟ้องเลย
     🚨 ต้องวัด "เลขไม่ขยับ" คู่ไปด้วย เพราะเลขคืออายุงานของใบ ไม่ใช่ของขั้น
        ถ้าวันหนึ่งมีใครเปลี่ยนฐานของ "เลข" ตามไปด้วย สองหน้าจะขึ้นเลขไม่ตรงกันทันที */
  await openEntry(page, [order('PO-1', 1000, daysAgo(15))]);
  expect((await entryAging(page, 'PO-1').innerText()).trim()).toBe('15');
  expect(await cls(entryAging(page, 'PO-1')), 'แท็บ winding (10 วัน) ต้องแดง').toContain('red');

  await page.click('#procBtn-shipping');
  await page.waitForTimeout(250);
  expect((await entryAging(page, 'PO-1').innerText()).trim(), 'เลขอายุงานต้องเท่าเดิม').toBe('15');
  expect(await cls(entryAging(page, 'PO-1')), 'แท็บส่งของ (28 วัน) ยังเหลือ 13 วัน ต้องเขียว')
    .toContain('green');
});

test('ขั้นที่ทำครบแล้วแต่เลยกำหนด ต้องยังแดง — "ทำครบ" ไม่ทาเขียว', async ({ page }) => {
  /* 🚨 เจ้าของสั่ง 4 ธ.ค. 2569 หลังเปิดจอจริง: *"ทำครบแล้ว aging เปลี่ยนเป็นสีเขียว
     ทั้ง ๆ ที่วันเกินไปแล้ว ... ความหมายมันไปซ้อนกับว่ายังไม่เลยกำหนด"*
     เขียวจึงเหลือความหมายเดียว = ยังไม่เลยกำหนดของขั้นที่เลือกดู
     ⚠️ ฉากต้องมีใบที่ "ทำครบเหมือนกันแต่ยังไม่เลยกำหนด" คู่ไปด้วย ไม่งั้นการถอดสีทั้งฟังก์ชัน
        ก็ทำให้ข้อนี้เขียวได้เหมือนกัน · สองใบอยู่ในแท็บเดียวกัน จึงต่างกันที่วันอย่างเดียวจริง ๆ */
  await openEntry(page,
    [order('PO-LATE', 1000, daysAgo(40)), order('PO-NEW', 1000, daysAgo(2))],
    [rec('r1', 'PO-LATE', 'winding', 1000), rec('r2', 'PO-NEW', 'winding', 1000)]);
  await showDoneEntryRows(page);   // สองใบพันครบแล้ว — ช่องซ่อนที่เสร็จติ๊กไว้ตั้งต้น
  expect(await cls(entryAging(page, 'PO-LATE')), 'พันครบแล้วก็จริง แต่เลยกำหนด winding 10 วันมานาน')
    .toContain('red');
  expect(await cls(entryAging(page, 'PO-NEW')), 'พันครบเหมือนกัน และยังไม่เลยกำหนด')
    .toContain('green');
});

test('ใบที่ส่งของครบแล้ว ก็ยังแดงถ้าขั้นที่ดูอยู่เลยกำหนด', async ({ page }) => {
  /* 🚨 กฎเดิม (issue #41) ให้ `st.code === 'done'` ทาเขียวทับทุกอย่าง — เจ้าของสั่งถอด 4 ธ.ค. 2569
     ด้วยเหตุผลเดียวกับข้อข้างบน · นี่คือฉากที่เขาเจอเองบนแท็บ Inspection: แถวหนึ่งเขียว
     ท่ามกลางแถวที่อายุงานเท่ากันทั้งคอลัมน์ เพราะใบนั้นส่งของครบแล้ว
     ⚠️ สถานะของใบยังเป็น "ส่งของครบแล้ว" เหมือนเดิม — ที่เปลี่ยนคือสี ไม่ใช่สถานะ
        (คู่ที่วัดว่าสองอย่างนี้อยู่ด้วยกันได้ อยู่ที่ `daily-all-stages.spec.js`) */
  await openEntry(page, [order('PO-1', 1000, daysAgo(60))], [rec('r1', 'PO-1', 'shipping', 1000)]);
  await page.click('#procBtn-assembly');
  await page.waitForTimeout(250);
  expect(await cls(entryAging(page, 'PO-1')), 'ส่งครบแล้วก็จริง แต่ assembly เลยกำหนด 17 วันมา 43 วัน')
    .toContain('red');
});

test('A4 — ขั้นที่ยังไม่ตั้งจำนวนวัน ต้องเป็นเลขเปล่า ห้ามเดาเป็น 0', async ({ page }) => {
  /* support เป็น null ตามค่าตั้งต้น · เดาเป็น 0 แล้วทุกใบจะแดงทันทีบนแท็บนั้น (A4)
     นี่คือผลพ่วงที่เจ้าของรับไว้ตอนสั่งเปลี่ยน: ขั้นที่ยังไม่กรอกจำนวนวันจะไม่มีสี
     จนกว่าจะไปกรอกที่หน้าข้อมูล & แชร์ · มีคำกำกับบนจอและใน title ของหัวคอลัมน์แล้ว */
  await openEntry(page, [order('PO-1', 1000, daysAgo(40))]);
  await page.click('#procBtn-support');
  await page.waitForTimeout(250);
  const cell = entryAging(page, 'PO-1');
  expect((await cell.innerText()).trim(), 'เลขอายุงานต้องยังอ่านได้').toBe('40');
  expect(await cell.locator('.badge').count(), 'ขั้นที่ไม่มีกำหนด ห้ามมีป้ายสี').toBe(0);
});

test('หน้ายอดรายวันทุกขั้น — สีตามขั้นที่กดดู ไม่ใช่กำหนดส่ง', async ({ page }) => {
  /* หน้านี้เป็นหน้าที่คนอ่านตัวจริงใช้ · ปุ่มขั้นบอกอยู่แล้วว่ากำลังดูขั้นไหน
     ⚠️ ต้องวัดทั้งสองแท็บในใบเดียวกัน ไม่ใช่แท็บเดียว — ใบอายุ 20 วันแดงบนแท็บ winding (10)
        และเขียวบนแท็บส่งของ (เหลือ 8 วัน) · ของเดิมเขียวทั้งสองแท็บ */
  await openDaily(page, [order('PO-1', 1000, daysAgo(20))]);
  expect((await dayAging(page, 'PO-1').innerText()).trim()).toBe('20');
  expect(await cls(dayAging(page, 'PO-1')), 'winding 10 วัน → เลยมาแล้ว').toContain('red');

  await dayPick(page, 4);
  expect((await dayAging(page, 'PO-1').innerText()).trim(), 'เลขอายุงานต้องเท่าเดิม').toBe('20');
  expect(await cls(dayAging(page, 'PO-1')), 'ส่งของ 28 วัน → เหลือ 8 วัน').toContain('green');
});

test('สองหน้าให้เลขเดียวกันเสมอ แม้เลือกดูคนละขั้นจนสีไม่ตรงกัน', async ({ page }) => {
  /* 🔒 ผลพ่วงที่เจ้าของรับไว้ 3 ธ.ค. 2569 — ใบเดียวกันขึ้น "คนละสี" ได้ในสองหน้า
     ถ้าสองหน้าเลือกดูคนละขั้น · กฎเมื่อ 14 พ.ย. 2569 เขียนกันเรื่องนี้ไว้ และถูกแทนแล้ว
     🚨 แต่ **เลขต้องเท่ากันเสมอ** เพราะมันคืออายุงานของใบ ไม่ใช่ของขั้น
        (ข้อนี้คู่กับข้อ "ทุกหน้าต้องคิดจาก agingCell() ตัวเดียว" ใน entry-ui.spec.js) */
  const orders = [order('PO-1', 1000, daysAgo(15))];
  await openEntry(page, orders);
  const onEntry = (await entryAging(page, 'PO-1').innerText()).trim();
  const entryCls = await cls(entryAging(page, 'PO-1'));

  await page.click('.tab-btn[data-tab="daily"]');
  await page.locator('#dayShowAll').setChecked(true);
  await page.waitForTimeout(250);
  await dayPick(page, 4);                           // หน้านี้ดูขั้นส่งของ ส่วนหน้าคีย์ยอดยังอยู่ที่ winding
  expect((await dayAging(page, 'PO-1').innerText()).trim(), 'เลขต้องเท่ากันทั้งสองหน้า').toBe(onEntry);
  expect(entryCls, 'หน้าคีย์ยอดอยู่แท็บ winding').toContain('red');
  expect(await cls(dayAging(page, 'PO-1')), 'หน้ายอดรายวันอยู่แท็บส่งของ').toContain('green');
});

test('A3 — ขั้นนับแยกที่มีคนกรอกจำนวนวันไว้ ต้องเป็นเลขเปล่า ไม่ระบายสี', async ({ page }) => {
  /* 🚨 ผู้ตรวจ #147 จับได้ — `deadlineOffsets[process]` ไม่ยกเว้นขั้นนับแยก และแผงตั้งค่า
     วาดช่องจำนวนวันให้ขั้นนับแยกด้วย (เจ้าของสั่งเผื่อไว้ 20 ก.ย. 2026) ค่านั้นยังลงคอลัมน์
     deadline ของรายงาน Excel = มีเหตุให้คนกรอกจริง · กรอกแล้วแท็บนั้นจะแดงทุกใบตลอดไป
     เพราะยอดขั้นนับแยกไม่มีทางถึง `orderQty` (A3 · A5)
     ⚠️ ต้องตั้ง offset ของขั้นนับแยกไว้จริง — ค่าตั้งต้นเป็น null แล้วข้อนี้เขียวเองโดยไม่ได้ตรวจอะไร
     ⚠️ และต้องวัดแท็บในสายคู่ไปด้วย ไม่งั้นการถอดสีทั้งฟังก์ชันก็เขียวเหมือนกัน */
  const PROCS = [
    { id: 'winding', label: 'Winding/Trimming', short: 'Winding' },
    { id: 'repair', label: 'งานซ่อม (นับแยก)', short: 'ซ่อม', standalone: true },
    { id: 'assembly', label: 'Assembly', short: 'Assembly' },
    { id: 'support', label: 'Support', short: 'Support' },
    { id: 'inspection', label: 'Inspection', short: 'Inspection' },
    { id: 'shipping', label: 'ส่งของ (Shipping)', short: 'Shipping' }
  ];
  await boot(page, [order('PO-1', 1000, daysAgo(8))], [], {
    processes: PROCS,
    deadlineOffsets: { winding: 10, assembly: 17, support: null, inspection: 24, shipping: 28, repair: 5 }
  });
  await page.click('.tab-btn[data-tab="entry"]');
  await page.waitForTimeout(250);

  const cell = entryAging(page, 'PO-1');
  expect((await cell.innerText()).trim(), 'แท็บในสาย — เลขอายุงาน').toBe('8');
  expect(await cls(cell), 'winding 10 วัน เหลือ 2 วัน ต้องเหลือง').toContain('amber');

  await page.click('#procBtn-repair');
  await page.waitForTimeout(250);
  expect((await cell.innerText()).trim(), 'เลขต้องเท่าเดิม').toBe('8');
  expect(await cell.locator('.badge').count(),
    'ขั้นนับแยกต้องไม่มีป้ายสีเลย — ไม่ใช่แดงเพราะอายุงานเกิน 5 วัน').toBe(0);
});

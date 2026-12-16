// เทสหน้าตาของหน้าบันทึกยอดผลิตประจำวัน
//
// 9 ก.ย. 2026 (#80) เจ้าของขอ — ยุบสะสม/คงเหลือเป็นแถบใต้ Order Qty · คุมความกว้าง 900px · ตัวใหญ่อ่านง่าย
// 12 ก.ย. 2026 เจ้าของสั่งใหม่ — แยกสะสม/คงเหลือกลับเป็นคอลัมน์ของตัวเอง · เพิ่มคอลัมน์ Aging · ตารางเต็มกรอบ
// ตัวใหญ่อ่านง่ายยังคงไว้
//
// ⚠️ ตัวใหญ่ต้องอยู่แค่หน้านี้ · หน้าใบส่งสินค้ามี 16 คอลัมน์และเพิ่งแก้เรื่องล้นจอบนมือถือ
//    ไปเมื่อ 4 ก.ย. 2026 — มีเทสคุมไว้ข้างล่างว่าตัวอักษรต้องไม่รั่วไปหน้านั้น

const { test, expect } = require('@playwright/test');
const { waitReady, readSaved, showDoneEntryRows } = require('./app-state');
const { appSources } = require('./app-source');

const APP = '/production_plan_tracker.html';
const K_STATE = 'tue_order_tracker_v1';
const PN = '9000000002';

/** วันที่ย้อนหลัง n วันตามเวลาเครื่อง — แอปนับ Aging ถึง "วันนี้" ตามเวลาเครื่องเหมือนกัน */
const daysAgo = n => {
  const d = new Date(); d.setDate(d.getDate() - n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const order = (poNo, qty, unit = 'TUE-U', orderDate = daysAgo(10)) => ({
  id: poNo, week: 'WK 34', poNo, pn: PN, subName: unit, orderQty: qty,
  orderDate, status: 'active',
  importedAt: '2026-08-01T00:00:00.000Z', updatedAt: '2026-08-01T00:00:00.000Z', _dirty: false
});
/** record ของ "วันนี้" — ช่องยอดวันนี้อ่านจากวันที่ใน #entryDate ซึ่งตั้งต้นเป็นวันนี้
 *  ถ้าใช้วันคงที่อย่าง rec() ช่องนั้นจะว่างเสมอ แล้วเทสจะผ่านโดยไม่ได้ทดสอบอะไร */
const recToday = (id, orderId, process, qty) =>
  Object.assign(rec(id, orderId, process, qty), { date: daysAgo(0) });
const rec = (id, orderId, process, qty) => ({
  id, date: '2026-08-20', orderId, process, qty, note: '', deviceName: 't',
  createdAt: '2026-08-20T00:00:00.000Z', updatedAt: '2026-08-20T00:00:00.000Z',
  voided: false, _dirty: false
});

async function openEntry(page, orders, records = [], width = 1400) {
  await page.setViewportSize({ width, height: 1000 });
  await page.addInitScript(([k, o, r]) => localStorage.setItem(k, JSON.stringify({
    version: 1, deviceName: 't',
    deadlineOffsets: { winding: 10, assembly: 17, support: null, inspection: 24, shipping: 28 },
    chartPref: { mode: '14', from: '', to: '', hidden: [] },
    orders: o, records: r, deliveryNotes: [], deltaWip: [], importHistory: []
  })), [K_STATE, orders, records]);
  await page.goto(APP);
  await waitReady(page);
  await page.click('.tab-btn[data-tab="entry"]');
  await page.waitForTimeout(250);
}

const ORDERS = [order('PO-1', 4000), order('PO-2', 5000, 'TUE-H')];
const rowOf = (page, po) => page.locator('#entryTable tbody tr', { hasText: po });
// ลำดับคอลัมน์ — # · สัปดาห์ · PO · P/N · Order Qty · Aging · สะสม · คงเหลือ · ยอดวันนี้
const COL = { qty: 4, aging: 5, cum: 6, rem: 7, today: 8 };
const cellOf = (page, po, col) => rowOf(page, po).locator('td').nth(COL[col]);
const th = (page, col) => page.locator('#entryTable thead th').nth(COL[col]).innerText();

// ── 1. สะสมกับคงเหลือเป็นคอลัมน์ของตัวเอง ─────────────────────────────

test('ตารางมี 10 คอลัมน์ — Order Qty · Aging · สะสม · คงเหลือ · หมายเหตุ แยกคอลัมน์กัน', async ({ page }) => {
  // คอลัมน์หมายเหตุต่อท้ายเมื่อ 27 ต.ค. 2026 (เจ้าของสั่ง) — ดัชนีของคอลัมน์เดิมไม่ขยับ
  await openEntry(page, ORDERS, [rec('r1', 'PO-1', 'winding', 1000)]);
  expect(await page.locator('#entryTable thead th').count(), 'ช่วงที่ยุบเป็นแถบเหลือ 6 + หมายเหตุ').toBe(10);
  expect(await rowOf(page, 'PO-1').locator('td').count()).toBe(10);
  expect(await page.locator('#entryTable thead th').nth(9).innerText(), 'คอลัมน์ท้ายสุด').toContain('หมายเหตุ');
  expect(await th(page, 'aging')).toContain('Aging');
  expect(await th(page, 'cum')).toContain('สะสม');
  expect(await th(page, 'rem')).toContain('คงเหลือ');
});

test('ยอดแผน สะสม คงเหลือ อยู่คนละคอลัมน์และตัวเลขถูก', async ({ page }) => {
  await openEntry(page, ORDERS, [rec('r1', 'PO-1', 'winding', 1000)]);
  expect(await cellOf(page, 'PO-1', 'qty').innerText(), 'ยอดแผน').toBe('4,000');
  expect(await cellOf(page, 'PO-1', 'cum').innerText(), 'สะสม').toBe('1,000');
  expect(await cellOf(page, 'PO-1', 'rem').innerText(), 'คงเหลือ 4,000 − 1,000').toBe('3,000');
  expect(await rowOf(page, 'PO-1').locator('.progress').count(), 'แถบใต้ Order Qty ต้องไม่อยู่แล้ว').toBe(0);
});

test('คีย์เกินยอดแผน — สะสมต้องบอกความจริง คงเหลือครอบที่ 0', async ({ page }) => {
  // ⚠️ สะสมไม่ครอบ · ใบที่คีย์เกินต้องเห็นว่าเกิน ไม่ใช่ถูกกลบให้เท่ายอดแผน
  await openEntry(page, ORDERS, [rec('r1', 'PO-1', 'winding', 5200)]);
  await showDoneEntryRows(page);   // คีย์เกินยอดสั่ง = ทำครบ — ช่องซ่อนที่เสร็จติ๊กไว้ตั้งต้น
  expect(await cellOf(page, 'PO-1', 'cum').innerText(), 'สะสมตามจริง').toBe('5,200');
  expect(await cellOf(page, 'PO-1', 'rem').innerText(), 'คงเหลือครอบที่ 0').toBe('0');
});

test('หัวคอลัมน์สะสมต้องบอกว่าเป็นของขั้นไหน', async ({ page }) => {
  await openEntry(page, ORDERS, [rec('r1', 'PO-1', 'winding', 1000)]);
  expect(await th(page, 'cum'), 'ตอนอยู่ขั้น Winding').toContain('Winding');
  await page.click('#procBtn-inspection');
  await page.waitForTimeout(200);
  expect(await th(page, 'cum'), 'สลับขั้นแล้วต้องเปลี่ยนตาม').toContain('Inspection');
});

test('ป้ายเตือนยอดสะสมเกินขั้นก่อนหน้า ต้องอยู่ในคอลัมน์สะสม', async ({ page }) => {
  // คีย์ Assembly มากกว่า Winding
  await openEntry(page, ORDERS, [
    rec('r1', 'PO-1', 'winding', 500), rec('r2', 'PO-1', 'assembly', 900)
  ]);
  await page.click('#procBtn-assembly');
  await page.waitForTimeout(200);
  expect(await cellOf(page, 'PO-1', 'cum').locator('.badge.amber').count(),
    'ไม่มีป้ายเตือน = คีย์ข้ามขั้นแล้วไม่มีอะไรฟ้อง').toBe(1);
});

// ── 2. คอลัมน์ Aging ───────────────────────────────────────────────

test('Aging = จำนวนวันนับจากวันสั่งถึงวันนี้ และสีตามกำหนดของขั้นที่เลือกอยู่', async ({ page }) => {
  /* 3 ธ.ค. 2569 เจ้าของสั่งเปลี่ยนฐานของสี จากกำหนดส่ง (28) เป็นกำหนดของขั้นที่เลือกดู
     แท็บตั้งต้นคือขั้นแรกของสาย = winding 10 วัน — เกิน 10 แดง · เหลือไม่เกิน 3 วันเหลือง · ที่เหลือเขียว
     ⚠️ ของเดิมสามใบนี้เขียวหมดจนถึงวันที่ 24 · เกณฑ์รายขั้นกับผลพ่วงของมัน
        อยู่ที่ `tests/aging-stage-deadline.spec.js` */
  await openEntry(page, [
    order('PO-NEW', 1000, 'TUE-U', daysAgo(4)),
    order('PO-NEAR', 1000, 'TUE-U', daysAgo(8)),
    order('PO-LATE', 1000, 'TUE-U', daysAgo(15))
  ]);
  const badge = po => cellOf(page, po, 'aging').locator('.badge');
  expect(await cellOf(page, 'PO-NEW', 'aging').innerText()).toBe('4');
  expect(await badge('PO-NEW').getAttribute('class')).toContain('green');
  expect(await cellOf(page, 'PO-NEAR', 'aging').innerText()).toBe('8');
  expect(await badge('PO-NEAR').getAttribute('class'), 'เหลือ 2 วัน').toContain('amber');
  expect(await cellOf(page, 'PO-LATE', 'aging').innerText()).toBe('15');
  expect(await badge('PO-LATE').getAttribute('class'), 'เกินกำหนดของขั้นนี้').toContain('red');
});

test('Aging — ทุกหน้าที่โชว์ช่องนี้ ต้องคิดจาก agingCell() ตัวเดียว', async ({ page }) => {
  /* เดิมข้อนี้เทียบช่อง Aging ของหน้านี้กับของ Dashboard ตัวอักษรต่อตัวอักษร
     เพราะสองหน้าคิดคนละที่เมื่อไหร่ ใบเดียวกันจะขึ้นอายุงานไม่ตรงกัน แล้วคนจะเลิกเชื่อทั้งสองหน้า

     5 พ.ย. 2026 เจ้าของสั่งตัดคอลัมน์ Aging ออกจาก Dashboard · เหลือที่เดียว
     ข้อนี้จึงเปลี่ยนไปคุมจากอีกด้าน: **ห้ามมีหน้าที่สองวาดช่องนี้**

     13 พ.ย. 2569 เจ้าของสั่งเอาช่องนี้ไปแทนคอลัมน์ `สถานะของใบ` บนหน้ายอดรายวันทุกขั้น
     จึงมีสองที่โดยตั้งใจ · **กฎที่ต้องคุมยังเป็นข้อเดิมทุกตัวอักษร** — สิ่งที่ห้ามคือ
     "คิดอายุงานขึ้นมาใหม่" ไม่ใช่ "โชว์ช่องนี้สองที่" · ข้อนี้จึงบังคับว่าทุก `data-aging`
     ต้องมาจาก `agingCell(` บรรทัดเดียวกัน
     ⚠️ **ห้ามถอยกลับไปนับจำนวนให้เป็น 1** มันเขียวได้ทั้งที่มีใครเขียนสูตรอายุงานชุดที่สอง
     ลงในที่เดียวนั้น และแดงทั้งที่ทุกที่เรียกฟังก์ชันเดียวกันถูกต้อง */
  /* ⚠️ นับที่ซอร์ส ไม่ใช่บนจอ — การไล่กดทุกแท็บแล้วนับ element ที่เจอ "เขียวเอง" ได้
     เพราะตารางของแท็บที่ยังไม่มีข้อมูลเป็นตารางว่าง (ลองแล้ว: แทรก data-aging ลงหน้า
     ยอดรายวันจริง ๆ แล้วเทสแบบนั้นยังเขียว) · ตรวจทุกไฟล์ที่หน้าโหลด ไม่ใช่แค่ HTML */
  const hits = appSources().flatMap(({ file, text }) => text.split(/\r?\n/)
    .map((line, i) => ({ line: line.trim(), no: `${file}:${i + 1}`, n: (line.match(/data-aging/g) || []).length }))
    /* ⚠️ กรอง **หลัง** map เสมอ — เลขบรรทัดมาจากลำดับในอาร์เรย์ กรองก่อนแล้วเลขที่ฟ้องจะเพี้ยน
       ⚠️ ต้องข้ามบรรทัดคอมเมนต์ · `appSources()` คืนซอร์สดิบ ไม่ได้ลอกคอมเมนต์ออก
          คอมเมนต์ที่พูดถึงช่องนี้จึงถูกนับเป็น "ที่วาด" ด้วย · ของเดิมผ่านด่านได้เพราะเผอิญ
          เขียนคำว่า agingCell( ไว้ในประโยคเดียวกัน — เรียบเรียงคอมเมนต์ใหม่เมื่อไหร่ ข้อนี้แดง
          ทั้งที่โค้ดไม่เปลี่ยนเลย (ผู้ตรวจ #135 รอบ 2 รันพิสูจน์)

       🔒 **รู้อยู่ว่าตัวกรองนี้ไม่สนิท และตั้งใจให้ไม่สนิทแบบนี้** (ผู้ตรวจ #135 รอบ 3)
          มันจับเฉพาะบรรทัดที่ **ขึ้นต้น** ด้วยเครื่องหมายคอมเมนต์ · บรรทัดต่อของบล็อกคอมเมนต์
          ที่ขึ้นต้นด้วยตัวหนังสือจะยังถูกนับเป็น stray · วันนี้ไม่มีบรรทัดแบบนั้นในซอร์ส
          ⚠️ **ห้าม "ปรับให้ฉลาดขึ้น" ด้วยการลอกบล็อก `/* … *` + `/` ออกจาก text ก่อนแยกบรรทัด**
          วิธีนั้นลบของที่อยู่ในสตริงหรือ regex ไปด้วยได้ แล้ว **ด่านจะเขียวทั้งที่มีสูตรชุดที่สองอยู่จริง**
          ของที่เป็นอยู่พังเป็น "แดงดัง ๆ" ซึ่งมีคนเห็นเสมอ · แลกกันแล้วอันนี้ปลอดภัยกว่า */
    .filter(x => x.n && !/^(\/\/|\/\*|\*)/.test(x.line)));
  expect(hits.length, 'ต้องมีที่วาดช่อง Aging อยู่จริง').toBeGreaterThan(0);
  const stray = hits.filter(x => !/agingCell\s*\(/.test(x.line));
  expect(stray.map(x => `${x.no}: ${x.line.slice(0, 120)}`),
    'ช่อง Aging ทุกช่องต้องคิดจาก agingCell() ห้ามเขียนสูตรอายุงานขึ้นใหม่').toEqual([]);

  /* และสองหน้านั้นต้องให้ **เลขเดียวกัน** สำหรับใบเดียวกัน ซึ่งเป็นผลที่กฎข้างบนมีไว้เพื่อ
     ⚠️ ต้องเทียบของจริงบนจอด้วย ไม่ใช่ตรวจแต่ซอร์ส — ส่ง `ref` คนละตัว (วันนี้ vs วันที่เลือก)
        ก็ทำให้สองหน้าไม่ตรงกันได้ ทั้งที่เรียกฟังก์ชันเดียวกันทั้งคู่

     🚨 **ต้องตั้ง `#dayDate` เป็นวันในอดีตก่อนอ่าน** ไม่งั้นด่านนี้ไม่มีฟันเลย —
        ค่าตั้งต้นของช่องคือ "วันนี้" ซึ่งเท่ากับ `ref` พอดี เปลี่ยนโค้ดเป็น
        `agingCell(o.orderDate, date, …)` แล้วไฟล์นี้ยังเขียวครบ 23 ข้อ (ผู้ตรวจ #135 รันพิสูจน์)
        วันที่เลือกต้องห่างจากวันนี้มากพอให้เลขต่างกันแน่ ๆ */
  const orders = [order('PO-A', 1000, 'TUE-U', daysAgo(26)), order('PO-B', 1000, 'TUE-U', daysAgo(40))];
  await openEntry(page, orders);
  const onEntry = await page.locator('#entryTable [data-aging]').allInnerTexts();
  expect(onEntry, 'หน้าคีย์ยอดต้องยังมีช่องนี้').toHaveLength(2);

  await page.click('.tab-btn[data-tab="daily"]');
  await page.waitForTimeout(150);
  await page.fill('#dayDate', daysAgo(10));
  await page.locator('#dayShowAll').setChecked(true);
  await page.waitForTimeout(250);
  const onDay = await page.locator('#dayTable tbody [data-aging]').allInnerTexts();
  expect(onDay, 'หน้ายอดรายวันทุกขั้นต้องมีช่องนี้แทนป้ายสถานะ (เจ้าของสั่ง 13 พ.ย. 2569)').toHaveLength(2);
  expect(onDay.map(x => x.trim()), 'ใบเดียวกันต้องได้อายุงานเท่ากันทั้งสองหน้า')
    .toEqual(onEntry.map(x => x.trim()));
});
test('Aging ต้องนับถึงวันนี้ ไม่ใช่วันที่เลือกคีย์ย้อนหลัง', async ({ page }) => {
  // คีย์ย้อนหลังเป็นเรื่องปกติ ถ้า Aging ขยับตามวันที่เลือก จะไม่ตรงกับ Dashboard
  await openEntry(page, [order('PO-1', 1000, 'TUE-U', daysAgo(10))]);
  await page.fill('#entryDate', daysAgo(5));
  await page.waitForTimeout(250);
  expect(await cellOf(page, 'PO-1', 'aging').innerText()).toBe('10');
});

test('ใบที่ไม่มีวันสั่ง — Aging ต้องขึ้นขีด ไม่ใช่ตัวเลขขยะ', async ({ page }) => {
  await openEntry(page, [order('PO-1', 1000, 'TUE-U', '')]);
  expect(await cellOf(page, 'PO-1', 'aging').innerText()).toBe('—');
});

// ── 3. ความกว้างของตาราง ───────────────────────────────────────────

test('จอกว้าง ตารางต้องเต็มกรอบ ไม่ถูกคุมไว้ 900px อีกแล้ว', async ({ page }) => {
  await openEntry(page, ORDERS, [rec('r1', 'PO-1', 'winding', 1000)], 1400);
  const { table, wrap } = await page.evaluate(() => ({
    table: document.getElementById('entryTable').getBoundingClientRect().width,
    wrap: document.querySelector('#view-entry .table-wrap').getBoundingClientRect().width
  }));
  expect(wrap, 'กรอบต้องกว้างกว่า 900 ไม่งั้นเทสนี้ไม่ได้พิสูจน์อะไร').toBeGreaterThan(1000);
  expect(table, 'ตารางต้องเต็มกรอบ').toBeGreaterThanOrEqual(wrap - 1);
});

test('จอแคบ ตารางต้องยังใช้พื้นที่เต็ม', async ({ page }) => {
  await openEntry(page, ORDERS, [rec('r1', 'PO-1', 'winding', 1000)], 780);
  const { table, wrap } = await page.evaluate(() => ({
    table: document.getElementById('entryTable').getBoundingClientRect().width,
    wrap: document.querySelector('#view-entry .table-wrap').getBoundingClientRect().width
  }));
  expect(table).toBeGreaterThanOrEqual(wrap - 1);
});

// ── 4. ตัวใหญ่อ่านง่าย ─────────────────────────────────────────────

const fontOf = (page, sel) => page.locator(sel).first()
  .evaluate(el => parseFloat(getComputedStyle(el).fontSize));

test('ตัวอักษรในตารางต้องใหญ่กว่าตารางปกติของแอป (13px)', async ({ page }) => {
  await openEntry(page, ORDERS, [rec('r1', 'PO-1', 'winding', 1000)]);
  expect(await fontOf(page, '#entryTable td'), 'ตัวตาราง').toBeGreaterThanOrEqual(15);
  expect(await fontOf(page, '#entryTable .row-input'), 'ช่องกรอกยอด — ตัวที่คนจ้องมากที่สุด')
    .toBeGreaterThanOrEqual(18);
  expect(await fontOf(page, '#view-entry .field label'), 'ป้ายกำกับช่องกรอง')
    .toBeGreaterThanOrEqual(14);
});

test('บนมือถือ ตัวต้องยังใหญ่ และตารางเลื่อนในกรอบของตัวเอง ไม่ดันทั้งหน้าให้เลื่อน', async ({ page }) => {
  // 9 คอลัมน์ตัวใหญ่ไม่พอดีจอ 390px อยู่แล้ว — ที่รับไม่ได้คือทั้งหน้าเลื่อนแนวนอนตาม
  await openEntry(page, ORDERS, [rec('r1', 'PO-1', 'winding', 1000)], 390);
  expect(await fontOf(page, '#entryTable .row-input'), 'ช่องกรอกต้องยังตัวใหญ่')
    .toBeGreaterThanOrEqual(18);
  const { page: pageW, view } = await page.evaluate(() => ({
    page: document.documentElement.scrollWidth, view: window.innerWidth
  }));
  expect(pageW, 'ทั้งหน้าต้องไม่กว้างกว่าจอ').toBeLessThanOrEqual(view + 1);
});

test('ตัวใหญ่ต้องไม่รั่วไปหน้าอื่น', async ({ page }) => {
  /* ⚠️ ใบส่งสินค้ามี 16 คอลัมน์ · เคยล้นจอบนมือถือจนอ่านไม่ได้ แก้ไปเมื่อ 4 ก.ย. 2026
     ถ้าใครขยายตัวอักษรรวมทั้งแอปเมื่อไหร่ ตารางนั้นจะล้นกลับมาโดยไม่มีอะไรฟ้อง */
  await openEntry(page, ORDERS, [rec('r1', 'PO-1', 'winding', 1000)]);
  await page.click('.tab-btn[data-tab="delivery"]');
  await page.waitForTimeout(250);
  expect(await page.locator('#dnTable').evaluate(el => parseFloat(getComputedStyle(el).fontSize)),
    'ตารางใบส่งสินค้าต้องเท่าเดิม').toBeLessThanOrEqual(13);
});

// ── ขั้น "ส่งของ" — โชว์ยอดที่ตัดจากใบส่งสินค้า คีย์ที่นี่ไม่ได้ ────────
//
// เจ้าของสั่งเมื่อ 23 ต.ค. 2026 · ก่อนหน้านี้ช่องกรอกเปิดไว้เป็นทางสำรองระหว่างเปลี่ยนผ่าน
// แล้วหน้าใบส่งสินค้ากับหน้านี้เขียนกุญแจ orderId|shipping|date เดียวกัน ทับกันเงียบ ๆ
// โดยไม่มีใครรู้ว่าอันไหนถูก (CLAUDE.md จดความเสี่ยงนี้ไว้ตั้งแต่ 30 ส.ค. 2026)

test('ขั้นส่งของ — ต้องโชว์ยอดที่ตัดเข้าใบของวันนี้ และไม่มีช่องให้กรอก', async ({ page }) => {
  await openEntry(page, ORDERS, [recToday('s1', 'PO-1', 'shipping', 1200)]);
  await page.click('#procBtn-shipping');
  await page.waitForTimeout(200);

  expect(await cellOf(page, 'PO-1', 'today').innerText(),
    'ยอดที่ตัดเข้าใบต้องโชว์ให้ตรวจทานได้').toBe('1,200');
  expect(await rowOf(page, 'PO-1').locator('input.row-input').count(),
    'ขั้นนี้ต้องไม่มีช่องกรอก — ยอดส่งของคีย์ที่หน้าใบส่งสินค้าทางเดียว').toBe(0);
  expect(await th(page, 'today'), 'หัวคอลัมน์ต้องบอกที่มา').toContain('ใบส่งสินค้า');
  await expect(page.locator('#entryShipNote'), 'ต้องบอกว่าไปแก้ที่ไหน').toBeVisible();
  expect(await page.locator('#entryShipNote').innerText()).toContain('ใบส่งสินค้า');
});

test('วันที่ไม่มียอดตัดเข้าใบ ต้องขึ้นขีด ไม่ใช่ช่องว่างที่อ่านไม่ออกว่าหมายถึงอะไร', async ({ page }) => {
  await openEntry(page, ORDERS, [recToday('s1', 'PO-1', 'shipping', 1200)]);
  await page.click('#procBtn-shipping');
  await page.waitForTimeout(200);
  expect(await cellOf(page, 'PO-2', 'today').innerText(), 'PO ที่ยังไม่ได้ส่งวันนี้').toBe('—');
});

test('ขั้นอื่นต้องยังคีย์ได้ปกติ และข้อความของขั้นส่งของต้องหายไป', async ({ page }) => {
  /* ⚠️ กันการปิดเกินสั่ง — เจ้าของสั่งปิดเฉพาะขั้นส่งของ ไม่ใช่ปิดหน้าคีย์ยอดทั้งหน้า */
  await openEntry(page, ORDERS, [recToday('s1', 'PO-1', 'shipping', 1200)]);
  await page.click('#procBtn-shipping');
  await page.waitForTimeout(200);
  await page.click('#procBtn-winding');
  await page.waitForTimeout(200);

  await expect(page.locator('#entryShipNote')).toBeHidden();
  expect(await th(page, 'today'), 'ขั้นอื่นหัวคอลัมน์ต้องไม่อ้างใบส่งสินค้า').not.toContain('ใบส่งสินค้า');
  const input = rowOf(page, 'PO-1').locator('input.row-input');
  expect(await input.count(), 'ขั้นอื่นต้องยังมีช่องกรอก').toBe(1);
  await input.fill('900');
  await input.press('Tab');
  await page.waitForTimeout(300);

  const saved = await readSaved(page, K_STATE);
  expect(saved.records.filter(r => r.process === 'winding' && !r.voided).map(r => r.qty),
    'คีย์ขั้น winding ต้องบันทึกได้ตามปกติ').toEqual([900]);
});

test('A2 — ยอดส่งของต้องเขียนได้จากหน้าใบส่งสินค้าทางเดียว แม้มีคนเรียกตัวบันทึกของหน้านี้ตรง ๆ', async ({ page }) => {
  /* ด่านใน saveEntryValue() ไม่ใช่ของซ้ำกับการไม่วาดช่องกรอก — มันกันทางที่เหลือ
   * ถ้าวันหนึ่งมีใครวาดช่องกลับมา หรือเรียกฟังก์ชันนี้จากที่อื่น กุญแจเดียวกันจะถูกเขียนสองที่อีกรอบ
   *
   * ⚠️ ยัดช่องกรอกกลับเข้าแถวเองแล้วสั่ง change ไม่ได้ — ช่องที่สร้างทีหลังไม่มี listener ผูกอยู่
   *    saveEntryValue() จะไม่ถูกเรียกเลย แล้วเทสจะเขียวโดยไม่ได้ทดสอบอะไร
   *    เรียกฟังก์ชันตรง ๆ แทน — ทำได้ตั้งแต่ถอดเปลือก IIFE (ใบ 02 · ดู globals.spec.js) */
  await openEntry(page, ORDERS, [recToday('s1', 'PO-1', 'shipping', 1200)]);
  await page.click('#procBtn-shipping');
  await page.waitForTimeout(200);

  expect(await page.evaluate(() => typeof saveEntryValue),
    'เรียกฟังก์ชันตรงไม่ได้ = เทสนี้ไม่ได้ทดสอบด่าน ต้องแก้เทส ไม่ใช่ปล่อยเขียว').toBe('function');

  await page.evaluate(d => saveEntryValue('PO-1', '77', d), daysAgo(0));
  await page.waitForTimeout(300);

  const saved = await readSaved(page, K_STATE);
  const ships = saved.records.filter(r => r.process === 'shipping' && !r.voided);
  expect(ships.map(r => r.qty), 'ยอดส่งของต้องยังเป็นของเดิมจากใบส่งสินค้า').toEqual([1200]);
  expect(ships.length, 'ห้ามเกิดแถวใหม่ของขั้นส่งของจากหน้านี้').toBe(1);
});

test('สลับไปขั้นส่งของแล้วกลับ คอลัมน์ยอดวันนี้ต้องไม่หุบแล้วกาง', async ({ page }) => {
  /* ผู้ตรวจ #110 วัดได้ 246px → 207px → 246px เพราะ .ship-today จับแค่ขนาดตัวอักษร
   * ไม่จับ width:130px ของช่องกรอก · คนคีย์ยอดสลับขั้นไปกลับทั้งวัน ตารางขยับทุกครั้งคือของที่เห็น
   *
   * ⚠️ วัด <th> ไม่ใช่ <td> — ความกว้างคอลัมน์มาจากตารางทั้งคอลัมน์ ไม่ใช่เซลล์ใดเซลล์เดียว
   *    และเทียบ "ก่อน" กับ "หลังกลับมา" ด้วย เพื่อจับกรณีที่หุบแล้วไม่กางกลับ */
  await openEntry(page, ORDERS, [recToday('s1', 'PO-1', 'shipping', 1200)]);
  const w = () => page.locator('#entryTable thead th').nth(COL.today).evaluate(el =>
    Math.round(el.getBoundingClientRect().width));

  const before = await w();
  await page.click('#procBtn-shipping');
  await page.waitForTimeout(200);
  const ship = await w();
  await page.click('#procBtn-winding');
  await page.waitForTimeout(200);
  const after = await w();

  expect(before, 'คอลัมน์ต้องกว้างจริง ไม่งั้นเทสนี้ไม่ได้วัดอะไร').toBeGreaterThan(100);
  /* เกณฑ์ 8px ไม่ใช่ความเท่ากันเป๊ะ — ตารางนี้กว้างเต็มกรอบ จึงกระจายความกว้างที่เหลือ
   * ให้คอลัมน์เองตามเนื้อหาของหัวตาราง วัดได้ต่างกัน 4px ซึ่งคนมองไม่เห็น
   * ของที่คนเห็นคือตอนขาด width แล้วคอลัมน์หุบ 39px (246 → 207) ซึ่งเกณฑ์นี้จับได้ */
  expect(Math.abs(ship - before), `ขั้นส่งของ ${ship}px vs ขั้นอื่น ${before}px`).toBeLessThanOrEqual(8);
  expect(after, 'สลับกลับมาต้องเท่าเดิม').toBe(before);
});

test('ใบที่รหัส PO บอกหน่วยไม่ได้ ต้องขึ้นเตือนในแท็บส่งของ ไม่ใช่เงียบหาย', async ({ page }) => {
  /* ใบแบบนี้ไม่ขึ้นในหน้าใบส่งสินค้าของหน่วยไหนเลย (deliveryGroups กรอง subName === unit
   * และ renderDnUnits ทิ้งค่าว่าง) = ส่งของไม่ได้ · ยอดค้าง 0 ตลอดไป ป้ายสถานะล่าช้าถาวร FG ไม่ลด
   * (ป้ายนั้นอยู่ที่หน้า "ยอดรายวันทุกขั้น" · เคยเขียนว่า "Dashboard" ซึ่งเป็นแท็บที่ถูกลบ 12 พ.ย. 2569)
   *
   * หน้าตรวจก่อนนำเข้าเตือนครั้งเดียวตอนกดยืนยันแล้วหายไป — แท็บนี้คือที่ที่คนจะมาหาคำตอบ
   * ว่า "ทำไมใบนี้ไม่มียอดส่งของ" (ผู้ตรวจ #110 ทักว่าเดิมไม่มีอะไรฟ้องเลย) */
  const lost = order('TM9999ZZZ', 3000, '');
  await openEntry(page, ORDERS.concat([lost]));
  await page.click('#procBtn-shipping');
  await page.waitForTimeout(200);

  const box = page.locator('#entryShipNoUnit');
  await expect(box).toBeVisible();
  const txt = await box.innerText();
  expect(txt, 'ต้องบอกจำนวน').toContain('1');
  expect(txt, 'ต้องบอกว่าใบไหน').toContain('TM9999ZZZ');

  /* ⚠️ รหัส PO ใบนี้ตัดสินหน่วยไม่ได้ (ตำแหน่งที่ 7 = Z) — ปุ่ม "คำนวณ Sub-Name ใหม่"
   *    ข้ามใบแบบนี้ทิ้ง (btnRecalcSubName · if(!to) return) · แนะปุ่มคือส่งคนไปกดของที่ไม่เกิดอะไร
   *    แล้วเขาจะคิดว่าตัวเองทำผิด (ผู้ตรวจ #110 รันพิสูจน์ว่ากดแล้ว subName ยังว่าง) */
  expect(txt, 'ต้องบอกตรง ๆ ว่าปุ่มช่วยไม่ได้').toContain('ช่วยไม่ได้');
  expect(txt, 'ต้องบอกทางที่ใช้ได้จริง — รหัส PO ผิด หรือมีหน่วยใหม่ที่โปรแกรมไม่รู้จัก')
    .toContain('หน่วยใหม่');
});

test('ใบที่ Sub-Name ว่างแต่รหัส PO บอกหน่วยได้ ต้องแนะปุ่มคำนวณใหม่ ซึ่งช่วยได้จริง', async ({ page }) => {
  /* ใบที่นำเข้าก่อน #101 ด้วยกฎเก่า (ถามว่ามีตัว H/U ไหม) — รหัส PO ตัดสินได้ด้วยกฎใหม่
   * พวกนี้ปุ่มแก้ให้ได้จริง จึงต้องแนะปุ่ม ไม่ใช่สั่งให้ไปแก้รหัส PO ที่ถูกอยู่แล้ว */
  const old = order('TM5269H688', 3000, '');
  await openEntry(page, ORDERS.concat([old]));
  await page.click('#procBtn-shipping');
  await page.waitForTimeout(200);

  const txt = await page.locator('#entryShipNoUnit').innerText();
  expect(txt).toContain('TM5269H688');
  expect(txt, 'ต้องแนะปุ่ม').toContain('คำนวณ Sub-Name ใหม่');
  /* ปุ่มนั้นเขียน subName ใหม่ให้ทุกใบที่รหัส PO ตัดสินได้ ไม่ใช่เฉพาะใบที่แถบชี้
   * แถบส่งคนหน้างานไปกด จึงต้องบอกก่อนว่ากำลังจะกดอะไร (ผู้ตรวจ #110) */
  expect(txt, 'ต้องบอกว่าปุ่มเป็นงานเหมา').toContain('ทุกใบ');
  expect(txt, 'ต้องบอกว่าสรุปให้ดูก่อน').toContain('สรุปให้ดูก่อน');
  expect(txt, 'ใบพวกนี้ปุ่มช่วยได้ ห้ามบอกว่าช่วยไม่ได้').not.toContain('ช่วยไม่ได้');
});

test('ใบที่ Sub-Name ว่างแต่ส่งครบแล้ว ต้องไม่ขึ้นเตือน — ไม่ต้องใช้หน้าใบส่งสินค้าอีก', async ({ page }) => {
  /* ⚠️ แถบที่ติดค้างถาวรคือแถบที่ไม่มีใครอ่าน · ใบที่ส่งครบแล้วไม่ต้องการหน้าใบส่งสินค้าอีก
   *    (ผู้ตรวจ #110 ทักว่าเดิมนับทั้งระบบ ใบส่งครบ 1,000/1,000 ก็ยังขึ้น) */
  const done = order('TM9999ZZZ', 1000, '');
  await openEntry(page, ORDERS.concat([done]), [recToday('s9', 'TM9999ZZZ', 'shipping', 1000)]);
  await page.click('#procBtn-shipping');
  await page.waitForTimeout(200);
  await expect(page.locator('#entryShipNoUnit')).toBeHidden();
});

test('ทุกใบบอกหน่วยได้ ต้องไม่ขึ้นเตือนอะไร', async ({ page }) => {
  /* ⚠️ กันการเตือนพร่ำเพรื่อ — ของจริงตอนตรวจ 25 ต.ค. 2026 มี 0 ใบ
   *    ถ้าแถบนี้ขึ้นทุกวันทั้งที่ไม่มีปัญหา คนจะเลิกอ่านมัน แล้ววันที่มีปัญหาจริงก็ไม่มีใครเห็น */
  await openEntry(page, ORDERS);
  await page.click('#procBtn-shipping');
  await page.waitForTimeout(200);
  await expect(page.locator('#entryShipNoUnit')).toBeHidden();
  await expect(page.locator('#entryShipNote'), 'ข้อความปกติยังต้องขึ้น').toBeVisible();
});

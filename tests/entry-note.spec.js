// ช่องเลือกเหตุผล (หมายเหตุ) ท้ายแถวในหน้าคีย์ยอดรายวัน — เจ้าของสั่ง 27 ต.ค. 2026
//
// ⚠️ เรื่องที่ไฟล์นี้คุมหนักที่สุด: ช่อง `note` ของ record **ถูกใช้สองหน้าที่**
//    หน้าที่เดิมคือบอก "ที่มาของยอด" (`จากใบส่งสินค้า` · `นำเข้าจากใบส่งงาน`) ซึ่งคอลัมน์
//    แหล่งที่มาในหน้าแก้ไขรายการกับตัวกรองของมันอ่านค่านี้ตรง ๆ
//    ถ้าเหตุผลไปซ้ำกับสองคำนั้น ผลไม่เหมือนกันสองคำ และพังเงียบทั้งคู่
//      ซ้ำกับ `จากใบส่งสินค้า`    → แหล่งที่มาแสดงผิด แต่ยังอยู่ในตัวกรอง "กรอกมือ"
//      ซ้ำกับ `นำเข้าจากใบส่งงาน` → หายจากตัวกรอง "กรอกมือ" ไปเลย (ตัวกรองคัดด้วยคำนี้คำเดียว)
//
// คำตัดสินของเจ้าของ 27 ต.ค. 2026: เลือกเหตุผลได้แม้ยังไม่คีย์ยอด แล้วระบบบันทึกยอดเป็น 0 ให้
// เพราะเหตุผลมักจำเป็นตอน "วันนี้ไม่ได้ผลิต" ซึ่งคือตอนที่ยังไม่มียอด

const { test, expect } = require('@playwright/test');
const { readSaved, waitReady } = require('./app-state');
const { appSource } = require('./app-source');

const APP = '/production_plan_tracker.html';
const K_STATE = 'tue_order_tracker_v1';
const DATE = '2026-08-29';
const PN = '9000000002';
const OID = 'PO-B001|' + PN;

const ORDERS = [{
  id: OID, week: 'WK 34', poNo: 'PO-B001', pn: PN, subName: 'TUE-U',
  orderQty: 12000, orderDate: '2026-08-03', status: 'active',
  importedAt: '2026-08-01T00:00:00.000Z', updatedAt: '2026-08-01T00:00:00.000Z', _dirty: false
}];

const rec = (patch = {}) => Object.assign({
  id: 'R1', date: DATE, orderId: OID, process: 'winding', qty: 500, note: '',
  deviceName: 't', createdAt: '2026-08-29T01:00:00.000Z', updatedAt: '2026-08-29T01:00:00.000Z',
  voided: false, _dirty: false
}, patch);

/* ⚠️ ห้ามใช้ forgetSavedOnEveryLoad() ที่นี่ — มันลบ IndexedDB ทุกครั้งที่หน้าโหลด
 *    ซึ่งจะลบสิ่งที่เทส "ต้องรอดการรีเฟรช" เพิ่งบันทึกไป แล้วเทสจะแดงเพราะตัวช่วย ไม่ใช่เพราะโค้ด
 *    Playwright ให้ context ใหม่ต่อเทสอยู่แล้ว IndexedDB จึงว่างตั้งแต่ต้นโดยไม่ต้องลบเอง */
async function open(page, records = [], orders = ORDERS) {
  await page.addInitScript(([k, o, r]) => localStorage.setItem(k, JSON.stringify({
    version: 1, deviceName: 'เครื่องวางแผน',
    deadlineOffsets: { winding: 10, assembly: 17, support: null, inspection: 24, shipping: 28 },
    chartPref: { mode: '14', from: '', to: '' },
    orders: o, records: r, deliveryNotes: [], deltaWip: [], deliveryLog: [], importHistory: []
  })), [K_STATE, orders, records]);
  await page.goto(APP);
  await waitReady(page);
  await page.click('.tab-btn[data-tab="entry"]');
  await page.fill('#entryDate', DATE);
  await page.waitForTimeout(200);
}

const sel = page => page.locator(`#entryTable select.row-note[data-order="${OID}"]`);
/** ข้อความเตือนใต้ช่องเหตุผลของแถวนั้น (11 ธ.ค. 2569 — ย้ายมาจาก toast ล่างจอ) */
const noteMsgOf = page => page.locator('#entryTable tbody tr')
  .filter({ has: page.locator(`select.row-note[data-order="${OID}"]`) }).locator('.note-msg');
const VOIDED_MSG = 'รายการของวันนี้ถูกยกเลิกไว้ — ถ้าต้องการใช้อีกครั้ง ให้คีย์ยอดทับก่อน';
const readState = page => readSaved(page, K_STATE);
const liveRec = async (page, process = 'winding') =>
  (await readState(page)).records.filter(r => r.orderId === OID && r.process === process && r.date === DATE);

/** เลือกเหตุผลแล้วรอให้บันทึก */
async function pick(page, value) {
  await sel(page).selectOption(value);
  await page.waitForTimeout(250);
}

test('เลือกเหตุผลในแถวที่มียอดแล้ว ต้องเขียนลงรายการเดิม ไม่สร้างแถวใหม่', async ({ page }) => {
  await open(page, [rec()]);
  await pick(page, 'เครื่องเสีย');

  const rows = await liveRec(page);
  expect(rows.length, 'ต้องยังมีรายการเดียว — กุญแจ orderId|process|date ไม่เปลี่ยน (A2)').toBe(1);
  expect(rows[0].note).toBe('เครื่องเสีย');
  expect(Number(rows[0].qty), 'ยอดต้องไม่ถูกแตะ').toBe(500);
  expect(rows[0].id, 'ต้องเป็นรายการเดิม').toBe('R1');
  expect(rows[0]._dirty, 'ต้องถูกส่งขึ้นเซิร์ฟเวอร์รอบถัดไป').toBe(true);
});

test('เลือกเหตุผลในแถวที่ยังไม่มียอด ต้องบันทึกยอด 0 ให้ (เจ้าของเลือก 27 ต.ค. 2026)', async ({ page }) => {
  /* ฉากจริงที่คำตัดสินนี้รองรับ: วันนี้เครื่องเสีย ไม่ได้ผลิตเลย แต่ต้องบอกเหตุไว้
   * ผลที่ยอมรับไว้คือเกิดรายการยอด 0 ขึ้นจริง ซึ่งหมายถึง "วันนี้ผลิต 0" ไม่ใช่ "ยังไม่ได้คีย์" */
  await open(page, []);
  await expect(sel(page), 'ยังไม่มีรายการ ก็ต้องเลือกได้').toBeVisible();
  await pick(page, 'ขาดวัตถุดิบ');

  const rows = await liveRec(page);
  expect(rows.length, 'ต้องสร้างรายการให้หนึ่งแถว').toBe(1);
  expect(Number(rows[0].qty), 'ยอดต้องเป็น 0').toBe(0);
  expect(rows[0].note).toBe('ขาดวัตถุดิบ');
  expect(rows[0].deviceName, 'ต้องบันทึกว่าเครื่องไหนกรอก').toBe('เครื่องวางแผน');
  // ยอดสะสมไม่ขยับเพราะบวก 0 — ตัวเลขบนจอต้องไม่เพี้ยนจากการใส่เหตุผล
  expect(await page.locator('#entryTable tbody tr').first().locator('td').nth(6).innerText(),
    'ยอดสะสมต้องยังเป็น 0').toBe('0');
});

test('ไม่เลือกอะไรในแถวที่ยังไม่มียอด ต้องไม่สร้างแถวเปล่า', async ({ page }) => {
  await open(page, []);
  // เลือกค่าว่างทับค่าว่าง — ต้องไม่เกิดอะไรขึ้นเลย
  await pick(page, '');
  expect((await readState(page)).records.length, 'ห้ามมีรายการโผล่มา').toBe(0);
});

test('ล้างเหตุผลได้ และรายการยอด 0 ยังอยู่ ไม่ถูกลบ (B1)', async ({ page }) => {
  await open(page, []);
  await pick(page, 'คนไม่พอ');
  await pick(page, '');

  const rows = await liveRec(page);
  expect(rows.length, 'B1 — ไม่ลบรายการ ต่อให้ไม่เหลือเหตุผล').toBe(1);
  expect(rows[0].note).toBe('');
  expect(Number(rows[0].qty)).toBe(0);
  expect(await sel(page).inputValue(), 'ช่องต้องกลับไปว่าง').toBe('');
});

test('เหตุผลต้องรอดการรีเฟรช และเลือกค้างไว้ให้เห็น', async ({ page }) => {
  await open(page, [rec()]);
  await pick(page, 'งานแก้ไข/ซ่อม');

  await page.reload();
  await waitReady(page);
  await page.click('.tab-btn[data-tab="entry"]');
  await page.fill('#entryDate', DATE);
  await page.waitForTimeout(200);
  expect(await sel(page).inputValue(), 'ต้องเลือกค้างไว้ตามที่บันทึก').toBe('งานแก้ไข/ซ่อม');
});

test('รายการเหตุผล ห้ามซ้ำกับคำที่ระบบใช้บอกที่มาของยอด', async ({ page }) => {
  /* ⚠️ ด่านที่สำคัญที่สุดของใบนี้ · ถ้าเหตุผลไปซ้ำกับคำบอกที่มา ยอดที่คีย์มือจะถูกนับเป็น
   *    ยอดจากใบส่งสินค้า แล้วตัวกรอง "กรอกมือ" ในหน้าแก้ไขรายการจะซ่อนมันไปเลย
   *    อ่านค่าจริงจากหน้าเว็บมาเทียบ ไม่ใช่รายการที่พิมพ์ไว้ในเทส */
  await open(page, []);
  const got = await page.evaluate(() => ({
    notes: ENTRY_NOTES, ship: SOURCE_SHIP_IMPORT, dn: SOURCE_DELIVERY
  }));
  expect(got.notes.length, 'ต้องอ่านรายการจริงได้ ไม่ใช่ลิสต์ว่าง').toBeGreaterThan(3);
  expect(got.notes, 'ห้ามซ้ำกับคำบอกที่มาจากใบส่งสินค้า').not.toContain(got.dn);
  expect(got.notes, 'ห้ามซ้ำกับคำบอกที่มาจากการนำเข้าใบส่งงาน').not.toContain(got.ship);
  expect(new Set(got.notes).size, 'ห้ามมีคำซ้ำกันในรายการ').toBe(got.notes.length);
  // ทุกคำในรายการต้องขึ้นเป็นตัวเลือกจริงบนจอ ไม่ใช่มีแต่ในโค้ด
  const opts = await sel(page).locator('option').allInnerTexts();
  for (const n of got.notes) expect(opts.join('|'), 'ตัวเลือก ' + n).toContain(n);
});

test('เหตุผลต้องไม่ทำให้คอลัมน์แหล่งที่มาในหน้าแก้ไขรายการเพี้ยน', async ({ page }) => {
  /* คอลัมน์นั้นตัดสินจากค่าใน note ตรง ๆ — ยอดที่คีย์มือพร้อมเหตุผล ต้องยังเป็น "กรอกมือ"
   * และตัวกรอง "กรอกมือ" ต้องยังหามันเจอ ไม่ใช่ถูกเหตุผลเขี่ยออกจากตัวกรอง */
  await open(page, [rec()]);
  await pick(page, 'ผลิตเกินแผน');

  await page.selectOption('#recFilterSource', 'manual');
  await page.waitForTimeout(200);
  const row = page.locator('#recordEditorTable tbody tr').first();
  await expect(row, 'ยอดที่คีย์มือพร้อมเหตุผลต้องยังอยู่ในตัวกรองกรอกมือ').toContainText('PO-B001');
  await expect(row, 'และยังต้องขึ้นว่ากรอกมือ').toContainText('กรอกมือ');
});

test('แถวส่งของต้องไม่มีช่องเลือก และต้องเขียน note ของมันไม่ได้', async ({ page }) => {
  /* note ของแถวส่งของคือคำบอกที่มา ทับแล้วแหล่งที่มาเพี้ยน · กฎเดียวกับที่ #110
   * ปิดช่องกรอกยอดของ shipping ไว้ — หน้านี้แสดงผลอย่างเดียว */
  const shipRec = rec({ id: 'R2', process: 'shipping', qty: 100, note: 'จากใบส่งสินค้า' });
  await open(page, [shipRec]);
  await page.click('#procBtn-shipping');
  await page.waitForTimeout(250);

  expect(await page.locator('#entryTable select.row-note').count(),
    'แถวส่งของห้ามมีช่องเลือกเหตุผล').toBe(0);

  // ชั้นที่สอง — เรียกตัวบันทึกตรง ๆ ก็ต้องไม่เขียน
  const res = await page.evaluate(([oid, d]) => saveEntryNote(oid, 'shipping', d, { note: 'เครื่องเสีย' }), [OID, DATE]);
  expect(res, 'ต้องบอกผู้เรียกว่าถูกปฏิเสธเพราะเป็นขั้นส่งของ').toEqual({ ok: false, why: 'ship' });
  await page.waitForTimeout(200);
  const rows = await liveRec(page, 'shipping');
  expect(rows[0].note, 'คำบอกที่มาต้องไม่ถูกทับ').toBe('จากใบส่งสินค้า');
});

test('รายการที่ยกเลิกไว้ ต้องไม่ถูกปลุกด้วยการใส่เหตุผล (B1)', async ({ page }) => {
  /* saveEntryValue ปลุกให้เมื่อพิมพ์ยอดทับ เพราะนั่นคือการกู้คืนโดยเจตนา
   * แต่การใส่เหตุผลไม่ใช่ — ปลุกแล้วยอดที่ถูกยกเลิกจะกลับเข้ายอดสะสมเงียบ ๆ */
  await open(page, [rec({ voided: true })]);
  expect(await page.locator('#entryTable tbody tr').first().locator('td').nth(6).innerText(),
    'ยอดสะสมต้องยังไม่นับรายการที่ยกเลิก').toBe('0');

  await pick(page, 'เครื่องเสีย');
  const rows = await liveRec(page);
  expect(rows[0].voided, 'ต้องยังยกเลิกอยู่').toBe(true);
  expect(rows[0].note, 'และต้องไม่ถูกเขียนเหตุผลลงไป').toBe('');
  expect(await page.locator('#entryTable tbody tr').first().locator('td').nth(6).innerText(),
    'ยอดสะสมต้องไม่ขยับ').toBe('0');
  // ข้อความเดิมทุกตัวอักษร ย้ายจาก toast ล่างจอมาอยู่ใต้ช่องของแถวนั้น (เจ้าของเคาะ 11 ธ.ค. 2569)
  await expect(noteMsgOf(page), 'ต้องบอกใต้ช่องของแถวนั้น').toHaveText(VOIDED_MSG);
  expect(await sel(page).inputValue(), 'ช่องต้องไม่ค้างเหตุผลที่ไม่ได้บันทึก').toBe('');
});

test('ค่าเดิมที่ไม่อยู่ในรายการ ต้องยังเลือกค้างและอ่านออก', async ({ page }) => {
  /* เกิดได้จริงเมื่อเครื่องอื่นใช้รายการคนละชุด หรือรายการถูกแก้ทีหลัง
   * ทำให้หายจากจอ = ทำข้อมูลที่คนอื่นบันทึกไว้หายไปเงียบ ๆ */
  await open(page, [rec({ note: 'รอไฟฟ้า' })]);
  expect(await sel(page).inputValue(), 'ต้องยังเลือกค่าเดิมค้างไว้').toBe('รอไฟฟ้า');
  await expect(sel(page), 'และต้องบอกว่าเป็นค่าเดิม').toContainText('ค่าเดิม');

  // และการเลือกค่าอื่นทับต้องทำได้ตามปกติ
  await pick(page, 'คนไม่พอ');
  expect((await liveRec(page))[0].note).toBe('คนไม่พอ');
});

test('คอลัมน์หมายเหตุต้องไม่หุบแล้วกางเวลาสลับขั้น', async ({ page }) => {
  /* แถวส่งของไม่มีช่องเลือก ถ้าช่องว่างของมันกินที่ไม่เท่ากัน คอลัมน์นี้จะหุบตอนสลับไป
   * ขั้นส่งของ แล้วความกว้างที่เหลือไปดันคอลัมน์อื่นขยับทั้งตาราง — คนคีย์ยอดสลับขั้น
   * ไปกลับทั้งวัน จึงเห็นทุกครั้ง · ตระกูลเดียวกับที่ผู้ตรวจ #110 วัดได้ 246 → 207 → 246px
   *
   * ⚠️ วัด <th> ไม่ใช่ <td> — ความกว้างมาจากคอลัมน์ทั้งคอลัมน์ ไม่ใช่เซลล์ใดเซลล์เดียว */
  await open(page, [rec({ id: 'R3', process: 'shipping', qty: 100, note: 'จากใบส่งสินค้า' })]);
  const w = () => page.locator('#entryTable thead th').nth(9).evaluate(el =>
    Math.round(el.getBoundingClientRect().width));

  const before = await w();
  await page.click('#procBtn-shipping');
  await page.waitForTimeout(250);
  const ship = await w();
  await page.click('#procBtn-winding');
  await page.waitForTimeout(250);
  const after = await w();

  expect(before, 'คอลัมน์ต้องกว้างจริง ไม่งั้นเทสนี้ไม่ได้วัดอะไร').toBeGreaterThan(100);
  expect(Math.abs(ship - before), `ขั้นส่งของ ${ship}px vs ขั้นอื่น ${before}px`).toBeLessThanOrEqual(8);
  expect(after, 'สลับกลับมาต้องเท่าเดิม').toBe(before);
});

test('ไล่เหตุผลด้วยลูกศรได้ — โฟกัสต้องไม่หลุดหลังบันทึก (G2)', async ({ page }) => {
  /* ⚠️ Chrome ยิง change **ทุกครั้งที่กดลูกศร** บน select ที่ยังไม่เปิดรายการ
   *    ตัวจับ change วาดตารางใหม่ อิลิเมนต์เดิมจึงหายไปพร้อมโฟกัส
   *    ผลที่ผู้ตรวจ #115 รันเจอ: ลูกศรครั้งแรกบันทึก "เครื่องเสีย" แล้ว activeElement กลายเป็น BODY
   *    ลูกศรครั้งที่สองจึงไม่ถึงช่องนี้อีกเลย = เหตุผลตัวที่ 2–8 เอื้อมไม่ถึงด้วยแป้นพิมพ์
   *    ต้องคว้าเมาส์ และค่าที่ค้างอยู่คือตัวแรกที่เขาไม่ได้ตั้งใจเลือก */
  await open(page, []);
  const notes = await page.evaluate(() => ENTRY_NOTES);

  await sel(page).focus();
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(250);
  expect((await liveRec(page))[0].note, 'ลูกศรครั้งแรกได้ตัวแรกของรายการ').toBe(notes[0]);
  expect(await page.evaluate(() => document.activeElement &&
    (document.activeElement.className + '|' + (document.activeElement.dataset.order || ''))),
    'โฟกัสต้องยังอยู่ที่ช่องเดิม ไม่ใช่หลุดไป BODY').toBe('row-note|' + OID);

  // ลูกศรครั้งต่อไปต้องเดินต่อได้จริง ไม่ใช่ค้างอยู่ที่ตัวแรก
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(250);
  expect((await liveRec(page))[0].note, 'ต้องเดินไปตัวที่สองได้').toBe(notes[1]);
  expect((await liveRec(page)).length, 'ยังเป็น record เดียว กุญแจเดิม (A2)').toBe(1);

  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(250);
  expect((await liveRec(page))[0].note, 'และไปตัวที่สามได้').toBe(notes[2]);
});

test('แถวที่ยกเลิกไว้ — เลือกเหตุผลเดิมของมันเอง ก็ต้องบอก ไม่ใช่เงียบ', async ({ page }) => {
  /* ด่าน "ค่าไม่เปลี่ยน" เคยมาก่อนด่าน voided · การเลือกค่าที่บังเอิญตรงกับเหตุผลเดิม
   * ของแถวที่ยกเลิกไว้จึงคืนค่าเงียบสนิท ไม่มีข้อความอะไร แล้วช่องเด้งกลับเป็น "— ไม่ระบุ —"
   * เอง (แถวที่ยกเลิกไม่เข้าดัชนี) · เลือกค่าอื่นได้ข้อความเตือน แต่ตัวที่ตรงกับของเก่าไม่ได้
   * = พฤติกรรมสองแบบบนการกดเดียวกัน (ผู้ตรวจ #115 รันเจอ) */
  await open(page, [rec({ voided: true, note: 'เครื่องเสีย' })]);
  await pick(page, 'เครื่องเสีย');            // ค่าเดียวกับของเดิมเป๊ะ

  await expect(noteMsgOf(page), 'ต้องบอกใต้ช่องของแถวนั้นว่าถูกยกเลิกไว้').toHaveText(VOIDED_MSG);
  await expect(page.locator('#toast'), 'ไม่ใช่ toast ล่างจออีกแล้ว').not.toContainText('ถูกยกเลิกไว้');
  const rows = await liveRec(page);
  expect(rows[0].voided, 'ต้องยังยกเลิกอยู่').toBe(true);
  expect(rows.length, 'ห้ามเกิดแถวใหม่').toBe(1);
});

test('เปลี่ยนเหตุผลของรายการที่มีอยู่แล้ว ต้องไม่วาดตารางใหม่ — แต่ตอนเกิดแถวใหม่ต้องวาด', async ({ page }) => {
  /* การกดลูกศรยิง change ทุกครั้ง ต่างจากช่องยอดที่ยิงครั้งเดียวตอนออกจากช่อง
   * ตารางขนาดของจริง (712 ใบ) วาดครั้งละ ~95 ms — ไล่เหตุผลจากตัวแรกถึงตัวท้าย
   * เคยเสียเวลาวาดตารางเปล่า ๆ เจ็ดรอบ ทั้งที่ไม่มีช่องไหนบนตารางเปลี่ยนเลย
   * (ผู้ตรวจ #115 วัดได้ 274 ms ต่อการกดลูกศรหนึ่งครั้งบนตาราง 712 ใบ)
   *
   * วัดด้วย "อิลิเมนต์เดิมยังเป็นอิลิเมนต์เดิมอยู่ไหม" — ตรงกว่าการจับเวลา และไม่แกว่งตามเครื่อง */
  const mark = () => sel(page).evaluate(el => { el.dataset.mark = 'เดิม'; });
  const stillSame = () => sel(page).evaluate(el => el.dataset.mark === 'เดิม');

  // 1) ยังไม่มีรายการ → เลือกแล้วต้องเกิดแถวใหม่ และตารางต้องถูกวาดใหม่จริง
  await open(page, []);
  await mark();
  await pick(page, 'เครื่องเสีย');
  expect(await stillSame(), 'แถวยอด 0 เพิ่งเกิด ช่องยอดวันนี้เปลี่ยน ตารางต้องถูกวาดใหม่').toBe(false);
  // ⚠️ ช่องยอดวันนี้ของขั้นที่ไม่ใช่ส่งของเป็น <input> ค่าจึงอยู่ที่ value ไม่ใช่ข้อความในเซลล์
  expect(await page.locator('#entryTable input.row-input').first().inputValue(),
    'ช่องยอดวันนี้ต้องโชว์ 0 ที่เพิ่งเกิด').toBe('0');

  // 2) มีรายการแล้ว → เปลี่ยนเหตุผลต้องไม่วาดใหม่
  await mark();
  await pick(page, 'คนไม่พอ');
  expect(await stillSame(), 'ไม่มีช่องไหนบนตารางเปลี่ยน ไม่ต้องวาดใหม่').toBe(true);
  expect((await liveRec(page))[0].note, 'แต่ต้องบันทึกจริง').toBe('คนไม่พอ');

  // 3) ถูกปฏิเสธ → ต้องวาดใหม่เพื่อดีดช่องกลับ ไม่ใช่ปล่อยให้จอโชว์ค่าที่ไม่ได้บันทึก
  await page.evaluate(() => { state.records[0].voided = true; });
  await mark();
  await pick(page, 'ขาดวัตถุดิบ');
  expect(await stillSame(), 'ถูกปฏิเสธ ต้องดีดช่องกลับ').toBe(false);
  expect(await sel(page).inputValue(), 'ช่องต้องกลับไปตรงกับข้อมูล').toBe('');
  await expect(noteMsgOf(page), 'และต้องบอกเหตุใต้ช่อง ไม่ใช่ดีดกลับเงียบ ๆ').toHaveText(VOIDED_MSG);
});

test('เปลี่ยนจากค่าเดิมนอกรายการไปค่าในรายการ ตัวเลือก "(ค่าเดิม)" ต้องหายไปจากรายการ', async ({ page }) => {
  /* ตัวเลือก "(ค่าเดิม)" ถูกวาดไว้เฉพาะตอนที่มันเป็นค่าปัจจุบันของแถว
   * ถ้าเปลี่ยนไปค่าอื่นแล้วไม่วาดตารางใหม่ มันจะค้างอยู่ในรายการ แล้วถ้าคนเลือกย้อนกลับไปหามัน
   * จะได้ข้อความ "เหตุผลนี้ไม่อยู่ในรายการ" ทั้งที่มันอยู่บนจอตรงหน้า
   * = จอกับพฤติกรรมไม่ตรงกัน ซึ่งเป็นสิ่งที่การประหยัดการวาดใหม่ต้องไม่สร้างขึ้นมา (ผู้ตรวจ #115) */
  await open(page, [rec({ note: 'รอไฟฟ้า' })]);
  expect((await sel(page).locator('option').allInnerTexts()).join('|'),
    'ตอนแรกต้องมีตัวเลือกค่าเดิมให้เห็น').toContain('ค่าเดิม');

  await pick(page, 'คนไม่พอ');
  expect((await sel(page).locator('option').allInnerTexts()).join('|'),
    'เปลี่ยนไปค่าอื่นแล้ว ตัวเลือกค่าเดิมต้องไม่ค้างอยู่').not.toContain('ค่าเดิม');
  expect((await liveRec(page))[0].note, 'และต้องบันทึกค่าใหม่จริง').toBe('คนไม่พอ');
});

test('ล้างค่าเดิมนอกรายการเป็น "ไม่ระบุ" ตัวเลือก "(ค่าเดิม)" ก็ต้องหายไปเหมือนกัน', async ({ page }) => {
  /* ทางที่สองของเงื่อนไขเดียวกัน — ข้อก่อนหน้าครอบแค่ "เปลี่ยนไปค่าในรายการ"
   * ผู้ตรวจ #115 ชี้ว่าทางล้างค่ายังไม่มีเทสคุม ทั้งที่โค้ดเดียวกันตัดสินทั้งสองทาง */
  await open(page, [rec({ note: 'รอไฟฟ้า' })]);
  await pick(page, '');

  expect((await sel(page).locator('option').allInnerTexts()).join('|'),
    'ล้างแล้ว ตัวเลือกค่าเดิมต้องไม่ค้างอยู่').not.toContain('ค่าเดิม');
  const rows = await liveRec(page);
  expect(rows[0].note, 'เหตุผลต้องว่างจริง').toBe('');
  expect(Number(rows[0].qty), 'ยอดต้องไม่ถูกแตะ').toBe(500);
  expect(rows.length, 'B1 — ไม่ลบแถว').toBe(1);
});

test('ใส่เหตุผลอย่างเดียว ต้องไม่เปลี่ยนชื่อเครื่องที่คีย์ยอด', async ({ page }) => {
  /* คอลัมน์ในหน้าแก้ไขรายการชื่อ "เครื่องที่กรอก" และสิ่งที่คนไปหาคำตอบคือใครคีย์ยอดจำนวนนี้
   * ถ้าอีกคนมาเลือกเหตุผลให้แถวนั้นแล้วชื่อเครื่องเปลี่ยนตาม คำตอบนั้นผิดโดยไม่มีใครรู้
   * ต่างจากการพิมพ์ยอดทับ ซึ่งทับชื่อได้ถูกต้องเพราะคนนั้นคีย์ยอดใหม่จริง (ผู้ตรวจ #115) */
  await open(page, [rec({ deviceName: 'เครื่องไลน์ A' })]);
  await pick(page, 'เครื่องเสีย');

  const rows = await liveRec(page);
  expect(rows[0].deviceName, 'ต้องยังเป็นเครื่องที่คีย์ยอดไว้').toBe('เครื่องไลน์ A');
  expect(rows[0].note, 'แต่เหตุผลต้องถูกบันทึก').toBe('เครื่องเสีย');
});

test('แถวที่เกิดจากการเลือกเหตุผล ยังต้องบันทึกชื่อเครื่องตามปกติ', async ({ page }) => {
  /* คนที่เลือกเหตุผลตอนยังไม่มีรายการ คือคนที่สร้างแถวนั้นขึ้นมาจริง ชื่อเครื่องจึงต้องเป็นของเขา
   *
   * ⚠️ ต้องเป็นเทสแยก ห้ามต่อท้ายข้อข้างบน — เรียก open() รอบสองในเทสเดียวกันจะได้ข้อมูลเก่า
   *    เพราะของที่บันทึกไว้ใน IndexedDB ชนะ seed ใน localStorage (ดูคอมเมนต์ของ open()) */
  await open(page, []);
  await pick(page, 'คนไม่พอ');
  expect((await liveRec(page))[0].deviceName, 'แถวที่สร้างใหม่ต้องมีชื่อเครื่อง').toBe('เครื่องวางแผน');
});

test('คำบอกที่มาของยอด ต้องเทียบผ่านค่าคงที่ ไม่ใช่ข้อความดิบที่กระจายอยู่', async () => {
  /* ⚠️ ด่านนี้คือสิ่งที่ทำให้ด่าน "ห้ามเหตุผลซ้ำกับคำบอกที่มา" มีผลจริง
   *
   *    ด่านนั้นอ่าน ENTRY_NOTES กับ SOURCE_* จากหน้าเว็บมาเทียบกัน — ถ้ามีที่ไหนเทียบ note
   *    กับ **ข้อความดิบ** แทนที่จะใช้ค่าคงที่ วันที่ใครแก้ถ้อยคำในค่าคงที่ ที่นั่นจะหลุดจากกัน
   *    ตัวกรอง "กรอกมือ" จะพังเงียบ ทั้งที่ด่านนั้นยังเขียว (ผู้ตรวจ #115 พบสามจุดในโค้ดเดิม)
   *
   *    อ่านซอร์สที่เบราว์เซอร์โหลดจริง (tests/app-source.js) ย้ายโค้ดไปไฟล์ไหนก็ยังเห็น */
  const src = appSource();
  for (const word of ['นำเข้าจากใบส่งงาน', 'จากใบส่งสินค้า']) {
    const hits = src.split("'" + word + "'").length - 1;
    expect(hits, `"${word}" ต้องมีเป็นข้อความดิบที่เดียว คือบรรทัดที่ประกาศค่าคงที่`).toBe(1);

    /* ⚠️ ด่านข้างบนนับเฉพาะอัญประกาศ**เดี่ยว** — เขียนด้วยอัญประกาศคู่หรือ backtick
     *    มันมองไม่เห็น (ผู้ตรวจ #115 วัดขอบนี้มา) · จะนับทุกแบบก็ไม่ได้ เพราะคอมเมนต์
     *    ในโค้ดอ้างคำพวกนี้ด้วยอัญประกาศคู่อยู่แล้ว แล้วด่านจะแดงเพราะคำอธิบาย ไม่ใช่เพราะโค้ด
     *    จึงเล็งที่อันตรายจริงแทน: **การเปรียบเทียบกับข้อความดิบ** ไม่ว่าจะอัญประกาศแบบไหน */
    const cmp = new RegExp('[=!]==?\\s*[\'"`]' + word, 'g');
    expect((src.match(cmp) || []).join(' · '),
      `ห้ามเทียบ note กับข้อความดิบ "${word}" — ให้ใช้ค่าคงที่`).toBe('');
  }
});

// ── เหตุผลต่อเนื่องข้ามวัน (เจ้าของสั่ง 29 ต.ค. 2026) ──────────────────────
//
// ของเดิมหายทุกครั้งที่เปลี่ยนวัน เพราะหมายเหตุผูกกับกุญแจ orderId|process|date
// ตอนนี้วันที่ยังไม่ได้ใส่เอง จะ **โชว์** เหตุผลล่าสุดที่ยังค้างอยู่ของใบ+ขั้นนั้น
// จนกว่าจะมีคนเลือกใหม่ หรือเลือกคำปิดเรื่อง
//
// ⚠️ เป็นการ "โชว์" ไม่ใช่ "บันทึกซ้ำทุกวัน" — ถ้าบันทึกซ้ำจะเกิดรายการยอด 0
//    ของทุกใบทุกวัน ซึ่งทำให้ข้อมูลบวมและรายงานอ่านว่าผลิต 0 ทั้งที่ไม่มีใครแตะ

/** วันถัดจาก DATE — ใช้ทดสอบการข้ามวัน */
const DAY2 = '2026-08-30';
const DAY0 = '2026-08-28';

/** เลื่อนวันบนจอ แล้วรอให้ตารางวาดใหม่ */
async function goDay(page, d) {
  await page.fill('#entryDate', d);
  await page.waitForTimeout(250);
}

test('เหตุผลของเมื่อวาน ต้องตามมาโชว์ในวันถัดไป พร้อมบอกว่ามาจากวันไหน', async ({ page }) => {
  await open(page, [rec({ note: 'เครื่องเสีย' })]);
  await goDay(page, DAY2);

  const box = sel(page);
  expect(await box.inputValue(), 'ข้อมูลของวันนี้ยังว่าง ค่าที่เลือกจึงต้องเป็นค่าว่าง').toBe('');
  const shown = (await box.locator('option:checked').innerText()).trim();
  expect(shown, 'แต่ต้องเห็นเหตุผลที่ค้างอยู่').toContain('เครื่องเสีย');
  // fmtDateTH คืนปี ค.ศ. ไม่ใช่ พ.ศ.
  expect(shown, 'และต้องบอกว่ามาจากวันไหน').toContain('29/08');   // ป้ายใช้รูปสั้น ตัวเต็มอยู่ใน title
  await expect(box, 'ต้องดูต่างจากของที่ใส่เองวันนี้').toHaveClass(/carried/);

  // ⚠️ แค่ดู ต้องไม่เกิดรายการใหม่ของวันนี้
  const st = await readState(page);
  expect(st.records.length, 'การโชว์ต่อเนื่องต้องไม่บันทึกอะไรเพิ่ม').toBe(1);
  expect(st.records[0].date).toBe(DATE);
});

test('เลือกเหตุผลใหม่ในวันถัดไป ต้องบันทึกของวันนั้น ไม่ไปแก้ของวันเก่า', async ({ page }) => {
  await open(page, [rec({ note: 'เครื่องเสีย' })]);
  await goDay(page, DAY2);
  await pick(page, 'ขาดวัตถุดิบ');

  const st = await readState(page);
  const byDate = {};
  st.records.filter(r => r.orderId === OID).forEach(r => { byDate[r.date] = r; });
  expect(byDate[DATE].note, 'ของวันเก่าต้องไม่ถูกแตะ').toBe('เครื่องเสีย');
  expect(byDate[DAY2].note, 'ของวันใหม่ต้องเป็นค่าที่เพิ่งเลือก').toBe('ขาดวัตถุดิบ');
  expect(Number(byDate[DAY2].qty), 'วันใหม่ยังไม่ได้คีย์ยอด จึงเป็น 0').toBe(0);
});

test('กดปิดเรื่องแล้ว วันถัด ๆ ไปต้องไม่ตามมาอีก', async ({ page }) => {
  await open(page, [rec({ note: 'เครื่องเสีย' })]);
  await goDay(page, DAY2);
  await pick(page, 'เคลียร์แล้ว');

  // วันที่กดปิด ยังเห็นคำปิดอยู่ — เป็นหลักฐานว่าใครปิดเมื่อไหร่
  expect(await sel(page).inputValue(), 'วันที่กดปิดต้องเก็บคำปิดไว้').toBe('เคลียร์แล้ว');

  await goDay(page, '2026-08-31');
  const box = sel(page);
  expect(await box.inputValue(), 'วันถัดไปต้องว่าง').toBe('');
  expect((await box.locator('option:checked').innerText()).trim(),
    'และต้องไม่เห็นเหตุผลเก่าตามมาอีก').toBe('— ไม่ระบุ —');
  await expect(box, 'และต้องไม่ติดป้ายต่อเนื่อง').not.toHaveClass(/carried/);
});

test('ย้อนไปดูวันก่อนหน้า ต้องไม่เห็นเหตุผลที่เพิ่งใส่ทีหลัง (C1)', async ({ page }) => {
  /* ⚠️ ถ้าไม่กรองวัน จอจะเล่าอดีตด้วยข้อมูลของอนาคต — คนย้อนไปดูว่า "วันนั้นเกิดอะไร"
   *    แล้วเห็นเหตุผลที่เพิ่งใส่เมื่อวาน จะสรุปผิดว่าวันนั้นก็เครื่องเสียเหมือนกัน */
  await open(page, [rec({ note: 'เครื่องเสีย' })]);
  await goDay(page, DAY0);

  const box = sel(page);
  expect(await box.inputValue()).toBe('');
  expect((await box.locator('option:checked').innerText()).trim(),
    'วันก่อนหน้าต้องไม่เห็นเหตุผลของวันหลัง').toBe('— ไม่ระบุ —');
});

test('เหตุผลต้องไม่ข้ามขั้นตอน และไม่ข้ามใบ', async ({ page }) => {
  await open(page, [rec({ note: 'เครื่องเสีย' })]);
  await goDay(page, DAY2);
  expect((await sel(page).locator('option:checked').innerText()).trim(),
    'ขั้นเดิมต้องเห็น').toContain('เครื่องเสีย');

  await page.click('#procBtn-assembly');
  await page.waitForTimeout(250);
  expect((await sel(page).locator('option:checked').innerText()).trim(),
    'ขั้นอื่นต้องไม่เห็น').toBe('— ไม่ระบุ —');
});

test('รายการที่ถูกยกเลิก ต้องไม่ส่งเหตุผลต่อไปวันถัดไป (B1)', async ({ page }) => {
  /* ยกเลิกรายการ = ถอนสิ่งที่บันทึกไว้ · ถ้าเหตุผลของมันยังตามไปวันถัด ๆ ไป
   * การยกเลิกก็ไม่มีผลจริงในสายตาคนใช้ */
  await open(page, [rec({ note: 'เครื่องเสีย', voided: true })]);
  await goDay(page, DAY2);
  expect((await sel(page).locator('option:checked').innerText()).trim(),
    'ของที่ยกเลิกไว้ต้องไม่ตามมา').toBe('— ไม่ระบุ —');
});

test('รายการที่คีย์ยอดตามปกติ (หมายเหตุว่าง) ต้องไม่ปิดเรื่องที่ยังค้างอยู่', async ({ page }) => {
  /* ⚠️ กับดักหลักของกติกานี้ — รายการที่เกิดจากการคีย์ยอดมี note ว่าง
   *    ถ้านับว่าว่าง = ปิดเรื่อง เรื่องที่ยังไม่จบจะหายทุกวันที่มีคนคีย์ยอด ซึ่งคือทุกวัน
   *    ต้องปิดด้วยการเลือกคำปิดเท่านั้น */
  await open(page, [rec({ note: 'เครื่องเสีย' }),
                    rec({ id: 'R9', date: DAY2, qty: 300, note: '' })]);
  await goDay(page, '2026-08-31');
  expect((await sel(page).locator('option:checked').innerText()).trim(),
    'เรื่องเดิมต้องยังค้างอยู่').toContain('เครื่องเสีย');
});

test('ใส่เหตุผลของวันนี้เอง ต้องชนะของที่ค้างมา และไม่ติดป้ายต่อเนื่อง', async ({ page }) => {
  await open(page, [rec({ note: 'เครื่องเสีย' }),
                    rec({ id: 'R9', date: DAY2, qty: 300, note: 'คนไม่พอ' })]);
  await goDay(page, DAY2);

  const box = sel(page);
  expect(await box.inputValue(), 'ต้องเป็นของวันนี้').toBe('คนไม่พอ');
  await expect(box, 'ไม่ใช่ของที่สืบทอดมา').not.toHaveClass(/carried/);
});

test('ล้างเหตุผลของวันนี้ เรื่องที่ยังค้างอยู่ต้องกลับมาโชว์ทันที ไม่ต้องสลับวัน', async ({ page }) => {
  /* ⚠️ กรณีที่สี่ที่ต้องวาดตารางใหม่ (ผู้ตรวจ #117 รันเจอ)
   *    ข้อมูลของวันนี้ว่างแล้ว ช่องจึงต้องกลับไปโชว์เรื่องที่ค้างจากวันก่อน
   *    ถ้าไม่วาดใหม่ ช่องค้างเป็น "— ไม่ระบุ —" = จอบอกว่าไม่มีอะไรค้าง ทั้งที่เรื่องเดิมยังไม่ปิด
   *    และคนที่เพิ่งล้างช่องเองคือคนที่อ่านผิดง่ายที่สุด */
  await open(page, [rec({ note: 'เครื่องเสีย' }),
                    rec({ id: 'R9', date: DAY2, qty: 300, note: 'คนไม่พอ' })]);
  await goDay(page, DAY2);
  expect(await sel(page).inputValue(), 'ตั้งต้นเป็นของวันนี้').toBe('คนไม่พอ');

  await pick(page, '');   // ล้างของวันนี้

  const box = sel(page);
  expect((await box.locator('option:checked').innerText()).trim(),
    'ต้องกลับไปโชว์เรื่องที่ค้างทันที').toContain('เครื่องเสีย');
  await expect(box, 'และต้องติดป้ายว่าต่อเนื่อง').toHaveClass(/carried/);
  const rows = (await readState(page)).records.filter(r => r.date === DAY2);
  expect(rows[0].note, 'ข้อมูลของวันนี้ต้องว่างจริง').toBe('');
  expect(Number(rows[0].qty), 'ยอดต้องไม่ถูกแตะ').toBe(300);
});

test('ป้ายสืบทอดต้องอ่านได้จริงบนจอ ไม่ใช่ถูกตัดจนวันที่หาย', async ({ page }) => {
  /* ⚠️ ใบนี้อ้างเองว่า "ต้องบอกด้วยว่ามาจากวันไหน" แต่ผู้ตรวจ #117 วัดแล้วพบว่า
   *    ช่องกว้าง 160px ตัดวันที่ทิ้งเกือบทุกคำ — คำอ้างจึงเหลืออยู่แค่ใน title ที่ต้องเอาเมาส์ไปชี้
   *    วัดความกว้างข้อความจริงด้วยฟอนต์ที่ใช้อยู่ เทียบกับที่ว่างในช่อง (หัก padding กับลูกศร)
   *
   * ⚠️ เหตุผลที่ยาวที่สุด (รองาน/รอชิ้นส่วนจากขั้นก่อน) ยังถูกตัดโดยรู้ตัว — ตัวเต็มอยู่ใน title
   *    ข้อนี้จึงวัดเหตุผลขนาดกลางซึ่งเป็นกรณีส่วนใหญ่ */
  /* ⚠️ ต้องใช้เหตุผลที่ยาวพอจะแยกสองกรณีจริง — วัดมาแล้วป้ายกว้าง 85–209px
   *    ส่วนที่ว่างในช่องคือ ~132px ที่กล่อง 160px และ ~182px ที่ 210px
   *    คำสั้น (ขาดวัตถุดิบ 119px) พอดีทั้งสองกรณี เทสจะเขียวโดยไม่ได้วัดอะไร
   *    'หยุดงาน/วันหยุด' (146px) พอดีเฉพาะกล่องใหญ่ จึงเป็นตัวที่แยกได้ */
  await open(page, [rec({ note: 'หยุดงาน/วันหยุด' })]);
  await goDay(page, DAY2);

  const m = await sel(page).evaluate(el => {
    const cs = getComputedStyle(el);
    const c = document.createElement('canvas').getContext('2d');
    c.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    return {
      text: el.options[el.selectedIndex].text,
      w: c.measureText(el.options[el.selectedIndex].text).width,
      // ที่ว่างจริง = ความกว้างใน border ลบ padding สองข้าง ลบที่ของลูกศร select (~20px)
      avail: el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 20
    };
  });
  expect(m.text, 'ต้องเป็นป้ายสืบทอดที่มีวันที่').toContain('29/08');
  expect(m.w, `ป้าย "${m.text}" กว้าง ${Math.round(m.w)}px แต่ช่องมีที่ ${Math.round(m.avail)}px`)
    .toBeLessThanOrEqual(m.avail);
});

test('เลือกเหตุผลให้วันนี้บนแถวที่คีย์ยอดไว้แล้ว ป้ายสืบทอดต้องหายทันที', async ({ page }) => {
  /* ⚠️ ทางกลับของข้อข้างบน และเป็น **เส้นทางที่คนใช้จริงมากที่สุด**:
   *    คีย์ยอดไว้ก่อน (record มีอยู่ หมายเหตุว่าง) แล้วค่อยใส่เหตุผล
   *    ถ้าไม่วาดใหม่ ช่องจะค้างเป็นตัวเอียงสีจางพร้อม tooltip ของวันเก่า ทั้งที่เป็นของวันนี้แล้ว
   *    (ผู้ตรวจ #117 รันเจอ · ตรวจสไตล์จริงด้วย ไม่ใช่แค่คลาส เพราะคลาสคือสิ่งที่เราตั้งเอง)
   *
   * ⚠️ ต้องเดินผ่านตัวจับ change จริง — เทสที่ยัดสถานะไว้ให้สำเร็จแล้วค่อยวาด
   *    จะไม่เคยแตะเงื่อนไขนี้เลย */
  await open(page, [rec({ note: 'เครื่องเสีย' }),
                    rec({ id: 'R9', date: DAY2, qty: 300, note: '' })]);
  await goDay(page, DAY2);
  await expect(sel(page), 'ตั้งต้นต้องเป็นป้ายสืบทอด').toHaveClass(/carried/);

  await pick(page, 'คนไม่พอ');

  const box = sel(page);
  await expect(box, 'เลือกของวันนี้แล้ว ต้องไม่ใช่ป้ายสืบทอดอีก').not.toHaveClass(/carried/);
  const look = await box.evaluate(el => ({
    italic: getComputedStyle(el).fontStyle,
    title: el.getAttribute('title') || '',
    first: el.options[0].text
  }));
  expect(look.italic, 'ต้องไม่เอียงแล้ว').toBe('normal');
  expect(look.title, 'tooltip ของวันเก่าต้องไม่ค้าง').toBe('');
  expect(look.first, 'ตัวเลือกแรกต้องกลับเป็นไม่ระบุ').toBe('— ไม่ระบุ —');

  const rows = (await readState(page)).records.filter(r => r.date === DAY2);
  expect(rows[0].note).toBe('คนไม่พอ');
  expect(Number(rows[0].qty), 'ยอดต้องไม่ถูกแตะ').toBe(300);
});

test('หมายเหตุที่มีแต่ช่องว่าง ต้องไม่ตามไปวันถัดไป', async ({ page }) => {
  /* ค่านี้ช่องเขียนเองสร้างไม่ได้ มาจากข้อมูลภายนอก (เซลล์ในชีตที่มีสเปซ · การรวมไฟล์)
   * ถ้าไม่ตัด ป้ายจะเป็น "↩    · 29/08" คือเอียงสีจางแต่ไม่มีเหตุผลให้อ่าน
   * แล้วตามไปทุกวันจนกว่าจะมีคนกดปิด — การสืบทอดทำให้ของเสียชิ้นเดียวกวนได้ยาวกว่าเดิมมาก */
  await open(page, [rec({ note: '   ' })]);
  await goDay(page, DAY2);

  const box = sel(page);
  expect((await box.locator('option:checked').innerText()).trim(),
    'ต้องไม่ขึ้นป้ายที่ไม่มีอะไรให้อ่าน').toBe('— ไม่ระบุ —');
  await expect(box, 'และต้องไม่ติดคลาสสืบทอด').not.toHaveClass(/carried/);
});

test('หมายเหตุช่องว่างของวันนี้ ต้องไม่บังเรื่องที่ยังค้างอยู่', async ({ page }) => {
  /* ⚠️ รูที่คอมมิตก่อนหน้าสร้างเอง — ฝั่งดัชนีข้ามหมายเหตุช่องว่างไปแล้ว
   *    แต่ฝั่งที่ตัดสินว่า "วันนี้ใส่เองแล้วหรือยัง" ยังนับช่องว่างว่าใส่แล้ว
   *    ผลคือวันที่บังเอิญมีหมายเหตุช่องว่าง จะบังเรื่องที่ค้างอยู่ไปหนึ่งวัน (ผู้ตรวจ #117) */
  await open(page, [rec({ note: 'เครื่องเสีย' }),
                    rec({ id: 'R9', date: DAY2, qty: 300, note: '  ' })]);
  await goDay(page, DAY2);

  const box = sel(page);
  expect((await box.locator('option:checked').innerText()).trim(),
    'เรื่องของวันก่อนต้องยังโชว์').toContain('เครื่องเสีย');
  await expect(box).toHaveClass(/carried/);
});

test('คำปิดที่ติดช่องว่างมาจากข้อมูลภายนอก ต้องยังปิดเรื่องได้', async ({ page }) => {
  await open(page, [rec({ note: ' เคลียร์แล้ว ' })]);
  await goDay(page, DAY2);

  const box = sel(page);
  expect((await box.locator('option:checked').innerText()).trim(),
    'ปิดแล้วต้องไม่ตามมา').toBe('— ไม่ระบุ —');
  await expect(box).not.toHaveClass(/carried/);
});

// ── ตัวบันทึกแบบใหม่ (11 ธ.ค. 2569 · ใบ ② ของชุด "ช่องเหตุผลพิมพ์เอง") ────────────────
//
// เจ้าของกลับคำ 30 ต.ค. ให้พิมพ์เหตุผลเองได้ · ใบนี้เปลี่ยนแค่ตัวบันทึก หน้าจอยังเป็นช่องเลือก
// `saveEntryNote()` คืน {ok, redraw, why} · ข้อความปฏิเสธขึ้นใต้ช่องของแถวนั้น แทน toast ล่างจอ

test('ตัวบันทึกรับข้อความที่พิมพ์เอง — ตัดช่องว่างหัวท้าย และบอกว่าต้องวาดใหม่ไหมตามสถานะ', async ({ page }) => {
  await open(page, []);
  const save = v => page.evaluate(([oid, v, d]) => saveEntryNote(oid, 'winding', d, { note: v }), [OID, v, DATE]);

  expect(await save('  รอไฟ 3 ชม.  '), 'แถวยังไม่มี record → เกิด record ยอด 0 (คำตัดสิน 27 ต.ค.) ต้องวาดใหม่')
    .toEqual({ ok: true, changed: true, redraw: true });
  let rows = await liveRec(page);
  expect(rows.length).toBe(1);
  expect(rows[0].note, 'ต้องตัดช่องว่างหัวท้ายก่อนบันทึก').toBe('รอไฟ 3 ชม.');
  expect(Number(rows[0].qty), 'ยอดต้องเป็น 0').toBe(0);

  expect(await save('รอไฟ 3 ชม. '), 'ค่าเดิม (ต่างแค่ช่องว่าง) = ไม่เขียน ไม่วาด').toEqual({ ok: true, changed: false, redraw: false });
  /* ⚠️ ตราบที่ยังเป็นช่องเลือก ค่าเดิมนอกรายการต้องวาดใหม่เสมอ — ตัวเลือก "(ค่าเดิม)" ต้องหาย
   *    (ข้อ "เปลี่ยนจากค่าเดิมนอกรายการ…" ข้างบน) · ใบที่เปลี่ยนเป็นช่องพิมพ์จะถอดเงื่อนไขนี้ แล้วข้อนี้ต้องแก้ตาม */
  expect(await save('เครื่องเสีย'), 'ค่าเดิมนอกรายการ → คำในรายการ: ยังต้องวาดใหม่').toEqual({ ok: true, changed: true, redraw: true });
  expect(await save('คนไม่พอ'), 'ข้อความ → ข้อความ: เขียนแล้ว แต่สถานะไม่เปลี่ยน ไม่ต้องวาด').toEqual({ ok: true, changed: true, redraw: false });
  expect((await liveRec(page))[0].note).toBe('คนไม่พอ');

  const closed = await page.evaluate(() => NOTE_CLEARED);
  expect(await save(closed), 'ข้อความ → คำปิด: สถานะเปลี่ยน ต้องวาดใหม่').toEqual({ ok: true, changed: true, redraw: true });
  expect(await save(''), 'คำปิด → ว่าง: ป้ายสืบทอดต้องกลับมา ต้องวาดใหม่').toEqual({ ok: true, changed: true, redraw: true });
  rows = await liveRec(page);
  expect(rows.length, 'B1 — ล้างแล้ว record ยอด 0 ยังอยู่').toBe(1);
  expect(rows[0].note).toBe('');
});

test('เรียกตัวบันทึกตรงด้วยข้อความยาวเกิน 100 ตัว ต้องถูกปฏิเสธ ไม่มีอะไรถูกเขียน', async ({ page }) => {
  /* บนจอไปไม่ถึง เพราะช่องพิมพ์จะมี maxlength · ด่านนี้กันทางที่เรียกฟังก์ชันตรง (เกณฑ์ 10) */
  await open(page, [rec({ note: 'เครื่องเสีย' })]);
  expect(await page.evaluate(() => NOTE_MAX)).toBe(100);
  const save = v => page.evaluate(([oid, v, d]) => saveEntryNote(oid, 'winding', d, { note: v }), [OID, v, DATE]);

  expect(await save('ก'.repeat(150))).toEqual({ ok: false, why: 'long' });
  expect(await save('ก'.repeat(101)), 'ขอบ — 101 ตัวต้องตก').toEqual({ ok: false, why: 'long' });
  const rows = await liveRec(page);
  expect(rows[0].note, 'ห้ามเขียนทับ').toBe('เครื่องเสีย');
  expect(rows[0]._dirty, 'ห้ามถูกส่งขึ้นเซิร์ฟเวอร์').toBe(false);

  expect((await save('ข'.repeat(100))).ok, 'ขอบ — 100 ตัวพอดีต้องผ่าน ด่านต้องไม่ตึงเกิน').toBe(true);
  expect((await liveRec(page))[0].note).toBe('ข'.repeat(100));
});

test('ตัวบันทึกต้องปฏิเสธคำที่ระบบใช้บอกที่มาของยอด แม้มีช่องว่างหัวท้าย', async ({ page }) => {
  /* note ทำสองหน้าที่ — ซ้ำกับคำบอกที่มาแล้วคอลัมน์แหล่งที่มากับตัวกรอง "กรอกมือ" พังเงียบ
   * อ่านสองคำจากหน้าเว็บจริง ไม่เขียนข้อความดิบในเทส (กฎเดียวกับข้อ "เทียบผ่านค่าคงที่") */
  await open(page, []);
  const words = await page.evaluate(() => [SOURCE_SHIP_IMPORT, SOURCE_DELIVERY]);
  for (const w of words) {
    for (const v of [w, '  ' + w + ' ']) {
      const res = await page.evaluate(([oid, v, d]) => saveEntryNote(oid, 'winding', d, { note: v }), [OID, v, DATE]);
      expect(res, `"${v}" ต้องถูกปฏิเสธ`).toEqual({ ok: false, why: 'reserved' });
    }
  }
  expect((await liveRec(page)).length, 'แถวที่ยังไม่มี record ต้องไม่เกิด record ยอด 0').toBe(0);
});

test('ข้อความเตือนใต้ช่องหายเมื่อเปลี่ยนวันหรือขั้น และหายเมื่อแถวนั้นบันทึกได้', async ({ page }) => {
  await open(page, [rec({ voided: true })]);
  const colW = () => page.locator('#entryTable thead th').nth(9).evaluate(el =>
    Math.round(el.getBoundingClientRect().width));
  const before = await colW();

  await pick(page, 'เครื่องเสีย');
  await expect(noteMsgOf(page)).toHaveText(VOIDED_MSG);
  expect(await colW(), 'บรรทัดเตือนต้องไม่ดันคอลัมน์ให้กว้างขึ้น (กับดัก #110)').toBe(before);

  await goDay(page, DAY2);
  await expect(page.locator('#entryTable .note-msg'), 'เปลี่ยนวันแล้วต้องหาย').toHaveCount(0);
  await goDay(page, DATE);
  await expect(page.locator('#entryTable .note-msg'), 'กลับมาวันเดิมก็ต้องไม่โผล่กลับมา').toHaveCount(0);

  await pick(page, 'คนไม่พอ');
  await expect(noteMsgOf(page)).toHaveText(VOIDED_MSG);
  await page.click('#procBtn-assembly');
  await page.waitForTimeout(250);
  await page.click('#procBtn-winding');
  await page.waitForTimeout(250);
  await expect(page.locator('#entryTable .note-msg'), 'สลับขั้นไปกลับแล้วต้องหาย').toHaveCount(0);

  // บันทึกได้แล้ว ข้อความปฏิเสธเก่าของแถวนั้นต้องไม่ค้าง
  await pick(page, 'เครื่องเสีย');
  await expect(noteMsgOf(page)).toHaveCount(1);
  await page.evaluate(() => { state.records[0].voided = false; });
  await pick(page, 'ขาดวัตถุดิบ');
  await expect(page.locator('#entryTable .note-msg'), 'บันทึกสำเร็จแล้วต้องหาย').toHaveCount(0);
  expect((await liveRec(page))[0].note).toBe('ขาดวัตถุดิบ');
});

test('ข้อความเตือนใต้ช่องต้องไม่โผล่ที่แถวอื่น', async ({ page }) => {
  const second = Object.assign({}, ORDERS[0], { id: 'PO-B002|9000000003', poNo: 'PO-B002', pn: '9000000003' });
  await open(page, [rec({ voided: true })], [ORDERS[0], second]);
  expect(await page.locator('#entryTable select.row-note').count(), 'ต้องมีสองแถวจริง').toBe(2);

  await pick(page, 'เครื่องเสีย');
  await expect(page.locator('#entryTable .note-msg'), 'ขึ้นแถวเดียว').toHaveCount(1);
  await expect(noteMsgOf(page), 'และเป็นแถวที่ถูกปฏิเสธ').toHaveText(VOIDED_MSG);
});

test('โฟกัสค้างที่ช่องเหตุผล แล้วรอบซิงค์วาดตารางใหม่ — โฟกัสต้องไม่ตกไป BODY (G2)', async ({ page }) => {
  /* รอบซิงค์ (doSync → renderAll) เขียนทับทั้งตารางทุกครั้งที่เครื่องอื่นคีย์ยอด (เกณฑ์ 18) */
  await open(page, [rec()]);
  await sel(page).focus();
  await sel(page).evaluate(el => { el.dataset.mark = 'เดิม'; });
  await page.evaluate(() => renderAll());

  expect(await sel(page).evaluate(el => el.dataset.mark || ''),
    'ตารางต้องถูกวาดใหม่จริง ไม่งั้นเทสนี้ไม่ได้วัดอะไร').toBe('');
  expect(await page.evaluate(() => document.activeElement &&
    (document.activeElement.className + '|' + (document.activeElement.dataset.order || ''))),
    'โฟกัสต้องกลับมาที่ช่องเหตุผลของใบเดิม').toBe('row-note|' + OID);
});

test('รอบซิงค์วาดใหม่ตอนโฟกัสอยู่ที่ช่องยอด — ห้ามคืนโฟกัสให้ช่องยอด', async ({ page }) => {
  /* 🚨 ตัวเลขที่พิมพ์ค้างหายไปกับการวาดแล้ว ถ้าโฟกัสกลับมาที่ช่องเปล่า คนพิมพ์ "3" ต่อจาก "12"
   *    ที่หายไป จะบันทึก 3 แทน 123 โดยไม่มีอะไรฟ้อง · การคืนโฟกัสครอบเฉพาะช่องเหตุผล */
  await open(page, [rec()]);
  await page.locator('#entryTable input.row-input').first().focus();
  await page.evaluate(() => renderAll());
  expect(await page.evaluate(() => document.activeElement.matches('#entryTable input.row-input')),
    'ช่องยอดต้องไม่ได้โฟกัสคืน').toBe(false);
});

test('ขั้นที่โฟกัสอยู่ถูกซ่อนจากเครื่องอื่น — ต้องไม่คืนโฟกัสให้ช่องของใบเดียวกันในขั้นอื่น (A2 · G2)', async ({ page }) => {
  /* ผลตรวจ codex: renderProcessControls() สลับไปขั้นแรกใต้มือ ถ้าคืนโฟกัสด้วยใบอย่างเดียว
   * ช่องของใบเดียวกันในขั้น Winding ได้โฟกัส แล้วลูกศรถัดไปบันทึกเหตุผลลงขั้นที่คนไม่ได้เลือกเงียบ ๆ */
  await open(page, []);
  await page.click('#procBtn-assembly');
  await page.waitForTimeout(250);
  await sel(page).focus();

  // รอบซิงค์ดึงรายการขั้นที่ Assembly ถูกซ่อนมา แล้ววาดทุกหน้าใหม่
  await page.evaluate(() => {
    const list = storedProcessList(PROCESS_LIST).map(p => p.id === 'assembly' ? Object.assign({}, p, { hidden: true }) : p);
    if (!adoptProcessList(list)) throw new Error('ซ่อนขั้นไม่สำเร็จ — เทสนี้จะไม่ได้วัดอะไร');
    renderAll();
  });
  expect(await page.evaluate(() => currentProcess), 'ฉากต้องสลับขั้นจริง').toBe('winding');

  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(250);
  expect((await readState(page)).records.length, 'ห้ามมีเหตุผลถูกบันทึกลงขั้นไหนเลย').toBe(0);
  expect(await page.evaluate(() => !!document.activeElement.matches('#entryTable .row-note')),
    'โฟกัสต้องไม่ไปตกที่ช่องเหตุผลของขั้นที่ไม่ได้เลือก').toBe(false);
});

test('ข้อความ "ถูกยกเลิกไว้" ต้องหายเมื่อ record ของแถวนั้นกลับมาใช้ได้แล้ว', async ({ page }) => {
  /* ผลตรวจ codex: คีย์ยอดทับ (saveEntryValue ปลุก record) แล้วข้อความยังค้าง = จอเล่าไม่ตรงกับข้อมูล */
  await open(page, [rec({ voided: true })]);
  await pick(page, 'เครื่องเสีย');
  await expect(noteMsgOf(page)).toHaveText(VOIDED_MSG);

  const qty = page.locator('#entryTable input.row-input').first();
  await qty.fill('300');
  await qty.press('Enter');
  await page.waitForTimeout(250);
  expect((await liveRec(page))[0].voided, 'ฉากต้องปลุก record จริง').toBe(false);
  await expect(page.locator('#entryTable .note-msg'), 'คีย์ยอดทับแล้วต้องหาย').toHaveCount(0);

  // ยกเลิกซ้ำทีหลัง (เช่นจากหน้าแก้ไขรายการ) ข้อความเก่าต้องไม่ฟื้นมาเอง
  await page.evaluate(() => { state.records[0].voided = true; renderAll(); });
  await expect(page.locator('#entryTable .note-msg'), 'ข้อความเก่าต้องไม่ฟื้น').toHaveCount(0);

  // ทางกู้คืนอื่น (หน้าแก้ไขรายการ · ซิงค์มา) ก็ต้องหายเหมือนกัน — ตัดสินจากข้อมูลตอนวาด
  await pick(page, 'คนไม่พอ');
  await expect(noteMsgOf(page)).toHaveText(VOIDED_MSG);
  await page.evaluate(() => { state.records[0].voided = false; renderAll(); });
  await expect(page.locator('#entryTable .note-msg'), 'กู้คืนทางอื่นแล้วต้องหาย').toHaveCount(0);
});

test('ค่าเดิมที่ติดช่องว่างหัวท้าย เลือกคำเดียวกันจากรายการแล้วต้องบันทึกค่าที่ตัดแล้ว ไม่เด้งกลับ', async ({ page }) => {
  /* ผลตรวจ codex: ' เครื่องเสีย ' (ซิงค์/นำเข้ามา) โชว์เป็นตัวเลือก "(ค่าเดิม)" แยกจาก 'เครื่องเสีย'
   * ด่าน "ค่าไม่เปลี่ยน" เคย trim ทั้งสองฝั่ง จึงไม่บันทึก แล้วรอบวาดใหม่ช่องเด้งกลับเป็น "(ค่าเดิม)" */
  await open(page, [rec({ note: ' เครื่องเสีย ' })]);
  expect((await sel(page).locator('option').allInnerTexts()).join('|'), 'ฉากต้องมีตัวเลือกค่าเดิมจริง')
    .toContain('ค่าเดิม');

  await pick(page, 'เครื่องเสีย');
  expect((await liveRec(page))[0].note, 'ต้องบันทึกค่าที่ตัดช่องว่างแล้ว').toBe('เครื่องเสีย');
  await page.evaluate(() => renderAll());
  expect(await sel(page).inputValue(), 'วาดใหม่แล้วช่องต้องเลือกคำในรายการ').toBe('เครื่องเสีย');
  expect((await sel(page).locator('option').allInnerTexts()).join('|'), 'ตัวเลือกค่าเดิมต้องหาย')
    .not.toContain('ค่าเดิม');
});

test('ข้อความ "ถูกยกเลิกไว้" ต้องถูกล้าง แม้แถวนั้นถูกซ่อนด้วย "ซ่อนที่เสร็จ" ตอนที่ record กลับมาใช้ได้', async ({ page }) => {
  /* ผลตรวจ codex: ล้างในลูปแถวที่มองเห็นเท่านั้น → คีย์ยอดจนใบครบขณะติ๊กซ่อนที่เสร็จ แถวหายก่อนถึงตัวล้าง
   * → ถูกยกเลิกซ้ำทีหลัง → ข้อความเก่าเด้งกลับ ทั้งที่ไม่มีใครเพิ่งใส่เหตุผลในแถวนั้น */
  await open(page, [rec({ voided: true })]);
  await pick(page, 'เครื่องเสีย');
  await expect(noteMsgOf(page)).toHaveText(VOIDED_MSG);

  await expect(page.locator('#entryHideDone'), 'ฉาก: ติ๊กไว้ตั้งต้นแล้ว (16 ธ.ค. 2569)').toBeChecked();
  await page.waitForTimeout(250);
  const qty = page.locator('#entryTable input.row-input').first();
  await qty.fill('12000');                       // เท่ายอดสั่ง = ทำครบ → แถวถูกซ่อน
  await qty.press('Enter');
  await page.waitForTimeout(250);
  expect((await liveRec(page))[0].voided, 'ฉากต้องปลุก record จริง').toBe(false);
  expect(await sel(page).count(), 'ฉากต้องซ่อนแถวนั้นจริง').toBe(0);

  await page.evaluate(() => { state.records[0].voided = true; renderAll(); });
  await page.uncheck('#entryHideDone');
  await page.waitForTimeout(250);
  expect(await sel(page).count(), 'แถวต้องกลับมาให้เห็น').toBe(1);
  await expect(page.locator('#entryTable .note-msg'), 'ข้อความเก่าต้องไม่เด้งกลับ').toHaveCount(0);
});

/** ใบสมมติหลายใบ ให้ตารางยาวกว่ากรอบเลื่อน (PO-C001…) */
const manyOrders = n => Array.from({ length: n }, (_, i) => Object.assign({}, ORDERS[0], {
  id: `PO-C${String(i + 1).padStart(3, '0')}|9100000${String(i + 1).padStart(3, '0')}`,
  poNo: `PO-C${String(i + 1).padStart(3, '0')}`, pn: `9100000${String(i + 1).padStart(3, '0')}`
}));
const boxOf = (page, oid) => page.locator(`#entryTable select.row-note[data-order="${oid}"]`);
/** ช่องนั้นอยู่ในกรอบที่มองเห็นไหม — ใต้หัวตารางที่ติดอยู่ เหนือขอบล่างของกรอบเลื่อนและของจอ */
/* ⚠️ ขอบบนต้องวัดที่ th (ตัวที่ sticky) ไม่ใช่ thead — thead เลื่อนหายไปกับตาราง ส่วน th ค้างบังแถวอยู่
 *    และวัดด้วยว่าจุดกลางของช่องไม่โดนอะไรทับ (ผลตรวจ codex รอบสี่: หัวตารางบังช่องทั้งช่อง) */
const inView = loc => loc.evaluate(el => {
  const r = el.getBoundingClientRect(), wrap = el.closest('.table-wrap');
  const top = Math.max(document.querySelector('#entryTable th').getBoundingClientRect().bottom, 0);
  const bottom = Math.min(wrap.getBoundingClientRect().bottom, innerHeight);
  const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return r.top >= top - 1 && r.bottom <= bottom + 1 && (hit === el || el.contains(hit));
});
const scrolls = page => page.evaluate(() => [document.querySelector('#entryTable').closest('.table-wrap').scrollTop, scrollY]);

test('ใบข้างบนถูกซ่อนระหว่างโฟกัสค้าง จนแถวหลุดกรอบ — คืนโฟกัสแล้วต้องเลื่อนมาให้เห็น', async ({ page }) => {
  /* ผลตรวจ codex: ติ๊ก "ซ่อนที่เสร็จ" แล้วรอบซิงค์ทำให้ใบข้างบนครบจนถูกซ่อน แถวที่โฟกัสอยู่เลื่อนออกนอกกรอบ
   * คืนโฟกัสด้วย preventScroll เฉย ๆ แล้วลูกศรถัดไปบันทึกลงใบที่คนมองไม่เห็น */
  await page.setViewportSize({ width: 1024, height: 700 });
  const orders = manyOrders(60);
  await open(page, [], orders);
  await expect(page.locator('#entryHideDone'), 'ฉาก: ติ๊กไว้ตั้งต้นแล้ว (16 ธ.ค. 2569)').toBeChecked();
  await page.waitForTimeout(250);
  const target = orders[39].id;
  await boxOf(page, target).focus();
  expect(await inView(boxOf(page, target)), 'ตอนเริ่มต้องเห็นอยู่').toBe(true);

  // รอบซิงค์: ใบที่ 1–20 ครบยอดแล้ว → ถูกซ่อน แถวที่โฟกัสเลื่อนขึ้นไปนอกกรอบ
  await page.evaluate(([os, d]) => {
    os.slice(0, 20).forEach((o, i) => state.records.push({ id: 'S' + i, date: d, orderId: o.id, process: 'winding',
      qty: 12000, note: '', deviceName: 'อื่น', createdAt: d + 'T01:00:00.000Z', updatedAt: d + 'T01:00:00.000Z', voided: false }));
    renderAll();
  }, [orders, DATE]);
  expect(await page.locator('#entryTable select.row-note').count(), 'ฉากต้องซ่อนใบข้างบนจริง').toBe(40);
  expect(await page.evaluate(() => document.activeElement.dataset.order), 'โฟกัสต้องอยู่ที่ใบเดิม').toBe(target);
  expect(await inView(boxOf(page, target)), 'ต้องเลื่อนมาให้เห็นแถวที่โฟกัสอยู่').toBe(true);
});

test('ข้อความเตือนใต้ช่องของแถวล่างสุดของกรอบ — ต้องเลื่อนมาให้อ่านได้ทั้งข้อความ', async ({ page }) => {
  /* ผลตรวจ codex รอบสี่: ช่องเลือกยังเห็นทั้งช่อง แต่ข้อความเตือนข้างใต้ตกขอบกรอบ
   * เดิมเป็น toast ซึ่งเห็นได้ทุกที่ · ย้ายมาใต้ช่องแล้วต้องไม่หายไปนอกจอ */
  await page.setViewportSize({ width: 1024, height: 700 });
  const orders = manyOrders(60);
  const target = orders[30].id;
  await open(page, [rec({ orderId: target, voided: true })], orders);
  await boxOf(page, target).evaluate(el => {   // วางช่องให้ขอบล่างชิดขอบล่างของกรอบพอดี
    const wrap = el.closest('.table-wrap');
    wrap.scrollTop += el.getBoundingClientRect().bottom - Math.min(wrap.getBoundingClientRect().bottom, innerHeight) + 2;
  });
  expect(await inView(boxOf(page, target)), 'ฉาก: ช่องต้องยังเห็นทั้งช่อง').toBe(true);
  await boxOf(page, target).focus();
  await boxOf(page, target).selectOption('เครื่องเสีย');
  await page.waitForTimeout(250);
  const msg = page.locator(`#entryTable tr:has(select.row-note[data-order="${target}"]) .note-msg`);
  await expect(msg).toHaveText(VOIDED_MSG);
  expect(await msg.evaluate(m => m.getBoundingClientRect().bottom <=
    Math.min(m.closest('.table-wrap').getBoundingClientRect().bottom, innerHeight) + 1), 'ข้อความต้องอยู่ในกรอบทั้งข้อความ').toBe(true);
  expect(await inView(boxOf(page, target)), 'เลื่อนแล้วช่องต้องยังเห็นอยู่').toBe(true);
});

test('ตารางแถวเดียว (ทั้งหน้าเป็นตัวเลื่อน) — ข้อความเตือนต้องเห็นครบในการวาดรอบเดียว', async ({ page }) => {
  /* ผู้ตรวจ #151: กรอบตารางไม่เลื่อน ทั้งหน้าเลื่อนแทน หัวตาราง (sticky ในกรอบ) ไม่ได้ค้างบังแถว
   * แต่ขอบบนยังวัดที่ th → ระยะเลื่อนถูกคาปไว้ไม่กี่พิกเซล บรรทัดที่สองของข้อความตกขอบจอ */
  await page.setViewportSize({ width: 819, height: 700 });
  await open(page, [rec({ voided: true })]);
  // จอ 819 คอลัมน์หมายเหตุอยู่ขวาสุด คนต้องเลื่อนข้างไปหาเอง · แล้วตั้งความสูงจอให้ขอบล่างของช่องชิดขอบจอ
  // (ตัวหนังสือแต่ละเครื่องตัดบรรทัดไม่เท่ากัน ความสูงตายตัวจึงไม่ได้ฉากเดียวกันทุกเครื่อง)
  const fieldBottom = await boxOf(page, OID).evaluate(el => {
    el.closest('.table-wrap').scrollLeft = 1e4;
    return el.getBoundingClientRect().bottom;
  });
  await page.setViewportSize({ width: 819, height: Math.ceil(fieldBottom) + 3 });
  expect(await page.evaluate(() => { const w = document.querySelector('#entryTable').closest('.table-wrap');
    return w.scrollHeight > w.clientHeight; }), 'ฉาก: กรอบตารางต้องไม่เลื่อนเอง').toBe(false);
  expect(await inView(boxOf(page, OID)), 'ฉาก: ช่องต้องยังเห็นทั้งช่อง').toBe(true);
  await boxOf(page, OID).focus();
  await boxOf(page, OID).selectOption('เครื่องเสีย');
  await page.waitForTimeout(250);
  await expect(noteMsgOf(page)).toHaveText(VOIDED_MSG);
  expect(await noteMsgOf(page).evaluate(m => m.getBoundingClientRect().bottom <= innerHeight + 1),
    'ข้อความต้องอยู่ในจอทั้งข้อความ').toBe(true);
  expect(await inView(boxOf(page, OID)), 'เลื่อนแล้วช่องต้องยังเห็นอยู่').toBe(true);
});

test('แถวที่โฟกัสยังอยู่ในกรอบ — รอบซิงค์วาดใหม่แล้วห้ามเลื่อนจอ', async ({ page }) => {
  /* กฎเดิม (บทเรียนหน้า FG): คืนโฟกัสต้องไม่ทำให้จอเด้ง · วัดทั้งกรอบเลื่อนของตารางและของหน้า */
  await page.setViewportSize({ width: 1024, height: 700 });
  const orders = manyOrders(60);
  await open(page, [], orders);
  const target = orders[30].id;
  await boxOf(page, target).focus();
  await page.evaluate(() => { document.querySelector('#entryTable').closest('.table-wrap').scrollTop -= 120; });
  expect(await inView(boxOf(page, target)), 'ฉากต้องยังเห็นแถวอยู่').toBe(true);
  const before = await scrolls(page);
  expect(before[0], 'กรอบต้องเลื่อนอยู่จริง ไม่งั้นเทสนี้ไม่ได้วัดอะไร').toBeGreaterThan(0);

  await page.evaluate(() => renderAll());
  expect(await page.evaluate(() => document.activeElement.dataset.order), 'โฟกัสต้องกลับมาที่ใบเดิม').toBe(target);
  expect(await scrolls(page), 'ห้ามเลื่อนทั้งกรอบตารางและหน้า').toEqual(before);
});

test('คนเลื่อนแถวที่โฟกัสออกไปเอง แล้วรอบซิงค์วาดใหม่ — ห้ามดึงจอกลับไปหา (คู่กับข้อ "ใบข้างบนถูกซ่อน")', async ({ page }) => {
  /* Tess #151 §12 ข้อ 1: เดิมตัวคืนโฟกัสเลื่อนตามทุกครั้งที่ช่องอยู่นอกจอ ไม่ดูว่าก่อนวาดเห็นอยู่ไหม
   * คนที่เลื่อนลงไปอ่านแถวอื่นจึงถูกดึงกลับทุกครั้งที่เครื่องอื่นคีย์ยอด · ตอนนี้จำ "ก่อนวาด" ไว้ (noteGap().seen)
   * ข้อ "ใบข้างบนถูกซ่อน" ข้างบนคือทิศตรงข้าม (เห็นอยู่ แล้วข้อมูลดันออก → ต้องเลื่อนตาม) ต้องเขียวคู่กัน */
  await page.setViewportSize({ width: 1024, height: 700 });
  const orders = manyOrders(60);
  await open(page, [], orders);
  const target = orders[5].id;
  await boxOf(page, target).focus();
  await page.evaluate(() => { document.querySelector('#entryTable').closest('.table-wrap').scrollTop = 1500; });
  expect(await inView(boxOf(page, target)), 'ฉาก: แถวที่โฟกัสต้องอยู่นอกจอแล้ว').toBe(false);
  const before = await scrolls(page);
  expect(before[0], 'ฉาก: กรอบเลื่อนอยู่จริง').toBeGreaterThan(0);

  await page.evaluate(() => renderAll());
  expect(await page.evaluate(() => document.activeElement.dataset.order), 'โฟกัสต้องยังอยู่ที่ใบเดิม').toBe(target);
  expect(await scrolls(page), 'จอต้องไม่เด้งกลับไปหาแถวที่โฟกัส').toEqual(before);
});

test('เลื่อนแถวที่โฟกัสออกไปเอง แล้วกดลูกศรจนถูกปฏิเสธ — ต้องเลื่อนมาให้เห็นข้อความใต้ช่อง (คู่กับข้อบน)', async ({ page }) => {
  /* Tess #161 ข้อ 1: ด่าน "ก่อนวาดเห็นอยู่ไหม" ของข้อบนกันแค่การวาดที่ไม่ได้เกิดจากแถวนี้ (รอบซิงค์)
   * วาดใหม่เพราะคนกดที่แถวนี้เอง (บันทึกไม่ได้ ค่าดีดกลับ) ต้องเลื่อนตามเสมอ ไม่งั้นข้อความตกนอกจอเงียบ ๆ */
  await page.setViewportSize({ width: 1024, height: 700 });
  const orders = manyOrders(60);
  const target = orders[5].id;
  await open(page, [rec({ orderId: target, voided: true })], orders);
  await boxOf(page, target).focus();
  // ทั้งหน้ากลับไปบนสุด (focus() ของ Playwright เลื่อนหน้าตามช่องไปแล้ว) เหลือแค่กรอบตารางที่คนเลื่อนลงเอง
  await page.evaluate(() => { scrollTo(0, 0); document.querySelector('#entryTable').closest('.table-wrap').scrollTop = 1500; });
  expect(await inView(boxOf(page, target)), 'ฉาก: แถวที่โฟกัสต้องอยู่นอกจอแล้ว').toBe(false);

  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(250);
  const msg = page.locator(`#entryTable tr:has(select.row-note[data-order="${target}"]) .note-msg`);
  await expect(msg).toHaveText(VOIDED_MSG);
  await expect(boxOf(page, target), 'ค่าดีดกลับเป็นค่าที่บันทึกไว้').toHaveValue('');
  expect(await msg.evaluate(m => { const r = m.getBoundingClientRect(), w = m.closest('.table-wrap').getBoundingClientRect();
    return r.top >= w.top && r.bottom <= Math.min(w.bottom, innerHeight) + 1; }), 'ข้อความต้องอยู่ในกรอบทั้งข้อความ').toBe(true);
  expect(await inView(boxOf(page, target)), 'ช่องต้องเห็นด้วย').toBe(true);
});

test('ข้อความ "ถูกยกเลิกไว้" ต้องหาย เมื่อไม่มี record ของแถวนั้นเหลืออยู่เลย', async ({ page }) => {
  /* ผลตรวจ codex: ลบข้อมูลทั้งหมดแล้วนำเข้าใบเดิมวันเดียวกัน — ไม่มี record ที่ยกเลิกแล้ว ข้อความต้องไม่ค้าง */
  await open(page, [rec({ voided: true })]);
  await pick(page, 'เครื่องเสีย');
  await expect(noteMsgOf(page)).toHaveText(VOIDED_MSG);

  await page.evaluate(() => { state.records = []; renderAll(); });
  expect(await sel(page).count(), 'แถวต้องยังอยู่ให้เห็น').toBe(1);
  await expect(page.locator('#entryTable .note-msg'), 'ไม่มี record ที่ยกเลิกแล้ว ข้อความต้องหาย').toHaveCount(0);
});

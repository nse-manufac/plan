// ปุ่มหมายเหตุท้ายแถวในหน้าคีย์ยอดรายวัน — เจ้าของสั่ง 27 ต.ค. 2026 · เปลี่ยนจากช่องเลือกเป็นปุ่ม + หน้าต่าง 17 ธ.ค. 2569 (ใบ 5)
//
// ⚠️ เรื่องที่ไฟล์นี้คุมหนักที่สุด: ช่อง `note` ของ record **ถูกใช้สองหน้าที่**
//    หน้าที่เดิมคือบอก "ที่มาของยอด" (`จากใบส่งสินค้า` · `นำเข้าจากใบส่งงาน`) ซึ่งคอลัมน์
//    แหล่งที่มาในหน้าแก้ไขรายการกับตัวกรองของมันอ่านค่านี้ตรง ๆ
//    ถ้าเหตุผลไปซ้ำกับสองคำนั้น ผลไม่เหมือนกันสองคำ และพังเงียบทั้งคู่
//      ซ้ำกับ `จากใบส่งสินค้า`    → แหล่งที่มาแสดงผิด แต่ยังอยู่ในตัวกรอง "กรอกมือ"
//      ซ้ำกับ `นำเข้าจากใบส่งงาน` → หายจากตัวกรอง "กรอกมือ" ไปเลย (ตัวกรองคัดด้วยคำนี้คำเดียว)
//
// คำตัดสินของเจ้าของ 27 ต.ค. 2026: ใส่เหตุผลได้แม้ยังไม่คีย์ยอด แล้วระบบบันทึกยอดเป็น 0 ให้
// เพราะเหตุผลมักจำเป็นตอน "วันนี้ไม่ได้ผลิต" ซึ่งคือตอนที่ยังไม่มียอด
//
// 📜 ใบ 5 แปลงทุกข้อของไฟล์นี้จากช่องเลือก (`select.row-note` · `ENTRY_NOTES` · `.note-msg`) เป็นปุ่ม + หน้าต่าง
//    จำนวนข้อเท่าเดิม (51) · ข้อที่ทดสอบการปิดเรื่องแปลงเป็น "ไม่มีทางปิด" · ข้อความปฏิเสธอยู่ในหน้าต่างแล้ว
//    ชื่อคน เลข PO และข้อความทั้งหมดในไฟล์นี้เป็นของสมมติ

const { test, expect } = require('@playwright/test');
const { readSaved, waitReady, showDoneEntryRows } = require('./app-state');
const { appSource } = require('./app-source');

const APP = '/production_plan_tracker.html';
const K_STATE = 'tue_order_tracker_v1';
const DATE = '2026-08-29';
const PN = '9000000002';
const OID = 'PO-B001|' + PN;
const BY = 'ผู้กรอก ก';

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

/** ปุ่มหมายเหตุของใบนั้น (ใบ 5 — แทนช่องเลือกเดิม) */
const boxOf = (page, oid) => page.locator(`#entryTable button.row-note[data-order="${oid}"]`);
const sel = page => boxOf(page, OID);
/** ข้อความบนปุ่ม (ไม่รวมป้ายฟ้า) */
const label = (page, oid = OID) => boxOf(page, oid).locator('.nb-t').innerText();
const dlg = page => page.locator('#noteDlg');
const VOIDED_MSG = 'รายการของวันนี้ถูกยกเลิกไว้ — ถ้าต้องการใช้อีกครั้ง ให้คีย์ยอดทับก่อน';
const readState = page => readSaved(page, K_STATE);
const liveRec = async (page, process = 'winding') =>
  (await readState(page)).records.filter(r => r.orderId === OID && r.process === process && r.date === DATE);

/** เปิดหน้าต่างจากปุ่ม พิมพ์เหตุผล ใส่ชื่อ แล้วกด Enter — ทางเดียวที่คนใช้จริงหลังใบ 5
 *  ค่าว่าง = ล้างเหตุผล (ไม่ต้องใส่ชื่อ) */
async function pick(page, value, oid = OID, by = BY) {
  await boxOf(page, oid).click();
  await expect(dlg(page), 'หน้าต่างต้องเปิดจากปุ่ม').toHaveClass(/show/);
  await page.fill('#ndNote', value);
  await page.fill('#ndNoteBy', value ? by : '');
  await page.press('#ndNote', 'Enter');
  await page.waitForTimeout(250);
}

test('ใส่เหตุผลในแถวที่มียอดแล้ว ต้องเขียนลงรายการเดิม ไม่สร้างแถวใหม่', async ({ page }) => {
  await open(page, [rec()]);
  await pick(page, 'เครื่องเสีย');

  const rows = await liveRec(page);
  expect(rows.length, 'ต้องยังมีรายการเดียว — กุญแจ orderId|process|date ไม่เปลี่ยน (A2)').toBe(1);
  expect([rows[0].note, rows[0].noteBy]).toEqual(['เครื่องเสีย', BY]);
  expect(Number(rows[0].qty), 'ยอดต้องไม่ถูกแตะ').toBe(500);
  expect(rows[0].id, 'ต้องเป็นรายการเดิม').toBe('R1');
  expect(rows[0]._dirty, 'ต้องถูกส่งขึ้นเซิร์ฟเวอร์รอบถัดไป').toBe(true);
  await expect(dlg(page), 'บันทึกแล้วหน้าต่างปิด').not.toHaveClass(/show/);
});

test('ใส่เหตุผลในแถวที่ยังไม่มียอด ต้องบันทึกยอด 0 ให้ (เจ้าของเลือก 27 ต.ค. 2026)', async ({ page }) => {
  /* ฉากจริงที่คำตัดสินนี้รองรับ: วันนี้เครื่องเสีย ไม่ได้ผลิตเลย แต่ต้องบอกเหตุไว้
   * ผลที่ยอมรับไว้คือเกิดรายการยอด 0 ขึ้นจริง ซึ่งหมายถึง "วันนี้ผลิต 0" ไม่ใช่ "ยังไม่ได้คีย์" */
  await open(page, []);
  await expect(sel(page), 'ยังไม่มีรายการ ก็ต้องมีปุ่มให้กด').toBeVisible();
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

test('เปิดหน้าต่างแล้วกด Enter โดยไม่พิมพ์อะไร ในแถวที่ยังไม่มียอด ต้องไม่สร้างแถวเปล่า', async ({ page }) => {
  await open(page, []);
  await sel(page).click();
  await page.press('#ndNote', 'Enter');
  await page.waitForTimeout(250);
  await expect(dlg(page), 'ไม่มีอะไรเปลี่ยน หน้าต่างปิดเอง').not.toHaveClass(/show/);
  expect((await readState(page)).records.length, 'ห้ามมีรายการโผล่มา').toBe(0);
});

test('ล้างเหตุผลได้ และรายการยอด 0 ยังอยู่ ไม่ถูกลบ (B1)', async ({ page }) => {
  await open(page, []);
  await pick(page, 'คนไม่พอ');
  await pick(page, '');

  const rows = await liveRec(page);
  expect(rows.length, 'B1 — ไม่ลบรายการ ต่อให้ไม่เหลือเหตุผล').toBe(1);
  expect([rows[0].note, rows[0].noteBy], 'ล้างเหตุผล = ล้างชื่อด้วย').toEqual(['', '']);
  expect(Number(rows[0].qty)).toBe(0);
  expect(await label(page), 'ปุ่มต้องกลับเป็นไม่มีเหตุผล').toBe('+ เหตุผล');
});

test('เหตุผลต้องรอดการรีเฟรช และโชว์บนปุ่มให้เห็น', async ({ page }) => {
  await open(page, [rec()]);
  await pick(page, 'งานแก้ไข/ซ่อม');

  await page.reload();
  await waitReady(page);
  await page.click('.tab-btn[data-tab="entry"]');
  await page.fill('#entryDate', DATE);
  await page.waitForTimeout(200);
  expect(await label(page), 'ต้องโชว์ตามที่บันทึก').toBe('งานแก้ไข/ซ่อม');
});

test('พิมพ์คำที่ระบบใช้บอกที่มาของยอดในหน้าต่าง — ถูกปฏิเสธ ไม่มีอะไรถูกเขียน', async ({ page }) => {
  /* ⚠️ ด่านที่สำคัญที่สุดของไฟล์นี้ · ถ้าเหตุผลไปซ้ำกับคำบอกที่มา ยอดที่คีย์มือจะถูกนับเป็น
   *    ยอดจากใบส่งสินค้า แล้วตัวกรอง "กรอกมือ" ในหน้าแก้ไขรายการจะซ่อนมันไปเลย
   *    อ่านค่าจริงจากหน้าเว็บมาเทียบ ไม่ใช่ข้อความที่พิมพ์ไว้ในเทส
   * 📜 เดิมตรวจรายการ `ENTRY_NOTES` ของช่องเลือก · ใบ 5 พิมพ์เองได้ ด่านจึงย้ายไปอยู่ที่ตัวบันทึก */
  await open(page, [rec()]);
  const words = await page.evaluate(() => [SOURCE_SHIP_IMPORT, SOURCE_DELIVERY]);
  for (const w of words) {
    await sel(page).click();
    await page.fill('#ndNote', ' ' + w + ' ');
    await page.fill('#ndNoteBy', BY);
    await page.press('#ndNote', 'Enter');
    await expect(page.locator('#ndNoteMsg'), w).toHaveText('คำนี้ระบบใช้บอกที่มาของยอด — พิมพ์คำอื่น');
    await expect(dlg(page), 'ถูกปฏิเสธ หน้าต่างไม่ปิด').toHaveClass(/show/);
    await page.click('#ndClose');
  }
  expect((await liveRec(page))[0].note, 'ห้ามเขียน').toBe('');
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

test('แถวส่งของต้องไม่มีปุ่มหมายเหตุ และต้องเขียน note ของมันไม่ได้', async ({ page }) => {
  /* note ของแถวส่งของคือคำบอกที่มา ทับแล้วแหล่งที่มาเพี้ยน · กฎเดียวกับที่ #110
   * ปิดช่องกรอกยอดของ shipping ไว้ — หน้านี้แสดงผลอย่างเดียว */
  const shipRec = rec({ id: 'R2', process: 'shipping', qty: 100, note: 'จากใบส่งสินค้า' });
  await open(page, [shipRec]);
  await page.click('#procBtn-shipping');
  await page.waitForTimeout(250);

  expect(await page.locator('#entryTable .row-note').count(), 'แถวส่งของห้ามมีปุ่มหมายเหตุ').toBe(0);
  await expect(page.locator('#entryTable .row-note-na'), 'ยังเป็นขีดเหมือนเดิม').toHaveText('—');

  // ชั้นที่สอง — เรียกตัวบันทึกตรง ๆ ก็ต้องไม่เขียน
  const res = await page.evaluate(([oid, d, by]) => saveEntryNote(oid, 'shipping', d, { note: 'เครื่องเสีย', noteBy: by }), [OID, DATE, BY]);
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
  await expect(sel(page), 'ปุ่มบอกว่ายกเลิกไว้ (ขอบประ)').toHaveClass(/voided/);
  expect(await sel(page).getAttribute('title')).toMatch(/ · รายการของวันนี้ถูกยกเลิกไว้$/);

  await sel(page).click();
  await expect(page.locator('#ndVoided'), 'หน้าต่างบอกด้วยข้อความเดิมทุกตัวอักษร').toHaveText(VOIDED_MSG);
  await expect(page.locator('#ndNote'), 'อ่านอย่างเดียว').toBeDisabled();
  await page.click('#ndClose');
  const res = await page.evaluate(([oid, d, by]) => saveEntryNote(oid, 'winding', d, { note: 'เครื่องเสีย', noteBy: by }), [OID, DATE, BY]);
  expect(res, 'ทางเรียกตรงก็ปฏิเสธ').toEqual({ ok: false, why: 'voided' });
  const rows = await liveRec(page);
  expect(rows[0].voided, 'ต้องยังยกเลิกอยู่').toBe(true);
  expect(rows[0].note, 'และต้องไม่ถูกเขียนเหตุผลลงไป').toBe('');
  expect(await page.locator('#entryTable tbody tr').first().locator('td').nth(6).innerText(),
    'ยอดสะสมต้องไม่ขยับ').toBe('0');
});

test('เหตุผลที่พิมพ์เอง (นอกรายการเดิม) โชว์เต็มคำบนปุ่ม ไม่มีป้าย "(ค่าเดิม)" และพิมพ์ทับได้', async ({ page }) => {
  /* 📜 เดิม: ค่าที่ไม่อยู่ใน ENTRY_NOTES ต้องเลือกค้างพร้อมป้าย "(ค่าเดิม)" · ใบ 5 ไม่มีรายการแล้ว ทุกคำเท่ากัน */
  await open(page, [rec({ note: 'รอไฟฟ้า' })]);
  expect(await label(page)).toBe('รอไฟฟ้า');
  await expect(sel(page)).not.toContainText('ค่าเดิม');

  await pick(page, 'คนไม่พอ');
  expect((await liveRec(page))[0].note).toBe('คนไม่พอ');
  expect(await label(page)).toBe('คนไม่พอ');
});

test('คอลัมน์หมายเหตุต้องไม่หุบแล้วกางเวลาสลับขั้น', async ({ page }) => {
  /* แถวส่งของไม่มีปุ่ม ถ้าช่องว่างของมันกินที่ไม่เท่ากัน คอลัมน์นี้จะหุบตอนสลับไป
   * ขั้นส่งของ แล้วความกว้างที่เหลือไปดันคอลัมน์อื่นขยับทั้งตาราง — คนคีย์ยอดสลับขั้น
   * ไปกลับทั้งวัน จึงเห็นทุกครั้ง · ตระกูลเดียวกับที่ผู้ตรวจ #110 วัดได้ 246 → 207 → 246px (เกณฑ์ 3)
   *
   * ⚠️ วัด <th> ไม่ใช่ <td> — ความกว้างมาจากคอลัมน์ทั้งคอลัมน์ ไม่ใช่เซลล์ใดเซลล์เดียว */
  await open(page, [rec({ id: 'R3', process: 'shipping', qty: 100, note: 'จากใบส่งสินค้า' }),
    rec({ note: 'เหตุผลที่ยาวมากจนต้องถูกตัดด้วยจุดสามจุดไม่ให้ดันตารางกว้างขึ้นเลยแม้แต่นิดเดียว' })]);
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
  expect(await sel(page).locator('.nb-t').evaluate(el => el.scrollWidth > el.clientWidth),
    'ข้อความยาวต้องถูกตัด … ในปุ่ม ไม่ใช่ดันคอลัมน์').toBe(true);
});

test('กดลูกศรบนปุ่มหมายเหตุ ต้องไม่บันทึกอะไรเลย (Tess #151 §12 ข้อ 3)', async ({ page }) => {
  /* 📜 เดิมเป็นช่องเลือก — Chrome ยิง change ทุกครั้งที่กดลูกศร ลูกศรจึงบันทึกเหตุผลทันที
   *    (และเคยทำโฟกัสหลุดจนเดินต่อไม่ได้ · ผู้ตรวจ #115) · ปุ่มไม่มีค่าให้เปลี่ยน ลูกศรต้องไม่ทำอะไร */
  await open(page, [rec({ note: 'เครื่องเสีย' })]);
  const before = await page.evaluate(() => JSON.stringify(state.records));

  await sel(page).focus();
  for (const k of ['ArrowDown', 'ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft']) await page.keyboard.press(k);
  await page.waitForTimeout(250);
  expect(await page.evaluate(() => JSON.stringify(state.records)), 'state.records ต้องไม่เปลี่ยนแม้แต่ตัวอักษร').toBe(before);
  await expect(dlg(page), 'ลูกศรไม่เปิดหน้าต่าง').not.toHaveClass(/show/);
  expect(await page.evaluate(() => document.activeElement.matches('#entryTable button.row-note') &&
    document.activeElement.dataset.order), 'โฟกัสต้องยังอยู่ที่ปุ่มเดิม').toBe(OID);
});

test('แถวที่ยกเลิกไว้ — หน้าต่างบอกในหน้าต่าง ไม่ใช่ toast และปุ่มบันทึกถูกล็อก', async ({ page }) => {
  /* 📜 เดิม: เลือกเหตุผลเดิมของแถวที่ยกเลิกไว้แล้วเงียบ (ผู้ตรวจ #115) · ตอนนี้หน้าต่างอ่านอย่างเดียว
   *    บอกตั้งแต่ตอนเปิด ไม่ต้องรอให้กดบันทึกก่อน · ตัวบันทึกยังปฏิเสธซ้ำอีกชั้น (entry-note-dialog.spec.js) */
  await open(page, [rec({ voided: true, note: 'เครื่องเสีย' })]);
  await sel(page).click();

  await expect(page.locator('#ndVoided'), 'ต้องบอกในหน้าต่างว่าถูกยกเลิกไว้').toHaveText(VOIDED_MSG);
  await expect(page.locator('#ndSave'), 'ปุ่มบันทึกล็อก').toBeDisabled();
  await expect(page.locator('#toast'), 'ไม่ใช่ toast ล่างจอ').not.toContainText('ถูกยกเลิกไว้');
  await page.click('#ndClose');
  const rows = await liveRec(page);
  expect(rows[0].voided, 'ต้องยังยกเลิกอยู่').toBe(true);
  expect(rows.length, 'ห้ามเกิดแถวใหม่').toBe(1);
});

test('บันทึกที่ไม่เปลี่ยนอะไร ต้องไม่วาดตารางใหม่ — ที่เขียนจริงต้องวาด (ข้อ 51)', async ({ page }) => {
  /* 📜 เดิมคือ "เปลี่ยนเหตุผลของรายการที่มีอยู่แล้วไม่วาดใหม่" (#115 · ช่องเลือกยิง change ทุกลูกศร
   *    ตาราง 712 ใบวาดครั้งละ ~95 ms) · ใบ 5 บันทึกในหน้าต่างนาน ๆ ครั้ง เขียนเมื่อไหร่ปุ่มเปลี่ยนเสมอ จึงวาดเสมอ
   *    ที่ยังต้องกันคือการบันทึกที่ไม่มีอะไรเปลี่ยน
   * วัดด้วย "อิลิเมนต์เดิมยังเป็นอิลิเมนต์เดิมอยู่ไหม" — ตรงกว่าการจับเวลา และไม่แกว่งตามเครื่อง */
  const mark = () => sel(page).evaluate(el => { el.dataset.mark = 'เดิม'; });
  const stillSame = () => sel(page).evaluate(el => el.dataset.mark === 'เดิม');

  // 1) ยังไม่มีรายการ → บันทึกแล้วต้องเกิดแถวใหม่ และตารางต้องถูกวาดใหม่จริง
  await open(page, []);
  await mark();
  await pick(page, 'เครื่องเสีย');
  expect(await stillSame(), 'แถวยอด 0 เพิ่งเกิด ช่องยอดวันนี้เปลี่ยน ตารางต้องถูกวาดใหม่').toBe(false);
  expect(await page.locator('#entryTable input.row-input').first().inputValue(),
    'ช่องยอดวันนี้ต้องโชว์ 0 ที่เพิ่งเกิด').toBe('0');

  // 2) กดบันทึกโดยไม่เปลี่ยนอะไร → ไม่เขียน ไม่วาด
  await mark();
  const before = await page.evaluate(() => JSON.stringify(state.records));
  await sel(page).click();
  await page.press('#ndNote', 'Enter');
  await page.waitForTimeout(250);
  expect(await stillSame(), 'ไม่มีอะไรเปลี่ยน ไม่ต้องวาดใหม่').toBe(true);
  expect(await page.evaluate(() => JSON.stringify(state.records)), 'และไม่เขียนอะไร').toBe(before);

  // 3) เปลี่ยนเหตุผล → ข้อความบนปุ่มเปลี่ยน ต้องวาดใหม่
  await mark();
  await pick(page, 'คนไม่พอ');
  expect(await stillSame(), 'ข้อความบนปุ่มเปลี่ยน ต้องวาดใหม่').toBe(false);
  expect(await label(page)).toBe('คนไม่พอ');
});

test('ไม่มีทางปิดเรื่องบนจอ — ไม่มีป้าย "(ค่าเดิม)" ไม่มีปุ่มปิด/เปิดเรื่อง ไม่มีคำ "แก้แล้ว" (ข้อ 30)', async ({ page }) => {
  /* 📜 เดิมคือ "เปลี่ยนจากค่าเดิมนอกรายการ ตัวเลือก (ค่าเดิม) ต้องหาย" (#115) · ตัวเลือกนั้นหายไปพร้อมช่องเลือกในใบ 5 */
  await open(page, [rec({ note: 'รอไฟฟ้า', fixNote: 'เรียกช่าง', fixBy: 'หัวหน้า ข' })]);
  expect(await page.locator('#entryTable td select, #entryTable td option').count(), 'ไม่มีช่องเลือกเหลือ').toBe(0);
  await sel(page).click();
  const text = await dlg(page).innerText();
  for (const w of ['ปิดเรื่อง', 'เปิดเรื่องอีกครั้ง', '(ค่าเดิม)', 'แก้แล้ว']) {
    expect(text, `หน้าต่างต้องไม่มีคำ "${w}"`).not.toContain(w);
    expect(await page.locator('#entryTable').innerText(), `ตารางต้องไม่มีคำ "${w}"`).not.toContain(w);
  }
  await page.click('#ndClose');
});

test('ล้างเหตุผลที่พิมพ์เองจนว่าง ปุ่มกลับเป็น "+ เหตุผล" และแถวยังอยู่', async ({ page }) => {
  /* 📜 เดิมคือ "ล้างค่าเดิมนอกรายการ ตัวเลือก (ค่าเดิม) ต้องหาย" (ผู้ตรวจ #115) */
  await open(page, [rec({ note: 'รอไฟฟ้า' })]);
  await pick(page, '');

  expect(await label(page)).toBe('+ เหตุผล');
  await expect(sel(page)).toHaveClass(/empty/);
  const rows = await liveRec(page);
  expect(rows[0].note, 'เหตุผลต้องว่างจริง').toBe('');
  expect(Number(rows[0].qty), 'ยอดต้องไม่ถูกแตะ').toBe(500);
  expect(rows.length, 'B1 — ไม่ลบแถว').toBe(1);
});

test('ใส่เหตุผลอย่างเดียว ต้องไม่เปลี่ยนชื่อเครื่องที่คีย์ยอด', async ({ page }) => {
  /* คอลัมน์ในหน้าแก้ไขรายการชื่อ "เครื่องที่กรอก" และสิ่งที่คนไปหาคำตอบคือใครคีย์ยอดจำนวนนี้
   * ถ้าอีกคนมาใส่เหตุผลให้แถวนั้นแล้วชื่อเครื่องเปลี่ยนตาม คำตอบนั้นผิดโดยไม่มีใครรู้
   * ต่างจากการพิมพ์ยอดทับ ซึ่งทับชื่อได้ถูกต้องเพราะคนนั้นคีย์ยอดใหม่จริง (ผู้ตรวจ #115) */
  await open(page, [rec({ deviceName: 'เครื่องไลน์ A' })]);
  await pick(page, 'เครื่องเสีย');

  const rows = await liveRec(page);
  expect(rows[0].deviceName, 'ต้องยังเป็นเครื่องที่คีย์ยอดไว้').toBe('เครื่องไลน์ A');
  expect(rows[0].note, 'แต่เหตุผลต้องถูกบันทึก').toBe('เครื่องเสีย');
});

test('แถวที่เกิดจากการใส่เหตุผล ยังต้องบันทึกชื่อเครื่องตามปกติ', async ({ page }) => {
  /* คนที่ใส่เหตุผลตอนยังไม่มีรายการ คือคนที่สร้างแถวนั้นขึ้นมาจริง ชื่อเครื่องจึงต้องเป็นของเขา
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
   *    ตัวบันทึกเทียบ note กับ SOURCE_* — ถ้ามีที่ไหนเทียบ note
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
// จนกว่าจะมีคนพิมพ์ใหม่ · 🚨 ไม่มีการปิดเรื่องแล้วตั้งแต่ใบ 5 (คำปิดเก่าในข้อมูลยังตัดเรื่องอยู่)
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
  await open(page, [rec({ note: 'เครื่องเสีย', noteBy: BY })]);
  await goDay(page, DAY2);

  const shown = await label(page);
  expect(shown, 'ต้องเห็นเหตุผลที่ค้างอยู่').toContain('เครื่องเสีย');
  expect(shown, 'และต้องบอกว่ามาจากวันไหน').toContain('29/08');   // ป้ายใช้รูปสั้น ตัวเต็มอยู่ใน title
  await expect(sel(page), 'ต้องดูต่างจากของที่ใส่เองวันนี้').toHaveClass(/carried/);
  expect(await sel(page).getAttribute('title'), 'title บอกวันเต็ม (พ.ศ.) และชื่อผู้กรอก')
    .toBe(`ยกมาตั้งแต่ 29/08/2569: เครื่องเสีย · ${BY}`);

  // ⚠️ แค่ดู ต้องไม่เกิดรายการใหม่ของวันนี้
  const st = await readState(page);
  expect(st.records.length, 'การโชว์ต่อเนื่องต้องไม่บันทึกอะไรเพิ่ม').toBe(1);
  expect(st.records[0].date).toBe(DATE);
});

test('ใส่เหตุผลใหม่ในวันถัดไป ต้องบันทึกของวันนั้น ไม่ไปแก้ของวันเก่า', async ({ page }) => {
  await open(page, [rec({ note: 'เครื่องเสีย' })]);
  await goDay(page, DAY2);
  await pick(page, 'ขาดวัตถุดิบ');

  const st = await readState(page);
  const byDate = {};
  st.records.filter(r => r.orderId === OID).forEach(r => { byDate[r.date] = r; });
  expect(byDate[DATE].note, 'ของวันเก่าต้องไม่ถูกแตะ').toBe('เครื่องเสีย');
  expect(byDate[DAY2].note, 'ของวันใหม่ต้องเป็นค่าที่เพิ่งพิมพ์').toBe('ขาดวัตถุดิบ');
  expect(Number(byDate[DAY2].qty), 'วันใหม่ยังไม่ได้คีย์ยอด จึงเป็น 0').toBe(0);
});

test('พิมพ์คำปิดเดิมในวันถัดไป ถูกปฏิเสธ — เรื่องยังตามไปวันถัด ๆ ไป (ไม่มีการปิดเรื่องแล้ว · ข้อ 32)', async ({ page }) => {
  /* 📜 เดิม: "กดปิดเรื่องแล้ว วันถัด ๆ ไปต้องไม่ตามมาอีก" · ใบ 5 ไม่มีทางปิด คำนั้นเป็นคำสงวน */
  await open(page, [rec({ note: 'เครื่องเสีย' })]);
  await goDay(page, DAY2);
  const closed = await page.evaluate(() => NOTE_CLEARED);
  await sel(page).click();
  await page.fill('#ndNote', closed);
  await page.fill('#ndNoteBy', BY);
  await page.press('#ndNote', 'Enter');

  await expect(page.locator('#ndNoteMsg'), 'บอกว่าคำนี้ใช้ไม่ได้ ไม่พูดถึงปุ่มปิด').toHaveText('คำนี้ใช้ไม่ได้ — พิมพ์คำอื่น');
  await expect(dlg(page), 'หน้าต่างไม่ปิด คำที่พิมพ์ยังอยู่').toHaveClass(/show/);
  await page.click('#ndClose');
  expect((await readState(page)).records.length, 'ไม่มีอะไรถูกเขียน').toBe(1);

  await goDay(page, '2026-08-31');
  expect(await label(page), 'เรื่องเดิมยังตามมา').toContain('เครื่องเสีย');
  await expect(sel(page)).toHaveClass(/carried/);
});

test('ย้อนไปดูวันก่อนหน้า ต้องไม่เห็นเหตุผลที่เพิ่งใส่ทีหลัง (C1)', async ({ page }) => {
  /* ⚠️ ถ้าไม่กรองวัน จอจะเล่าอดีตด้วยข้อมูลของอนาคต — คนย้อนไปดูว่า "วันนั้นเกิดอะไร"
   *    แล้วเห็นเหตุผลที่เพิ่งใส่เมื่อวาน จะสรุปผิดว่าวันนั้นก็เครื่องเสียเหมือนกัน */
  await open(page, [rec({ note: 'เครื่องเสีย' })]);
  await goDay(page, DAY0);

  expect(await label(page), 'วันก่อนหน้าต้องไม่เห็นเหตุผลของวันหลัง').toBe('+ เหตุผล');
  await expect(sel(page)).toHaveClass(/empty/);
});

test('เหตุผลต้องไม่ข้ามขั้นตอน และไม่ข้ามใบ', async ({ page }) => {
  const second = Object.assign({}, ORDERS[0], { id: 'PO-B002|9000000003', poNo: 'PO-B002', pn: '9000000003' });
  await open(page, [rec({ note: 'เครื่องเสีย' })], [ORDERS[0], second]);
  await goDay(page, DAY2);
  expect(await label(page), 'ขั้นเดิมต้องเห็น').toContain('เครื่องเสีย');
  expect(await label(page, second.id), 'ใบอื่นต้องไม่เห็น').toBe('+ เหตุผล');

  await page.click('#procBtn-assembly');
  await page.waitForTimeout(250);
  expect(await label(page), 'ขั้นอื่นต้องไม่เห็น').toBe('+ เหตุผล');
});

test('รายการที่ถูกยกเลิก ต้องไม่ส่งเหตุผลต่อไปวันถัดไป (B1)', async ({ page }) => {
  /* ยกเลิกรายการ = ถอนสิ่งที่บันทึกไว้ · ถ้าเหตุผลของมันยังตามไปวันถัด ๆ ไป
   * การยกเลิกก็ไม่มีผลจริงในสายตาคนใช้ */
  await open(page, [rec({ note: 'เครื่องเสีย', voided: true })]);
  await goDay(page, DAY2);
  expect(await label(page), 'ของที่ยกเลิกไว้ต้องไม่ตามมา').toBe('+ เหตุผล');
});

test('รายการที่คีย์ยอดตามปกติ (หมายเหตุว่าง) ต้องไม่ตัดเรื่องที่ยังค้างอยู่', async ({ page }) => {
  /* ⚠️ กับดักหลักของกติกานี้ — รายการที่เกิดจากการคีย์ยอดมี note ว่าง
   *    ถ้านับว่าว่าง = จบเรื่อง เรื่องที่ยังไม่จบจะหายทุกวันที่มีคนคีย์ยอด ซึ่งคือทุกวัน */
  await open(page, [rec({ note: 'เครื่องเสีย' }),
                    rec({ id: 'R9', date: DAY2, qty: 300, note: '' })]);
  await goDay(page, '2026-08-31');
  expect(await label(page), 'เรื่องเดิมต้องยังค้างอยู่').toContain('เครื่องเสีย');
});

test('ใส่เหตุผลของวันนี้เอง ต้องชนะของที่ค้างมา และไม่ติดป้ายต่อเนื่อง', async ({ page }) => {
  await open(page, [rec({ note: 'เครื่องเสีย' }),
                    rec({ id: 'R9', date: DAY2, qty: 300, note: 'คนไม่พอ' })]);
  await goDay(page, DAY2);

  expect(await label(page), 'ต้องเป็นของวันนี้').toBe('คนไม่พอ');
  await expect(sel(page), 'ไม่ใช่ของที่สืบทอดมา').not.toHaveClass(/carried/);
});

test('ล้างเหตุผลของวันนี้ เรื่องที่ยังค้างอยู่ต้องกลับมาโชว์ทันที ไม่ต้องสลับวัน', async ({ page }) => {
  /* ⚠️ กรณีที่ต้องวาดตารางใหม่ (ผู้ตรวจ #117 รันเจอ)
   *    ข้อมูลของวันนี้ว่างแล้ว ปุ่มจึงต้องกลับไปโชว์เรื่องที่ค้างจากวันก่อน
   *    ถ้าไม่วาดใหม่ ปุ่มค้างเป็น "+ เหตุผล" = จอบอกว่าไม่มีอะไรค้าง ทั้งที่เรื่องเดิมยังอยู่ */
  await open(page, [rec({ note: 'เครื่องเสีย' }),
                    rec({ id: 'R9', date: DAY2, qty: 300, note: 'คนไม่พอ' })]);
  await goDay(page, DAY2);
  expect(await label(page), 'ตั้งต้นเป็นของวันนี้').toBe('คนไม่พอ');

  await pick(page, '');   // ล้างของวันนี้

  expect(await label(page), 'ต้องกลับไปโชว์เรื่องที่ค้างทันที').toContain('เครื่องเสีย');
  await expect(sel(page), 'และต้องติดป้ายว่าต่อเนื่อง').toHaveClass(/carried/);
  const rows = (await readState(page)).records.filter(r => r.date === DAY2);
  expect(rows[0].note, 'ข้อมูลของวันนี้ต้องว่างจริง').toBe('');
  expect(Number(rows[0].qty), 'ยอดต้องไม่ถูกแตะ').toBe(300);
});

test('ป้ายสืบทอดต้องอ่านได้จริงบนปุ่ม ไม่ใช่ถูกตัดจนวันที่หาย', async ({ page }) => {
  /* ⚠️ ป้ายอ้างเองว่า "ต้องบอกด้วยว่ามาจากวันไหน" แต่ผู้ตรวจ #117 วัดแล้วพบว่า
   *    ช่องแคบตัดวันที่ทิ้งเกือบทุกคำ — คำอ้างจึงเหลืออยู่แค่ใน title ที่ต้องเอาเมาส์ไปชี้
   *    วัดด้วยการตัดจริงของเบราว์เซอร์ (`scrollWidth` > `clientWidth` ของ .nb-t) ด้วยฟอนต์เอียงที่ใช้อยู่
   * ⚠️ เหตุผลขนาดกลาง (146px ตัวตรง) เป็นกรณีส่วนใหญ่ · เหตุผลยาวมากยังถูกตัดโดยรู้ตัว — ตัวเต็มอยู่ใน title */
  await open(page, [rec({ note: 'หยุดงาน/วันหยุด' })]);
  await goDay(page, DAY2);

  const m = await sel(page).locator('.nb-t').evaluate(el => ({ text: el.textContent, cut: el.scrollWidth > el.clientWidth,
    italic: getComputedStyle(el).fontStyle }));
  expect(m.text, 'ต้องเป็นป้ายสืบทอดที่มีวันที่').toContain('29/08');
  expect(m.italic, 'ป้ายสืบทอดเป็นตัวเอียง').toBe('italic');
  expect(m.cut, `ป้าย "${m.text}" ต้องไม่ถูกตัด`).toBe(false);
});

test('ใส่เหตุผลให้วันนี้บนแถวที่คีย์ยอดไว้แล้ว ป้ายสืบทอดต้องหายทันที', async ({ page }) => {
  /* ⚠️ ทางกลับของข้อข้างบน และเป็น **เส้นทางที่คนใช้จริงมากที่สุด**:
   *    คีย์ยอดไว้ก่อน (record มีอยู่ หมายเหตุว่าง) แล้วค่อยใส่เหตุผล
   *    ถ้าไม่วาดใหม่ ปุ่มจะค้างเป็นตัวเอียงสีจางพร้อม tooltip ของวันเก่า ทั้งที่เป็นของวันนี้แล้ว
   *    (ผู้ตรวจ #117 รันเจอ · ตรวจสไตล์จริงด้วย ไม่ใช่แค่คลาส เพราะคลาสคือสิ่งที่เราตั้งเอง) */
  await open(page, [rec({ note: 'เครื่องเสีย' }),
                    rec({ id: 'R9', date: DAY2, qty: 300, note: '' })]);
  await goDay(page, DAY2);
  await expect(sel(page), 'ตั้งต้นต้องเป็นป้ายสืบทอด').toHaveClass(/carried/);

  await pick(page, 'คนไม่พอ');

  await expect(sel(page), 'ใส่ของวันนี้แล้ว ต้องไม่ใช่ป้ายสืบทอดอีก').not.toHaveClass(/carried/);
  const look = await sel(page).evaluate(el => ({
    italic: getComputedStyle(el.querySelector('.nb-t')).fontStyle,
    title: el.getAttribute('title') || ''
  }));
  expect(look.italic, 'ต้องไม่เอียงแล้ว').toBe('normal');
  expect(look.title, 'tooltip ของวันเก่าต้องไม่ค้าง').toBe(`เหตุผลของวันนี้: คนไม่พอ · ${BY}`);

  const rows = (await readState(page)).records.filter(r => r.date === DAY2);
  expect(rows[0].note).toBe('คนไม่พอ');
  expect(Number(rows[0].qty), 'ยอดต้องไม่ถูกแตะ').toBe(300);
});

test('หมายเหตุที่มีแต่ช่องว่าง ต้องไม่ตามไปวันถัดไป', async ({ page }) => {
  /* ค่านี้ช่องพิมพ์สร้างไม่ได้ (ตัวบันทึกตัดหัวท้าย) มาจากข้อมูลภายนอก (เซลล์ในชีตที่มีสเปซ · การรวมไฟล์)
   * ถ้าไม่ตัด ป้ายจะเป็น "↩    · 29/08" คือเอียงสีจางแต่ไม่มีเหตุผลให้อ่าน */
  await open(page, [rec({ note: '   ' })]);
  await goDay(page, DAY2);

  expect(await label(page), 'ต้องไม่ขึ้นป้ายที่ไม่มีอะไรให้อ่าน').toBe('+ เหตุผล');
  await expect(sel(page), 'และต้องไม่ติดคลาสสืบทอด').not.toHaveClass(/carried/);
});

test('หมายเหตุช่องว่างของวันนี้ ต้องไม่บังเรื่องที่ยังค้างอยู่', async ({ page }) => {
  /* ⚠️ ฝั่งดัชนีข้ามหมายเหตุช่องว่างไปแล้ว แต่ฝั่งที่ตัดสินว่า "วันนี้ใส่เองแล้วหรือยัง" เคยนับช่องว่างว่าใส่แล้ว
   *    ผลคือวันที่บังเอิญมีหมายเหตุช่องว่าง จะบังเรื่องที่ค้างอยู่ไปหนึ่งวัน (ผู้ตรวจ #117) */
  await open(page, [rec({ note: 'เครื่องเสีย' }),
                    rec({ id: 'R9', date: DAY2, qty: 300, note: '  ' })]);
  await goDay(page, DAY2);

  expect(await label(page), 'เรื่องของวันก่อนต้องยังโชว์').toContain('เครื่องเสีย');
  await expect(sel(page)).toHaveClass(/carried/);
});

test('คำปิดเก่าที่ติดช่องว่างมาจากข้อมูลภายนอก ต้องยังตัดเรื่องได้ (อ่านข้อมูลเก่า)', async ({ page }) => {
  await open(page, [rec({ note: 'เครื่องเสีย', date: DAY0 }), rec({ id: 'R2', note: ' เคลียร์แล้ว ' })]);
  await goDay(page, DAY2);
  expect(await label(page), 'ปิดแล้วต้องไม่ตามมา').toBe('+ เหตุผล');
  await expect(sel(page)).not.toHaveClass(/carried/);
  await goDay(page, DATE);
  expect(await label(page), 'วันคำปิดเองบอกว่าเป็นข้อมูลเก่า').toBe('ปิดแล้ว (ข้อมูลเก่า)');
});

// ── ตัวบันทึก (11 ธ.ค. 2569 · ใบ ② · ใบ 5 ถอดของชั่วคราวของช่องเลือก) ────────────────
//
// `saveEntryNote()` คืน {ok, changed, redraw, why} · ข้อความปฏิเสธขึ้นในหน้าต่าง ใต้ช่องที่ผิด

test('ตัวบันทึกรับข้อความที่พิมพ์เอง — ตัดช่องว่างหัวท้าย · เขียนเมื่อไหร่ต้องวาดใหม่ (redraw = changed ตั้งแต่ใบ 5)', async ({ page }) => {
  await open(page, []);
  const save = v => page.evaluate(([oid, v, d, by]) => saveEntryNote(oid, 'winding', d, { note: v, noteBy: by }), [OID, v, DATE, BY]);

  expect(await save('  รอไฟ 3 ชม.  '), 'แถวยังไม่มี record → เกิด record ยอด 0 (คำตัดสิน 27 ต.ค.) ต้องวาดใหม่')
    .toEqual({ ok: true, changed: true, redraw: true });
  let rows = await liveRec(page);
  expect(rows.length).toBe(1);
  expect(rows[0].note, 'ต้องตัดช่องว่างหัวท้ายก่อนบันทึก').toBe('รอไฟ 3 ชม.');
  expect(Number(rows[0].qty), 'ยอดต้องเป็น 0').toBe(0);

  expect(await save('รอไฟ 3 ชม. '), 'ค่าเดิม (ต่างแค่ช่องว่าง) = ไม่เขียน ไม่วาด').toEqual({ ok: true, changed: false, redraw: false });
  expect(await save('คนไม่พอ'), 'ข้อความ → ข้อความ: ข้อความบนปุ่มเปลี่ยน ต้องวาด').toEqual({ ok: true, changed: true, redraw: true });
  expect((await liveRec(page))[0].note).toBe('คนไม่พอ');

  const closed = await page.evaluate(() => NOTE_CLEARED);
  expect(await save(closed), 'คำปิด = คำสงวน ไม่มีการปิดเรื่องแล้ว').toEqual({ ok: false, why: 'reserved' });
  expect(await save(''), 'ล้าง → ป้ายสืบทอดกลับมา ต้องวาดใหม่').toEqual({ ok: true, changed: true, redraw: true });
  rows = await liveRec(page);
  expect(rows.length, 'B1 — ล้างแล้ว record ยอด 0 ยังอยู่').toBe(1);
  expect(rows[0].note).toBe('');
});

test('เรียกตัวบันทึกตรงด้วยข้อความยาวเกิน 100 ตัว ต้องถูกปฏิเสธ ไม่มีอะไรถูกเขียน', async ({ page }) => {
  /* บนจอไปไม่ถึง เพราะช่องพิมพ์มี maxlength · ด่านนี้กันทางที่เรียกฟังก์ชันตรง (เกณฑ์ 10) */
  await open(page, [rec({ note: 'เครื่องเสีย' })]);
  expect(await page.evaluate(() => NOTE_MAX)).toBe(100);
  const save = v => page.evaluate(([oid, v, d, by]) => saveEntryNote(oid, 'winding', d, { note: v, noteBy: by }), [OID, v, DATE, BY]);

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

test('ข้อความปฏิเสธอยู่ในหน้าต่าง ไม่ขึ้นใต้ช่องในตาราง — คอลัมน์ไม่กว้างขึ้น (กับดัก #110)', async ({ page }) => {
  /* 📜 เดิม: ข้อความเตือนใต้ช่องเลือก (`.note-msg`) ต้องหายเมื่อเปลี่ยนวัน/ขั้น · ใบ 5 ย้ายทุกข้อความเข้าหน้าต่าง */
  await open(page, [rec()]);
  const colW = () => page.locator('#entryTable thead th').nth(9).evaluate(el =>
    Math.round(el.getBoundingClientRect().width));
  const before = await colW();

  await sel(page).click();
  await page.fill('#ndNote', 'ก'.repeat(5));
  await page.fill('#ndNoteBy', '');
  await page.press('#ndNote', 'Enter');
  await expect(page.locator('#ndNoteMsg'), 'ขาดชื่อ บอกในหน้าต่าง').toHaveText('ใส่ชื่อผู้กรอกก่อนบันทึก');
  expect(await page.locator('#entryTable .note-msg').count(), 'ตารางไม่มีข้อความใต้ช่องแล้ว').toBe(0);
  await page.click('#ndClose');
  expect(await colW(), 'คอลัมน์ต้องไม่ขยับ').toBe(before);
  expect((await liveRec(page))[0].note, 'ไม่มีอะไรถูกเขียน').toBe('');
});

test('ปุ่มของแต่ละแถวเปิดหน้าต่างของใบตัวเอง — บันทึกแล้วไม่ไปโดนแถวอื่น', async ({ page }) => {
  /* 📜 เดิม: "ข้อความเตือนใต้ช่องต้องไม่โผล่ที่แถวอื่น" · ความเสี่ยงเดียวกันคือจับคู่แถวผิด */
  const second = Object.assign({}, ORDERS[0], { id: 'PO-B002|9000000003', poNo: 'PO-B002', pn: '9000000003' });
  await open(page, [rec()], [ORDERS[0], second]);
  expect(await page.locator('#entryTable button.row-note').count(), 'ต้องมีสองแถวจริง').toBe(2);

  await boxOf(page, second.id).click();
  await expect(page.locator('#ndTitle'), 'หน้าต่างเป็นของใบที่กด').toContainText('PO-B002');
  await page.click('#ndClose');
  await pick(page, 'ขาดวัตถุดิบ', second.id);
  const st = await readState(page);
  expect(st.records.find(r => r.orderId === second.id).note).toBe('ขาดวัตถุดิบ');
  expect(st.records.find(r => r.orderId === OID).note, 'แถวแรกไม่ถูกแตะ').toBe('');
  expect(await label(page), 'ปุ่มแถวแรกไม่เปลี่ยน').toBe('+ เหตุผล');
});

test('โฟกัสค้างที่ปุ่มหมายเหตุ แล้วรอบซิงค์วาดตารางใหม่ — โฟกัสต้องไม่ตกไป BODY (G2)', async ({ page }) => {
  /* รอบซิงค์ (doSync → renderAll) เขียนทับทั้งตารางทุกครั้งที่เครื่องอื่นคีย์ยอด (เกณฑ์ 18) */
  await open(page, [rec()]);
  await sel(page).focus();
  await sel(page).evaluate(el => { el.dataset.mark = 'เดิม'; });
  await page.evaluate(() => renderAll());

  expect(await sel(page).evaluate(el => el.dataset.mark || ''),
    'ตารางต้องถูกวาดใหม่จริง ไม่งั้นเทสนี้ไม่ได้วัดอะไร').toBe('');
  expect(await page.evaluate(() => document.activeElement.matches('#entryTable button.row-note')
    && document.activeElement.dataset.order), 'โฟกัสต้องกลับมาที่ปุ่มของใบเดิม').toBe(OID);
});

test('รอบซิงค์วาดใหม่ตอนโฟกัสอยู่ที่ช่องยอด — ห้ามคืนโฟกัสให้ช่องยอด', async ({ page }) => {
  /* 🚨 ตัวเลขที่พิมพ์ค้างหายไปกับการวาดแล้ว ถ้าโฟกัสกลับมาที่ช่องเปล่า คนพิมพ์ "3" ต่อจาก "12"
   *    ที่หายไป จะบันทึก 3 แทน 123 โดยไม่มีอะไรฟ้อง · การคืนโฟกัสครอบเฉพาะปุ่มหมายเหตุ */
  await open(page, [rec()]);
  await page.locator('#entryTable input.row-input').first().focus();
  await page.evaluate(() => renderAll());
  expect(await page.evaluate(() => document.activeElement.matches('#entryTable input.row-input')),
    'ช่องยอดต้องไม่ได้โฟกัสคืน').toBe(false);
});

test('ขั้นที่โฟกัสอยู่ถูกซ่อนจากเครื่องอื่น — ต้องไม่คืนโฟกัสให้ปุ่มของใบเดียวกันในขั้นอื่น (A2 · G2)', async ({ page }) => {
  /* ผลตรวจ codex: renderProcessControls() สลับไปขั้นแรกใต้มือ ถ้าคืนโฟกัสด้วยใบอย่างเดียว
   * ปุ่มของใบเดียวกันในขั้น Winding ได้โฟกัส แล้ว Enter ถัดไปเปิดหน้าต่างของขั้นที่คนไม่ได้เลือก */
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
    'โฟกัสต้องไม่ไปตกที่ปุ่มของขั้นที่ไม่ได้เลือก').toBe(false);
});

test('ปุ่มบอก "ถูกยกเลิกไว้" ตามข้อมูลตอนวาด — คีย์ยอดทับแล้วหาย ยกเลิกซ้ำแล้วกลับมา', async ({ page }) => {
  /* 📜 เดิม: ข้อความ `.note-msg` ต้องหายเมื่อ record กลับมาใช้ได้ (ผลตรวจ codex) · ใบ 5 ตัดสินจากข้อมูลทุกครั้งที่วาด */
  await open(page, [rec({ voided: true })]);
  await expect(sel(page)).toHaveClass(/voided/);

  const qty = page.locator('#entryTable input.row-input').first();
  await qty.fill('300');
  await qty.press('Enter');
  await page.waitForTimeout(250);
  expect((await liveRec(page))[0].voided, 'ฉากต้องปลุก record จริง').toBe(false);
  await expect(sel(page), 'คีย์ยอดทับแล้วต้องหาย').not.toHaveClass(/voided/);
  expect(await sel(page).getAttribute('title')).not.toContain('ถูกยกเลิกไว้');

  await page.evaluate(() => { state.records[0].voided = true; renderAll(); });
  await expect(sel(page), 'ยกเลิกซ้ำ (หน้าแก้ไขรายการ · ซิงค์มา) ต้องบอกอีก').toHaveClass(/voided/);
  await page.evaluate(() => { state.records[0].voided = false; renderAll(); });
  await expect(sel(page), 'กู้คืนทางอื่นแล้วต้องหาย').not.toHaveClass(/voided/);
});

test('ค่าเดิมที่ติดช่องว่างหัวท้าย — หน้าต่างโชว์ค่าที่ตัดแล้ว ใส่ชื่ออย่างเดียวแล้วบันทึกค่าที่ตัดแล้ว', async ({ page }) => {
  /* ผลตรวจ codex: ' เครื่องเสีย ' (ซิงค์/นำเข้ามา) · ด่าน "ค่าไม่เปลี่ยน" เทียบกับค่าดิบ ไม่ trim ฝั่งค่าเดิม
   * ใส่ชื่อในช่องของส่วนเหตุผล = ส่วนนั้นเปลี่ยน (แก้ชื่อที่ลงผิด) → เขียนค่าที่ตัดแล้วพร้อมชื่อ */
  await open(page, [rec({ note: ' เครื่องเสีย ' })]);
  expect(await label(page)).toBe('เครื่องเสีย');
  await sel(page).click();
  await expect(page.locator('#ndNote')).toHaveValue('เครื่องเสีย');
  await page.fill('#ndNoteBy', BY);
  await page.press('#ndNote', 'Enter');
  await page.waitForTimeout(250);
  const r = (await liveRec(page))[0];
  expect([r.note, r.noteBy], 'ต้องบันทึกค่าที่ตัดช่องว่างแล้ว').toEqual(['เครื่องเสีย', BY]);
  await page.evaluate(() => renderAll());
  expect(await label(page), 'วาดใหม่แล้วปุ่มยังตรงกับข้อมูล').toBe('เครื่องเสีย');
});

test('แถวที่ถูกซ่อนด้วย "ซ่อนที่เสร็จ" กลับมาแล้วต้องเล่าตามข้อมูลปัจจุบัน ไม่มีข้อความเก่าค้าง', async ({ page }) => {
  /* 📜 เดิม: ข้อความ "ถูกยกเลิกไว้" ต้องถูกล้างแม้แถวถูกซ่อนตอน record กลับมาใช้ได้ (ผลตรวจ codex)
   *    ใบ 5 ไม่มีข้อความค้างข้ามการวาดแล้ว — ปุ่มคิดจากข้อมูลทุกครั้ง · เอาติ๊กออกด้วยตัวช่วยกลาง (Tess #167) */
  await open(page, [rec({ voided: true })]);
  await expect(page.locator('#entryHideDone'), 'ฉาก: ติ๊กไว้ตั้งต้นแล้ว (16 ธ.ค. 2569)').toBeChecked();
  const qty = page.locator('#entryTable input.row-input').first();
  await qty.fill('12000');                       // เท่ายอดสั่ง = ทำครบ → แถวถูกซ่อน
  await qty.press('Enter');
  await page.waitForTimeout(250);
  expect((await liveRec(page))[0].voided, 'ฉากต้องปลุก record จริง').toBe(false);
  expect(await sel(page).count(), 'ฉากต้องซ่อนแถวนั้นจริง').toBe(0);

  await showDoneEntryRows(page);
  await page.waitForTimeout(250);
  expect(await sel(page).count(), 'แถวต้องกลับมาให้เห็น').toBe(1);
  await expect(sel(page), 'record ใช้ได้อยู่ ปุ่มต้องไม่บอกว่ายกเลิก').not.toHaveClass(/voided/);
  expect(await page.locator('#entryTable .note-msg').count()).toBe(0);
});

/** ใบสมมติหลายใบ ให้ตารางยาวกว่ากรอบเลื่อน (PO-C001…) */
const manyOrders = n => Array.from({ length: n }, (_, i) => Object.assign({}, ORDERS[0], {
  id: `PO-C${String(i + 1).padStart(3, '0')}|9100000${String(i + 1).padStart(3, '0')}`,
  poNo: `PO-C${String(i + 1).padStart(3, '0')}`, pn: `9100000${String(i + 1).padStart(3, '0')}`
}));
/** ปุ่มนั้นอยู่ในกรอบที่มองเห็นไหม — ใต้หัวตารางที่ติดอยู่ เหนือขอบล่างของกรอบเลื่อนและของจอ */
/* ⚠️ ขอบบนต้องวัดที่ th (ตัวที่ sticky) ไม่ใช่ thead — thead เลื่อนหายไปกับตาราง ส่วน th ค้างบังแถวอยู่
 *    และวัดด้วยว่าจุดกลางของปุ่มไม่โดนอะไรทับ (ผลตรวจ codex รอบสี่: หัวตารางบังช่องทั้งช่อง) */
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
   * คืนโฟกัสด้วย preventScroll เฉย ๆ แล้ว Enter ถัดไปเปิดหน้าต่างของใบที่คนมองไม่เห็น */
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
  expect(await page.locator('#entryTable button.row-note').count(), 'ฉากต้องซ่อนใบข้างบนจริง').toBe(40);
  expect(await page.evaluate(() => document.activeElement.dataset.order), 'โฟกัสต้องอยู่ที่ใบเดิม').toBe(target);
  expect(await inView(boxOf(page, target)), 'ต้องเลื่อนมาให้เห็นแถวที่โฟกัสอยู่').toBe(true);
});

test('ปุ่มของแถวล่างสุดของกรอบ — เปิดด้วย Enter แล้ว Esc ปิด โฟกัสกลับปุ่มเดิม จอไม่เด้ง (ข้อ 4 · 8)', async ({ page }) => {
  /* 📜 เดิม: ข้อความเตือนใต้ช่องของแถวล่างสุดต้องเลื่อนมาให้อ่านได้ (ผลตรวจ codex รอบสี่) · ข้อความย้ายเข้าหน้าต่างแล้ว
   *    ที่เหลือของฉากเดียวกันคือการเข้า-ออกหน้าต่างจากแถวที่ชิดขอบ ต้องไม่ทำจอเลื่อน */
  await page.setViewportSize({ width: 1024, height: 700 });
  const orders = manyOrders(60);
  const target = orders[30].id;
  await open(page, [], orders);
  await boxOf(page, target).evaluate(el => {   // วางปุ่มให้ขอบล่างชิดขอบล่างของกรอบพอดี
    const wrap = el.closest('.table-wrap');
    wrap.scrollTop += el.getBoundingClientRect().bottom - Math.min(wrap.getBoundingClientRect().bottom, innerHeight) + 2;
  });
  expect(await inView(boxOf(page, target)), 'ฉาก: ปุ่มต้องยังเห็นทั้งปุ่ม').toBe(true);
  await boxOf(page, target).focus();
  const before = await scrolls(page);
  await page.keyboard.press('Enter');
  await expect(dlg(page), 'Enter บนปุ่มเปิดหน้าต่าง').toHaveClass(/show/);
  await page.keyboard.press('Escape');
  await expect(dlg(page)).not.toHaveClass(/show/);
  expect(await page.evaluate(() => document.activeElement.dataset.order), 'โฟกัสกลับปุ่มเดิม').toBe(target);
  expect(await scrolls(page), 'จอไม่เด้ง').toEqual(before);
  expect(await inView(boxOf(page, target)), 'ปุ่มยังเห็นอยู่').toBe(true);
});

test('ตารางแถวเดียวที่จอ 819 — บันทึกแล้วปุ่มยังเห็นครบ ขอบเขียวชั่วครู่แล้วหายเอง', async ({ page }) => {
  /* 📜 เดิม: ข้อความเตือนของตารางแถวเดียว (ทั้งหน้าเป็นตัวเลื่อน) ต้องเห็นครบ (ผู้ตรวจ #151)
   * ขอบเขียวหลังบันทึกเป็นของชั่วครู่ตาม mock ของ Mira (~1.4 วิ) — ไม่ใช่สถานะ "แก้แล้ว" จึงต้องหายเอง */
  await page.setViewportSize({ width: 819, height: 530 });
  await open(page, [rec()]);
  await sel(page).evaluate(el => { el.closest('.table-wrap').scrollLeft = 1e4; });
  await pick(page, 'เครื่องเสีย');
  await expect(sel(page), 'เพิ่งบันทึก ขอบเขียว').toHaveClass(/saved/);
  expect(await page.evaluate(() => document.activeElement.dataset.order), 'โฟกัสกลับปุ่มเดิม').toBe(OID);
  expect(await sel(page).evaluate(el => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight
    && r.left >= 0 && r.right <= innerWidth; }), 'ปุ่มต้องอยู่ในจอทั้งปุ่ม').toBe(true);
  await expect(sel(page), 'ขอบเขียวหายเองหลังครู่หนึ่ง').not.toHaveClass(/saved/, { timeout: 3000 });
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
   * ข้อ "ใบข้างบนถูกซ่อน" ข้างบนคือทิศตรงข้าม (เห็นอยู่ แล้วข้อมูลดันออก → ต้องเลื่อนตาม) ต้องเขียวคู่กัน
   * ใบ 5: ปุ่มคงคลาส `row-note` ตัวคืนโฟกัสตัวเดิมจึงคุมปุ่มด้วย (Tess #167 ข้อ 7) */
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

test('เลื่อนแถวที่โฟกัสออกไปเอง แล้วเปิดหน้าต่างด้วย Enter บันทึกเสร็จ — ห้ามดึงจอกลับ (คู่กับข้อบน · Tess #167 ข้อ 7)', async ({ page }) => {
  /* 📜 เดิม: กดลูกศรจนถูกปฏิเสธ ต้องเลื่อนมาให้เห็นข้อความใต้ช่อง (Tess #161) · ใบ 5 ข้อความอยู่ในหน้าต่าง
   *    การบันทึกวาดตารางใหม่ ตัวคืนโฟกัสต้องยังเคารพ "ก่อนเปิดเห็นอยู่ไหม" (`noteDlgAt.seen`) */
  await page.setViewportSize({ width: 1024, height: 700 });
  const orders = manyOrders(60);
  const target = orders[5].id;
  await open(page, [], orders);
  await boxOf(page, target).focus();
  // ทั้งหน้ากลับไปบนสุด (focus() ของ Playwright เลื่อนหน้าตามช่องไปแล้ว) เหลือแค่กรอบตารางที่คนเลื่อนลงเอง
  await page.evaluate(() => { scrollTo(0, 0); document.querySelector('#entryTable').closest('.table-wrap').scrollTop = 1500; });
  expect(await inView(boxOf(page, target)), 'ฉาก: แถวที่โฟกัสต้องอยู่นอกจอแล้ว').toBe(false);
  const before = await scrolls(page);

  await page.keyboard.press('Enter');
  await expect(dlg(page)).toHaveClass(/show/);
  await page.keyboard.type('เครื่องเสีย');
  await page.fill('#ndNoteBy', BY);
  await page.press('#ndNote', 'Enter');
  await page.waitForTimeout(250);
  expect((await readState(page)).records.find(r => r.orderId === target).note, 'บันทึกจริง').toBe('เครื่องเสีย');
  expect(await page.evaluate(() => document.activeElement.dataset.order), 'โฟกัสกลับปุ่มเดิม').toBe(target);
  expect(await scrolls(page), 'จอต้องไม่เด้งกลับไปหาแถว').toEqual(before);
});

test('ไม่มี record ของแถวนั้นเหลืออยู่เลย — ปุ่มกลับเป็น "+ เหตุผล" ไม่ค้างสถานะยกเลิก', async ({ page }) => {
  /* 📜 เดิม: ข้อความ "ถูกยกเลิกไว้" ต้องหายเมื่อลบข้อมูลทั้งหมดแล้วนำเข้าใบเดิม (ผลตรวจ codex) */
  await open(page, [rec({ voided: true, note: 'เครื่องเสีย' })]);
  await expect(sel(page)).toHaveClass(/voided/);

  await page.evaluate(() => { state.records = []; renderAll(); });
  expect(await sel(page).count(), 'แถวต้องยังอยู่ให้เห็น').toBe(1);
  await expect(sel(page), 'ไม่มี record ที่ยกเลิกแล้ว ต้องไม่บอกว่ายกเลิก').not.toHaveClass(/voided/);
  expect(await label(page)).toBe('+ เหตุผล');
});

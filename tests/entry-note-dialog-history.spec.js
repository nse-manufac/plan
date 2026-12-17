// หน้าต่างเหตุผล + ลงชื่อ + วิธีแก้รายวัน — ใบ 3: ส่วนประวัติ + ชนกันระหว่างเครื่อง (เจ้าของสั่ง 12–13 ธ.ค. 2569)
//
// ยังไม่มีทางเปิดจากตาราง (ใบ 5 ต่อปุ่มในเซลล์) · ทุกข้อเปิดด้วย `openNoteDlg(oid)` ตรง เหมือนใบ 2
// เครื่องอื่นจำลองด้วยการแก้ `state.records` แล้ว `renderAll()` (เส้นทางเดียวกับรอบซิงค์ที่ดึงข้อมูลมา)
// ชื่อคน เลข PO และข้อความทั้งหมดในไฟล์นี้เป็นของสมมติ

const { test, expect } = require('@playwright/test');
const { waitReady } = require('./app-state');

const APP = '/production_plan_tracker.html';
const K_STATE = 'tue_order_tracker_v1';
const DATE = '2026-08-29';
const day = n => `2026-08-${String(n).padStart(2, '0')}`;
const OID = 'PO-B001|PN-DLG-01', OID2 = 'PO-B002|PN-DLG-02', OID3 = 'PO-B003|PN-DLG-03';
const VOIDED_MSG = 'รายการของวันนี้ถูกยกเลิกไว้ — ถ้าต้องการใช้อีกครั้ง ให้คีย์ยอดทับก่อน';

const order = (id, i) => ({
  id, week: 'WK 34', poNo: id.split('|')[0], pn: id.split('|')[1], subName: 'TUE-U',
  orderQty: 12000, orderDate: '2026-08-0' + i, status: 'active',
  importedAt: '2026-08-01T00:00:00.000Z', updatedAt: '2026-08-01T00:00:00.000Z', _dirty: false
});
const ORDERS = [order(OID, 1), order(OID2, 2), order(OID3, 3)];

const rec = (patch = {}) => Object.assign({
  id: 'R' + Math.random().toString(36).slice(2, 8), date: DATE, orderId: OID, process: 'winding', qty: 500, note: '',
  deviceName: 'เครื่องคีย์ยอด', createdAt: '2026-08-29T01:00:00.000Z', updatedAt: '2026-08-29T01:00:00.000Z',
  voided: false, _dirty: false
}, patch);

async function open(page, records = [], orders = ORDERS) {
  await page.addInitScript(([k, o, r]) => localStorage.setItem(k, JSON.stringify({
    version: 1, deviceName: 'เครื่องหัวหน้า',
    deadlineOffsets: { winding: 10, assembly: 17, support: null, inspection: 24, shipping: 28 },
    chartPref: { mode: '14', from: '', to: '' },
    orders: o, records: r, deliveryNotes: [], deltaWip: [], deliveryLog: [], importHistory: []
  })), [K_STATE, orders, records]);
  await page.goto(APP);
  await waitReady(page);
  await page.click('.tab-btn[data-tab="entry"]');
  await page.fill('#entryDate', DATE);
  await expect(page.locator(`#entryTable .row-note[data-order="${orders[0].id}"]`)).toBeVisible();
}

const dlg = page => page.locator('#noteDlg');
const openDlg = (page, oid = OID, date) => page.evaluate(([id, d]) => d ? openNoteDlg(id, 'winding', d) : openNoteDlg(id), [oid, date]);
const focusedId = page => page.evaluate(() => document.activeElement && document.activeElement.id);
/** แต่ละบรรทัดของรายการประวัติ — [วันที่, ข้อความที่เห็น] */
const histRows = page => page.locator('#ndList li').evaluateAll(lis => lis.map(li =>
  [li.firstElementChild ? li.firstElementChild.textContent : '', li.textContent]));
/** เครื่องอื่นแก้ record ของ OID วันที่ DATE แล้วรอบซิงค์วาดจอ */
const otherDevice = (page, patch, oid = OID) => page.evaluate(([id, d, p]) => {
  const r = state.records.find(x => x.orderId === id && x.process === 'winding' && x.date === d);
  Object.assign(r, p, { updatedAt: '2026-08-29T09:00:00.000Z' });
  renderAll();
}, [oid, DATE, patch]);
const recOf = (page, oid = OID) => page.evaluate(([id, d]) =>
  JSON.parse(JSON.stringify(state.records.find(r => r.orderId === id && r.process === 'winding' && r.date === d))), [oid, DATE]);

// ── ประวัติ (เกณฑ์ข้อ 25 26 27 34 39 49) ────────────────────────────────────────────────────

const STORY = [
  rec({ date: day(21), note: 'ก่อนปิด ห้ามเห็น', noteBy: 'ผู้กรอก ซ', fixNote: 'วิธีแก้ก่อนปิด ห้ามเห็น', fixBy: 'หัวหน้า ซ' }),
  rec({ date: day(22), note: 'เคลียร์แล้ว' }),                                           // คำปิดเก่า (ข้อมูลเก่า)
  rec({ date: day(24), note: 'เครื่องเสีย', noteBy: 'ผู้กรอก ก' }),
  rec({ date: day(25), fixNote: 'ย้ายงานไปเครื่องสำรอง', fixBy: 'หัวหน้า ข' }),           // วันที่เหตุผลยกมา: มีแต่วิธีแก้
  rec({ date: day(26), note: 'เครื่องสั่นผิดปกติ', fixNote: 'แจ้งช่างแล้ว', fixBy: 'หัวหน้า ข' }),   // พิมพ์ทับ · ข้อมูลเก่าไม่มีชื่อ
  rec({ date: day(27), note: 'ถูกยกเลิก ห้ามเห็น', noteBy: 'ผู้กรอก ซ', voided: true }),
  rec({ date: day(28) }),                                                                 // คีย์ยอดเฉย ๆ ไม่มีอะไร
  rec({ date: DATE, note: 'ของวันที่เลือก', noteBy: 'ผู้กรอก ค' }),
  rec({ date: day(30), note: 'อนาคต ห้ามเห็น', noteBy: 'ผู้กรอก ซ' }),
  rec({ date: day(31), fixNote: 'อนาคตสอง', fixBy: 'หัวหน้า ซ' }),
  rec({ orderId: OID2, date: day(26), note: 'ใบอื่น ห้ามเห็น', noteBy: 'ผู้กรอก ซ' }),
  rec({ process: 'assembly', date: day(26), note: 'ขั้นอื่น ห้ามเห็น', noteBy: 'ผู้กรอก ซ' }),
];

test('ประวัติ: ใหม่สุดก่อน · วันที่เลือกไม่ซ้ำ · เหตุผลที่ถูกพิมพ์ทับยังอยู่ · ไม่มีอะไรก่อนคำปิดเก่า มีแถวเทาบอก · ไม่ข้ามใบ ขั้น ยกเลิก', async ({ page }) => {
  await open(page, STORY);
  await openDlg(page);
  const rows = await histRows(page);
  expect(rows.map(r => r[0]), 'ใหม่สุดก่อน วันที่เลือก (29) ไม่อยู่ในรายการ แถวเทาท้ายสุด').toEqual(['26/08', '25/08', '24/08', '22/08']);
  expect(rows[0][1]).toContain('เครื่องสั่นผิดปกติ');
  expect(rows[0][1], 'ข้อมูลเก่าไม่มีชื่อ ต้องบอก ไม่ใช่ว่าง (ข้อ 18)').toContain('ไม่ได้ลงชื่อไว้');
  expect(rows[0][1]).toContain('แจ้งช่างแล้ว');
  expect(rows[1][1]).toContain('ย้ายงานไปเครื่องสำรอง');
  expect(rows[1][1]).toContain('หัวหน้า ข');
  expect(rows[2][1], 'เหตุผลที่ถูกพิมพ์ทับยังอยู่ (ข้อ 26)').toContain('เครื่องเสีย');
  expect(rows[2][1]).toContain('ผู้กรอก ก');
  expect(rows[3][1]).toContain('ปิดแล้ว');
  expect(rows[3][1]).toContain('ก่อนหน้านี้ไม่แสดง');
  const all = await page.locator('#noteDlg').innerText();
  expect(all, 'ไม่มีอะไรก่อนคำปิด · ไม่ข้ามใบ · ไม่ข้ามขั้น · ข้ามที่ยกเลิก · ไม่มีอนาคต').not.toContain('ห้ามเห็น');
  await expect(page.locator('#ndHistN')).toHaveText('3 วัน');
  await expect(page.locator('#ndNote'), 'ของวันที่เลือกอยู่ในช่องกรอก').toHaveValue('ของวันที่เลือก');
  await expect(page.locator('#ndSub')).toContainText('วันที่ 29/08/2569 · ประวัติถึงวันที่นี้');
  await expect(page.locator('#ndAfter')).toHaveText('หลังวันที่ 29/08 มีบันทึกอีก 2 วัน — เปลี่ยนวันที่ที่หน้าคีย์ยอดถ้าจะดู');
});

test('ประวัติผูกกับวันที่บนจอ: ย้อนวันแล้วไม่เห็นของหลังวันนั้น และบอกจำนวนวันหลังจากนั้น (ข้อ 39) · เหตุผลที่ยกมามี ↩', async ({ page }) => {
  await open(page, STORY);
  await page.fill('#entryDate', day(25));   // เปลี่ยนวันที่ที่หน้าคีย์ยอดแล้วเปิดใหม่ — ไม่ต้องโหลดหน้า
  await openDlg(page);
  expect((await histRows(page)).map(r => r[0])).toEqual(['24/08', '22/08']);
  expect((await histRows(page))[0][1], 'วันที่เหตุผลยกมาถึงวันที่เลือก มีเครื่องหมาย ↩').toContain('↩ เครื่องเสีย');
  await expect(page.locator('#ndFix'), 'วิธีแก้ของวันที่เลือกอยู่ในช่องกรอก').toHaveValue('ย้ายงานไปเครื่องสำรอง');
  await expect(page.locator('#ndAfter')).toHaveText('หลังวันที่ 25/08 มีบันทึกอีก 4 วัน — เปลี่ยนวันที่ที่หน้าคีย์ยอดถ้าจะดู');
  await page.click('#ndClose');

  await page.fill('#entryDate', day(31));
  await openDlg(page);
  await expect(page.locator('#ndAfter'), 'วันล่าสุด = ไม่มีบรรทัดนี้').toBeHidden();
  expect((await histRows(page)).map(r => r[0])).toEqual(['30/08', '29/08', '26/08', '25/08', '24/08', '22/08']);
  await page.click('#ndClose');

  await openDlg(page, OID3);
  await expect(page.locator('#ndList li')).toHaveText(['ยังไม่มีวันก่อนหน้า']);
  await expect(page.locator('#ndHistN')).toHaveText('');
});

test('G3: ข้อความทดสอบในเหตุผล ชื่อ วิธีแก้ ชื่อผู้ลงวิธีแก้ ของแถวที่สอง วันก่อนและวันถัดไป — ไม่ทำงาน ไม่แตก', async ({ page }) => {
  const X = '"><img src=x onerror="window.__x=1">';
  const bad = d => rec({ orderId: OID2, date: d, note: X, noteBy: X, fixNote: X, fixBy: X });
  await open(page, [bad(day(28)), bad(day(30)), rec({ orderId: OID2, date: day(31), qty: 10 })]);
  for (const d of [DATE, day(31)]) {   // 31 = วันก่อน (28) และวันถัดไป (30) ของวันที่ 29 อยู่ในรายการทั้งคู่
    await openDlg(page, OID2, d);
    await page.waitForTimeout(150);
    expect(await page.locator('#noteDlg img').count(), d).toBe(0);
    expect(await page.locator('#ndList').innerText()).toContain(X);
    await page.click('#ndClose');
  }
  // แถบยกมา · ชนกัน · บรรทัดส้มตอนล้าง เป็น textContent — ยิงผ่านทุกทางด้วย
  await page.evaluate(([id, x]) => { state.records.push({ id: 'G1', date: '2026-08-29', orderId: id, process: 'winding', qty: 1,
    note: x, noteBy: x, fixNote: '', fixBy: '', deviceName: 'อื่น', createdAt: '', updatedAt: '', voided: false }); }, [OID2, X]);
  await openDlg(page, OID2);
  await page.fill('#ndNote', '');
  await otherDevice(page, { fixNote: X, fixBy: X }, OID2);
  await page.waitForTimeout(150);
  expect(await page.locator('#noteDlg img').count()).toBe(0);
  await expect(page.locator('#ndConflict')).toContainText(X);
  expect(await page.evaluate(() => window.__x)).toBeUndefined();
});

test('G3: วันที่ของ record ที่ซิงค์มาเป็นอะไรก็ได้ — คอลัมน์วันที่ของประวัติและแถวคำปิดเก่าไม่แทรกแท็ก (Tess #161 ข้อ 2)', async ({ page }) => {
  /* `ndDm()` ตัดตัวอักษรจากวันที่ดิบ แล้วไปลง innerHTML ของ #ndList · ห้ามแก้ `ndDm` เอง — ที่อื่นใช้กับ textContent */
  await open(page, [rec({ date: '1999-<b-<i', note: 'เหตุผลวันแปลก', noteBy: 'ผู้กรอก ก' }),
    rec({ orderId: OID2, date: '1999-<u-<s', note: 'เคลียร์แล้ว' })]);
  await openDlg(page);
  expect(await page.locator('#ndList b, #ndList i').count(), 'ไม่มีแท็กแทรกเข้ามา').toBe(0);
  expect((await histRows(page))[0][0], 'เห็นตัวอักษรตามจริง').toBe('<i/<b');
  await page.click('#ndClose');
  await openDlg(page, OID2);
  expect(await page.locator('#ndList u, #ndList s').count(), 'แถวคำปิดเก่าก็ไม่แทรก').toBe(0);
  expect((await histRows(page))[0][0]).toBe('<s/<u');
});

// ── ชนกันระหว่างเครื่อง (ข้อ 10 61) ────────────────────────────────────────────────────────

test('ชนกัน — ช่องที่ยังไม่ได้พิมพ์เติมค่าใหม่ให้ ปุ่มยังเป็นบันทึก · ไม่เติมชื่อ · ไม่ถือว่าค้าง Esc ปิดได้ทีเดียว', async ({ page }) => {
  await open(page, [rec({ note: 'เครื่องเสีย', noteBy: 'ผู้กรอก ก' })]);
  await openDlg(page);
  expect(await focusedId(page)).toBe('ndFix');
  await otherDevice(page, { fixNote: 'เปลี่ยนใบมีด', fixBy: 'หัวหน้า ข' });
  await expect(page.locator('#ndConflict')).toHaveText('เครื่องอื่นเพิ่งบันทึกวิธีแก้ของวันนี้: “เปลี่ยนใบมีด” · หัวหน้า ข');
  await expect(page.locator('#ndFix')).toHaveValue('เปลี่ยนใบมีด');
  await expect(page.locator('#ndFixMeta')).toHaveText('บันทึกไว้โดย หัวหน้า ข');
  await expect(page.locator('#ndFixBy'), 'ช่องชื่อไม่เติมให้เด็ดขาด').toHaveValue('');
  await expect(page.locator('#ndSave')).toHaveText('บันทึก');
  expect(await focusedId(page), 'โฟกัสไม่หลุด').toBe('ndFix');
  await page.keyboard.press('Escape');
  await expect(dlg(page), 'ค่าที่เติมให้ไม่ใช่ "พิมพ์ค้าง"').toBeHidden();
});

test('ชนกัน — พิมพ์ค้างอยู่ คำที่พิมพ์ไม่ถูกทับ ปุ่มเป็น "บันทึกทับ" · กดแล้วได้ของเรา', async ({ page }) => {
  await open(page, [rec({ note: 'เครื่องเสีย', noteBy: 'ผู้กรอก ก' })]);
  await openDlg(page);
  await page.keyboard.type('ของเครื่องนี้');
  await otherDevice(page, { fixNote: 'ของเครื่องอื่น', fixBy: 'หัวหน้า ข', note: 'เหตุผลใหม่จากเครื่องอื่น', noteBy: 'ผู้กรอก ข' });
  await expect(page.locator('#ndFix')).toHaveValue('ของเครื่องนี้');
  await expect(page.locator('#ndNote'), 'ช่องเหตุผลไม่ได้พิมพ์ → เติมของใหม่').toHaveValue('เหตุผลใหม่จากเครื่องอื่น');
  await expect(page.locator('#ndConflict')).toContainText('เครื่องอื่นเพิ่งบันทึกเหตุผลของวันนี้: “เหตุผลใหม่จากเครื่องอื่น” · ผู้กรอก ข');
  await expect(page.locator('#ndConflict')).toContainText('— ที่คุณพิมพ์ยังอยู่ กด “บันทึกทับ” ถ้าจะใช้ของคุณแทน');
  await expect(page.locator('#ndSave')).toHaveText('บันทึกทับ');
  expect(await page.evaluate(() => [document.activeElement.id, document.activeElement.selectionStart])).toEqual(['ndFix', 'ของเครื่องนี้'.length]);
  await page.fill('#ndFixBy', 'หัวหน้า ค');
  await page.click('#ndSave');
  await expect(dlg(page)).toBeHidden();
  const r = await recOf(page);
  expect([r.note, r.noteBy, r.fixNote, r.fixBy], 'เหตุผลของเครื่องอื่นอยู่ วิธีแก้เป็นของเรา')
    .toEqual(['เหตุผลใหม่จากเครื่องอื่น', 'ผู้กรอก ข', 'ของเครื่องนี้', 'หัวหน้า ค']);
});

test('ไม่ชนกัน — เครื่องอื่นคีย์ยอดแถวเดียวกัน (updatedAt ยอดเปลี่ยน ค่าเหตุผลเท่าเดิม) ไม่มีแถบ ปุ่มบันทึกปกติ', async ({ page }) => {
  await open(page, [rec({ note: 'เครื่องเสีย', noteBy: 'ผู้กรอก ก', fixNote: 'เปลี่ยนใบมีด', fixBy: 'หัวหน้า ข' })]);
  await openDlg(page);
  await page.keyboard.type(' เพิ่ม');
  await otherDevice(page, { qty: 900 });
  await otherDevice(page, { note: ' เครื่องเสีย ' });   // ซิงค์มาติดช่องว่าง = ค่าเดิม
  await expect(page.locator('#ndConflict')).toBeHidden();
  await expect(page.locator('#ndSave')).toHaveText('บันทึก');
  await expect(page.locator('#ndFix')).toHaveValue('เปลี่ยนใบมีด เพิ่ม');
});

test('เครื่องอื่นยกเลิกระหว่างเปิด — แถบแดงขึ้นทันทีที่ซิงค์ ปุ่มบันทึกล็อก คำยังอยู่ โฟกัสไม่หลุด', async ({ page }) => {
  await open(page, [rec()]);
  await openDlg(page);
  await page.keyboard.type('เครื่องเสีย');
  await otherDevice(page, { voided: true });
  await expect(page.locator('#ndVoided')).toHaveText(VOIDED_MSG);
  await expect(page.locator('#ndSave')).toBeDisabled();
  await expect(page.locator('#ndNote')).toHaveValue('เครื่องเสีย');
  expect(await focusedId(page)).toBe('ndNote');
  await expect(page.locator('#ndFoot')).toHaveText('ยังไม่ได้บันทึก');
  await page.keyboard.press('Enter');   // ตัวบันทึกไม่ถูกเรียก (ปุ่มล็อก) · record ยังยกเลิกอยู่ ไม่ถูกปลุก
  expect((await recOf(page)).voided).toBe(true);
  await page.focus('#ndSave').catch(() => {});
  await page.evaluate(() => { document.getElementById('ndSave').focus(); });
  expect(await focusedId(page), 'ปุ่มที่ล็อกรับโฟกัสไม่ได้ — ต้องไม่ตก BODY').not.toBe('');
});

test('ชนกัน — เปิดตอนยังไม่มีเหตุผล แล้วเครื่องอื่นบันทึกเหตุผล: ส่วนวิธีแก้ต้องโผล่ ลงวิธีแก้ได้ไม่ต้องปิดเปิดใหม่ (Tess #161 ข้อ 4)', async ({ page }) => {
  await open(page, [rec()]);
  await openDlg(page);
  await expect(page.locator('#ndFixSec'), 'ฉาก: ยังไม่มีเหตุผล = ไม่มีส่วนวิธีแก้').toBeHidden();
  await otherDevice(page, { note: 'เครื่องเสีย', noteBy: 'ผู้กรอก ข' });
  await expect(page.locator('#ndNote')).toHaveValue('เครื่องเสีย');
  await expect(page.locator('#ndFixSec')).toBeVisible();
  await page.fill('#ndFix', 'เปลี่ยนใบมีด');
  await page.fill('#ndFixBy', 'หัวหน้า ค');
  await page.click('#ndSave');
  await expect(dlg(page)).toBeHidden();
  const r = await recOf(page);
  expect([r.note, r.noteBy, r.fixNote, r.fixBy]).toEqual(['เครื่องเสีย', 'ผู้กรอก ข', 'เปลี่ยนใบมีด', 'หัวหน้า ค']);
});

test('ชนกัน — เครื่องอื่นบันทึกเหตุผลระหว่างเปิด แล้วคนลบช่องจนว่าง: บรรทัดส้มต้องขึ้นตามค่าใหม่ (Tess #161 ข้อ 5)', async ({ page }) => {
  await open(page, [rec({ date: day(27), note: 'แม่พิมพ์บิ่น', noteBy: 'ผู้กรอก ก' }), rec()]);
  await openDlg(page);
  await expect(page.locator('#ndCarry'), 'ฉาก: เปิดตอนมีแต่เหตุผลยกมา').toBeVisible();
  await otherDevice(page, { note: 'เครื่องเสีย', noteBy: 'ผู้กรอก ข', fixNote: 'เปลี่ยนใบมีด', fixBy: 'หัวหน้า ค' });
  await expect(page.locator('#ndNote')).toHaveValue('เครื่องเสีย');
  await page.fill('#ndNote', '');
  await expect(page.locator('#ndNoteMsg')).toHaveText('ล้างเหตุผลของวันนี้ · ↩ “แม่พิมพ์บิ่น” จาก 27/08 จะกลับมาแสดง · วิธีแก้ของวันนี้ยังอยู่');
  await expect(page.locator('#ndNoteMsg')).toHaveClass(/warn/);
  await page.fill('#ndFix', '');
  await expect(page.locator('#ndFixMsg')).toHaveText('ล้างวิธีแก้ของวันนี้ · เหตุผลไม่เปลี่ยน');
});

// ── บรรทัดส้มตอนล้าง (ข้อ 36) · ตัวนับ · วางยาวเกิน ─────────────────────────────────────────

test('ล้างเหตุผลของวัน — บรรทัดส้มบอกว่าเหตุผลจากวันไหนจะกลับมา และวิธีแก้ยังอยู่ · พิมพ์กลับแล้วหาย', async ({ page }) => {
  await open(page, [rec({ date: day(27), note: 'แม่พิมพ์บิ่น', noteBy: 'ผู้กรอก ก' }),
    rec({ note: 'เครื่องเสีย', noteBy: 'ผู้กรอก ข', fixNote: 'เปลี่ยนใบมีด', fixBy: 'หัวหน้า ค' }),
    rec({ orderId: OID2, note: 'รองาน', noteBy: 'ผู้กรอก ข' })]);
  await openDlg(page);
  await page.fill('#ndNote', '');
  const m = page.locator('#ndNoteMsg');
  await expect(m).toHaveText('ล้างเหตุผลของวันนี้ · ↩ “แม่พิมพ์บิ่น” จาก 27/08 จะกลับมาแสดง · วิธีแก้ของวันนี้ยังอยู่');
  await expect(m).toHaveClass(/warn/);
  await page.fill('#ndNote', 'เครื่อง');
  await expect(m).toBeHidden();
  await page.fill('#ndFix', '');
  await expect(page.locator('#ndFixMsg')).toHaveText('ล้างวิธีแก้ของวันนี้ · เหตุผลไม่เปลี่ยน');
  await page.click('#ndClose');

  await openDlg(page, OID2);
  await page.fill('#ndNote', '');
  await expect(m).toHaveText('ล้างเหตุผลของวันนี้ · แถวนี้จะไม่มีเหตุผล');
  await page.keyboard.press('Enter');   // ล้างไม่ต้องใส่ชื่อ (เจ้าของรับแล้ว)
  await expect(dlg(page)).toBeHidden();
  expect((await recOf(page, OID2)).note).toBe('');
});

test('ตัวนับขึ้นตั้งแต่ 80% (92/100) เต็มแล้วแดง · วางยาวเกินตัดแล้วบอก · วางหลายบรรทัดต่อเป็นบรรทัดเดียว', async ({ page }) => {
  await open(page, [rec({ note: 'เครื่องเสีย', noteBy: 'ผู้กรอก ก' })]);
  await openDlg(page, OID2);
  const cnt = page.locator('#ndNoteCnt');
  await page.fill('#ndNote', 'ก'.repeat(79));
  await expect(cnt).toHaveText('');
  await page.fill('#ndNote', 'ก'.repeat(92));
  await expect(cnt).toHaveText('92/100');
  await expect(cnt).not.toHaveClass(/full/);
  const paste = (sel, text) => page.locator(sel).evaluate((el, t) => {
    const dt = new DataTransfer(); dt.setData('text/plain', t);
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  }, text);
  await page.fill('#ndNote', '');
  await paste('#ndNote', 'ข'.repeat(158));
  await expect(page.locator('#ndNote')).toHaveValue('ข'.repeat(100));
  await expect(page.locator('#ndNoteMsg')).toHaveText('ยาวเกิน ตัดเหลือ 100 ตัว (วางมา 158 ตัว) — ยังแก้ได้ก่อนบันทึก');
  await expect(cnt).toHaveText('100/100');
  await expect(cnt).toHaveClass(/full/);
  await page.click('#ndClose');

  await openDlg(page);
  await paste('#ndFix', 'บรรทัดหนึ่ง\r\nบรรทัดสอง\nบรรทัดสาม');
  await expect(page.locator('#ndFix')).toHaveValue('บรรทัดหนึ่ง บรรทัดสอง บรรทัดสาม');
  await expect(page.locator('#ndFixMsg')).toBeHidden();
  await paste('#ndFix', 'ค'.repeat(190));   // รวมแล้วเกิน 200 นับหลังเปลี่ยนขึ้นบรรทัดเป็นช่องว่าง
  await expect(page.locator('#ndFix')).toHaveValue(('บรรทัดหนึ่ง บรรทัดสอง บรรทัดสาม' + 'ค'.repeat(190)).slice(0, 200));
  const all = ('บรรทัดหนึ่ง บรรทัดสอง บรรทัดสาม' + 'ค'.repeat(190)).length;   // นับรวมหลังวาง ตาม mock
  await expect(page.locator('#ndFixMsg')).toHaveText(`ยาวเกิน ตัดเหลือ 200 ตัว (วางมา ${all} ตัว) — ยังแก้ได้ก่อนบันทึก`);
});

// ── จอหน้างาน 1024 ซูม 125% (ข้อ 27) ───────────────────────────────────────────────────────

test('จอ 819 × 530: ประวัติ 8 วัน + แถบเตือนสองแถบ — ปุ่มบันทึกอยู่ในจอ รายการเลื่อนในตัว', async ({ page }) => {
  await page.setViewportSize({ width: 819, height: 530 });
  const days = [20, 21, 22, 23, 24, 25, 26, 27].map((d, i) => rec({ date: day(d), note: 'เหตุผลวันที่ ' + d + ' ยาวพอให้ตัดบรรทัดบนจอแคบ',
    noteBy: 'ผู้กรอก ' + i, fixNote: i % 2 ? 'วิธีแก้วันที่ ' + d : '', fixBy: i % 2 ? 'หัวหน้า ' + i : '' }));
  await open(page, days.concat(rec({ qty: 300 })));
  await openDlg(page);
  await expect(page.locator('#ndCarry')).toBeVisible();
  await otherDevice(page, { fixNote: 'เครื่องอื่นลงวิธีแก้ยาว ๆ ให้แถบตัดสองบรรทัดบนจอแคบของหน้างาน', fixBy: 'หัวหน้า ข' });
  await expect(page.locator('#ndConflict')).toBeVisible();
  expect(await page.locator('#ndList li').count()).toBe(8);
  const g = await page.evaluate(() => {
    const s = document.getElementById('ndSave').getBoundingClientRect(), l = document.getElementById('ndList');
    const box = document.querySelector('.note-dlg');
    return { saveBottom: s.bottom, saveTop: s.top, listScrolls: l.scrollHeight > l.clientHeight + 4, listH: l.clientHeight,
      boxScrolled: box.scrollHeight > box.clientHeight + 1, bodyScrolled: (b => b.scrollHeight > b.clientHeight + 1)(document.querySelector('.nd-body')),
      histH: document.querySelector('.nd-hist').getBoundingClientRect().height,
      floor: 1 + document.querySelector('.nd-hh').getBoundingClientRect().height + 56 };
  });
  expect(g.saveBottom, 'ปุ่มบันทึกอยู่ในจอ').toBeLessThanOrEqual(530);
  expect(g.listScrolls, 'รายการเลื่อนในตัว ไม่ดันหน้าต่างล้นจอ').toBe(true);
  expect(g.boxScrolled, 'ตัวกล่องไม่ต้องเลื่อน (ทางสำรองยังไม่ถูกใช้)').toBe(false);
  expect(g.listH, 'ยังเห็นรายการอย่างน้อยหนึ่งบรรทัดครึ่ง').toBeGreaterThanOrEqual(50);
  // ส่วนบนหดได้เฉพาะเมื่อประวัติหดจนถึงขั้นต่ำ (เส้นขอบ + หัวจริง + รายการ 56) แล้ว (Tess #161 ข้อ 6) · จอผู้เขียนยังไม่ถึง = ส่วนบนไม่หดเลย
  // (ภาพหน้าต่างที่ 819×614 กับ 819×530 ตรงกับก่อนแก้ทุกพิกเซล) · ฟอนต์ไทยของเครื่องอื่นสูงกว่าได้ จึงเขียนเป็นกฎ ไม่ใช่ false ตายตัว
  expect(!g.bodyScrolled || g.histH <= g.floor + 0.5, 'ส่วนบน (ช่องกรอก + แถบ) ไม่หด ตราบที่ประวัติยังหดได้').toBe(true);
});

test('จอเตี้ยมาก 819 × 360 + สองแถบ + ส่วนวิธีแก้ — ปุ่มบันทึกยังอยู่ในกล่อง ส่วนบนเลื่อนในตัวแทน (Tess #161 ข้อ 6)', async ({ page }) => {
  await page.setViewportSize({ width: 819, height: 360 });
  await open(page, [20, 21, 22, 23].map(d => rec({ date: day(d), note: 'เหตุผลวันที่ ' + d, noteBy: 'ผู้กรอก ก' })).concat(rec({ qty: 300 })));
  await openDlg(page);
  await otherDevice(page, { fixNote: 'เครื่องอื่นลงวิธีแก้ยาว ๆ ให้แถบตัดสองบรรทัดบนจอแคบของหน้างาน', fixBy: 'หัวหน้า ข' });
  await expect(page.locator('#ndConflict')).toBeVisible();
  await expect(page.locator('#ndFixSec')).toBeVisible();
  const g = await page.evaluate(() => {
    const r = id => document.getElementById(id).getBoundingClientRect(), box = document.querySelector('.note-dlg').getBoundingClientRect();
    const b = document.querySelector('.nd-body');
    return { saveBottom: r('ndSave').bottom, boxBottom: box.bottom, listTop: r('ndList').top, listBottom: r('ndList').bottom,
      bodyScrolls: b.scrollHeight > b.clientHeight + 1 };
  });
  expect(g.saveBottom, 'ปุ่มบันทึกอยู่ในกล่อง').toBeLessThanOrEqual(g.boxBottom + 0.5);
  expect(g.saveBottom, 'ปุ่มบันทึกอยู่ในจอ').toBeLessThanOrEqual(360);
  expect(g.listBottom - g.listTop, 'รายการประวัติยังเห็นอยู่ ไม่ถูกดันออกนอกกล่อง').toBeGreaterThan(40);
  expect(g.listBottom, 'รายการอยู่ในกล่อง').toBeLessThanOrEqual(g.boxBottom + 0.5);
  expect(g.bodyScrolls, 'ที่หายไปคือส่วนบน ซึ่งเลื่อนในตัวได้').toBe(true);
});

// 530 = ฉากที่ Tess วัด (เครื่องที่ฟอนต์ไทยสูงกว่าบีบประวัติถึงขั้นต่ำที่ 530) · 420 = บีบถึงขั้นต่ำบนทุกเครื่อง เทสจึงมีฟันแม้เครื่องผู้เขียน
for (const H of [530, 420])
test(`จอ 819 × ${H} + แถบชนกัน + บรรทัด "หลังวันที่" — บรรทัดนั้นไม่ทับรายการ ไม่ทับแถบปุ่ม รายการไม่ล้นกล่อง (Tess #161 รอบ 2–3)`, async ({ page }) => {
  await page.setViewportSize({ width: 819, height: H });
  await open(page, [rec({ date: day(26), note: 'เครื่องสั่น', noteBy: 'ผู้กรอก ก', fixNote: 'แจ้งช่าง', fixBy: 'หัวหน้า ข' }),
    rec({ date: day(27), note: 'แม่พิมพ์บิ่น', noteBy: 'ผู้กรอก ก' }), rec({ note: 'เครื่องเสีย', noteBy: 'ผู้กรอก ค' }),
    rec({ date: day(30), note: 'รอวัตถุดิบ', noteBy: 'ผู้กรอก ง' })]);
  await openDlg(page);
  await page.fill('#ndFix', 'เปลี่ยนใบมีด');
  await otherDevice(page, { note: 'เครื่องอื่นแก้เหตุผลเป็นข้อความยาวหน่อย', fixNote: 'เครื่องอื่นลงวิธีแก้ยาว ๆ ให้แถบตัดสองบรรทัด', fixBy: 'หัวหน้า ข' });
  await expect(page.locator('#ndConflict')).toBeVisible();
  await expect(page.locator('#ndAfter')).toBeVisible();
  expect(await page.locator('#ndList li').count()).toBe(2);
  const g = await page.evaluate(() => {
    const r = el => el.getBoundingClientRect();
    return { after: r(ndEl('ndAfter')), list: r(ndEl('ndList')), foot: r(document.querySelector('.nd-foot')),
      hist: r(document.querySelector('.nd-hist')) };
  });
  // ฉากนี้บีบประวัติลงถึงขั้นต่ำ · บรรทัดนี้เคยอยู่ในกล่องประวัติ จึงล้นออกนอกกล่อง ทับแถวที่สองและขอบแถบปุ่ม (รอบ 2)
  // ขั้นต่ำเดิมเป็นเลขเดา 84px ซึ่งเล็กกว่าหัว + รายการบนเครื่องที่ฟอนต์ไทยสูงกว่า → รายการล้นออกนอกกล่อง 4px (รอบ 3)
  expect(g.list.bottom, 'รายการอยู่ในกล่องประวัติ ไม่ล้นออกมา').toBeLessThanOrEqual(g.hist.bottom + 0.5);
  expect(g.after.top, 'บรรทัด "หลังวันที่" อยู่ใต้รายการ ไม่ทับ').toBeGreaterThanOrEqual(g.list.bottom - 0.5);
  expect(g.after.bottom, 'บรรทัด "หลังวันที่" อยู่เหนือแถบปุ่ม ไม่ทับ').toBeLessThanOrEqual(g.foot.top + 0.5);
});

// ── ข้อสังเกตของ Tess บนใบ 2 (เจ้าของสั่งรวมในใบนี้) ───────────────────────────────────────

test('(ก) เหตุผลยกมา เผลอพิมพ์ชื่อลงช่องผู้กรอกแต่ตั้งใจลงแค่วิธีแก้ — บอกตรงเหตุ ชี้ช่องชื่อ ลบชื่อแล้วบันทึกได้', async ({ page }) => {
  await open(page, [rec({ date: day(27), note: 'แม่พิมพ์บิ่น', noteBy: 'ผู้กรอก ก' })]);
  await openDlg(page);
  await page.fill('#ndNoteBy', 'หัวหน้า ข');
  await page.fill('#ndFix', 'ส่งแม่พิมพ์ซ่อม');
  await page.fill('#ndFixBy', 'หัวหน้า ข');
  await page.click('#ndSave');
  const m = page.locator('#ndNoteMsg');
  await expect(m).toHaveText('ใส่ชื่อผู้กรอกไว้ แต่ไม่ได้พิมพ์เหตุผล — ถ้าไม่ได้จะเปลี่ยนเหตุผล ให้ลบชื่อออก');
  await expect(m).not.toContainText('พิมพ์เหตุผลก่อนบันทึก');
  expect(await focusedId(page)).toBe('ndNoteBy');
  await expect(page.locator('#ndNoteBy')).toHaveClass(/bad/);
  expect(await page.evaluate(() => state.records.filter(r => r.date === '2026-08-29').length), 'ไม่เขียนอะไร').toBe(0);
  await page.fill('#ndNoteBy', '');
  await page.click('#ndSave');
  await expect(dlg(page)).toBeHidden();
  expect((await recOf(page)).fixNote).toBe('ส่งแม่พิมพ์ซ่อม');
});

test('(ก) ต่อ — ทำตามคำเตือนด้วยการพิมพ์ข้อความแทนลบชื่อ: คำเตือนและกรอบแดงที่ช่องชื่อต้องหาย (Tess #161 ข้อ 3)', async ({ page }) => {
  await open(page, [rec({ date: day(27), note: 'แม่พิมพ์บิ่น', noteBy: 'ผู้กรอก ก' }), rec({ orderId: OID2, note: 'รองาน', noteBy: 'ผู้กรอก ก' })]);
  await openDlg(page);
  await page.fill('#ndNoteBy', 'หัวหน้า ข');
  await page.click('#ndSave');
  await expect(page.locator('#ndNoteMsg')).toHaveText('ใส่ชื่อผู้กรอกไว้ แต่ไม่ได้พิมพ์เหตุผล — ถ้าไม่ได้จะเปลี่ยนเหตุผล ให้ลบชื่อออก');
  await page.click('#ndNote');
  await page.keyboard.type('เครื่องเสีย');
  await expect(page.locator('#ndNoteMsg')).toBeHidden();
  await expect(page.locator('#ndNoteBy')).not.toHaveClass(/bad/);
  await page.click('#ndClose');

  await openDlg(page, OID2);
  await page.fill('#ndFixBy', 'หัวหน้า ข');
  await page.click('#ndSave');
  await expect(page.locator('#ndFixMsg')).toHaveText('ใส่ชื่อผู้ลงวิธีแก้ไว้ แต่ไม่ได้พิมพ์วิธีแก้ — ถ้าไม่ได้จะลงวิธีแก้ ให้ลบชื่อออก');
  await page.click('#ndFix');
  await page.keyboard.type('เปลี่ยนใบมีด');
  await expect(page.locator('#ndFixMsg')).toBeHidden();
  await expect(page.locator('#ndFixBy')).not.toHaveClass(/bad/);
});

test('(ข) ขาดชื่อ — คำเตือนอยู่ใต้ช่องชื่อที่ขึ้นกรอบแดง ไม่ใช่ใต้ช่องข้อความ (ทั้งสองส่วน)', async ({ page }) => {
  await open(page, [rec({ note: 'เครื่องเสีย', noteBy: 'ผู้กรอก ก' })]);
  const under = (msg, field) => page.evaluate(([m, f]) => {
    const a = document.getElementById(m), b = document.getElementById(f);
    const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
    return { same: a.parentNode === b.parentNode, below: ra.top >= rb.bottom - 1, left: Math.abs(ra.left - rb.left) <= 1 };
  }, [msg, field]);
  await openDlg(page, OID2);
  await page.fill('#ndNote', 'รอวัตถุดิบ');
  await page.click('#ndSave');
  await expect(page.locator('#ndNoteMsg')).toHaveText('ใส่ชื่อผู้กรอกก่อนบันทึก');
  await expect(page.locator('#ndNoteBy')).toHaveClass(/bad/);
  expect(await under('ndNoteMsg', 'ndNoteBy')).toEqual({ same: true, below: true, left: true });
  await page.click('#ndClose');

  await openDlg(page);
  await page.keyboard.type('เปลี่ยนใบมีด');
  await page.keyboard.press('Enter');
  await expect(page.locator('#ndFixMsg')).toHaveText('ใส่ชื่อผู้ลงวิธีแก้ก่อนบันทึก');
  expect(await under('ndFixMsg', 'ndFixBy')).toEqual({ same: true, below: true, left: true });
  // ข้อความที่ผิดที่ช่องข้อความยังอยู่ใต้ช่องข้อความ
  await page.fill('#ndFix', 'ย'.repeat(10));
  await page.evaluate(() => { const r = saveEntryNote; window.saveEntryNote = () => ({ ok: false, why: 'fixLong' }); window.__r = r; });
  await page.fill('#ndFixBy', 'หัวหน้า ข');
  await page.click('#ndSave');
  expect(await under('ndFixMsg', 'ndFix')).toEqual({ same: true, below: true, left: true });
});

test('(ค) ปุ่มบันทึกล็อกแล้วกด Esc แล้วพิมพ์ต่อ — ท้ายหน้าต่างไม่กลับเป็น "บันทึกแล้วเขียนทับ…"', async ({ page }) => {
  await open(page, [rec(), rec({ orderId: OID2 })]);
  for (const viaSync of [false, true]) {
    const oid = viaSync ? OID2 : OID;
    await openDlg(page, oid);
    await page.keyboard.type('เครื่องเสีย');
    await page.fill('#ndNoteBy', 'ผู้กรอก ก');
    if (viaSync) await otherDevice(page, { voided: true }, OID2);
    else {
      await page.evaluate(id => { state.records.find(r => r.orderId === id).voided = true; }, oid);
      await page.click('#ndSave');
    }
    await expect(page.locator('#ndSave')).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(page.locator('#ndFoot')).toHaveText('ที่พิมพ์ไว้ยังไม่ได้บันทึก — กด Esc อีกครั้งเพื่อปิด');
    await page.focus('#ndNote');
    await page.keyboard.type('ต่อ');
    await expect(page.locator('#ndFoot'), viaSync ? 'ล็อกจากรอบซิงค์' : 'ล็อกตอนกดบันทึก').toHaveText('ยังไม่ได้บันทึก');
    await expect(page.locator('#ndFoot')).toHaveClass(/bad/);
    await page.click('#ndClose');
  }
});

// ── คืนโฟกัสตอนปิดหน้าต่าง: เลื่อนตามเฉพาะแถวที่เคยอยู่ในจอ (§12 ข้อ 1 · เกณฑ์เดียวกับตาราง) ─────────

const manyOrders = n => Array.from({ length: n }, (_, i) => Object.assign(order(`PO-C${String(i + 1).padStart(3, '0')}|PN-${i + 1}`, 1)));
const wrapTop = page => page.evaluate(() => document.querySelector('#entryTable').closest('.table-wrap').scrollTop);
const inView = (page, oid) => page.evaluate(id => {
  const el = document.querySelector(`#entryTable .row-note[data-order="${id}"]`), r = el.getBoundingClientRect();
  const wrap = el.closest('.table-wrap'), top = document.querySelector('#entryTable th').getBoundingClientRect().bottom;
  return r.top >= top - 1 && r.bottom <= Math.min(wrap.getBoundingClientRect().bottom, innerHeight) + 1;
}, oid);

test('ปิดหน้าต่างหลังแถวถูกดันออกนอกกรอบระหว่างเปิด — โฟกัสกลับแล้วเลื่อนมาให้เห็น', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 700 });
  const orders = manyOrders(60), target = orders[39].id;
  await open(page, [], orders);
  await expect(page.locator('#entryHideDone'), 'ฉาก: ติ๊กไว้ตั้งต้นแล้ว (16 ธ.ค. 2569)').toBeChecked();
  await page.locator(`#entryTable .row-note[data-order="${target}"]`).scrollIntoViewIfNeeded();
  expect(await inView(page, target), 'ฉาก: เห็นแถวตอนเปิด').toBe(true);
  await openDlg(page, target);
  await page.evaluate(([os, d]) => {   // ระหว่างเปิด: ใบที่ 1–20 ครบยอด → ถูกซ่อน แถวเป้าหมายเลื่อนขึ้นนอกกรอบ
    os.slice(0, 20).forEach((o, i) => state.records.push({ id: 'S' + i, date: d, orderId: o.id, process: 'winding', qty: 12000,
      note: '', deviceName: 'อื่น', createdAt: d + 'T01:00:00.000Z', updatedAt: d + 'T01:00:00.000Z', voided: false }));
    renderAll();
  }, [orders, DATE]);
  expect(await inView(page, target), 'ฉาก: ถูกดันออกจริง').toBe(false);
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => document.activeElement.dataset.order)).toBe(target);
  expect(await inView(page, target), 'ต้องเลื่อนมาให้เห็น').toBe(true);
});

test('แถวไม่ได้อยู่ในจอตั้งแต่ตอนเปิด — ปิดแล้วห้ามดึงจอไปหา (คนเลื่อนไปอ่านที่อื่นอยู่)', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 700 });
  const orders = manyOrders(60), target = orders[5].id;
  await open(page, [], orders);
  await page.evaluate(() => { document.querySelector('#entryTable').closest('.table-wrap').scrollTop = 1200; });
  expect(await inView(page, target), 'ฉาก: แถวอยู่นอกจอ').toBe(false);
  const before = await wrapTop(page);
  await openDlg(page, target);
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => document.activeElement.dataset.order)).toBe(target);
  expect(await wrapTop(page), 'จอต้องไม่เด้ง').toBe(before);
});

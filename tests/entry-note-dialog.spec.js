// หน้าต่างเหตุผล + ลงชื่อ + วิธีแก้รายวัน — ใบ 1: ข้อมูล + ตัวบันทึก (เจ้าของสั่ง 12–13 ธ.ค. 2569)
//
// หน้าต่างเปิดจากปุ่มในเซลล์ตั้งแต่ใบ 5 (เทสของปุ่มอยู่ entry-note.spec.js · entry-note-button.spec.js) · ทุกข้อในไฟล์นี้เรียก `saveEntryNote()` กับ `buildFixIndex()` ตรง
// สัญญาของตัวบันทึก: `saveEntryNote(orderId, process, date, patch)` · patch มีได้สองส่วน
//   `{note, noteBy}` · `{fixNote, fixBy}` — ส่วนไหนไม่มีคีย์ = ไม่แตะ · ตรวจครบก่อนแล้วเขียนครั้งเดียว
// ชื่อคน เลข PO และข้อความทั้งหมดในไฟล์นี้เป็นของสมมติ

const { test, expect } = require('@playwright/test');
const { readSaved, waitReady } = require('./app-state');

const APP = '/production_plan_tracker.html';
const K_STATE = 'tue_order_tracker_v1';
const D1 = '2026-08-27', D2 = '2026-08-28', DATE = '2026-08-29', D4 = '2026-08-30';
const OID = 'PO-B001|PN-DLG-01';

const ORDERS = [{
  id: OID, week: 'WK 34', poNo: 'PO-B001', pn: 'PN-DLG-01', subName: 'TUE-U',
  orderQty: 12000, orderDate: '2026-08-03', status: 'active',
  importedAt: '2026-08-01T00:00:00.000Z', updatedAt: '2026-08-01T00:00:00.000Z', _dirty: false
}];

const rec = (patch = {}) => Object.assign({
  id: 'R1', date: DATE, orderId: OID, process: 'winding', qty: 500, note: '',
  deviceName: 'เครื่องคีย์ยอด', createdAt: '2026-08-29T01:00:00.000Z', updatedAt: '2026-08-29T01:00:00.000Z',
  voided: false, _dirty: false
}, patch);

async function open(page, records = []) {
  await page.addInitScript(([k, o, r]) => localStorage.setItem(k, JSON.stringify({
    version: 1, deviceName: 'เครื่องหัวหน้า',
    deadlineOffsets: { winding: 10, assembly: 17, support: null, inspection: 24, shipping: 28 },
    chartPref: { mode: '14', from: '', to: '' },
    orders: o, records: r, deliveryNotes: [], deltaWip: [], deliveryLog: [], importHistory: []
  })), [K_STATE, ORDERS, records]);
  await page.goto(APP);
  await waitReady(page);
}

const save = (page, patch, date = DATE, process = 'winding') =>
  page.evaluate(([oid, p, d, pa]) => saveEntryNote(oid, p, d, pa), [OID, process, date, patch]);
/** record ของกุญแจนั้นทั้งหมด (ตรวจ A2 ไปด้วย) */
const recsOf = (page, date = DATE, process = 'winding') => page.evaluate(([oid, p, d]) =>
  JSON.parse(JSON.stringify(state.records.filter(r => r.orderId === oid && r.process === p && r.date === d))),
  [OID, process, date]);
const one = async (page, date, process) => {
  const rows = await recsOf(page, date, process);
  expect(rows.length, 'หนึ่งกุญแจต้องมี record เดียว (A2)').toBeLessThanOrEqual(1);
  return rows[0];
};

// ── ส่วนเหตุผล / ส่วนวิธีแก้ ไม่ทับกัน (ข้อ 16 21 28 29) ─────────────────────────────

test('บันทึกเหตุผลพร้อมชื่อ — เขียน note + noteBy ไม่แตะวิธีแก้ ไม่แตะ deviceName', async ({ page }) => {
  await open(page, [rec({ fixNote: 'เปลี่ยนใบมีด', fixBy: 'หัวหน้า ข' })]);
  expect(await save(page, { note: '  เครื่องเสีย  ', noteBy: ' ผู้กรอก ก ' }))
    .toEqual({ ok: true, changed: true, redraw: true });
  const r = await one(page);
  expect([r.note, r.noteBy], 'ตัดช่องว่างหัวท้ายทั้งสองช่อง').toEqual(['เครื่องเสีย', 'ผู้กรอก ก']);
  expect([r.fixNote, r.fixBy], 'บันทึกเหตุผลห้ามแตะวิธีแก้').toEqual(['เปลี่ยนใบมีด', 'หัวหน้า ข']);
  expect(r.deviceName, 'ชื่อเครื่องคือคนคีย์ยอด ห้ามทับ').toBe('เครื่องคีย์ยอด');
  expect(Number(r.qty), 'ยอดห้ามถูกแตะ').toBe(500);
  expect(r._dirty).toBe(true);
  const saved = (await readSaved(page, K_STATE)).records.find(x => x.id === 'R1');
  expect(saved.noteBy, 'ต้องลงที่เก็บในเครื่องก่อนซิงค์ (D7)').toBe('ผู้กรอก ก');
});

test('บันทึกวิธีแก้ — ไม่แตะ note และชื่อผู้กรอกเหตุผล · ล้างเหตุผลแล้ววิธีแก้ยังอยู่', async ({ page }) => {
  await open(page, [rec({ note: 'เครื่องเสีย', noteBy: 'ผู้กรอก ก' })]);
  expect((await save(page, { fixNote: 'เปลี่ยนใบมีด', fixBy: 'หัวหน้า ข' })).changed).toBe(true);
  let r = await one(page);
  expect([r.note, r.noteBy], 'บันทึกวิธีแก้ห้ามแตะเหตุผล').toEqual(['เครื่องเสีย', 'ผู้กรอก ก']);
  expect([r.fixNote, r.fixBy]).toEqual(['เปลี่ยนใบมีด', 'หัวหน้า ข']);

  expect((await save(page, { note: '', noteBy: '' })).ok, 'ล้างเหตุผลไม่ต้องใช้ชื่อ').toBe(true);
  r = await one(page);
  expect([r.note, r.noteBy], 'ล้างเหตุผล = ล้างชื่อผู้กรอกด้วย').toEqual(['', '']);
  expect([r.fixNote, r.fixBy], 'วิธีแก้ของวันเดียวกันต้องยังอยู่ (ข้อ 28 · 36)').toEqual(['เปลี่ยนใบมีด', 'หัวหน้า ข']);
});

test('แก้โดยคนอื่น — ชื่อเป็นของคนล่าสุด ทั้งเหตุผลและวิธีแก้ · ไม่เกิดแถวซ้ำ', async ({ page }) => {
  await open(page, [rec()]);
  await save(page, { note: 'เครื่องเสีย', noteBy: 'ผู้กรอก ก' });
  await save(page, { note: 'เครื่องเสีย รอช่าง', noteBy: 'ผู้กรอก ข' });
  await save(page, { fixNote: 'โทรเรียกช่าง', fixBy: 'หัวหน้า ก' });
  await save(page, { fixNote: 'ช่างเปลี่ยนมอเตอร์แล้ว', fixBy: 'หัวหน้า ข' });
  const r = await one(page);
  expect([r.note, r.noteBy]).toEqual(['เครื่องเสีย รอช่าง', 'ผู้กรอก ข']);
  expect([r.fixNote, r.fixBy]).toEqual(['ช่างเปลี่ยนมอเตอร์แล้ว', 'หัวหน้า ข']);
});

// ── ตรวจครบก่อนแล้วเขียนครั้งเดียว (ข้อ 55) ────────────────────────────────────────────

test('สองส่วนพร้อมกัน — เขียน record ครั้งเดียว updatedAt เดียว', async ({ page }) => {
  await open(page, [rec()]);
  const res = await page.evaluate(([oid, d]) => {
    let writes = 0;
    const orig = window.saveState;
    window.saveState = function () { writes++; return orig.apply(this, arguments); };
    try {
      return { res: saveEntryNote(oid, 'winding', d, { note: 'เครื่องเสีย', noteBy: 'ผู้กรอก ก',
        fixNote: 'เปลี่ยนใบมีด', fixBy: 'หัวหน้า ข' }), writes };
    } finally { window.saveState = orig; }
  }, [OID, DATE]);
  expect(res.res).toEqual({ ok: true, changed: true, redraw: true });
  expect(res.writes, 'สองส่วนต้องลงที่เก็บครั้งเดียว').toBe(1);
  const r = await one(page);
  expect([r.note, r.noteBy, r.fixNote, r.fixBy]).toEqual(['เครื่องเสีย', 'ผู้กรอก ก', 'เปลี่ยนใบมีด', 'หัวหน้า ข']);
  expect(r.updatedAt).not.toBe('2026-08-29T01:00:00.000Z');
});

test('สองส่วนแต่ขาดชื่อฝั่งเดียว — ไม่มีฟิลด์ไหนเปลี่ยนเลย ทั้งสองทิศ', async ({ page }) => {
  const start = rec({ note: 'เดิม', noteBy: 'ผู้กรอกเดิม', fixNote: 'วิธีเดิม', fixBy: 'หัวหน้าเดิม' });
  await open(page, [start]);
  const before = await one(page);
  expect(await save(page, { note: 'ใหม่', noteBy: 'ผู้กรอก ก', fixNote: 'วิธีใหม่', fixBy: '  ' }))
    .toEqual({ ok: false, why: 'noName' });
  expect(await save(page, { note: 'ใหม่', noteBy: '', fixNote: 'วิธีใหม่', fixBy: 'หัวหน้า ข' }))
    .toEqual({ ok: false, why: 'noName' });
  expect(await save(page, { note: 'ใหม่', noteBy: 'ผู้กรอก ก', fixNote: 'ก'.repeat(201), fixBy: 'หัวหน้า ข' }),
    'ส่วนหลังผิด ส่วนแรกที่ถูกต้องห้ามถูกเขียนไปก่อน').toEqual({ ok: false, why: 'fixLong' });
  expect(await one(page), 'record ต้องเหมือนเดิมทุกตัวอักษร รวม _dirty และ updatedAt').toEqual(before);
});

// ── ความยาว · ขึ้นบรรทัด · คำสงวน (ข้อ 11 15 20 57) ────────────────────────────────────

test('ความยาว — เหตุผล 100 · วิธีแก้ 200 · ชื่อ 40 ตัว ผ่านพอดี เกินหนึ่งตัวตก', async ({ page }) => {
  await open(page, [rec({ note: 'เดิม' })]);
  expect(await page.evaluate(() => [NOTE_MAX, FIX_MAX, NAME_MAX])).toEqual([100, 200, 40]);
  const N = 'น'.repeat(40);
  expect(await save(page, { note: 'ก'.repeat(101), noteBy: 'ผู้กรอก' })).toEqual({ ok: false, why: 'long' });
  expect(await save(page, { note: 'ใหม่', noteBy: N + 'x' })).toEqual({ ok: false, why: 'nameLong' });
  expect(await save(page, { fixNote: 'ข'.repeat(201), fixBy: 'หัวหน้า' })).toEqual({ ok: false, why: 'fixLong' });
  expect(await save(page, { fixNote: 'วิธี', fixBy: N + 'x' })).toEqual({ ok: false, why: 'nameLong' });
  expect((await one(page)).note, 'ถูกปฏิเสธแล้วห้ามเขียนอะไร').toBe('เดิม');

  expect((await save(page, { note: 'ก'.repeat(100), noteBy: N, fixNote: 'ข'.repeat(200), fixBy: N })).ok,
    'ขอบพอดีต้องผ่าน ด่านต้องไม่ตึงเกิน').toBe(true);
  const r = await one(page);
  expect([r.note.length, r.noteBy.length, r.fixNote.length, r.fixBy.length]).toEqual([100, 40, 200, 40]);
});

test('ข้อความหลายบรรทัด — ขึ้นบรรทัดกลายเป็นช่องว่างก่อนนับความยาว', async ({ page }) => {
  await open(page, [rec()]);
  expect((await save(page, { note: 'บรรทัดหนึ่ง\nบรรทัดสอง\r\nบรรทัดสาม\n', noteBy: 'ผู้กรอก\nก' })).ok).toBe(true);
  let r = await one(page);
  expect(r.note).toBe('บรรทัดหนึ่ง บรรทัดสอง บรรทัดสาม');
  expect(r.noteBy).toBe('ผู้กรอก ก');
  // 100 + \r\n + 99 = ดิบ 201 ตัว · หลังเปลี่ยน \r\n เป็นช่องว่างได้ 200 พอดี → ต้องผ่าน
  const fix = 'ข'.repeat(100) + '\r\n' + 'ข'.repeat(99);
  expect((await save(page, { fixNote: fix, fixBy: 'หัวหน้า' })).ok, 'นับหลังเปลี่ยนขึ้นบรรทัด ไม่ใช่ก่อน').toBe(true);
  r = await one(page);
  expect(r.fixNote).toBe('ข'.repeat(100) + ' ' + 'ข'.repeat(99));
});

test('คำสงวนสามคำถูกปฏิเสธในทางของหน้าต่างด้วย (มีชื่อมา) · เทียบผ่านค่าคงที่', async ({ page }) => {
  await open(page, []);
  const words = await page.evaluate(() => [SOURCE_SHIP_IMPORT, SOURCE_DELIVERY, NOTE_CLEARED]);
  for (const w of words) {
    expect(await save(page, { note: ' ' + w + ' ', noteBy: 'ผู้กรอก' }), w).toEqual({ ok: false, why: 'reserved' });
  }
  // คำปิดมากับวิธีแก้โดยไม่มี noteBy ก็ต้องโดน — ไม่งั้นวันนั้นติด legacyClosed ถาวรและวิธีแก้มองไม่เห็น (Tess #154)
  const closed = await page.evaluate(() => NOTE_CLEARED);
  expect(await save(page, { note: closed, fixNote: 'วิธี', fixBy: 'หัวหน้า' })).toEqual({ ok: false, why: 'reserved' });
  expect(await recsOf(page), 'ห้ามเกิด record ยอด 0').toEqual([]);
});

test('คำปิดผ่านหน้าต่างถูกปฏิเสธ แล้ววันนั้นยังแก้เหตุผลและลงวิธีแก้ได้ (ไม่ติด legacyClosed)', async ({ page }) => {
  await open(page, [rec({ note: 'เครื่องเสีย', noteBy: 'ผู้กรอก ก' })]);
  const closed = await page.evaluate(() => NOTE_CLEARED);
  expect(await save(page, { note: closed, noteBy: 'ผู้กรอก ข' })).toEqual({ ok: false, why: 'reserved' });
  expect((await save(page, { fixNote: 'เปลี่ยนใบมีด', fixBy: 'หัวหน้า' })).ok).toBe(true);
  expect((await save(page, { note: 'รองาน', noteBy: 'ผู้กรอก ข' })).ok).toBe(true);
  const r = await one(page);
  expect([r.note, r.fixNote]).toEqual(['รองาน', 'เปลี่ยนใบมีด']);
});

// ── ยกเลิกไว้ · วันคำปิดเก่า (ข้อ 11 35 · B1 B2) ──────────────────────────────────────

test('record ที่ยกเลิกไว้ — ปฏิเสธก่อนด่านค่าไม่เปลี่ยน ทั้งส่วนเหตุผลและวิธีแก้ ไม่ปลุก', async ({ page }) => {
  await open(page, [rec({ voided: true, note: 'เครื่องเสีย', noteBy: 'ผู้กรอก ก' })]);
  expect(await save(page, { note: 'เครื่องเสีย', noteBy: 'ผู้กรอก ก' }), 'ค่าเท่าเดิมก็ต้องบอกว่ายกเลิกไว้')
    .toEqual({ ok: false, why: 'voided' });
  expect(await save(page, { fixNote: 'วิธี', fixBy: 'หัวหน้า' })).toEqual({ ok: false, why: 'voided' });
  const r = await one(page);
  expect(r.voided, 'ห้ามปลุก (B1)').toBe(true);
  expect(r.fixNote, 'ห้ามเขียน').toBeUndefined();
});

test('วันที่เคยกด "เคลียร์แล้ว" (ข้อมูลเก่า) อ่านอย่างเดียว — record ยังเป็นคำปิด', async ({ page }) => {
  const closed = await (async () => { await open(page, []); return page.evaluate(() => NOTE_CLEARED); })();
  await page.evaluate(([c, r]) => { state.records.push(r); }, [closed, rec({ note: ' ' + closed + ' ' })]);
  for (const patch of [{ note: 'เหตุผลใหม่', noteBy: 'ผู้กรอก' }, { note: '', noteBy: '' },
    { fixNote: 'วิธี', fixBy: 'หัวหน้า' }]) {
    expect(await save(page, patch), JSON.stringify(patch)).toEqual({ ok: false, why: 'legacyClosed' });
  }
  expect((await one(page)).note.trim(), 'คำปิดต้องยังอยู่ ไม่งั้นเหตุผลก่อนปิดกลับมายก').toBe(closed);
});

// ── วิธีแก้ในวันที่เหตุผลยกมา · ข้อยกเว้น "ไม่สร้าง record เปล่า" (ข้อ 22 23 24) ───────────

test('วิธีแก้ในวันที่เหตุผลยกมาและยังไม่มี record — สร้าง record ยอด 0 · การยกไม่ขาด', async ({ page }) => {
  await open(page, [rec({ id: 'R0', date: D1, note: 'เครื่องเสีย', noteBy: 'ผู้กรอก ก' })]);
  const carryBefore = await page.evaluate(d => buildCarryIndex(state.records, d), D4);
  expect(await save(page, { fixNote: 'รอช่าง', fixBy: 'หัวหน้า ข' }))
    .toEqual({ ok: true, changed: true, redraw: true });
  const r = await one(page);
  expect(Number(r.qty), 'คำตัดสิน 27 ต.ค. — record ยอด 0').toBe(0);
  expect([r.note, r.noteBy, r.fixNote, r.fixBy]).toEqual(['', '', 'รอช่าง', 'หัวหน้า ข']);
  expect(r.deviceName, 'record ใหม่บันทึกชื่อเครื่องที่สร้างตามเดิม').toBe('เครื่องหัวหน้า');
  const carryAfter = await page.evaluate(d => buildCarryIndex(state.records, d), D4);
  expect(carryAfter, 'เหตุผลยกมาต้องยังเป็นของวันเดิม ไม่หาย ไม่ย้ายมาเป็นวันนี้').toEqual(carryBefore);
  expect(carryAfter[OID + '|winding']).toEqual({ note: 'เครื่องเสีย', date: D1 });
});

test('ไม่มี record และทุกค่าว่าง — ไม่สร้างอะไร', async ({ page }) => {
  await open(page, []);
  expect(await save(page, { note: '', noteBy: '', fixNote: '', fixBy: '' }))
    .toEqual({ ok: true, changed: false, redraw: false });
  expect(await save(page, { note: ' \n ', noteBy: 'ผู้กรอก' }), 'ช่องว่างล้วนกับขึ้นบรรทัด = ว่าง')
    .toEqual({ ok: true, changed: false, redraw: false });
  expect(await recsOf(page)).toEqual([]);
});

test('วิธีแก้โดยไม่มีเหตุผลปัจจุบัน → noReason ไม่เขียนอะไร (กันทางเรียกตรง)', async ({ page }) => {
  const closed = await (async () => { await open(page, []); return page.evaluate(() => NOTE_CLEARED); })();
  expect(await save(page, { fixNote: 'วิธี', fixBy: 'หัวหน้า' }), 'ไม่มีเหตุผลเลย').toEqual({ ok: false, why: 'noReason' });
  // เหตุผลเก่าถูกปิดด้วยคำปิดของข้อมูลเก่าแล้ว = ไม่มีเรื่องเปิด
  await page.evaluate(rs => state.records.push(...rs), [rec({ id: 'R0', date: D1, note: 'เครื่องเสีย' }),
    rec({ id: 'R9', date: D2, note: closed })]);
  expect(await save(page, { fixNote: 'วิธี', fixBy: 'หัวหน้า' }), 'เรื่องปิดไปแล้ว').toEqual({ ok: false, why: 'noReason' });
  // ล้างเหตุผลของวันนี้พร้อมลงวิธีแก้ในครั้งเดียว — ไม่เหลือเหตุผลปัจจุบัน ต้องไม่เขียนทั้งสองส่วน
  await page.evaluate(r => state.records.push(r), rec({ note: 'คนไม่พอ', noteBy: 'ผู้กรอก ก' }));
  expect(await save(page, { note: '', noteBy: '', fixNote: 'วิธี', fixBy: 'หัวหน้า' })).toEqual({ ok: false, why: 'noReason' });
  expect((await one(page)).note, 'ส่วนเหตุผลต้องไม่ถูกเขียนไปก่อน').toBe('คนไม่พอ');
  // มีเหตุผลของวันนี้ → ผ่าน
  expect((await save(page, { fixNote: 'วิธี', fixBy: 'หัวหน้า' })).ok).toBe(true);
});

test('ล้างค่าแล้วฟิลด์เป็น \'\' ไม่ใช่หายไป — ฟิลด์ที่หาย Apps Script คืนค่าเดิมให้', async ({ page }) => {
  await open(page, [rec({ note: 'เครื่องเสีย', noteBy: 'ผู้กรอก ก', fixNote: 'วิธี', fixBy: 'หัวหน้า' })]);
  expect((await save(page, { note: '', noteBy: '', fixNote: '', fixBy: '' })).changed).toBe(true);
  const r = await one(page);
  for (const f of ['note', 'noteBy', 'fixNote', 'fixBy']) {
    expect(Object.prototype.hasOwnProperty.call(r, f), `${f} ต้องยังมีคีย์อยู่`).toBe(true);
    expect(r[f], f).toBe('');
  }
  const pushed = await page.evaluate(id => cleanForPush(state.records.find(x => x.id === id), 'Records'), 'R1');
  expect([pushed.noteBy, pushed.fixNote, pushed.fixBy], 'ต้องถูกส่งขึ้นไปเป็นค่าว่าง ไม่ใช่ถูกตัดทิ้ง').toEqual(['', '', '']);
});

test('ใบ 5 ถอดของชั่วคราวของช่องเลือก — ส่ง {note} ไม่มี noteBy ต้องถูกปฏิเสธทุกทาง ไม่มีข้อยกเว้น', async ({ page }) => {
  /* 📜 ใบ 1–4: ช่องเลือกส่ง `{note}` อย่างเดียว ตัวบันทึกจึงยกเว้นชื่อ · ยกเว้นคำปิด · ยกเว้นวันคำปิดเก่า
   *    ใบ 5 ถอดทั้งสามข้อ (Tess #167 ข้อ 1) — ไม่ส่ง `noteBy` มา = ไม่มีชื่อ */
  const start = rec({ note: 'เครื่องเสีย', noteBy: 'ผู้กรอก ก', fixNote: 'วิธี', fixBy: 'หัวหน้า' });
  await open(page, [start, rec({ id: 'R0', date: D2, note: ' เคลียร์แล้ว ' })]);
  const before = await one(page);
  const closed = await page.evaluate(() => NOTE_CLEARED);
  expect(await save(page, { note: 'คนไม่พอ' }), 'ไม่มีชื่อ').toEqual({ ok: false, why: 'noName' });
  expect(await save(page, { note: closed }), 'คำปิด').toEqual({ ok: false, why: 'reserved' });
  expect(await save(page, { note: 'คนไม่พอ' }, D2), 'วันคำปิดเก่า').toEqual({ ok: false, why: 'legacyClosed' });
  expect(await one(page), 'record ต้องเหมือนเดิมทุกตัวอักษร').toEqual(before);
  expect((await one(page, D2)).note.trim(), 'คำปิดเก่ายังอยู่').toBe(closed);
  expect((await save(page, { note: '' })).ok, 'ล้างเหตุผลไม่ต้องใช้ชื่อ (ไม่มีอะไรให้ลงชื่อ)').toBe(true);
});

// ── buildFixIndex — ฟังก์ชันล้วน (ข้อ 24 25 34 39 60) ─────────────────────────────────

const R = (id, orderId, process, date, patch) => Object.assign({ id, orderId, process, date, qty: 0,
  note: '', voided: false }, patch);

test('buildFixIndex — สองใบ สองขั้น มีคำปิดเก่าคั่นหนึ่งจุด: ไม่ข้ามใบ ไม่ข้ามขั้น ไม่มีอะไรก่อนคำปิด', async ({ page }) => {
  await open(page, []);
  const closed = await page.evaluate(() => NOTE_CLEARED);
  const A = 'PO-A|X', B = 'PO-B|X';
  const recs = [
    R('1', A, 'winding', D1, { note: 'เครื่องเสีย', fixNote: 'วิธี 1' }),
    R('2', A, 'winding', D2, { note: ' ' + closed + ' ' }),          // คำปิดติดช่องว่างจากซิงค์
    R('3', A, 'winding', D4, { fixNote: 'วิธี 4' }),                // note ว่าง — วันที่เหตุผลยกมา
    R('4', A, 'assembly', D1, { note: 'รอชิ้นส่วน', fixNote: 'วิธี a' }),
    R('5', B, 'winding', DATE, { note: 'คนไม่พอ', fixNote: 'วิธี b' }),
    R('6', B, 'winding', D4, { fixNote: 'ยกเลิกแล้ว', voided: true }),
    R('7', B, 'assembly', D4, { fixNote: '   ' })                     // ช่องว่างล้วน = ไม่มีวิธีแก้
  ];
  const at = d => page.evaluate(([rs, d]) => buildFixIndex(rs, d), [recs, d]);
  expect(await at(D2)).toEqual({
    [A + '|winding']: { fixDate: '', clearedDate: D2 },   // วิธี 1 อยู่ก่อนคำปิด = ไม่นับ
    [A + '|assembly']: { fixDate: D1, clearedDate: '' }   // คำปิดของ winding ไม่ข้ามขั้นมาตัด
  });
  expect(await at(D4)).toEqual({
    [A + '|winding']: { fixDate: D4, clearedDate: D2 },
    [A + '|assembly']: { fixDate: D1, clearedDate: '' },
    [B + '|winding']: { fixDate: DATE, clearedDate: '' }  // record ที่ยกเลิกไม่นับ
  });
});

test('buildFixIndex — วิธีแก้วันที่ 1 กับ 3: เลือกวันที่ 3 ได้ 3 · วันที่ 2 ได้ 1 · ก่อนวันที่ 1 ไม่เห็น', async ({ page }) => {
  await open(page, []);
  const recs = [R('1', OID, 'winding', D1, { note: 'เครื่องเสีย', fixNote: 'วิธีแรก' }),
    R('3', OID, 'winding', DATE, { fixNote: 'วิธีที่สอง' })];
  const fixAt = d => page.evaluate(([rs, d, k]) => (buildFixIndex(rs, d)[k] || {}).fixDate, [recs, d, OID + '|winding']);
  expect(await fixAt(DATE)).toBe(DATE);
  expect(await fixAt(D2), 'ย้อนดูวันก่อนต้องไม่เห็นวิธีแก้ที่ลงทีหลัง (C1)').toBe(D1);
  expect(await fixAt('2026-08-26')).toBeUndefined();
});

test('buildCarryIndex — ผลเท่าเดิมทุกวัน หลังเพิ่ม record ที่มีแต่วิธีแก้ (ห้ามแตะตัวยก · ข้อ 23)', async ({ page }) => {
  await open(page, []);
  const closed = await page.evaluate(() => NOTE_CLEARED);
  const base = [R('1', OID, 'winding', D1, { note: 'เครื่องเสีย' }), R('2', OID, 'assembly', D2, { note: closed }),
    R('3', OID, 'assembly', D1, { note: 'รอชิ้นส่วน' })];
  const extra = [R('9', OID, 'winding', D2, { fixNote: 'วิธี', fixBy: 'หัวหน้า' }),
    R('8', OID, 'assembly', DATE, { fixNote: 'วิธี', fixBy: 'หัวหน้า' })];
  for (const d of [D1, D2, DATE, D4]) {
    const [a, b] = await page.evaluate(([x, y, d]) => [buildCarryIndex(x, d), buildCarryIndex(x.concat(y), d)],
      [base, extra, d]);
    expect(b, `วันที่ ${d}`).toEqual(a);
  }
});

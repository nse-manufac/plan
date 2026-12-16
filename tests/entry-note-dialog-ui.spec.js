// หน้าต่างเหตุผล + ลงชื่อ + วิธีแก้รายวัน — ใบ 2: ส่วนกรอกของหน้าต่าง (เจ้าของสั่ง 12–13 ธ.ค. 2569)
//
// ยังไม่มีทางเปิดจากตาราง (ใบ 5 ต่อปุ่มในเซลล์) · ทุกข้อเปิดด้วย `openNoteDlg(oid)` ตรง
// ตัวบันทึก `saveEntryNote()` เป็นของใบ 1 (เทสอยู่ที่ entry-note-dialog.spec.js) · ไฟล์นี้วัดเฉพาะหน้าต่าง
// ชื่อคน เลข PO และข้อความทั้งหมดในไฟล์นี้เป็นของสมมติ

const { test, expect } = require('@playwright/test');
const { readSaved, waitReady } = require('./app-state');
const { appHtml, topLevelNames } = require('./app-source');

const APP = '/production_plan_tracker.html';
const K_STATE = 'tue_order_tracker_v1';
const D1 = '2026-08-27', DATE = '2026-08-29';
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

async function open(page, records = []) {
  await page.addInitScript(([k, o, r]) => localStorage.setItem(k, JSON.stringify({
    version: 1, deviceName: 'เครื่องหัวหน้า',
    deadlineOffsets: { winding: 10, assembly: 17, support: null, inspection: 24, shipping: 28 },
    chartPref: { mode: '14', from: '', to: '' },
    orders: o, records: r, deliveryNotes: [], deltaWip: [], deliveryLog: [], importHistory: []
  })), [K_STATE, ORDERS, records]);
  await page.goto(APP);
  await waitReady(page);
  await page.click('.tab-btn[data-tab="entry"]');
  await page.fill('#entryDate', DATE);
  await expect(page.locator(`#entryTable .row-note[data-order="${OID}"]`)).toBeVisible();
}

const dlg = page => page.locator('#noteDlg');
const openDlg = (page, oid = OID) => page.evaluate(id => openNoteDlg(id), oid);
const focusedId = page => page.evaluate(() => document.activeElement && document.activeElement.id);
const recsOf = (page, oid = OID) => page.evaluate(id =>
  JSON.parse(JSON.stringify(state.records.filter(r => r.orderId === id && r.process === 'winding' && r.date === '2026-08-29'))), oid);

// ── โครง · หัวหน้าต่าง · เคอร์เซอร์ตอนเปิด (§11 แทนเกณฑ์ข้อ 56) ─────────────────────────────

test('หน้าต่างอยู่นอก <main> และนอก #entryTable · เปิดแล้ว main เป็น inert · หัวบอก PO P/N ขั้น และวันที่', async ({ page }) => {
  await open(page);
  expect(await page.evaluate(() => !!document.querySelector('#entryTable #noteDlg, main #noteDlg'))).toBe(false);
  await openDlg(page);
  await expect(dlg(page)).toBeVisible();
  expect(await page.evaluate(() => document.querySelector('main').inert)).toBe(true);
  await expect(page.locator('#ndTitle')).toHaveText('PO-B001 · PN-DLG-01');
  await expect(page.locator('#ndSub')).toContainText('วันที่ 29/08/2569');
  await expect(page.locator('#ndNoteLbl')).toHaveText('เหตุผลของวันที่ 29/08');
  const box = await page.locator('.note-dlg').boundingBox();
  expect(box.width, 'กว้างสุด 560').toBeLessThanOrEqual(560);
  const fs = await page.evaluate(() => ['#ndTitle', '#ndNote', '#ndNoteLbl', '#ndSave']
    .map(s => getComputedStyle(document.querySelector(s)).fontSize));
  expect(fs, 'ขนาดตัวอักษรตามที่เคาะ ห้ามขยาย').toEqual(['16px', '15px', '13px', '13.5px']);
});

test('เคอร์เซอร์ตอนเปิด: ใหม่ → เหตุผล · มีเหตุผล → วิธีแก้ · ยกมา → วิธีแก้ · ยกเลิกไว้ → ปิด · วันคำปิดเก่า → ปิด', async ({ page }) => {
  await open(page, [
    rec({ orderId: OID2, note: 'เครื่องเสีย', noteBy: 'ผู้กรอก ก' }),
    rec({ orderId: OID3, date: D1, note: 'รอวัตถุดิบ', noteBy: 'ผู้กรอก ข' }),
  ]);
  const cases = [[OID, 'ndNote'], [OID2, 'ndFix'], [OID3, 'ndFix']];
  for (const [oid, want] of cases) {
    await openDlg(page, oid);
    expect(await focusedId(page), oid).toBe(want);
    await page.click('#ndClose');
  }
  await expect(page.locator('#ndCarry')).toBeHidden();
  await openDlg(page, OID3);
  await expect(page.locator('#ndCarry')).toHaveText('↩ ยกมาตั้งแต่ 27/08 · รอวัตถุดิบ · ผู้กรอก ข');
  await expect(page.locator('#ndNote')).toHaveAttribute('placeholder', 'พิมพ์ถ้าจะเปลี่ยนเหตุผล');
  await page.click('#ndClose');

  await page.evaluate(() => { state.records.push(Object.assign({}, state.records[0], { id: 'RV', orderId: 'PO-B001|PN-DLG-01',
    note: 'เครื่องเสีย', voided: true })); });
  await openDlg(page, OID);
  expect(await focusedId(page)).toBe('ndClose');
  await expect(page.locator('#ndVoided')).toHaveText(VOIDED_MSG);
  await expect(page.locator('#ndFixSec')).toBeHidden();
  expect(await page.evaluate(() => ['ndNote', 'ndNoteBy', 'ndSave'].map(id => document.getElementById(id).disabled)))
    .toEqual([true, true, true]);
  await page.click('#ndClose');

  await page.evaluate(() => { state.records.find(r => r.id === 'RV').voided = false;
    state.records.find(r => r.id === 'RV').note = NOTE_CLEARED; });
  await openDlg(page, OID);
  expect(await focusedId(page)).toBe('ndClose');
  await expect(page.locator('#ndOld')).toHaveText(await page.evaluate(() => noteMsgText({ why: 'legacyClosed' })));
  await expect(page.locator('#ndOld'), 'ต้องบอกทางไปต่อ (Tess #156)').toContainText('ใส่เหตุผลในวันถัดไปแทน');
  await expect(page.locator('#ndNote')).toBeDisabled();
});

// ── แป้นพิมพ์: Tab วน · Esc สองครั้ง · Enter บันทึก · IME ──────────────────────────────────

test('Tab กับ Shift+Tab วนอยู่ในหน้าต่าง ไม่หลุดไปตาราง · คลิกพื้นหลังไม่ปิดและไม่ล้างคำ', async ({ page }) => {
  await open(page);
  await openDlg(page);
  const seen = [];
  for (let i = 0; i < 6; i++) { await page.keyboard.press('Tab'); seen.push(await focusedId(page)); }
  // ใบ 3: รายการประวัติอยู่ในลำดับ Tab ด้วย (เลื่อนอ่านด้วยแป้นได้ · Mira §2) ระหว่างช่องกรอกกับปุ่ม
  expect(seen).toEqual(['ndNoteBy', 'ndList', 'ndClose', 'ndSave', 'ndNote', 'ndNoteBy']);
  await page.focus('#ndNote');
  await page.keyboard.press('Shift+Tab');
  expect(await focusedId(page)).toBe('ndSave');

  await page.fill('#ndNote', 'เครื่องเสีย');
  await page.mouse.click(5, 5);
  await expect(dlg(page)).toBeVisible();
  await expect(page.locator('#ndNote')).toHaveValue('เครื่องเสีย');
});

test('Esc: ไม่มีอะไรค้างปิดทันที · พิมพ์ค้างครั้งแรกเตือน ครั้งที่สองปิดโดยไม่บันทึก · พิมพ์ต่อแล้วนับใหม่ · ปุ่มปิดไม่ถาม', async ({ page }) => {
  await open(page);
  await openDlg(page);
  await page.keyboard.press('Escape');
  await expect(dlg(page)).toBeHidden();

  await openDlg(page);
  await page.keyboard.type('เครื่องเสีย');
  await page.keyboard.press('Escape');
  await expect(dlg(page)).toBeVisible();
  await expect(page.locator('#ndFoot')).toHaveText('ที่พิมพ์ไว้ยังไม่ได้บันทึก — กด Esc อีกครั้งเพื่อปิด');
  await page.keyboard.type('มาก');
  await page.keyboard.press('Escape');
  await expect(dlg(page), 'พิมพ์ต่อหลังเตือน = นับ Esc ใหม่').toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dlg(page)).toBeHidden();
  expect(await recsOf(page)).toEqual([]);

  await openDlg(page);
  await page.keyboard.type('เครื่องเสีย');
  await page.click('#ndClose');
  await expect(dlg(page)).toBeHidden();
  expect(await recsOf(page)).toEqual([]);
});

test('Enter ในช่องไหนก็บันทึก · Enter ระหว่างตัวช่วยพิมพ์ (IME) ยังไม่ยืนยันไม่บันทึก', async ({ page }) => {
  await open(page);
  await openDlg(page);
  await page.fill('#ndNote', 'เครื่องเสีย');
  await page.fill('#ndNoteBy', 'ผู้กรอก ก');
  await page.locator('#ndNoteBy').dispatchEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true });
  await expect(dlg(page)).toBeVisible();
  expect(await recsOf(page)).toEqual([]);
  await page.locator('#ndNoteBy').press('Enter');
  await expect(dlg(page)).toBeHidden();
  const [r] = await recsOf(page);
  expect([r.note, r.noteBy]).toEqual(['เครื่องเสีย', 'ผู้กรอก ก']);

  await openDlg(page);
  expect(await focusedId(page)).toBe('ndFix');
  await page.fill('#ndFix', 'เปลี่ยนใบมีด');
  await page.fill('#ndFixBy', 'หัวหน้า ข');
  await page.locator('#ndFix').press('Enter');
  await expect(dlg(page)).toBeHidden();
  const [r2] = await recsOf(page);
  expect([r2.note, r2.noteBy, r2.fixNote, r2.fixBy]).toEqual(['เครื่องเสีย', 'ผู้กรอก ก', 'เปลี่ยนใบมีด', 'หัวหน้า ข']);
});

// ── รอบซิงค์ · คืนโฟกัส ─────────────────────────────────────────────────────────────────

test('พิมพ์ค้างแล้วรอบซิงค์วาดจอใหม่ — หน้าต่างยังเปิด คำยังอยู่ โฟกัสและตำแหน่งเคอร์เซอร์เดิม', async ({ page }) => {
  await open(page);
  await openDlg(page);
  await page.keyboard.type('เครื่องเสียกะดึก');
  await page.evaluate(() => document.getElementById('ndNote').setSelectionRange(3, 3));
  await page.evaluate(() => renderAll());
  await expect(dlg(page)).toBeVisible();
  await expect(page.locator('#ndNote')).toHaveValue('เครื่องเสียกะดึก');
  expect(await page.evaluate(() => [document.activeElement.id, document.activeElement.selectionStart]))
    .toEqual(['ndNote', 3]);
});

test('ปิดแล้วโฟกัสกลับช่องของแถวเดิม · แถวหายไปแล้วถอยไปแถวถัดไป ไม่ตก BODY', async ({ page }) => {
  await open(page);
  await openDlg(page, OID2);
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => [document.querySelector('main').inert, document.activeElement.dataset.order]))
    .toEqual([false, OID2]);

  await openDlg(page, OID2);
  await page.evaluate(() => { state.orders.find(o => o.id === 'PO-B002|PN-DLG-02').voided = true; renderEntryTable(); });
  await page.click('#ndClose');
  expect(await page.evaluate(() => document.activeElement.dataset.order)).toBe(OID3);
});

// ── ชื่อ: ว่างทุกครั้ง · ไม่เก็บที่ไหน · ไม่ให้เบราว์เซอร์เดา ────────────────────────────────

test('ช่องชื่อว่างทุกครั้งที่เปิด และชื่อที่พิมพ์ไม่ถูกเก็บที่ไหนนอก record ที่บันทึก', async ({ page }) => {
  const NAME = 'ผู้ทดสอบชื่อสมมติ';
  await open(page);
  expect(await page.evaluate(() => ['ndNoteBy', 'ndFixBy'].map(id => document.getElementById(id).autocomplete)))
    .toEqual(['off', 'off']);
  await openDlg(page);
  await page.fill('#ndNote', 'เครื่องเสีย');
  await page.fill('#ndNoteBy', NAME);
  await page.click('#ndSave');
  await expect(dlg(page)).toBeHidden();

  await openDlg(page, OID2);
  await expect(page.locator('#ndNoteBy')).toHaveValue('');
  await page.click('#ndClose');
  await openDlg(page);
  await expect(page.locator('#ndNoteBy')).toHaveValue('');
  await expect(page.locator('#ndFixBy')).toHaveValue('');
  await expect(page.locator('#ndNoteMeta')).toHaveText('บันทึกไว้โดย ' + NAME);

  const saved = await readSaved(page, K_STATE);
  for (const r of saved.records) { delete r.noteBy; delete r.fixBy; }
  expect(JSON.stringify(saved), 'ชื่ออยู่ได้ที่ noteBy/fixBy ของ record เท่านั้น').not.toContain(NAME);
  const elsewhere = await page.evaluate(async ([name, k]) => {
    const hit = [];
    for (const st of [localStorage, sessionStorage])
      for (let i = 0; i < st.length; i++) if ((st.getItem(st.key(i)) || '').includes(name)) hit.push(st.key(i));
    for (const { name: db } of await indexedDB.databases()) {
      const d = await new Promise(ok => { const r = indexedDB.open(db); r.onsuccess = () => ok(r.result); });
      for (const s of d.objectStoreNames) {
        const all = await new Promise(ok => { const g = d.transaction(s).objectStore(s).getAllKeys(); g.onsuccess = () => ok(g.result); });
        for (const key of all) {
          if (key === k) continue;   // state ตรวจแยกข้างบน
          const v = await new Promise(ok => { const g = d.transaction(s).objectStore(s).get(key); g.onsuccess = () => ok(g.result); });
          if (typeof v === 'string' && v.includes(name)) hit.push(db + '/' + key);
        }
      }
      d.close();
    }
    return hit;
  }, [NAME, K_STATE]);
  expect(elsewhere).toEqual([]);
});

// ── ถูกปฏิเสธ: ข้อความในหน้าต่าง ไม่ปิด คำยังอยู่ ──────────────────────────────────────────

test('ขาดชื่อ · คำสงวน · เคลียร์แล้ว — ข้อความอยู่ในหน้าต่าง หน้าต่างไม่ปิด คำยังอยู่ เคอร์เซอร์ไปช่องที่ผิด', async ({ page }) => {
  await open(page);
  await openDlg(page);
  await page.fill('#ndNote', 'เครื่องเสีย');
  await page.click('#ndSave');
  await expect(dlg(page)).toBeVisible();
  await expect(page.locator('#ndNoteMsg')).toHaveText('ใส่ชื่อผู้กรอกก่อนบันทึก');
  await expect(page.locator('#ndFoot')).toHaveText('ยังไม่ได้บันทึก');
  expect(await focusedId(page)).toBe('ndNoteBy');
  await expect(page.locator('#ndNote')).toHaveValue('เครื่องเสีย');
  expect(await recsOf(page)).toEqual([]);

  await page.fill('#ndNoteBy', 'ผู้กรอก ก');
  await page.fill('#ndNote', 'เคลียร์แล้ว');
  await page.click('#ndSave');
  await expect(page.locator('#ndNoteMsg')).toHaveText('คำนี้ใช้ไม่ได้ — พิมพ์คำอื่น');
  expect(await focusedId(page)).toBe('ndNote');

  await page.fill('#ndNote', await page.evaluate(() => SOURCE_DELIVERY));
  await page.click('#ndSave');
  await expect(page.locator('#ndNoteMsg')).toHaveText('คำนี้ระบบใช้บอกที่มาของยอด — พิมพ์คำอื่น');
  await expect(page.locator('#ndNoteBy')).toHaveValue('ผู้กรอก ก');
  expect(await recsOf(page)).toEqual([]);
  const words = await page.locator('#noteDlg').innerText();
  for (const w of ['ยืนยันตัวตน', 'ลายเซ็น', 'อนุมัติโดย']) expect(words).not.toContain(w);
});

test('ข้อความของ why ใหม่ทุกตัวมีคำของตัวเอง (ไม่ตกไปคำกลาง)', async ({ page }) => {
  await open(page);
  const t = await page.evaluate(() => ['noName', 'nameLong', 'fixLong', 'noReason', 'legacyClosed']
    .map(w => noteMsgText({ why: w }, '', w === 'fixLong' || w === 'noReason')));
  expect(new Set(t).size).toBe(5);
  for (const s of t) expect(s).not.toBe('บันทึกเหตุผลไม่ได้');
  expect(t[3]).toContain('ว่าง');   // noReason ต้องบอกว่ายังล้างได้
});

test('ถูกยกเลิกจากเครื่องอื่นระหว่างเปิด — กดบันทึกแล้วขึ้นแถบยกเลิกคำเดิม ปุ่มบันทึกล็อก คำยังอยู่', async ({ page }) => {
  await open(page, [rec()]);
  await openDlg(page);
  await page.fill('#ndNote', 'เครื่องเสีย');
  await page.fill('#ndNoteBy', 'ผู้กรอก ก');
  await page.evaluate(() => { state.records.find(r => r.orderId === 'PO-B001|PN-DLG-01').voided = true; });
  await page.click('#ndSave');
  await expect(dlg(page)).toBeVisible();
  await expect(page.locator('#ndVoided')).toHaveText(VOIDED_MSG);
  await expect(page.locator('#ndSave')).toBeDisabled();
  await expect(page.locator('#ndNote')).toHaveValue('เครื่องเสีย');
  // ปุ่มที่กดถูก disable → โฟกัสต้องย้ายไป "ปิด" ไม่ตก BODY นอกหน้าต่าง (Tess #156 รอบ 2 · G2)
  expect(await focusedId(page)).toBe('ndClose');
  await page.keyboard.press('Escape');   // มีคำค้าง: ครั้งแรกเตือน (ถึงตัวจับแล้ว) · ครั้งที่สองปิด
  await expect(dlg(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dlg(page)).toBeHidden();
});

test('วิธีแก้ของวันที่เหตุผลถูกล้างไปแล้ว: แก้ไม่ได้ (บอกเหตุ) แต่ล้างได้', async ({ page }) => {
  await open(page, [rec({ note: '', fixNote: 'เปลี่ยนใบมีด', fixBy: 'หัวหน้า ข' })]);
  await openDlg(page);
  await expect(page.locator('#ndFixSec')).toBeVisible();
  await page.fill('#ndFix', 'เปลี่ยนใบมีดใหม่');
  await page.fill('#ndFixBy', 'หัวหน้า ข');
  await page.click('#ndSave');
  await expect(page.locator('#ndFixMsg')).toHaveText(await page.evaluate(() => noteMsgText({ why: 'noReason' }, '', true)));
  expect(await focusedId(page)).toBe('ndFix');
  await page.fill('#ndFix', '');
  await page.fill('#ndFixBy', '');
  await page.click('#ndSave');
  await expect(dlg(page)).toBeHidden();
  expect((await recsOf(page))[0].fixNote).toBe('');
});

// ── ส่วนวิธีแก้ · บันทึกเฉพาะส่วนที่เปลี่ยน · ป้ายผู้บันทึก ───────────────────────────────────

test('แถวใหม่พิมพ์เหตุผลค้างไม่มีส่วนวิธีแก้ · บันทึกแล้วเปิดใหม่มี', async ({ page }) => {
  await open(page);
  await openDlg(page);
  await page.fill('#ndNote', 'เครื่องเสีย');
  await expect(page.locator('#ndFixSec')).toBeHidden();
  await page.fill('#ndNoteBy', 'ผู้กรอก ก');
  await page.click('#ndSave');
  await openDlg(page);
  await expect(page.locator('#ndFixSec')).toBeVisible();
  await expect(page.locator('#ndFixLbl')).toHaveText('วิธีแก้ไขของวันที่ 29/08');
});

test('แก้แค่วิธีแก้ — ส่วนเหตุผลไม่ถูกส่ง (noteBy เดิมอยู่) · ข้อมูลเก่าไม่มีชื่อขึ้น "ไม่ได้ลงชื่อไว้"', async ({ page }) => {
  await open(page, [rec({ note: 'เครื่องเสีย', noteBy: '' })]);
  await openDlg(page);
  await expect(page.locator('#ndNoteMeta')).toHaveText('ไม่ได้ลงชื่อไว้');
  await page.fill('#ndFix', 'เปลี่ยนใบมีด');
  await page.fill('#ndFixBy', 'หัวหน้า ข');
  await page.click('#ndSave');
  await expect(dlg(page)).toBeHidden();
  const [r] = await recsOf(page);
  expect([r.note, r.noteBy, r.fixNote, r.fixBy]).toEqual(['เครื่องเสีย', '', 'เปลี่ยนใบมีด', 'หัวหน้า ข']);
});

test('ข้อความหลายบรรทัดที่วางในช่องวิธีแก้ถูกต่อเป็นบรรทัดเดียว', async ({ page }) => {
  await open(page, [rec({ note: 'เครื่องเสีย', noteBy: 'ผู้กรอก ก' })]);
  await openDlg(page);
  await page.evaluate(() => { const t = document.getElementById('ndFix'); t.value = 'บรรทัดหนึ่ง\nบรรทัดสอง\r\nบรรทัดสาม';
    t.dispatchEvent(new Event('input', { bubbles: true })); });
  await expect(page.locator('#ndFix')).toHaveValue('บรรทัดหนึ่ง บรรทัดสอง บรรทัดสาม');
});

test('ค่าที่ซิงค์มาเป็นตัวเลขหรือมีแท็ก — ขึ้นเป็นข้อความ ไม่พัง ไม่ทำงาน (G3)', async ({ page }) => {
  await open(page, [rec({ note: '<img src=x onerror="window.__x=1">', noteBy: 4242, fixNote: 777, fixBy: 99 })]);
  await openDlg(page);
  await expect(dlg(page)).toBeVisible();
  await expect(page.locator('#ndNote')).toHaveValue('<img src=x onerror="window.__x=1">');
  await expect(page.locator('#ndFix')).toHaveValue('777');
  await expect(page.locator('#ndNoteMeta')).toHaveText('บันทึกไว้โดย 4242');
  await expect(page.locator('#ndFixMeta')).toHaveText('บันทึกไว้โดย 99');
  expect(await page.evaluate(() => window.__x)).toBeUndefined();
});

// ── ข้อสังเกตของ Tess บน #156 (เจ้าของสั่งแก้ในใบนี้) ─────────────────────────────────────

test('แถบยกเลิกไว้ · วันคำปิดเก่า ใช้ข้อความจาก noteMsgText ฉบับเดียว — HTML ไม่มีฉบับที่สอง', async ({ page }) => {
  const html = appHtml();
  expect(html, 'แถบยกเลิกไว้ห้ามเขียนข้อความซ้ำใน HTML').not.toContain(VOIDED_MSG);
  expect(html, 'แถบวันคำปิดเก่าห้ามเขียนข้อความซ้ำใน HTML').not.toContain('เหตุผลก่อนวันนี้ไม่ยกมาแล้ว');
  await open(page);
  expect(await page.evaluate(() => [document.getElementById('ndVoided').textContent, document.getElementById('ndOld').textContent]))
    .toEqual(await page.evaluate(() => [noteMsgText({ why: 'voided' }), noteMsgText({ why: 'legacyClosed' })]));
});

test('ใส่ชื่อแต่ข้อความว่าง → บอกในหน้าต่าง ไม่ปิดเงียบ (ทั้งสองส่วน)', async ({ page }) => {
  await open(page, [rec({ orderId: OID2, note: 'เครื่องเสีย', noteBy: 'ผู้กรอก ก' })]);
  await openDlg(page);
  await page.fill('#ndNoteBy', 'ผู้กรอก ก');
  await page.click('#ndSave');
  await expect(dlg(page)).toBeVisible();
  // ใบ 3 (Tess ก): บอกตรงเหตุ = มีชื่อแต่ไม่มีข้อความ · ชี้ที่ช่องชื่อ (ดูเทสใน entry-note-dialog-history.spec.js)
  await expect(page.locator('#ndNoteMsg')).toHaveText('ใส่ชื่อผู้กรอกไว้ แต่ไม่ได้พิมพ์เหตุผล — ถ้าไม่ได้จะเปลี่ยนเหตุผล ให้ลบชื่อออก');
  await expect(page.locator('#ndFoot')).toHaveText('ยังไม่ได้บันทึก');
  expect(await focusedId(page)).toBe('ndNoteBy');
  expect(await recsOf(page)).toEqual([]);
  await page.click('#ndClose');

  await openDlg(page, OID2);
  await page.fill('#ndFixBy', 'หัวหน้า ข');
  await page.click('#ndSave');
  await expect(dlg(page)).toBeVisible();
  await expect(page.locator('#ndFixMsg')).toHaveText('ใส่ชื่อผู้ลงวิธีแก้ไว้ แต่ไม่ได้พิมพ์วิธีแก้ — ถ้าไม่ได้จะลงวิธีแก้ ให้ลบชื่อออก');
  expect(await focusedId(page)).toBe('ndFixBy');
});

test('ไม่ขวางการล้างค่าเดิม และกดบันทึกโดยไม่แตะอะไรยังปิดเฉย ๆ', async ({ page }) => {
  await open(page, [rec({ note: 'เครื่องเสีย', noteBy: 'ผู้กรอก ก', fixNote: 'เปลี่ยนใบมีด', fixBy: 'หัวหน้า ข' }),
    rec({ orderId: OID2, note: 'รองาน', noteBy: 'ผู้กรอก ก' })]);
  await openDlg(page);
  await page.click('#ndSave');
  await expect(dlg(page), 'ไม่แตะอะไร = ปิดเฉย ๆ').toBeHidden();
  await openDlg(page);
  await page.fill('#ndFix', '');
  await page.fill('#ndFixBy', 'หัวหน้า ข');
  await page.click('#ndSave');
  await expect(dlg(page), 'ล้างวิธีแก้พร้อมพิมพ์ชื่อ = ล้างได้').toBeHidden();
  expect((await recsOf(page))[0].fixNote).toBe('');
  await openDlg(page, OID2);
  await page.fill('#ndNote', '');
  await page.fill('#ndNoteBy', 'ผู้กรอก ก');
  await page.click('#ndSave');
  await expect(dlg(page), 'ล้างเหตุผลพร้อมพิมพ์ชื่อ = ล้างได้').toBeHidden();
  expect((await recsOf(page, OID2))[0].note).toBe('');
});

test('ถูกปฏิเสธแล้วพิมพ์ในช่องที่ผิด — คำเตือนใต้ช่องหายไปด้วย ไม่ค้างจนกดบันทึกใหม่', async ({ page }) => {
  await open(page);
  await openDlg(page);
  await page.fill('#ndNote', 'เครื่องเสีย');
  await page.click('#ndSave');
  await expect(page.locator('#ndNoteMsg')).toHaveText('ใส่ชื่อผู้กรอกก่อนบันทึก');
  await page.keyboard.type('ผ');
  await expect(page.locator('#ndNoteBy')).not.toHaveClass(/bad/);
  await expect(page.locator('#ndNoteMsg')).toBeHidden();
});

test('ชื่อระดับบนสุดของหน้าต่างต้องไม่ซ้ำ id ของอิลิเมนต์ (id เป็นชื่อบน window เอง)', async () => {
  const ids = new Set([...appHtml().matchAll(/id="([^"]+)"/g)].map(m => m[1]));
  const mine = topLevelNames().filter(n => /^nd[A-Z]|NoteDlg|noteDlg/.test(n.name));
  expect(mine.length, 'ต้องหาชื่อของหน้าต่างเจอจริง').toBeGreaterThan(5);
  expect(mine.filter(n => ids.has(n.name)).map(n => n.name)).toEqual([]);
});

// ช่อง "ซ่อนที่เสร็จ Process นี้แล้ว" (#entryHideDone) ติ๊กไว้ตั้งต้น — เจ้าของสั่ง 13 ธ.ค. 2569
//
// เหตุ: งานหน้าต่างเหตุผล (ใบ 1–5) ไม่ทำหน้าค้นหา เจ้าของหาย้อนหลังด้วย "เอาติ๊กออกแล้วเลื่อนหา"
// ตั้งต้นจึงต้องซ่อนแถวที่ขั้นนั้นทำครบแล้ว ให้ตารางเหลือเฉพาะงานที่ยังต้องทำ
// เกณฑ์ของ Dean ข้อ 62 63 64 (`intake/งาน/plan-note-free-text/4-dean-dialog.md`)
//
// ⚠️ ติ๊กที่ HTML (`checked`) ไม่ใช่ตั้งด้วยสคริปต์หลังเปิดหน้า — ไม่งั้นตารางวาดครั้งแรกด้วยค่าเก่าแล้ววาบ
// ⚠️ ไม่เก็บค่าติ๊ก (E1–E4) — เอาติ๊กออกแล้วโหลดหน้าใหม่ต้องกลับมาติ๊กเสมอ
// ⚠️ เทสเดิมที่ต้องเห็นแถวที่ทำครบ ใช้ `showDoneEntryRows()` ใน `tests/app-state.js` ตัวเดียวกันทุกไฟล์

const { test, expect } = require('@playwright/test');
const { waitReady, readSaved, forgetSavedOnEveryLoad, showDoneEntryRows } = require('./app-state');

const APP = '/production_plan_tracker.html';
const K_STATE = 'tue_order_tracker_v1';
const STEPS = ['winding', 'assembly', 'support', 'inspection', 'shipping'];

const order = (poNo, pn) => ({
  id: poNo + '|' + pn, week: 'WK 34', poNo, pn, subName: 'TUE-U', orderQty: 500,
  orderDate: '2026-08-01', status: 'active',
  importedAt: '2026-08-01T00:00:00.000Z', updatedAt: '2026-08-01T00:00:00.000Z', _dirty: false
});
const DONE = order('PO-DONE1', '9000000101');   // ครบยอดสั่งทุกขั้น
const OPEN = order('PO-OPEN1', '9000000102');   // ยังไม่มีใครคีย์
const recs = STEPS.map((p, i) => ({
  id: 'r' + i, date: '2026-08-05', orderId: DONE.id, process: p, qty: 500, note: '', deviceName: 't',
  createdAt: '2026-08-05T00:00:00.000Z', updatedAt: '2026-08-05T00:00:00.000Z', voided: false, _dirty: false
}));

async function open(page, orders = [DONE, OPEN], records = recs) {
  await page.setViewportSize({ width: 1400, height: 900 });
  await forgetSavedOnEveryLoad(page);
  await page.addInitScript(([k, o, r]) => localStorage.setItem(k, JSON.stringify({
    version: 1, deviceName: 't',
    deadlineOffsets: { winding: 10, assembly: 17, support: null, inspection: 24, shipping: 28 },
    chartPref: { mode: '14', from: '', to: '', hidden: [] },
    orders: o, records: r, deliveryNotes: [], deltaWip: [], importHistory: []
  })), [K_STATE, orders, records]);
  await page.goto(APP);
  await waitReady(page);
  await page.click('.tab-btn[data-tab="entry"]');
}
const rowsText = page => page.locator('#entryTable tbody').innerText();

test('62 — เปิดหน้ามาช่องถูกติ๊กแล้ว และแถวที่ทำครบไม่ขึ้นตั้งแต่ไม่ต้องกดอะไร ทุกขั้น', async ({ page }) => {
  await open(page);
  const box = page.locator('#entryHideDone');
  await expect(box).toBeChecked();
  // ติ๊กมาจาก HTML ไม่ใช่สคริปต์ — defaultChecked อ่านจาก attribute `checked` ของต้นฉบับ
  expect(await box.evaluate(el => el.defaultChecked), 'ต้องใส่ checked ที่ HTML').toBe(true);
  for (const p of STEPS) {
    await page.click('#procBtn-' + p);
    const t = await rowsText(page);
    expect(t, `ขั้น ${p}: ใบที่ยังไม่เสร็จต้องขึ้น`).toContain('PO-OPEN1');
    expect(t, `ขั้น ${p}: ใบที่ทำครบต้องถูกซ่อน`).not.toContain('PO-DONE1');
  }
});

test('37 · 63 — เอาติ๊กออกแล้วแถวที่ทำครบกลับมา · โหลดหน้าใหม่ช่องกลับมาติ๊ก ไม่จำค่า', async ({ page }) => {
  await open(page);
  await showDoneEntryRows(page);
  for (const p of STEPS) {
    await page.click('#procBtn-' + p);
    expect(await rowsText(page), `ขั้น ${p}: เอาติ๊กออกแล้วต้องเห็นใบที่ทำครบ`).toContain('PO-DONE1');
  }
  await page.check('#entryHideDone');
  expect(await rowsText(page), 'ติ๊กกลับแล้วแถวต้องหายตามเดิม').not.toContain('PO-DONE1');

  await page.uncheck('#entryHideDone');
  await page.reload();
  await waitReady(page);
  await page.click('.tab-btn[data-tab="entry"]');
  await expect(page.locator('#entryHideDone'), 'โหลดหน้าใหม่ต้องกลับมาติ๊ก').toBeChecked();
  expect(await rowsText(page)).not.toContain('PO-DONE1');
});

test('63 — ค่าติ๊กไม่ถูกเก็บที่ไหนเลย และมี autocomplete="off" กันเบราว์เซอร์จำเอง', async ({ page }) => {
  await open(page);
  // Chromium ไม่คืนสถานะช่องติ๊กเองตอนโหลดซ้ำแบบที่ Firefox ทำ เทสข้างบนจึงจับฉากนั้นไม่ได้
  // ที่วัดได้คือ attribute ที่สั่งเบราว์เซอร์ไม่ให้จำ
  await expect(page.locator('#entryHideDone')).toHaveAttribute('autocomplete', 'off');
  const before = await readSaved(page, K_STATE, { raw: true });
  await page.uncheck('#entryHideDone');
  await page.check('#entryHideDone');
  await page.uncheck('#entryHideDone');
  expect(await readSaved(page, K_STATE, { raw: true }), 'เล่นช่องติ๊กแล้ว state ต้องไม่ขยับ').toBe(before);
  const ls = await page.evaluate(() => JSON.stringify(Object.assign({}, localStorage)) + JSON.stringify(Object.assign({}, sessionStorage)));
  expect(ls).not.toMatch(/hideDone|HideDone/);
  expect(before).not.toMatch(/hideDone|HideDone/);
});

// Tess #167: ตารางว่างเพราะทุกใบทำครบ ต้องไม่บอกให้ไป "นำเข้าแผนงานก่อน" — แผนนำเข้าแล้ว งานแค่ครบ
// (คู่ของ `#fgShowDone` ที่หน้า FG และข้อความแยกกรณีของหน้ายอดรายวันทุกขั้น)
test('ตารางว่างเพราะซ่อนที่เสร็จ — บอกว่าทำครบกี่ใบและให้เอาติ๊กออก ไม่ใช่ให้นำเข้าแผน', async ({ page }) => {
  await open(page, [DONE]);
  const t = await rowsText(page);
  expect(t).toContain('ทำครบขั้นนี้แล้วทั้ง 1 ใบ');
  expect(t).toContain('ซ่อนที่เสร็จ Process นี้แล้ว');
  expect(t, 'แผนนำเข้าแล้ว ห้ามชวนไปนำเข้าใหม่').not.toContain('นำเข้าแผนงานก่อน');
  await showDoneEntryRows(page);
  expect(await rowsText(page)).toContain('PO-DONE1');
});

test('ไม่มีบรรทัดแผนงานจริง ๆ — ยังขึ้นข้อความเดิม', async ({ page }) => {
  await open(page, [], []);
  expect(await rowsText(page)).toContain('ไม่พบบรรทัดแผนงาน — นำเข้าแผนงานก่อน');
  await expect(page.locator('#entryHideDoneN')).toHaveText('');
});

test('ข้างช่องติ๊กบอกว่าซ่อนไปกี่ใบ เฉพาะตอนที่ซ่อนอยู่จริง', async ({ page }) => {
  await open(page);
  await expect(page.locator('#entryHideDoneN')).toHaveText('(ซ่อน 1 ใบ)');
  await showDoneEntryRows(page);
  await expect(page.locator('#entryHideDoneN'), 'เอาติ๊กออกแล้วต้องไม่ค้างเลขเก่า').toHaveText('');
});

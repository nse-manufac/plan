// ปุ่มหมายเหตุในเซลล์ + ป้ายฟ้า "วิธีแก้" — ใบ 5/5 ของชุดเหตุผลพิมพ์เอง (17 ธ.ค. 2569)
//
// ไฟล์นี้คุมเกณฑ์ของ Dean ที่ไม่มีเทสเดิมแปลงมาได้: 1 2 3 4 5 8 · 30 31 32 · 37 38 40 · 49 · 51 · 60
// (ข้อที่แปลงมาจากช่องเลือกเดิมอยู่ entry-note.spec.js · ตัวบันทึกกับหน้าต่างอยู่ entry-note-dialog*.spec.js)
// 🚨 ไม่มีการปิดเรื่องแล้ว — ป้ายฟ้าบอก "มีวิธีแก้ล่าสุดของวันไหน" ไม่ได้แปลว่าจบ (ห้ามสีเขียว ห้ามคำว่า "แก้แล้ว")
// ชื่อคน เลข PO และข้อความทั้งหมดในไฟล์นี้เป็นของสมมติ

const { test, expect } = require('@playwright/test');
const { readSaved, waitReady, showDoneEntryRows } = require('./app-state');
const { appSources } = require('./app-source');

const APP = '/production_plan_tracker.html';
const K_STATE = 'tue_order_tracker_v1';
const DATE = '2026-08-29';
const day = n => `2026-08-${String(n).padStart(2, '0')}`;
const BY = 'ผู้กรอก ก';

const order = (n, patch = {}) => Object.assign({
  id: `PO-D00${n}|920000000${n}`, week: 'WK 34', poNo: `PO-D00${n}`, pn: `920000000${n}`, subName: 'TUE-U',
  orderQty: 12000, orderDate: '2026-08-03', status: 'active',
  importedAt: '2026-08-01T00:00:00.000Z', updatedAt: '2026-08-01T00:00:00.000Z', _dirty: false
}, patch);
const O1 = order(1), O2 = order(2);

let seq = 0;
const rec = (patch = {}) => Object.assign({
  id: 'R' + (++seq), date: DATE, orderId: O1.id, process: 'winding', qty: 500, note: '',
  deviceName: 't', createdAt: '2026-08-29T01:00:00.000Z', updatedAt: '2026-08-29T01:00:00.000Z',
  voided: false, _dirty: false
}, patch);

async function open(page, records = [], orders = [O1, O2], date = DATE) {
  await page.addInitScript(([k, o, r]) => localStorage.setItem(k, JSON.stringify({
    version: 1, deviceName: 'เครื่องทดสอบ',
    deadlineOffsets: { winding: 10, assembly: 17, support: null, inspection: 24, shipping: 28 },
    chartPref: { mode: '14', from: '', to: '' },
    orders: o, records: r, deliveryNotes: [], deltaWip: [], deliveryLog: [], importHistory: []
  })), [K_STATE, orders, records]);
  await page.goto(APP);
  await waitReady(page);
  await page.click('.tab-btn[data-tab="entry"]');
  await page.fill('#entryDate', date);
  await page.waitForTimeout(200);
}
const btn = (page, oid = O1.id) => page.locator(`#entryTable button.row-note[data-order="${oid}"]`);
const dlg = page => page.locator('#noteDlg');
const recsJson = page => page.evaluate(() => JSON.stringify(state.records));

test('ข้อ 1 — เซลล์หมายเหตุมีปุ่มเดียว ไม่มีช่องเลือก ช่องพิมพ์ หรือรายการให้เลือก', async ({ page }) => {
  await open(page, [rec({ note: 'เครื่องเสีย', noteBy: BY })]);
  const cells = page.locator('#entryTable tbody tr td:has(.row-note)');
  expect(await cells.count(), 'ต้องมีเซลล์หมายเหตุสองแถวจริง').toBe(2);
  expect(await cells.locator('select, input, textarea, datalist, [contenteditable]').count()).toBe(0);
  expect(await page.locator('#entryTable select.row-note').count(), 'ช่องเลือกเดิมถูกถอดแล้ว').toBe(0);
  for (const b of await cells.locator('.row-note').all()) {
    expect(await b.evaluate(el => [el.tagName, el.type, el.getAttribute('aria-haspopup')])).toEqual(['BUTTON', 'button', 'dialog']);
  }
});

test('ข้อ 2 · 60 — ป้ายฟ้าบอกวันของวิธีแก้ล่าสุด ณ วันที่ดู ไม่มีสีเขียว ไม่มีคำว่า "แก้แล้ว"', async ({ page }) => {
  await open(page, [
    rec({ date: day(27), note: 'เครื่องเสีย', noteBy: BY, fixNote: 'เปลี่ยนสายพาน', fixBy: 'หัวหน้า ข' }),
    rec({ date: day(29), qty: 300, fixNote: 'ปรับแรงดึง', fixBy: 'หัวหน้า ค' })
  ]);
  const fx = btn(page).locator('.fx');
  await expect(fx, 'วันที่ 29 เห็นวิธีแก้ของวันที่ 29').toHaveText('วิธีแก้ 29/08');
  const look = await btn(page).evaluate(el => ({ bg: getComputedStyle(el).backgroundColor, bd: getComputedStyle(el).borderColor,
    fxBg: getComputedStyle(el.querySelector('.fx')).backgroundColor, text: el.textContent,
    title: el.getAttribute('title'), aria: el.getAttribute('aria-label') }));
  const green = await page.evaluate(() => { const d = document.createElement('i'); d.style.color = 'var(--green)'; document.body.append(d);
    const c = getComputedStyle(d).color; d.remove(); return c; });
  for (const c of [look.bg, look.bd, look.fxBg]) expect(c, 'ห้ามสีเขียว').not.toBe(green);
  expect(look.text + look.title + look.aria, 'ห้ามคำว่า "แก้แล้ว"').not.toContain('แก้แล้ว');
  expect(look.title).toBe(`ยกมาตั้งแต่ 27/08/2569: เครื่องเสีย · ${BY} · วิธีแก้ล่าสุด 29/08: ปรับแรงดึง · หัวหน้า ค`);
  expect(look.aria).toBe('หมายเหตุ PO-D001: ↩ เครื่องเสีย · 27/08 · มีวิธีแก้ 29/08');

  await page.fill('#entryDate', day(28));
  await page.waitForTimeout(250);
  await expect(fx, 'ย้อนไปวันที่ 28 ต้องเห็นของวันที่ 27 ไม่ใช่ของอนาคต (C1)').toHaveText('วิธีแก้ 27/08');
  await page.fill('#entryDate', day(26));
  await page.waitForTimeout(250);
  expect(await btn(page).locator('.fx').count(), 'ก่อนมีวิธีแก้ ไม่มีป้าย').toBe(0);
  expect(await btn(page, O2.id).locator('.fx').count(), 'ใบอื่นไม่มีป้าย').toBe(0);
});

test('ข้อ 2 — วิธีแก้ที่ไม่มีเหตุผลค้างอยู่ ไม่ขึ้นป้าย (ป้ายเป็นของเรื่องที่ยังเปิดอยู่)', async ({ page }) => {
  await open(page, [rec({ fixNote: 'ปรับแรงดึง', fixBy: 'หัวหน้า ค' })]);
  await expect(btn(page).locator('.nb-t')).toHaveText('+ เหตุผล');
  expect(await btn(page).locator('.fx').count()).toBe(0);
});

test('ข้อ 3 — ปุ่มกว้างเท่ากันทุกแถว ข้อความยาวถูกตัดในปุ่ม ป้ายฟ้ายังเห็นครบ', async ({ page }) => {
  await page.setViewportSize({ width: 819, height: 530 });
  await open(page, [rec({ note: 'ก'.repeat(100), noteBy: BY, fixNote: 'วิธี', fixBy: 'หัวหน้า' })]);
  const w = await page.locator('#entryTable button.row-note').evaluateAll(bs => bs.map(b => Math.round(b.getBoundingClientRect().width)));
  expect(new Set(w).size, `ความกว้างของปุ่ม ${w}`).toBe(1);
  const m = await btn(page).evaluate(el => {
    const t = el.querySelector('.nb-t'), f = el.querySelector('.fx'), r = el.getBoundingClientRect(), fr = f.getBoundingClientRect();
    return { cut: t.scrollWidth > t.clientWidth, fxIn: fr.left >= r.left && fr.right <= r.right + 0.5, h: Math.round(r.height) };
  });
  expect(m).toEqual({ cut: true, fxIn: true, h: 32 });
});

test('ข้อ 4 — Tab เดินจากช่องยอด → ปุ่มหมายเหตุ → แถวถัดไป ไม่ตก BODY · Enter/Space เปิดหน้าต่าง', async ({ page }) => {
  await open(page, []);
  await page.locator('#entryTable input.row-input').first().focus();
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement.matches('button.row-note') && document.activeElement.dataset.order)).toBe(O1.id);
  await page.keyboard.press('Tab');
  const next = await page.evaluate(() => { const a = document.activeElement; return [a.tagName, a.closest('tr') && a.closest('tr').contains(document.querySelector(`button.row-note[data-order="${CSS.escape('PO-D002|9200000002')}"]`))]; });
  expect(next, 'ไปที่แถวถัดไป').toEqual(['INPUT', true]);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Space');
  await expect(dlg(page), 'Space บนปุ่มเปิดหน้าต่าง').toHaveClass(/show/);
  await expect(page.locator('#ndTitle')).toContainText('PO-D002');
});

test('ข้อ 5 — เปิดแล้วปิด (ปุ่มปิด · Esc · Enter ไม่แก้อะไร) ไม่เกิด record ไม่มีอะไรเปลี่ยน', async ({ page }) => {
  await open(page, [rec({ note: 'เครื่องเสีย', noteBy: BY })]);
  const before = await recsJson(page);
  for (const close of ['#ndClose', 'Escape', 'Enter']) {
    await btn(page, O2.id).click();
    await expect(dlg(page)).toHaveClass(/show/);
    if (close.startsWith('#')) await page.click(close); else await page.keyboard.press(close);
    await expect(dlg(page), close).not.toHaveClass(/show/);
    await btn(page).click();
    if (close.startsWith('#')) await page.click(close); else await page.keyboard.press(close);
    await expect(dlg(page)).not.toHaveClass(/show/);
  }
  expect(await recsJson(page), 'ไม่มี record ยอด 0 โผล่ และของเดิมไม่ถูกแตะ').toBe(before);
  expect((await readSaved(page, K_STATE)).records.length).toBe(1);
});

test('ข้อ 8 — รอบซิงค์วาดตารางใหม่ระหว่างหน้าต่างเปิด ปิดแล้วโฟกัสกลับปุ่มเดิม จอไม่เด้ง', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 700 });
  const many = Array.from({ length: 40 }, (_, i) => order(i + 1, { id: `PO-E${String(i + 1).padStart(3, '0')}|93${i}`, poNo: `PO-E${String(i + 1).padStart(3, '0')}`, pn: `93${i}` }));
  await open(page, [], many);
  const target = many[20].id;
  await btn(page, target).scrollIntoViewIfNeeded();
  await btn(page, target).click();
  await expect(dlg(page)).toHaveClass(/show/);
  const before = await page.evaluate(() => [document.querySelector('#entryTable').closest('.table-wrap').scrollTop, scrollY]);
  await page.keyboard.type('เครื่องเสีย');
  await page.evaluate(() => renderAll());
  await expect(page.locator('#ndNote'), 'ที่พิมพ์ค้างไม่หาย').toHaveValue('เครื่องเสีย');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(dlg(page)).not.toHaveClass(/show/);
  expect(await page.evaluate(() => document.activeElement.dataset.order), 'โฟกัสกลับปุ่มของใบเดิม (ปุ่มตัวใหม่หลังวาด)').toBe(target);
  expect(await page.evaluate(() => [document.querySelector('#entryTable').closest('.table-wrap').scrollTop, scrollY])).toEqual(before);
});

test('ข้อ 30 — ซอร์สที่หน้าโหลด (ตัดคอมเมนต์แล้ว) ไม่มีทางปิดเรื่องเหลือ', async () => {
  /* ประวัติในคอมเมนต์ (📜) เป็นสิ่งที่อยากให้เหลือไว้ จึงตัดคอมเมนต์ก่อนค้น — หลักเดียวกับ dashboard.spec.js */
  for (const { file, text } of appSources()) {
    const t = file.endsWith('.html') ? text.replace(/<!--[\s\S]*?-->/g, '') : text;
    const code = t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
    for (const w of ['ปิดเรื่อง', '(ค่าเดิม)', 'เปิดเรื่องอีกครั้ง', 'ENTRY_NOTES', 'noteLook', 'viaSelect'])
      expect(code.includes(w), `${file} ยังมี "${w}" นอกคอมเมนต์`).toBe(false);
    expect((code.match(/'เคลียร์แล้ว'/g) || []).length, `${file}: คำปิดเหลือแค่บรรทัดประกาศค่าคงที่`).toBe(file === 'app.js' ? 1 : 0);
  }
});

test('ข้อ 31 · 32 — คำปิดทุกรูปถูกปฏิเสธทั้งตัวบันทึกและหน้าต่าง ไม่มี record ไหนได้คำปิดไป', async ({ page }) => {
  await open(page, [rec({ note: 'เครื่องเสีย', noteBy: BY })]);
  const closed = await page.evaluate(() => NOTE_CLEARED);
  for (const v of [closed, ` ${closed} `, `\t${closed}`]) {
    const res = await page.evaluate(([oid, v, by]) => saveEntryNote(oid, 'winding', '2026-08-30', { note: v, noteBy: by }), [O1.id, v, BY]);
    expect(res, JSON.stringify(v)).toEqual({ ok: false, why: 'reserved' });
    await btn(page, O2.id).click();
    await page.fill('#ndNote', v);
    await page.fill('#ndNoteBy', BY);
    await page.click('#ndSave');
    await expect(page.locator('#ndNoteMsg')).toHaveText('คำนี้ใช้ไม่ได้ — พิมพ์คำอื่น');
    await page.click('#ndClose');
  }
  const all = await page.evaluate(() => state.records.map(r => String(r.note || '').trim()));
  expect(all.filter(n => n === closed), 'ไม่มี record ไหนมีคำปิด').toEqual([]);
  expect(all.length).toBe(1);
});

test('ข้อ 37 · 38 — ใบที่ทำครบถูกซ่อนตั้งต้น · showDoneEntryRows แล้วเห็นปุ่มและประวัติสองวัน · ติ๊กกลับแล้วซ่อน', async ({ page }) => {
  await open(page, [
    rec({ date: day(26), qty: 4000, note: 'เครื่องเสีย', noteBy: BY }),
    rec({ date: day(27), qty: 4000, note: 'ขาดวัตถุดิบ', noteBy: BY, fixNote: 'สั่งของเพิ่ม', fixBy: 'หัวหน้า ข' }),
    rec({ date: day(29), qty: 4000, note: 'คนไม่พอ', noteBy: BY })
  ]);
  await expect(page.locator('#entryHideDone')).toBeChecked();
  expect(await btn(page).count(), 'ทำครบ 12000 → ซ่อน').toBe(0);
  await expect(page.locator('#entryTable tbody'), 'ใบที่ยังไม่ครบยังอยู่ (ข้อความตารางว่างไม่ขึ้นผิดที่)').toContainText('PO-D002');

  await showDoneEntryRows(page);
  await page.waitForTimeout(250);
  await expect(btn(page).locator('.nb-t')).toHaveText('คนไม่พอ');
  await btn(page).click();
  await expect(page.locator('#ndList li'), 'ประวัติสองวันก่อนหน้า').toHaveCount(2);   // ประวัติ = วันก่อนหน้าวันที่ดู
  await expect(btn(page).locator('.fx'), 'ป้ายฟ้ายังอยู่บนแถวที่ปลดซ่อน').toHaveText('วิธีแก้ 27/08');
  await page.click('#ndClose');

  await page.check('#entryHideDone');
  await page.waitForTimeout(250);
  expect(await btn(page).count()).toBe(0);
});

test('ข้อ 40 — ใบที่ยกเลิกและใบสถานะ closed ไม่ขึ้นปุ่มเลย แม้ปลดซ่อนแล้ว', async ({ page }) => {
  const gone = order(3, { voided: true }), closed = order(4, { status: 'closed' });
  await open(page, [rec({ orderId: gone.id, note: 'เครื่องเสีย' }), rec({ orderId: closed.id, note: 'คนไม่พอ' })], [O1, gone, closed]);
  await showDoneEntryRows(page);
  await page.waitForTimeout(250);
  expect(await btn(page, gone.id).count()).toBe(0);
  expect(await btn(page, closed.id).count()).toBe(0);
  expect(await page.locator('#entryTable button.row-note').count()).toBe(1);
});

test('ข้อ 49 — G3: ข้อความร้ายในเหตุผล ชื่อ วิธีแก้ ของแถวที่สองและวันก่อน ไม่ทำงานทั้งในปุ่มและหน้าต่าง', async ({ page }) => {
  const X = '"><img src=x onerror="window.__x=1">';
  const O3 = order(3, { poNo: 'PO<b>3</b>' });
  await open(page, [
    rec({ date: day(28), orderId: O2.id, note: X, noteBy: X, fixNote: X, fixBy: X }),
    rec({ orderId: O3.id, note: X + 'วันนี้', noteBy: X })
  ], [O1, O2, O3]);
  await btn(page, O2.id).click();
  await expect(dlg(page)).toHaveClass(/show/);
  await page.click('#ndClose');
  await btn(page, O3.id).click();
  await page.click('#ndClose');
  await btn(page, O2.id).hover();
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => window.__x), 'สคริปต์ห้ามทำงาน').toBeUndefined();
  expect(await page.locator('#entryTable img, #noteDlg img').count()).toBe(0);
  expect(await btn(page, O2.id).getAttribute('title'), 'title เก็บข้อความดิบครบ').toContain(X);
  expect(await btn(page, O3.id).getAttribute('aria-label')).toContain('PO<b>3</b>');
});

test('ข้อ 51 — วาดตารางหนึ่งรอบ สร้างดัชนียกมาและดัชนีวิธีแก้อย่างละครั้ง ไม่ใช่ครั้งต่อแถว', async ({ page }) => {
  await open(page, [rec({ note: 'เครื่องเสีย' })]);
  const n = await page.evaluate(() => {
    const c = { fix: 0, carry: 0 }, f = buildFixIndex, k = buildCarryIndex;
    window.buildFixIndex = (...a) => (c.fix++, f(...a));
    window.buildCarryIndex = (...a) => (c.carry++, k(...a));
    try { renderEntryTable(); } finally { window.buildFixIndex = f; window.buildCarryIndex = k; }
    return c;
  });
  expect(n).toEqual({ fix: 1, carry: 1 });
});

test('วันคำปิดเก่า — ปุ่มขึ้น "ปิดแล้ว (ข้อมูลเก่า)" ไม่มีป้ายฟ้า หน้าต่างอ่านอย่างเดียว', async ({ page }) => {
  await open(page, [rec({ date: day(28), note: 'เครื่องเสีย', fixNote: 'วิธี', fixBy: 'หัวหน้า' }), rec({ note: 'เคลียร์แล้ว' })]);
  await expect(btn(page).locator('.nb-t')).toHaveText('ปิดแล้ว (ข้อมูลเก่า)');
  await expect(btn(page)).toHaveClass(/old/);
  expect(await btn(page).locator('.fx').count()).toBe(0);
  expect(await btn(page).getAttribute('title')).toBe('วันที่ 29/08/2569 มีคำปิดจากข้อมูลเก่า — เหตุผลก่อนหน้านี้ไม่ยกมาแล้ว');
  await btn(page).click();
  await expect(page.locator('#ndOld')).toBeVisible();
  await expect(page.locator('#ndNote')).toBeDisabled();
});

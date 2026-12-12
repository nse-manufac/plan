// เทสส่วนล่างของพาเนลโดนัท "ใบที่ยังส่งไม่ครบ" — เจ้าของเคาะผังและข้อตกลง 11 ธ.ค. 2569
//
// รายการซ้าย (ทุกใบที่ยังส่งไม่ครบ เรียงจาก Aging มากสุด เลื่อนในกรอบ มีช่องค้นหา) ·
// กราฟขวา (ยอดค้างรายขั้นของใบที่เลือก หน่วยชิ้น) · แทนกล่อง "ใบที่ล่าช้านานที่สุด" 5 แถวเดิมใต้โดนัท
// 🔒 12 ธ.ค. 2569 เจ้าของเปลี่ยนเกณฑ์จาก "เลยกำหนดส่งแล้ว" เป็น "ทุกใบที่ยังส่งไม่ครบ" และนับวันเป็น Aging
//    (วันนี้ − วันที่สั่ง) แทนจำนวนวันที่เลยกำหนดส่ง · ชื่อไฟล์เดิมคงไว้ให้ git blame ตามได้
//
// ⚠️ ทุกเลข PO / P/N / ยอดในไฟล์นี้เป็นของสมมติ (repo เป็น public)
// ⚠️ ค่าตั้งต้นของกำหนด: winding 10 · assembly 17 · support ไม่ตั้ง · inspection 24 · shipping 28 วัน
//    ใช้ตัดสินแค่สีของ Aging บนแถว (= ช่องของวงกลม) ไม่ได้ตัดสินว่าใบไหนอยู่ในรายการแล้ว

const { test, expect } = require('@playwright/test');
const { readSaved, waitReady } = require('./app-state');

const K_STATE = 'tue_order_tracker_v1';
const PN = '9000000002';
const OFFSETS = { winding: 10, assembly: 17, support: null, inspection: 24, shipping: 28 };

/** ISO ของวันที่ n วันก่อน (ติดลบ = วันหน้า) — ต้องตรงกับ todayISO() ของแอป */
function isoAgo(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  const p = x => String(x).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}

/** ใบสั่งสมมติ · age = อายุงาน (วัน) นับจาก orderDate */
const order = (poNo, qty, age, extra = {}) => Object.assign({
  id: poNo + '|' + (extra.pn != null ? extra.pn : PN), week: 'WK 34', poNo, pn: PN, subName: 'TUE-U',
  orderQty: qty, orderDate: isoAgo(age), status: 'active',
  importedAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z', _dirty: false
}, extra);
let rid = 0;
const rec = (o, process, qty, date = isoAgo(1), extra = {}) => Object.assign({
  id: 'r' + (++rid), date, orderId: o.id, process, qty, note: '', deviceName: 't',
  createdAt: '2026-01-02T00:00:00.000Z', updatedAt: '2026-01-02T00:00:00.000Z',
  voided: false, _dirty: false
}, extra);

async function open(page, orders, records = [], processes = null, offsets = OFFSETS) {
  await page.addInitScript(([k, o, r, pl, off]) => localStorage.getItem(k) || localStorage.setItem(k, JSON.stringify({
    version: 1, deviceName: 't', deadlineOffsets: off,
    chartPref: { mode: '14', from: '', to: '' }, processes: pl,
    orders: o, records: r, deliveryNotes: [], deltaWip: [], importHistory: []
  })), [K_STATE, orders, records, processes, offsets]);
  await page.goto('/production_plan_tracker.html');
  await waitReady(page);
  await page.click('.tab-btn[data-tab="wiptrend"]');
  await page.waitForTimeout(350);
}

/** เลข PO ของแถวในรายการ ตามลำดับบนจอ */
const rowPos = page => page.$$eval('#wtLdRows .ldrow .po', els => els.map(e => e.textContent));
/** เลข PO ของแถวที่ถูกเลือก */
const selPo = page => page.$$eval('#wtLdRows .ldrow[aria-pressed="true"] .po', els => els.map(e => e.textContent));
/** เลขช่อง "ล่าช้า" ของโดนัท */
const lateCount = page => page.$$eval('#wtDueList .wtdr', els => {
  const r = els.find(e => e.querySelector('.nm').textContent === 'ล่าช้า');
  return r ? Number(r.querySelector('.qt').textContent.replace(/,/g, '')) : null;
});
/** ค่าของแต่ละแท่งในกราฟรายใบ อ่านจาก <title> (ตัวเลขจริง ไม่ใช่ความสูง) */
const bars = page => page.$$eval('#wtLdSvg rect[data-proc]', els => Object.fromEntries(els.map(e =>
  [e.dataset.proc, Number(e.querySelector('title').textContent.split(': ').pop().replace(/[^\d]/g, ''))])));
const clickRow = (page, po) => page.locator('#wtLdRows .ldrow').filter({ has: page.locator('.po', { hasText: po }) }).first().click();

const SEVEN = [
  { id: 'core_grinding', label: 'CORE GRINDING', short: 'Core', hidden: false, icon: '🔹', color: '#8e24aa' },
  { id: 'winding', label: 'Winding/Trimming', short: 'Winding', hidden: false },
  { id: 'trimming', label: 'Trimming', short: 'Trim', hidden: false, icon: '🔹', color: '#008300' },
  { id: 'assembly', label: 'Assembly', short: 'Assembly', hidden: false },
  { id: 'support', label: 'Support', short: 'Support', hidden: false },
  { id: 'inspection', label: 'Inspection', short: 'Inspection', hidden: false },
  { id: 'shipping', label: 'ส่งของ (Shipping)', short: 'Shipping', hidden: false }
];

/* ───────── โครงและเกณฑ์ของรายการ ───────── */

test('โครงสามส่วน — กล่องใบล่าช้าเดิมหายจากใต้โดนัท และส่วนล่างอยู่ในพาเนลเดียวกับกราฟคู่บน', async ({ page }) => {
  await open(page, [order('LD-1', 100, 30), order('LD-2', 100, 15), order('LD-3', 100, 2)]);

  expect(await page.locator('#wtLate, .wtlate, .wtlr').count(), 'กล่อง 5 แถวเดิมต้องไม่เหลือ').toBe(0);
  const same = await page.evaluate(() => {
    const a = document.querySelector('.wtpair').closest('.panel');
    const b = document.querySelector('.ldsec').closest('.panel');
    return a && a === b;
  });
  expect(same, 'ส่วนล่างต้องอยู่ในพาเนลเดียวกับกราฟ PO และโดนัท').toBe(true);

  // โดนัทกับกราฟ PO ต้องได้เลขเดิม — ใบนี้ไม่ได้แตะเกณฑ์ของทั้งสอง
  await expect(page.locator('#wtDueList .wtnote')).toContainText('รวม 3 ใบ');
  expect(await lateCount(page), 'ช่องล่าช้าคงเกณฑ์ A5 เดิม (อายุ 30 กับ 15)').toBe(2);
  const winPo = await page.$eval('#wtPo rect[data-proc="winding"] title', e => e.textContent);
  expect(winPo, 'กราฟ PO ยังนับทุกใบที่ทำขั้นนั้นไม่เสร็จ').toMatch(/:\s*3\b/);
});

test('รายการ = ทุกใบที่ยังส่งไม่ครบ ชุดเดียวกับวงกลม · เรียง Aging มากสุด · ใบที่คิด Aging ไม่ได้อยู่ท้าย', async ({ page }) => {
  /* 🔒 เจ้าของสั่ง 12 ธ.ค. 2569 — "แสดงทุกใบที่ยังไม่ได้ส่ง โดยเรียงจาก Aging มากไปหาน้อย"
     ฉากครบทุกชนิดของใบที่หน้านี้เจอได้ · ส่งครบแล้วกับยกเลิกแล้วเท่านั้นที่ไม่อยู่
     ⚠️ ใบที่ไม่มีวันที่สั่ง / วันที่สั่งผิด ยังค้างส่งจริง จึงต้องอยู่ (ท้ายสุด) — ตัดทิ้งแล้วข้อมูลที่คีย์ผิดหายจากจอ
     ⚠️ วันที่ 1901 ห้ามคิดเป็น Aging หลายหมื่นวันแล้วขึ้นบนสุด */
  const shipped = order('DONE-1', 100, 40);
  const voided = order('VOID-1', 100, 40, { voided: true });
  await open(page, [
    order('NODATE-1', 100, 0, { orderDate: '' }),   // ไม่มีวันสั่ง
    order('OK-1', 100, 2),                          // ยังมีเวลา
    order('LATE-1', 100, 15),                       // ล่าช้า (เลย winding) ยังไม่ถึงกำหนดส่ง
    shipped,                                         // ส่งครบแล้ว
    order('BAD-1', 100, 0, { orderDate: '1901-01-01' }), // วันสั่งเป็นไปไม่ได้
    order('OVER-1', 100, 30),                       // เลยกำหนดส่งแล้ว
    voided                                           // ใบที่ยกเลิกแล้ว
  ], [rec(shipped, 'shipping', 100)]);

  expect(await rowPos(page)).toEqual(['OVER-1', 'LATE-1', 'OK-1', 'BAD-1', 'NODATE-1']);
  const dd = await page.$$eval('#wtLdRows .ldrow .dd', els => els.map(e => e.textContent));
  expect(dd).toEqual(['Aging 30 วัน', 'Aging 15 วัน', 'Aging 2 วัน', 'วันที่สั่งผิด', 'ไม่มีวันที่สั่ง']);
  await expect(page.locator('#wtDueList .wtnote'), 'จำนวนแถวต้องเท่าเลขกลางวง').toContainText('รวม 5 ใบ');
  await expect(page.locator('#wtLdCount')).toHaveText('5 ใบ · เรียงจาก Aging มากสุด');
  expect(await lateCount(page), 'ช่องล่าช้าของโดนัทคงเกณฑ์ A5 เดิม').toBe(2);
});

test('ไม่ได้ตั้งกำหนดส่ง (A4) ใบก็ยังอยู่ในรายการ — Aging ไม่ขึ้นกับกำหนดวัน', async ({ page }) => {
  /* เกณฑ์เดิม (เลยกำหนดส่ง) ทำให้กำหนดส่ง null = ไม่มีใบไหนเข้ารายการ · เกณฑ์ใหม่ไม่ได้ใช้กำหนดวันเลย
     ⚠️ A4 ยังคุมอยู่ที่สี — ไม่มีกำหนดส่งต้องไม่เดาเป็น 0 แล้วทาแดงทุกแถว */
  await open(page, [order('A4-1', 100, 60), order('A4-2', 100, 15)], [], null,
    Object.assign({}, OFFSETS, { shipping: null }));

  expect(await rowPos(page)).toEqual(['A4-1', 'A4-2']);
  expect(await page.$$eval('#wtLdRows .ldrow .dd', els => els.map(e => e.textContent)))
    .toEqual(['Aging 60 วัน', 'Aging 15 วัน']);
});

test('สีของ Aging = สีของช่องในวงกลมที่ใบนั้นถูกนับ — แถวแดงเท่าช่อง "ล่าช้า" พอดี', async ({ page }) => {
  /* ⚠️ ไม่ได้ตั้งเกณฑ์สีใหม่ — มาจาก computeStatus() ตัวเดียวกับวงกลม (A4 · A5)
     SOON-1: อายุ 25 ทำ winding · assembly · inspection ครบแล้ว เหลือส่งของ (กำหนด 28 เหลือ 3 วัน) = ใกล้ครบกำหนด
     ⚠️ ต้องมีครบสามสีจริง ไม่งั้นการสลับคลาสบางคู่จะไม่ถูกจับ */
  const soon = order('SOON-1', 100, 25);
  await open(page, [order('RED-1', 100, 30), soon, order('RED-2', 100, 15), order('FINE-1', 100, 2),
    order('NODATE-1', 100, 0, { orderDate: '' })],
  [rec(soon, 'winding', 100), rec(soon, 'assembly', 100), rec(soon, 'inspection', 100)]);

  const got = await page.$$eval('#wtLdRows .ldrow', els => els.map(e => {
    const d = e.querySelector('.dd');
    return [e.querySelector('.po').textContent, [...d.classList].find(c => c.startsWith('st-')), getComputedStyle(d).color];
  }));
  expect(got.map(x => x.slice(0, 2))).toEqual([
    ['RED-1', 'st-late'], ['SOON-1', 'st-soon'], ['RED-2', 'st-late'], ['FINE-1', 'st-ok'], ['NODATE-1', 'st-unk']]);
  const col = await page.evaluate(() => {
    const v = n => { const s = document.createElement('span'); s.style.color = `var(${n})`; document.body.append(s);
      const c = getComputedStyle(s).color; s.remove(); return c; };
    return { red: v('--red'), amber: v('--amber'), text: v('--text') };
  });
  expect(got[0][2]).toBe(col.red);
  expect(got[1][2]).toBe(col.amber);
  expect(got[3][2], 'ยังมีเวลา = สีตัวหนังสือปกติ ไม่ทาเขียว').toBe(col.text);
  expect(got.filter(x => x[1] === 'st-late').length, 'แถวแดงต้องเท่าเลขช่อง "ล่าช้า"').toBe(await lateCount(page));
});

test('ทุกใบขึ้นครบ ไม่ตัดที่ห้า — 12 ใบได้ 12 แถว และไม่มีคำว่า "แสดง … จาก"', async ({ page }) => {
  const os = [];
  for (let i = 0; i < 12; i++) os.push(order('ALL-' + String(i).padStart(2, '0'), 100, 30 + i));
  await open(page, os);
  await expect(page.locator('#wtLdRows .ldrow')).toHaveCount(12);
  expect(await page.locator('.ldsec').textContent()).not.toMatch(/แสดง\s*[\d,]+\s*จาก/);
});

test('เรียงจาก Aging มากสุด แล้ว PO แล้ว P/N — PO เดียวกันคนละ P/N Aging เท่ากัน', async ({ page }) => {
  /* ⚠️ ใส่ลงสถานะสลับลำดับโดยเจตนา · ใบหนึ่งมี poNo เป็น **number จริง** (ค่าที่ซิงค์มาเป็นได้)
     ถ้าตัวเรียงเรียก localeCompare ตรง ๆ จะ throw กลางการวาด แล้วทั้งส่วนไม่ขึ้นเลย */
  await open(page, [
    order('SAME-1', 100, 35, { pn: 'PN-B' }),
    order('AA-9', 100, 35),
    order(300, 100, 35),
    order('ZZ-1', 100, 40),
    order('SAME-1', 100, 35, { pn: 'PN-A' })
  ]);
  const got = await page.$$eval('#wtLdRows .ldrow', els => els.map(e =>
    e.querySelector('.po').textContent + '|' + e.querySelector('.wh').textContent.split(' · ')[0]));
  expect(got).toEqual(['ZZ-1|' + PN, '300|' + PN, 'AA-9|' + PN, 'SAME-1|PN-A', 'SAME-1|PN-B']);
});

test('Aging บนแถว = วันนี้ลบวันที่สั่ง เลขเดียวกับ agingCell() ของหน้าคีย์ยอด — ใบที่เพิ่งสั่งวันนี้ได้ 0', async ({ page }) => {
  /* ⚠️ อ่านเฉพาะ .dd — รหัส PO มีขีดอยู่ในตัว
     ⚠️ เทียบกับ agingCell() ตัวจริงที่สองหน้าอื่นใช้ ไม่ใช่เลขที่เขียนไว้ในเทสอย่างเดียว
        เขียนสูตรอายุงานชุดที่สองไว้ในรายการนี้แล้วคิดคนละฐาน ข้อนี้แดง */
  const os = [order('DD-1', 100, 30), order('DD-2', 100, 29), order('DD-3', 100, 0)];
  await open(page, os);
  const dd = await page.$$eval('#wtLdRows .ldrow .dd', els => els.map(e => e.textContent));
  expect(dd).toEqual(['Aging 30 วัน', 'Aging 29 วัน', 'Aging 0 วัน']);
  const ref = await page.evaluate(ids => ids.map(id => {
    const o = state.orders.find(x => x.id === id), d = document.createElement('div');
    d.innerHTML = agingCell(o.orderDate, todayISO(), 'ok', 'winding');
    return 'Aging ' + d.textContent + ' วัน';
  }), os.map(o => o.id));
  expect(dd).toEqual(ref);
});

test('วันที่สั่งอยู่ในอนาคต — Aging ติดลบตาม agingCell() ของหน้าคีย์ยอด และเรียงต่อท้ายใบที่ Aging เป็นบวก', async ({ page }) => {
  /* 🔒 เจ้าของเคาะ 13 ธ.ค. 2569 (Tess #152 ทัก): ปล่อยติดลบ ไม่ซ่อน ไม่ครอบที่ 0
     เหตุผล — ใบเดียวกันต้องขึ้นเลขเดียวกันทั้งสองหน้า และเลขติดลบคือสิ่งที่ฟ้องว่าคีย์วันที่ผิด
     ⚠️ เกิน +366 วันเป็น "วันที่สั่งผิด" (ข้อ BAD-1 ข้างบน) · ฉากนี้จึงใช้ -1 กับ -200 วัน
     ⚠️ ต้องเทียบกับ agingCell() ตัวจริง — ครอบที่ 0 หรือซ่อนเฉพาะที่นี่เมื่อไหร่ ข้อนี้แดง */
  const os = [order('FU-1', 100, -1), order('PA-1', 100, 30), order('FU-2', 100, -200)];
  await open(page, os);
  const pos = await page.$$eval('#wtLdRows .ldrow .po', els => els.map(e => e.textContent));
  expect(pos, 'เรียง Aging มากสุด — ติดลบอยู่หลังบวก').toEqual(['PA-1', 'FU-1', 'FU-2']);
  const dd = await page.$$eval('#wtLdRows .ldrow .dd', els => els.map(e => e.textContent));
  expect(dd).toEqual(['Aging 30 วัน', 'Aging -1 วัน', 'Aging -200 วัน']);
  const ref = await page.evaluate(ids => ids.map(id => {
    const o = state.orders.find(x => x.id === id), d = document.createElement('div');
    d.innerHTML = agingCell(o.orderDate, todayISO(), 'ok', 'winding');
    return 'Aging ' + d.textContent + ' วัน';
  }), ['PA-1', 'FU-1', 'FU-2'].map(po => os.find(o => o.poNo === po).id));
  expect(dd, 'ต้องเท่าหน้าคีย์ยอดทุกตัว').toEqual(ref);
});

test('กรอบรายการเลื่อนได้ — 60 ใบ แถวสุดท้ายเลื่อนถึงได้ และหน้าไม่ยาวตามจำนวนใบ', async ({ page }) => {
  const os = [];
  for (let i = 0; i < 60; i++) os.push(order('SC-' + String(i).padStart(3, '0'), 100, 30 + i));
  await open(page, os);
  const m = await page.evaluate(() => {
    const box = document.getElementById('wtLdRows');
    const last = box.lastElementChild;
    box.scrollTop = box.scrollHeight;
    const br = box.getBoundingClientRect(), lr = last.getBoundingClientRect();
    return { client: box.clientHeight, scroll: box.scrollHeight,
      lastIn: lr.top >= br.top - 1 && lr.bottom <= br.bottom + 1,
      sec: document.querySelector('.ldsec').getBoundingClientRect().height };
  });
  expect(m.scroll, 'ต้องล้นกรอบจริง ไม่งั้นข้อนี้ไม่ได้ตรวจอะไร').toBeGreaterThan(m.client);
  expect(m.client, 'กรอบต้องไม่สูงตามจำนวนใบ').toBeLessThanOrEqual(302);
  expect(m.lastIn, 'แถวสุดท้ายต้องเลื่อนถึงได้').toBe(true);
  expect(m.sec, 'ทั้งส่วนต้องไม่ยาวตาม 60 แถว').toBeLessThan(800);
});

test('Sub-Name คุมรายการ กราฟรายใบ และโดนัทพร้อมกัน — ใบที่เลือกหลุดเพราะเปลี่ยนหน่วย เลือกแถวแรกเงียบ ๆ', async ({ page }) => {
  await open(page, [order('SU-U', 100, 40), order('SU-H', 100, 35, { subName: 'TUE-H' })]);
  expect(await selPo(page)).toEqual(['SU-U']);

  await page.selectOption('#wtSubFilter', 'TUE-H');
  await page.waitForTimeout(200);
  expect(await rowPos(page), 'รายการต้องกรองตามหน่วย').toEqual(['SU-H']);
  expect(await selPo(page), 'ใบที่เลือกหลุด → เลือกแถวแรก').toEqual(['SU-H']);
  await expect(page.locator('#wtLdHd .po')).toHaveText('SU-H');
  await expect(page.locator('#wtLdGone'), 'เปลี่ยนหน่วยเอง ต้องไม่ขึ้นบรรทัด "ไม่อยู่ในรายการแล้ว"').toHaveText('');
  await expect(page.locator('#wtDueList .wtnote'), 'โดนัทต้องกรองด้วย').toContainText('รวม 1 ใบ');
});

test('แถวบอก PO · P/N · Sub-Name · ค้างที่ · ค้างรวม และ title ครบทั้งบรรทัด', async ({ page }) => {
  const o = order('RW-1', 500, 40);
  await open(page, [o, order('RW-2', 100, 35, { subName: 'TUE-H' })], [rec(o, 'winding', 500), rec(o, 'assembly', 200)]);
  const r = page.locator('#wtLdRows .ldrow').first();
  await expect(r.locator('.po')).toHaveText('RW-1');
  await expect(r.locator('.wh')).toHaveText(PN + ' · TUE-U');
  await expect(r.locator('.tot')).toHaveText('ค้างที่ Assembly · ค้างรวม 500');
  expect(await r.locator('.l2').getAttribute('title')).toBe(PN + ' · TUE-U · ค้างที่ Assembly · ค้างรวม 500');

  // เลือกหน่วยแล้ว ไม่ต้องซ้ำชื่อหน่วยทุกแถว
  await page.selectOption('#wtSubFilter', 'TUE-U');
  await page.waitForTimeout(200);
  await expect(page.locator('#wtLdRows .ldrow .wh').first()).toHaveText(PN);
});

test('ค้นหา PO หรือ P/N — กรองรายการ บอกพบ X จาก Y กราฟไม่เปลี่ยนตามการพิมพ์ ค้นไม่เจอบอกคำค้น', async ({ page }) => {
  // ⚠️ P/N ใบหนึ่งเป็น number จริง (ค่าที่ซิงค์มา) — toLowerCase บน number จะ throw ถ้าไม่ครอบ String()
  await open(page, [order('AB-100', 100, 40, { pn: 'PN-X' }), order('CD-200', 100, 35, { pn: 777001 }),
    order('CD-300', 100, 32, { pn: 'PN-Y' })]);
  await expect(page.locator('#wtLdHd .po')).toHaveText('AB-100');

  await page.fill('#wtLdSearch', 'cd');
  await expect(page.locator('#wtLdRows .ldrow')).toHaveCount(2);
  await expect(page.locator('#wtLdFound')).toHaveText('พบ 2 จาก 3 ใบ');
  await expect(page.locator('#wtLdHd .po'), 'กราฟต้องไม่เปลี่ยนตามการพิมพ์').toHaveText('AB-100');

  await page.fill('#wtLdSearch', '7770');
  await expect(page.locator('#wtLdRows .ldrow')).toHaveCount(1);
  expect(await rowPos(page)).toEqual(['CD-200']);

  await page.fill('#wtLdSearch', 'zzz');
  await expect(page.locator('#wtLdRows .ldrow')).toHaveCount(0);
  await expect(page.locator('#wtLdFound')).toHaveText('ไม่พบใบที่ตรงกับ “zzz”');

  await page.fill('#wtLdSearch', '');
  await expect(page.locator('#wtLdRows .ldrow')).toHaveCount(3);
  await expect(page.locator('#wtLdFound')).toHaveText('');
});

test('เปิดหน้ามาเลือกแถวแรกไว้แล้ว กราฟขึ้นทันที', async ({ page }) => {
  await open(page, [order('OP-1', 100, 35), order('OP-2', 100, 40)]);
  expect(await selPo(page)).toEqual(['OP-2']);
  await expect(page.locator('#wtLdHd .po')).toHaveText('OP-2');
  expect(await page.locator('#wtLdSvg svg rect[data-proc]').count()).toBeGreaterThan(0);
});

test('กดแถวแล้วกราฟเปลี่ยนใบ หน่วยเป็นชิ้น — title ป้ายชี้ และ aria-label', async ({ page }) => {
  const b = order('CK-2', 400, 35);
  await open(page, [order('CK-1', 100, 40), b], [rec(b, 'winding', 100)]);
  await clickRow(page, 'CK-2');
  expect(await selPo(page)).toEqual(['CK-2']);
  await expect(page.locator('#wtLdHd .po')).toHaveText('CK-2');
  expect(await page.locator('#wtLdSvg svg').getAttribute('aria-label')).toContain('CK-2');
  const titles = await page.$$eval('#wtLdSvg rect[data-proc] title', els => els.map(e => e.textContent));
  expect(titles).toContain('ค้างหน้า Winding/Trimming: 300 ชิ้น');
  expect(titles).toContain('ค้างหน้า Assembly: 100 ชิ้น');
  const units = await page.$$eval('#wtLdSvg rect.wthit', els => [...new Set(els.map(e => e.dataset.wtUnit))]);
  expect(units).toEqual(['ชิ้น']);
});

/* ───────── สูตรของกราฟรายใบ ───────── */

test('สูตรรายขั้นของใบ — แท่งบวกกันเท่าค้างรวมบนแถว และเท่ายอดสั่งลบส่งแล้วบนหัวกราฟ', async ({ page }) => {
  // สั่ง 3,000 · สะสม 2,600 / 1,700 / 1,400 / 1,400 / 1,150 → ค้าง 400 / 900 / 300 / 0 / 250 = 1,850
  const o = order('FM-1', 3000, 40);
  await open(page, [o], [rec(o, 'winding', 2600), rec(o, 'assembly', 1700), rec(o, 'support', 1400),
    rec(o, 'inspection', 1400), rec(o, 'shipping', 1150)]);

  expect(await bars(page)).toEqual({ winding: 400, assembly: 900, support: 300, shipping: 250 });
  await expect(page.locator('#wtLdRows .ldrow .tot').first()).toHaveText('ค้างที่ Winding · ค้างรวม 1,850');
  const eq = (await page.locator('#wtLdHd .eq').textContent()).replace(/\s+/g, ' ');
  expect(eq).toMatch(/ยอดสั่ง 3,000\s*−\s*ส่งแล้ว 1,150\s*=\s*ค้างรวม 1,850/);
  expect((await page.locator('#wtLdHd .mx').textContent()).replace(/\s+/g, ' ')).toMatch(/มากสุด\s*ค้างหน้า Assembly 900/);

  // ช่อง 0: ไม่มีแท่ง (ไม่มีขีดสีจากความสูงขั้นต่ำ) แต่ต้องมีเลข 0 ให้อ่าน
  expect(await page.locator('#wtLdSvg rect[data-proc="inspection"]').count()).toBe(0);
  const zeros = await page.$$eval('#wtLdSvg svg > text', els => els.filter(e => e.textContent === '0'
    && e.getAttribute('font-size') === '13').length);
  expect(zeros, 'ขั้น Inspection ต้องมีเลข 0 กำกับ').toBe(1);
});

test('A3 — ขั้นนับแยกไม่มีแท่ง และขั้นเสริมในสายโผล่เป็นแท่งเอง', async ({ page }) => {
  // ⚠️ ขั้นนับแยกต้องแทรกก่อน inspection — สองขั้นท้ายล็อกไว้ รายการที่ผิดกฎนี้ถูกทิ้งทั้งก้อนกลับเป็นห้าขั้นตั้งต้น
  const procs = SEVEN.slice(0, 5).concat([{ id: 'repair', label: 'งานซ่อม', short: 'ซ่อม', hidden: false, standalone: true }],
    SEVEN.slice(5));
  const o = order('A3-1', 1000, 40);
  await open(page, [o], [rec(o, 'core_grinding', 1000), rec(o, 'winding', 600), rec(o, 'repair', 50)], procs);

  const b = await bars(page);
  expect(b, 'ขั้นนับแยกต้องไม่มีแท่ง').not.toHaveProperty('repair');
  expect(b.winding).toBe(400);
  expect(b.trimming, 'ขั้นเสริมในสายต้องมีแท่งของตัวเอง').toBe(600);
  expect(await page.locator('#wtLdSvg rect.wthit').count(), 'ช่องต้องเท่ากับจำนวนขั้นในสาย').toBe(7);
  expect(Object.values(b).reduce((a, v) => a + v, 0), 'แท่งบวกกันต้องเท่ายอดสั่ง (ยังไม่ได้ส่ง)').toBe(1000);
});

test('A1 — รายการที่ยกเลิกแล้วไม่ถูกนับเป็นยอดที่ทำเสร็จในกราฟรายใบ', async ({ page }) => {
  const o = order('A1-1', 1000, 40);
  await open(page, [o], [rec(o, 'winding', 600, isoAgo(2), { voided: true }), rec(o, 'winding', 100)]);
  const b = await bars(page);
  expect(b.winding, 'ยอด 600 ที่ยกเลิกต้องไม่ถูกหัก').toBe(900);
  expect(b.assembly).toBe(100);
});

test('ผลรวมรายใบของทุกใบ เท่าค่าวันนี้ของกราฟยอดค้างรายวัน ทุกขั้น', async ({ page }) => {
  /* 🔒 สูตรเดียวของ "ค้างหน้าขั้น" ทั้งแอป (wipFlowAdd) — ถ้ามีใครเขียนชุดที่สองให้กราฟรายใบ
     ข้อนี้จะแดงทันทีที่สองชุดต่างกัน · ⚠️ ฉากนี้ไม่มียอดลงวันหน้า (ซึ่งตั้งใจให้ต่างกัน · ข้อถัดไป)
     🚨 ต้องอ่าน **แท่งจริงบนจอ** ของทุกแถวมาบวกกัน ห้ามประกอบยอดเองจาก wipFlowAdd() ในเทส
        ฉบับแรกประกอบเอง จึงเขียวต่อไปแม้กราฟรายใบสลับค่าระหว่างขั้น (codex ตรวจ PR #150 ข้อ 7)
     ⚠️ ตั้งแต่ 12 ธ.ค. 2569 รายการคือทุกใบที่ยังส่งไม่ครบ ผลรวมจึงเทียบได้ทุกฉาก (อายุ 40 เป็นของเดิม ไม่จำเป็นแล้ว)
     ⚠️ ผลรวมทุกขั้นต้องคนละเลขกันโดยเจตนา — ขั้นที่ค่าเท่ากัน สลับกันแล้วผลไม่เปลี่ยน
        (ฉบับก่อน Support กับ Inspection ค้าง 150 เท่ากัน จึงจับการสลับคู่นั้นไม่ได้ · codex รอบสอง) */
  const a = order('SM-1', 1000, 40), done = order('SM-2', 500, 40), b = order('SM-3', 800, 40);
  const anom = order('SM-4', 1000, 40), spread = order('SM-5', 900, 40);
  await open(page, [a, done, b, anom, spread], [
    rec(a, 'winding', 300), rec(done, 'winding', 500), rec(done, 'assembly', 500), rec(done, 'support', 500),
    rec(done, 'inspection', 500), rec(done, 'shipping', 500), rec(b, 'winding', 200),
    rec(anom, 'winding', 100), rec(anom, 'shipping', 500),
    rec(spread, 'winding', 600), rec(spread, 'assembly', 400), rec(spread, 'support', 250), rec(spread, 'inspection', 80)
  ]);
  const pos = await rowPos(page);
  expect(pos.sort(), 'ทุกใบที่ยังไม่ส่งครบต้องอยู่ในรายการ ไม่งั้นผลรวมเทียบกันไม่ได้').toEqual(['SM-1', 'SM-3', 'SM-4', 'SM-5']);
  const procs = await page.evaluate(() => MAIN_PROCESSES.slice());
  const sum = Object.fromEntries(procs.map(p => [p, 0]));
  for (const po of pos) {
    await clickRow(page, po);
    await expect(page.locator('#wtLdHd .po')).toHaveText(po);
    for (const [p, v] of Object.entries(await bars(page))) sum[p] += v;
  }
  const series = await page.evaluate(() => {
    const t = todayISO(), s = wipDailySeries(t, t, '');
    return Object.fromEntries(MAIN_PROCESSES.map(p => [p, s.data[p][0]]));
  });
  expect(sum).toEqual(series);
  expect(new Set(Object.values(series)).size, 'ทุกขั้นต้องคนละเลข ไม่งั้นการสลับบางคู่หลุด').toBe(procs.length);
  expect(Object.values(series).reduce((x, v) => x + v, 0), 'ต้องมีเลขจริง ไม่ใช่ศูนย์ทั้งคู่').toBeGreaterThan(0);
});

test('ใบย้อนแย้ง — ผลรวมไม่เกินยอดสั่ง ไม่ติดลบ มีป้ายและบรรทัดส้มบนจอ · ใบปกติไม่มีทั้งสองอย่าง', async ({ page }) => {
  // สั่ง 1,000 · คีย์ winding 100 แล้วคีย์ shipping 500 — ของ 500 นั้นไม่เคยไหลผ่าน winding มาจริง
  const anom = order('AN-1', 1000, 45), ok = order('AN-2', 1000, 40);
  await open(page, [anom, ok], [rec(anom, 'winding', 100), rec(anom, 'shipping', 500), rec(ok, 'winding', 300)]);

  const b = await bars(page);
  const sum = Object.values(b).reduce((a, v) => a + v, 0);
  expect(sum, 'ผลรวมต้องไม่เกินยอดสั่ง').toBeLessThanOrEqual(1000);
  expect(Object.values(b).every(v => v >= 0)).toBe(true);
  await expect(page.locator('#wtLdHd .badge')).toHaveText('ข้อมูลย้อนแย้ง');
  const an = page.locator('#wtLdHd .ldan');
  await expect(an, 'ต้องเป็นข้อความบนจอ ไม่ใช่ title').toBeVisible();
  await expect(an).toContainText('ยอดส่งที่คีย์ไว้ 500');
  await expect(an).toContainText('ยอดดิบดูได้ที่หน้าแก้ไขรายการ');
  expect((await page.locator('#wtLdHd .eq').textContent()).replace(/\s+/g, ' ')).toMatch(/ส่งแล้ว 0\s*=\s*ค้างรวม 1,000/);

  await clickRow(page, 'AN-2');
  await expect(page.locator('#wtLdHd .badge')).toHaveCount(0);
  await expect(page.locator('#wtLdHd .ldan')).toHaveCount(0);
});

test('ใบย้อนแย้งที่ขั้นที่ครอบยอดอยู่ต้นน้ำไกล — บรรทัดส้มต้องไม่โทษ "ขั้นก่อนหน้า"', async ({ page }) => {
  /* Winding 0 · Assembly/Support/Inspection 100 · ส่ง 20 → ไหลมาถึงขั้นส่ง 0 ทั้งที่ Inspection คีย์ครบ
     ข้อความเดิม "มากกว่าที่ขั้นก่อนหน้าทำได้" จึงโทษผิดขั้น (codex ตรวจ PR #150 ข้อ 4)
     ⚠️ ส่ง 20 ต่ำกว่า Inspection 100 โดยเจตนา — ฉากที่ส่งเกิน Inspection ข้อความเดิมก็ถูกพอดี */
  const o = order('AN-9', 100, 45);
  await open(page, [o], [rec(o, 'assembly', 100), rec(o, 'support', 100), rec(o, 'inspection', 100), rec(o, 'shipping', 20)]);
  await expect(page.locator('#wtLdHd .badge')).toHaveText('ข้อมูลย้อนแย้ง');
  const an = page.locator('#wtLdHd .ldan');
  await expect(an).toBeVisible();
  await expect(an).not.toContainText('ขั้นก่อนหน้า');
  await expect(an).toContainText('ยอดส่งที่คีย์ไว้ 20');
  await expect(an).toContainText('ไหลมาถึงขั้นส่งตามสาย (0)');
  expect((await page.locator('#wtLdHd .eq').textContent()).replace(/\s+/g, ' ')).toMatch(/ส่งแล้ว 0\s*=\s*ค้างรวม 100/);
});

test('ยอดที่คีย์ลงวันหน้านับรวม — ตรงกับ "ค้างที่" บนแถวและกราฟ PO', async ({ page }) => {
  /* 🔒 ข้อตกลง 11 ธ.ค. 2569: กราฟรายใบใช้ buildCumMap ตัวเดียวกับกราฟ PO (ไม่ดูวัน)
     กราฟยอดค้างรายวันคิด "ณ สิ้นวันนั้น" จึงต่างได้ — เป็นของเดิมที่จดไว้แล้ว */
  const o = order('FU-1', 1000, 40);
  await open(page, [o], [rec(o, 'winding', 1000, isoAgo(-3))]);
  expect(await bars(page)).toEqual({ assembly: 1000 });
  await expect(page.locator('#wtLdRows .ldrow .tot').first()).toContainText('ค้างที่ Assembly');
  expect(await page.$eval('#wtPo rect[data-proc="winding"] title', e => e.textContent),
    'กราฟ PO นับ winding เสร็จแล้วเหมือนกัน').toMatch(/:\s*0\b/);
});

test('แท่งซ้ายสุดที่ไม่ใช่ 0 เป็นขั้นเดียวกับ "ค้างที่" บนแถวเสมอ', async ({ page }) => {
  const a = order('LM-1', 1000, 45), b = order('LM-2', 1000, 44), c = order('LM-3', 1000, 43), d = order('LM-4', 1000, 42);
  await open(page, [a, b, c, d], [
    rec(a, 'winding', 100), rec(a, 'shipping', 500),                       // ย้อนแย้ง
    rec(b, 'winding', 1000), rec(b, 'assembly', 1000),                      // ค้างที่ Support
    rec(c, 'winding', 1000), rec(c, 'assembly', 400),                       // ค้างที่ Assembly
    rec(d, 'winding', 1000), rec(d, 'assembly', 1000), rec(d, 'support', 1000), rec(d, 'inspection', 1000)
  ]);
  const pairs = await page.evaluate(() => [...document.querySelectorAll('#wtLdRows .ldrow')].map(row => {
    row.click();
    const rs = [...document.querySelectorAll('#wtLdSvg rect[data-proc]')]
      .sort((x, y) => +x.getAttribute('x') - +y.getAttribute('x'));
    const p = rs[0].dataset.proc;
    return [row.querySelector('.tot').textContent.split(' · ')[0], 'ค้างที่ ' + PROCESS_BY_ID[p].short];
  }));
  expect(pairs.length).toBe(4);
  for (const [onRow, onChart] of pairs) expect(onRow).toBe(onChart);
  expect(pairs.map(p => p[0])).toEqual(['ค้างที่ Winding', 'ค้างที่ Support', 'ค้างที่ Assembly', 'ค้างที่ Shipping']);
});

test('สเกลเท่ายอดสั่ง — เส้นประบนสุด ป้าย "ยอดสั่ง N" และแท่งที่ค้างครึ่งหนึ่งสูงครึ่งแกน', async ({ page }) => {
  const o = order('SK-1', 1000, 40);
  await open(page, [o], [rec(o, 'winding', 500)]);
  const m = await page.evaluate(() => {
    const svg = document.querySelector('#wtLdSvg svg');
    const lines = [...svg.querySelectorAll('line')];
    const dash = lines.filter(l => l.getAttribute('stroke-dasharray'));
    const base = Math.max(...lines.map(l => +l.getAttribute('y1')));
    const r = svg.querySelector('rect[data-proc="winding"]');
    return { nDash: dash.length, color: dash[0] && dash[0].getAttribute('stroke'),
      top: dash[0] && +dash[0].getAttribute('y1'), base, h: +r.getAttribute('height'),
      label: [...svg.querySelectorAll('text')].some(t => t.textContent === 'ยอดสั่ง 1,000') };
  });
  expect(m.nDash, 'เส้นประมีเส้นเดียว คือบนสุดของแกน').toBe(1);
  expect(m.color).toBe('#9ca3af');
  expect(m.label, 'ต้องมีป้าย "ยอดสั่ง 1,000"').toBe(true);
  expect(m.top, 'เส้นประต้องอยู่บนสุดของแกน').toBeLessThan(m.base);
  expect(m.h / (m.base - m.top), 'ค้างครึ่งยอดสั่ง แท่งต้องสูงครึ่งแกน').toBeCloseTo(0.5, 2);
});

test('ยอดสั่งอ่านเป็นเลขไม่ได้ ต้องไม่มี NaN — หัว "ยอดสั่ง —" และข้อความแทนกราฟ', async ({ page }) => {
  /* ⚠️ ใบยอดสั่ง '1,234' (สตริงมีลูกคิดจากการซิงค์) ไม่ถูกนับว่าส่งครบ (เทียบกับ NaN ได้ false เสมอ · ของเดิม)
     ตั้งแต่ 12 ธ.ค. 2569 มันจึงอยู่ในรายการ (ทุกใบที่ยังส่งไม่ครบ) และถูกเลือกได้จริง · ข้อนี้ยืนยันสองชั้น:
     1. ใบแบบนี้ไม่ทำให้ส่วนนี้มี NaN  2. ด่านในตัววาด (q ≤ 0) ทำงานจริงถ้าวันหนึ่งมีแถวแบบนี้มาถึง */
  await open(page, [order('NQ-1', '1,234', 40), order('NQ-2', 100, 35)]);
  expect(await page.locator('.ldsec').textContent()).not.toContain('NaN');

  await page.evaluate(() => wtRenderLd('', [{ o: { id: 'NQ-9|1', poNo: 'NQ-9', pn: '1', subName: 'TUE-U', orderQty: '1,234' },
    c: emptyCum(), q: 0, wip: MAIN_PROCESSES.map(() => 0), st: 'late', aging: 40, tot: 0, at: null }]));
  const hd = (await page.locator('#wtLdHd').textContent()).replace(/\s+/g, ' ');
  expect(hd).toContain('ยอดสั่ง —');
  await expect(page.locator('#wtLdSvg .ldempty')).toHaveText('ใบนี้ไม่มียอดสั่ง จึงวาดกราฟไม่ได้');
  expect(await page.locator('#wtLdSvg svg').count()).toBe(0);
  expect(await page.locator('.ldsec').textContent()).not.toMatch(/NaN|Infinity|undefined/);
});

/* ───────── การวาดใหม่ (G2) และ state (E1–E4) ───────── */

test('เลือกใบ พิมพ์ค้นหา เลื่อนกรอบแล้ว state ต้องไม่ขยับแม้แต่ตัวอักษร', async ({ page }) => {
  const os = [];
  for (let i = 0; i < 20; i++) os.push(order('ST-' + String(i).padStart(2, '0'), 100, 30 + i));
  await open(page, os);
  const before = JSON.stringify(await readSaved(page, K_STATE));

  await clickRow(page, 'ST-05');
  await page.locator('#wtLdRows .ldrow').nth(5).press('ArrowDown');
  await page.fill('#wtLdSearch', 'ST-1');
  await page.waitForTimeout(400);
  await page.evaluate(() => { document.getElementById('wtLdRows').scrollTop = 200; });
  await page.locator('.ldsec .wtexp summary').click();
  await page.waitForTimeout(300);

  expect(JSON.stringify(await readSaved(page, K_STATE)), 'ใบที่เลือก · คำค้น ต้องไม่ลง state').toBe(before);
});

function sixty() {
  const os = [];
  for (let i = 0; i < 60; i++) os.push(order('G2-' + String(i).padStart(3, '0'), 100, 30 + i));
  return os;
}

test('วาดใหม่จากรอบซิงค์ — ใบที่เลือกยังเป็นใบเดิม และ scrollTop ของกรอบไม่เปลี่ยน', async ({ page }) => {
  await open(page, sixty());
  await page.evaluate(() => { document.getElementById('wtLdRows').scrollTop = 600; });
  const pick = await page.evaluate(() => {
    const box = document.getElementById('wtLdRows'), br = box.getBoundingClientRect();
    const r = [...box.querySelectorAll('.ldrow')].find(x => x.getBoundingClientRect().top > br.top + 20);
    r.click();
    return r.querySelector('.po').textContent;
  });
  const top0 = await page.$eval('#wtLdRows', b => b.scrollTop);
  expect(top0, 'ต้องเลื่อนไปจริงก่อน ไม่งั้นข้อนี้ไม่ได้ตรวจอะไร').toBeGreaterThan(0);

  await page.evaluate(() => renderWipTrend());
  await page.waitForTimeout(100);
  expect(await selPo(page)).toEqual([pick]);
  await expect(page.locator('#wtLdHd .po')).toHaveText(pick);
  expect(await page.$eval('#wtLdRows', b => b.scrollTop), 'กรอบต้องไม่เด้งกลับขึ้นบน').toBe(top0);
});

test('โฟกัสบนแถวไม่ตกไป BODY หลังวาดใหม่ และหน้าไม่เด้ง', async ({ page }) => {
  /* 🚨 วัดสามอย่างคู่กัน — activeElement อย่างเดียวจะเขียวกับ focus() เปล่า ซึ่งเลื่อนกรอบ/หน้าไปหาแถวเอง
     และ scrollTop อย่างเดียวจะเขียวถ้ามีใครถอดการคืนโฟกัสทิ้งทั้งหมด */
  await page.setViewportSize({ width: 1024, height: 700 });
  await open(page, sixty());
  await page.locator('#wtLdRows').scrollIntoViewIfNeeded();
  await page.evaluate(() => { document.getElementById('wtLdRows').scrollTop = 900; });
  const key = await page.evaluate(() => {
    const box = document.getElementById('wtLdRows'), br = box.getBoundingClientRect();
    const r = [...box.querySelectorAll('.ldrow')].find(x => x.getBoundingClientRect().top > br.top + 20);
    r.focus({ preventScroll: true });
    return r.dataset.ldKey;
  });
  const m0 = await page.evaluate(() => [window.scrollY, document.getElementById('wtLdRows').scrollTop]);
  expect(m0[1]).toBeGreaterThan(0);

  /* 🚨 ข้อมูลต้องเปลี่ยนจน "แถวที่โฟกัสอยู่ถูกย้ายที่" — ทางเดียวที่เบราว์เซอร์ปลดโฟกัสเอง
     วาดใหม่ด้วยข้อมูลเดิม แถวไม่ถูกแตะเลย (wtLdRowsDraw ข้ามเมื่อเหมือนเดิม) ข้อนี้จึงเขียวแม้ถอดโค้ดคืนโฟกัสทิ้ง
     (codex ตรวจ PR #150 ข้อ 7) · และตั้งแต่แถวถูกแก้ในที่ (Tess #150) ข้อมูลที่เปลี่ยนเฉย ๆ ก็ไม่ทำให้โฟกัสหลุดแล้ว
     → ทำให้ใบที่โฟกัสอยู่กลายเป็นใบที่ Aging มากสุด มันจึงถูกย้ายไปบนสุดของรายการ
     ⚠️ วัดว่าเบราว์เซอร์ปลดโฟกัสจริงตอนย้าย (เรียกตัวย้ายเองโดยไม่ผ่านแอป) ไม่งั้นข้อนี้ไม่ได้ตรวจการคืนโฟกัส */
  const blurs = await page.evaluate(k => {
    // ทดลองกับแถวท้ายสุด (ไม่ใช่แถวที่จะทดสอบ) แล้วคืนที่เดิม — แถวที่ทดสอบต้องยังอยู่ที่เดิมให้แอปเป็นคนย้าย
    const box = document.getElementById('wtLdRows'), el = box.lastElementChild, nxt = el.nextSibling;
    el.focus({ preventScroll: true });
    box.insertBefore(el, box.firstChild);
    const lost = document.activeElement !== el;
    box.insertBefore(el, nxt);
    [...box.children].find(x => x.dataset.ldKey === k).focus({ preventScroll: true });
    return lost;
  }, key);
  expect(blurs, 'ย้ายแถวแล้วโฟกัสต้องหลุดจริง ไม่งั้นข้อนี้ไม่มีฟัน').toBe(true);
  expect(await page.evaluate(k => document.getElementById('wtLdRows').firstElementChild.dataset.ldKey !== k
    && document.activeElement.dataset.ldKey === k, key), 'ก่อนวาดใหม่ แถวที่โฟกัสต้องยังไม่อยู่บนสุด').toBe(true);
  await page.evaluate(() => { document.getElementById('wtLdRows').scrollTop = 900; });
  /* ⚠️ วัด "แถวบนสุดที่เห็น" ไม่ใช่ scrollTop — แถวที่ถูกย้ายขึ้นไปเหนือกรอบ ทำให้เบราว์เซอร์ขยับ scrollTop
     ตามความสูงหนึ่งแถว (scroll anchoring) เพื่อให้ของที่เห็นอยู่นิ่ง ซึ่งถูกแล้ว */
  const firstSeen = () => {
    const box = document.getElementById('wtLdRows'), bt = box.getBoundingClientRect().top;
    const f = [...box.querySelectorAll('.ldrow')].find(x => x.getBoundingClientRect().bottom > bt + 0.5);
    return [window.scrollY, f.dataset.ldKey, Math.round(f.getBoundingClientRect().top - bt)];
  };
  const m0b = await page.evaluate(firstSeen);
  await page.evaluate(k => {
    state.orders.find(o => o.id === k).orderDate = '2020-01-01';
    renderWipTrend();
  }, key);
  await expect(page.locator('#wtLdRows .ldrow').first()).toHaveAttribute('data-ld-key', key);
  const m1 = await page.evaluate(() => ({ tag: document.activeElement.className,
    key: document.activeElement.dataset ? document.activeElement.dataset.ldKey : null,
    y: window.scrollY, top: document.getElementById('wtLdRows').scrollTop }));
  expect(m1.tag, 'โฟกัสต้องยังอยู่บนแถว').toBe('ldrow');
  expect(m1.key, 'ต้องเป็นแถวเดิม').toBe(key);
  const m1b = await page.evaluate(firstSeen);
  expect(m1.y, 'หน้าต้องไม่เด้ง').toBe(m0b[0]);
  expect(m1b.slice(1), 'แถวบนสุดที่เห็นต้องอยู่ที่เดิม — focus() เปล่าจะเลื่อนกรอบไปหาแถวที่ย้ายขึ้นบนสุด').toEqual(m0b.slice(1));
});

test('แถวสูงไม่เท่าค่าเดา (ฟอนต์คนละเครื่อง) — ข้อมูลเปลี่ยนแล้ววาดใหม่ แถวบนสุดและแถวที่โฟกัสต้องอยู่ที่เดิมในกรอบ', async ({ page }) => {
  /* 🚨 Tess ตรวจ #150: บนเครื่องของเขาแถวจริงสูง 55px ขณะที่ค่าเดา (contain-intrinsic-size) คือ 34
     ของเดิมเขียนทับทั้งกรอบแล้วคืน scrollTop ดิบ → แถวใหม่ที่ยังไม่ถูกวาดหดเป็นค่าเดา กรอบชี้คนละแถว (เด้ง 8–176px)
     ⚠️ ต้องทำให้แถวสูงต่างจากค่าเดา "เอง" — บนเครื่องที่ฟอนต์ได้ 34 พอดี ข้อนี้จะเขียวทั้งที่ยังคืนแบบเดิม
     ⚠️ วัดสองจังหวะ: ทันทีหลังวาด และหลังเบราว์เซอร์วาดแถวจริงแล้ว (content-visibility ตัดสินทีละเฟรม) */
  await page.setViewportSize({ width: 1024, height: 700 });
  await open(page, sixty());
  /* แถวสูงขึ้น 8px (= ความสูงที่ Tess วัดได้ 55) และค่าเดาเล็กลง เพื่อให้แถวที่ยังไม่ถูกวาดสูงไม่เท่าของจริงแน่ ๆ
     ⚠️ ต้องเลื่อนผ่านทีละช่วงก่อน — แถวที่เคยถูกวาดจะจำความสูงจริงไว้ · ของเดิมเขียนทับทั้งกรอบ แถวพวกนี้
        จึงหดกลับเป็นค่าเดา ซึ่งเป็นกลไกที่ทำให้กรอบเด้ง (ไม่เลื่อนผ่านก่อนแล้ว ข้อนี้เขียวกับโค้ดเดิม — ลองแล้ว) */
  await page.addStyleTag({ content: '#wtLdRows .ldrow{padding-top:14px;contain-intrinsic-size:auto 20px}' });
  await page.locator('#wtLdRows').scrollIntoViewIfNeeded();
  for (const t of [0, 300, 600, 900]) {
    await page.evaluate(t => { document.getElementById('wtLdRows').scrollTop = t; }, t);
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  }
  const where = () => {
    const box = document.getElementById('wtLdRows'), bt = box.getBoundingClientRect().top;
    const rows = [...box.querySelectorAll('.ldrow')];
    const first = rows.find(x => x.getBoundingClientRect().bottom > bt + 0.5);
    const f = document.activeElement;
    return { first: first.dataset.ldKey, firstOff: first.getBoundingClientRect().top - bt,
      focus: f.dataset ? f.dataset.ldKey : null, focusOff: f.getBoundingClientRect().top - bt, y: window.scrollY };
  };
  const h = await page.evaluate(() => document.querySelector('#wtLdRows .ldrow').getBoundingClientRect().height);
  expect(h, 'แถวต้องสูงต่างจากค่าเดา (20 + ขอบ) จริง ไม่งั้นข้อนี้ไม่ได้ตรวจอะไร').toBeGreaterThan(45);
  await page.evaluate(() => {
    const box = document.getElementById('wtLdRows'), br = box.getBoundingClientRect();
    [...box.querySelectorAll('.ldrow')].find(x => x.getBoundingClientRect().top > br.top + 60).focus({ preventScroll: true });
  });
  const before = await page.evaluate(where);
  expect(before.focus).toBeTruthy();

  const now = await page.evaluate(([o, w]) => {
    state.orders.push(o);
    renderWipTrend();
    return (new Function('return (' + w + ')()'))();
  }, [order('G2-ZZZ', 100, 29), where.toString()]);
  await expect(page.locator('#wtLdRows .ldrow')).toHaveCount(61);
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  await page.waitForTimeout(150);
  const later = await page.evaluate(where);
  for (const [label, m] of [['ทันทีหลังวาด', now], ['หลังเบราว์เซอร์วาดแถวจริง', later]]) {
    expect(m.first, label + ': แถวบนสุดต้องเป็นแถวเดิม').toBe(before.first);
    expect(Math.abs(m.firstOff - before.firstOff), label + ': แถวบนสุดต้องไม่ขยับ').toBeLessThanOrEqual(1);
    expect(m.focus, label + ': โฟกัสต้องอยู่แถวเดิม').toBe(before.focus);
    expect(Math.abs(m.focusOff - before.focusOff), label + ': แถวที่โฟกัสต้องไม่ขยับ').toBeLessThanOrEqual(1);
    expect(m.y, label + ': หน้าต้องไม่เด้ง').toBe(before.y);
  }
});

test('หัวส่วนไม่พูดถึงช่อง "ล่าช้า" อีก — รายการไม่ได้ตามช่องนั้นแล้ว (12 ธ.ค. 2569)', async ({ page }) => {
  /* ประโยค "อีก N ใบในช่อง “ล่าช้า” ยังไม่ถึงกำหนดส่ง" มีไว้ตอนรายการเป็นส่วนหนึ่งของช่องนั้น
     ค้างไว้แล้วจะอ่านเป็นส่วนต่างที่ไม่มีอยู่จริง (ใบ 2 วันอยู่ในรายการแต่ไม่อยู่ในช่องล่าช้า) */
  await open(page, [order('Z0-1', 100, 30), order('Z0-2', 100, 15), order('Z0-3', 100, 2)]);
  await expect(page.locator('#wtLdCount')).toHaveText('3 ใบ · เรียงจาก Aging มากสุด');
  expect(await page.locator('.ldsec').innerText()).not.toContain('ล่าช้า”');
});

test('คำค้นยังอยู่หลังวาดใหม่ และรายการยังกรองตามคำค้น', async ({ page }) => {
  await open(page, sixty());
  await page.fill('#wtLdSearch', 'G2-05');
  await expect(page.locator('#wtLdRows .ldrow')).toHaveCount(10);
  await page.evaluate(() => renderWipTrend());
  await page.waitForTimeout(100);
  await expect(page.locator('#wtLdSearch')).toHaveValue('G2-05');
  await expect(page.locator('#wtLdRows .ldrow')).toHaveCount(10);
  await expect(page.locator('#wtLdFound')).toHaveText('พบ 10 จาก 60 ใบ');
});

test('ใบที่เลือกเพิ่งคีย์ส่งครบ — เลือกแถวแรก และขึ้น "… ไม่อยู่ในรายการแล้ว" จนกว่าจะคลิกแถวใหม่', async ({ page }) => {
  await open(page, [order('GO-1', 100, 45), order('GO-2', 100, 40)]);
  await clickRow(page, 'GO-2');
  await page.evaluate(() => {
    state.records.push({ id: 'rx', orderId: 'GO-2|' + '9000000002', process: 'shipping', qty: 100,
      date: todayISO(), note: '', voided: false });
    renderWipTrend();
  });
  expect(await rowPos(page)).toEqual(['GO-1']);
  expect(await selPo(page)).toEqual(['GO-1']);
  await expect(page.locator('#wtLdGone')).toHaveText('GO-2 ไม่อยู่ในรายการแล้ว');

  // รอบซิงค์ถัดไปต้องไม่ลบบรรทัดนี้เอง — คนอาจยังไม่ได้มองจอ
  await page.evaluate(() => renderWipTrend());
  await expect(page.locator('#wtLdGone')).toHaveText('GO-2 ไม่อยู่ในรายการแล้ว');

  await clickRow(page, 'GO-1');
  await expect(page.locator('#wtLdGone')).toHaveText('');
});

test('ไม่มีใบที่ยังส่งไม่ครบ — บรรทัดเดียว ซ่อนช่องค้นหาและกราฟ · กรองหน่วยแล้วบอกชื่อหน่วย', async ({ page }) => {
  const h = order('NO-2', 100, 40, { subName: 'TUE-H' });
  await open(page, [order('NO-1', 100, 15), h], [rec(h, 'shipping', 100)]);
  await page.selectOption('#wtSubFilter', 'TUE-H');
  await page.waitForTimeout(200);
  await expect(page.locator('#wtLdCount')).toHaveText('ไม่มีใบที่ยังส่งไม่ครบใน TUE-H');
  await expect(page.locator('#wtLdSearch')).toBeHidden();
  await expect(page.locator('#wtLdSvg')).toBeHidden();

  await page.selectOption('#wtSubFilter', '');
  await page.waitForTimeout(200);
  await expect(page.locator('#wtLdRows .ldrow')).toHaveCount(1);
  await page.evaluate(() => {
    state.records.push({ id: 'rx', orderId: 'NO-1|9000000002', process: 'shipping', qty: 100,
      date: todayISO(), note: '', voided: false });
    renderWipTrend();
  });
  await expect(page.locator('#wtLdCount')).toHaveText('ไม่มีใบที่ยังส่งไม่ครบ');
  await expect(page.locator('#wtLdSearch')).toBeHidden();
});

test('กล่องพับของส่วนล่างกางค้างไว้ แล้ววาดใหม่ต้องไม่หุบ', async ({ page }) => {
  await open(page, [order('EX-1', 100, 40)]);
  const box = page.locator('.ldsec .wtexp');
  await box.locator('summary').focus();
  await box.locator('summary').click();
  expect(await box.evaluate(el => el.open)).toBe(true);
  await page.evaluate(() => renderWipTrend());
  await page.waitForTimeout(100);
  expect(await box.evaluate(el => el.open), 'ต้องยังกางอยู่').toBe(true);
  expect(await page.evaluate(() => document.activeElement.tagName)).toBe('SUMMARY');
  await expect(box.locator('.desc')).toContainText('ยอดบนสุดของแกนคือยอดสั่งของใบนั้น');
});

test('แป้นพิมพ์ — Tab ถึงแถว Enter เลือก ลูกศรขึ้นลงย้ายแถว aria-pressed ตาม', async ({ page }) => {
  await open(page, [order('KB-1', 100, 45), order('KB-2', 100, 40), order('KB-3', 100, 35)]);
  await page.focus('#wtLdSearch');
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement.querySelector('.po').textContent)).toBe('KB-1');

  await page.keyboard.press('ArrowDown');
  expect(await selPo(page)).toEqual(['KB-2']);
  await expect(page.locator('#wtLdHd .po')).toHaveText('KB-2');
  await page.keyboard.press('ArrowDown');
  expect(await selPo(page)).toEqual(['KB-3']);
  await page.keyboard.press('ArrowDown');
  expect(await selPo(page), 'แถวสุดท้ายกดลงต่อต้องอยู่ที่เดิม').toEqual(['KB-3']);
  await page.keyboard.press('ArrowUp');
  expect(await selPo(page)).toEqual(['KB-2']);

  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Enter');
  expect(await selPo(page), 'Enter บนแถวต้องเลือกแถวนั้น').toEqual(['KB-1']);
  await expect(page.locator('#wtLdHd .po')).toHaveText('KB-1');
});

/* ───────── ผังบนจอหน้างาน ───────── */

for (const w of [819, 1024]) {
  test(`จอหน้างาน ${w} — สองคอลัมน์ กราฟเจ็ดขั้นอยู่ในกรอบ ป้ายแกนไม่ทับกัน ไม่มีแถบเลื่อนแนวนอน`, async ({ page }) => {
    // 819 = จอ 1024 ซูม 125% ที่หน้างานตั้งจริง · ฉาก 7 ขั้นแบบของจริง (ฉาก 5 ขั้นไม่พอจับ)
    await page.setViewportSize({ width: w, height: 900 });
    const o = order('LY-1', 1000, 40);
    // ทุกขั้นก่อนส่งของครบแล้ว → ช่องท้ายค้างเต็มยอดสั่ง เลขบนหัวแท่งจึงอยู่ชิดเส้นประพอดี
    await open(page, [o], ['core_grinding', 'winding', 'trimming', 'assembly', 'support', 'inspection']
      .map(p => rec(o, p, 1000)), SEVEN);
    const m = await page.evaluate(() => {
      const cols = getComputedStyle(document.getElementById('wtLdGrid')).gridTemplateColumns.split(' ').length;
      const wrap = document.querySelector('#wtLdSvg .chart-wrap'), br = wrap.getBoundingClientRect();
      const t = [...wrap.querySelectorAll('svg > text')].map(e => ({ y: +e.getAttribute('y'), r: e.getBoundingClientRect() }));
      const maxY = Math.max(...t.map(x => x.y));
      const axis = t.filter(x => x.y === maxY).sort((a, b) => a.r.left - b.r.left);
      let overlap = 0;
      for (let i = 1; i < axis.length; i++) if (axis[i].r.left < axis[i - 1].r.right - 0.5) overlap++;
      // ป้าย "ยอดสั่ง" ต้องไม่ทับเลขบนหัวแท่งตัวไหน
      const top = [...wrap.querySelectorAll('text.ldtop')][0].getBoundingClientRect();
      const vals = [...wrap.querySelectorAll('svg > text[font-size="13"]')].map(e => e.getBoundingClientRect());
      const hitTop = vals.some(v => v.left < top.right && v.right > top.left && v.top < top.bottom && v.bottom > top.top);
      return { cols, n: axis.length, overlap, scroll: wrap.scrollWidth - wrap.clientWidth, hitTop,
        inside: axis.every(x => x.r.left >= br.left - 1 && x.r.right <= br.right + 1),
        page: document.documentElement.scrollWidth - document.documentElement.clientWidth };
    });
    expect(m.cols, 'ต้องยังเป็นสองคอลัมน์').toBe(2);
    expect(m.n, 'ต้องมีป้ายครบเจ็ดขั้น').toBe(7);
    expect(m.scroll, 'กราฟต้องไม่ต้องเลื่อน').toBe(0);
    expect(m.inside).toBe(true);
    expect(m.overlap, 'ป้ายแกนต้องไม่ทับกัน').toBe(0);
    expect(m.hitTop, 'ป้าย "ยอดสั่ง" ต้องไม่ทับเลขบนหัวแท่งที่ค้างเต็มแกน').toBe(false);
    expect(m.page, 'ทั้งหน้าต้องไม่มีแถบเลื่อนแนวนอน').toBeLessThanOrEqual(0);
  });
}

test('ส่วนล่างกว้างไม่ถึง 680 — ซ้อนเป็นคอลัมน์เดียว กราฟขึ้นก่อนรายการ', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 900 });
  await open(page, [order('NR-1', 100, 40)]);
  const m = await page.evaluate(() => ({
    w: document.querySelector('.ldsec').getBoundingClientRect().width,
    cols: getComputedStyle(document.getElementById('wtLdGrid')).gridTemplateColumns.split(' ').length,
    chart: document.querySelector('.ldchart').getBoundingClientRect().top,
    list: document.querySelector('.ldlist').getBoundingClientRect().top
  }));
  expect(m.w).toBeLessThan(680);
  expect(m.cols).toBe(1);
  expect(m.chart, 'กราฟต้องขึ้นก่อนรายการ').toBeLessThan(m.list);
});

test('ชี้แท่งของกราฟรายใบแล้วป้ายขึ้นหน่วยชิ้น · แท่งไม่รับเมาส์ · <title> อยู่ครบ', async ({ page }) => {
  const o = order('TP-1', 1000, 40);
  await open(page, [o], [rec(o, 'winding', 400)]);
  const rects = page.locator('#wtLdSvg rect[data-proc]');
  expect(await rects.count()).toBe(2);
  expect(await page.locator('#wtLdSvg rect[data-proc] title').count(), '<title> ต้องอยู่ทุกแท่ง').toBe(2);
  expect(await rects.first().evaluate(el => getComputedStyle(el).pointerEvents)).toBe('none');

  const hit = page.locator('#wtLdSvg rect.wthit').first();
  await hit.hover();
  await page.waitForTimeout(150);
  await hit.hover();
  await page.waitForTimeout(150);
  await expect(page.locator('#wtTip')).toBeVisible();
  const txt = await page.locator('#wtTip').innerText();
  expect(txt).toContain('ค้างหน้า Winding/Trimming');
  expect(txt).toContain('600');
  expect(txt).toContain('ชิ้น');
  expect(txt).toContain('TP-1');
});

test('G3 — PO · P/N · Sub-Name ของใบที่ถูกเลือก และสีของขั้นเสริม แตกอะไรไม่ได้', async ({ page }) => {
  const evil = [
    { id: 'winding', label: 'Winding/Trimming' },
    { id: 'evil', label: 'ขั้นร้าย', short: 'ร้าย', color: '#111"><b data-pwned="c"></b><i x="' },
    { id: 'assembly', label: 'Assembly' },
    { id: 'support', label: 'Support' },
    { id: 'inspection', label: 'Inspection' },
    { id: 'shipping', label: 'ส่งของ (Shipping)' }
  ];
  // ⚠️ ใบร้ายต้องเป็นใบที่ถูกเลือก (เก่าสุด = แถวแรก) ไม่งั้นหัวกราฟไม่เคยวาดค่าของมัน
  const bad = order('X"><img src=x data-pwned="po">', 1000, 50,
    { pn: '<b data-pwned="pn">', subName: '<i data-pwned="sub">' });
  await open(page, [bad, order('OK-1', 100, 40)], [rec(bad, 'winding', 1000)], evil);

  expect(await selPo(page)).toEqual(['X"><img src=x data-pwned="po">']);
  expect(await page.locator('.ldsec [data-pwned]').count(), 'ส่วนล่างต้องไม่มี element ที่ถูกแทรก').toBe(0);

  // ชี้แท่งของขั้นที่ใส่สีร้าย ไม่ใช่แท่งแรก
  const hit = page.locator('#wtLdSvg rect.wthit[data-wt-name="ค้างหน้า ขั้นร้าย"]');
  await hit.hover();
  await page.waitForTimeout(150);
  await hit.hover();
  await page.waitForTimeout(150);
  await expect(page.locator('#wtTip')).toBeVisible();
  expect(await page.locator('#wtTip [data-pwned]').count(), 'ป้ายต้องไม่มี element ที่ถูกแทรก').toBe(0);

  // id มี " — คลิกและคืนโฟกัสต้องหาแถวเจอ (หาด้วย dataset ไม่ใช่ attribute selector)
  await clickRow(page, 'OK-1');
  await page.locator('#wtLdRows .ldrow').first().click();
  expect(await selPo(page)).toEqual(['X"><img src=x data-pwned="po">']);
  await page.locator('#wtLdRows .ldrow').first().focus();
  await page.evaluate(() => renderWipTrend());
  await page.waitForTimeout(100);
  expect(await page.evaluate(() => document.activeElement.dataset.ldKey)).toBe(bad.id);
  expect(await page.locator('.ldsec [data-pwned]').count()).toBe(0);
});

test('ช่องค้นหาเป็นช่องเดียวของส่วนล่าง และไม่อยู่ในกล่องกราฟ', async ({ page }) => {
  await open(page, [order('IN-1', 100, 40)]);
  expect(await page.locator('.ldsec input, .ldsec select, .ldsec textarea').count()).toBe(1);
  expect(await page.locator('.ldsec input').getAttribute('id')).toBe('wtLdSearch');
  expect(await page.locator('.ldchart input, .ldchart select, #wtLdSvg input').count()).toBe(0);
  expect(await page.locator('#wtLdSearch').getAttribute('aria-label')).toBeTruthy();
});

test('700 ใบ — วาดหน้าช้าลงไม่เกินสองเท่าเมื่อเทียบกับตอนปิดส่วนล่าง', async ({ page }) => {
  /* ⚠️ เทียบสัดส่วนในรันเดียวกัน ไม่เทียบเวลาตายตัว — เครื่อง CI ช้าเร็วไม่เท่ากัน
     ⚠️ บังคับจัดหน้าก่อนจับเวลาจบทุกรอบ — ไม่งั้นรอบที่ "ปิดส่วนล่าง" เลื่อนการจัดหน้าไปหลังนาฬิกาหยุด
        ส่วนรอบปกติถูกบังคับจัดหน้ากลางทาง (อ่านความกว้างของกล่องกราฟ) แล้วดูช้ากว่าความจริงหลายเท่า
     · รอบปกติ = รอบซิงค์ที่ข้อมูลไม่เปลี่ยน (แถวเหมือนเดิม ไม่เขียนทับ) ซึ่งเป็นรอบที่เกิดทุก 20 วิ
     · รอบเย็น = บังคับเขียนแถวใหม่ทั้ง 700 แถวทุกรอบ (ข้อมูลเปลี่ยน) ให้เพดานหลวมกว่า แต่ต้องมีเพดาน */
  test.setTimeout(90_000);
  const os = [];
  for (let i = 0; i < 700; i++) os.push(order('PF-' + String(i).padStart(4, '0'), 100, 30 + (i % 60)));
  await open(page, os);
  const m = await page.evaluate(() => {
    const lay = () => document.documentElement.offsetHeight;
    const run = () => { lay(); const t = performance.now(); renderWipTrend(); lay(); return performance.now() - t; };
    const med = a => a.sort((x, y) => x - y)[2];
    run(); run();
    const on = med([run(), run(), run(), run(), run()]);
    const cold = med([0, 0, 0, 0, 0].map(() => { wtLd.html = null; return run(); }));
    const keep = wtRenderLd;
    wtRenderLd = function(){};
    const off = med([run(), run(), run(), run(), run()]);
    wtRenderLd = keep;
    run();
    return { on, cold, off, rows: document.querySelectorAll('#wtLdRows .ldrow').length };
  });
  const msg = `ปกติ ${m.on.toFixed(1)}ms · เย็น ${m.cold.toFixed(1)}ms · ปิด ${m.off.toFixed(1)}ms`;
  expect(m.rows, 'ต้องวาดครบทุกใบจริง').toBe(700);
  expect(m.on / m.off, msg).toBeLessThan(2);
  expect(m.cold / m.off, msg).toBeLessThan(3);
});

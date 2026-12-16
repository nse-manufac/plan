// ชื่อผู้ตรวจรายวัน (ใบ 5ก · 13 ธ.ค. 2569) — ซิงค์ · state · saveDayCheck
//
// หน้าเว็บคุยกับ google-apps-script.gs ตัวจริงที่รันบนชีตปลอม (fake-gs.js) แบบเดียวกับ process-admin.spec.js
// ช่องลงชื่อบนจอยังซ่อนอยู่ (เปิดใบ 5ค) เทสจึงเรียก saveDayCheck ตรง ๆ · ใบ 5ข: ฟังก์ชันคิด id เองจาก oid|proc|date
// ชื่อ ยอด เลข PO และชื่อเครื่องทั้งหมดเป็นข้อมูลสมมติ

const { test, expect } = require('@playwright/test');
const { readSaved, waitReady } = require('./app-state');
const { loadGs } = require('./fake-gs');

const APP = '/production_plan_tracker.html';
const K_STATE = 'tue_order_tracker_v1';
const K_SYNC = 'tue_order_tracker_sync_v1';

const DAY = '2026-12-10';
const ORDER = { id: 'PO-T1|PN-T1', week: 'WK 50', poNo: 'PO-T1', pn: 'PN-T1', subName: 'TUE-U', orderQty: 1000,
  orderDate: '2026-12-01', status: 'active', importedAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z' };
const KEY = `${ORDER.id}|winding|${DAY}`;
const CHK = (over = {}) => Object.assign({ id: KEY, orderId: ORDER.id, process: 'winding', date: DAY,
  checker: 'ผู้ตรวจสมมติ', qtyAt: '120', checkedAt: '2026-12-10T08:15:30.123Z', deviceName: 'เครื่องอื่น',
  createdAt: '2026-12-10T08:15:30.123Z', updatedAt: '2026-12-10T08:15:30.123Z', voided: false }, over);

/** ส่งทุกคำขอเข้า doPost ของสคริปต์จริง · net.down = เน็ตหลุด
 *  net.hold(pred) คืนตัวปล่อย — คำขอที่ตรง pred ค้างไว้จนกว่าจะเรียกตัวปล่อย (จำลองรอบซิงค์ที่ยังไม่จบ) */
async function serve(page, gs) {
  const net = { calls: [], down: false, gates: [] };
  net.hold = pred => { let go; const p = new Promise(r => { go = r; }); const g = { pred, p, hit: false }; net.gates.push(g); return { release: go, gate: g }; };
  await page.route('**/exec', async route => {
    const raw = route.request().postData() || '{}';
    const body = JSON.parse(raw);
    net.calls.push(body);
    if (net.down) return route.abort();
    const g = net.gates.find(x => !x.hit && x.pred(body));
    if (g) { g.hit = true; await g.p; }
    const out = gs.api.doPost({ postData: { contents: raw }, parameter: {} });
    await route.fulfill({ contentType: 'application/json', body: out.body });
  });
  return net;
}

async function open(page, gs, { extra = {}, sync = true, device = 'เครื่องทดสอบ' } = {}) {
  const net = await serve(page, gs);
  await page.addInitScript(([k, sk, st, cfg]) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem(k, JSON.stringify(st));
    if (cfg) localStorage.setItem(sk, JSON.stringify(cfg));
  }, [K_STATE, K_SYNC, Object.assign({
    version: 1, deviceName: device,
    chartPref: { mode: '14', from: '', to: '', hidden: [] },
    orders: [ORDER], records: [], deliveryNotes: [], deltaWip: [], importHistory: []
  }, extra), sync ? { url: 'https://example.test/exec', token: gs.api.TOKEN, auto: true } : null]);
  await page.goto(APP);
  await waitReady(page);
  if (sync) {
    await expect.poll(() => net.calls.some(c => c.action === 'pullSettings')).toBe(true);
    await idle(page);
  }
  return net;
}

/** รอรอบซิงค์ที่กำลังวิ่งอยู่ให้จบ */
const idle = page => expect.poll(() => page.evaluate(() => !syncing && syncCfg.state !== 'busy')).toBe(true);
/** ซิงค์หนึ่งรอบแล้วรอจบ */
async function syncNow(page) {
  await idle(page);
  await page.evaluate(() => doSync());
  await idle(page);
}
const badge = page => page.locator('#syncLabel').textContent();
const localChecks = page => page.evaluate(() => JSON.parse(JSON.stringify(state.dayChecks)));

test('Apps Script รุ่นเก่าไม่รู้จัก DayChecks — Orders Records ใบส่งสินค้าซิงค์ครบ · ชื่อค้างรอส่งไม่หาย · ไม่มี error หลุด', async ({ page }) => {
  /* เมิร์จก่อน redeploy (3-grant §12.7) — จำลอง .gs รุ่นเก่าด้วยการถอด DayChecks ออกจาก ROW_TABLES ของตัวโหลด
   * pushRows/pullRows ของ DayChecks จึงตอบ "ไม่รู้จักตาราง" เหมือนของจริง */
  const gs = loadGs();
  delete gs.api.ROW_TABLES.DayChecks;
  // แถวที่เครื่องอื่นส่งขึ้นไว้แล้ว — ต้องดึงลงมาได้แม้บล็อก DayChecks ล้ม (บล็อกนั้นอยู่ก่อนการดึง Orders/Records)
  gs.api.doPushRows('Records', [{ id: 'R-OTHER', date: DAY, orderId: ORDER.id, process: 'assembly', qty: 40,
    note: '', deviceName: 'เครื่องอื่น', createdAt: '2026-12-10T01:00:00.000Z', voided: false }], 'เครื่องอื่น');
  const errs = [], warns = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('console', m => { if (m.type() === 'warning') warns.push(m.text()); });

  const rec = { id: 'R-MINE', date: DAY, orderId: ORDER.id, process: 'winding', qty: 120, note: '',
    deviceName: 'เครื่องทดสอบ', createdAt: '2026-12-10T02:00:00.000Z', voided: false };
  const dn = { id: 'DN-MINE', date: DAY, unit: 'TUE-U', orderId: ORDER.id, pn: ORDER.pn, perBox: 50, boxes: 2,
    remainder: 0, remark: '', billNo: '', deviceName: 'เครื่องทดสอบ', createdAt: '2026-12-10T03:00:00.000Z', voided: false };
  // ไม่มี _dirty เลย = ยังไม่เคยส่ง (D5) ทั้งสี่ตาราง
  await open(page, gs, { extra: { records: [rec], deliveryNotes: [dn], dayChecks: [CHK({ deviceName: 'เครื่องทดสอบ' })] } });

  const sheetIds = t => gs.api.doPullRows(t, '').rows.map(r => r.id).sort();
  expect(sheetIds('Orders'), 'ใบสั่งต้องขึ้นชีต').toEqual([ORDER.id]);
  expect(sheetIds('Records'), 'ยอดผลิตต้องขึ้นชีต').toEqual(['R-MINE', 'R-OTHER']);
  expect(sheetIds('DeliveryNotes'), 'ใบส่งสินค้าต้องขึ้นชีต').toEqual(['DN-MINE']);
  expect(gs.book.getSheetByName('DayChecks'), '.gs รุ่นเก่าไม่สร้างแผ่น DayChecks').toBeFalsy();

  const got = await page.evaluate(() => ({ recs: state.records.map(r => r.id).sort(), st: syncCfg.state,
    dirty: [state.orders, state.records, state.deliveryNotes].flat().filter(x => x._dirty).length }));
  expect(got.recs, 'ยอดของเครื่องอื่นต้องถูกดึงลงมา').toEqual(['R-MINE', 'R-OTHER']);
  expect(got.dirty, 'ตารางอื่นต้องส่งครบ ไม่ค้าง').toBe(0);
  expect(got.st, 'รอบซิงค์ต้องจบแบบสำเร็จ ไม่ใช่ error').toBe('ok');
  const chk = await localChecks(page);
  expect(chk.length).toBe(1);
  expect(chk[0]._dirty, 'ชื่อที่ส่งไม่ได้ต้องค้างรอส่ง').toBe(true);
  expect(chk[0].checker, 'ชื่อต้องไม่หาย').toBe('ผู้ตรวจสมมติ');
  expect(await badge(page), 'ป้ายต้องบอกว่ายังมีของรอส่ง').toBe('รอส่ง 1');
  expect(warns.some(w => w.includes('ชื่อผู้ตรวจ')), 'ต้องเตือนใน console ว่าซิงค์ชื่อผู้ตรวจไม่สำเร็จ').toBe(true);

  // ซิงค์ซ้ำอีกรอบก็ยังเหมือนเดิม — ไม่มีอะไรหาย ไม่มี error หลุด
  await syncNow(page);
  expect((await localChecks(page))[0]._dirty).toBe(true);
  expect(await badge(page)).toBe('รอส่ง 1');
  expect(errs, 'ต้องไม่มี error หลุดออกมา').toEqual([]);
});

test('ข้อมูลเก่าที่ไม่มี dayChecks เปิดได้ได้รายการว่าง · แถวที่ไม่มี _dirty ถือว่ายังไม่ส่ง', async ({ page, browser }) => {
  const gs = loadGs();
  // ข้อมูลรุ่นก่อน 5ก — ไม่มีคีย์ dayChecks เลย (E2)
  await open(page, gs, { sync: false });
  expect(await page.evaluate(() => Array.isArray(state.dayChecks) && state.dayChecks.length)).toBe(0);
  expect((await readSaved(page, K_STATE)) && true).toBe(true);

  // แถวที่ไม่มี _dirty (เคยเก็บไว้ก่อนเชื่อมชีต) ต้องถูกมาร์คว่ายังไม่ส่ง (D5) · date ที่เพี้ยนถูกซ่อม
  const ctx = await browser.newContext();
  const p2 = await ctx.newPage();
  await open(p2, gs, { sync: false, extra: { dayChecks: [CHK({ date: '2026-12-10T00:00:00.000Z' })] } });
  const c = (await localChecks(p2))[0];
  expect(c._dirty, 'แถวที่ไม่มี _dirty ต้องถือว่ายังไม่ส่ง').toBe(true);
  expect(c.date, 'date ต้องถูกซ่อมเป็นวันล้วน').toBe(DAY);
  expect(c.id, 'id ต้องไม่ถูกแตะ — กล่องหาด้วย id เท่านั้น').toBe(KEY);
  expect(c.checkedAt, 'checkedAt ต้องไม่ถูกตัดเป็นวัน').toBe('2026-12-10T08:15:30.123Z');
  await ctx.close();
});

test('ชื่อที่ยังไม่ส่งนับในป้ายรอส่ง · ส่งแล้วอีกเครื่องดึงลงมาได้ · checkedAt ไม่ถูกตัดเป็นวัน', async ({ page, browser }) => {
  const gs = loadGs();
  await open(page, gs);
  expect(await badge(page)).toBe('ซิงค์แล้ว');

  // กันรอบซิงค์ไว้ก่อน เพื่อดูป้ายระหว่างที่ชื่อยังไม่ได้ส่ง
  await page.evaluate(([oid, d]) => { syncing = true; saveDayCheck(oid, 'winding', d, 'ผู้ตรวจสมมติ', '1,250'); },
    [ORDER.id, DAY]);
  expect(await badge(page), 'ชื่อที่ยังไม่ส่งต้องนับในป้าย').toBe('รอส่ง 1');
  const mine = (await localChecks(page))[0];
  expect(mine.checkedAt, 'checkedAt ต้องเป็นเวลาเต็ม').toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/);

  await page.evaluate(() => { syncing = false; });
  await syncNow(page);
  expect(await badge(page)).toBe('ซิงค์แล้ว');
  expect((await localChecks(page))[0]._dirty).toBe(false);

  // อีกเครื่องเปิดมาแบบว่างเปล่า — ต้องได้ชื่อพร้อมทุกช่อง
  const ctx = await browser.newContext();
  const p2 = await ctx.newPage();
  await open(p2, gs, { device: 'เครื่องที่สอง' });
  const other = await localChecks(p2);
  expect(other.length).toBe(1);
  expect([other[0].id, other[0].checker, other[0].qtyAt, other[0].date, other[0].deviceName])
    .toEqual([KEY, 'ผู้ตรวจสมมติ', '1,250', DAY, 'เครื่องทดสอบ']);
  expect(other[0].checkedAt, 'checkedAt ต้องมาครบ ไม่ถูกตัดเป็นวัน').toBe(mine.checkedAt);
  expect(other[0]._dirty).toBe(false);
  await ctx.close();
});

test('ชื่อที่เครื่องนี้ยังไม่ส่งไม่ถูกทับด้วยของจากชีต · ดึงข้อมูลใหม่ทั้งหมดทับได้เมื่อส่งแล้ว', async ({ page }) => {
  const gs = loadGs();
  gs.api.doPushRows('DayChecks', [CHK({ checker: 'ผู้ตรวจเครื่องอื่น' })], 'เครื่องอื่น');
  const net = await open(page, gs);
  expect((await localChecks(page))[0].checker).toBe('ผู้ตรวจเครื่องอื่น');

  // รอบซิงค์ค้างอยู่ตรงการดึง DayChecks · ระหว่างนั้นคนที่เครื่องนี้ลงชื่อ (D3: ของที่ยังไม่ส่งห้ามถูกทับ)
  const { release, gate } = net.hold(b => b.action === 'pullRows' && b.table === 'DayChecks');
  const run = page.evaluate(() => doSync());
  await expect.poll(() => gate.hit).toBe(true);
  await page.evaluate(([oid, d]) => saveDayCheck(oid, 'winding', d, 'ผู้ตรวจเครื่องนี้', '120'), [ORDER.id, DAY]);
  // แล้วเครื่องอื่นแก้ชื่อบนชีต "หลัง" การลงชื่อนั้น — updatedAt บนชีตใหม่กว่าของเครื่องนี้จริง
  // ⚠️ ต้องเกิดหลัง saveDayCheck ไม่งั้นแถวของเครื่องนี้ใหม่กว่าอยู่แล้ว การเทียบเวลาก็กันไว้เอง
  //    แล้วข้อนี้เขียวทั้งที่ถอดด่าน _dirty ออก (ลองแล้ว)
  await page.waitForTimeout(5);
  gs.api.doPushRows('DayChecks', [CHK({ checker: 'เครื่องอื่นแก้ทีหลัง' })], 'เครื่องอื่น');
  expect(gs.api.doPullRows('DayChecks', '').rows[0].updatedAt > (await localChecks(page))[0].updatedAt,
    'ฉากต้องให้ของบนชีตใหม่กว่าของเครื่องนี้').toBe(true);
  release();
  await run;
  await idle(page);
  let c = (await localChecks(page))[0];
  expect(c.checker, 'ชื่อที่ยังไม่ส่งถูกของจากชีตทับ').toBe('ผู้ตรวจเครื่องนี้');
  expect(c._dirty).toBe(true);

  await syncNow(page);
  expect(gs.api.doPullRows('DayChecks', '').rows[0].checker, 'รอบถัดไปต้องส่งขึ้นชีต').toBe('ผู้ตรวจเครื่องนี้');

  // ค่าในเครื่องเพี้ยนหลังส่งแล้ว (updatedAt ล้ำหน้า) — ซิงค์ปกติไม่ซ่อม · ปุ่มดึงข้อมูลใหม่ทั้งหมดต้องซ่อมได้
  await page.evaluate(() => { const d = state.dayChecks[0]; d.checker = 'ค่าเพี้ยน'; d.updatedAt = '2099-01-01T00:00:00.000Z'; });
  page.on('dialog', d => d.accept());
  await page.evaluate(() => gsResetPullClock());
  await idle(page);
  c = (await localChecks(page))[0];
  expect(c.checker, 'ดึงข้อมูลใหม่ทั้งหมดต้องทับแถวที่ส่งแล้ว').toBe('ผู้ตรวจเครื่องนี้');
  expect(c._dirty).toBe(false);
});

test('saveDayCheck พิมพ์ทับแถวเดิม — id createdAt คง · ไม่ splice · ไม่เรียก renderAll · ไม่เก็บชื่อเดิม', async ({ page }) => {
  const gs = loadGs();
  // แถวเดิมถูกยกเลิกไว้ (voided) — ลงใหม่ต้องตั้งกลับเป็น false
  const old = CHK({ checker: 'ชื่อเดิมสมมติ', qtyAt: '100', voided: true, _dirty: false });
  const other = CHK({ id: `${ORDER.id}|assembly|${DAY}`, process: 'assembly', checker: 'อีกกล่อง', _dirty: false });
  await open(page, gs, { sync: false, device: 'เครื่องหน้างาน', extra: { dayChecks: [old, other] } });

  const got = await page.evaluate(([oid, d]) => {
    const arr = state.dayChecks, row = arr[0];
    let renders = 0;
    const orig = renderAll;
    renderAll = function () { renders++; return orig.apply(this, arguments); };
    try { saveDayCheck(oid, 'winding', d, 'ชื่อใหม่สมมติ', '125'); } finally { renderAll = orig; }
    return { sameArr: arr === state.dayChecks, sameRow: row === state.dayChecks[0], renders,
      list: JSON.parse(JSON.stringify(state.dayChecks)) };
  }, [ORDER.id, DAY]);
  expect(got.renders, 'ห้ามเรียก renderAll — จอแก้เฉพาะกล่องเอง').toBe(0);
  expect(got.sameArr && got.sameRow, 'ต้องแก้แถวเดิมในที่ ห้าม splice/สร้างใหม่ (B1)').toBe(true);
  expect(got.list.length, 'ต้องไม่มีแถวเพิ่มหรือหาย').toBe(2);
  const r = got.list[0];
  expect([r.id, r.createdAt, r.orderId, r.process, r.date], 'id createdAt และกุญแจต้องคงเดิม (B4)')
    .toEqual([old.id, old.createdAt, old.orderId, old.process, old.date]);
  expect([r.checker, r.qtyAt, r.deviceName, r.voided, r._dirty])
    .toEqual(['ชื่อใหม่สมมติ', '125', 'เครื่องหน้างาน', false, true]);
  expect(r.checkedAt > old.checkedAt && r.updatedAt > old.updatedAt, 'checkedAt/updatedAt ต้องเป็นเวลาใหม่').toBe(true);
  expect(JSON.stringify(got.list), 'ต้องไม่เก็บชื่อเดิมไว้ที่ไหน (3ก)').not.toContain('ชื่อเดิมสมมติ');
  expect(got.list[1], 'กล่องอื่นต้องไม่ถูกแตะ').toEqual(JSON.parse(JSON.stringify(other)));

  // กล่องใหม่ = แถวใหม่ต่อท้าย · ต้องถูกบันทึกลงเครื่องจริง
  const key2 = `${ORDER.id}|inspection|${DAY}`;
  await page.evaluate(([oid, d]) => saveDayCheck(oid, 'inspection', d, 'ผู้ตรวจสมมติ', ''), [ORDER.id, DAY]);
  const saved = JSON.parse(await readSaved(page, K_STATE, { raw: true })).dayChecks;
  expect(saved.map(x => x.id)).toEqual([KEY, other.id, key2]);
  const n = saved[2];
  expect([n.orderId, n.process, n.date, n.checker, n.qtyAt, n.voided, n._dirty])
    .toEqual([ORDER.id, 'inspection', DAY, 'ผู้ตรวจสมมติ', '', false, true]);
  expect(n.createdAt, 'แถวใหม่ต้องมี createdAt').toBe(n.updatedAt);
});

test('ด่านอยู่ใน saveDayCheck เอง (Tess #163 · #164) — id คิดจาก oid|proc|date · ชื่อยุบเว้นวรรค · ว่างและยาวเกิน 40 ไม่เขียน · qtyAt date เป็นข้อความ', async ({ page }) => {
  const gs = loadGs();
  await open(page, gs, { sync: false });
  const got = await page.evaluate(([oid, d]) => {
    const out = [];
    out.push(saveDayCheck(oid, 'winding', d, '   ', '120'));          // ว่าง
    out.push(saveDayCheck(oid, 'winding', d, null, '120'));
    out.push(state.dayChecks.length);
    out.push(saveDayCheck(oid, 'winding', d, '  ผู้ตรวจ \n\t  สมมติ  ', 120));
    out.push(saveDayCheck(oid, 'trim', 'abc', 'ก'.repeat(41), null));   // ยาวเกิน — ตีกลับ ไม่ตัดเงียบ (Tess #164)
    out.push(saveDayCheck(oid, 'trim', 'abc', ' ' + 'ก'.repeat(40) + ' ', null));   // กล่องวันที่ผิดใช้วันที่ดิบ
    out.push(saveDayCheck(oid, 'trim', 20261210, 'ผู้ตรวจสมมติ', '5'));   // date ที่เป็นตัวเลขเก็บเป็นข้อความ
    return { out, rows: JSON.parse(JSON.stringify(state.dayChecks)) };
  }, [ORDER.id, DAY]);
  expect(got.out.slice(0, 3)).toEqual([{ ok: false, why: 'noName' }, { ok: false, why: 'noName' }, 0]);
  expect(got.out.slice(3)).toEqual([{ ok: true }, { ok: false, why: 'nameLong' }, { ok: true }, { ok: true }]);
  expect(got.rows.map(r => [r.id, r.checker, r.qtyAt, typeof r.qtyAt])).toEqual([
    [KEY, 'ผู้ตรวจ สมมติ', '120', 'string'],
    [`${ORDER.id}|trim|abc`, 'ก'.repeat(40), '', 'string'],
    [`${ORDER.id}|trim|20261210`, 'ผู้ตรวจสมมติ', '5', 'string']
  ]);
  expect(got.rows[2].date).toBe('20261210');
  expect(await badge(page)).toBe('ยังไม่เชื่อมต่อ');
});

test('ชื่อจากเครื่องอื่นอย่างเดียวที่ดึงลงมา ทำให้การ์ดในแท็บสถานะวาดใหม่ (rc ใน pulledCount)', async ({ page }) => {
  const gs = loadGs();
  const r = { id: 'r-demo-1', date: DAY, orderId: ORDER.id, process: 'winding', qty: 120, note: '', deviceName: 'เครื่องทดสอบ',
    createdAt: '2026-12-10T00:00:00.000Z', updatedAt: '2026-12-10T00:00:00.000Z', voided: false, _dirty: false };
  await open(page, gs, { extra: { records: [r] } });
  await page.click('.tab-btn[data-tab="status"]');
  const box = page.locator(`#srList .sr-d[data-d="${DAY}"]`);
  await expect(box).toHaveCount(1);
  expect(await box.locator('.sr-ft').count()).toBe(0);
  // ฉากต้องมีแค่ชื่อที่ดึงลงมา — ตารางอื่นไม่มีอะไรใหม่ให้ renderAll ถูกเรียกแทน
  gs.api.doPushRows('DayChecks', [CHK({ checkedAt: new Date().toISOString(), updatedAt: new Date().toISOString() })], 'เครื่องอื่น');
  await syncNow(page);
  await expect(box.locator('.sr-ft.ok')).toHaveText('✓ ผู้ตรวจสมมติ');
});

test('72 — ลงชื่อจากจอแล้วป้ายขึ้นรอส่ง 1 · ยอด "1,250" ไปถึงชีตเป็นข้อความเดิม · ซิงค์แล้วอีกหน้าเห็นชื่อบนกล่อง', async ({ page, browser }) => {
  const gs = loadGs();
  const r = { id: 'r-demo-1', date: DAY, orderId: ORDER.id, process: 'winding', qty: '1,250', note: '', deviceName: 'เครื่องทดสอบ',
    createdAt: '2026-12-10T00:00:00.000Z', updatedAt: '2026-12-10T00:00:00.000Z', voided: false };
  await open(page, gs, { extra: { records: [r] } });
  await page.click('.tab-btn[data-tab="status"]');
  await page.click('#srStatus button[data-st="all"]');   // ยอด "1,250" อ่านไม่ได้ → ใบอยู่กลุ่มยังไม่เริ่ม
  await page.evaluate(() => { syncing = true; });   // กันรอบซิงค์ไว้ดูป้าย
  await page.locator(`#srList .sr-d[data-d="${DAY}"]`).click();
  await page.keyboard.type('ผู้ตรวจสมมติ');
  await page.keyboard.press('Enter');
  expect(await badge(page)).toBe('รอส่ง 1');
  await page.evaluate(() => { syncing = false; });
  await syncNow(page);
  const row = gs.api.doPullRows('DayChecks', '').rows[0];
  expect([row.id, row.checker, row.qtyAt, typeof row.qtyAt]).toEqual([KEY, 'ผู้ตรวจสมมติ', '1,250', 'string']);
  const ctx = await browser.newContext();
  const p2 = await ctx.newPage();
  await open(p2, gs, { device: 'เครื่องที่สอง', extra: { records: [r] } });
  await p2.click('.tab-btn[data-tab="status"]');
  await p2.click('#srStatus button[data-st="all"]');
  await expect(p2.locator(`#srList .sr-d[data-d="${DAY}"] .sr-ft.ok`)).toHaveText('✓ ผู้ตรวจสมมติ');
  await ctx.close();
});

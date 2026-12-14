// เทสสคริปต์ฝั่ง Google Sheets — โหลด google-apps-script.gs มารันจริงบนชีตปลอม
//
// ── ทำไมต้องมี ────────────────────────────────────────────────────
// โค้ดฝั่งนั้นอยู่บนเครื่องของ Google แก้แล้วต้องกดดีพลอยถึงจะเห็นผล
// ถ้ารอเจอบั๊กตอนใช้จริง แปลว่าเจอตอนข้อมูลของพนักงานหายไปแล้ว
// ก่อนหน้านี้ทั้งไฟล์นั้นมีแต่ sync-contract.spec.js ที่อ่านซอร์สมาเทียบชื่อคอลัมน์
// ซึ่งจับได้แค่ "ชื่อไม่ตรง" จับ "พฤติกรรมผิด" ไม่ได้เลย
//
// เขียนเป็นไฟล์ของ Playwright เพราะ CI รัน `npx playwright test` อย่างเดียว
// เทสที่ CI ไม่ได้รันคือเทสที่ไม่มีอยู่จริง · ข้อพวกนี้ไม่ต้องใช้เบราว์เซอร์

const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

// ชีตปลอมกับตัวโหลดสคริปต์อยู่ใน fake-gs.js — process-admin.spec.js ใช้ตัวเดียวกันตอบหน้าเว็บ
const { loadGs } = require('./fake-gs');
// ซอร์สของแอปต้องอ่านผ่านตัวช่วย — เห็นทุกไฟล์ที่หน้าโหลด ไม่ใช่แค่ HTML (CLAUDE.md §3.1 ข้อ 7)
const { appSource } = require('./app-source');

const ORDER = (id, updatedAt) => ({ id, week: 'W36', poNo: 'PO-' + id, pn: 'PN-' + id,
  subName: 'TUE-U', orderQty: 100, orderDate: '2026-09-01', status: 'active',
  importedAt: updatedAt, updatedAt });

/* ── ตัวแก้มือ Wip bal. ของ Delta — คอลัมน์ใหม่ต้องต่อท้ายชีตเดิมโดยไม่ทำข้อมูลเดิมเหลื่อม ────────
 *
 * เจ้าของสั่ง 15 ก.ย. 2026 · ชีต DeltaWip ของจริงมีข้อมูลอยู่แล้วด้วยหัวตาราง 9 คอลัมน์
 * doPushRows เขียนแถวตามตำแหน่ง ส่วน sheetOf เติมหัวที่ขาดต่อท้าย — ถ้าวันหนึ่งมีคนแทรกคอลัมน์
 * ไว้กลางรายการ ทุกแถวที่เขียนใหม่จะเหลื่อมคอลัมน์โดยไม่มี error · เลขในเทสเป็นเลขสมมติ */
const OLD_DELTAWIP_HEAD = ['id','orderId','week','wip','fileName','deviceName','createdAt','updatedAt','voided'];

test('DeltaWip — ชีตเดิม 9 คอลัมน์ได้หัวของตัวแก้มือต่อท้าย และข้อมูลเดิมไม่เหลื่อม', async () => {
  const { api, book } = loadGs();
  const sheet = book.insertSheet('DeltaWip');
  sheet.rows[0] = OLD_DELTAWIP_HEAD.slice();
  sheet.rows[1] = ['DW1', 'PO-1|PN-1', '36', 500, 'c.xlsx', 'A',
                   '2026-09-01T00:00:00.000Z', '2026-09-01T00:00:00.000Z', 'FALSE'];

  const res = api.doPushRows('DeltaWip', [{
    id: 'DW2', orderId: 'PO-2|PN-2', week: '36', wip: 800, fileName: 'c.xlsx', deviceName: 'B',
    createdAt: '2026-09-02T00:00:00.000Z', updatedAt: '2026-09-02T00:00:00.000Z', voided: false,
    wipOverride: 650, overrideNote: 'เทียบใบส่งของแล้ว Delta นับขาดหนึ่งรอบ', overrideBy: 'หัวหน้าทดสอบ',
    overrideAt: '2026-09-03T01:02:03.000Z'
  }], 'B');
  expect(res.ok, res.error).toBe(true);

  expect(sheet.rows[0], 'หัวของตัวแก้มือต้องต่อท้ายหัวเดิม ไม่แทรกกลาง')
    .toEqual([...OLD_DELTAWIP_HEAD, 'wipOverride', 'overrideNote', 'overrideBy', 'overrideAt']);
  expect(sheet.rows[1].slice(0, 4), 'แถวเดิมต้องไม่ถูกแตะ').toEqual(['DW1', 'PO-1|PN-1', '36', 500]);

  const rows = api.doPullRows('DeltaWip', '').rows;
  const old = rows.find(r => r.id === 'DW1');
  const neu = rows.find(r => r.id === 'DW2');
  expect(old.wip, 'ยอดของแถวเดิมต้องอยู่ช่องเดิม').toBe(500);
  expect(old.wipOverride, 'แถวเดิมไม่มีการแก้มือ ต้องว่าง ไม่ใช่ 0').toBe('');
  expect(neu.wip, 'ยอดจากไฟล์ของ Delta ต้องไม่ถูกทับด้วยยอดที่แก้').toBe(800);
  expect(neu.wipOverride).toBe(650);
  expect(neu.overrideNote).toBe('เทียบใบส่งของแล้ว Delta นับขาดหนึ่งรอบ');
  expect(neu.overrideBy).toBe('หัวหน้าทดสอบ');
  expect(neu.overrideAt).toBe('2026-09-03T01:02:03.000Z');
});

test('DeltaWip — เครื่องแอปรุ่นเก่าส่งแถวเดิมขึ้นมา ยอดที่แก้มือไว้ต้องไม่ถูกล้าง', async () => {
  // แอปรุ่นเก่าไม่รู้จักคอลัมน์ตัวแก้มือ cleanForPush จึงไม่ส่งช่องพวกนี้ (ไม่ใช่ส่งค่าว่าง)
  const { api } = loadGs();
  const base = { id: 'DW1', orderId: 'PO-1|PN-1', week: '36', wip: 500, fileName: 'c.xlsx', deviceName: 'A',
    createdAt: '2026-09-01T00:00:00.000Z', voided: false };
  api.doPushRows('DeltaWip', [Object.assign({}, base, { wipOverride: 450, overrideNote: 'ทดสอบ',
    overrideBy: 'หัวหน้าทดสอบ', overrideAt: '2026-09-03T01:02:03.000Z' })], 'A');

  api.doPushRows('DeltaWip', [Object.assign({}, base, { wip: 520, fileName: 'c2.xlsx' })], 'OLD');   // รุ่นเก่า

  const row = api.doPullRows('DeltaWip', '').rows[0];
  expect(row.wip, 'ยอดจากไฟล์อัปเดตตามปกติ').toBe(520);
  expect(row.wipOverride, 'ยอดที่แก้มือต้องยังอยู่').toBe(450);
  expect(row.overrideBy).toBe('หัวหน้าทดสอบ');
  expect(row.overrideNote).toBe('ทดสอบ');
  expect(row.overrideAt).toBe('2026-09-03T01:02:03.000Z');
});

test('DeltaWip — แอปรุ่นใหม่ส่งช่องตัวแก้มือเป็นค่าว่างมาตรง ๆ ต้องล้างได้ (ยกเลิกการแก้)', async () => {
  const { api } = loadGs();
  const base = { id: 'DW1', orderId: 'PO-1|PN-1', week: '36', wip: 500, voided: false,
    createdAt: '2026-09-01T00:00:00.000Z' };
  api.doPushRows('DeltaWip', [Object.assign({}, base, { wipOverride: 450, overrideNote: 'ทดสอบ',
    overrideBy: 'หัวหน้าทดสอบ', overrideAt: '2026-09-03T01:02:03.000Z' })], 'A');
  api.doPushRows('DeltaWip', [Object.assign({}, base, { wipOverride: null, overrideNote: '',
    overrideBy: '', overrideAt: '' })], 'A');

  const row = api.doPullRows('DeltaWip', '').rows[0];
  expect(row.wipOverride, 'ยกเลิกแล้วต้องว่าง').toBe('');
  expect(row.overrideBy).toBe('');
});

test('DeltaWip — เวลาที่แก้มือที่ชีตแปลงเป็นวันที่ ต้องกลับมาเป็น ISO', async () => {
  const { api, book } = loadGs();
  api.doPushRows('DeltaWip', [{ id: 'DW1', orderId: 'PO-1|PN-1', week: '36', wip: 500, voided: false,
    createdAt: '2026-09-01T00:00:00.000Z', wipOverride: 450, overrideNote: 'ทดสอบ', overrideBy: 'ทดสอบ',
    overrideAt: '2026-09-03T01:02:03.000Z' }], 'A');
  const sheet = book.getSheetByName('DeltaWip');
  const col = sheet.rows[0].indexOf('overrideAt');
  sheet.rows[1][col] = new Date('2026-09-03T01:02:03.000Z');     // จำลอง Sheets แปลงชนิดเอง
  const row = api.doPullRows('DeltaWip', '').rows[0];
  expect(row.overrideAt, 'ต้องได้สตริง ISO ไม่ใช่ Date object').toBe('2026-09-03T01:02:03.000Z');
});

/* ── ช่องโหว่เวลา — ข้อที่ทำให้ข้อมูลหายจากเครื่องหนึ่งถาวร ────────────
 *
 * เหตุการณ์จริงที่กันอยู่:
 *   เครื่อง A กด push 300 ใบ — doPushRows ประทับ stamp ตอนเริ่ม
 *   แล้วเขียนทีละแถวซึ่งกินเวลาหลายวินาที
 *   เครื่อง B ซิงค์อัตโนมัติทุก 20 วินาที ดึงระหว่างนั้นพอดี ได้ไปครึ่งเดียว
 *   ถ้า pull ประทับเวลา "ตอนอ่านเสร็จ" B จะได้เวลาที่ใหม่กว่าแถวที่ A ยังเขียนไม่ถึง
 *   B เก็บเวลานั้นเป็น lastPull รอบหน้า -> แถวที่เหลือของ A เก่ากว่า since ตลอดไป
 *   = B ไม่ได้รับใบพวกนั้นอีกเลย จนกว่าจะมีคนไปแก้มัน */
test('pull ต้องไม่ประทับเวลาที่ใหม่กว่าของที่มันเห็น', async () => {
  let tick = 0;
  const stamp = n => '2026-09-06T00:00:' + String(n).padStart(2, '0') + '.000Z';
  class FakeDate {
    constructor() { this.n = ++tick; }
    toISOString() { return stamp(this.n); }
  }
  const { api, book } = loadGs({ Date: FakeDate });
  api.doPushRows('Orders', [ORDER('O1', '2026-09-01T00:00:00.000Z')], 'A');

  // ให้ทุกการอ่านชีตเดินนาฬิกา = การอ่านกินเวลาเหมือนของจริง
  for (const sh of book.sheets.values()) sh.onRead = () => { tick++; };

  const before = tick;
  const got = api.doPullRows('Orders', '');
  expect(got.rows.length, 'ต้องได้แถวที่มีอยู่').toBe(1);
  expect(got.serverTime <= stamp(before + 1),
    `serverTime ต้องไม่ใหม่กว่าเวลาตอนเริ่มดึง — ได้ ${got.serverTime} แต่เริ่มดึงตอน ${stamp(before + 1)}`)
    .toBe(true);
});

test('pull ต้องจับล็อกตัวเดียวกับ push และบอกเมื่อไม่ว่าง', async () => {
  const free = loadGs();
  const taken0 = free.locks.taken;
  free.api.doPullRows('Orders', '');
  expect(free.locks.taken, 'pull ต้องจับล็อกด้วย ไม่งั้นอ่านเจอชีตที่ push เขียนไปครึ่งเดียว')
    .toBeGreaterThan(taken0);

  const busy = loadGs({ lockFree: false });
  const r = busy.api.doPullRows('Orders', '');
  expect(r.ok, 'ล็อกไม่ว่างต้องไม่คืนข้อมูลครึ่ง ๆ กลาง ๆ').toBe(false);
});

/* ⚠️ แถวที่ประทับเวลาชนกับ serverTime ของรอบก่อนพอดี ต้องถูกส่งซ้ำ ไม่ใช่ถูกข้าม
 *    ของเดิมใช้ ">" แถวที่ชนพอดีจึงหายตลอดกาล · ส่งซ้ำเสียแค่แบนด์วิดท์ */
test('แถวที่เวลาชนกับ since พอดี ต้องยังถูกส่งมา ไม่ใช่หายไปเลย', async () => {
  const { api } = loadGs();
  const T = '2026-09-06T05:00:00.000Z';
  api.doPushRows('Orders', [ORDER('O1', T)], 'A');
  const written = api.doPullRows('Orders', '').rows[0].updatedAt;

  const got = api.doPullRows('Orders', written);
  expect(got.rows.map(r => r.id), 'แถวที่เวลาเท่ากับ since เป๊ะ ต้องยังถูกส่งมา').toContain('O1');

  expect(api.doPullRows('Orders', '2099-01-01T00:00:00.000Z').rows.length,
    'แต่เวลาที่ไกลกว่านั้นต้องได้ศูนย์แถว ไม่ใช่ส่งทั้งตารางทุกครั้ง').toBe(0);
});

/* ── นาฬิกา "ดึงมาถึงไหนแล้ว" ต้องถูกล้างครบทุกตัว และล้างที่เดียว ──────
 *
 * เคยเขียนรายชื่อนาฬิกาซ้ำสามที่ (ปุ่มกู้ · ปุ่มลบข้อมูลทั้งหมด · defaultSyncCfg)
 * พอเพิ่มตาราง DeliveryNotes กับ DeltaWip เข้ามา เติมไม่ครบทั้งสามที่:
 *   - ปุ่มกู้ล้างแค่ 2 ใน 4  -> ทางกู้ทางเดียวกู้ได้ครึ่งเดียว
 *   - ปุ่มลบข้อมูลทั้งหมดล้างแค่ 2 ใน 4 ทั้งที่ defaultState() ล้างทุกตาราง
 *     -> ใบส่งสินค้ากับยอดของ Delta หายถาวรจากเครื่องนั้น ทั้งที่เซิร์ฟเวอร์ยังมีครบ
 *   - defaultSyncCfg ไม่ประกาศ lastPullDeltaWip เลย
 *
 * เทสสองข้อนี้จึงคุมสองเรื่อง: ล้าง "ครบ" และล้าง "ที่เดียว"
 * ข้อหลังสำคัญกว่า เพราะมันกันการเกิดซ้ำครั้งที่สี่ ไม่ใช่แค่ปะครั้งนี้ */
test('นาฬิกาซิงค์ต้องถูกประกาศครบ และล้างครบทุกตัว', async () => {
  const APP = appSource();

  /* รายชื่อที่ถือว่าเป็นความจริง คือ "นาฬิกาที่ doSync ใช้จริง" ไม่ใช่ที่ประกาศไว้
   * เพราะของที่ "ใช้แต่ไม่ได้ประกาศ" คือบั๊กชนิดที่เทสข้อนี้ต้องจับ */
  /* ⚠️ คลาสตัวอักษรต้องรับ ; และช่องว่างด้วย · ของเดิมรับแค่ [=)},]
   *    ถ้าวันหน้ามีคนเขียน `const s = syncCfg.lastPullX;` เทสจะมองไม่เห็นชื่อนั้น
   *    แล้วบั๊กแบบ #70 (นาฬิกาที่ใช้แต่ไม่ได้ประกาศ) จะหลุดได้อีก (ผู้ตรวจทักไว้ใน #71) */
  const used = [...new Set([...APP.matchAll(/syncCfg\.lastPull([A-Za-z]+)\s*[=)},;\s]/g)]
    .map(m => m[1]))].sort();
  expect(used.length, 'ต้องหานาฬิกาที่ doSync ใช้เจอ').toBeGreaterThan(0);

  const dflt = /function defaultSyncCfg\(\)\{([\s\S]*?)\n\}/.exec(APP);
  expect(dflt, 'ต้องหา defaultSyncCfg เจอ').not.toBeNull();
  const declared = [...new Set([...dflt[1].matchAll(/lastPull([A-Za-z]+)\s*:/g)].map(m => m[1]))].sort();
  expect(declared, 'ทุกนาฬิกาที่ใช้ ต้องถูกประกาศใน defaultSyncCfg ด้วย').toEqual(used);

  // ตัวล้างต้องกวาดทุกคีย์ที่ขึ้นต้นด้วย lastPull ไม่ใช่ไล่ชื่อทีละตัว
  const reset = /function resetPullClocks\(\)\{([\s\S]*?)\n\}/.exec(APP);
  expect(reset, 'ต้องมี resetPullClocks เป็นตัวกลาง').not.toBeNull();
  expect(reset[1], 'ต้องกวาดทุกคีย์ที่ขึ้นต้นด้วย lastPull ไม่ใช่เขียนชื่อทีละตัว')
    .toMatch(/lastPull/);
});

test('saveSyncCfg ต้องเก็บนาฬิกาด้วยการกวาดคีย์ ไม่ใช่แจกแจงชื่อเอง', async () => {
  /* ⚠️ ที่ที่สี่ที่เคยมีรายชื่อนาฬิกาซ้ำ · ลืมเติมชื่อที่นี่เมื่อไหร่ นาฬิกาตัวนั้น
   *    จะไม่ถูกเก็บลง localStorage = รีเซ็ตทุกครั้งที่เปิดโปรแกรม แล้วดึงทั้งกระดาน
   *    ลงมาใหม่ทุกวันโดยไม่มีใครสังเกต (ผู้ตรวจทักไว้ใน #71) */
  const APP = appSource();
  const fn = /function saveSyncCfg\(\)\{([\s\S]*?)\n\}/.exec(APP);
  expect(fn, 'ต้องหา saveSyncCfg เจอ').not.toBeNull();

  const named = [...fn[1].matchAll(/lastPull[A-Za-z]+/g)].map(m => m[0]);
  expect(named,
    'saveSyncCfg ยังแจกแจงชื่อนาฬิกาเอง — ให้กวาดคีย์ที่ขึ้นต้นด้วย lastPull แทน').toEqual([]);
  expect(fn[1], 'และต้องกวาดคีย์จริง ๆ').toMatch(/lastPull/);
});

test('ห้ามล้างนาฬิกาซิงค์ที่อื่นนอกจาก resetPullClocks', async () => {
  const APP = appSource();

  // ทุกที่ที่เซ็ตนาฬิกาเป็นค่าว่าง ต้องอยู่ในตัวกลางตัวเดียวเท่านั้น
  const assigns = [...APP.matchAll(/syncCfg\.lastPull[A-Za-z]*\s*=\s*''/g)];
  expect(assigns.length,
    'มีการล้างนาฬิกาแบบเขียนชื่อเองอยู่ — ย้ายไปใช้ resetPullClocks() ' +
    'ไม่งั้นวันหนึ่งจะเติมไม่ครบอีก (เกิดมาแล้วสองที่)').toBe(0);
});

/* ── ช่อง voided ต้องกลับมาเป็น boolean ทุกตาราง ─────────────────────────
 *
 * เดิมแปลงเฉพาะ Records · ตารางอื่นส่งค่าในเซลล์ออกไปตรง ๆ
 * ถ้าคอลัมน์กลายเป็นข้อความ (คนแก้ชีตมือ หรือ format เพี้ยน) สตริง 'FALSE' เป็น truthy ฝั่งแอป
 * → ทุกแถวของตารางนั้นกลายเป็นยกเลิกในทุกเครื่องหลังซิงค์ = จอว่างทั้งระบบ
 * (CTO เจอตอนประเมิน 7 ก.ย. 2026 · เจ้าของให้รวบไว้กับการ redeploy รอบถัดไป) */
// ⚠️ เพิ่มตารางใหม่ใน ROW_TABLES แล้วต้องเติมชื่อที่นี่ด้วย — ด่านนี้ไล่ทีละตารางที่เขียนไว้
//    ไม่ได้อ่านจาก .gs เอง · ตารางที่ไม่อยู่ในรายการนี้คือตารางที่ไม่มีใครคุม (ผู้ตรวจทักไว้ใน #102)
for (const table of ['Orders', 'Records', 'DeliveryNotes', 'DeltaWip', 'DeliveryLog', 'DayChecks']) {
  test(`${table} — voided ที่เป็นข้อความในชีต ต้องกลับมาเป็น boolean`, async () => {
    const { api, book } = loadGs();
    api.doPushRows(table, [{ id: 'X1', voided: false }], 'A');
    const sheet = book.getSheetByName(table);
    const col = sheet.rows[0].indexOf('voided');
    expect(col, 'ต้องมีคอลัมน์ voided').toBeGreaterThan(-1);
    for (const [cell, want] of [['FALSE', false], ['TRUE', true], ['', false], [false, false], [true, true]]) {
      sheet.rows[1][col] = cell;          // เหมือนคนพิมพ์ทับ หรือ format ของคอลัมน์เพี้ยน
      expect(api.doPullRows(table, '').rows[0].voided, `เซลล์ ${JSON.stringify(cell)}`).toBe(want);
    }
  });

  test(`${table} — push แล้ว pull ต้องได้ voided ตรงกับที่ส่ง`, async () => {
    const { api } = loadGs();
    api.doPushRows(table, [{ id: 'X1', voided: true }, { id: 'X2', voided: false }], 'A');
    const rows = api.doPullRows(table, '').rows;
    expect(rows.find(r => r.id === 'X1').voided).toBe(true);
    expect(rows.find(r => r.id === 'X2').voided).toBe(false);
  });
}

/* ── ตั้งค่ากลาง: รายการขั้นการผลิต ─────────────────────────────────────
 *
 * เจ้าของสั่ง 12 ก.ย. 2026 ให้เพิ่มขั้นได้จากในโปรแกรม และซิงค์ไปทุกเครื่อง
 * ด่านที่สำคัญที่สุดคือ "ห้ามลบขั้น" — เครื่องที่เปิดหน้าค้างไว้ก่อนมีคนเพิ่มขั้น
 * จะส่งรายการเก่าที่ไม่มีขั้นใหม่ขึ้นมา ถ้าเซิร์ฟเวอร์รับ ขั้นใหม่จะหายจากทุกเครื่อง
 * แล้วยอดของขั้นนั้นไม่ถูกนับอีกเลยโดยไม่มีอะไรฟ้อง */
const P = (id, label = id) => ({ id, label });
const BASE5 = ['winding', 'assembly', 'support', 'inspection', 'shipping'].map(id => P(id));
const WITH_COATING = [P('winding'), P('coating', 'Coating'), P('assembly'), P('support'), P('inspection'), P('shipping')];

test('ตั้งค่ากลาง — เก็บรายการขั้นแล้วดึงกลับมาได้ครบ', async () => {
  const { api } = loadGs();
  const r = api.doPushSettings({ processes: WITH_COATING });
  expect(r.ok, r.error).toBe(true);
  const got = api.doPullSettings();
  expect(got.processes).toEqual(WITH_COATING);
  expect(got.setupVersion, 'ต้องบอกเวลาที่ตั้งค่าล่าสุด').toBeTruthy();
});

test('ตั้งค่ากลาง — เครื่องรุ่นเก่าที่ส่งแค่วันกำหนดส่ง ต้องไม่ทำรายการขั้นหาย', async () => {
  const { api } = loadGs();
  api.doPushSettings({ processes: WITH_COATING });
  expect(api.doPushSettings({ deadlineOffsets: { winding: 12 } }).ok).toBe(true);
  const got = api.doPullSettings();
  expect(got.processes, 'รายการขั้นยังอยู่').toEqual(WITH_COATING);
  expect(got.deadlineOffsets).toEqual({ winding: 12 });
});

test('ตั้งค่ากลาง — ยังไม่เคยเก็บอะไร ต้องคืน null ไม่ใช่ error', async () => {
  const { api } = loadGs();
  const got = api.doPullSettings();
  expect(got.ok).toBe(true);
  expect(got.processes).toBeNull();
  expect(got.deadlineOffsets).toBeNull();
});

test('ห้ามลบขั้น — รายการเก่าที่ไม่มีขั้นที่เพิ่มไปแล้ว ต้องถูกปฏิเสธ และของเดิมไม่เปลี่ยน', async () => {
  const { api } = loadGs();
  api.doPushSettings({ processes: WITH_COATING });
  const r = api.doPushSettings({ processes: BASE5 });
  expect(r.ok, 'เครื่องที่ค้างรุ่นก่อนต้องทับขั้นใหม่ไม่ได้').toBe(false);
  expect(r.error).toContain('coating');
  expect(api.doPullSettings().processes).toEqual(WITH_COATING);
});

test('ห้ามลบห้าขั้นเดิม — แม้ยังไม่เคยเก็บรายการขั้นลงชีตก็ตาม', async () => {
  const { api } = loadGs();
  const r = api.doPushSettings({ processes: BASE5.filter(p => p.id !== 'support') });
  expect(r.ok).toBe(false);
  expect(r.error).toContain('support');
  expect(api.doPullSettings().processes).toBeNull();
});

test('Inspection กับ ส่งของ ต้องอยู่ท้ายสุดตามลำดับ', async () => {
  const { api } = loadGs();
  const swapped = [P('winding'), P('assembly'), P('support'), P('shipping'), P('inspection')];
  expect(api.doPushSettings({ processes: swapped }).ok, 'สลับสองขั้นท้าย').toBe(false);
  const afterShip = [...BASE5, P('coating')];
  expect(api.doPushSettings({ processes: afterShip }).ok, 'เพิ่มขั้นต่อท้ายส่งของ').toBe(false);
  expect(api.doPushSettings({ processes: WITH_COATING }).ok, 'แทรกก่อน Inspection ได้').toBe(true);
});

test('รหัสขั้นต้องถูกรูปแบบและไม่ซ้ำ ชื่อต้องไม่ว่าง', async () => {
  const { api } = loadGs();
  const bad = [
    [[P('winding'), P('Coat ing'), ...BASE5.slice(1)], 'รหัสมีช่องว่างหรือตัวใหญ่'],
    [[P('winding'), P('<b>'), ...BASE5.slice(1)], 'รหัสมีอักขระพิเศษ'],
    [[P('winding'), P('coating'), P('coating'), ...BASE5.slice(1)], 'รหัสซ้ำ'],
    [[P('winding'), P('coating', '   '), ...BASE5.slice(1)], 'ชื่อว่าง'],
    [[P('winding'), P('coating', 'ก'.repeat(41)), ...BASE5.slice(1)], 'ชื่อยาวเกิน'],
    [[], 'รายการว่าง'],
    ['not-a-list', 'ไม่ใช่รายการ']
  ];
  for (const [processes, why] of bad) {
    expect(api.doPushSettings({ processes }).ok, why).toBe(false);
  }
  expect(api.doPullSettings().processes, 'ต้องไม่มีอะไรถูกเก็บ').toBeNull();
});

test('ผิดข้อเดียวต้องไม่มีอะไรถูกเขียน — วันกำหนดส่งที่ส่งมาพร้อมกันต้องไม่ถูกเก็บ', async () => {
  const { api } = loadGs();
  const r = api.doPushSettings({ deadlineOffsets: { winding: 99 }, processes: BASE5.slice(1) });
  expect(r.ok).toBe(false);
  expect(api.doPullSettings().deadlineOffsets, 'ครึ่งเดียวผ่านไม่ได้').toBeNull();
});

test('ข้อมูลรหัสหัวหน้า — เก็บแล้วดึงกลับมาได้ตามที่ส่ง', async () => {
  const { api } = loadGs();
  const admin = { hash: 'abc123', salt: 's1', setBy: 'เครื่องหัวหน้า', setAt: '2026-09-13T00:00:00.000Z' };
  expect(api.doPushSettings({ processAdmin: admin }).ok).toBe(true);
  expect(api.doPullSettings().processAdmin).toEqual(admin);
});

test('ตั้งค่ากลาง — ล็อกไม่ว่างต้องไม่เขียนอะไรเลย', async () => {
  const busy = loadGs({ lockFree: false });
  expect(busy.api.doPushSettings({ processes: WITH_COATING }).ok).toBe(false);
});

/* ── log การออกใบส่งสินค้า — ตารางใหม่ 10 ต.ค. 2026 ────────────────────
 *
 * เจ้าของสั่งให้เก็บว่า "ใบของหน่วยนี้วันนี้ออกไปแล้วหรือยัง" และต้องเห็นทุกเครื่อง
 * ตารางใหม่ต้องลงทะเบียนครบสี่ที่ใน .gs — ตกที่ไหนที่หนึ่งจะไม่มี error
 * แต่คอลัมน์นั้นจะหายเงียบ ๆ ทุกครั้งที่ซิงค์ (เคยเกิดกับ planSupport มาแล้ว)
 * sync-contract.spec.js จับได้แค่ "ชื่อไม่ตรง" — ข้อนี้จับ "พฤติกรรมผิด" */
const DLOG = { id: 'DL1', no: 'TUEU-261010', date: '2026-10-10', unit: 'TUE-U', week: '41',
  groups: 7, lines: 23, qty: 12400, deviceName: 'คอมฝ่ายวางแผน', voided: false,
  createdAt: '2026-10-10T07:32:00.000Z' };

test('DeliveryLog — push แล้ว pull กลับต้องได้ทุกคอลัมน์ครบ', async () => {
  const { api } = loadGs();
  const res = api.doPushRows('DeliveryLog', [DLOG], 'คอมฝ่ายวางแผน');
  expect(res.ok, res.error).toBe(true);

  const rows = api.doPullRows('DeliveryLog', '').rows;
  expect(rows.length).toBe(1);
  for(const k of ['no','date','unit','week','groups','lines','qty','deviceName']){
    expect(String(rows[0][k]), `คอลัมน์ ${k} หายหรือเพี้ยนระหว่างซิงค์`).toBe(String(DLOG[k]));
  }
});

test('DeliveryLog — วันที่ที่ชีตแปลงเป็นชนิดวันที่ ต้องกลับมาเป็น YYYY-MM-DD ไม่ใช่ Date', async () => {
  // ถ้าลืมใส่ DeliveryLog ใน DATE_ONLY_COLS ข้อนี้จะได้ Date object กลับมา
  // แล้ว client จะเอาไปเทียบกับสตริงไม่ได้ — log จะไม่เจอใบของวันนั้น (C1/C2)
  const { api, book } = loadGs();
  api.doPushRows('DeliveryLog', [DLOG], 'ทดสอบ');
  const sheet = book.getSheetByName('DeliveryLog');
  const col = sheet.rows[0].indexOf('date');
  sheet.rows[1][col] = new Date('2026-10-10T00:00:00.000Z');     // จำลอง Sheets แปลงชนิดเอง
  expect(api.doPullRows('DeliveryLog', '').rows[0].date).toBe('2026-10-10');
});

test('DeliveryLog — ออกใบเดิมซ้ำได้เลขเดิม แต่เป็นคนละแถว (กุญแจคือ id ไม่ใช่ no)', async () => {
  const { api } = loadGs();
  api.doPushRows('DeliveryLog', [DLOG], 'ทดสอบ');
  api.doPushRows('DeliveryLog', [Object.assign({}, DLOG, { id: 'DL2',
    createdAt: '2026-10-10T09:15:00.000Z' })], 'ทดสอบ');

  const rows = api.doPullRows('DeliveryLog', '').rows;
  expect(rows.length, 'ออกใบซ้ำต้องได้สองแถว ไม่ใช่ทับกัน').toBe(2);
  expect(new Set(rows.map(r => r.no)).size, 'เลขที่ต้องเหมือนกันทั้งสองแถว').toBe(1);
});

test('DeliveryLog — เลขที่ใบที่เป็นตัวเลขล้วน ต้องไม่ถูกชีตแปลงเป็นตัวเลขจนศูนย์นำหน้าหาย', async () => {
  /* ผู้ตรวจ #102 ยืนยันด้วยการรันว่า Sheets แปลงสตริงตัวเลขล้วนให้เป็นตัวเลขเอง
   * เลขที่ใบส่งของเป็นเลขที่ไปถึงลูกค้า ต้องกลับมาเหมือนที่ส่งไปทุกตัวอักษร
   * ไม่ว่ารูปแบบเลขจะเปลี่ยนไปเป็นแบบไหนในอนาคต (ใบนี้ยังไม่ได้เลือกรูปแบบสุดท้าย) */
  const { api } = loadGs();
  api.doPushRows('DeliveryLog', [Object.assign({}, DLOG, { no: '0261010', week: '04' })], 'ทดสอบ');
  const row = api.doPullRows('DeliveryLog', '').rows[0];
  expect(row.no, 'ศูนย์นำหน้าของเลขที่ใบหายไป').toBe('0261010');
  expect(String(row.week), 'ศูนย์นำหน้าของเลขสัปดาห์หายไป').toBe('04');
});

/* ── ช่อง note ของ Records — ข้อความที่คนพิมพ์เองต้องกลับมาตรงตัว (11 ธ.ค. 2569) ──────────
 *
 * ช่องเหตุผลของหน้าคีย์ยอดเปลี่ยนเป็นพิมพ์เองได้ทุกตัวอักษร · ลองกับชีตจริงแล้วพบว่า
 * ตั้งรูปแบบ '@' อย่างเดียวไม่พอ (=1+1 กลายเป็นสูตร · ' ตัวแรกหาย) ต้องเติม ' นำหน้าตอนเขียน
 * เหตุผลเต็มอยู่ที่ QUOTE_COLS ใน .gs · ชีตปลอมจำลองสองพฤติกรรมนั้นไว้ใน fake-gs.js
 * ⚠️ ชีตปลอมคิดสูตรไม่เป็น — ข้อ = จึงพิสูจน์ได้แค่ว่า "ไม่ได้ข้อความเดิมกลับมา"
 *    ส่วนว่าชีตจริงทำแบบนั้นจริงไหม มาจากการลองบนสเปรดชีตชั่วคราว ไม่ใช่จากเทสนี้
 * ⚠️ ข้อ push/pull มีฟันกับ "เงื่อนไขหย่อน" ได้เพราะชีตปลอมแปลงห้าแบบ (ตัวเลข · ลูกคิด · % · วันที่ · TRUE)
 *    เหมือน Sheets — ผู้ตรวจ #149 ลองเติม ' เฉพาะค่าที่ขึ้นต้น = หรือ ' หรือเป็นตัวเลขล้วน
 *    แล้วชีตปลอมรุ่นก่อน (แปลงแค่ตัวเลขล้วน) ยังเขียวครบ · ตอนนี้ 1,234 · 12% · 12/11 · 2026-12-11 · TRUE แดง
 * ข้อความทั้งหมดเป็นข้อมูลสมมติ */
const NOTE_CASES = ['=1+1', '=A1', '=SUM(1,2)', '+66', '-ขาด 5 ชิ้น', '@ไลน์2', "'ขึ้นต้นอัญประกาศ",
  '0123', '1234', '1,234', '12%', '12/11', '2026-12-11', 'TRUE', 'ข้อความไทยปกติ'];
const REC = (id, note) => ({ id, date: '2026-12-11', orderId: 'PO-T001', process: 'winding', qty: 0,
  note, deviceName: 'เครื่องทดสอบ', createdAt: '2026-12-11T01:00:00.000Z', voided: false });

test('Records — note ถูกเขียนลงชีตพร้อม \' นำหน้า · ค่าว่างไม่เติม · แถวที่เขียนทับก็เติม', async () => {
  const { api, book } = loadGs();
  const rows = NOTE_CASES.map((n, i) => REC('N' + i, n)).concat([REC('E1', '')]);
  expect(api.doPushRows('Records', rows, 'เครื่องทดสอบ').ok).toBe(true);
  const sheet = book.getSheetByName('Records');
  const head = sheet.rows[0];
  const at = name => head.indexOf(name);
  const rawOf = id => sheet.raw[sheet.rows.findIndex(r => r && r[at('id')] === id)];

  NOTE_CASES.forEach((n, i) => {
    expect(rawOf('N' + i)[at('note')], `note ${JSON.stringify(n)} ต้องถูกเขียนพร้อม ' นำหน้า`).toBe("'" + n);
  });
  expect(rawOf('E1')[at('note')], 'ค่าว่างต้องเขียนเป็นค่าว่าง ไม่ใช่ \' เปล่า').toBe('');

  // แถวเดิมที่ถูกเขียนทับ (ทางที่ไม่ใช่ append) ก็ต้องได้ ' เหมือนกัน
  api.doPushRows('Records', [REC('N0', '=2+2')], 'เครื่องทดสอบ');
  expect(rawOf('N0')[at('note')], 'แถวที่ถูกเขียนทับต้องได้ \' นำหน้าด้วย').toBe("'=2+2");
});

test('Records — push แล้ว pull ต้องได้ note เป็นข้อความเดิมตรงตัวทุกค่า (ตัวเลข · ขึ้นต้น \' · ขึ้นต้น =)', async () => {
  const { api } = loadGs();
  api.doPushRows('Records', NOTE_CASES.map((n, i) => REC('N' + i, n)).concat([REC('E1', '')]), 'เครื่องทดสอบ');
  const got = api.doPullRows('Records', '').rows;
  NOTE_CASES.forEach((n, i) => {
    const r = got.find(x => x.id === 'N' + i);
    expect(typeof r.note, `note ${JSON.stringify(n)} ต้องกลับมาเป็นข้อความ`).toBe('string');
    expect(r.note, `note ${JSON.stringify(n)} เพี้ยนระหว่างซิงค์`).toBe(n);
  });
  expect(got.find(x => x.id === 'E1').note, 'ค่าว่างต้องกลับมาเป็นค่าว่าง').toBe('');
});

/* ⚠️ ข้อนี้เป็นบันทึกพฤติกรรม ไม่ใช่ด่าน — ชีตปลอมไม่แปลงช่องว่างล้วน (ไม่รู้ผลของชีตจริง · ดู fake-gs.js)
 *    ถอดการเติม ' ออกแล้วข้อนี้ยังเขียว (ผู้ตรวจ #149 รอบ 2) · ตรึงไว้แค่ว่าเส้นทางเขียน/อ่านไม่ตัดช่องว่างทิ้งเอง */
test('Records — note ที่เป็นช่องว่างล้วน เส้นทางเขียน/อ่านของ .gs ไม่ตัดทิ้งเอง (บันทึกพฤติกรรม ไม่ใช่ด่าน)', async () => {
  const { api } = loadGs();
  api.doPushRows('Records', [REC('S1', '  ')], 'เครื่องทดสอบ');
  expect(api.doPullRows('Records', '').rows[0].note).toBe('  ');
});

/* ขอบเขตของการเติม ' — อ่านรายการจาก QUOTE_COLS ใน .gs เอง ไม่เขียนชื่อคอลัมน์ไว้ในเทส
 * ข้อนี้คุมแค่ว่า "เติมเฉพาะคอลัมน์ที่อยู่ในรายการ" · ไม่ได้ตัดสินว่าคอลัมน์ไหนควรอยู่ในรายการ
 * (ผู้ตรวจ #149 ทักว่าฉบับแรกเขียนชื่อ overrideNote กับ remark ไว้ = ตรึงว่าสองช่องนั้นห้ามกัน
 *  ซึ่งเป็นช่องข้อความที่คนพิมพ์เองเหมือนกัน · วันหนึ่งที่เพิ่มเข้ารายการ ข้อนี้ต้องไม่ขวาง) */
test('คอลัมน์ที่ไม่อยู่ใน QUOTE_COLS ต้องไม่ถูกเติม \' · คอลัมน์ที่อยู่ต้องถูกเติม — ทุกตาราง', async () => {
  const { api, book } = loadGs();
  const quoteCols = api.QUOTE_COLS, tables = api.ROW_TABLES;
  for (const t of Object.keys(quoteCols)) {
    expect(tables[t], `QUOTE_COLS อ้างตารางที่ไม่มีอยู่: ${t}`).toBeTruthy();
    for (const c of quoteCols[t]) expect(tables[t], `QUOTE_COLS อ้างคอลัมน์ที่ไม่มีอยู่: ${t}.${c}`).toContain(c);
  }
  for (const table of Object.keys(tables)) {
    const row = {};
    for (const c of tables[table]) row[c] = 'ข้อความสมมติ-' + c;   // ทุกคอลัมน์เป็นข้อความไม่ว่าง
    row.id = 'Q1';
    expect(api.doPushRows(table, [row], 'เครื่องทดสอบ').ok).toBe(true);
    const sheet = book.getSheetByName(table);
    const head = sheet.rows[0];
    const raw = sheet.raw[sheet.rows.findIndex(r => r && r[head.indexOf('id')] === 'Q1')];
    const want = quoteCols[table] || [];
    for (const c of tables[table]) {
      const v = raw[head.indexOf(c)];
      expect(typeof v === 'string' && v[0] === "'",
        `${table}.${c} ${want.includes(c) ? 'อยู่ใน QUOTE_COLS ต้องถูกเติม \'' : 'ไม่อยู่ใน QUOTE_COLS ต้องไม่ถูกเติม \''}`)
        .toBe(want.includes(c));
    }
  }
});

/* ── สามช่องของหน้าต่างเหตุผล (13 ธ.ค. 2569): noteBy · fixNote · fixBy ──────────────────────
 *
 * ความเสี่ยงสูงสุดของชุดนี้คือเครื่องที่ยังเปิดแอปรุ่นก่อน — cleanForPush ของมันไม่รู้จักสามช่องนี้
 * จึงไม่ส่งมาเลย (ไม่ใช่ส่งค่าว่าง) · ถ้า .gs เขียนว่างทับ วิธีแก้ที่หัวหน้าลงไว้หายเงียบทุกครั้งที่เครื่องนั้น
 * คีย์ยอดแถวเดียวกัน · ชื่อและข้อความทั้งหมดเป็นของสมมติ */
const NOTE3 = { noteBy: 'ผู้กรอกสมมติ', fixNote: 'เปลี่ยนใบมีดแล้ว', fixBy: 'หัวหน้าสมมติ' };

test('Records (ก) — แถวจากแอปรุ่นก่อนไม่มีสามช่องใหม่ ทับแถวที่มีแล้ว ค่าเดิมต้องอยู่ครบ', async () => {
  const { api } = loadGs();
  api.doPushRows('Records', [Object.assign(REC('F1', 'เครื่องเสีย'), NOTE3)], 'ใหม่');
  api.doPushRows('Records', [Object.assign(REC('F1', 'เครื่องเสีย'), { qty: 120 })], 'เก่า');   // รุ่นก่อน
  const row = api.doPullRows('Records', '').rows[0];
  expect(row.qty, 'ยอดอัปเดตตามปกติ').toBe(120);
  expect(row.noteBy, 'ชื่อผู้กรอกเหตุผลต้องยังอยู่').toBe(NOTE3.noteBy);
  expect(row.fixNote, 'วิธีแก้ต้องยังอยู่').toBe(NOTE3.fixNote);
  expect(row.fixBy, 'ชื่อผู้ลงวิธีแก้ต้องยังอยู่').toBe(NOTE3.fixBy);
});

test('Records (ข) — แอปรุ่นใหม่ส่ง \'\' มาตรง ๆ ต้องล้างได้ทั้งสามช่อง', async () => {
  const { api } = loadGs();
  api.doPushRows('Records', [Object.assign(REC('F1', 'เครื่องเสีย'), NOTE3)], 'ใหม่');
  api.doPushRows('Records', [Object.assign(REC('F1', ''), { noteBy: '', fixNote: '', fixBy: '' })], 'ใหม่');
  const row = api.doPullRows('Records', '').rows[0];
  expect([row.note, row.noteBy, row.fixNote, row.fixBy]).toEqual(['', '', '', '']);
});

test('Records (ค) — แถวไม่มี noteBy แต่ note เปลี่ยน → ชื่อเดิมถูกล้าง · note เท่าเดิม → ชื่อคงอยู่', async () => {
  /* เครื่องที่ค้างหน้ารุ่นเก่ายังเปลี่ยนเหตุผลผ่านช่องเลือกได้ · ถ้าคงชื่อไว้ หน้าต่างจะบอกว่าเหตุผลนั้น
   * "บันทึกไว้โดย" คนที่ไม่ได้เขียนมัน · วิธีแก้ไม่เกี่ยวกับกฎนี้ ต้องอยู่ต่อทั้งสองกรณี */
  const { api } = loadGs();
  api.doPushRows('Records', [Object.assign(REC('F1', 'เครื่องเสีย'), NOTE3),
    Object.assign(REC('F2', 'เครื่องเสีย'), NOTE3)], 'ใหม่');
  api.doPushRows('Records', [REC('F1', 'คนไม่พอ'), Object.assign(REC('F2', 'เครื่องเสีย'), { qty: 30 })], 'เก่า');
  const rows = api.doPullRows('Records', '').rows;
  const f1 = rows.find(r => r.id === 'F1'), f2 = rows.find(r => r.id === 'F2');
  expect(f1.note).toBe('คนไม่พอ');
  expect(f1.noteBy, 'เหตุผลเปลี่ยนจากแอปรุ่นก่อน ชื่อเดิมต้องไม่ติดไปกับเหตุผลใหม่').toBe('');
  expect([f1.fixNote, f1.fixBy], 'วิธีแก้ต้องไม่ถูกแตะ').toEqual([NOTE3.fixNote, NOTE3.fixBy]);
  expect(f2.noteBy, 'เหตุผลเท่าเดิม ชื่อต้องคงอยู่').toBe(NOTE3.noteBy);
  // แอปรุ่นใหม่ส่ง noteBy มาเอง → ใช้ค่าที่ส่งมา ไม่ล้าง
  api.doPushRows('Records', [Object.assign(REC('F2', 'รองาน'), { noteBy: 'อีกคนสมมติ' })], 'ใหม่');
  expect(api.doPullRows('Records', '').rows.find(r => r.id === 'F2').noteBy).toBe('อีกคนสมมติ');
});

test('Records (ง) — ข้อความเสี่ยงในสามช่องใหม่ push แล้ว pull ได้สตริงเดิมตรงตัว', async () => {
  const { api } = loadGs();
  const cases = ['0123', '=1+1', "'นำหน้า", '1,234', 'TRUE'];
  api.doPushRows('Records', cases.map((v, i) =>
    Object.assign(REC('G' + i, 'เครื่องเสีย'), { noteBy: v, fixNote: v, fixBy: v })), 'ใหม่');
  const got = api.doPullRows('Records', '').rows;
  cases.forEach((v, i) => {
    const r = got.find(x => x.id === 'G' + i);
    expect([r.noteBy, r.fixNote, r.fixBy], `ค่า ${JSON.stringify(v)} เพี้ยนระหว่างซิงค์`).toEqual([v, v, v]);
  });
});

/* ── DayChecks — ชื่อผู้ตรวจรายวัน (ใบ 5ก · 13 ธ.ค. 2569) ──────────────────────
 * หนึ่งแถว = หนึ่งกล่อง (ใบ+ขั้น+วัน) · id คิดจากกุญแจ ไม่สุ่ม → สองเครื่องลงกล่องเดียวกันได้แถวเดียว
 * checker/qtyAt อยู่ใน QUOTE_COLS · date อยู่ใน DATE_ONLY · checkedAt เป็น timestamp (ห้ามถูกตัดเป็นวัน)
 * ชื่อ ยอด และชื่อเครื่องทั้งหมดเป็นข้อมูลสมมติ */
const DCHK = (over = {}) => Object.assign({ id: 'PO-T001|winding|2026-12-13', orderId: 'PO-T001',
  process: 'winding', date: '2026-12-13', checker: 'ผู้ตรวจสมมติ', qtyAt: '120',
  checkedAt: '2026-12-13T08:15:30.123Z', deviceName: 'เครื่องทดสอบ ก',
  createdAt: '2026-12-13T08:15:30.123Z', voided: false }, over);

test('DayChecks — push แล้ว pull ได้ทุกคอลัมน์ · ชื่อขึ้นต้น = และ \' · ยอดตอนตรวจ "1,250" "120" "" กลับมาเป็นข้อความเดิมตรงตัว', async () => {
  const { api, book } = loadGs();
  const cases = [['=SUM(1,2)', '1,250'], ["'ขึ้นต้นอัญประกาศ", '120'], ['ผู้ตรวจสมมติ', ''], ['0123', '12%']];
  const rows = cases.map(([checker, qtyAt], i) => DCHK({ id: 'PO-T00' + i + '|winding|2026-12-13',
    orderId: 'PO-T00' + i, checker, qtyAt }));
  expect(api.doPushRows('DayChecks', rows, 'เครื่องทดสอบ ก').ok).toBe(true);
  expect(book.getSheetByName('DayChecks').rows[0], 'หัวตารางของแผ่นใหม่ต้องตรง DAYCHECK_COLS')
    .toEqual(api.ROW_TABLES.DayChecks);
  const got = api.doPullRows('DayChecks', '').rows;
  expect(got.length).toBe(cases.length);
  rows.forEach(sent => {
    const r = got.find(x => x.id === sent.id);
    for (const c of api.ROW_TABLES.DayChecks) {
      if (c === 'updatedAt') continue;   // เซิร์ฟเวอร์ประทับเอง (D4)
      expect(r[c], `${sent.id} คอลัมน์ ${c} เพี้ยนระหว่างซิงค์`).toEqual(sent[c]);
    }
    expect(typeof r.qtyAt, `qtyAt ${JSON.stringify(sent.qtyAt)} ต้องกลับมาเป็นข้อความ`).toBe('string');
    expect(r.updatedAt, 'updatedAt ต้องเป็นเวลาของเซิร์ฟเวอร์').toMatch(/^\d{4}-\d\d-\d\dT/);
  });
});

test('DayChecks — สองเครื่องส่งกล่องเดียวกัน ชีตมีแถวเดียว เป็นค่าของที่ส่งทีหลัง · createdAt ของแถวคงเดิม', async () => {
  /* เครื่อง ข ดึงแถวของเครื่อง ก ลงมาแล้วพิมพ์ทับ — saveDayCheck คง createdAt เดิมไว้ (B4) จึงส่ง createdAt เดิมขึ้นมา
   * ⚠️ ถ้าเครื่อง ข ยังไม่เคยดึงแถวนั้น มันสร้างแถวเองด้วย createdAt ของมัน แล้วที่ส่งทีหลังชนะทั้งแถว (2ก)
   *    .gs ไม่มีตัวกัน createdAt (ไม่แตะ doPushRows ตามแผน §12.4) — ข้อนี้ไม่ได้อ้างว่ากรณีนั้นคงเดิม */
  const { api, book } = loadGs();
  const first = DCHK();
  api.doPushRows('DayChecks', [first], 'เครื่องทดสอบ ก');
  api.doPushRows('DayChecks', [DCHK({ checker: 'ผู้ตรวจอีกคน', qtyAt: '125', deviceName: 'เครื่องทดสอบ ข',
    checkedAt: '2026-12-13T09:00:00.000Z' })], 'เครื่องทดสอบ ข');
  const sheet = book.getSheetByName('DayChecks');
  expect(sheet.getLastRow(), 'กล่องเดียวกันต้องมีแถวเดียว (หัวตาราง + 1)').toBe(2);
  const rows = api.doPullRows('DayChecks', '').rows;
  expect(rows.length).toBe(1);
  expect([rows[0].checker, rows[0].qtyAt, rows[0].deviceName, rows[0].checkedAt])
    .toEqual(['ผู้ตรวจอีกคน', '125', 'เครื่องทดสอบ ข', '2026-12-13T09:00:00.000Z']);
  expect(rows[0].createdAt, 'createdAt ต้องคงค่าของครั้งแรก').toBe(first.createdAt);
});

test('DayChecks — date ที่ชีตแปลงเป็นวันที่กลับมาเป็น YYYY-MM-DD · checkedAt ที่ชีตแปลงกลับมาเป็น ISO เต็ม', async () => {
  const { api, book } = loadGs();
  api.doPushRows('DayChecks', [DCHK()], 'เครื่องทดสอบ ก');
  const sheet = book.getSheetByName('DayChecks');
  const head = sheet.rows[0];
  sheet.rows[1][head.indexOf('date')] = new Date('2026-12-13T00:00:00.000Z');          // จำลอง Sheets แปลงชนิดเอง
  sheet.rows[1][head.indexOf('checkedAt')] = new Date('2026-12-13T08:15:30.123Z');
  const r = api.doPullRows('DayChecks', '').rows[0];
  expect(r.date, 'date ต้องได้สตริงวันล้วน ไม่ใช่ Date object').toBe('2026-12-13');
  expect(r.checkedAt, 'checkedAt ต้องได้ ISO เต็ม ไม่ถูกตัดเหลือวัน').toBe('2026-12-13T08:15:30.123Z');
});

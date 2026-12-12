// ชีตปลอมสำหรับรันสคริปต์ฝั่ง Google Sheets (google-apps-script.gs) จริงใน Node
//
// ใช้สองที่ — gs-server.spec.js เรียกฟังก์ชันของสคริปต์ตรง ๆ
// ส่วน process-admin.spec.js เอา doPost ไปตอบคำขอของหน้าเว็บ ให้หน้าเว็บคุยกับสคริปต์จริงทั้งเส้น
// ไฟล์นี้ไม่ใช่เทส (ชื่อไม่ลงท้าย .spec.js) Playwright จึงไม่รันมันเอง

const fs = require('fs');
const path = require('path');

const GS_SRC = fs.readFileSync(
  path.join(__dirname, '..', 'google-apps-script.gs'), 'utf8');

/* ── ชีตปลอม: จำลองเฉพาะที่สคริปต์เรียกใช้จริง ──────────────────────
 *
 * ⚠️ setValues แปลงข้อความให้เป็นชนิดอื่นเอง เหมือนที่ชีตจริงทำ (sheetValueOf ข้างล่าง)
 *    ถ้าจำลองไม่เหมือน เทสจะเขียวทั้งที่ของจริงเพี้ยน — รหัสวัตถุดิบกับเวลา ISO
 *    เคยโดนแปลงมาแล้ว จึงต้องมี setNumberFormat('@') คุมอยู่
 *
 * ✅ สิ่งที่จำลอง (เฉพาะค่าชนิด string ที่ส่งเข้า setValues)
 *    · ขึ้นต้นด้วย '  → เก็บเป็นข้อความ ตัด ' ตัวแรกทิ้ง · ทุกรูปแบบเซลล์ (ลองกับชีตจริง 11 ธ.ค. 2569)
 *    · ขึ้นต้นด้วย =  → กลายเป็นสูตร · ทุกรูปแบบเซลล์ รวม '@' (ลองกับชีตจริง 11 ธ.ค. 2569)
 *      ชีตปลอมคิดสูตรไม่เป็น จึงเก็บเป็นอ็อบเจ็กต์ { formula } ให้เทสเห็นว่าอ่านกลับไม่ได้ข้อความเดิม
 *    · เฉพาะคอลัมน์ที่ไม่ได้ตั้ง '@' — ห้าแบบที่ Sheets แปลงเอง:
 *      ตัวเลข (0123 · +66) → number · เลขมีลูกคิด (1,234) → number · ลงท้าย % (12%) → number/100 ·
 *      รูปวันที่ yyyy-mm-dd หรือ dd/mm[/yyyy] → Date · TRUE/FALSE → boolean
 *      ⚠️ ห้าแบบนี้อิงพฤติกรรมทั่วไปของ Sheets — การลอง 11 ธ.ค. 2569 ลองคอลัมน์ '@' เขียนตรง ๆ
 *         กับการเติม ' เท่านั้น ไม่ได้ลองคอลัมน์รูปแบบปกติเขียนตรง ๆ
 *    · คอลัมน์ '@' เขียนตรง ๆ ไม่แปลงห้าแบบนั้น (ตรงกับผลลองชีตจริง: เพี้ยนแค่สูตรกับ ')
 *
 * 🚫 สิ่งที่ไม่จำลอง — เทสพึ่งชีตปลอมพิสูจน์เรื่องพวกนี้ไม่ได้
 *    · ผลของสูตร (ได้แค่ { formula }) · เวลา ISO เต็มที่ Sheets อาจแปลงเป็นวันที่-เวลา
 *    · รูปตัวเลข/วันที่อื่นที่ขึ้นกับภาษาของสเปรดชีต (เช่น 1.234,5 · 12-11 · ชื่อเดือน) · สกุลเงิน
 *    · ช่องว่างล้วน ('  ') เก็บเป็นข้อความเดิม — ไม่รู้ผลของชีตจริง
 *    · setValue (ช่องเดียว) ไม่แปลงอะไร — สคริปต์ใช้กับชีต Meta ที่เก็บ JSON เท่านั้น
 *
 * raw เก็บค่าดิบที่สคริปต์ส่งเข้า setValues ไว้ให้เทสตรวจฝั่งเขียน */
function sheetValueOf(v, isText) {
  if (typeof v !== 'string' || v === '') return v;
  if (v[0] === "'") return v.slice(1);
  if (v.length > 1 && v[0] === '=') return { formula: v };
  if (isText) return v;
  const t = v.trim();
  if (t === '') return v;
  if (/^(TRUE|FALSE)$/i.test(t)) return t.toUpperCase() === 'TRUE';
  if (isFinite(Number(t))) return Number(t);
  if (/^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) return Number(t.replace(/,/g, ''));
  if (/^[+-]?\d+(\.\d+)?%$/.test(t)) return Number(t.slice(0, -1)) / 100;
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
  if (m) return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  m = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?$/.exec(t);
  if (m) return new Date(Date.UTC(m[3] ? +m[3] : 2026, +m[2] - 1, +m[1]));
  return v;
}

class FakeSheet {
  constructor(name) { this.name = name; this.rows = []; this.raw = []; this.fmt = {}; this.onRead = null; }
  _at(r, c) { return (this.rows[r - 1] || [])[c - 1]; }
  getLastRow() {
    for (let i = this.rows.length; i >= 1; i--) {
      if ((this.rows[i - 1] || []).some(v => v !== '' && v !== null && v !== undefined)) return i;
    }
    return 0;
  }
  getLastColumn() { return this.rows.reduce((m, r) => Math.max(m, r ? r.length : 0), 0); }
  getMaxRows() { return Math.max(1000, this.rows.length); }
  setFrozenRows() { return this; }
  appendRow(arr) { this.rows[this.getLastRow()] = arr.slice(); return this; }
  getRange(r, c, nr = 1, nc = 1) {
    const s = this;
    return {
      getValues() {
        if (s.onRead) s.onRead();          // จำลองว่าการอ่านชีตจริงกินเวลา
        const out = [];
        for (let i = 0; i < nr; i++) {
          const row = [];
          for (let j = 0; j < nc; j++) {
            const v = s._at(r + i, c + j);
            row.push(v === undefined ? '' : v);
          }
          out.push(row);
        }
        return out;
      },
      setValues(vals) {
        vals.forEach((row, i) => {
          const ri = r + i - 1;
          if (!s.rows[ri]) s.rows[ri] = [];
          if (!s.raw[ri]) s.raw[ri] = [];
          row.forEach((v, j) => {
            s.raw[ri][c + j - 1] = v;
            s.rows[ri][c + j - 1] = sheetValueOf(v, s.fmt[(c + j) + ''] === '@');
          });
        });
        return this;
      },
      setValue(v) {
        if (!s.rows[r - 1]) s.rows[r - 1] = [];
        s.rows[r - 1][c - 1] = v;
        return this;
      },
      setFontWeight() { return this; },
      setNumberFormat(f) { for (let j = 0; j < nc; j++) s.fmt[(c + j) + ''] = f; return this; }
    };
  }
}

class FakeBook {
  constructor() { this.sheets = new Map(); }
  getSheetByName(n) { return this.sheets.get(n) || null; }
  insertSheet(n) { const s = new FakeSheet(n); this.sheets.set(n, s); return s; }
  getName() { return 'ทดสอบ'; }
  getSpreadsheetTimeZone() { return 'Asia/Bangkok'; }
}

/** โหลดสคริปต์จริงมารันในสโคปที่เราคุมได้
 *  opts.Date        — นาฬิกาปลอม ใช้พิสูจน์ว่าประทับเวลาตอนไหน
 *  opts.lockFree    — false เพื่อจำลองว่ามีเครื่องอื่นถือล็อกอยู่ */
function loadGs(opts = {}) {
  const book = new FakeBook();
  const locks = { taken: 0, free: opts.lockFree !== false };
  const SpreadsheetApp = { getActiveSpreadsheet: () => book, flush() {} };
  const LockService = { getScriptLock: () => ({
    tryLock: () => { locks.taken++; return locks.free; }, releaseLock() {} }) };
  const ContentService = { MimeType: { JSON: 'json' },
    createTextOutput: t => ({ setMimeType: () => ({ body: t }) }) };
  const Utilities = { formatDate: (d) => d.toISOString().slice(0, 10) };

  const fn = new Function('SpreadsheetApp', 'LockService', 'ContentService', 'Utilities', 'Date',
    GS_SRC + '\n;return { doPullRows: doPullRows, doPushRows: doPushRows,' +
    ' doPullSettings: doPullSettings, doPushSettings: doPushSettings, doPost: doPost, meta: meta,' +
    ' TOKEN: TOKEN, QUOTE_COLS: QUOTE_COLS, ROW_TABLES: ROW_TABLES };');
  const api = fn(SpreadsheetApp, LockService, ContentService, Utilities, opts.Date || Date);
  return { api, book, locks };
}

module.exports = { FakeSheet, FakeBook, loadGs };

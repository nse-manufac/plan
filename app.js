/* ===================== Production Plan Tracker — App Logic ===================== */
"use strict";

/* ---------- กันหน้าตายเมื่อไฟล์ที่หน้าโหลดมาไม่ครบชุด ----------
 * ⚠️ ตั้งแต่แยกไฟล์ (CLAUDE.md §3.1) ฟังก์ชันที่ app.js เรียกอยู่คนละไฟล์ได้ · เครื่องที่ถือ HTML รุ่นเก่าในแคช
 *    (ยังไม่มีแท็กของไฟล์ใหม่) แต่ได้ app.js ตัวใหม่ จะเจอ ReferenceError ตอนเปิดหน้า แล้วโค้ดที่เหลือไม่ได้รันเลย
 *    = หน้าตายเงียบ ๆ ตัวเช็ก "มีรุ่นใหม่" ก็ไม่ได้รัน ไม่มีอะไรบอกให้กด Ctrl+F5 (ผู้ตรวจ #139 จำลองเจอ)
 *    ข้อมูลไม่หาย เพราะก่อนโหลดเสร็จห้ามบันทึกและห้ามซิงค์ (E4) — ที่ขาดคือคนหน้างานไม่รู้ว่าต้องทำอะไร
 *
 * ทำครั้งเดียว: โหลดหน้าใหม่แบบข้ามแคชของ HTML (`?_v=` แบบเดียวกับปุ่ม "มีรุ่นใหม่") แล้ว HTML ตัวใหม่
 * จะชี้ไปที่ไฟล์ครบชุด · ยังพังอีกภายใน 5 นาที = ไม่ใช่เรื่องแคช → ขึ้นข้อความแทน ห้ามวนโหลดไม่รู้จบ
 *
 * ⚠️ ต้องอยู่บนสุดของ app.js และห้ามเรียกอะไรที่ประกาศทีหลัง — ตอนมันทำงาน โค้ดข้างล่างอาจยังไม่ได้รันเลย
 *    อ่าน `data-state-ready` แทน `stateReady` เพราะ let ที่ยังไม่ถึงบรรทัดประกาศ อ่านแล้ว throw ซ้ำ
 * ⚠️ จับ ReferenceError ก่อนโหลดเสร็จ — นั่นคือรูปของ "ไฟล์ขาด" · หลังโหลดเสร็จไม่จับอะไรเลย
 *    การเด้งโหลดใหม่กลางที่คนกำลังคีย์คือการทำงานหาย
 * ⚠️ TypeError จับเฉพาะ "ระหว่างอ่านไฟล์" (ก่อน `scriptsRan`) — รูปของ "HTML ในแคชเก่ากว่าสคริปต์":
 *    element ใหม่ยังไม่มีในหน้า โค้ดที่ผูก listener ตอนโหลดได้ null แล้วทั้งไฟล์หยุด (Tess #156 รอบ 3 · เจ้าของเคาะ 14 ธ.ค. 2569)
 *    🚨 ห้ามขยายไปถึงช่วงวาดจอใน openState() — ตรงนั้น TypeError มักมาจากข้อมูลจริงที่มีค่าแปลก
 *    การโหลดใหม่ไม่ช่วย และจอขาวบังทั้งหน้าแย่กว่าหน้าที่ใช้ได้บางส่วน + toast (ผู้ตรวจ #99) */
const BOOT_RELOAD_KEY = 'tue_order_tracker_v1:bootReload';
function bootFailed(err){
  const root = document.documentElement.dataset;
  if(root.stateReady === '1') return;
  if(!(err instanceof ReferenceError) && !(err instanceof TypeError && root.scriptsRan !== '1')) return;
  let last = 0;
  try{ last = Number(sessionStorage.getItem(BOOT_RELOAD_KEY)) || 0; }catch(e){ /* อ่านธงไม่ได้ = ถือว่ายังไม่เคยลอง */ }
  if(Date.now() - last > 5*60*1000){
    // เก็บธงไม่ได้ = กันวนไม่ได้ → ขึ้นข้อความเลย ดีกว่าโหลดซ้ำไม่รู้จบ
    try{ sessionStorage.setItem(BOOT_RELOAD_KEY, String(Date.now())); }catch(e){ showBootFailed(); return; }
    location.replace(location.pathname + '?_v=' + Date.now() + location.hash);
    return;
  }
  showBootFailed();
}
function showBootFailed(){
  if(document.getElementById('bootFailed')) return;
  console.error('โปรแกรมโหลดไม่ครบชุด — โหลดใหม่แบบข้ามแคชไปแล้วหนึ่งครั้งก็ยังไม่หาย');
  document.body.insertAdjacentHTML('afterbegin', '<div id="bootFailed" style="position:fixed;inset:0;z-index:9999;background:#fff;color:#b00;padding:40px;font-size:22px;line-height:1.6">⛔ โปรแกรมโหลดมาไม่ครบ — <b>กด Ctrl+F5</b> แล้วรอสักครู่<br>ถ้ายังขึ้นข้อความนี้ให้แจ้งหัวหน้า<br>(ข้อมูลยังอยู่ในเครื่อง ไม่หาย)</div>');
}
window.addEventListener('error', e => bootFailed(e.error));
window.addEventListener('unhandledrejection', e => bootFailed(e.reason));

/* ---------- Basic helpers ---------- */
function uid(){ return 'r'+Date.now().toString(36)+Math.random().toString(36).slice(2,8); }
function escapeHtml(s){
  return String(s==null?'':s).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
/** เทียบข้อความสำหรับเรียงลำดับ — ครอบ String() ทั้งสองฝั่งเสมอ
 *
 *  ⚠️ **ค่าที่ซิงค์มาจาก Google Sheets เป็นค่าดิบของเซลล์** — `getValues()` แปลงกลับเป็นสตริงให้
 *     เฉพาะคอลัมน์วันที่ (`DATE_ONLY_COLS`) ช่องที่ "ดูเป็นตัวเลข" อย่าง P/N · สัปดาห์ ·
 *     รหัส PO ที่เป็นเลขล้วน จึงกลับมาเป็น number
 *     ตัวเลขไม่มีเมธอด localeCompare → throw ตอนเรียง ซึ่งทำให้ **ทั้งตารางไม่ขึ้นเลย**
 *     ไม่ใช่แค่แถวเดียวหาย · เครื่องที่นำเข้าไฟล์เองได้สตริง จึงไม่เจอ
 *     เจอเฉพาะเครื่องที่ดึงจากเซิร์ฟเวอร์ (CLAUDE.md §8.2 บันทึกกับดักนี้ไว้ตั้งแต่ 1 ก.ย. 2026)
 *
 *  null/undefined ก็ throw เหมือนกัน จึงแปลงเป็นค่าว่างให้ด้วย
 *
 *
 *  ⚠️ **ที่เรียก localeCompare ตรง ๆ ไม่ได้พลาด — มันปลอดภัยด้วยสองเหตุคนละแบบ**
 *     · `fgRows()` กับรายงาน Excel — ครอบ `String()` ตอนสร้างกลุ่มแล้ว ค่าในแถวจึงเป็นสตริงเสมอ
 *     · ช่องวันที่กับ timestamp — ฝั่งเซิร์ฟเวอร์แปลงกลับเป็นสตริงให้ (`DATE_ONLY_COLS` ใน .gs)
 *     สองแบบนี้ดีกว่ามาครอบตอนเรียง เพราะความเป็นสตริงถูกรับประกันตั้งแต่ต้นทาง
 *     **ที่เหลือคือที่อ่านค่าจาก order ตรง ๆ ซึ่งไม่มีใครรับประกันชนิดให้ — ต้องใช้ cmpText** */
function cmpText(a, b){
  return String(a == null ? '' : a).localeCompare(String(b == null ? '' : b));
}

/* ⚠️ ตัวจัดรูปเก็บไว้บนตัวฟังก์ชันเอง ไม่สร้างใหม่ทุกครั้ง — toLocaleString('en-US') สร้าง Intl ใหม่ทุกการเรียก
   วัดได้ ~10µs ต่อครั้ง (1,400 ครั้ง ≈ 15ms) ซึ่งเป็นต้นทุนหลักของรายการท้ายพาเนลวงกลม 700 แถว (11 ธ.ค. 2569)
   ผลลัพธ์เหมือนเดิมทุกตัวอักษร: สเปกนิยาม toLocaleString ให้เท่ากับ Intl.NumberFormat(locale).format
   ⚠️ ไม่ใช้ const ระดับบนสุด — โค้ดที่เรียก numFmt ก่อนถึงบรรทัดประกาศจะติด TDZ */
function numFmt(n){
  const f = numFmt.f || (numFmt.f = new Intl.NumberFormat('en-US'));
  return f.format(Number(n)||0);
}

let toastTimer=null;
function toast(msg){
  const el=document.getElementById('toast');
  if(!el) return;
  el.textContent=msg; el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>el.classList.remove('show'), 3200);
}

function downloadBlob(content, filename, type){
  const blob = new Blob([content], {type});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href=url; a.download=filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(url), 3000);
}

/* ---------- Processes ---------- */
// Shipping is tracked as the last daily-recorded stage (goods ship out incrementally, same as
// production stages), sitting downstream of Inspection.
// Support แทรกเป็นขั้นที่ 3 ระหว่าง Assembly กับ Inspection (issue #17) — ยังไม่มีชื่อไทยตามที่เจ้าของสั่ง
// ที่มาของยอดส่งของ เขียนไว้ในช่อง note ของ record
// ⚠️ ห้ามเปลี่ยนข้อความสองอันนี้ — มันถูกใช้เป็นตัวแยกแหล่งที่มาในตารางแก้ไขรายการ
const SOURCE_SHIP_IMPORT = 'นำเข้าจากใบส่งงาน';
const SOURCE_DELIVERY = 'จากใบส่งสินค้า';

/** เหตุผลสำเร็จรูปของช่องหมายเหตุในหน้าคีย์ยอดรายวัน (เจ้าของเลือกชุดนี้ 27 ต.ค. 2026)
 *  ⚠️ **ที่เดียวที่กำหนดรายการ** — แก้ที่นี่แล้วทั้งโปรแกรมเปลี่ยนตาม (แบบเดียวกับ DEFAULT_PROCESSES)
 *
 *  ⚠️ **ห้ามมีค่าใดซ้ำกับ SOURCE_SHIP_IMPORT หรือ SOURCE_DELIVERY สองบรรทัดข้างบน**
 *     ช่อง `note` ช่องเดียวกันนี้ถูกใช้บอก "ที่มาของยอด" ด้วย — คอลัมน์แหล่งที่มาในหน้าแก้ไขรายการ
 *     กับตัวกรองของมันตัดสินจากค่านี้ตรง ๆ · **ผลของการซ้ำไม่เหมือนกันสองคำ**
 *       ซ้ำกับ SOURCE_DELIVERY    → แหล่งที่มาแสดงผิดเป็น "ใบส่งสินค้า" แต่ยังอยู่ในตัวกรอง "กรอกมือ"
 *       ซ้ำกับ SOURCE_SHIP_IMPORT → หายจากตัวกรอง "กรอกมือ" ไปเลย เพราะตัวกรองนั้นคัดด้วยคำนี้คำเดียว
 *     ทั้งคู่พังแบบเงียบและตามหายาก · มีเทสคุมทั้งสองคำ
 *
 *  ⚠️ **ทางที่คนหน้างานใช้จริงคือเลื่อนหา ไม่ใช่พิมพ์** (เจ้าของยืนยัน 30 ต.ค. 2026 —
 *     พนักงานพิมพ์ภาษาไทยหาไม่ได้) · **รายการจึงต้องสั้นพอให้กวาดตาหาได้** เก้าคำถือว่ายังไหว
 *     ตามที่เจ้าของเคาะ · จะเพิ่มคำเรื่อย ๆ จนยาวเกินกวาดตาไม่ได้ ต้องถามเจ้าของก่อน
 *
 *     type-ahead (พิมพ์ตัวอักษรเพื่อกระโดด) ยังทำงาน — แปดคำแรกขึ้นต้นไม่ซ้ำกัน (เ ข ร ค ห ง ผ อ)
 *     ส่วนคำที่เก้า `NOTE_CLEARED` ขึ้นต้น เ ซ้ำกับ `เครื่องเสีย` จึงต้องกด เ สองครั้ง
 *     **เจ้าของรับข้อนี้แล้ว 30 ต.ค. 2026** เพราะทางนั้นไม่ใช่ทางที่หน้างานใช้ —
 *     อย่าเอาเรื่องตัวอักษรซ้ำมาเป็นเหตุผลขวางการตั้งชื่อคำใหม่อีก
 *     (ของเดิมเคยเขียนว่า type-ahead "เป็นทางที่คนใช้จริง" ซึ่งเป็นการเดาของ agent ไม่ใช่ข้อเท็จจริง)
 *
 *  เพิ่ม/แก้คำได้ตามปกติ แต่ **คำที่เคยถูกเลือกไว้แล้วจะยังอยู่ในข้อมูล** — หน้าจอจึงต้อง
 *  แสดงค่าเดิมที่ไม่อยู่ในรายการได้ด้วย ไม่ใช่ทำให้มันหายไปเงียบ ๆ (ดู renderEntryTable) */
const ENTRY_NOTES = ['เครื่องเสีย', 'ขาดวัตถุดิบ', 'รองาน/รอชิ้นส่วนจากขั้นก่อน', 'คนไม่พอ',
                     'หยุดงาน/วันหยุด', 'งานแก้ไข/ซ่อม', 'ผลิตเกินแผน', 'อื่น ๆ', 'เคลียร์แล้ว'];

/** คำปิดเรื่องของช่องหมายเหตุ (เจ้าของเลือก 29 ต.ค. 2026)
 *
 *  เหตุผลที่ใส่ไว้วันหนึ่ง **สืบทอดไปแสดงในวันถัด ๆ ไป** จนกว่าจะมีคนเปลี่ยนหรือกดปิด
 *  (เจ้าของสั่ง — ของเดิมหายทุกครั้งที่เปลี่ยนวัน เพราะหมายเหตุผูกกับ `orderId|process|date`)
 *  คำนี้คือตัวปิด · เป็นสมาชิกของ `ENTRY_NOTES` เหมือนคำอื่น จึงถูกบันทึกลงรายการของวันที่กดปิด
 *  = **มีหลักฐานว่าปิดเมื่อไหร่** ต่างจากการล้างเป็นค่าว่าง ซึ่งแยกจาก "ยังไม่เคยใส่" ไม่ออก
 *
 *  ⚠️ **ได้ "เมื่อไหร่" เสมอ แต่ไม่ได้ "ใคร" เสมอ** — ปิดบนแถวที่มีรายการอยู่แล้ว (กรณีส่วนใหญ่
 *     เพราะคนคีย์ยอดก่อน) `saveEntryNote()` ไม่ทับ `deviceName` โดยตั้งใจ ชื่อที่เห็นจึงเป็นของ
 *     คนที่คีย์ยอด ไม่ใช่คนที่กดปิด · ได้ชื่อคนปิดเฉพาะตอนที่การปิดสร้างแถวใหม่ขึ้นมาเอง
 *     (ผู้ตรวจ #117 ทักว่าคอมเมนต์สองที่ในไฟล์นี้ขัดกันเรื่องนี้) · จะเก็บ "ใครปิด" ให้ครบ
 *     ต้องเพิ่มคอลัมน์ = แก้ contract การซิงค์ + redeploy ซึ่งต้องถามเจ้าของก่อน (§7)
 *
 *  ⚠️ ขึ้นต้นด้วย "เ" ซ้ำกับ `เครื่องเสีย` จึงต้องกด เ สองครั้งถ้าใช้ type-ahead
 *     **เจ้าของรับข้อนี้แล้ว 30 ต.ค. 2026** เพราะหน้างานเลื่อนหา ไม่ได้พิมพ์ (ดูบล็อกข้างบน)
 *     อย่ายกเรื่องตัวอักษรซ้ำมาเป็นเหตุผลเปลี่ยนคำนี้อีก — ถ้าจะเปลี่ยน ต้องมีเหตุผลอื่น
 *     และเป็นการตัดสินใจเรื่องถ้อยคำของเจ้าของ · แก้ได้ที่บรรทัดนี้จุดเดียว */
const NOTE_CLEARED = 'เคลียร์แล้ว';
/** ความยาวสูงสุดของเหตุผล — 11 ธ.ค. 2569 เจ้าของให้พิมพ์เหตุผลเองได้ (กลับคำ 30 ต.ค. ข้างบน)
 *  ชุดนี้ทยอยเข้าเป็นใบ · ใบนี้ทำแค่ตัวบันทึก หน้าจอยังเป็นช่องเลือกจนกว่าใบถัดไปจะเข้า */
const NOTE_MAX = 100;
/** วิธีแก้ของหัวหน้า (`fixNote`) · ชื่อผู้กรอก (`noteBy` `fixBy`) — หน้าต่างเหตุผล 13 ธ.ค. 2569
 *  ชื่อเป็นข้อความที่พิมพ์เอง ไม่ใช่การพิสูจน์ตัวตน (plan ไม่มีล็อกอินรายคน) */
const FIX_MAX = 200;
const NAME_MAX = 40;

/* ---------- รายการขั้นการผลิต — มีที่เดียวคือ DEFAULT_PROCESSES (INVARIANTS A3) ----------
 * เจ้าของสั่ง 12 ก.ย. 2026 ให้เพิ่มขั้นได้จากในโปรแกรม
 * ข้างล่างคือห้าขั้นตั้งต้น · ขั้นที่เพิ่ม/เปลี่ยนชื่อ/ซ่อนจากหน้าจัดการขั้น ซิงค์มาเก็บใน state.processes
 * แล้วรวมกับห้าขั้นนี้ใน composeProcesses() — ทุกจุดในโปรแกรมอ่านผลรวมนั้น ไม่ได้อ่านรายการนี้ตรง ๆ
 *
 *   id             ค่าที่เก็บใน record.process · ห้ามเปลี่ยนเด็ดขาด (A2) — ยอดเก่าจะหลุดจากขั้นนั้นทั้งหมด
 *   label          ชื่อเต็ม · ปุ่มเลือกขั้น หัวคอลัมน์สะสม กราฟ
 *   short          ชื่อสั้น · **โผล่หกที่ ไล่ของจริงด้วย `grep -n '\.short\b' app.js`**
 *                  แกนของกราฟ PO · ป้ายสถานะล่าช้า (`ptext 'late'` — ตั้งแต่ 13 พ.ย. 2569
 *                  ไม่ได้อยู่บนจอแล้ว แต่อยู่ใน `title` ของช่อง Aging หน้ายอดรายวันทุกขั้น) ·
 *                  คอลัมน์ "ขั้นที่เพี้ยน"
 *                  ของรายการย้อนแย้ง · **สองบรรทัดในกล่องใบที่ล่าช้า** ("ค้างที่…" กับ
 *                  "เลยกำหนด… มา N วัน" ซึ่งเป็นคนละขั้นกันได้จริง ดู CLAUDE.md) ·
 *                  หัวคอลัมน์ของรายงาน Excel · และคอลัมน์ชื่อสั้นในตารางจัดการขั้นเอง
 *                  ⚠️ ข้อความใน `prompt` ตอนเปลี่ยนชื่อต้องตรงกับรายการนี้ — คนที่มาแก้โค้ด
 *                     อ่านคอมเมนต์นี้ก่อน `prompt` (ผู้ตรวจ #134 รอบ 13 ทักว่าสองที่ไม่ตรงกัน)
 *   defaultOffset  วันกำหนดส่งตั้งต้นนับจากวันสั่ง · null = ยังไม่กำหนด ไม่ตัดสินล่าช้า (A4)
 *   offsetInputId  id ของช่องกรอกวันในหน้าตั้งค่า — ห้าขั้นเดิมคง id เดิมไว้ ขั้นใหม่ได้ off-<id>
 *   text           คำเฉพาะของขั้นนั้น (มีแค่ขั้นส่งของ) · ขั้นอื่นประกอบจากชื่อสั้นใน ptext()
 *
 * ⚠️ inspection กับ shipping ต้องอยู่ท้ายสุดเสมอ และห้ามเปลี่ยน id
 *    หน้า FG (inspection − shipping) ใบส่งของ แผงเทียบ Call In สถานะส่งครบ ผูกกับสอง id นี้ตรง ๆ
 *
 * ⚠️ สีของแต่ละขั้นเก็บที่นี่ที่เดียว แต่ถูกอ่านหลายที่ — รายชื่อฉบับเดียวอยู่ที่ CLAUDE.md ย่อหน้า "สีขั้นโผล่สี่ที่"
 *    (ไม่นับเลขซ้ำที่นี่ — เคยนับไม่ตรงกันสองฉบับ · Tess #158) เพิ่มที่ใหม่ให้แก้ย่อหน้านั้น
 *    เดิมสีถูกเขียนไว้สองที่ แก้ที่เดียวแล้วอีกที่ค้างไว้ = คำอธิบายชี้ผิดแท่ง โดยไม่มีอะไรฟ้อง */
const DEFAULT_PROCESSES = [
  {id:'winding',    label:'Winding/Trimming',  short:'Winding',    icon:'🌀', color:'#2a78d6', defaultOffset:10,   offsetInputId:'offW'},
  {id:'assembly',   label:'Assembly',          short:'Assembly',   icon:'🔧', color:'#eb6834', defaultOffset:17,   offsetInputId:'offA'},
  {id:'support',    label:'Support',           short:'Support',    icon:'🧩', color:'#1baf7a', defaultOffset:null, offsetInputId:'offSup'},
  {id:'inspection', label:'Inspection',        short:'Inspection', icon:'🔍', color:'#dfa800', defaultOffset:24,   offsetInputId:'offI'},
  {id:'shipping',   label:'ส่งของ (Shipping)', short:'Shipping',   icon:'🚚', color:'#d6409f', defaultOffset:28,   offsetInputId:'offS',
    /* ⚠️ เจ้าของสั่งเปลี่ยนชื่อ 7 พ.ย. 2026 — เลขนี้คือของที่ผ่าน Inspection แล้วแต่ยังไม่ส่ง
     *    ซึ่งเป็นนิยามเดียวกับหน้ายอดคงคลัง FG · ชื่อเดิม "WIP รอส่งของ" อ่านไม่ออกว่าเป็นของในคลัง
     *    ⚠️ **คู่เทียบที่ยังอยู่จริงคือคอลัมน์ `ยอด FG คงคลัง` ของรายงาน Excel** (`waitExport`)
     *       ไม่ใช่แถวในบัญชีของค้าง ซึ่งถูกลบไปพร้อมแท็บ Dashboard เมื่อ 12 พ.ย. 2569
     *       (ฉบับก่อนหน้าของคอมเมนต์นี้ยังอ้างแถวนั้น — ผู้ตรวจ #134 รอบ 6 ทัก)
     *    ⚠️ **ตัวเลขสองที่ไม่เท่ากันได้** — คอลัมน์ในรายงานคิด `Math.max(0, inspection − shipping)`
     *       **ต่อใบ** แล้วค่อยรวม · หน้า FG โชว์ยอดดิบรวมของ P/N + หน่วย (ตั้งใจ ดู fgRows)
     *       ใบที่ส่งเกินยอดที่ผ่าน Inspection จึงถูกครอบที่ 0 ในรายงาน แต่ติดลบได้ที่หน้า FG
     *       ชื่อเหมือนกันแล้วยิ่งต้องเขียนกำกับไว้ */
    /* ⚠️ เคยมี `headHtml` · `wait` · `waitCard` อยู่ตรงนี้ด้วย — ทั้งสามใช้เฉพาะหัวคอลัมน์
     *    ตัวกรอง "ค้างอยู่ที่ขั้น" และแถวบัญชีของค้าง ซึ่งถูกลบไปพร้อมแท็บ Dashboard
     *    เมื่อ 12 พ.ย. 2569 · ลบออกด้วยกันเพื่อไม่ให้เหลือคำที่ไม่มีใครแสดง (ผู้ตรวจ #134 รอบ 4)
     *    `waitExport` ยังอยู่ เพราะรายงาน Excel ยังใช้ */
    text:{late:'เกินกำหนดส่งของ',
          waitExport:'ยอด FG คงคลัง', deadlineExport:'กำหนดส่งของ', offset:'กำหนดส่งของ (+วัน)'}}
];
/* ⚠️ อ็อบเจกต์ข้างล่างเป็นตัวเดิมตลอดอายุหน้า — applyProcessList() ล้างแล้วเติมค่าลงตัวเดิม
 *    ห้ามเปลี่ยนเป็น let แล้วสร้างใหม่ ฟังก์ชันทั้งแอปอ้างตัวแปรพวกนี้ไว้ตรง ๆ
 *
 *   PROCESS_LIST   ทุกขั้นเรียงตามสายการผลิต รวมขั้นที่ซ่อน — หน้าจัดการขั้นใช้
 *   PROCESSES      id ของขั้นที่แสดงอยู่ — ตัวคิดยอด ตาราง กราฟ ปุ่มเลือกขั้น ใช้ตัวนี้ ขั้นที่ซ่อนจึงไม่ถูกนับ
 *   MAIN_PROCESSES id ของขั้นที่อยู่ใน "สายการผลิต" — PROCESSES ที่ตัดขั้นนับแยกออก (ดูข้างล่าง)
 *   PROCESS_BY_ID  ทุกขั้นที่รู้จักรวมขั้นที่ซ่อน — ตัวเตือนขั้นแปลกหน้าใช้ตัวนี้ ขั้นที่ซ่อนจึงไม่ถูกเตือน
 *
 * ⚠️ ขั้นนับแยก (standalone) — เจ้าของสั่ง 20 ก.ย. 2026
 *    ขั้นที่ยอดไม่เกี่ยวกับสายหลักเลย (งานซ่อม งานนอกแผน) คีย์ยอดเก็บไว้ดูย้อนหลังได้
 *    แต่ไม่ได้ไหลมาจากขั้นไหนและไม่ได้ไหลไปขั้นไหน
 *
 *    **ที่ไหนที่แปลว่า "สายการผลิต" ต้องใช้ MAIN_PROCESSES ไม่ใช่ PROCESSES**
 *    คือ ขั้นก่อนหน้า · ตัวจับข้อมูลย้อนแย้ง · กราฟยอดค้างรายวัน · คอลัมน์ WIP ในรายงาน ·
 *    ลูปตัดสินล่าช้าใน computeStatus ·
 *    ขั้นตั้งต้น/ขั้นที่ตกกลับของสองหน้าที่เลือกขั้น (currentProcess · dayProcess) · #processFlow
 *    ⚠️ รายการนี้เคยขาดสามข้อหลัง (ผู้ตรวจ #123 รอบ 15) — รายการที่ขาดอ่านได้ว่า "ที่อื่นไม่เกี่ยว"
 *    เอา PROCESSES ไปใช้ตรงนั้นแล้วขั้นนับแยกจะกลายเป็นขั้นก่อนหน้าของขั้นถัดไป
 *    ยอดมันถูกเทียบกับสายหลักจนขึ้น "ข้อมูลย้อนแย้ง" ตลอด และถูกตัดสินล่าช้าทุกใบ
 *    เพราะยอดของมันไม่มีทางถึง orderQty ซึ่งเป็นเกณฑ์ของสายหลัก
 *
 *    ส่วนที่เหลือใช้ PROCESSES ตามเดิม — ปุ่มเลือกขั้นทั้งสองหน้า คอลัมน์สะสม กราฟ PO
 *    กราฟยอดผลิตรายวัน ช่องตั้งวันกำหนด และการซิงค์ · ขั้นนับแยกจึงมีกำหนดวันของตัวเองได้
 *    แค่ไม่ถูกตัดสินล่าช้า
 *    (เคยนับ "การแยกทัน/เกินกำหนด" ไว้ด้วย — `buildCumSplitMap()` ถูกลบพร้อมแท็บแดชบอร์ด
 *     เมื่อ 12 พ.ย. 2569 และไม่มีโค้ดไหนแยกทัน/เกินอีกเลย · `INVARIANTS.md` A3 ถูกตามไปแก้
 *     ตั้งแต่รอบ 4 แต่คอมเมนต์ฝาแฝดบรรทัดนี้ค้างไว้ — ผู้ตรวจ #134 รอบ 14)
 *    (ห้าขั้นตั้งต้นเป็นสายหลักเสมอ — composeProcesses ไม่รับ standalone ที่ส่งมาทับขั้นเหล่านั้น) */
const PROCESS_LIST = [];
const PROCESSES = [];
const MAIN_PROCESSES = [];
const PROCESS_BY_ID = {};
const PROCESS_LABELS = {};
const PROCESS_COLORS = {};
const PREV_PROCESS = {};
const LOCKED_PROCESS_IDS = ['inspection', 'shipping'];
const DEFAULT_BY_ID = Object.fromEntries(DEFAULT_PROCESSES.map(p=>[p.id, p]));
/* สีของขั้นที่เพิ่มจากหน้าจัดการขั้น — หยิบสีแรกที่ยังไม่มีขั้นไหนใช้ (ตัวจับคลิก btnProcessAdd)
 * ⚠️ สองหัวแรกคือสีขั้นที่ 6 กับ 7 — วัดมาคู่กับห้าขั้นข้างบน ห้ามสลับลำดับหรือแทรกอะไรก่อน
 *    ตัวถัดไปเป็นสีเก่าที่ยังห่างจากทุกสีข้างบนเกิน 8 (วัดแล้ว) แต่ไม่ได้วัดกันเอง
 *    ตัดออกสามสี — #dc2626 คือสี var(--red) ที่แอปใช้เป็นป้าย "ล่าช้า" อยู่แล้ว (สีเดียวกันเป๊ะ ขั้นที่เพิ่มจะอ่านเหมือนป้ายล่าช้า)
 *    ส่วน #059669 กับ #ea580c ชนกับสีของ Support กับ Assembly */
const PROCESS_PALETTE = ['#8e24aa', '#008300', '#be185d', '#0d9488', '#9333ea', '#ca8a04', '#4f46e5'];
const PROCESS_AUDIT_KEYS = ['addedBy', 'addedAt', 'updatedBy', 'updatedAt'];

/** รูปของรายการขั้นที่รับได้ — กฎเดียวกับ processListError ใน google-apps-script.gs
 *  (ยกเว้นห้ามลบขั้น ซึ่งต้องเทียบกับของเดิมบนเซิร์ฟเวอร์ ฝั่งนั้นตรวจให้) */
function validProcessList(list){
  if(!Array.isArray(list) || !list.length) return false;
  const ids = list.map(p=>p && p.id);
  if(new Set(ids).size !== ids.length) return false;
  const ok = list.every(p=> p && typeof p.id === 'string' && /^[a-z][a-z0-9_]{1,23}$/.test(p.id)
    && typeof p.label === 'string' && p.label.trim() && p.label.length <= 40);
  return ok && ids.slice(-LOCKED_PROCESS_IDS.length).join(',') === LOCKED_PROCESS_IDS.join(',');
}

/** รวมรายการขั้นที่ซิงค์มา (null = ยังไม่เคยมีใครแก้) เข้ากับห้าขั้นตั้งต้น — คืนรายการเต็มรวมขั้นที่ซ่อน
 *  ⚠️ ขั้นตั้งต้นเอาคำเฉพาะ (text · offsetInputId · ไอคอน · สี) จากโค้ดเสมอ ที่ซิงค์มาเปลี่ยนได้แค่ชื่อกับซ่อน
 *  ⚠️ inspection กับ shipping ล็อก — เปลี่ยนชื่อหรือซ่อนไม่ได้ แม้ข้อมูลที่ซิงค์มาจะบอกให้ทำ */
function composeProcesses(stored){
  if(!validProcessList(stored)) return DEFAULT_PROCESSES.map(d=>Object.assign({}, d, {hidden:false}));
  const audit = s => Object.fromEntries(PROCESS_AUDIT_KEYS.filter(k=>s[k]).map(k=>[k, s[k]]));
  const out = stored.map((s, i)=>{
    const base = DEFAULT_BY_ID[s.id];
    if(base && LOCKED_PROCESS_IDS.includes(s.id)) return Object.assign({}, base, {hidden:false});
    if(base) return Object.assign({}, base, {label:s.label, short:s.short || base.short, hidden:!!s.hidden}, audit(s));
    return Object.assign({id:s.id, label:s.label, short:s.short || s.label, icon:s.icon || '🔹',
      color:s.color || PROCESS_PALETTE[i % PROCESS_PALETTE.length], defaultOffset:null,
      hidden:!!s.hidden, standalone:!!s.standalone}, audit(s));
  });
  // ขั้นตั้งต้นที่หายจากรายการ (เซิร์ฟเวอร์ห้ามลบ จึงไม่ควรเกิด) ใส่คืนก่อน inspection — กันยอดของขั้นนั้นหลุด
  DEFAULT_PROCESSES.forEach(d=>{
    if(!out.some(p=>p.id===d.id)) out.splice(out.findIndex(p=>p.id==='inspection'), 0, Object.assign({}, d, {hidden:false}));
  });
  return out;
}

function applyProcessList(list){
  PROCESS_LIST.length = 0;
  PROCESSES.length = 0;
  MAIN_PROCESSES.length = 0;
  [PROCESS_BY_ID, PROCESS_LABELS, PROCESS_COLORS, PREV_PROCESS].forEach(o=>Object.keys(o).forEach(k=>{ delete o[k]; }));
  list.forEach(p=>{
    PROCESS_LIST.push(p);
    PROCESS_BY_ID[p.id] = p;
    PROCESS_LABELS[p.id] = p.label;
    PROCESS_COLORS[p.id] = p.color;
    if(!p.hidden) PROCESSES.push(p.id);
    if(!p.hidden && !p.standalone) MAIN_PROCESSES.push(p.id);
  });
  /* ขั้นก่อนหน้าไล่ตามสายหลักเท่านั้น — ขั้นนับแยกไม่มีขั้นก่อนหน้า (null)
   * และไม่เป็นขั้นก่อนหน้าของใคร ขั้นที่อยู่ถัดจากมันจึงข้ามไปเอาขั้นสายหลักตัวก่อน */
  PROCESSES.forEach(p=>{ PREV_PROCESS[p] = null; });
  MAIN_PROCESSES.forEach((p, i)=>{ if(i) PREV_PROCESS[p] = MAIN_PROCESSES[i-1]; });
}
applyProcessList(composeProcesses(null));
function emptyCum(){ return Object.fromEntries(PROCESSES.map(p=>[p, 0])); }
const offsetInputId = d => d.offsetInputId || ('off-' + d.id);

/** ข้อความของขั้นในแต่ละที่ — คืนเป็นข้อความล้วน ผู้เรียกต้อง escapeHtml เองก่อนต่อเป็น HTML
 *  ⚠️ ชื่อขั้นจะมาจากหน้าจัดการขั้นในใบถัดไป ใครพิมพ์อะไรไว้ต้องไม่กลายเป็นโค้ดบนจอ */
function ptext(id, kind){
  const d = PROCESS_BY_ID[id] || {id, label:id, short:id};
  if(d.text && d.text[kind]) return d.text[kind];
  switch(kind){
    case 'late': return 'ล่าช้า ' + d.short;
    case 'waitExport': return 'WIP หน้า ' + d.short;
    case 'deadlineExport': return 'Deadline ' + d.short;
    case 'cumExport': return 'สะสม ' + d.short;
    case 'offset': return d.label + ' (+วัน)';
    default: return d.label;
  }
}
/** คู่ขั้นที่ยอดสะสมย้อนแย้งของใบเดียว — ขั้นถัดไปมากกว่าขั้นก่อนหน้า ซึ่งเป็นไปไม่ได้
 *  ⚠️ **เกณฑ์ของความย้อนแย้งอยู่ที่นี่ที่เดียว** hasOrderAnomaly() เรียกตัวนี้ ไม่ได้เขียนเงื่อนไขเอง
 *     เขียนสองชุดเมื่อไหร่ แถบเตือนจะนับได้เลขหนึ่ง แล้วรายการที่กางออกมาได้อีกเลขหนึ่ง
 *     ซึ่งทำให้คนเลิกเชื่อทั้งแถบ (แถบบอก 22 PO แล้วกางได้ 21 แถว)
 *  ใช้ MAIN_PROCESSES ไม่ใช่ PROCESSES — ขั้นนับแยกไม่ได้ไหลมาจากขั้นไหน (A3 · A5) */
function orderAnomalyPairs(c){
  const out = [];
  MAIN_PROCESSES.forEach((p, i)=>{
    if(!i) return;
    const prev = MAIN_PROCESSES[i-1], cur = c[p]||0, bef = c[prev]||0;
    if(cur > bef) out.push({ prev, p, cur, bef, over: cur - bef });
  });
  return out;
}
/** ใบนี้มียอดสะสมย้อนแย้งมั้ย = คีย์ข้ามขั้นหรือคีย์ผิด */
function hasOrderAnomaly(c){
  return orderAnomalyPairs(c).length > 0;
}

// ฟิลด์ที่เก็บ "วันปฏิทินล้วน" (YYYY-MM-DD) — ต้อง normalize ทุกครั้งที่รับค่าจากภายนอก
// (อย่าใส่ importedAt/createdAt/updatedAt ที่นี่ — พวกนั้นต้องคง timestamp ISO เต็มไว้)
/** คอลัมน์ที่เก็บ "วันปฏิทินล้วน" แยกตามตาราง — ต้องตรงกับ DATE_ONLY_COLS ใน google-apps-script.gs
 *
 *  ⚠️ ลืมเติมฝั่งใดฝั่งหนึ่งแล้ว Sheets จะแปลงสตริงวันที่เป็นเซลล์ชนิดวันที่ให้เอง
 *     พออ่านกลับมาจะได้ Date object แทนสตริง แล้วการคำนวณ deadline ฝั่งแอปจะพัง (INVARIANTS หมวด C)
 *     เป็นบั๊กเงียบคลาสเดียวกับ planSupport — tests/sync-contract.spec.js เทียบสองฝั่งให้แล้ว */
const SYNC_DATE_COLS = {
  Orders: ['orderDate','planWinding','planAssembly','planSupport','planInspection'],
  Records: ['date'],
  DeliveryNotes: ['date'],
  DeliveryLog: ['date'],
  // 🚨 checkedAt เป็น timestamp ห้ามอยู่ที่นี่ (C1) — ถูกตัดเหลือวันแล้วเวลาลงชื่อหาย · หากล่องด้วย id เท่านั้น ห้ามประกอบจาก date
  DayChecks: ['date']
};
// ชื่อเดิมอ้างจากรายการเดียวข้างบน ไม่ใช่ประกาศซ้ำ — มีที่เดียวจึงหลุดจากกันไม่ได้
const ORDER_DATE_FIELDS = SYNC_DATE_COLS.Orders;
const RECORD_DATE_FIELDS = SYNC_DATE_COLS.Records;
const DELIVERY_DATE_FIELDS = SYNC_DATE_COLS.DeliveryNotes;

/* ---------- ใบส่งสินค้า ---------- */
/*
 * หนึ่งแถว = หนึ่งบรรทัดบนใบส่งสินค้า ไม่ใช่หนึ่งใบ
 * เก็บแบนแบบเดียวกับ records เพื่อให้ merge ด้วย id ได้เหมือนกันหมด
 * ถ้าเก็บ lines[] ซ้อนอยู่ในใบ จะ merge ทีละบรรทัดไม่ได้ และต้องยัด JSON ลงช่องเดียวใน Sheets
 *
 *   id · date · unit (TUE-U/TUE-H/TUE-T) · orderId · pn
 *   perBox · boxes · remainder   ยอดบรรจุตามฟอร์ม FM-ST-07
 *   remark (NEW/RETURN/REWORK) · billNo · deviceName · createdAt · updatedAt · voided
 *
 * ⚠️ ไม่เก็บ qty — เพราะมันคือ perBox*boxes+remainder อยู่แล้ว
 *    เก็บสองที่เมื่อไหร่ก็มีวันไม่ตรงกันเมื่อนั้น ให้คิดตอนใช้ทุกครั้ง
 *
 * orderId ว่างได้ — ในใบจริงมีบรรทัด RETURN/REWORK ที่ไม่มี PO แต่มี P/N
 */
function deliveryQty(l){
  const n = v => Number(v) || 0;
  return n(l.perBox) * n(l.boxes) + n(l.remainder);
}

/** แบ่งยอดรวมออกเป็น กล่องเต็ม + ชิ้นที่เหลือ ตามที่ฟอร์มเข้าใจ
 *
 *  ในฟอร์ม ช่อง "กล่อง" หมายถึงกล่องที่เต็ม และ "เศษ" หมายถึงชิ้นที่เหลือ ไม่ใช่กล่องที่เหลือ
 *  เพราะ Excel คิดเอง จำนวน/PCS = ต่อกล่อง × กล่อง + เศษ แล้วเลขนั้นคือจำนวนที่ลูกค้านับ
 *
 *  ถ้ายังไม่ได้บอกว่ากล่องละเท่าไหร่ ให้ทุกชิ้นเป็นเศษ — ผลคูณยังได้ยอดที่ถูกต้อง
 *  ใบที่ออกไปก่อนกรอกต่อกล่องจึงยังมีจำนวนถูก แค่ไม่บอกว่าแบ่งกี่กล่อง */
function canonicalPack(qty, perBox){
  const q = Math.max(0, Number(qty) || 0), p = Number(perBox) || 0;
  if(p <= 0) return {boxes: 0, remainder: q};
  return {boxes: Math.floor(q / p), remainder: q % p};
}

/** ซ่อมฟิลด์วันที่ในแถวเดียวให้เป็น YYYY-MM-DD · คืน true ถ้ามีการเปลี่ยนแปลงจริง */
function normalizeRowDates(row, fields){
  let changed = false;
  for(const f of fields){
    if(row[f]==null || row[f]==='') continue;
    const fixed = normalizeDateOnly(row[f]);
    if(fixed !== row[f]){ row[f] = fixed; changed = true; }
  }
  return changed;
}

/* ---------- State ---------- */
const STORAGE_KEY = 'tue_order_tracker_v1';
/* ⚠️ ที่เก็บหลักคือ IndexedDB ตั้งแต่ 9 ต.ค. 2026 — localStorage ได้ราว 5 MB และเต็มจริงที่หน้างานแล้ว
   เก็บเป็นข้อความ JSON ใต้คีย์เดิม (E1) เหมือน localStorage ทุกตัวอักษร ห้ามเก็บเป็นอ็อบเจ็กต์ตรง ๆ
   ไม่งั้น Date ที่หลุดเข้า state จะรอดข้ามการรีโหลดเป็น Date แทนที่จะเป็นข้อความเหมือนเดิม (C1)
   localStorage เหลือแค่: ต้นทางตอนย้ายครั้งแรก · ทางสำรองเมื่อเปิด IndexedDB ไม่ได้ · ค่าตั้งซิงค์ (SYNC_KEY) */
const IDB_NAME = 'tue_order_tracker', IDB_STORE = 'kv';
const LEGACY_COPY_KEY = STORAGE_KEY + ':localStorage';   // สำเนาดิบของ localStorage ตอนย้าย (ใน IndexedDB)
const MOVED_KEY = STORAGE_KEY + ':moved';   // ธงใน localStorage: เครื่องนี้ย้ายเข้า IndexedDB แล้ว · localStorage ว่างแล้ว
/* ฟอร์ม FM-ST-07 ที่เครื่องนี้จำไว้ — **คีย์ของตัวเอง ไม่ปนกับ state**
 * ถ้าไปอยู่ใน state ก้อนที่เขียนทุกครั้งที่คีย์ยอดจะโตขึ้นเป็นเมกะ แล้วชนเพดานพื้นที่
 * ซึ่งเคยเกิดมาแล้วตอนยังใช้ localStorage · และมันเป็นไฟล์ของเครื่องใครเครื่องมัน ห้ามซิงค์ */
const DN_TPL_KEY = STORAGE_KEY + ':dnTemplate';
let stateDb = null;      // null = ใช้ localStorage แบบเดิม
let stateReady = false;  // ก่อนโหลดเสร็จ ห้ามบันทึกและห้ามซิงค์ — ไม่งั้น state ว่างจะไปทับของจริง
let syncWaiting;         // มีคนขอซิงค์ระหว่างรอโหลด · ค่าคือ silent ที่ขอ (false ชนะ) · ซิงค์ให้ใน openState
function openStateDb(){
  return new Promise((ok, fail)=>{
    const r = indexedDB.open(IDB_NAME, 1);
    r.onupgradeneeded = ()=>r.result.createObjectStore(IDB_STORE);
    r.onsuccess = ()=>ok(r.result);
    r.onerror = ()=>fail(r.error);
  });
}
// fn ถูกเรียกทันที — put() คัดลอกค่า ณ ตอนเรียก และ transaction ทำงานตามลำดับที่สร้าง
function idbTx(mode, fn){
  return new Promise((ok, fail)=>{
    const tx = stateDb.transaction(IDB_STORE, mode), req = fn(tx.objectStore(IDB_STORE));
    tx.oncomplete = ()=>ok(req.result);
    tx.onerror = tx.onabort = ()=>fail(tx.error);
  });
}
function defaultState(){
  return {
    version:1,
    deviceName:'',
    // ค่าตั้งต้นมาจาก DEFAULT_PROCESSES · null = "ยังไม่กำหนด" → deadline ของขั้นนั้นเป็น null ไม่ตัดสินล่าช้า (A4)
    deadlineOffsets: Object.fromEntries(DEFAULT_PROCESSES.map(p=>[p.id, p.defaultOffset])),
    // รายการขั้นที่ซิงค์มาจากหน้าจัดการขั้นครั้งล่าสุด · null = ใช้ห้าขั้นตั้งต้น (ดู composeProcesses)
    processes: null,
    chartPref:{ mode:'14', from:'', to:'', hidden:[] }, // เครื่องนี้เท่านั้น ไม่ส่งขึ้น Google Sheets
    orders:[],
    records:[],
    deliveryNotes:[],
    deltaWip:[],
    // log การออกใบส่งสินค้า — ซิงค์ข้ามเครื่อง ต่างจาก importHistory ที่เป็นของเครื่องใครเครื่องมัน
    deliveryLog:[],
    // ชื่อผู้ตรวจรายวัน (ใบ 5ก · 13 ธ.ค. 2569) — แถวละกล่อง id = orderId|process|date · ชีต DayChecks
    dayChecks:[],
    importHistory:[]
  };
}
function loadState(raw){   // raw = ข้อความ JSON จาก IndexedDB · ไม่ส่งมา = อ่าน localStorage แบบเดิม
  try{
    if(raw === undefined) raw = localStorage.getItem(STORAGE_KEY);
    if(!raw) return defaultState();
    const parsed = JSON.parse(raw);
    const base = defaultState();
    return Object.assign(base, parsed, {
      deadlineOffsets: Object.assign({}, base.deadlineOffsets, parsed.deadlineOffsets||{}),
      processes: validProcessList(parsed.processes) ? parsed.processes : null,
      chartPref: Object.assign({}, base.chartPref, parsed.chartPref||{}),
      orders: Array.isArray(parsed.orders)? parsed.orders : [],
      records: Array.isArray(parsed.records)? parsed.records : [],
      deliveryNotes: Array.isArray(parsed.deliveryNotes)? parsed.deliveryNotes : [],
      deltaWip: Array.isArray(parsed.deltaWip)? parsed.deltaWip : [],
      deliveryLog: Array.isArray(parsed.deliveryLog)? parsed.deliveryLog : [],
      dayChecks: Array.isArray(parsed.dayChecks)? parsed.dayChecks : [],
      importHistory: Array.isArray(parsed.importHistory)? parsed.importHistory : []
    });
  }catch(e){ console.error('loadState failed', e); return defaultState(); }
}
/** ⚠️ ต้องมี try/catch — ถ้าพื้นที่เต็ม setItem จะ throw
 *  เดิมไม่มีใครดัก ทำให้ throw ทะลุกลางฟังก์ชันที่เรียก แล้วบรรทัดถัดไป (doSync/renderAll)
 *  ไม่ถูกเรียก · ที่แย่กว่านั้นคือถ้าเกิดตอนบูตใน migrateCorruptedDates แอปจะเปิดไม่ขึ้นเลย
 *  ยอมให้ข้อมูลในหน่วยความจำเดินต่อและบอกคนใช้ ดีกว่าตายเงียบหรือตายทั้งหน้า */
function saveState(){
  if(!stateReady) return false;
  if(stateDb){
    idbTx('readwrite', s=>s.put(JSON.stringify(state), STORAGE_KEY)).catch(e=>{
      console.error('saveState failed', e);
      toast('บันทึกลงเครื่องไม่สำเร็จ — พื้นที่เก็บข้อมูลอาจเต็ม กรุณา Export ไฟล์ข้อมูลเก็บไว้แล้วแจ้งหัวหน้า');
    });
    return true;
  }
  try{
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  }catch(e){
    console.error('saveState failed', e);
    toast('บันทึกลงเครื่องไม่สำเร็จ — พื้นที่เก็บข้อมูลอาจเต็ม กรุณา Export ไฟล์ข้อมูลเก็บไว้แล้วแจ้งหัวหน้า');
    return false;
  }
}

/** state จาก IndexedDB · ครั้งแรกของเครื่องนี้ย้ายจาก localStorage มาให้
 *  ⚠️ ลบ localStorage เฉพาะเมื่ออ่านกลับจาก IndexedDB ได้ตรงทุกตัวอักษรแล้ว และเก็บสำเนาดิบไว้ใต้ ':localStorage'
 *  ถ้ามีทั้งสองที่ (แท็บรุ่นเก่ายังเขียน localStorage อยู่) IndexedDB ชนะ ของ localStorage ไม่หาย อยู่ในสำเนาดิบ */
async function bootState(){
  try{
    stateDb = await openStateDb();
    const legacy = localStorage.getItem(STORAGE_KEY);
    if(legacy) await idbTx('readwrite', s=>s.put(legacy, LEGACY_COPY_KEY));
    const saved = await idbTx('readonly', s=>s.get(STORAGE_KEY));
    if(saved){ if(legacy) localStorage.removeItem(STORAGE_KEY); markMoved(); return loadState(saved); }
    const st = loadState(legacy), json = JSON.stringify(st);
    await idbTx('readwrite', s=>s.put(json, STORAGE_KEY));
    if(legacy && await idbTx('readonly', s=>s.get(STORAGE_KEY)) === json) localStorage.removeItem(STORAGE_KEY);
    markMoved();
    return st;
  }catch(e){
    stateDb = null;
    // ย้ายไปแล้ว = localStorage ว่าง · ถ้าเปิดแบบเดิมจะได้หน้าว่างให้คีย์ทับ แล้วของที่คีย์หายตอนบูตครั้งถัดไป
    if(localStorage.getItem(MOVED_KEY)){ console.error('เปิด IndexedDB ไม่ได้ ทั้งที่ข้อมูลย้ายไปอยู่ในนั้นแล้ว', e); return null; }
    console.error('เปิด IndexedDB ไม่ได้ — ใช้ localStorage แบบเดิม', e);
    return loadState();
  }
}
function markMoved(){ try{ localStorage.setItem(MOVED_KEY, '1'); }catch(e){ console.error('ตั้งธงย้ายไม่ได้', e); } }

/** เตรียม state ที่เพิ่งโหลด — ต้องรันหลังโหลดเสร็จเท่านั้น (openState) */
/* ── คลายใบที่คอลัมน์เลื่อน — บั๊ก ORDER_COLS (พบ 14 พ.ย. 2569) ─────────────────────
 * doPushRows เคยเขียนลงชีตด้วย "ตำแหน่ง" ขณะที่ planSupport ถูกแทรกไว้กลางรายการ
 * ค่าห้าช่องท้ายจึงหมุนเป็นวงกลม **ไม่มีค่าไหนตกขอบ** จึงคลายคืนได้ครบทุกตัว
 *     ช่องที่เห็นในชีต/ในเครื่อง   =  เก็บค่าจริงของ
 *     planInspection            →  planSupport
 *     status                    →  planInspection
 *     importedAt                →  status
 *     updatedAt                 →  importedAt
 *     planSupport               →  updatedAt
 *    (ห้าบรรทัดของตัวคลายข้างล่างคือด้านกลับของตารางนี้ อ่านคู่กันได้เลย)
 *    ⚠️ คอมมิตหนึ่งเคยลบตารางนี้ทิ้งเพราะเข้าใจว่า #136 ยกไปไว้ใน CLAUDE.md แล้ว —
 *       แต่ #136 ไม่ได้อยู่ในสายของใบนี้ ผลคือ **ข้อเท็จจริงชุดเดียวที่ใช้ตรวจโค้ดนี้หายไปทั้งชุด**
 *       และเหลือแต่ป้ายชี้ไปที่ที่ไม่มีอะไร (ผู้ตรวจ #138 จับได้) · **ยุบรวมเมื่อสองสายมาเจอกันแล้วเท่านั้น**
 *
 * 🔒 **เจ้าของสั่ง 14 พ.ย. 2569** — "ไล่กดทีละเครื่องไม่ไหว"
 *
 * 🚨🚨 **ห้ามมาร์ค _dirty ให้แถวที่คลาย — ห้ามเด็ดขาด** 🚨🚨
 *    ฉบับแรกของฟังก์ชันนี้มาร์ค แล้วตั้งใจให้รอบซิงค์ถัดไปดันค่าที่ถูกขึ้นชีต **ซึ่งทำข้อมูลพัง**
 *    doSync() push ก่อน pull และ mergeRowsInto() ไม่ทับแถวที่ _dirty (D3)
 *    → **สำเนาในเครื่องชนะของบนชีตเสมอ** แม้สำเนานั้นจะเก่ากว่า
 *    ฉากที่ผู้ตรวจ #138 รันแล้วผิดจริง: ชีตถือของล่าสุด `orderQty 2000 · voided TRUE`
 *    เครื่องถือสำเนาเก่าที่เลื่อนคอลัมน์ `1000 · false` → **เปิดโปรแกรมครั้งเดียว ชีตกลายเป็น 1000/false**
 *    = **ใบที่ยกเลิกไว้กลับมาเอง** แล้วกระจายต่อไปทุกเครื่องเพราะ push ได้ serverTime ใหม่
 *    ⚠️ เครื่องหน้างานถือของเก่าได้จริง เพราะช่วงที่บั๊กอยู่ คอลัมน์ updatedAt บนชีตรับค่าของ
 *       importedAt (ไม่ขยับ) ส่วน doPullRows กรองด้วยคอลัมน์นั้น → การแก้ที่ไม่แตะ importedAt
 *       (ยกเลิกใบ · ปุ่มคำนวณ Sub-Name ใหม่) **ไม่เคยไหลไปเครื่องอื่นเลย**
 *    ⚠️ มันยัง **กลับทิศ** กับปุ่ม "ดึงรายการทั้งหมดใหม่" ซึ่งใช้ serverWins = ให้ชีตชนะ
 *
 * 🔑 **หน้าที่ของฟังก์ชันนี้จึงเป็น "ซ่อมสิ่งที่เครื่องนี้แสดง" เท่านั้น ไม่ใช่ซ่อมชีต**
 *    ชีตซ่อมครั้งเดียวที่ต้นทาง (สคริปต์ของเจ้าของ) ซึ่งบัมป์ updatedAt ให้ทุกแถวที่แก้
 *    ทุกเครื่องจึง pull ของที่ถูกลงมาเองตามปกติ — ยังไม่ต้องไล่กดทีละเครื่องเหมือนเดิม
 *    และพอชีตถูกซ่อมแล้ว แถวที่ pull ลงมาก็ไม่เข้าลายเซ็นอีก ฟังก์ชันนี้จะเงียบไปเอง
 *
 * 🚨 **มีผู้เรียกสี่ที่ และทุกที่จำเป็น — ถอดที่ไหนก็เหลือรูที่นั่น**
 *    1. prepareState()          = แถวที่นอนอยู่ในเครื่องแล้ว (ต้องมาก่อนการซ่อมวันที่ ดูข้างล่าง)
 *    2. ต้น doSync() ก่อน push  = แถวที่ถูกมาร์ค _dirty ระหว่างที่โปรแกรมเปิดอยู่
 *       push จะเขียน o.updatedAt = serverTime ทับ **ช่องที่ถือ importedAt ตัวจริง**
 *       → วันนำเข้าหายถาวร และค่าผิดกระจายไปทุกเครื่อง
 *       🚨 **ข้อนี้เป็นด่านกันเหนียว — วันนี้ไม่มีฉากไหนไปถึงมัน และไม่มีเทสคุม**
 *          ถอดออกแล้วเทสทั้ง 15 ข้อของสองไฟล์ยังเขียว (ลองแล้ว) เพราะข้อ 1 · 3 · 4 ปิดทางเข้าครบแล้ว
 *          ตอนที่วัดว่ามันมีฟัน ยังไม่มีข้อ 4 ซึ่งคลายให้ก่อน doSync() จะวิ่ง
 *          **ห้ามถอดเพราะ "เทสไม่แดง"** — ประวัติของใบนี้คือการเจอทางที่ไม่มีใครคิดถึงทีละทาง
 *          และมันราคาหนึ่งบรรทัด (หลักเดียวกับด่านตกกลับของ dayProcess ที่ CLAUDE.md จดไว้)
 *    3. หลัง mergeRowsInto ของ Orders = แถวที่ **เพิ่งถูกดึงลงมา**
 *       ไม่งั้นของที่ดึงมาระหว่างเปิดโปรแกรมค้างอยู่จะยังโชว์ค่าเลื่อนจนกว่าจะรีโหลดหน้า
 *    4. applyMerge()            = ประตูเข้าของเครื่องที่ **ยังไม่ได้ตั้งค่า Google Sheets**
 *       เครื่องแบบนั้น doSync() คืนค่าที่บรรทัดแรก ข้อ 2 กับ 3 จึงไม่เคยวิ่ง
 *       ปล่อยไว้แล้วมีคนนำเข้าไฟล์แผนทับก่อน จะได้ "รูปผสม" ที่ตัวคลายหมุนวันแผนที่ถูกแล้วไปผิดช่อง
 *
 * 🚨 **ที่ prepareState ต้องมาก่อนการซ่อมวันที่ ห้ามสลับ** — normalizeRowDates ตัด timestamp
 *    ที่ค้างอยู่ใน planSupport ให้เป็นวันล้วน ถ้ามันทำก่อน updatedAt ตัวจริงจะหายทั้งที่กู้ได้
 * 🚨🚨 **ลายเซ็นต้องเทียบ "ค่าจริง" ไม่ใช่ "รูปแบบ" — `imp === 'active'` เท่านั้น** 🚨🚨
 *    order.status ถูกเขียนที่เดียวในทั้งแอป คือตอนนำเข้าแผน (`status:'active'`)
 *    ใบที่เลื่อนชั้นเดียวจึงมี importedAt เป็นคำว่า active **เป๊ะ ๆ ทั้ง 441 ใบ** (วัดจากชีตจริง)
 *    ส่วนใบปกติมี importedAt เป็น timestamp เสมอ (475/475)
 *
 *    ⚠️ **ฉบับก่อนใช้ "importedAt ไม่ใช่ timestamp **และ** updatedAt เป็น timestamp" ซึ่งไม่เสถียร**
 *    updatedAt ถูกเขียนทับด้วยเวลาปัจจุบันจากทางปกติหลายทาง — ยกเลิก/กู้คืนใบสั่ง ·
 *    ปุ่ม "คำนวณ Sub-Name ใหม่" (แตะทุกใบพร้อมกัน) · นำเข้าไฟล์แผนทับ · และ doSync เองหลัง push
 *    พอ updatedAt กลายเป็น timestamp **ใบที่เลื่อนสองชั้นก็เข้าลายเซ็นทันที** แล้วถูกหมุนอีกรอบ
 *    ได้รูปผิดแบบที่สาม: วันแผนหาย · importedAt กลายเป็นเวลาวันนี้ = **ลายเซ็นหายถาวร**
 *    console.warn เลิกขึ้นเลข PO ไม่มีใครตามได้อีกว่าใบไหนเสีย (ผู้ตรวจ #138 รันพิสูจน์)
 *
 * ⚠️ **สองด่านข้างบนคือ "ไม่แตะ" ไม่ใช่ "คลายให้"** — แถวที่ค่าใน updatedAt ไม่ใช่ timestamp
 *    หรือ importedAt เป็นวันล้วน คือแถวที่เพี้ยนเกินกว่าจะคลายอัตโนมัติ · ขึ้น console ให้ตามด้วยตา
 *    ดีกว่าเดาแทนคน · ของจริงบนชีตมี 2 ใบ
 * ⚠️ **ใบเลื่อนชั้นเดียวที่ updatedAt ถูกทับไปก่อนแล้ว ซ่อมได้ไม่ครบ** — สี่ช่องกลับมาถูก
 *    แต่ importedAt จะได้ **เวลาที่ไปทับ** ไม่ใช่วันนำเข้าจริง เพราะวันนำเข้าตัวจริงหายไปตั้งแต่ตอนนั้นแล้ว
 *    ไม่มีอะไรกู้คืนได้ · ยังดีกว่าปล่อยให้เป็นคำว่า active ซึ่งทำให้กราฟยอดค้างคิดวันเกิดผิด (C1)
 * ⚠️ **มีสองรูปที่เงียบ และยอมรับไว้ทั้งคู่** — ไม่ถูกแตะและไม่ถูกรายงาน
 *    · ใบเลื่อนสองชั้นที่ทั้ง importedAt และ updatedAt กลายเป็น timestamp ไปแล้ว
 *    · ใบเลื่อนชั้นเดียวที่ status เดิมเป็นค่าว่าง (importedAt จึงลงท้ายเป็น '')
 *    ทั้งคู่ไม่มีอะไรในแถวบอกได้อีกแล้วว่ามันเพี้ยน · ชีตจริงวันนี้ไม่มีรูปหลัง (475+441+2 = 918 ครบ)
 *    แต่ "ไม่แตะ" คือสิ่งที่ถูกต้องสำหรับแถวที่อ่านไม่ออก
 * ⚠️ คลายแล้วลายเซ็นหายไปเอง (importedAt กลับเป็น timestamp) จึงไม่หมุนซ้ำรอบสอง
 *    ซึ่งเป็นเหตุผลที่เรียกซ้ำทุก 20 วิได้โดยไม่ต้องจำว่าเคยคลายแล้วหรือยัง
 * ⚠️ **ต้องอ่านค่าทุกช่องก่อนเขียนทับช่องนั้น** — ลำดับบรรทัดข้างล่างทำไว้แล้ว อย่าสลับ
 * @returns {number} จำนวนใบที่คลายให้ (0 = ไม่มีอะไรเปลี่ยน ผู้เรียกไม่ต้องบันทึก) */
let lastNeedEyesKey = '';   // รายชื่อที่เตือนไปแล้วรอบก่อน — กันไม่ให้ console ถูกกลบด้วยข้อความเดิมทุก 20 วิ
function unshiftShiftedOrders(orders){
  const isStamp = v => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(String(v == null ? '' : v));
  let fixed = 0; const needEyes = [];
  for(const o of orders){
    const imp = String(o.importedAt == null ? '' : o.importedAt);
    const upd = String(o.updatedAt == null ? '' : o.updatedAt);
    // แถวที่เพี้ยนเกินกว่าจะคลายอัตโนมัติ — รายงานแล้วข้าม ห้ามหมุน
    // ต้องยกเว้น "วันล้วน" ใน updatedAt ด้วย เพราะแถวที่คลายไปแล้วหน้าตาเป็นแบบนั้นพอดี
    // (updatedAt รับค่ามาจาก planSupport ซึ่งถูกตัดเป็นวันล้วนตั้งแต่ตอน pull)
    // ไม่ยกเว้นแล้วทุกใบที่เพิ่งคลายจะถูกรายงานว่า "ต้องแก้ด้วยมือ" ทั้งที่เรียบร้อยแล้ว
    const odd = v => v !== '' && !isStamp(v) && !/^\d{4}-\d{2}-\d{2}$/.test(v);
    // ใส่ P/N ด้วย — PO เดียวกันคนละ P/N มีได้สองใบ เลขซ้ำในข้อความเตือนทำให้ตามผิดใบ
    if(odd(upd) || /^\d{4}-\d{2}-\d{2}$/.test(imp)){ needEyes.push(o.poNo + ' (' + o.pn + ')'); continue; }
    if(imp !== 'active') continue;   // ปกติ · ยังไม่เคยซิงค์ · หรือเพี้ยนแบบที่อ่านไม่ออก
    const wasInspection = o.planInspection;
    o.planInspection = o.status;
    o.status         = o.importedAt;
    o.importedAt     = o.updatedAt;
    o.updatedAt      = o.planSupport;
    o.planSupport    = wasInspection;
    fixed++;   // 🚨 ห้ามมาร์ค _dirty ที่นี่ — อ่านบล็อก 🚨🚨 ข้างบนก่อนคิดจะเติม
  }
  if(fixed) console.info(`คลายคอลัมน์ที่เลื่อนให้ใบสั่ง ${fixed} ใบ — เฉพาะสิ่งที่เครื่องนี้แสดง ชีตซ่อมที่ต้นทาง`);
  /* ⚠️ รายงานเฉพาะตอนรายชื่อเปลี่ยน — ฟังก์ชันนี้ถูกเรียกสี่ที่ และสองที่อยู่ในรอบซิงค์ (ทุก 20 วิ)
   * ปล่อยให้ยิงทุกครั้งแล้ว log จะถูกกลบด้วยข้อความเดิมตลอดไป (console.info ไม่เป็น เพราะพอคลายเสร็จมันเงียบเอง) */
  const key = needEyes.join('|');
  if(needEyes.length && key !== lastNeedEyesKey){
    console.warn(`ใบที่คอลัมน์เพี้ยนเกินกว่าจะคลายอัตโนมัติ ${needEyes.length} ใบ — ต้องแก้ด้วยมือ: ${needEyes.join(' · ')}`);
  }
  lastNeedEyesKey = key;
  return fixed;
}

function prepareState(){
  // รายการขั้นที่ได้มาครั้งล่าสุดต้องใช้ตั้งแต่ก่อนวาดจอครั้งแรก — เปิดแบบออฟไลน์ก็ยังได้ขั้นที่เพิ่มไว้
  applyProcessList(composeProcesses(state.processes));
  // Orders/records saved before this sync feature existed (or never successfully pushed) have
  // no _dirty flag at all — treat that as "needs push" so connecting Sheets for the first time
  // uploads everything already sitting on this machine. Items that synced successfully carry an
  // explicit _dirty:false, so this only catches genuinely never-synced data.
  state.orders.forEach(o=>{ if(o._dirty===undefined) o._dirty=true; });
  state.records.forEach(r=>{ if(r._dirty===undefined) r._dirty=true; });
  state.deliveryNotes.forEach(d=>{ if(d._dirty===undefined) d._dirty=true; });
  state.deltaWip.forEach(d=>{ if(d._dirty===undefined) d._dirty=true; });
  state.deliveryLog.forEach(d=>{ if(d._dirty===undefined) d._dirty=true; });
  state.dayChecks.forEach(d=>{ if(d._dirty===undefined) d._dirty=true; });

  const unshifted = unshiftShiftedOrders(state.orders);

  // ซ่อมข้อมูลที่เพี้ยนค้างอยู่แล้วจากบั๊กวันที่ของ Google Sheets (ดู normalizeDateOnly)
  // แถวที่ค่าเปลี่ยนจริงถูกมาร์ค _dirty เพื่อดันค่าที่ถูกต้องกลับขึ้นเซิร์ฟเวอร์ทับของเดิม
  let fixed = 0;
  state.orders.forEach(o=>{ if(normalizeRowDates(o, ORDER_DATE_FIELDS)){ o._dirty = true; fixed++; } });
  state.records.forEach(r=>{ if(normalizeRowDates(r, RECORD_DATE_FIELDS)){ r._dirty = true; fixed++; } });
  state.deliveryNotes.forEach(d=>{ if(normalizeRowDates(d, DELIVERY_DATE_FIELDS)){ d._dirty = true; fixed++; } });
  state.deliveryLog.forEach(d=>{ if(normalizeRowDates(d, SYNC_DATE_COLS.DeliveryLog)){ d._dirty = true; fixed++; } });
  state.dayChecks.forEach(d=>{ if(normalizeRowDates(d, SYNC_DATE_COLS.DayChecks)){ d._dirty = true; fixed++; } });
  if(fixed) console.info(`ซ่อมวันที่ที่เพี้ยนจากการซิงค์ ${fixed} รายการ`);
  if(fixed || unshifted) saveState();
}

/** เปิดหน้า: รอโหลดเสร็จก่อน แล้วค่อยเตรียม · วาดจอ · ซิงค์ที่มีคนขอไว้ระหว่างรอ */
async function openState(){
  const st = await bootState();
  if(!st){   // stateReady ค้าง false = ห้ามบันทึก ห้ามซิงค์ · จอถูกบังไว้ ไม่ให้คีย์ลงหน้าว่าง
    document.body.insertAdjacentHTML('afterbegin', '<div id="storageLocked" style="position:fixed;inset:0;z-index:9999;background:#fff;color:#b00;padding:40px;font-size:22px;line-height:1.6">⛔ เปิดที่เก็บข้อมูลของเครื่องนี้ไม่ได้ — <b>ห้ามคีย์ยอด</b><br>ปิดเบราว์เซอร์ทุกหน้าต่างแล้วเปิดใหม่ ถ้ายังขึ้นข้อความนี้ให้แจ้งหัวหน้า<br>(ข้อมูลยังอยู่ในเครื่อง ไม่หาย)</div>');
    return;
  }
  state = st;
  stateReady = true;
  try{
    prepareState();
    currentProcess = MAIN_PROCESSES[0];
    renderProcessControls();
    loadSettingsIntoForm();
    renderAll();
    renderSyncBadge();   // ตัวนับ "รอส่ง" ต้องนับจากข้อมูลจริง ไม่ใช่ state ว่างตอนเปิดหน้า
    restoreDnTemplate(); // ไม่ await — ฟอร์มที่จำไว้ไม่ควรถ่วงการเปิดหน้า และพังแล้วต้องไม่ลากหน้าไปด้วย
  }catch(e){
    /* ไฟล์ขาดที่เพิ่งโผล่ตอนวาดจอ (ฟังก์ชันที่ใช้วาดอยู่ในไฟล์ที่ HTML ในแคชยังไม่โหลด) — ต้องส่งให้ตัวกัน
     * บนสุดของไฟล์ **ก่อน** finally ติดป้ายโหลดเสร็จ · ถ้าปล่อยให้ error หลุดออกไปเอง ตัวกันจะเห็นป้ายแล้วถอย
     * ได้หน้าครึ่งเดียวกับ toast ซึ่งไม่ได้บอกให้กด Ctrl+F5 (ผู้ตรวจ #140 ทัก)
     * ⚠️ ต่างจากฉากบนสุดตรงที่ state โหลดมาแล้วจริง — ข้อความที่บังจอจึงบังของจริง ไม่ได้บังหน้าว่าง */
    bootFailed(e);
    toast('เปิดหน้าไม่สมบูรณ์ — บางส่วนอาจแสดงผิด กรุณาแจ้งหัวหน้า');
    throw e;   // ปล่อยให้ error หลุดออกไปเหมือนเดิม — เทสที่ตรวจ "ต้องไม่มี error" ยังจับได้
  }finally{
    // ⚠️ ต้องปลดจอจางเสมอ แม้วาดจอพัง (ข้อมูลจริงมีค่าแปลก) — ไม่งั้นทั้งหน้ากดไม่ได้และไม่มีข้อความบอก (ผู้ตรวจ #99)
    document.documentElement.dataset.stateReady = '1';   // ป้ายให้เทสรู้ว่าโหลด · วาดจอเสร็จแล้ว (tests/app-state.js)
  }
  if(syncWaiting !== undefined) doSync(syncWaiting);
}

let state = defaultState();   // ของจริงมาใน openState() ตอนท้ายไฟล์

let workbookGlobal = null;
let pendingImportItems = null;
let pendingMerge = null;
let currentProcess = MAIN_PROCESSES[0];   // ขั้นแรกของสายการผลิต ไม่ใช่ขั้นนับแยกที่อาจถูกแทรกไว้หน้าสุด
let lastRenderedOrderIds = [];
let pendingFocusOrderId = null;
/** ข้อความเตือนใต้ช่องเหตุผล `{key, why}` — มีได้ทีละแถว · อยู่ในหน่วยความจำ ไม่ลง `state` (E1–E4) */
let noteMsg = null;

/* ---------- Google Sheets sync (multi-device, offline-first) ---------- */
// Same architecture as the Bin Card system's Google Sheets sync: local writes always land in
// localStorage first regardless of connectivity; a background loop pushes anything flagged
// _dirty and pulls anything newer than the last-seen server timestamp. Conflicts resolve by
// updatedAt (last write wins), except a record with unsent local edits (_dirty:true) is never
// clobbered by an incoming pull until it has been pushed.
const SYNC_KEY = 'tue_order_tracker_sync_v1';
function defaultSyncCfg(){
  /* ⚠️ ทุกตารางที่ซิงค์ต้องมีนาฬิกาของตัวเองครบที่นี่
   *    lastPullDeltaWip เคยตกหล่นตอนเพิ่มตาราง DeltaWip เข้ามา — saveSyncCfg กับ doSync
   *    ใช้มันอยู่ แต่ defaultSyncCfg ไม่เคยประกาศ ค่าจึงเป็น undefined บนเครื่องใหม่
   *    (ไม่ถึงกับข้อมูลหาย เพราะ since ที่เป็น undefined ทำให้ดึงมาทั้งตาราง
   *     แต่เป็นความไม่ตรงกันที่ไม่มีอะไรฟ้อง) · มีเทสคุมไว้แล้วใน gs-server.spec.js */
  return {url:'', token:'', auto:true, lastPullOrders:'', lastPullRecords:'', lastPullDeliveryNotes:'', lastPullDeliveryLog:'',
          lastPullDeltaWip:'', lastPullDayChecks:'', lastOkAt:'', state:'off', error:''};
}
function loadSyncCfg(){
  try{
    const raw = localStorage.getItem(SYNC_KEY);
    if(!raw) return defaultSyncCfg();
    const parsed = JSON.parse(raw);
    // state/error are transient (this session's connection status) — never trust a stale value
    // from a previous page load, always start "off" until the first sync attempt resolves it.
    return Object.assign(defaultSyncCfg(), parsed, {state:'off', error:''});
  }catch(e){ return defaultSyncCfg(); }
}
function saveSyncCfg(){
  /* เก็บเฉพาะฟิลด์ที่ต้องอยู่ข้ามการเปิดโปรแกรม — state กับ error เป็นของชั่วคราวของรอบนี้
   *
   * ⚠️ นาฬิกา pull เก็บด้วยการกวาดคีย์ที่ขึ้นต้นด้วย lastPull ห้ามแจกแจงชื่อเอง
   *    ของเดิมแจกแจงไว้ตรง ๆ พร้อมคอมเมนต์เตือนว่าลืมเติมแล้วนาฬิกาจะรีเซ็ตทุกครั้ง
   *    ที่เปิดโปรแกรม แล้วดึงข้อมูลทั้งกระดานลงมาใหม่ทุกวันโดยไม่มีใครสังเกต
   *    — คำเตือนไม่ช่วยอะไรถ้ายังต้องอาศัยความจำ นี่คือที่ที่สี่ที่เคยมีรายชื่อนาฬิกาซ้ำ
   *    (ผู้ตรวจทักไว้ใน #71) · มีเทสคุมแล้วว่าห้ามเขียนชื่อนาฬิกาในฟังก์ชันนี้ */
  const out = {};
  ['url','token','auto','lastOkAt'].forEach(k=>{ out[k] = syncCfg[k]; });
  Object.keys(syncCfg).forEach(k=>{ if(k.indexOf('lastPull') === 0) out[k] = syncCfg[k]; });
  localStorage.setItem(SYNC_KEY, JSON.stringify(out));
}
let syncCfg = loadSyncCfg();
let syncing = false;
let syncServerWins = false;   // ปุ่ม "ดึงข้อมูลใหม่ทั้งหมด" ขอไว้ · ใช้ในรอบซิงค์ถัดไปรอบเดียว (ดู mergeRowsInto)
let syncIntervalId = null;

/** คอลัมน์ที่ซิงค์ขึ้น Google Sheets — ต้องตรงกับ google-apps-script.gs ทุกตัว
 *
 *  ⚠️ ฝั่งเซิร์ฟเวอร์เป็นคนตัดสินว่าเก็บคอลัมน์ไหน ฟิลด์ที่ฝั่งโน้นไม่รู้จักจะหายเงียบ ๆ
 *     ไม่มี error ไม่มีอะไรร้อง — เกิดขึ้นจริงมาแล้วกับ planSupport ที่ไม่เคยซิงค์
 *     เลยตั้งแต่ issue #17 กว่าจะรู้ก็หลายเดือน
 *
 *  รายการนี้ไม่ใช่คำอธิบายเฉย ๆ — cleanForPush() ใช้มันจริงตอนส่ง
 *  ฟิลด์ที่ไม่อยู่ในนี้จะไม่ถูกส่ง จึงโกหกไม่ได้
 *  และ tests/sync-contract.spec.js อ่านทั้งไฟล์นี้กับ .gs มาเทียบกันทุกครั้งที่รันเทส */
const SYNC_COLS = {
  // 🚨 **ลำดับข้างล่างคือหัวตารางของชีตจริง ไม่ใช่ลำดับที่อ่านแล้วสวย — คอลัมน์ใหม่ต่อท้ายเท่านั้น**
  //    `planSupport` อยู่ก่อน `voided` เพราะมันถูกเติมเข้าชีตก่อน · เคยเรียงไว้กลางรายการ
  //    ตามลำดับของสาย แล้วข้อมูล 441 จาก 918 ใบเพี้ยนเงียบ ๆ หลายเดือน
  //    **เหตุผลเต็มอยู่ที่ `ORDER_COLS` ใน `google-apps-script.gs` ที่เดียว — อย่าเขียนซ้ำที่นี่**
  //    `tests/node/sync-cols.test.js` ตรึงลำดับไว้แล้ว
  Orders: ['id','week','poNo','pn','subName','osc','pc','orderQty','orderDate',
           'planWinding','planAssembly','planInspection','status','importedAt','updatedAt',
           'planSupport','voided'],
  // noteBy fixNote fixBy — หน้าต่างเหตุผล (13 ธ.ค. 2569) · ข้อมูลเก่าไม่มีสามช่องนี้ อ่านแบบ String(x==null?'':x) เสมอ
  Records: ['id','date','orderId','process','qty','note','deviceName',
            'createdAt','updatedAt','voided','batchId','noteBy','fixNote','fixBy'],
  DeliveryNotes: ['id','date','unit','orderId','pn','perBox','boxes','remainder','remark','billNo',
                  'deviceName','createdAt','updatedAt','voided'],
  // override* = ตัวแก้มือเมื่อ Delta ทำ Wip bal. ผิด (15 ก.ย. 2026) · ใบนี้เพิ่มแค่คอลัมน์ หน้าจอแก้มืออยู่ใบถัดไป
  DeltaWip: ['id','orderId','week','wip','fileName',
             'deviceName','createdAt','updatedAt','voided',
             'wipOverride','overrideNote','overrideBy','overrideAt'],
  // log การออกใบส่งสินค้า — หนึ่งแถว = หนึ่งครั้งที่กดออกใบสำเร็จ (เจ้าของสั่ง 10 ต.ค. 2026)
  // no (เลขที่ใบ) คิดจากหน่วย+วัน จึงซ้ำได้เมื่อออกใบเดิมซ้ำ — กุญแจของแถวคือ id
  DeliveryLog: ['id','no','date','unit','week','groups','lines','qty',
                'deviceName','createdAt','updatedAt','voided'],
  // ชื่อผู้ตรวจรายวัน (ใบ 5ก) — เหตุผลของแต่ละคอลัมน์อยู่ที่ DAYCHECK_COLS ใน google-apps-script.gs ที่เดียว
  DayChecks: ['id','orderId','process','date','checker','qtyAt','checkedAt',
              'deviceName','createdAt','updatedAt','voided']
};

/** เอาเฉพาะคอลัมน์ที่ประกาศไว้ขึ้นไป — ฟิลด์ภายในเครื่องอย่าง _dirty ไม่ถูกส่ง (D2) */
function cleanForPush(obj, table){
  const cols = SYNC_COLS[table];
  // ⚠️ พิมพ์ชื่อตารางผิดแล้วตกมาทางนี้เงียบ ๆ = ส่งทั้งแถวแบบเดิม และด่านเทียบคอลัมน์
  //    จะเขียวทั้งที่ตารางนั้นไม่ได้ถูกคุมเลย · ร้องดัง ๆ ดีกว่าปล่อยผ่าน
  //    tests/sync-contract.spec.js ตรวจชื่อตารางของทุก call site ให้อีกชั้น
  if(!cols){
    console.error('cleanForPush: ไม่รู้จักตาราง "'+table+'" — ส่งทั้งแถวขึ้นไปแทน');
    const o = Object.assign({}, obj); delete o._dirty; return o;
  }
  const out = {};
  cols.forEach(c=>{ if(obj[c] !== undefined) out[c] = obj[c]; });
  return out;
}

// text/plain avoids a CORS preflight request, which Apps Script Web Apps don't handle.
async function gsApi(action, body){
  if(!syncCfg.url) throw new Error('ยังไม่ได้ตั้งค่า URL');
  const res = await fetch(syncCfg.url, {
    method:'POST', redirect:'follow',
    headers:{'Content-Type':'text/plain;charset=utf-8'},
    body: JSON.stringify(Object.assign({action, token:syncCfg.token, device: state.deviceName}, body||{}))
  });
  if(!res.ok) throw new Error('HTTP '+res.status);
  const d = await res.json();
  if(!d.ok) throw new Error(d.error || 'เซิร์ฟเวอร์ตอบกลับผิดพลาด');
  return d;
}

/** รวมแถวที่ดึงมาเข้ากับ array ในเครื่อง (ใช้ได้ทั้ง orders และ records) — id เป็นตัวจับคู่หลัก
 *  normalize ฟิลด์วันที่ก่อนเสมอ เพราะเซิร์ฟเวอร์อาจส่ง timestamp เต็มกลับมาแทน YYYY-MM-DD
 *  (ดู normalizeDateOnly) — ถ้าปล่อยผ่านจะทำให้ deadline คำนวณไม่ได้ทั้งกระดาน */
function mergeRowsInto(listArr, incomingRows, dateFields, serverWins){
  const byId = new Map(listArr.map(x=>[x.id, x]));
  let added=0, updated=0;
  for(const r of incomingRows){
    if(dateFields) normalizeRowDates(r, dateFields);
    const local = byId.get(r.id);
    if(!local){ listArr.push(Object.assign({}, r, {_dirty:false})); added++; continue; }
    if(local._dirty) continue; // ของเรายังไม่ได้ส่งขึ้น อย่าเพิ่งทับ (D3 — ใช้กับ serverWins ด้วย)
    /* serverWins = ปุ่ม "ดึงข้อมูลใหม่ทั้งหมด" · ทับทุกแถวที่ค่าไม่ตรงชีต ไม่ต้องรอให้เซิร์ฟเวอร์ใหม่กว่า
     * ⚠️ เดิมปุ่มนี้แค่ล้างนาฬิกา แล้วยังเทียบ updatedAt แบบเดิม — แถวที่ค่าเพี้ยนแต่เวลาเท่ากับ
     *    หรือใหม่กว่าเซิร์ฟเวอร์จึงซ่อมไม่ได้เลย ต.ค. 2026 เครื่องหนึ่งค้างวันที่ปี 1901 แบบนี้ กดแล้วไม่มีอะไรเกิดขึ้น
     *    แถวที่ไม่ได้รอส่ง = ส่งขึ้นไปแล้ว ของบนชีตจึงเป็นของจริงเสมอ */
    const differs = serverWins && Object.keys(r).some(k => String(r[k]) !== String(local[k]));
    if(differs || String(r.updatedAt||'') > String(local.updatedAt||'')){
      Object.assign(local, r, {_dirty:false}); updated++;
    }
  }
  return {added, updated};
}

function renderSyncBadge(){
  const dot = document.getElementById('syncDot');
  const label = document.getElementById('syncLabel');
  if(!dot || !label) return;
  // ⚠️ เพิ่มตารางที่ซิงค์แล้วต้องเติมที่นี่ด้วย ไม่มีด่านไหนคุมให้ — ต่างจากนาฬิกา lastPull*
  //    ที่ tests/gs-server.spec.js กวาดชื่อจาก doSync มาเทียบอัตโนมัติ
  //    ลืมเติม = ป้ายขึ้น "ซิงค์แล้ว" ทั้งที่ยังมีแถวค้างไม่ได้ส่ง (ผู้ตรวจทักไว้ใน #102)
  const pending = state.orders.filter(o=>o._dirty).length
                + state.records.filter(r=>r._dirty).length
                + state.deliveryNotes.filter(d=>d._dirty).length
                + state.deltaWip.filter(d=>d._dirty).length
                + state.deliveryLog.filter(d=>d._dirty).length
                + state.dayChecks.filter(d=>d._dirty).length;
  let cls='', text='';
  if(!syncCfg.url){ text = 'ยังไม่เชื่อมต่อ'; }
  else if(syncCfg.state==='busy'){ cls='busy'; text = 'กำลังซิงค์...'; }
  else if(syncCfg.state==='error'){ cls='error'; text = 'เชื่อมต่อไม่ได้' + (pending? ` · ค้าง ${pending}`:''); }
  else if(pending){ cls='pending'; text = `รอส่ง ${pending}`; }
  else { cls='ok'; text = 'ซิงค์แล้ว'; }
  dot.className = 'dot' + (cls? ' '+cls : '');
  label.textContent = text;

  const statusLine = document.getElementById('gsStatusLine');
  if(statusLine){
    if(!syncCfg.url) statusLine.textContent = 'ยังไม่ได้ตั้งค่า';
    else {
      const lastOk = syncCfg.lastOkAt ? new Date(syncCfg.lastOkAt).toLocaleString('th-TH') : '-';
      statusLine.textContent = `สถานะ: ${text} · ซิงค์สำเร็จล่าสุด: ${lastOk}` + (syncCfg.error? ` · ข้อผิดพลาดล่าสุด: ${syncCfg.error}` : '');
    }
  }
}

async function doSync(silent = true){
  if(!syncCfg.url || syncing) return;
  if(!stateReady){ syncWaiting = syncWaiting === false ? false : silent; return; }
  syncing = true; syncCfg.state = 'busy'; syncCfg.error = ''; renderSyncBadge();
  const serverWins = syncServerWins; syncServerWins = false;
  /* 🚨 ต้องคลายก่อนบล็อก push ข้างล่าง — ทางที่เรียก doSync() ตอนรันอยู่ (applyMerge · ยกเลิกใบสั่ง ·
   * ปุ่มคำนวณ Sub-Name ใหม่ · นำเข้าไฟล์แผน) มาร์ค _dirty แล้วเรียกทันที · push จะเขียน
   * o.updatedAt = serverTime ทับ **ช่องที่ถือ importedAt ตัวจริงของใบที่เลื่อน** แล้ววันนำเข้าหายถาวร
   * ตอนบูตไม่เจอรูนี้เพราะ prepareState() คลายไปก่อนแล้ว (ผู้ตรวจ #138 รันพิสูจน์ผ่าน applyMerge)
   * ไม่ได้มาร์ค _dirty เอง จึงไม่ขัดกฎ 🚨🚨 ของ unshiftShiftedOrders()
   * ⚠️ ต้องอยู่ **ใน** try — ถ้ามันโยนนอก try แล้ว finally{ syncing=false } จะไม่ถูกเรียก
   *    ซิงค์จะตายเงียบจนกว่าจะรีโหลดหน้า (ผู้ตรวจ #138 ทักจากการอ่านโค้ด) */
  try{
    unshiftShiftedOrders(state.orders);
    /* ⚠️ ใบที่ orderDate เป็นไปไม่ได้ไม่ส่งขึ้น — ส่งแล้วทุกเครื่องได้ค่าผิดตามไปหมด · ค้าง "รอส่ง" จนกว่าจะนำเข้าไฟล์ที่ถูกทับ
     *    ดูเฉพาะ orderDate — วันแผนไม่ได้ใช้คิดกำหนดหรือสถานะ และจอไม่ได้ชี้ว่าใบไหน ถ้ากันด้วยใบจะหายจากเครื่องอื่นเงียบ ๆ
     *    ใบที่ยกเลิกแล้วต้องส่งได้เสมอ — การยกเลิกคือวิธีแก้ "นำเข้าผิด" (ผู้ตรวจ #111 รันเจอว่าค้างในเครื่องตลอดไป)
     *    และใบที่ยกเลิกไม่อยู่ใน activeOrders() วันที่ของมันจึงไม่โผล่ที่เครื่องไหน */
    const today = todayISO();
    const heldBack = o => !o.voided && implausibleDate(o.orderDate, today);
    const heldOrders = state.orders.filter(o=>o._dirty && heldBack(o));
    const dirtyOrders = state.orders.filter(o=>o._dirty && !heldBack(o));
    if(dirtyOrders.length){
      const res = await gsApi('pushRows', {table:'Orders', rows: dirtyOrders.map(r=>cleanForPush(r, 'Orders'))});
      dirtyOrders.forEach(o=>{ o._dirty=false; if(res.serverTime) o.updatedAt=res.serverTime; });
    }
    const dirtyRecords = state.records.filter(r=>r._dirty);
    if(dirtyRecords.length){
      const res = await gsApi('pushRows', {table:'Records', rows: dirtyRecords.map(r=>cleanForPush(r, 'Records'))});
      dirtyRecords.forEach(r=>{ r._dirty=false; if(res.serverTime) r.updatedAt=res.serverTime; });
    }

    // ── ใบส่งสินค้า ────────────────────────────────────────────
    // แยก try/catch ของตัวเอง เพราะ Apps Script ที่ยังไม่ได้ re-deploy จะไม่รู้จักตารางนี้
    // ถ้าปล่อยให้ throw ออกไป แผนงานกับยอดผลิตจะซิงค์ไม่ได้ทั้งหมดตามไปด้วย
    // ระหว่างนั้นแถวยังคง _dirty อยู่ ป้ายจะขึ้น "รอส่ง n" ไม่ใช่หายเงียบ
    let rd = {added:0, updated:0};
    try{
      const dirtyNotes = state.deliveryNotes.filter(d=>d._dirty);
      if(dirtyNotes.length){
        const res = await gsApi('pushRows', {table:'DeliveryNotes', rows: dirtyNotes.map(r=>cleanForPush(r, 'DeliveryNotes'))});
        dirtyNotes.forEach(d=>{ d._dirty=false; if(res.serverTime) d.updatedAt=res.serverTime; });
      }
      const pulledNotes = await gsApi('pullRows', {table:'DeliveryNotes', since: syncCfg.lastPullDeliveryNotes});
      rd = mergeRowsInto(state.deliveryNotes, pulledNotes.rows||[], DELIVERY_DATE_FIELDS, serverWins);
      syncCfg.lastPullDeliveryNotes = pulledNotes.serverTime;
    }catch(e){
      console.warn('ซิงค์ใบส่งสินค้าไม่สำเร็จ — เซิร์ฟเวอร์อาจยังไม่ได้ re-deploy', e.message);
    }

    // ── ยอดค้างส่งจากไฟล์ Call In ของ Delta ────────────────────
    // แยก try/catch ของตัวเองด้วยเหตุผลเดียวกับใบส่งสินค้า
    let rw = {added:0, updated:0};
    try{
      const dirtyWip = state.deltaWip.filter(d=>d._dirty);
      if(dirtyWip.length){
        const res = await gsApi('pushRows', {table:'DeltaWip', rows: dirtyWip.map(r=>cleanForPush(r, 'DeltaWip'))});
        dirtyWip.forEach(d=>{ d._dirty=false; if(res.serverTime) d.updatedAt=res.serverTime; });
      }
      const pulledWip = await gsApi('pullRows', {table:'DeltaWip', since: syncCfg.lastPullDeltaWip});
      rw = mergeRowsInto(state.deltaWip, pulledWip.rows||[], null, serverWins);
      syncCfg.lastPullDeltaWip = pulledWip.serverTime;
    }catch(e){
      console.warn('ซิงค์ยอดของ Delta ไม่สำเร็จ — เซิร์ฟเวอร์อาจยังไม่ได้ re-deploy', e.message);
    }

    // ── log การออกใบส่งสินค้า ──────────────────────────────────
    // แยก try/catch ของตัวเองด้วยเหตุผลเดียวกับสองตารางข้างบน — ตารางนี้เพิ่งเพิ่ม
    // เครื่องที่ยังไม่ได้ redeploy จะไม่รู้จัก ถ้าปล่อยให้ throw แผนงานกับยอดผลิตจะซิงค์ไม่ได้ตามไปด้วย
    let rl = {added:0, updated:0};
    try{
      const dirtyLog = state.deliveryLog.filter(d=>d._dirty);
      if(dirtyLog.length){
        const res = await gsApi('pushRows', {table:'DeliveryLog', rows: dirtyLog.map(r=>cleanForPush(r, 'DeliveryLog'))});
        dirtyLog.forEach(d=>{ d._dirty=false; if(res.serverTime) d.updatedAt=res.serverTime; });
      }
      const pulledLog = await gsApi('pullRows', {table:'DeliveryLog', since: syncCfg.lastPullDeliveryLog});
      rl = mergeRowsInto(state.deliveryLog, pulledLog.rows||[], SYNC_DATE_COLS.DeliveryLog, serverWins);
      syncCfg.lastPullDeliveryLog = pulledLog.serverTime;
    }catch(e){
      console.warn('ซิงค์ log ใบส่งสินค้าไม่สำเร็จ — เซิร์ฟเวอร์อาจยังไม่ได้ re-deploy', e.message);
    }

    // ── ชื่อผู้ตรวจรายวัน (ใบ 5ก) ─────────────────────────────────
    // แยก try/catch เหตุผลเดียวกับข้างบน — Apps Script ที่ยังไม่ redeploy ตอบ "ไม่รู้จักตาราง"
    // ชื่อค้าง _dirty ขึ้น "รอส่ง" ไม่หาย ตารางอื่นซิงค์ครบ (3-grant §12.7)
    let rc = {added:0, updated:0};
    try{
      const dirtyChk = state.dayChecks.filter(d=>d._dirty);
      if(dirtyChk.length){
        const res = await gsApi('pushRows', {table:'DayChecks', rows: dirtyChk.map(r=>cleanForPush(r, 'DayChecks'))});
        dirtyChk.forEach(d=>{ d._dirty=false; if(res.serverTime) d.updatedAt=res.serverTime; });
      }
      const pulledChk = await gsApi('pullRows', {table:'DayChecks', since: syncCfg.lastPullDayChecks});
      rc = mergeRowsInto(state.dayChecks, pulledChk.rows||[], SYNC_DATE_COLS.DayChecks, serverWins);
      syncCfg.lastPullDayChecks = pulledChk.serverTime;
    }catch(e){
      console.warn('ซิงค์ชื่อผู้ตรวจไม่สำเร็จ — เซิร์ฟเวอร์อาจยังไม่ได้ re-deploy', e.message);
    }

    const pulledOrders = await gsApi('pullRows', {table:'Orders', since: syncCfg.lastPullOrders});
    const ro = mergeRowsInto(state.orders, pulledOrders.rows||[], ORDER_DATE_FIELDS, serverWins);
    // แถวที่เพิ่งดึงลงมาอาจเป็นแถวที่คอลัมน์เลื่อน — คลายให้ตรงนี้ด้วย ไม่ใช่รอให้คนรีโหลดหน้า
    // ⚠️ คลายเฉพาะสิ่งที่เครื่องนี้แสดง **ไม่มาร์ค _dirty** ดูบล็อก 🚨🚨 ของ unshiftShiftedOrders()
    unshiftShiftedOrders(state.orders);
    syncCfg.lastPullOrders = pulledOrders.serverTime;

    const pulledRecords = await gsApi('pullRows', {table:'Records', since: syncCfg.lastPullRecords});
    const rr = mergeRowsInto(state.records, pulledRecords.rows||[], RECORD_DATE_FIELDS, serverWins);
    syncCfg.lastPullRecords = pulledRecords.serverTime;

    let processesChanged = false;
    try{
      const ds = await gsApi('pullSettings', {});
      if(ds.deadlineOffsets) state.deadlineOffsets = Object.assign({}, state.deadlineOffsets, ds.deadlineOffsets);
      // รายการขั้นที่เครื่องอื่นแก้ไว้ — ปุ่มกับคอลัมน์ต้องเปลี่ยนตามทันที ไม่ต้องรอโหลดหน้าใหม่
      processAdminInfo = ds.processAdmin || null;
      processesChanged = adoptProcessList(ds.processes);
    }catch(e){ /* เซิร์ฟเวอร์เวอร์ชันเก่ายังไม่มีคำสั่งนี้ — ไม่ใช่ปัญหาใหญ่ ข้ามไป */ }

    saveState(); saveSyncCfg();
    syncCfg.state = 'ok'; syncCfg.lastOkAt = new Date().toISOString();
    renderSyncBadge();
    const pulledCount = ro.added+ro.updated+rr.added+rr.updated+rd.added+rd.updated+rw.added+rw.updated+rl.added+rl.updated+rc.added+rc.updated;
    if(pulledCount > 0 || processesChanged) renderAll();
    if(!silent) toast(`ซิงค์แล้ว · รับมา ${pulledCount}`
      + (heldOrders.length ? ` · ⚠️ ไม่ส่ง ${heldOrders.length} ใบที่วันที่ผิด — นำเข้าไฟล์แผนที่ถูกทับ` : ''));
  }catch(e){
    if(serverWins) syncServerWins = true;   // รอบนี้ล้ม ปุ่มที่กดไว้ต้องยังมีผลรอบหน้า
    syncCfg.state = 'error'; syncCfg.error = e.message;
    renderSyncBadge();
    if(!silent) toast('ซิงค์ไม่สำเร็จ: '+e.message);
  }finally{ syncing = false; }
}

async function gsTestConn(){
  try{
    syncCfg.state = 'busy'; renderSyncBadge();
    const d = await gsApi('ping', {});
    syncCfg.state = 'ok'; syncCfg.error = ''; saveSyncCfg(); renderSyncBadge();
    toast(`เชื่อมต่อได้ · ${d.spreadsheet} · Orders ${d.orderCount} · Records ${d.recordCount}`);
  }catch(e){
    syncCfg.state = 'error'; syncCfg.error = e.message; renderSyncBadge();
    toast('เชื่อมต่อไม่ได้: '+e.message);
  }
}

async function gsConnectAndPull(){
  syncCfg.error = '';
  try{ await gsApi('ping', {}); }
  catch(e){ syncCfg.state='error'; syncCfg.error='เชื่อมต่อไม่ได้: '+e.message; renderSyncBadge(); toast(syncCfg.error); return; }
  saveSyncCfg();
  await doSync(false);
}

function gsCopySetupLink(){
  const link = location.origin + location.pathname + '#gsurl=' + encodeURIComponent(syncCfg.url) + '&gstoken=' + encodeURIComponent(syncCfg.token);
  navigator.clipboard.writeText(link)
    .then(()=>toast('คัดลอกลิงก์แล้ว — เปิดลิงก์นี้ที่เครื่องใหม่ได้เลย'))
    .catch(()=>prompt('คัดลอกลิงก์นี้ไปเปิดที่เครื่องใหม่:', link));
}

/** ล้างนาฬิกา "ดึงมาถึงไหนแล้ว" ของทุกตาราง เพื่อให้ซิงค์รอบหน้าดึงกลับมาทั้งหมด
 *
 *  ⚠️ ที่เดียวในโปรแกรมที่รู้ว่ามีนาฬิกากี่ตัว ห้ามเขียนรายชื่อซ้ำที่อื่นเด็ดขาด
 *
 *     เคยเขียนซ้ำสามที่ (ปุ่มกู้ · ปุ่มลบข้อมูลทั้งหมด · defaultSyncCfg)
 *     พอเพิ่มตาราง DeliveryNotes กับ DeltaWip เข้ามา เติมไม่ครบทั้งสามที่
 *     ปุ่มลบข้อมูลทั้งหมดจึงล้างข้อมูลในเครื่องหมดแต่รีเซ็ตนาฬิกาแค่สองตัว
 *     = ใบส่งสินค้ากับยอดของ Delta หายถาวรจากเครื่องนั้น ทั้งที่เซิร์ฟเวอร์ยังมีครบ
 *     และคอมเมนต์ตรงนั้นก็เขียนไว้เองว่า "ดึงของทั้งหมดกลับมาใหม่" ซึ่งไม่จริง
 *
 *     เทสคุมไว้แล้วว่าห้ามมีการล้างนาฬิกาที่อื่นนอกจากฟังก์ชันนี้ */
function resetPullClocks(){
  Object.keys(syncCfg).forEach(k=>{ if(k.indexOf('lastPull') === 0) syncCfg[k] = ''; });
}

function gsResetPullClock(){
  if(!confirm('ดึงรายการทั้งหมดใหม่ตั้งแต่ต้น? ใช้เมื่อสงสัยว่าข้อมูลไม่ครบหรือไม่ตรงกับเครื่องอื่น'
    + '\n\nข้อมูลในเครื่องที่ไม่ตรงกับ Google Sheets จะถูกแทนด้วยของในชีต (ยกเว้นที่ยังรอส่ง)')) return;
  resetPullClocks();
  syncServerWins = true;
  saveSyncCfg(); doSync(false);
}

/* ---------- แก้ไฟล์ Excel เฉพาะช่องที่ต้องแก้ ---------- */
/*
 * ⚠️ ทำไมไม่ใช้ ExcelJS เขียนไฟล์นี้ — อ่านก่อนคิดจะ "ทำให้ง่ายกว่านี้"
 *
 * ExcelJS อ่านไฟล์เข้ามาเป็นโครงสร้างของมันเอง แล้วเขียนออกใหม่ทั้งไฟล์
 * ทุกอย่างที่มันไม่รู้จักจะหายไปเงียบ ๆ ไม่มี error ให้เห็น ทดสอบกับไฟล์จริงแล้วพบว่า
 *
 *   Daily Call In  สูตร VLOOKUP ข้ามไฟล์ 698 สูตรหายเกลี้ยง พร้อม external link 3 ตัว
 *                  คอมเมนต์ในเซลล์ และค่าตั้งเครื่องพิมพ์
 *   FM-ST-07       xl/drawings/ ถูกตัดทิ้งทั้งหมด โลโก้บริษัทเลยไม่ขึ้นบนกระดาษ
 *                  (ไฟล์รูปยังอยู่ในซิป แต่ไม่มีอะไรบอกว่าให้วางตรงไหน)
 *
 * ไฟล์พวกนี้เป็นเอกสารที่ส่งลูกค้าทุกวัน ยอมให้พังแบบนั้นไม่ได้
 * จึงเปิดไฟล์เป็นซิปแล้วแก้เฉพาะช่องที่ต้องแก้ ส่วนที่เหลือคัดลอกไปทั้งดุ้น
 * ของที่เราไม่ได้แตะจึงรอดแน่นอน เพราะไม่เคยถูกอ่านเข้ามาตีความตั้งแต่แรก
 */

const XL_NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const XL_REL_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

const parseXml = t => new DOMParser().parseFromString(t, 'application/xml');
const serializeXml = doc => new XMLSerializer().serializeToString(doc);

/* ---------- ทำให้ Excel คิดสูตรใหม่หลังเราแก้ช่องต้นทาง ----------
 *
 * ⚠️ Excel เชื่อ "ค่าที่แคชไว้" ในช่องสูตร ไม่ได้คิดใหม่ให้เองเสมอไป
 *
 * ในไฟล์ FM-ST-07 จริง ช่องจำนวน/PCS เก็บไว้แบบนี้
 *     <c r="P10"><f>M10*N10+O10</f><v>0</v></c>
 * เลข 0 ตัวหลังคือค่าที่ Excel คำนวณไว้ครั้งสุดท้ายตอนที่ M/N/O ยังว่าง
 * เราเติม M/N/O ด้วยการเขียน XML ตรง ๆ Excel จึงไม่รู้ว่าค่าที่แคชไว้เก่าไปแล้ว
 * แล้วโชว์ 0 ทั้งที่ช่องต้นทางมีเลขครบ · ยอดรวมท้ายตารางก็ 0 ตามกันทั้งใบ
 *
 * พนักงานเจอของจริงเมื่อ 31 ส.ค. 2026 — ใบส่งของที่ปริ้นออกมามีจำนวนเป็น 0
 * อาการนี้เงียบสนิท ไฟล์เปิดได้ปกติ ไม่มี error และสูตรยังอยู่ครบถ้าคลิกเข้าไปดูในช่อง
 * จึงดูไม่ออกจากตัวไฟล์ว่าผิด ต้องเอาไปเทียบกับที่คีย์ไว้ในโปรแกรมถึงจะรู้
 *
 * ปิดสองชั้น เพราะชั้นเดียวไม่พอ
 *   1. ล้างค่าที่แคชไว้ในชีตที่เราเขียนทับ — ช่องว่างคือ "ยังไม่ได้คิด" ซึ่งคนดูออก
 *      ต่างจากเลข 0 ที่หน้าตาเหมือนยอดจริง แล้วหลุดไปถึงลูกค้าได้
 *   2. สั่งให้คิดใหม่ทั้งไฟล์ตอนเปิด — คลุมสูตรในชีตอื่นที่อ้างถึงชีตที่เราแก้ด้วย
 *
 * ห้ามแก้ด้วยการให้แอปคำนวณค่าใส่ลงไปเอง — นั่นคือการมีสูตรสองชุดที่ต้องตรงกันตลอดไป
 * ถ้าวันหนึ่งฟอร์มเปลี่ยนสูตร ยอดในไฟล์จะผิดเงียบ ๆ อีกแบบหนึ่ง
 */

/** ล้างค่าที่แคชไว้ในช่องสูตรทุกช่องของชีตหนึ่ง · คืนจำนวนช่องที่ล้าง */
function clearCachedFormulaValues(doc){
  let n = 0;
  Array.from(doc.getElementsByTagNameNS(XL_NS, 'c')).forEach(c=>{
    if(!c.getElementsByTagNameNS(XL_NS, 'f').length) return;
    Array.from(c.getElementsByTagNameNS(XL_NS, 'v')).forEach(v=> c.removeChild(v));
    // t="str" บอกว่าค่าที่แคชไว้เป็นข้อความ พอไม่มีค่าแล้วก็ต้องเอาออกด้วย
    if(c.getAttribute('t') === 'str') c.removeAttribute('t');
    n++;
  });
  return n;
}

/** ลำดับลูกของ <workbook> ที่ต้องอยู่ "หลัง" calcPr ตามสเปค OOXML
 *  ถ้าแทรกผิดลำดับ Excel จะฟ้องว่าไฟล์เสียและขอซ่อมให้ ซึ่งน่าตกใจกว่าเลขผิด */
const WB_AFTER_CALCPR = ['oleSize','customWorkbookViews','pivotCaches','smartTagPr',
  'smartTagTypes','webPublishing','fileRecoveryPr','webPublishObjects','extLst'];

/** สั่ง Excel ให้คิดสูตรใหม่ทั้งไฟล์ตอนเปิด */
async function setFullCalcOnLoad(zip){
  const f = zip.file('xl/workbook.xml');
  if(!f) return false;
  const doc = parseXml(await f.async('string'));
  const wb = doc.getElementsByTagNameNS(XL_NS, 'workbook')[0];
  if(!wb) return false;
  let calcPr = doc.getElementsByTagNameNS(XL_NS, 'calcPr')[0];
  if(!calcPr){
    calcPr = doc.createElementNS(XL_NS, 'calcPr');
    const after = Array.from(wb.children)
      .find(el => WB_AFTER_CALCPR.indexOf(el.localName) > -1) || null;
    wb.insertBefore(calcPr, after);
  }
  calcPr.setAttribute('fullCalcOnLoad', '1');
  // calcCompleted="0" ค้างอยู่ในฟอร์มจริง แปลว่ารอบคำนวณล่าสุดไม่จบ — ลบทิ้งให้สถานะไม่ขัดกันเอง
  calcPr.removeAttribute('calcCompleted');
  zip.file('xl/workbook.xml', serializeXml(doc));
  return true;
}

/** 'AB12' -> 'AB' · 'AB' -> 28 (A คือ 1) */
const colOfRef = ref => String(ref||'').replace(/[0-9]+$/, '');
function colIndex(col){
  let n = 0;
  for(const ch of String(col).toUpperCase()) n = n*26 + (ch.charCodeAt(0)-64);
  return n;
}

/** ข้อความในตาราง sharedStrings — ช่องที่เป็นข้อความส่วนใหญ่เก็บแค่เลขอ้างอิงมาที่นี่ */
async function readSharedStrings(zip){
  const f = zip.file('xl/sharedStrings.xml');
  if(!f) return [];
  const doc = parseXml(await f.async('string'));
  return Array.from(doc.getElementsByTagNameNS(XL_NS, 'si'))
    .map(si => Array.from(si.getElementsByTagNameNS(XL_NS, 't')).map(t=>t.textContent).join(''));
}

/** ชื่อชีตที่คนเห็น -> path ของ xml จริงในซิป (sheet1.xml ไม่จำเป็นต้องเป็นชีตแรกที่ตาเห็น) */
async function sheetPathMap(zip){
  const wbDoc = parseXml(await zip.file('xl/workbook.xml').async('string'));
  const relDoc = parseXml(await zip.file('xl/_rels/workbook.xml.rels').async('string'));
  const target = {};
  Array.from(relDoc.getElementsByTagName('Relationship')).forEach(r=>{
    target[r.getAttribute('Id')] = r.getAttribute('Target');
  });
  const map = {};
  Array.from(wbDoc.getElementsByTagNameNS(XL_NS, 'sheet')).forEach(sh=>{
    const rid = sh.getAttributeNS(XL_REL_NS, 'id') || sh.getAttribute('r:id');
    let t = target[rid] || '';
    if(t.charAt(0) === '/') t = t.slice(1); else t = 'xl/' + t.replace(/^\.\//, '');
    map[sh.getAttribute('name')] = t;
  });
  return map;
}

/** ชื่อชีตที่ถูกซ่อนไว้ — กฎเดียวกับ isHiddenSheet() · ⚠️ ไม่มี attribute state = มองเห็น */
async function hiddenSheetNames(zip){
  const wbDoc = parseXml(await zip.file('xl/workbook.xml').async('string'));
  return new Set(Array.from(wbDoc.getElementsByTagNameNS(XL_NS, 'sheet'))
    .filter(sh=>{ const st = sh.getAttribute('state'); return st && st !== 'visible'; })
    .map(sh=>sh.getAttribute('name')));
}

/** ค่าที่คนเห็นในช่องหนึ่ง — คืนเป็นข้อความเสมอเพื่อเอาไปจับคู่ */
function cellText(c, shared){
  if(!c) return '';
  const t = c.getAttribute('t');
  if(t === 'inlineStr'){
    const el = c.getElementsByTagNameNS(XL_NS, 't')[0];
    return el ? el.textContent.trim() : '';
  }
  const v = c.getElementsByTagNameNS(XL_NS, 'v')[0];
  if(!v) return '';
  if(t === 's'){
    const s = shared[Number(v.textContent)];
    return s == null ? '' : String(s).trim();
  }
  return String(v.textContent).trim();
}

/** เขียนตัวเลขลงช่อง โดยรักษารูปแบบ (เส้นขอบ สี ทศนิยม) ของช่องเดิมไว้
 *  ถ้าแถวนั้นยังไม่มีช่องนี้เลย ต้องสร้างใหม่และ "แทรกให้ถูกลำดับคอลัมน์"
 *  เพราะ Excel อ่านช่องในแถวตามลำดับ ถ้าสลับลำดับไฟล์จะเสีย */
function setNumberCell(doc, rowEl, col, num, fallbackStyle){
  const ref = col + rowEl.getAttribute('r');
  let c = null;
  for(const el of Array.from(rowEl.children)){
    if(el.getAttribute('r') === ref){ c = el; break; }
  }
  if(!c){
    // ⚠️ ต้องใช้ createElementNS — ถ้าใช้ createElement ธรรมดา ตัวแปลงจะเติม xmlns="" ให้
    //    แล้ว Excel จะฟ้องว่าไฟล์เสีย
    c = doc.createElementNS(XL_NS, 'c');
    c.setAttribute('r', ref);
    if(fallbackStyle != null) c.setAttribute('s', fallbackStyle);
    const want = colIndex(col);
    let before = null;
    for(const el of Array.from(rowEl.children)){
      if(colIndex(colOfRef(el.getAttribute('r'))) > want){ before = el; break; }
    }
    rowEl.insertBefore(c, before);
  }
  c.removeAttribute('t');                       // เป็นตัวเลข ไม่ใช่ข้อความ
  while(c.firstChild) c.removeChild(c.firstChild);  // ถ้าเคยเป็นสูตร ต้องเอาสูตรออกด้วย
  const v = doc.createElementNS(XL_NS, 'v');
  v.textContent = String(num);
  c.appendChild(v);
}

/** ยอดที่ยังไม่ได้ส่งของใบนี้ = PO QTY − ยอดส่งสะสม (ครอบไม่ให้ติดลบ)
 *
 *  เจ้าของยืนยันว่านี่คือ "Wip bal." ในฟอร์มของบริษัท และเท่ากับผลรวมถัง WIP ทั้งห้าถังพอดี
 *  (ยังไม่เริ่ม + ค้าง Assembly + Support + Inspection + รอส่ง) เพราะตัวกลางหักกันหมด
 *  ใช้สูตรตรงแทนการไล่บวกทีละถัง เพราะทนกว่าเมื่อเจอใบที่คีย์ยอดผิดลำดับ */
function wipBalance(order, cum){
  return Math.max(0, (order.orderQty||0) - ((cum && cum.shipping) || 0));
}

/** ใบสั่งที่ยังใช้งานอยู่ — ตัดใบที่ถูกยกเลิกออก (พนักงานแจ้ง 5 ก.ย. 2026 ว่านำเข้าผิดแล้วลบไม่ได้)
 *
 *  ⚠️ ยกเลิก ไม่ใช่ลบ (B1) — ลบออกจาก array เฉย ๆ ไม่ได้ผล เพราะรอบซิงค์ถัดไปดึงกลับมา
 *     และยอดที่คีย์ไว้ทุกรายการอ้าง orderId อยู่ ใบหายจริงเมื่อไหร่ยอดกลายเป็นกำพร้า
 *
 *  ⚠️ ใช้เฉพาะที่ "ไล่รายการใบสั่ง" · ที่ค้นใบจาก orderId ของยอดที่คีย์ไว้ (พวก orderById)
 *     ต้องเห็นใบที่ยกเลิกด้วย ไม่งั้นหน้าแก้ไข/ลบรายการจะโชว์ PO เป็น "?" แล้วตามไม่ได้ */
function activeOrders(){
  return state.orders.filter(o => !o.voided);
}

/** แถว deltaWip ไหน "ใหม่กว่า" กัน — ที่เดียวในโปรแกรมที่ตัดสินเรื่องนี้
 *
 *  ⚠️ ตัดสินด้วย createdAt ห้ามใช้เลขงวด และห้ามใช้ updatedAt
 *
 *     เลขงวด — ปลายปี wk52 -> wk01 เลขน้อยลงแต่ใหม่กว่า ถ้าเทียบด้วยตัวเลข
 *     ทั้งกระดานจะค้างอยู่ที่ wk52 ข้ามปีไปเลย
 *
 *     updatedAt — ถูกซิงค์เขียนทับด้วยเวลาเซิร์ฟเวอร์ (D4) และแถวที่ยังไม่ได้ส่งขึ้น
 *     ถูกมาร์ค _dirty ใหม่ตอนบูต (D5) เครื่องที่ออฟไลน์แล้วดันของงวดเก่าขึ้นไป
 *     จะทำให้งวดเก่ากลายเป็น "ใหม่ที่สุด" ของทุกเครื่อง
 *
 *  createdAt เท่ากันเป๊ะเกิดได้ตอนนำเข้าสองชีตในวินาทีเดียวกัน — ตัดด้วยเลขงวดให้ผลนิ่ง
 *
 *  ⚠️ เขียนที่เดียว เพราะเคยเขียนซ้ำใน deltaWipOf กับ currentDeltaWeek แบบตัวอักษรต่อตัวอักษร
 *     แก้ที่หนึ่งลืมอีกที่เมื่อไหร่ = จอกับกระดาษบอกคนละงวดโดยไม่มีอะไรฟ้อง */
function deltaWipNewer(row, than){
  const a = String(row.createdAt||''), b = String(than.createdAt||'');
  if(a !== b) return a > b;
  return (Number(row.week)||0) > (Number(than.week)||0);
}

/** ยอดค้างส่งที่ Delta บันทึกไว้ สำหรับใบสั่งใบหนึ่ง — เอาแถวที่นำเข้าใหม่สุด
 *
 *  ⚠️ นี่ไม่ใช่ยอดเดียวกับ wipBalance() ห้ามเอามาแทนกัน
 *     wipBalance() คือยอดค้างตามบัญชีของเรา — ใช้ตัดสินว่าจะโชว์ PO ไหนบนจอ
 *     ตัวนี้คือยอดค้างตามบัญชีของ Delta — ใช้เป็นเลขที่พิมพ์ลงกระดาษเท่านั้น
 *     สองเลขนี้ไม่ตรงกันได้ และนั่นคือข้อมูล ไม่ใช่บั๊ก
 *
 *  ตั้งแต่ 5 ก.ย. 2026 การนำเข้าไฟล์ Call In ยกเลิกยอดเดิม "ของใบที่อยู่ในชีตนั้น" ก่อนเขียนใหม่
 *  (ดู saveDeltaWip) ปกติจึงเหลือแถวที่ยังไม่ถูกยกเลิกไม่เกินใบละหนึ่งแถว
 *  การเลือกจึงแทบไม่มีผลแล้ว ที่เหลือไว้เป็นตัวกันเหนียวเผื่อเครื่องที่ยังไม่ได้อัปเดต
 *  ซิงค์ของเก่ากลับเข้ามา
 *
 *  ⚠️ "มีแถว" กับ "มียอด" ไม่ใช่เรื่องเดียวกันตั้งแต่ 5 ก.ย. 2026
 *     มีแถว = Delta เอ่ยถึงใบนี้ในไฟล์ที่นำเข้า
 *     มียอด = เขากรอกตัวเลขมาด้วย -> เอาไปพิมพ์ลงกระดาษได้
 *     แถวที่ wip ว่าง คือ "อยู่ในไฟล์แต่เขาไม่ได้ระบุยอด" คนละเรื่องกับ "ค้างศูนย์"
 *
 *  ⚠️ คืนเฉพาะแถวของงวดล่าสุด (currentDeltaWeek) — แถวของงวดเก่าไม่ใช่ยอดค้างของตอนนี้
 *     Delta ไม่ใส่ 0 ให้ใบที่ส่งครบแล้ว แต่ตัดใบนั้นออกจากไฟล์งวดใหม่ไปเลย
 *     saveDeltaWip ล้างเฉพาะใบที่อยู่ในไฟล์ แถวของงวดก่อนจึงค้างอยู่เป็นประวัติ (ตั้งใจ — เทส #62)
 *     ถ้าหยิบแถวล่าสุดของใบโดยไม่ดูงวด ยอดของงวดเก่าจะค้างไปตลอด (เจ้าของเจอ 14 ก.ย. 2026):
 *     หน้า FG นับยอดค้างของ Delta เกิน · ใบที่ส่งครบแล้วโผล่ในหน้าใบส่งสินค้า · กระดาษพิมพ์ยอดเก่า
 *
 *  week ให้ผู้เรียกคิดครั้งเดียวแล้วส่งมา — เรียก currentDeltaWeek() ต่อใบจะวนทั้งตารางซ้ำทุกใบ */
function deltaWipOf(orderId, week = currentDeltaWeek()){
  let best = null;
  state.deltaWip.forEach(d=>{
    if(d.voided || d.orderId !== orderId) return;
    if(!best || deltaWipNewer(d, best)) best = d;
  });
  return best && String(best.week) === String(week) ? best : null;
}

/** ยอดตัวเลขของแถว deltaWip — คืน null ถ้าไฟล์ปล่อยช่องนั้นว่างไว้
 *
 *  ⚠️ ห้ามใช้ Number(d.wip)||0 ตรง ๆ · ช่องว่างจะกลายเป็น 0 แล้ว 0 บนกระดาษ
 *     อ่านว่า "ไม่มีของค้างแล้ว" ซึ่งเป็นคนละความหมายกับ "เขาไม่ได้บอกมา"
 *
 *  ⚠️ ต้องรับทั้ง null และ '' · เราเก็บลงเครื่องเป็น null แต่ Apps Script เขียนลงชีต
 *     ด้วย toRow() ที่แปลง null เป็น '' พอ pull กลับมาจึงได้สตริงว่าง (ไม่ใช่ 0
 *     เพราะ getValues() คืน '' สำหรับเซลล์เปล่า) ส่วนศูนย์จริงกลับมาเป็นเลข 0 */
function deltaWipNum(d){
  // ⚠️ ยอดที่แก้มือชนะยอดในไฟล์ทุกที่ รวมช่อง Wip bal. บนกระดาษ (เจ้าของสั่ง 15 ก.ย. 2026)
  //    ทุกจุดอ่านยอดของ Delta ผ่านฟังก์ชันนี้ จึงไม่ต้องไปแก้ทีละหน้า · ยอดดิบของไฟล์ดูที่ deltaWipFileNum
  const o = deltaWipOverride(d);
  return o != null ? o : deltaWipFileNum(d);
}

/** ยอดตามไฟล์ของ Delta ล้วน ๆ ไม่สนการแก้มือ — ใช้โชว์คู่กับยอดที่แก้ · กติกาช่องว่างเหมือน deltaWipNum */
function deltaWipFileNum(d){
  if(!d) return null;
  const txt = String(d.wip == null ? '' : d.wip).trim();
  if(txt === '') return null;
  const n = Number(txt);
  return isFinite(n) ? n : null;
}

/** ยอดที่แก้มือไว้บนแถวนี้ — null ถ้าไม่ได้แก้หรือยกเลิกแล้ว (รับทั้ง null และ '' เหตุผลเดียวกับ deltaWipNum) */
function deltaWipOverride(d){
  if(!d) return null;
  const txt = String(d.wipOverride == null ? '' : d.wipOverride).trim();
  if(txt === '') return null;
  const n = Number(txt);
  return isFinite(n) ? n : null;
}

/** ข้อความอธิบายการแก้มือ — ยอดในไฟล์ · ยอดที่แก้ · ใครแก้ · เมื่อไหร่ · เพราะอะไร (ยังไม่ escape) */
function deltaOverrideTip(d){
  const file = deltaWipFileNum(d), ov = deltaWipOverride(d);
  const t = Date.parse(d.overrideAt);
  return `ไฟล์ของ Delta ${file == null ? 'ว่าง' : numFmt(file)} → แก้มือเป็น ${numFmt(ov)}`
    + ` · โดย ${d.overrideBy || '-'}` + (isFinite(t) ? ` · ${fmtDateTH(isoLocal(new Date(t)))}` : '')
    + ` · เหตุผล: ${d.overrideNote || '-'}`;
}

/** ยอดค้างของ Delta หลังหักยอดที่เราส่งแล้วแต่ Delta ยังไม่นับ — ใช้เฉพาะหน้ายอดคงคลัง FG
 *
 *  ไฟล์ Call In บันทึกยอดส่งช้ากว่าเราไม่แน่นอน — เจ้าของเจอ 15 ก.ย. 2026: ส่งของไปหลายรอบก่อนวันนำเข้าไฟล์
 *  แต่ไฟล์ยังให้ค้างเต็มยอดสั่ง (Delta ยังไม่บันทึกยอดส่งเลย) · เจ้าของจึงเลือกเกณฑ์ที่ไม่ใช้วันที่
 *
 *    Delta นับส่งแล้ว  = ยอดสั่ง − Wip bal. ในไฟล์
 *    Delta ยังไม่นับ   = ยอดที่เราส่งทั้งหมด − ที่ Delta นับแล้ว   (ไม่ต่ำกว่า 0)
 *    ยอดที่แสดง        = Wip bal. − ที่ Delta ยังไม่นับ             (ไม่ต่ำกว่า 0)
 *
 *  ⚠️ ห้ามเอาไปใช้กับหน้าใบส่งสินค้าหรือกระดาษ — ช่อง Wip bal. บนใบต้องเป็นยอดของ Delta ตรง ๆ
 *     (เจ้าของสั่ง 1 ก.ย. 2026 · 14 ก.ย. 2026 ลองให้หักทุกที่แล้วเปลี่ยนเป็นเฉพาะหน้า FG)
 *  ⚠️ ช่อง "ต่าง" จึงไม่บอกแล้วว่า Delta บันทึกช้ากว่าเรา (ใบที่ช้าจะขึ้นว่าตรง)
 *     แต่ยังบอกอีกทิศ — Delta นับส่งมากกว่าที่เราคีย์ (เราอาจลืมคีย์ยอดส่ง) ยังขึ้นว่าต่างเหมือนเดิม
 *  ⚠️ ถือว่ายอดสั่งของเราเท่ากับ PO QTY ของ Delta · ไม่ตรงเมื่อไหร่ตัวเลขนี้เพี้ยนตาม
 *     (หน้าเทียบไฟล์ Call In เตือน PO QTY ไม่ตรงอยู่แล้ว)
 *  ⚠️ #87 เคยหักเฉพาะยอดที่ส่งตั้งแต่วันนำเข้าไฟล์ — ใช้ไม่ได้เมื่อ Delta บันทึกช้าหรือเรานำเข้าช้า
 *
 *  คืน null ถ้า Delta ไม่ได้ให้ตัวเลข (ไม่อยู่ในไฟล์งวดล่าสุด หรือเว้นช่องว่าง) — ไม่มีอะไรให้หัก ห้ามเดา */
function deltaWipLeft(dw, orderQty, shipped){
  const raw = deltaWipNum(dw);
  if(raw == null) return null;
  const counted = Math.max(0, (Number(orderQty) || 0) - raw);
  const uncounted = Math.max(0, (Number(shipped) || 0) - counted);
  return {raw, counted, uncounted, left: Math.max(0, raw - uncounted), week: dw.week};
}

/** งวดของไฟล์ Call In ที่นำเข้าล่าสุด — ตัวตัดสินว่าใบไหนนับว่า "อยู่ในรอบนี้"
 *
 *  ⚠️ เทียบด้วย "งวด" ไม่ใช่ "การนำเข้าครั้งล่าสุด" เพราะหนึ่งงวดมีได้หลายชีต
 *     (ไฟล์ WK 35 ตัวจริงมีสองชีต) ถ้าเทียบเป็นครั้ง พอนำเข้าชีตที่สอง
 *     ใบของชีตแรกจะหายจากจอทั้งชุด
 *
 *  เหตุผลที่ต้องตัดสินด้วย createdAt อยู่ที่ deltaWipNewer() */
function currentDeltaWeek(rows = state.deltaWip){
  let best = null;
  rows.forEach(d=>{
    if(d.voided) return;
    if(!best || deltaWipNewer(d, best)) best = d;
  });
  return best ? String(best.week) : null;
}

/** ใบที่ "ตอนนี้เห็นยอดของ Delta อยู่" แล้วจะไม่เห็น ถ้างวดที่ยึดอยู่เปลี่ยนไปเป็น newWeek
 *
 *  🚨 currentDeltaWeek() เป็นค่าเดียวของทั้งแอป ไม่ได้แยกตามหน่วย — นำเข้าไฟล์ของงวดอื่น
 *     จึงทำให้ deltaWipOf() ของ **ทุกหน่วย** ตกด่านงวดพร้อมกัน ยอดหายจากหน้า FG ·
 *     หน้าใบส่งสินค้า · และช่อง Wip bal. บนกระดาษ FM-ST-07
 *
 *  🚨 และกดนำเข้าไฟล์เดิมซ้ำกู้คืนไม่ได้ — saveDeltaWip() เจอแถวของงวดนั้นอยู่แล้ว
 *     จึง Object.assign ทับที่เดิมโดย **ไม่บัมป์ createdAt** ส่วน deltaWipNewer()
 *     ตัดสินด้วย createdAt ก่อน งวดที่ยึดอยู่จึงไม่ขยับ (รันพิสูจน์แล้ว 22 พ.ย. 2569)
 *     ทางกู้มีทางเดียวคือนำเข้าไฟล์ของ "งวดใหม่" นั้นด้วยชื่อชีตที่เป็นงวดเดิม
 *     ด่านนี้จึงต้องอยู่ "ก่อน" กดเก็บ ไม่ใช่ฟ้องทีหลัง
 *
 *  🚨 ห้ามเดาว่า "งวดที่เก็บจะกลายเป็นงวดที่ยึด" — จริงเฉพาะตอนเกิดแถวใหม่
 *     saveDeltaWip() เจอแถว (ใบ+งวด) เดิมแล้ว Object.assign ทับโดยไม่บัมป์ createdAt (B4)
 *     งวดที่ยึดจึงไม่ขยับ และการ "เก็บไฟล์เดิมซ้ำ" ไม่ได้ทำให้ใครเสียยอดเลย
 *     ฉบับแรกเดาเอา แล้วเตือนว่า "จะเสียทันที" ในฉากที่เก็บแล้วไม่เสียอะไร (ผู้ตรวจ #145 รันพิสูจน์)
 *     ตอนนี้จึง **จำลองผลของการเก็บบนสำเนาแถว** แล้วถามคำถามเดิมสองครั้ง ก่อนกับหลัง
 *     ชุดกฎการมองเห็น (currentDeltaWeek + แถวใหม่สุดของใบ) จึงมีชุดเดียว ไม่มีทางหลุดจากกัน
 *
 *  🚨 ตัดสิน **ต่อใบ** ห้ามตัดด้วยหน่วย — ไฟล์จริง "หนึ่งชีตไม่ใช่หนึ่งหน่วย"
 *     ชีตที่สองของ WK 35 ตัวจริงมี TUE-U 59 ใบ และ TUE-H ปนมา 1 ใบ
 *     ฉบับแรกตัดใบทิ้งทั้งหน่วยที่ชีตครอบ ใบปน 1 ใบจึงพา TUE-H ทั้ง 341 ใบออกจากการนับ
 *     = ด่านเงียบสนิทกับไฟล์จริงทุกชีต (ผู้ตรวจ #145 รันพิสูจน์ · CLAUDE.md เตือนข้อนี้ไว้ตรง ๆ)
 *
 *  🚨 นับเฉพาะใบที่ **ยังค้างส่ง** (wipBalance > 0) — ใบที่ส่งครบแล้ว Delta ตัดออกจาก
 *     ไฟล์งวดใหม่เป็นเรื่องปกติทุกสัปดาห์ ซึ่งเป็นเหตุผลทั้งหมดที่ deltaWipOf() มีด่านงวด
 *     นับรวมแล้วกล่องจะเด้งด้วยเลขที่เป็นเรื่องปกติ = คำเตือนที่ไม่มีใครอ่าน
 *     เกณฑ์เดียวกับหน้า FG ("ส่งครบแล้วไม่มีอะไรต้องเทียบ · ยังค้างแล้วไม่มีในไฟล์ต้องฟ้อง")
 *
 *  ⚠️ เทส "เลขที่เตือนต้องตรงกับที่เสียจริง" กันสำเนาการเขียนแถวข้างล่างหลุดจาก saveDeltaWip() */
function deltaWeekSwitchLoss(newWeek, items){
  const orderById = {}; activeOrders().forEach(o=>orderById[o.id]=o);
  const picked = (items || []).filter(it => orderById[it.id]);
  if(!picked.length) return [];          // = ทางที่ saveDeltaWip() คืนก่อนแตะอะไร

  /* สำเนาผลของการเก็บ — สองขั้นเดียวกับ saveDeltaWip() เป๊ะ ๆ
     1) ล้างแถวของใบที่อยู่ในชีตนี้  2) เขียนทับแถว (ใบ+งวด) เดิม หรือเพิ่มแถวใหม่
     ค่า wip ไม่มีผลกับการมองเห็น จึงไม่ต้องจำลอง */
  const inSheet = new Set(picked.map(it => it.id));
  const now = new Date().toISOString();
  const post = state.deltaWip.map(d => inSheet.has(d.orderId) ? {...d, voided: true} : d);
  picked.forEach(it=>{
    const i = post.findIndex(d => d.orderId === it.id && String(d.week) === String(newWeek));
    if(i > -1) post[i] = {...post[i], voided: false};
    else post.push({orderId: it.id, week: String(newWeek), createdAt: now, voided: false});
  });

  /* ใบที่มองเห็นยอดอยู่ในชุดแถวหนึ่ง — ใช้กฎเดียวกับ deltaWipOf() คือหาแถวใหม่สุดของใบนั้น
     แล้วค่อยเทียบกับงวดที่ยึดอยู่ของชุดนั้น · ไม่ใช่ "มีแถวของงวดนี้ไหม" ซึ่งคนละคำตอบ */
  const visible = rows => {
    const wk = currentDeltaWeek(rows);
    const best = new Map();
    rows.forEach(d=>{
      if(d.voided) return;
      const b = best.get(d.orderId);
      if(!b || deltaWipNewer(d, b)) best.set(d.orderId, d);
    });
    const out = new Set();
    best.forEach((d, id)=>{ if(wk != null && String(d.week) === String(wk)) out.add(id); });
    return out;
  };

  const after = visible(post);
  const cumMap = buildCumMap(state.records);
  return Array.from(visible(state.deltaWip)).filter(id=>{
    if(after.has(id)) return false;
    const o = orderById[id];
    return !!o && wipBalance(o, cumMap[id]) > 0;
  });
}

/** เลขสัปดาห์จากชื่อชีต เช่น "X'FRM3M4 wk34" -> "34"
 *  ไฟล์จริงตั้งชื่อชีตแบบนี้ทุกใบ ถ้าวันหนึ่งไม่ตรงรูปแบบ ให้คนพิมพ์เอง */
function weekFromSheetName(name){
  const m = /wk[ ]*([0-9]{1,2})/i.exec(String(name||''));
  return m ? String(Number(m[1])) : '';
}

/** เก็บยอดของ Delta จากไฟล์ที่เพิ่งเทียบ — หนึ่งแถวต่อ (ใบสั่ง + งวด)
 *  นำเข้าชีตที่สองของงวดเดียวกันต้อง "เพิ่ม" ไม่ใช่ทับของชีตแรก
 *  เพราะไฟล์จริงมีหลายชีตต่อหนึ่งสัปดาห์ แบ่งตามกลุ่มสินค้า */
function saveDeltaWip(items, week, fileName){
  const now = new Date().toISOString();
  const known = new Set(activeOrders().map(o=>o.id));

  /* ขอบเขตของการล้าง = "ใบที่อยู่ในชีตนี้จริง ๆ" ไม่ใช่ทั้งหน่วย และไม่ใช่ทั้งงวด
   *
   * ⚠️ เปิดไฟล์ Call In ของ WK 35 ตัวจริงดูเมื่อ 5 ก.ย. 2026 — ชีตไม่ได้แบ่งตามหน่วย
   *    อย่างที่เข้าใจกันมาตลอด:
   *      ชีตแรก   348 ใบ = TUE-H 342 + รหัสที่แยกหน่วยไม่ได้ 6
   *      ชีตที่สอง  60 ใบ = TUE-U  59 + TUE-H ปนมา 1 ใบ
   *    ถ้าล้าง "ทั้งหน่วย" ใบ TUE-H ที่ปนอยู่ในชีตที่สองใบเดียว จะพายอดของ TUE-H
   *    อีก 341 ใบที่ชีตแรกเพิ่งเขียนหายไปด้วย · ต่อใบเท่านั้นถึงจะปลอดภัย
   *    และต่อใบยังไม่ต้องพึ่ง subNameFromPo() เลย จึงทนกับรหัส PO ที่แยกหน่วยไม่ออก */
  const inFile = new Set();
  items.forEach(it=>{ if(known.has(it.id)) inFile.add(it.id); });
  if(!inFile.size) return {added:0, updated:0, cleared:0, blank:0};

  // ล้างยอดเดิมของใบเหล่านั้นให้หมดก่อน แล้วค่อยเขียนของไฟล์นี้ลงไป (B1 — voided ไม่ splice)
  let cleared = 0;
  state.deltaWip.forEach(d=>{
    if(d.voided || !inFile.has(d.orderId)) return;
    d.voided = true; d.updatedAt = now; d._dirty = true;
    cleared++;
  });

  let added = 0, updated = 0, blank = 0;
  items.forEach(it=>{
    if(!known.has(it.id)) return;              // ใบที่เราไม่รู้จัก ไม่เก็บ

    /* ⚠️ ช่องว่างในไฟล์ของ Delta แปลว่า "ไม่รู้" ไม่ใช่ "ค้างศูนย์" — เก็บเป็น wip:null
     *    Number('') ได้ 0 และ isFinite(0) เป็นจริง ถ้าเช็กแค่ isFinite ช่องว่างจะกลายเป็น 0
     *    แล้วกระดาษจะพิมพ์ 0 ส่งถึงลูกค้า ซึ่งอ่านว่า "ไม่มีของค้างแล้ว"
     *
     * ⚠️ ต้องเก็บแถวไว้ถึงจะว่าง ห้าม return ทิ้ง — "มีแถว" คือหลักฐานว่าใบนี้อยู่ในไฟล์
     *    ของเดิม return ทิ้ง ยอดที่ผิดจากการอัปครั้งก่อนจึงรอดมาตลอด อัปทับกี่ครั้งก็ไม่หาย
     *    ซึ่งคืออาการที่ #62 แจ้งมา · ชีตแรกของไฟล์จริงมีใบแบบนี้ 39 ใบ */
    const txt = String(it.fileWip == null ? '' : it.fileWip).trim();
    const num = txt === '' ? NaN : Number(txt);
    const wip = isFinite(num) ? num : null;
    if(wip == null) blank++;
    const i = state.deltaWip.findIndex(d => d.orderId===it.id && String(d.week)===String(week));
    if(i > -1){
      Object.assign(state.deltaWip[i], {wip, fileName, voided:false, updatedAt:now, _dirty:true});
      updated++;
    } else {
      state.deltaWip.push({
        id: uid(), orderId: it.id, week: String(week), wip, fileName,
        deviceName: state.deviceName, createdAt: now, updatedAt: now, voided:false, _dirty:true
      });
      added++;
    }
  });
  saveState();
  doSync();
  return {added, updated, cleared, blank};
}

/* ---------- ยอดคงคลัง FG ---------- */
/*
 * ⚠️ สามจำนวนนี้ไม่ใช่อันเดียวกัน เอามาเทียบผิดคู่แล้วจะสรุปว่า "ยอดไม่ตรง" ทั้งที่ทั้งสองฝั่งถูก
 *
 *   FG คงเหลือ        Σ inspection − Σ shipping   ของสำเร็จรูปที่อยู่ในคลังตอนนี้
 *   ยอดค้างส่งของเรา   Σ (orderQty − shipped)      เรายังติดลูกค้าอยู่เท่าไหร่ ตามบัญชีเรา
 *   ยอดค้างส่งของ Delta Σ deltaWip จากไฟล์          Delta คิดว่าเรายังติดเขาอยู่เท่าไหร่
 *
 * คู่ที่เทียบกันได้คือสองอันหลัง — FG เทียบกับของ Delta ไม่ได้
 * เพราะ FG ไม่รวมของที่ยังไม่ได้ผลิต ส่วนยอดค้างส่งรวม
 *
 * ⚠️ ไม่มีที่ไหนเก็บยอดคงเหลือไว้เป็นตัวเลข คิดสดจากสมุดทุกครั้ง (กฎเดียวกับ A1)
 *    ที่ไหนแก้ยอดได้โดยไม่เขียนสมุด ที่นั่นคือจุดที่ตัวเลขเริ่มเชื่อไม่ได้
 */

/** ยอดคงคลัง FG รายกลุ่ม — หนึ่งแถวต่อ (P/N + หน่วย)
 *  แยกตามหน่วยเพราะของ TUE-U / TUE-H / TUE-T ไม่ปนกัน และใบส่งสินค้าก็แยกหน่วยอยู่แล้ว */
function fgRows(){
  const cum = buildCumMap(state.records);
  const byKey = new Map();
  // งวดเดียวกับที่หน้าใบส่งสินค้ายึด — ใบที่ Delta ตัดออกจากไฟล์งวดล่าสุดไม่นับเป็นยอดค้างของ Delta (ดู deltaWipOf)
  const curWeek = currentDeltaWeek();

  activeOrders().forEach(o=>{
    const pn = String(o.pn == null ? '' : o.pn);
    const unit = String(o.subName || '');
    const key = pn + '|' + unit;
    if(!byKey.has(key)) byKey.set(key, {
      pn, unit, orders:[], inQty:0, outQty:0, ourWip:0, deltaWip:0, deltaHave:0
    });
    const g = byKey.get(key);
    const c = cum[o.id] || emptyCum();
    const inQty = Number(c.inspection)||0;
    const outQty = Number(c.shipping)||0;

    // ⚠️ ไม่ครอบยอดด้วย orderQty — FG คือของที่นับได้จากสมุด ไม่ใช่ของที่ควรจะเป็น
    //    ถ้าครอบไว้ ข้อมูลที่คีย์ผิดจะถูกกลบจนไม่มีใครเห็น
    g.inQty += inQty;
    g.outQty += outQty;
    g.ourWip += wipBalance(o, c);

    // ⚠️ นับเฉพาะใบที่ Delta กรอกตัวเลขมาจริง · ใบที่อยู่ในไฟล์แต่เว้นช่องไว้
    //    ไม่มียอดให้เทียบ ถ้านับเป็น 0 ช่อง "ต่าง" จะฟ้องว่ายอดไม่ตรงทั้งที่ไม่มีข้อมูล
    const dw = deltaWipOf(o.id, curWeek);
    // หักยอดที่เราส่งแล้วแต่ Delta ยังไม่นับ — เจ้าของเลือก 15 ก.ย. 2026 ให้หักเฉพาะหน้านี้ (ดู deltaWipLeft)
    const dl = deltaWipLeft(dw, o.orderQty, outQty);
    const dwNum = dl ? dl.left : null;
    if(dwNum != null){ g.deltaWip += dwNum; g.deltaHave++; }
    g.orders.push({o, inQty, outQty, ourWip: wipBalance(o, c), delta: dl, dw});
  });

  const rows = [];
  byKey.forEach(g=>{
    g.orders.sort((a,b)=> String(a.o.poNo).localeCompare(String(b.o.poNo)));
    g.fg = g.inQty - g.outQty;
    // เทียบเฉพาะใบที่ Delta มีข้อมูล ไม่งั้นเอาผลบวกของ 2 ใบไปเทียบกับ 5 ใบ แล้วสรุปผิด
    g.ourWipCmp = g.orders.reduce((n,x)=> n + (x.delta ? x.ourWip : 0), 0);
    g.diff = g.ourWipCmp - g.deltaWip;
    /* ⚠️ "เทียบไม่ได้" นับเฉพาะใบที่ **เรายังมียอดค้างส่ง** — Delta ตัดใบที่ส่งครบแล้วออกจาก
     *    ไฟล์งวดใหม่เลย ไม่ได้ใส่ 0 ให้ (ดู deltaWipOf) การไม่มียอดของใบนั้นจึงเป็นเรื่องปกติ
     *    ที่สองฝั่งเห็นตรงกัน ไม่ใช่ช่องว่างข้อมูล
     *    นับรวมทุกใบแล้วกลุ่มเก่าที่ทยอยส่งจบไปหลายใบจะขึ้น "ตรงเท่าที่เทียบได้" ตลอดไป
     *    ทั้งที่ใบที่ยังค้างตรงกับไฟล์หมด · ป้ายที่ขึ้นเกือบทุกแถวก็ไม่เหลือความหมาย
     *    (เจ้าของแจ้ง 6 พ.ย. 2026)
     *    ⚠️ ใบที่ยังค้างส่งแล้วไม่มีในไฟล์ ยังต้องฟ้องต่อไป — นั่นคือเรื่องที่ต้องเอาไปคุยกับ Delta
     *       (เทสคู่กันสองข้อใน fg.spec.js คุมทั้งสองทิศไว้) */
    g.noDelta = g.orders.filter(x=> !x.delta && x.ourWip > 0).length;
    rows.push(g);
  });
  rows.sort((a,b)=> a.unit.localeCompare(b.unit) || a.pn.localeCompare(b.pn));
  return rows;
}

/** การเคลื่อนไหวของกลุ่มหนึ่ง เรียงตามวัน พร้อมยอดสะสม — โครงเดียวกับการ์ดของ Bin Card */
function fgMoves(pn, unit){
  const ids = new Set(activeOrders()
    .filter(o=> String(o.pn == null ? '' : o.pn) === String(pn) && String(o.subName||'') === String(unit))
    .map(o=>o.id));
  /* เก็บทั้งใบ ไม่ใช่แค่ `poNo` — ตารางการเคลื่อนไหวโชว์ `PO Date` กับ `PO qty.` ด้วย
     เป็นแค่ตารางค้นด้วย `id` · ใบไหนได้ขึ้นตารางตัดสินที่ `ids` ข้างบนแล้ว (เฉพาะใบที่ไม่ยกเลิก) */
  const poOf = {};
  state.orders.forEach(o=>{ poOf[o.id] = o; });

  const moves = state.records
    .filter(r=> !r.voided && ids.has(r.orderId) && (r.process==='inspection' || r.process==='shipping'))
    .map(r=>{
      const o = poOf[r.orderId];
      /* ครอบ Number() ที่นี่ ไม่ใช่ปล่อยให้ numFmt ครอบตอนวาด — ค่าที่ซิงค์มาเป็นสตริงได้
         และ fgMoves() คืนข้อมูลให้ใครก็เรียกได้ ใครเอาไปบวกจะได้ '100'+100 = '100100' */
      return { date:r.date, po:(o && o.poNo) || '', poDate:(o && o.orderDate) || '',
        poQty:Number(o && o.orderQty)||0, kind:r.process, qty:Number(r.qty)||0 };
    })
    /* รับเข้าก่อนส่งออกในวันเดียวกัน — ยอดวิ่งจึงไม่ติดลบกลางวัน
       🚨 ต้องมีชั้นที่สาม (`cmpText(a.po, b.po)`) ไม่งั้นตัวเทียบ **ไม่สอดคล้องกันเอง**
          วันเท่ากันและขั้นเท่ากันจะคืน −1 ทั้งสองทิศ → ลำดับขึ้นกับอัลกอริทึมของ V8 ไม่ใช่ขึ้นกับข้อมูล
          ผู้ตรวจ #142 รอบ 11 รันวัด: ใส่ `rA 100 · rB 200 · rC 300` วันเดียวกัน จอขึ้น **กลับทาง**
       ⚠️ เครื่องที่นำเข้าไฟล์เองกับเครื่องที่ซิงค์มาได้ลำดับในอาร์เรย์คนละแบบ สองคนเปิดเทียบกัน
          จะไล่บรรทัดตรงกันไม่ได้ (กฎเดียวกับรายการใบย้อนแย้งและหน้ายอดรายวันทุกขั้น)
       ⚠️ ต้องเป็น `cmpText` ไม่ใช่ `localeCompare` ตรง ๆ — รหัส PO ที่เป็นเลขล้วนซิงค์มาเป็น `number` ได้
          แล้วตัวเลขไม่มีเมธอดนั้น จะ throw กลางการวาดจอ (ทั้งตารางไม่ขึ้นเลย) */
    .sort((a,b)=> a.date.localeCompare(b.date)
      || (a.kind === b.kind ? cmpText(a.po, b.po) : (a.kind === 'inspection' ? -1 : 1)));

  let bal = 0;
  moves.forEach(m=>{ bal += (m.kind==='inspection' ? m.qty : -m.qty); m.balance = bal; });
  return moves;
}

/* ---------- ใบส่งสินค้า: ข้อมูลและการคิดยอด ---------- */
/*
 * ⚠️ หน่วยของการกรอกคือ "P/N" ไม่ใช่ "PO" — ตรงกับใบจริงที่ใช้อยู่หน้างาน
 *    ในใบจริง ช่องจำนวนต่อกล่อง/กล่อง/เศษ ถูก merge ข้ามแถวของ PO ทุกใบที่เป็น P/N เดียวกัน
 *    เพราะของถูกบรรจุรวมกันตาม P/N แล้วค่อยตัดเข้าใบสั่งทีหลัง
 *
 * จึงแยกเป็นสองเรื่องที่เก็บคนละที่
 *   ยอดบรรจุของกลุ่ม   เก็บใน state.deliveryNotes หนึ่งแถวต่อ (วันที่ + หน่วย + P/N)
 *                      orderId ของแถวพวกนี้เว้นว่างไว้ เพราะไม่ได้เป็นของใบสั่งใบใดใบหนึ่ง
 *   ยอดที่ตัดเข้าแต่ละใบ  เก็บเป็น record ยอดส่งของตามปกติ (orderId|shipping|date)
 *
 * ⚠️ ระบบไม่ตัดยอดเข้าใบให้เอง — เจ้าของยืนยันว่าคนเป็นคนเลือกเองว่าใบไหนเท่าไหร่
 *    ห้ามใส่การเฉลี่ยอัตโนมัติกลับเข้ามาโดยไม่ถามก่อน มันคือการตัดสินใจทางธุรกิจ ไม่ใช่เรื่องคณิตศาสตร์
 */

/** วันปฏิทิน YYYY-MM-DD -> เลข serial ของ Excel
 *  กลับทางกับ excelSerialToISO() ที่ใช้ -25569 · ทั้งคู่ยึด UTC เที่ยงคืนเหมือนกัน
 *  จึงไม่มีทางเลื่อนวันไม่ว่าเครื่องจะอยู่เขตเวลาไหน (INVARIANTS หมวด C) */
function isoToExcelSerial(iso){
  const d = dateFromISO(iso);
  if(!d) return null;
  return Math.round(d.getTime()/86400000) + 25569;
}

/** ยอดที่ตัดเข้าใบสั่งใบหนึ่งในวันหนึ่ง = ยอดส่งของที่บันทึกไว้แล้ว */
function allocOf(orderId, date){
  const r = state.records.find(x => x.orderId===orderId && x.process==='shipping'
                                && x.date===date && !x.voided);
  return r ? (Number(r.qty)||0) : 0;
}

/** P/N เทียบกันเป็นข้อความเสมอ
 *
 *  ⚠️ P/N มาถึงแอปได้สองทาง และชนิดข้อมูลไม่เหมือนกัน
 *       นำเข้าไฟล์ Excel → ผ่าน String(...).trim() จึงเป็นข้อความ
 *       ซิงค์จาก Google Sheets → คัดลอกมาตรง ๆ ถ้าชีตเก็บเป็นตัวเลข ก็ได้ตัวเลขมา
 *     แถมค่าที่อ่านจาก DOM (dataset) เป็นข้อความเสมอ
 *
 *  ถ้าเทียบด้วย === ตรง ๆ เครื่องที่รับข้อมูลมาจากการซิงค์จะหายอดบรรจุของตัวเองไม่เจอ
 *  กรอกต่อกล่องแล้วหายตอนรีเฟรช · กล่องกับเศษไม่ขึ้น · และใบที่ออกมามีจำนวนเป็น 0
 *  พนักงานเจอของจริง 1 ก.ย. 2026 บนมือถือ ส่วนเครื่องที่นำเข้าไฟล์เองไม่เจอเลย */
const samePn = (a, b) => String(a == null ? '' : a) === String(b == null ? '' : b);

/** ยอดบรรจุของกลุ่ม P/N ในวัน+หน่วยนั้น (ถ้ายังไม่เคยกรอกจะคืน null) */
function packingOf(date, unit, pn){
  return state.deliveryNotes.find(d => !d.voided && d.date===date && d.unit===unit
                                    && !d.orderId && samePn(d.pn, pn)) || null;
}

/** จัดกลุ่มตาม P/N — โครงเดียวกับที่ใบจริงเรียง
 *
 *  ⚠️ ทิศทางของตัวเลข (เปลี่ยนเมื่อ 31 ส.ค. 2026 ตามที่พนักงานเสนอ)
 *
 *     ยอดที่คนกรอกคือ "จำนวนที่ส่งของแต่ละ PO" · ยอดรวมของกลุ่มคือผลบวกของ PO ทุกใบ
 *     แล้วโปรแกรมแบ่งเป็นกล่องกับเศษให้จาก ต่อกล่อง ที่กรอกไว้
 *
 *     ของเดิมกลับทาง คือกรอกยอดรวมของกลุ่มก่อนแล้วค่อยมาแบ่งเข้า PO ทีหลัง
 *     ซึ่งทำให้มีเลขสองชุดที่ต้องตรงกันเอง และเกิดสถานะ "ตัดยังไม่ครบ / ตัดเกิน" ได้ตลอด
 *     ทางใหม่ทำให้สถานะนั้นหายไปโดยโครงสร้าง ไม่ใช่แค่กันไว้
 *
 *  กลุ่มที่ "แก้กล่องเอง" คือกลุ่มที่เลขกล่อง/เศษที่เก็บไว้ ไม่ตรงกับที่ canonicalPack คิดให้
 *  ไม่ต้องเก็บธงบอกโหมด จึงไม่ต้องเพิ่มคอลัมน์ในตารางที่ซิงค์ และไม่ต้อง deploy Apps Script ใหม่
 *
 *  เรียงกลุ่มตามใบที่เก่าสุดในกลุ่ม และเรียงใบในกลุ่มตามวันสั่งเก่าสุดก่อน */
function deliveryGroups(date, unit){
  const cum = buildCumMap(state.records);
  const byPn = new Map();
  const curWeek = currentDeltaWeek();

  activeOrders().filter(o => o.subName === unit).forEach(o=>{
    const alloc = allocOf(o.id, date);

    /* Wip bal. คือยอดค้าง "ก่อน" ส่งรอบนี้ จึงต้องหักยอดที่ตัดเข้าใบวันนี้ออกจากยอดส่งสะสมก่อน
     *
     * ⚠️ ห้ามคิดเป็น wipBalance(o, cum) + alloc — เคยเขียนแบบนั้นแล้วคำเตือน "เกิน" ตายสนิท
     *    เพราะ wipBalance() ครอบไม่ให้ติดลบ พอส่งเกินยอดสั่ง ค่าที่ครอบแล้วเป็น 0
     *    บวก alloc กลับเข้าไปจึงได้ค่าเท่ากับ alloc พอดี แล้วเงื่อนไข alloc > wip เป็นเท็จเสมอ
     *    ทดสอบแล้ว สั่ง 1,000 ตัดเข้าใบ 3,000 ก็ไม่เตือนอะไรเลย (เจอ 2 ก.ย. 2026)
     *
     * wipBefore ปล่อยให้ติดลบได้ เพื่อให้เทียบว่า "เกิน" ได้จริง
     * ส่วนตัวเลขที่โชว์และพิมพ์ลงกระดาษยังครอบที่ 0 เหมือนเดิม */
    const shippedBefore = ((cum[o.id] && cum[o.id].shipping) || 0) - alloc;
    const wipBefore = (Number(o.orderQty) || 0) - shippedBefore;
    const wip = Math.max(0, wipBefore);
    const dw = deltaWipOf(o.id, curWeek);
    /* ⚠️ อ่านยอดผ่าน deltaWipNum() เสมอ ห้ามหยิบ dw.wip ดิบ ๆ
     *    เครื่องที่รับข้อมูลมาจากการซิงค์ได้ '' แทน null (ดูคอมเมนต์ของ deltaWipNum)
     *    ซึ่ง Number('')||0 ได้ 0 และ '' == null เป็นเท็จ สองทางนี้พา 0 ลงกระดาษได้ทั้งคู่ */
    /* ⚠️ หน้านี้และกระดาษใช้ยอดดิบของ Delta — ห้ามหักยอดที่ Delta ยังไม่นับ (deltaWipLeft)
     *    เจ้าของเลือกให้หักเฉพาะยอดที่โชว์ในหน้ายอดคงคลัง FG (14–15 ก.ย. 2026) */
    const dwNum = deltaWipNum(dw);
    const deltaLeft = dwNum == null ? 0 : dwNum;

    /* ⚠️ กติกาของยอด Delta ในตัวกรองนี้ — อ่านให้จบก่อนแก้
     *
     *    ใช้ "เพิ่มแถว" ได้    ✅   ใช้ "ตัดแถวทิ้ง" ไม่ได้เด็ดขาด ❌
     *
     * ที่ห้ามคือการเอา deltaWip ไปแทน wip ของเรา — PO ที่ไม่มีในไฟล์ Delta
     * จะหายจากหน้าจอจนส่งของใบนั้นไม่ได้เลย (กับดักเดียวกับใบที่ส่ง 0 ใน PR #43)
     *
     * แต่การเพิ่มแถวตอน Delta ยังค้างอยู่ ปลอดภัย เพราะมีแต่ทำให้เห็นมากขึ้น ไม่มีทางทำให้หาย
     * และจำเป็น — พนักงานเจอของจริง 2 ก.ย. 2026 ว่าใบที่เราตัดยอดส่งครบไปแล้ว
     * แต่ Delta ยังบันทึกว่าค้างอยู่ จะหายจากหน้าจอจนใส่ลงใบส่งของไม่ได้
     * ทั้งที่ Delta ยังรอของใบนั้นอยู่ */
    if(wip <= 0 && alloc <= 0 && deltaLeft <= 0) return;
    // จัดกลุ่มด้วยข้อความเสมอ ไม่งั้น P/N เดียวกันที่มาคนละทางจะแตกเป็นสองกลุ่ม
    const key = String(o.pn == null ? '' : o.pn);
    if(!byPn.has(key)) byPn.set(key, []);
    byPn.get(key).push({o, wip, alloc, deltaWip: dwNum, deltaRow: dw, deltaWeek: dw ? dw.week : '',
      /* อยู่ในไฟล์ Call In "ของงวดล่าสุด" หรือไม่ — คนละเรื่องกับ "มียอด" (ดู deltaWipNum)
       *
       * ⚠️ ต้องเทียบงวดด้วย ห้ามใช้แค่ !!dw · ใบที่ Delta ตัดออกจากไฟล์รอบนี้
       *    ยังมีแถวของงวดก่อนค้างอยู่ (เราเก็บประวัติไว้ ไม่ได้ลบ) ถ้าไม่เทียบงวด
       *    ใบนั้นจะยังโชว์อยู่บนจอพร้อมยอดของสัปดาห์ที่แล้ว ซึ่งคือสิ่งที่เจ้าของสั่งให้เลิก */
      inCallIn: !!dw && String(dw.week) === curWeek,
      // แถวนี้โผล่มาเพราะ Delta ยังค้าง ทั้งที่บัญชีเราส่งครบแล้ว — ต้องบอกคนคีย์ให้รู้
      onlyDelta: wip <= 0 && alloc <= 0 && deltaLeft > 0, wipBefore});
  });

  const groups = [];
  byPn.forEach((orders, pn)=>{
    orders.sort((a,b)=> (a.o.orderDate||'').localeCompare(b.o.orderDate||'')
                     || String(a.o.poNo).localeCompare(String(b.o.poNo)));
    const pack = packingOf(date, unit, pn);
    // ยอดรวมของกลุ่มคือผลบวกของที่ส่งแต่ละ PO — เป็นตัวเลขต้นทางเพียงตัวเดียว
    const qty = orders.reduce((s,x)=> s + x.alloc, 0);
    const perBox = Number(pack && pack.perBox) || 0;
    const auto = canonicalPack(qty, perBox);
    // ⚠️ กติกา: ข้อมูลเก็บเฉพาะสิ่งที่ "คนพิมพ์" เท่านั้น
    //    กล่อง 0 เศษ 0 = ยังไม่มีใครแก้ ให้โปรแกรมคิดสดจากยอดรวมทุกครั้ง
    //    ห้ามเก็บค่าที่โปรแกรมคิดให้ลงข้อมูล — เคยทำแล้วพัง เพราะพอยอดเปลี่ยน
    //    ค่าที่เก็บไว้จะไม่ตรงกับที่ควรคิดได้ใหม่ ระบบเลยเข้าใจผิดว่าคนแก้เองแล้วหยุดคิดให้
    const kept = {boxes: Number(pack && pack.boxes)||0, remainder: Number(pack && pack.remainder)||0};
    const manual = kept.boxes !== 0 || kept.remainder !== 0;
    const boxes = manual ? kept.boxes : auto.boxes;
    const remainder = manual ? kept.remainder : auto.remainder;
    groups.push({
      pn, pack, orders, qty, perBox, boxes, remainder,
      // ยอดที่กระดาษจะพิมพ์ออกมา — Excel คิดเองจาก ต่อกล่อง × กล่อง + เศษ
      packQty: perBox * boxes + remainder,
      manual,
      remark: (pack && pack.remark) || ''
    });
  });
  groups.sort((a,b)=> (a.orders[0].o.orderDate||'').localeCompare(b.orders[0].o.orderDate||''));
  return groups;
}

/** บันทึกยอดบรรจุของกลุ่ม P/N — ไม่แตะยอดที่ตัดเข้าใบ คนละเรื่องกัน */
function savePacking(date, unit, pn, patch){
  const now = new Date().toISOString();
  const i = state.deliveryNotes.findIndex(d => d.date===date && d.unit===unit
                                            && !d.orderId && samePn(d.pn, pn));
  if(i > -1){
    Object.assign(state.deliveryNotes[i], patch, {voided:false, updatedAt:now, _dirty:true});
  } else {
    state.deliveryNotes.push(Object.assign({
      id: uid(), date, unit, orderId:'', pn: String(pn),
      perBox:0, boxes:0, remainder:0, remark:'', billNo:'',
      deviceName: state.deviceName, createdAt: now, updatedAt: now, voided:false, _dirty:true
    }, patch));
  }
  saveState();
  doSync();
}

/** ทางกลับออกจากโหมดแก้กล่องเอง — ล้างเลขที่คนพิมพ์ไว้ทิ้ง แล้วโปรแกรมจะคิดสดให้เอง
 *  ไม่ได้เขียนค่าที่คิดได้ลงไปแทน เพราะนั่นจะกลายเป็น "คนพิมพ์" อีกครั้งในสายตาของระบบ */
function resetPacking(date, unit, pn){
  savePacking(date, unit, pn, {boxes: 0, remainder: 0});
}

/** บันทึกจำนวนที่ส่งของใบสั่งใบหนึ่ง — ลงเป็น record ยอดส่งของตามกุญแจเดิม (INVARIANTS A2)
 *  เขียนทับค่าเดิมเสมอ ไม่บวกเพิ่ม แก้ตัวเลขที่พิมพ์ผิดแล้วยอดตามทันที */
function saveAllocation(orderId, date, qty){
  const now = new Date().toISOString();
  const i = state.records.findIndex(r => r.orderId===orderId && r.process==='shipping' && r.date===date);
  if(i > -1){
    Object.assign(state.records[i], {qty, voided:false, note:SOURCE_DELIVERY, updatedAt:now, _dirty:true});
  } else if(qty > 0){
    state.records.push({
      id: uid(), date, orderId, process:'shipping', qty, note: SOURCE_DELIVERY,
      deviceName: state.deviceName, createdAt: now, updatedAt: now, voided:false, _dirty:true
    });
  }
  saveState();
  doSync();
}

/* ---------- กรอกฟอร์ม Daily Call In ---------- */

let pendingCallIn = null;   // {zip, sheetMap, fileName}

/* หัวตารางของไฟล์ Call In — หาคอลัมน์จากข้อความ ไม่ยึดตัวอักษรคอลัมน์
 *
 * ⚠️ ยึดตำแหน่งตายตัวไม่ได้ · เปิดไฟล์ WK 35 ตัวจริงดูเมื่อ 5 ก.ย. 2026
 *    สองชีตในไฟล์เดียวกันวางคอลัมน์ไม่ตรงกัน เพราะชีตแรกมี "New SAP" แทรกอยู่ที่ D
 *
 *      ชีตแรก    P/N=A  PO NO=B  PO QTY=E  Wip bal.=F
 *      ชีตที่สอง  P/N=A  PO NO=B  PO QTY=D  Wip bal.=E
 *
 *    #53 แก้ให้ Wip bal. หาจากหัวตารางแล้ว แต่ qty ยังยึด 'D' อยู่ พออ่านชีตแรก
 *    จึงเอาเลขของ New SAP มาเป็น PO QTY แล้วแผงเทียบยอดฟ้อง "PO QTY ไม่ตรง" มั่วทั้งชีต
 *    ไม่ทำข้อมูลเสียเพราะ fileQty ใช้แค่ทำรายการเตือน แต่คนอ่านแล้วเลิกเชื่อหน้านี้
 *
 * ⚠️ เทียบแบบผ่อนปรน — ตัดทุกอย่างที่ไม่ใช่ตัวอักษรทิ้งก่อน กัน "PO  NO" (เว้นสองเคาะ)
 *    "Wip bal." "WIP BAL" "Wip Balance" ถือเป็นชื่อเดียวกัน · ช่องที่เป็นตัวเลขล้วน
 *    (หัวตารางมีคอลัมน์วันที่เป็นเลข serial) จะเหลือสตริงว่าง จึงไม่ไปชนกับใคร */
/* ⚠️ required บอกว่าขาดแล้วต้องปฏิเสธทั้งชีตหรือแค่ข้ามไป — แยกตามว่าช่องนั้นทำอะไร
 *
 *    pn/po  = กุญแจของแถว ขาดแล้วจับคู่ใบสั่งไม่ได้เลย
 *    wip    = ของที่ทั้งหน้านี้มีไว้เพื่อมัน ขาดแล้วเก็บอะไรไม่ได้
 *    qty    = ใช้ทำ "คำเตือน PO QTY ไม่ตรง" อย่างเดียว ไม่ได้เก็บลงข้อมูล
 *
 *    เคยตั้ง qty เป็นบังคับด้วยตอน 6 ก.ย. 2026 ด้วยเหตุผลว่า "ขาดหัวตารางต้องฟ้อง ไม่ใช่เดา"
 *    แต่ไม่ได้สัดส่วนกับความสำคัญของช่องนั้น — Delta สะกดหัวคอลัมน์นี้ต่างไปนิดเดียว
 *    จะทำให้เก็บ Wip bal. ของทั้งชีตไม่ได้เลย ทั้งที่ของที่หายไปคือแค่คำเตือน
 *    (ผู้ตรวจทักไว้ใน #68) · ขาดแล้ว fileQty เป็น 0 ซึ่ง planCallIn ถือว่า "ไม่มีอะไรให้เทียบ"
 *    อยู่แล้ว จึงเงียบไปเฉย ๆ ไม่มีคำเตือนหลอก */
const CALLIN_HEAD = [
  {field:'pn',  label:'P/N',      required:true,  test: n => n === 'pn'},
  {field:'po',  label:'PO No.',   required:true,  test: n => n.startsWith('pono')},
  {field:'qty', label:'PO QTY',   required:false, test: n => n.startsWith('poqty')},
  {field:'wip', label:'Wip bal.', required:true,  test: n => n.startsWith('wipbal')}
];
const headNorm = txt => String(txt == null ? '' : txt).toLowerCase().replace(/[^a-z]/g, '');

/** อ่านแถวข้อมูลของชีตที่เลือก แล้วจับคู่กับใบสั่งในเครื่อง
 *  จับคู่ด้วย PO + P/N เหมือนกุญแจของ order ในแอป (id = poNo|pn) */
async function readCallInSheet(zip, path){
  const shared = await readSharedStrings(zip);
  const doc = parseXml(await zip.file(path).async('string'));
  const rows = Array.from(doc.getElementsByTagNameNS(XL_NS, 'row'));
  const cellsOf = rowEl => {
    const m = {};
    Array.from(rowEl.children).forEach(c=>{ m[colOfRef(c.getAttribute('r'))] = c; });
    return m;
  };

  /* หาแถวหัวตารางจากข้อความ "P/N" ที่ "ช่องไหนก็ได้" ไม่ใช่คอลัมน์ A เสมอ
   *    และห้าม fix เลขแถวไว้ — ของจริงหัวตารางอยู่แถว 6 */
  let headerIdx = -1, headerCells = null;
  for(let i=0;i<rows.length && i<20;i++){
    const cs = cellsOf(rows[i]);
    for(const col in cs){
      if(headNorm(cellText(cs[col], shared)) === 'pn'){ headerIdx = i; headerCells = cs; break; }
    }
    if(headerIdx > -1) break;
  }
  if(headerIdx < 0) return {error:'ไม่พบหัวตาราง "P/N" ในชีตนี้ — เลือกชีตให้ถูกก่อนครับ'};

  // จับคู่ทุกคอลัมน์ที่ต้องใช้จากข้อความหัวตารางของ "แถวที่เจอจริง"
  const col = {};
  for(const c in headerCells){
    const norm = headNorm(cellText(headerCells[c], shared));
    if(!norm) continue;                                  // ช่องว่างหรือหัวที่เป็นตัวเลขล้วน
    CALLIN_HEAD.forEach(h=>{ if(col[h.field] == null && h.test(norm)) col[h.field] = c; });
  }
  const missing = CALLIN_HEAD.filter(h => h.required && col[h.field] == null);
  if(missing.length) return {error:'ไม่พบหัวตาราง ' + missing.map(h=>'"'+h.label+'"').join(' และ ')
    + ' ในชีตนี้ — เลือกชีตให้ถูกก่อนครับ'};

  const items = [];
  for(let i=headerIdx+1;i<rows.length;i++){
    const cs = cellsOf(rows[i]);
    const pn = cellText(cs[col.pn], shared);
    const po = cellText(cs[col.po], shared);
    if(!pn || !po) continue;
    items.push({
      rowNo: rows[i].getAttribute('r'),
      pn, po,
      id: po+'|'+pn,
      // ไม่มีคอลัมน์ PO QTY ในชีตนี้ = 0 = "ไม่มีอะไรให้เทียบ" ไม่ใช่ "ยอดเป็นศูนย์"
      fileQty: col.qty == null ? 0 : (Number(cellText(cs[col.qty], shared)) || 0),
      fileWip: cellText(cs[col.wip], shared)
    });
  }
  return {items};
}

/** เทียบไฟล์กับข้อมูลในเครื่อง คืนสิ่งที่จะเกิดขึ้น โดยยังไม่แตะอะไร
 *
 *  ⚠️ ต้องใช้ activeOrders() ให้ตรงกับ saveDeltaWip() ที่กดเก็บจริง
 *     ตอนแรกใช้ state.orders ทั้งก้อน ใบที่ยกเลิกแล้วจึงถูกนับเป็น "เทียบได้" บนจอ
 *     แต่ตอนกดเก็บกลับถูกข้าม จำนวนที่เห็นกับที่เก็บจริงไม่เท่ากันเงียบ ๆ
 *     (ผู้ตรวจทักไว้ใน #66) · ใบที่เรายกเลิกแล้วต้องขึ้นเป็น "ไม่มีใบนี้ในระบบ"
 *     ซึ่งเป็นความจริง และเป็นข้อมูลที่ต้องเอาไปคุยกับ Delta ว่าเขายังเรียก PO นี้อยู่ */
function planCallIn(items){
  const orderById = {}; activeOrders().forEach(o=>orderById[o.id]=o);
  const cumMap = buildCumMap(state.records);
  const inFile = new Set();
  const update = [], missingOrder = [], qtyMismatch = [];

  items.forEach(it=>{
    inFile.add(it.id);
    const o = orderById[it.id];
    if(!o){ missingOrder.push(it); return; }
    const wip = wipBalance(o, cumMap[o.id]);
    if(o.orderQty && it.fileQty && o.orderQty !== it.fileQty) qtyMismatch.push({it, appQty:o.orderQty});
    update.push({it, wip, changed: String(wip) !== String(it.fileWip)});
  });

  // ใบที่เรายังส่งไม่ครบ แต่ไม่มีแถวในไฟล์ของ Delta
  // แปลว่าสองฝั่งมองไม่ตรงกันว่ายังมีใบนี้ค้างอยู่ — เป็นข้อมูลที่ต้องเอาไปคุยกับ Delta
  // ไม่ใช่ของที่โปรแกรมจะไปเติมให้เอง
  const missingRow = activeOrders().filter(o=>{
    if(inFile.has(o.id)) return false;
    return wipBalance(o, cumMap[o.id]) > 0;
  }).map(o=>({o, wip: wipBalance(o, cumMap[o.id])}));

  return {update, missingOrder, missingRow, qtyMismatch};
}

/* ---------- Excel parsing ---------- */

/** ชีตที่ถูกซ่อนคือของเก่าที่เขาตั้งใจเก็บไว้ ห้ามดึงยอดออกมาใช้ */
function isHiddenSheet(ws){ return !!ws && ws.state !== 'visible'; }

/** หา worksheet จากชื่อที่เก็บไว้ใน dropdown — ชื่อชีตจริงมีช่องว่างท้ายบ่อย จึงเทียบแบบตรงตัวก่อน */
function sheetByName(wb, name){
  return wb.worksheets.find(ws => ws.name === name)
      || wb.worksheets.find(ws => ws.name.trim() === String(name).trim())
      || null;
}

/** ค่าของช่องหนึ่ง ให้ออกมาเป็นชนิดพื้นฐานเสมอ
 *  ช่องสูตรคืน {formula, result} — ต้องหยิบผลลัพธ์ที่ Excel คำนวณค้างไว้ ไม่ใช่ตัวสูตร
 *  ข้อความที่จัดรูปแบบคืน {richText:[...]} — ต้องต่อกลับเป็นข้อความธรรมดา
 *  ถ้าปล่อย object ดิบไหลลงไป ตัวตรวจ typeof ข้างล่างจะตัดสินผิดหมด */
function cellValue(v){
  if(v==null || v==='') return null;
  if(v instanceof Date) return v;
  if(typeof v === 'object'){
    if(v.error !== undefined) return null;
    if(v.result !== undefined) return cellValue(v.result);
    if(v.richText) return v.richText.map(t=>t.text).join('');
    if(v.text !== undefined) return v.text;
    return null;
  }
  return v;
}

/** ทั้งชีตเป็นตารางสองมิติ — ดัชนี 0 คือคอลัมน์ A และ rows[n] คือแถวที่ n+1 ของชีตเสมอ
 *
 *  ตัวอ่านทุกตัวข้างล่างอ้างตำแหน่งแบบตายตัว (หัวตารางแถว 7 · ข้อมูลเริ่มแถว 10 · ยอดส่งคอลัมน์ P)
 *  การรักษารูปร่างนี้ไว้จึงสำคัญกว่าความสวยของโค้ด และตัวนี้ยึดเลขแถวจริงของชีต
 *  ไม่ใช่ขอบเขตที่ไฟล์ประกาศไว้ ซึ่งเป็นจุดที่ตัวอ่านเดิมเลื่อนได้ถ้าไฟล์ประกาศขอบเขตไม่เริ่มที่ A1 */
function sheetRows(ws){
  const out = [];
  if(!ws) return out;
  for(let r=1; r<=ws.rowCount; r++){
    const row = ws.getRow(r);
    const arr = [];
    for(let c=1; c<=row.cellCount; c++) arr.push(cellValue(row.getCell(c).value));
    out.push(arr);
  }
  return out;
}

/** ExcelJS อ่านได้เฉพาะ .xlsx — .xls รุ่นเก่าต้องให้คนไป Save As ก่อน
 *  บอกให้ชัดตรงนี้ ดีกว่าปล่อยให้ error ดิบของไลบรารีเด้งใส่หน้าพนักงาน */
function rejectLegacyXls(file){
  if(/\.xls$/i.test(file.name)){
    toast('ไฟล์ .xls รุ่นเก่าเปิดไม่ได้ — เปิดใน Excel แล้วสั่ง Save As เป็น .xlsx ก่อนครับ');
    return true;
  }
  return false;
}

/* ---------- หาคอลัมน์ของไฟล์แผนจากข้อความหัวตาราง ----------
 *
 * ⚠️ เดิมอ้างตำแหน่งตายตัว (F=P/N G=PO No. L=Open Q'ty M/N/O=วันแผน) ซึ่งพังเงียบ
 *    เมื่อไฟล์เปลี่ยนผัง สำรวจไฟล์จริง 36 ชีตเมื่อ 4 ก.ย. 2026 พบว่า **มีสองผังปนกันอยู่**
 *
 *      WK 15 เป็นต้นมา   L=Open Q'ty  · M/N/O = Winding/Assembly/Inspection
 *      WK 1-14 (ของเก่า) L=Order Q'ty · M=Open Q'ty · N/O = Rev.
 *
 *    ผลคือชีตเก่าถูกอ่านวันแผน Winding มาจากช่อง "Open Q'ty" ได้วันที่มั่ว
 *    และยอดมาจากคนละช่องกับที่ชีตใหม่ใช้ ไม่มีอะไรฟ้องสักอย่าง
 *
 * จับคู่แบบผ่อนปรน เพราะหัวตารางจริงสะกดว่า "Winding/Trimmimg" (พิมพ์ตก)
 * และเว้นวรรคไม่คงที่ */
const PLAN_HEAD = [
  {field:'pn',             label:'P/N',        pats:[/^p\s*\/\s*n$/]},
  {field:'poNo',           label:'PO No.',     pats:[/^po\s*no/]},
  {field:'orderDate',      label:'Order Date', pats:[/^order\s*date/]},
  // ⚠️ ยอดสั่งผูกกับ "Open Q'ty" — ผังปัจจุบันมีช่องนี้ช่องเดียว และเป็นความหมาย
  //    ที่โปรแกรมใช้มาตลอด · "Order Q'ty" เป็นตัวสำรองเผื่อวันหนึ่งเปลี่ยนกลับไปใช้ชื่อนั้น
  //    (ผังเก่ามีทั้งสองช่อง ค่าเท่ากัน 574 จาก 577 แถว เจ้าของยืนยันว่าเป็นยอดเดียวกัน)
  {field:'orderQty',       label:"Open Q'ty",  pats:[/^open\s*q/], alt:[/^order\s*q/]},
  {field:'osc',            label:'OSC',        pats:[/^osc$/]},
  {field:'pc',             label:'Pc',         pats:[/^pc\b/]},
  {field:'planWinding',    label:'Winding',    pats:[/wind/]},
  {field:'planAssembly',   label:'Assembly',   pats:[/assembl/]},
  {field:'planInspection', label:'Inspection', pats:[/inspect/]},
  {field:'planSupport',    label:'Support',    pats:[/support/]}
];

/** ชื่อคอลัมน์ที่ขาดไม่ได้ — ขาดเมื่อไหร่ต้องฟ้อง ไม่ใช่เดาตำแหน่งเอาเอง */
const PLAN_REQUIRED = ['pn', 'poNo', 'orderQty'];

const normHead = v => typeof v === 'string'
  ? v.replace(/\s+/g, ' ').trim().toLowerCase() : '';

/** หาแถวหัวตารางแล้วแปลงเป็น {ชื่อฟิลด์: ดัชนีคอลัมน์}
 *  คืน {error} ถ้าหาไม่เจอ หรือขาดคอลัมน์ที่จำเป็น */
function findPlanCols(rows){
  for(let i=0; i<Math.min(rows.length, 14); i++){
    const row = rows[i];
    if(!row) continue;
    const heads = row.map(normHead);
    const map = {};

    /* ⚠️ ต้องกวาดสองรอบ — รอบแรกเอาเฉพาะชื่อหลัก รอบสองค่อยเติมด้วยชื่อสำรอง
     *    ผังเก่ามี "Order Q'ty" อยู่ซ้ายมือของ "Open Q'ty" ถ้ากวาดรอบเดียวไล่ทีละคอลัมน์
     *    ตัวสำรองจะชิงคว้าช่องไปก่อนที่จะเดินไปเจอตัวหลัก แล้วได้ยอดจากคนละช่อง
     *    (เทสจับได้ตอนเขียน — อ่านได้ 999 แทนที่จะเป็น 800) */
    for(const spec of PLAN_HEAD){
      const c = heads.findIndex(h => h && spec.pats.some(re => re.test(h)));
      if(c >= 0) map[spec.field] = c;
    }
    for(const spec of PLAN_HEAD){
      if(map[spec.field] != null || !spec.alt) continue;
      const c = heads.findIndex(h => h && spec.alt.some(re => re.test(h)));
      if(c >= 0) map[spec.field] = c;
    }

    if(map.pn != null && map.poNo != null){
      const missing = PLAN_REQUIRED
        .filter(f => map[f] == null)
        .map(f => (PLAN_HEAD.find(x => x.field === f) || {}).label || f);
      if(missing.length){
        return {error: 'หัวตารางในชีตนี้ไม่มีคอลัมน์ ' + missing.join(', ')
                     + ' — เลือกชีตให้ถูก หรือแจ้งหัวหน้าว่าผังไฟล์เปลี่ยนไป'};
      }
      return {cols: map, headerIdx: i};
    }
  }
  return {error: 'ไม่พบหัวตาราง (ต้องมีทั้ง "P/N" และ "PO No.") ในชีตนี้ — เลือกชีตให้ถูกก่อนครับ'};
}

/** Sub-Name จากตัวอักษรในรหัส PO — เจ้าของสั่ง 4 ก.ย. 2026
 *
 *  ⚠️ ทำไมไม่อ่านจากคอลัมน์ C เหมือนเดิม — คอลัมน์นั้น "ไม่มีหัวตาราง" เลยในไฟล์จริง
 *     (หัวแถว 7 ข้ามจาก B=Code ไป D=OSC) จึงหาจากหัวตารางไม่ได้ ต้องยึดตำแหน่งอย่างเดียว
 *     และที่สำคัญกว่านั้น เจ้าของยืนยันว่า "ตัวอักษรใน PO ถูก คอลัมน์ C พิมพ์ผิด"
 *     สำรวจไฟล์จริงพบ 89 แถวที่สองอย่างนี้ขัดกัน การเปลี่ยนมาใช้ PO จึงเป็นการแก้ให้ถูก
 *
 *  ⚠️ ตัดสินไม่ได้ = คืนค่าว่าง ห้ามเดาข้างใดข้างหนึ่ง
 *     ใบส่งสินค้าแยกตาม Sub-Name ถ้าเดาผิด ของจะไปออกใบผิดหน่วยโดยไม่มีใครรู้
 *     หน้าตรวจก่อนนำเข้าจะนับแถวที่บอกหน่วยไม่ได้ขึ้นมาเตือนให้เห็นก่อนกดยืนยัน
 *
 * ── กฎปัจจุบัน: อ่านจาก "ตัวอักษรตำแหน่งที่ 7" ของรหัส PO (10 ต.ค. 2026)
 *
 * ⚠️ **ห้ามกลับไปใช้ `includes()` เด็ดขาด** — ของเดิมถาม "มีตัว H ไหม / มีตัว U ไหม"
 *    ซึ่งบังเอิญใช้ได้ตอนมีแค่สองหน่วย แต่ขยายไม่ได้เลย
 *
 *    สำรวจรหัส PO จริง 1,657 ใบจากไฟล์ใบส่งงานของบริษัท (10 ต.ค. 2026)
 *      เพิ่ม "มีตัว T" → **พัง 1,641 จาก 1,657 ใบ** เพราะรหัสทุกใบขึ้นต้นด้วย `TM`
 *      เพิ่ม "มีตัว A" → **พัง 170 ใบ** เพราะ A ที่ตำแหน่งที่ 6 คือ **เดือน** ไม่ใช่หน่วย
 *
 *    ส่วนตำแหน่งที่ 7 เป็นหนึ่งใน H U T A เสมอ **ครบทั้ง 1,657 ใบ ไม่มีข้อยกเว้น**
 *    รองรับทั้งสองรูปแบบที่ใช้จริง เพราะทั้งคู่ยาวหกตัวก่อนถึงตัวอักษรหน่วย
 *      `TM` + เลขสี่หลัก + ตัวอักษรหน่วย      เช่น TM5269H688   (1,484 ใบ)
 *      `TM` + เลขสามหลัก + เดือน + ตัวอักษรหน่วย  เช่น TM526AH123   (173 ใบ)
 *
 * ตัวอักษรที่ไม่รู้จัก หรือรหัสที่สั้นเกินไป คืนค่าว่าง — **ห้ามเดา**
 * ใบส่งสินค้าแยกตามหน่วย เดาผิดแล้วของไปออกใบผิดหน่วยโดยไม่มีใครรู้
 */
const SUB_BY_LETTER = { H: 'TUE-H', U: 'TUE-U', T: 'TUE-T', A: 'TUE-A' };

function subNameFromPo(poNo){
  const s = String(poNo == null ? '' : poNo).trim().toUpperCase();
  if(!s.startsWith('TM') || s.length < 7) return '';
  return SUB_BY_LETTER[s.charAt(6)] || '';
}

function parseSelectedSheet(){
  const name = document.getElementById('sheetSelect').value;
  if(!workbookGlobal || !name) return null;
  const ws = sheetByName(workbookGlobal, name);
  if(!ws) return null;
  const rows = sheetRows(ws);

  // ⚠️ หาคอลัมน์จากหัวตารางก่อนเสมอ — ห้ามกลับไปใช้ดัชนีตายตัว อ่านเหตุผลที่ PLAN_HEAD
  const head = findPlanCols(rows);
  if(head.error) return {error: head.error};
  const C = head.cols;

  const items=[]; const seenIds={};
  let reportedTotal=null;
  const at = (row, field) => C[field]!=null ? row[C[field]] : null;
  const txt = v => v!=null ? String(v).trim() : '';

  for(let i=head.headerIdx+1; i<rows.length; i++){
    const row = rows[i];
    if(!row) continue;

    // แถวยอดรวมท้ายตาราง — หาคำว่า TOTAL ในช่องไหนก็ได้ของแถว แล้วอ่านยอดจาก
    // คอลัมน์เดียวกับที่ใช้เป็นยอดสั่ง ไม่ใช่คอลัมน์ตายตัวที่เลื่อนตามผังไฟล์
    if(row.some(v => typeof v === 'string' && v.trim().toUpperCase() === 'TOTAL')){
      const t = at(row, 'orderQty');
      if(typeof t === 'number') reportedTotal = t;
      continue;
    }

    const pnRaw = at(row, 'pn'), poRaw = at(row, 'poNo');
    if (poRaw==null || poRaw==='' || pnRaw==null || pnRaw==='') continue;
    const qty = Number(at(row, 'orderQty'));
    if (!qty || qty<=0 || isNaN(qty)) continue;

    const poNo = txt(poRaw);
    const pn = txt(pnRaw);
    let id = poNo+'|'+pn;
    if (seenIds[id]!=null){ seenIds[id]++; id = id+'-'+seenIds[id]; } else { seenIds[id]=1; }

    items.push({
      id,
      week: name.trim(),
      poNo, pn,
      subName: subNameFromPo(poNo),
      osc: txt(at(row, 'osc')),
      pc: txt(at(row, 'pc')),
      orderQty: qty,
      orderDate: excelValueToISO(at(row, 'orderDate')),
      planWinding: excelValueToISO(at(row, 'planWinding')),
      planAssembly: excelValueToISO(at(row, 'planAssembly')),
      planSupport: excelValueToISO(at(row, 'planSupport')),
      planInspection: excelValueToISO(at(row, 'planInspection'))
    });
  }
  return {items, reportedTotal, sheetName:name};
}

/* ---------- Cumulative / deadline / status helpers ---------- */
// Soft-deleted records (voided:true) are excluded from every aggregate below but stay in
// state.records — a hard delete would resurrect on the next Google Sheets pull, so deletion
// is a synced flag, not a removal (same pattern as the Bin Card system's `voided` column).
function buildCumMap(records){
  const map = {};
  for(const r of records){
    if(r.voided) continue;
    if(!map[r.orderId]) map[r.orderId] = emptyCum();
    if(map[r.orderId][r.process]==null) continue;
    map[r.orderId][r.process] += Number(r.qty)||0;
  }
  return map;
}
function buildRecordIndex(records){
  const idx = {};
  for(const r of records){ if(!r.voided) idx[r.orderId+'|'+r.process+'|'+r.date] = r.qty; }
  return idx;
}

/** หมายเหตุของรายการ ตามกุญแจ orderId|process|date เดียวกับ buildRecordIndex (A2)
 *  แยก map เพราะตัวนั้นคืนยอด และที่เรียกใช้ต้องการทั้งสองอย่างคนละช่องกัน */
function buildNoteIndex(records){
  const idx = {};
  for(const r of records){
    if(!r.voided) idx[r.orderId+'|'+r.process+'|'+r.date] = String(r.note==null?'':r.note);
  }
  return idx;
}

/** เหตุผลล่าสุดของแต่ละ `orderId|process` ที่ยัง "ค้างอยู่" ณ วันที่เลือกบนจอ
 *  → `{note, date}` ของวันที่ใส่ไว้ หรือ `undefined` ถ้าไม่มีอะไรค้าง
 *
 *  เจ้าของสั่ง 29 ต.ค. 2026 — เหตุผลต้องตามไปวันถัด ๆ ไปจนกว่าจะเปลี่ยนหรือกดปิด
 *  ไม่งั้นต้องมาใส่ใหม่ทุกวันทั้งที่เรื่องเดิมยังไม่จบ
 *
 *  ⚠️ **นับเฉพาะวันที่ไม่เกินวันที่เลือกอยู่** · ย้อนไปดูวันเก่าต้องไม่เห็นเหตุผลที่เพิ่งใส่ทีหลัง
 *     ไม่งั้นจอจะเล่าอดีตด้วยข้อมูลของอนาคต (C1 — วันที่เป็นวันปฏิทินล้วน เทียบเป็นข้อความได้)
 *  ⚠️ **ข้ามรายการที่ยกเลิกไว้ และข้ามหมายเหตุที่ว่าง** · ว่าง = "ไม่เคยใส่" ไม่ใช่ "ปิดแล้ว"
 *     เพราะรายการที่เกิดจากการคีย์ยอดตามปกติก็มี `note` ว่าง ถ้านับว่าเป็นการปิด
 *     เรื่องที่ยังไม่จบจะหายไปทุกวันที่มีคนคีย์ยอด ซึ่งคือทุกวัน
 *  ⚠️ **ตัวปิดคือ `NOTE_CLEARED`** — เจอเป็นตัวล่าสุดแล้วถือว่าไม่มีอะไรค้าง
 *     (ยังคืนค่าออกไปด้วย เพื่อให้ผู้เรียกแยกได้ว่า "ปิดแล้ว" กับ "ไม่เคยมี")
 *  ⚠️ วันเดียวกันซ้ำกัน (สองรายการกุญแจเดียวกัน) หยิบตัวที่เจอทีหลัง **เฉพาะตอนที่มันมีหมายเหตุ**
 *     ถ้าตัวหลังหมายเหตุว่าง ด่าน "ข้ามหมายเหตุที่ว่าง" ข้างบนจะข้ามมัน แล้วย้อนไปได้ตัวแรกแทน
 *     ซึ่งต่างจาก `buildNoteIndex` ที่เอาตัวหลังเสมอ — ผลคือป้ายสืบทอดอาจขึ้นทับวันของตัวเอง
 *     (ผู้ตรวจ #117 รันเจอ: ยืนอยู่วันที่ 29/08 แล้วเห็น "ต่อเนื่องมาจาก 29/08")
 *     **ไม่แก้ที่นี่** — สภาพ "สองแถวกุญแจเดียวกัน" ละเมิด A2 อยู่แล้ว และตอนนั้น `buildCumMap()`
 *     นับยอดซ้ำสองเท่า ซึ่งหนักกว่ามากและเป็นของเดิม · ที่ต้องแก้คือต้นเหตุ (`mergeRowsInto`
 *     จับคู่ด้วย `id` ไม่ใช่กุญแจ) ไม่ใช่ปลายทางตรงนี้ */
function buildCarryIndex(records, onDate){
  const idx = {};
  for(const r of records){
    if(r.voided) continue;
    const note = String(r.note==null?'':r.note);
    /* ⚠️ `trim()` ที่นี่ไม่ใช่ของแต่ง — หมายเหตุที่มีแต่อักขระช่องว่างมาได้จากข้อมูลภายนอก
     *    (เซลล์ในชีตที่มีสเปซ · `applyMerge`) ช่องเขียนเองไม่มีทางสร้างค่านี้
     *    ถ้าไม่ตัด ป้ายจะกลายเป็น `↩    · 29/08` คือเอียงสีจางแต่ไม่มีเหตุผลให้อ่าน
     *    **แล้วตามไปทุกวันจนกว่าจะมีคนกดปิด** — การสืบทอดทำให้ของเสียชิ้นเดียวกวนได้ยาวกว่าเดิมมาก
     *    (ผู้ตรวจ #117 รันเจอ) · ของวันตัวเองยังโชว์ตามเดิมผ่าน `buildNoteIndex` ซึ่งเป็นพฤติกรรมเดิม
     *    ที่ใบนี้ไม่แตะ — ตรงนั้นอย่างน้อยก็อยู่แค่วันเดียว */
    if(!note.trim()) continue;
    const d = String(r.date==null?'':r.date);
    if(!d || d > onDate) continue;
    const key = r.orderId+'|'+r.process;
    const cur = idx[key];
    if(!cur || d >= cur.date) idx[key] = {note, date: d};
  }
  return idx;
}
/** ดัชนีวิธีแก้ต่อ `orderId|process` ณ วันที่เลือก — เดิน record รอบเดียว สร้างครั้งเดียวต่อการวาดตาราง
 *  คืน `{fixDate, clearedDate}` · fixDate = วันล่าสุด ≤ onDate ที่มีวิธีแก้ **หลังคำปิดเก่าล่าสุด** ('' = ไม่มี)
 *  ⚠️ แยกจาก `buildCarryIndex()` โดยตั้งใจ — ตัวนั้นข้าม record ที่ `note` ว่าง แต่วิธีแก้อยู่ใน record
 *     แบบนั้นได้ (วันที่เหตุผลยกมา) · ห้ามแตะตัวนั้นเพื่อให้เห็นวิธีแก้ ผลของการยกต้องเท่าเดิมทุกกรณี
 *  ⚠️ `NOTE_CLEARED` ทางหน้าต่างเขียนไม่ได้ (คำสงวนใน `saveEntryNote`) · ช่องเลือกยังเขียนได้จนใบ 5 ถอดมัน
 *     ข้อมูลเก่ายังตัดเรื่องอยู่ (ติดช่องว่างได้) */
function buildFixIndex(records, onDate){
  const idx = {};
  for(const r of records){
    if(r.voided) continue;
    const d = String(r.date==null?'':r.date);
    if(!d || d > onDate) continue;
    const fixed = !!String(r.fixNote==null?'':r.fixNote).trim();
    const closed = String(r.note==null?'':r.note).trim() === NOTE_CLEARED;
    if(!fixed && !closed) continue;
    const e = idx[r.orderId+'|'+r.process] || (idx[r.orderId+'|'+r.process] = {fixDate:'', clearedDate:''});
    if(fixed && d > e.fixDate) e.fixDate = d;
    if(closed && d > e.clearedDate) e.clearedDate = d;
  }
  for(const k in idx) if(idx[k].fixDate <= idx[k].clearedDate) idx[k].fixDate = '';
  return idx;
}
function computeDeadlines(order){
  const off = state.deadlineOffsets;
  // ยังไม่ตั้งค่า (null) หรือขั้นที่เพิ่งเพิ่มและยังไม่มีค่า (undefined) = ยังไม่มีกำหนดวัน
  // ⚠️ ต้องไม่กลายเป็น orderDate+0 ไม่งั้นทุกใบจะขึ้นล่าช้าขั้นนั้นทันที (A4)
  return Object.fromEntries(PROCESSES.map(p=>[p, off[p]==null ? null : addDaysISO(order.orderDate, off[p])]));
}
/** ขั้นที่ทำให้ใบนี้ "ล่าช้า" — ขั้นปลายน้ำสุดที่เลยกำหนดของมันเองแล้วและยังไม่ถึงยอดสั่ง
 *  คืน null เมื่อไม่มีขั้นไหนเลยกำหนด
 *
 *  ⚠️ A5 — รายงานขั้นปลายน้ำก่อนเสมอ จึงไล่จากขั้นท้ายสุดย้อนขึ้นไป ห้ามไล่จากต้นน้ำ
 *  ⚠️ ไล่ MAIN_PROCESSES ไม่ใช่ PROCESSES — เกณฑ์คือ "ยอดขั้นนั้นยังไม่ถึง orderQty"
 *     ซึ่งเป็นยอดของสายหลัก ขั้นนับแยกไม่มีทางถึง ถ้ารวมมาด้วยจะขึ้นล่าช้าทุกใบทันที
 *
 *  🚨 **แยกออกมาเพื่อให้มีเกณฑ์ชุดเดียว** — กล่อง "ใบที่ล่าช้านานที่สุด" ต้องรู้ว่าขั้นไหนทำให้ล่าช้า
 *     เพื่อคิดจำนวนวันจากกำหนดของขั้นนั้น · เขียนลูปชุดที่สองเมื่อไหร่ ป้ายสถานะกับจำนวนวัน
 *     จะชี้คนละขั้นได้ ซึ่งเป็นกับดักเดียวกับที่ CLAUDE.md จดไว้เรื่อง orderAnomalyPairs() */
function lateStageOf(order, cum, dl, refISO){
  for(let i = MAIN_PROCESSES.length - 1; i >= 0; i--){
    const p = MAIN_PROCESSES[i];
    if(dl[p] && refISO > dl[p] && (cum[p]||0) < order.orderQty) return p;
  }
  return null;
}

/** ขั้นที่ทำให้ใบนี้ "ล่าช้ามานานที่สุด" — ขั้นที่กำหนดของมันเลยมาแล้ว**นานสุด** และยังไม่ถึงยอดสั่ง
 *
 *  🚨 **คนละตัวกับ `lateStageOf()` โดยตั้งใจ และห้ามเอามาแทนกัน**
 *  · `lateStageOf()` = ขั้น **ปลายน้ำสุด** ที่เลยกำหนด — ใช้กับ **ป้ายสถานะ** (A5 รายงานปลายน้ำก่อน)
 *  · `lateSinceOf()` = ขั้นที่ **เลยกำหนดมานานสุด** — ใช้กับ **จำนวนวันและการเรียงลำดับ**
 *
 *  เหตุผล: เลขของ `lateStageOf()` **เทียบข้ามใบไม่ได้** เพราะแต่ละใบนับจากกำหนดของขั้นคนละขั้น
 *  ใบที่เลยกำหนดส่งแล้วเพิ่งเริ่มนับใหม่จาก 1 ส่วนใบที่เพิ่งเลยขั้นต้นน้ำโตได้ถึง 6–7 วันเสมอ
 *  เอาไปเรียงแล้ว **กล่องเรียงกลับทางกับความจริง** และใบที่หนักสุดถูกเบียดออกจากห้าแถวแรก
 *  (ผู้ตรวจ #132 รอบ 5 รันพิสูจน์ · เป็นผลข้างเคียงของตัวแก้ในรอบ 4 เอง)
 *
 *  ⚠️ เลือกด้วย **วันกำหนดที่น้อยที่สุด** ไม่ใช่ "ขั้นแรกในสาย" — วันกำหนดตั้งเองได้ จึงไม่รับประกัน
 *     ว่าเรียงจากน้อยไปมากตามลำดับสาย (A4) · เสมอกันให้ขั้นต้นน้ำชนะ
 *  ⚠️ ไล่ MAIN_PROCESSES ไม่ใช่ PROCESSES ด้วยเหตุผลเดียวกับ lateStageOf() (A3 · A5)
 *  ⚠️ **ตั้งแต่ 11 ธ.ค. 2569 ไม่มีผู้เรียกแล้ว** — รายการบน Dashboard เปลี่ยนไปนับจากกำหนดส่ง
 *     (เจ้าของเคาะ) · คงไว้ตามคำสั่ง ไม่ลบเอง ถ้าจะลบเป็นใบแยกที่เจ้าของสั่ง */
function lateSinceOf(order, cum, dl, refISO){
  let best = null;
  MAIN_PROCESSES.forEach(p=>{
    if(!dl[p] || refISO <= dl[p] || (cum[p] || 0) >= order.orderQty) return;
    if(!best || dl[p] < dl[best]) best = p;
  });
  return best;
}

function computeStatus(order, cum, dl, refISO){
  const done = cum.shipping >= order.orderQty;
  if(done) return {code:'done', label:'ส่งของครบแล้ว', color:'green'};
  if(!order.orderDate) return {code:'ok', label:'ไม่มีวันที่สั่งซื้อ', color:'gray'};
  // วันที่สั่งเป็นไปไม่ได้ (เช่น ปี 1901) — ห้ามเอาไปตัดสินล่าช้า ไม่งั้นทุกขั้นแดงหมดและบังใบที่ช้าจริง
  if(implausibleDate(order.orderDate, refISO)) return {code:'baddate', label:'วันที่สั่งผิด — ตรวจไฟล์แผน', color:'red'};
  /* ⚠️ A5 — รายงานขั้นปลายน้ำก่อนเสมอ จึงไล่จากขั้นท้ายสุดย้อนขึ้นไป ห้ามไล่จากต้นน้ำ
   * ⚠️ ไล่ MAIN_PROCESSES ไม่ใช่ PROCESSES — เกณฑ์ตรงนี้คือ "ยอดขั้นนั้นยังไม่ถึง orderQty"
   *    ซึ่งเป็นยอดของสายหลัก ขั้นนับแยกไม่มีทางถึง ถ้ารวมมาด้วยจะขึ้นล่าช้าทุกใบทันที
   *    ที่ตั้งวันกำหนดให้ขั้นนับแยกได้ ยังได้เหมือนเดิม — วันถูกคิดและแสดง แค่ไม่ตัดสินล่าช้า */
  const lateP = lateStageOf(order, cum, dl, refISO);
  if(lateP) return {code:'late', label:ptext(lateP, 'late'), color:'red'};
  if(dl.shipping){
    const daysLeft = daysBetween(refISO, dl.shipping);
    if(daysLeft!=null && daysLeft<=3) return {code:'soon', label:`ใกล้ครบกำหนด (เหลือ ${daysLeft} วัน)`, color:'amber'};
  }
  return {code:'ok', label:'กำลังดำเนินการ', color:'gray'};
}

/* ---------- Generic UI helpers ---------- */
function fillSelect(id, values){
  const el = document.getElementById(id);
  if(!el) return;
  const cur = el.value;
  el.innerHTML = '<option value="">ทั้งหมด</option>' + values.map(v=>`<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join('');
  if(values.includes(cur)) el.value = cur;
}
function uniqueSorted(arr){ return [...new Set(arr.filter(v=>v!=null && v!==''))].sort(); }
function emptyRow(colspan, msg){ return `<tr><td colspan="${colspan}" class="empty-hint">${msg||'ยังไม่มีข้อมูล — กรุณานำเข้าแผนงานก่อน'}</td></tr>`; }

/* ---------- Render: Import tab ---------- */
function renderPreview(parsed){
  const today = todayISO();
  const existingIds = new Set(state.orders.map(o=>o.id));
  let newCount=0, updCount=0, sumQty=0;
  const rowsHtml = parsed.items.map(it=>{
    sumQty += it.orderQty;
    const isNew = !existingIds.has(it.id);
    if(isNew) newCount++; else updCount++;
    return `<tr>
      <td>${isNew?'<span class="badge green">ใหม่</span>':'<span class="badge amber">อัปเดต</span>'}</td>
      <td class="left">${escapeHtml(it.poNo)}</td>
      <td class="left">${escapeHtml(it.pn)}</td>
      <td class="left">${it.subName
        ? escapeHtml(it.subName)
        : '<span class="badge red" title="รหัส PO นี้บอกหน่วยไม่ได้ (ต้องขึ้นต้นด้วย TM และตัวอักษรตำแหน่งที่ 7 เป็น H U T หรือ A) '
          + 'นำเข้าได้ แต่ใบสั่งนี้จะไม่ขึ้นในหน้าใบส่งสินค้าของหน่วยใดเลย">'
          + 'หาไม่เจอ</span>'}</td>
      <td class="left">${escapeHtml(it.osc)}</td>
      <td class="left">${escapeHtml(it.pc)}</td>
      <td>${numFmt(it.orderQty)}</td>
      <td>${implausibleDate(it.orderDate, today) ? `<span class="badge red">${escapeHtml(String(it.orderDate))}</span>` : escapeHtml(fmtDateTH(it.orderDate))}</td>
    </tr>`;
  }).join('');
  document.getElementById('previewTable').innerHTML =
    `<thead><tr><th>สถานะ</th><th>PO No.</th><th>P/N</th><th>Sub-Name</th><th>OSC</th><th>PC</th><th>Order Qty</th><th>Order Date</th></tr></thead>
     <tbody>${rowsHtml || emptyRow(8,'ไม่พบรายการที่ถูกต้องใน sheet นี้')}</tbody>`;

  let summary = `พบ ${parsed.items.length} รายการ (ใหม่ ${newCount}, จะอัปเดต ${updCount}) รวม ${numFmt(sumQty)} pcs`;

  /* ⚠️ Sub-Name มาจากตัวอักษรในรหัส PO ถ้าตัดสินไม่ได้จะเป็นค่าว่าง
   *    ใบสั่งที่ Sub-Name ว่างจะไม่โผล่ในหน้าใบส่งสินค้าของหน่วยไหนเลย = ส่งของไม่ได้
   *    ต้องบอกก่อนกดยืนยัน ไม่ใช่ให้ไปงงเอาตอนหาใบไม่เจอ */
  const noSub = parsed.items.filter(it => !it.subName).length;
  if(noSub){
    summary += ` — ⚠️ มี ${numFmt(noSub)} รายการที่บอกหน่วยไม่ได้จากรหัส PO`
             + ` (ต้องขึ้นต้นด้วย TM และตัวอักษรตำแหน่งที่ 7 เป็น H U T หรือ A) รายการเหล่านี้จะไม่ขึ้นในหน้าใบส่งสินค้า`;
  }
  /* ⚠️ วันที่เป็นไปไม่ได้ (เช่น ปี 1901 = ตัวเลขที่ถูกอ่านเป็นวันที่) ต้องบอกก่อนกดยืนยัน
   *    นำเข้าได้ แต่ใบพวกนี้จะไม่ถูกส่งขึ้น Google Sheets (doSync กันไว้) และขึ้น "วันที่ผิด" แทน Aging */
  const badDate = parsed.items.filter(it => implausibleDate(it.orderDate, today)).length;
  if(badDate){
    summary += ` — ⚠️ มี ${numFmt(badDate)} รายการที่วันที่สั่งเป็นไปไม่ได้ (ก่อนปี 2000 หรือเลยไปเกินหนึ่งปี)`
             + ` ตรวจไฟล์ก่อน · ถ้านำเข้า รายการเหล่านี้จะไม่ถูกส่งขึ้น Google Sheets จนกว่าจะนำเข้าไฟล์ที่ถูกทับ`;
  }
  if(parsed.reportedTotal!=null){
    const match = sumQty===parsed.reportedTotal;
    summary += ` — เทียบกับยอด TOTAL ในไฟล์: ${numFmt(parsed.reportedTotal)} pcs ${match? '✅ ตรงกัน':'⚠️ ไม่ตรงกัน กรุณาตรวจสอบข้อมูล'}`;
  }
  document.getElementById('previewSummary').textContent = summary;
  document.getElementById('previewPanel').style.display = '';
}

/* ---------- ยกเลิกใบสั่งที่นำเข้าผิด ----------
 *
 * ⚠️ ต้องพิมพ์ค้นหาก่อนถึงจะขึ้นรายการ — ตั้งใจ · ของจริงมีใบสั่งหลายร้อยใบ
 *    (ชีตเดียวของ WK 35 มี 348 ใบ) ไล่ทั้งตารางมีแต่จะกดผิดใบ
 *    คนที่มาหน้านี้รู้อยู่แล้วว่าจะยกเลิก PO ไหน
 *
 * ⚠️ ยกเลิกได้แม้มียอดคีย์ไว้ แต่ต้องบอกจำนวนก่อน (เจ้าของเลือก 5 ก.ย. 2026)
 *    ยอดไม่ถูกลบ แค่ไม่ถูกนับเพราะใบหายไป · กู้คืนแล้วกลับมาครบ */
function voidRecCount(orderId){
  return state.records.filter(r => r.orderId === orderId && !r.voided).length;
}

function renderOrderVoidTable(){
  const el = document.getElementById('orderVoidTable');
  if(!el) return;
  const q = (document.getElementById('voidSearch').value || '').trim().toLowerCase();
  const showVoided = document.getElementById('voidShowVoided').checked;

  let rows = state.orders.filter(o => showVoided || !o.voided);
  if(q) rows = rows.filter(o =>
    String(o.poNo||'').toLowerCase().includes(q) || String(o.pn||'').toLowerCase().includes(q));
  else rows = [];

  const body = rows.slice(0, 50).map(o=>{
    const n = voidRecCount(o.id);
    const btn = o.voided
      ? `<button class="btn small" data-unvoid="${escapeHtml(o.id)}">↩️ กู้คืน</button>`
      : `<button class="btn danger small" data-void="${escapeHtml(o.id)}">🚫 ยกเลิกใบนี้</button>`;
    return `<tr class="${o.voided?'row-voided':''}">
      <td class="left">${escapeHtml(o.poNo)}</td>
      <td class="left">${escapeHtml(o.pn)}</td>
      <td class="left">${escapeHtml(o.subName||'—')}</td>
      <td>${escapeHtml(fmtDateTH(o.orderDate))}</td>
      <td>${numFmt(o.orderQty)}</td>
      <td>${n ? numFmt(n) : '—'}</td>
      <td>${o.voided?'<span class="badge gray">ยกเลิกแล้ว</span> ':''}${btn}</td>
    </tr>`;
  }).join('');

  const empty = q ? 'ไม่พบใบสั่งที่ตรงกับที่ค้นหา' : 'พิมพ์ PO หรือ P/N ที่ต้องการยกเลิกก่อน';
  el.innerHTML =
    `<thead><tr><th>PO No.</th><th>P/N</th><th>Sub-Name</th><th>Order Date</th>
      <th>Open Q'ty</th><th>ยอดที่คีย์ไว้</th><th></th></tr></thead>
     <tbody>${body || emptyRow(7, empty)}</tbody>`;

  el.querySelectorAll('[data-void]').forEach(b=>
    b.addEventListener('click', ()=>setOrderVoided(b.dataset.void, true)));
  el.querySelectorAll('[data-unvoid]').forEach(b=>
    b.addEventListener('click', ()=>setOrderVoided(b.dataset.unvoid, false)));
}

function setOrderVoided(id, voided){
  const o = state.orders.find(x=>x.id===id);
  if(!o) return;
  if(voided){
    const n = voidRecCount(o.id);
    const warn = n
      ? `\n\n⚠️ ใบนี้มียอดคีย์ไว้ ${numFmt(n)} รายการ ยกเลิกแล้วยอดพวกนี้จะหายไปจากการนับทุกหน้า`
        + `\n(ยอดไม่ถูกลบ — กดกู้คืนเมื่อไหร่ก็กลับมาครบ)`
      : '';
    if(!confirm(`ยกเลิกใบสั่ง ${o.poNo} / ${o.pn} ?${warn}`)) return;
  }
  o.voided = !!voided;
  o.updatedAt = new Date().toISOString();
  o._dirty = true;
  saveState();
  toast(voided ? `ยกเลิกใบสั่ง ${o.poNo} แล้ว` : `กู้คืนใบสั่ง ${o.poNo} แล้ว`);
  renderAll();
  doSync();
}

function renderImportHistory(){
  const hist = state.importHistory || [];
  const rows = hist.map((h,origIdx)=>({h,origIdx})).slice().reverse().map(({h,origIdx})=>{
    const isShip = h.type==='ship' || (h.week||'').startsWith('ส่งของ ');
    let actionCell = '';
    if(isShip) actionCell = h.deletedTs
      ? '<span class="badge gray">ลบแล้ว</span>'
      : `<button class="btn danger small" data-del-batch="${origIdx}">🗑️ ลบยอดชุดนี้</button>`;
    return `<tr>
      <td>${new Date(h.ts).toLocaleString('th-TH')}</td>
      <td class="left">${escapeHtml(h.week)}</td>
      <td>${h.newCount}</td><td>${h.updCount}</td><td>${numFmt(h.sumQty)}</td>
      <td>${actionCell}</td>
    </tr>`;
  }).join('');
  document.getElementById('importHistoryTable').innerHTML =
    `<thead><tr><th>เวลา</th><th>Sheet</th><th>รายการใหม่</th><th>อัปเดต</th><th>รวม Qty</th><th></th></tr></thead>
     <tbody>${rows || emptyRow(6,'ยังไม่มีประวัติการนำเข้า')}</tbody>`;

  document.querySelectorAll('#importHistoryTable [data-del-batch]').forEach(el=>{
    el.addEventListener('click', function(){
      const entry = state.importHistory[Number(this.dataset.delBatch)];
      if(!entry) return;
      if(!confirm('ลบยอดส่งที่นำเข้าชุดนี้ทั้งหมด? (กู้คืนได้ทีหลังในตาราง "แก้ไข/ลบรายการที่บันทึกแล้ว")')) return;

      let idsToVoid = [];
      if(entry.batchId){
        idsToVoid = state.records.filter(r=>r.batchId===entry.batchId && !r.voided).map(r=>r.id);
      } else {
        // entry เก่าก่อนมี batchId — จับคู่ด้วยวันที่ที่ฝังอยู่ใน week ("ส่งของ YYYY-MM-DD")
        const m = (entry.week||'').match(/^ส่งของ (\d{4}-\d{2}-\d{2})$/);
        if(m) idsToVoid = state.records
          .filter(r=>r.process==='shipping' && r.note===SOURCE_SHIP_IMPORT && r.date===m[1] && !r.voided)
          .map(r=>r.id);
      }
      if(!idsToVoid.length){ toast('ไม่พบรายการที่จะลบ (อาจถูกลบหรือแก้ไขไปแล้ว)'); return; }

      entry.deletedTs = Date.now();
      const n = voidRecords(idsToVoid); // saveState + renderAll + doSync ในตัว
      toast(`ลบยอดส่งชุดนี้แล้ว ${n} รายการ`);
    });
  });
}

/* ---------- Render: Entry tab ---------- */
/* ⚠️ สะสม กับ คงเหลือ เป็นคอลัมน์ของตัวเอง — 9 ก.ย. 2026 (#80) เคยยุบเป็นแถบใต้ Order Qty
 *    เจ้าของสั่งแยกกลับเมื่อ 12 ก.ย. 2026 พร้อมเพิ่มคอลัมน์ Aging และให้ตารางเต็มกรอบ
 *
 * ⚠️ คงเหลือครอบที่ 0 แต่ "สะสม" ไม่ครอบ · ใบที่คีย์เกินต้องเห็นสะสมมากกว่ายอดแผนได้ ซึ่งเป็นความจริง */
function renderEntryTable(byRow){
  const dateEl = document.getElementById('entryDate');
  const date = dateEl.value || todayISO();
  const search = document.getElementById('entrySearch').value.trim().toLowerCase();
  const weekFilter = document.getElementById('entryWeekFilter').value;
  const subFilter = document.getElementById('entrySubFilter').value;
  const hideDone = document.getElementById('entryHideDone').checked;
  // ข้อความเตือนใต้ช่องเหตุผลหายเมื่อเปลี่ยนวันหรือขั้น — ตัดสินที่นี่ที่เดียว ไม่ต้องไปแตะตัวจับของปุ่มขั้นกับช่องวันที่
  if(noteMsg && !noteMsg.key.endsWith('|'+currentProcess+'|'+date)) noteMsg = null;

  const allCum = buildCumMap(state.records);
  const recIndex = buildRecordIndex(state.records);
  // "ถูกยกเลิกไว้" หมดความจริงเมื่อ record กลับมาใช้ได้ (คีย์ยอดทับ · กู้คืนที่หน้าแก้ไขรายการ · ซิงค์มา)
  // ⚠️ ตัดสินก่อนกรองแถว — ทำในลูปแล้วแถวที่ถูกซ่อน (เช่น "ซ่อนที่เสร็จ") หลุด ข้อความเก่าเด้งกลับเมื่อถูกยกเลิกซ้ำ (ผลตรวจ codex)
  // เก็บไว้เฉพาะเมื่อยังมี record ที่ยกเลิกของกุญแจนั้นอยู่จริง — ไม่มี record เลย (ลบข้อมูลแล้วนำเข้าใหม่) ก็ต้องล้าง
  if(noteMsg && noteMsg.why === 'voided' && !state.records.some(r=> r.voided
    && r.orderId+'|'+r.process+'|'+r.date === noteMsg.key)) noteMsg = null;
  const noteIndex = buildNoteIndex(state.records);
  const carryIndex = buildCarryIndex(state.records, date);
  const prevProc = PREV_PROCESS[currentProcess];
  const procLabel = PROCESS_LABELS[currentProcess];
  /* ยอดส่งของมีทางเขียนทางเดียวคือหน้าใบส่งสินค้า (A2) — หน้านี้โชว์อย่างเดียว
   * เจ้าของสั่งปิดช่องกรอกเมื่อ 23 ต.ค. 2026 · ก่อนหน้านี้เปิดไว้เป็นทางสำรองระหว่างเปลี่ยนผ่าน
   * แล้วสองทางเขียนกุญแจ orderId|shipping|date เดียวกัน ทับกันเงียบ ๆ โดยไม่มีใครรู้ว่าอันไหนถูก */
  const isShip = currentProcess === 'shipping';
  document.getElementById('entryShipNote').hidden = !isShip;
  /* ใบที่บอกหน่วยไม่ได้จาก `subNameFromPo()` จะไม่ขึ้นในหน้าใบส่งสินค้าของหน่วยไหนเลย
   * (`deliveryGroups()` กรอง `o.subName === unit` · `renderDnUnits()` ทิ้งค่าว่าง)
   * = ส่งของใบนั้นไม่ได้ ยอดค้าง 0 ตลอดไป ป้ายสถานะขึ้นล่าช้าถาวร FG ไม่ลด
   *   (ป้ายนั้นอยู่ที่หน้า "ยอดรายวันทุกขั้น" · ประโยคนี้เคยเขียนว่า "Dashboard" ซึ่งเป็น
   *    แท็บที่ถูกลบ 12 พ.ย. 2569 และชื่อนั้นไปเป็นของอีกแท็บแล้ว — ผู้ตรวจ #134 รอบ 12)
   *
   * ⚠️ หน้าตรวจก่อนนำเข้าเตือนครั้งเดียวตอนกดยืนยันแล้วหายไป — ตรงนี้คือที่ที่คนจะมาหา
   *    คำตอบว่า "ทำไมใบนี้ไม่มียอดส่งของ" จึงต้องเตือนทุกวันที่เปิดดู
   *    ตรวจ 25 ต.ค. 2026 ของจริงมี 0 ใบ · ที่ต้องระวังคือตอนเพิ่มนิติบุคคลตัวถัดไป
   *    แล้วลืมเติมตัวอักษรเข้า SUB_BY_LETTER — ทุกใบของหน่วยนั้นจะเงียบหายไปทั้งหน่วย */
  if(isShip){
    /* ⚠️ นับเฉพาะใบที่ยังมียอดค้างส่ง — ใบที่ส่งครบแล้วไม่ต้องใช้หน้าใบส่งสินค้าอีก
     *    ถ้านับมันด้วย แถบจะติดค้างถาวรแล้วคนเลิกอ่าน ซึ่งตรงข้ามกับเหตุผลที่มีแถบนี้ */
    const noUnit = activeOrders().filter(o=>
      !String(o.subName==null?'':o.subName).trim() && wipBalance(o, allCum[o.id]) > 0);
    /* ⚠️ สองพวกนี้แก้คนละทาง ห้ามรวมเป็นข้อความเดียว
     *    ปุ่ม "คำนวณ Sub-Name ใหม่" **ข้ามใบที่รหัส PO ตัดสินไม่ได้** (ดู btnRecalcSubName)
     *    แนะปุ่มให้พวกหลังคือส่งคนไปกดของที่ไม่เกิดอะไร แล้วเขาจะคิดว่าตัวเองทำผิด
     *    (ผู้ตรวจ #110 รันพิสูจน์: กดแล้ว subName ยังว่างเหมือนเดิม) */
    const byPo  = noUnit.filter(o=> subNameFromPo(o.poNo));
    const stuck = noUnit.filter(o=> !subNameFromPo(o.poNo));
    const box = document.getElementById('entryShipNoUnit');
    box.hidden = !noUnit.length;
    if(noUnit.length){
      const list = a => escapeHtml(a.slice(0,5).map(o=>o.poNo).join(' · '))
        + (a.length>5 ? ' และอีก ' + numFmt(a.length-5) + ' ใบ' : '');
      const parts = [];
      /* ⚠️ ต้องบอกว่าปุ่มนั้นเป็น "งานเหมา" — มันเขียน subName ใหม่ให้ทุกใบที่รหัส PO ตัดสินได้
       *    รวมใบที่มีหน่วยอยู่แล้วแต่ไม่ตรงรหัส · กล่องยืนยันสรุปครบก่อนเปลี่ยน ไม่เงียบ
       *    แต่แถบนี้ส่งคนหน้างานไปกด ไม่ใช่เจ้าของ จึงต้องรู้ก่อนว่ากำลังจะกดอะไร (ผู้ตรวจ #110) */
      if(byPo.length) parts.push(`<b>${numFmt(byPo.length)} ใบ</b> ช่อง Sub-Name ว่าง `
        + `แต่รหัส PO บอกหน่วยได้ (${list(byPo)}) — กดปุ่ม "คำนวณ Sub-Name ใหม่" `
        + 'ที่หน้า "ข้อมูล \u0026 แชร์" · ปุ่มนั้นแก้ทุกใบที่รหัส PO ตัดสินได้พร้อมกัน '
        + 'และสรุปให้ดูก่อนยืนยัน');
      if(stuck.length) parts.push(`<b>${numFmt(stuck.length)} ใบ</b> รหัส PO บอกหน่วยไม่ได้ `
        + `(${list(stuck)}) — <b>ปุ่มคำนวณ Sub-Name ใหม่ช่วยไม่ได้</b> `
        + 'ถ้ารหัส PO พิมพ์ผิดให้แก้แล้วนำเข้าใหม่ · ถ้ารหัสถูกอยู่แล้ว '
        + 'แปลว่ามีหน่วยใหม่ที่โปรแกรมยังไม่รู้จัก ต้องแจ้งผู้ดูแลให้เพิ่มตัวอักษรหน่วยเข้าโปรแกรม');
      box.innerHTML = `<span class="badge red">ส่งของไม่ได้ ${numFmt(noUnit.length)} ใบ</span> `
        + 'ไม่ขึ้นในหน้าใบส่งสินค้าของหน่วยไหนเลย<br>' + parts.join('<br>');
    }
  }

  let orders = activeOrders().filter(o=>o.status!=='closed');
  if(weekFilter) orders = orders.filter(o=>o.week===weekFilter);
  /* ⚠️ เทียบข้อความตรงตัวเหมือนหน้าอื่น — ห้ามเดาหน่วยจากรหัส PO ตรงนี้
   *    subNameFromPo() เป็นของ "ตอนนำเข้า" เท่านั้น ถ้าเอามาใช้ตอนกรองด้วย
   *    ใบที่ตัดสินจากรหัส PO ไม่ได้ (ซึ่งตั้งใจให้ Sub-Name ว่าง) จะโผล่มาผิดกลุ่ม
   *    และจะไม่ตรงกับที่หน้าใบส่งสินค้ากับหน้ายอดคงคลัง FG กรอง
   *    (เคยเขียนว่า "หน้า Dashboard" ซึ่งเป็นแท็บที่ถูกลบ 12 พ.ย. 2569) */
  if(subFilter) orders = orders.filter(o=>o.subName===subFilter);
  if(search) orders = orders.filter(o=> String(o.poNo).toLowerCase().includes(search) || String(o.pn).toLowerCase().includes(search));
  // ตัวตัดสินที่สามจำเป็น — ของจริง orderDate ซ้ำกันทั้งไฟล์ ถ้าเหลือสองชั้นลำดับจะตกไปเป็น
  // ลำดับในอาร์เรย์ แล้วเครื่องที่นำเข้าเองกับที่ดึงจากเซิร์ฟเวอร์โชว์คนละลำดับ (ผู้ตรวจ #118 รอบห้า)
  orders = orders.slice().sort((a,b)=> cmpText(a.week, b.week)
    || cmpText(a.orderDate, b.orderDate) || cmpText(a.poNo, b.poNo));

  lastRenderedOrderIds = [];
  let rowsHtml = '';
  let n=0, hiddenDone=0;   // นับใบที่ช่อง "ซ่อนที่เสร็จ" ซ่อนไป — บอกข้างช่องติ๊ก และใช้แยกข้อความตอนตารางว่าง (Tess #167)
  const ref = todayISO();
  orders.forEach(o=>{
    const cum = (allCum[o.id] && allCum[o.id][currentProcess]) || 0;
    if(hideDone && cum>=o.orderQty){ hiddenDone++; return; }
    const todayKey = o.id+'|'+currentProcess+'|'+date;
    const todayVal = recIndex[todayKey];
    const todayNote = noteIndex[todayKey] || '';
    const msg = noteMsg && noteMsg.key === todayKey ? noteMsg : null;
    /* ⚠️ "หมายเหตุที่วันนี้ใส่เอง" — **ช่องว่างล้วนนับเป็นไม่ได้ใส่** ทุกที่ในเซลล์นี้
     *    ต้องเป็นกติกาเดียวกับ `buildCarryIndex()` ไม่งั้นสองฝั่งเล่าคนละเรื่อง
     *    (ผู้ตรวจ #117 เจอว่าแก้ฝั่งดัชนีอย่างเดียวไม่พอ — ตัวเลือก "(ค่าเดิม)" ยังชิงถูกเลือก
     *    ด้วยค่าช่องว่าง แล้วบังเรื่องที่ยังค้างอยู่) · ค่าแบบนี้ช่องบนจอสร้างไม่ได้
     *    มาจากข้อมูลภายนอกเท่านั้น (เซลล์ในชีตที่มีสเปซ · `applyMerge`) */
    const ownNote = todayNote.trim() ? todayNote : '';
    /* เหตุผลที่ค้างมาจากวันก่อน — ใช้เฉพาะตอนวันนี้ยังไม่ได้ใส่เอง
     * ⚠️ ห้ามโชว์เป็นค่าที่ถูกเลือกไว้เฉย ๆ · ต้องบอกด้วยว่ามาจากวันไหน ไม่งั้นคนอ่านจะเข้าใจว่า
     *    มีคนใส่ไว้ให้วันนี้แล้ว ทั้งที่ข้อมูลของวันนี้ยังว่าง (จอต้องไม่เล่าเกินข้อมูล) */
    /* ⚠️ เทียบแบบตัดช่องว่างทั้งสองที่ ให้เป็นกติกาเดียวกับ `buildCarryIndex()`
     *    ไม่งั้นหมายเหตุที่มีแต่ช่องว่างของวันนี้จะ **บัง** เรื่องที่ยังค้างอยู่ไปหนึ่งวัน
     *    (ฝั่งดัชนีข้ามมันไปแล้ว แต่ฝั่งนี้ยังนับว่า "วันนี้ใส่เองแล้ว") ·
     *    และคำปิดที่ติดช่องว่างมาจากการซิงค์/รวมไฟล์ต้องปิดได้เหมือนกัน
     *    ค่าพวกนี้ช่องบนจอสร้างไม่ได้ มาจากข้อมูลภายนอกเท่านั้น (ผู้ตรวจ #117) */
    const carry = ownNote ? null : carryIndex[o.id+'|'+currentProcess];
    const carried = carry && carry.note.trim() !== NOTE_CLEARED ? carry : null;
    const prevCum = prevProc!=null ? ((allCum[o.id] && allCum[o.id][prevProc]) || 0) : null;
    const warn = prevProc!=null && cum > prevCum;
    const remaining = Math.max(0, o.orderQty - cum);
    // Aging นิยามเดียวกับคอลัมน์ Aging ของฟอร์ม FM-ST-07 (วันนี้ − วันที่สั่ง) — ผ่าน agingCell ตัวเดียว
    // ส่วน "สี" เป็นของจอเท่านั้น และเทียบกับกำหนดของขั้นที่เลือกอยู่ (3 ธ.ค. 2569) ฟอร์มไม่ถูกแตะ
    // ⚠️ นับถึง "วันนี้" ไม่ใช่วันที่เลือกคีย์ย้อนหลัง ไม่งั้นใบเดียวกันจะขึ้นอายุงานไม่ตรงกับที่เคยเห็น
    //    ทุกครั้งที่มีคนคีย์ย้อนหลัง · ตั้งแต่ 5 พ.ย. 2026 หน้านี้เป็นที่เดียวที่มีช่องนี้ (Dashboard ตัดออกแล้ว)
    const st = computeStatus(o, allCum[o.id] || emptyCum(), computeDeadlines(o), ref);
    n++;
    lastRenderedOrderIds.push(o.id);
    rowsHtml += `<tr${warn?' style="background:var(--amber-light)"':''}>
      <td>${n}</td>
      <td class="left">${escapeHtml(o.week)}</td>
      <td class="left">${escapeHtml(o.poNo)}</td>
      <td class="left">${escapeHtml(o.pn)}</td>
      <td>${numFmt(o.orderQty)}</td>
      <td data-aging>${agingCell(o.orderDate, ref, st.code, currentProcess)}</td>
      <td><span class="cum">${numFmt(cum)}</span>${warn?' <span class="badge amber" title="ยอดสะสมเกินขั้นตอนก่อนหน้า">⚠</span>':''}</td>
      <td class="rem">${numFmt(remaining)}</td>
      <td>${isShip
        ? `<span class="ship-today">${todayVal!=null ? numFmt(todayVal) : '—'}</span>`
        : `<input type="number" min="0" class="row-input" data-order="${escapeHtml(o.id)}" value="${todayVal!=null?todayVal:''}">`}</td>
      ${/* ⚠️ แถวส่งของไม่มีช่องเลือก · note ของแถวนั้นคือคำว่า "จากใบส่งสินค้า" ที่ระบบใช้บอกที่มา
             ทับแล้วคอลัมน์แหล่งที่มากับตัวกรองของหน้าแก้ไขรายการจะนับยอดนั้นเป็นยอดคีย์มือ
           ⚠️ ค่าเดิมที่ไม่อยู่ใน ENTRY_NOTES ต้องยังเลือกค้างและอ่านออก — เกิดได้จริงเมื่อ
             เครื่องอื่นใช้รายการคนละชุด หรือรายการถูกแก้ทีหลัง · ทำให้หายคือทำข้อมูลของคนอื่นหาย */''}
      <td>${isShip
        ? `<span class="row-note-na" title="ยอดส่งของคีย์ที่หน้าใบส่งสินค้า — ช่องหมายเหตุของแถวนั้นระบบใช้บอกที่มาของยอด">—</span>`
        : `<select class="row-note${carried ? ' carried' : ''}" data-order="${escapeHtml(o.id)}"`
          + `${carried ? ` title="ต่อเนื่องมาจากวันที่ ${escapeHtml(fmtDateTH(carried.date))} — เลือกใหม่เพื่อเปลี่ยน หรือเลือก ${escapeHtml(NOTE_CLEARED)} เพื่อปิดเรื่องนี้"` : ''}>`
          + `<option value=""${ownNote ? '' : ' selected'}>`
          /* วันที่รูปสั้น วัน/เดือน — ตัวเต็มอยู่ใน title ของช่อง
           * ⚠️ `date` เป็นวันปฏิทินล้วนรูป YYYY-MM-DD (A2/C1) ตัดด้วยตำแหน่งได้ ไม่ต้องแปลงเป็น Date
           *    ซึ่งจะเลื่อนวันเพราะเขตเวลา · ปีหายจากป้ายแต่ยังอยู่ใน title ซึ่งพอสำหรับ
           *    เรื่องที่ค้างข้ามปี (พบยาก) และได้ที่คืนมา ~38px ให้ตัวเหตุผลที่คนต้องอ่าน */
          + `${carried ? `↩ ${escapeHtml(carried.note)} · ${escapeHtml(carried.date.slice(8,10)+'/'+carried.date.slice(5,7))}` : '— ไม่ระบุ —'}</option>`
          + ENTRY_NOTES.map(x=>`<option value="${escapeHtml(x)}"${x===ownNote?' selected':''}>${escapeHtml(x)}</option>`).join('')
          + (ownNote && !ENTRY_NOTES.includes(ownNote)
              ? `<option value="${escapeHtml(ownNote)}" selected>${escapeHtml(ownNote)} (ค่าเดิม)</option>` : '')
          + `</select>`
          // ข้อความปฏิเสธขึ้นใต้ช่องของแถวนั้น ไม่ใช่ toast ล่างจอ (เจ้าของเคาะ 11 ธ.ค. 2569 — ไกลช่อง หายเองใน 2–3 วิ)
          + (msg ? `<div class="note-msg" role="status">${escapeHtml(noteMsgText(msg))}</div>` : '')}</td>
    </tr>`;
  });

  /* ⚠️ คืนโฟกัสให้ช่องเหตุผลข้ามการวาดใหม่ (G2) — ทุกทางที่วาดตารางนี้ รวมรอบซิงค์ที่เขียนทับทั้งตาราง
   *    ทุกครั้งที่เครื่องอื่นคีย์ยอด (`doSync` → `renderAll`) · Chrome ยิง change ทุกครั้งที่กดลูกศรบนช่องเลือก
   *    โฟกัสหลุดครั้งเดียวแล้วลูกศรครั้งถัดไปไม่ถึงช่องนี้อีก (ผู้ตรวจ #115) · `preventScroll` กันจอเด้ง (บทเรียนหน้า FG)
   * 🚨 **ครอบเฉพาะช่องเหตุผล ห้ามคืนให้ช่องยอด** — ตัวเลขที่พิมพ์ค้างหายไปกับการวาดแล้ว ถ้าโฟกัสกลับมาที่
   *    ช่องเปล่า คนพิมพ์ "3" ต่อจาก "12" ที่หายไป จะบันทึก 3 แทน 123 โดยไม่มีอะไรฟ้อง (ตอนนี้โฟกัสหลุด คนจึงรู้ตัว)
   * 🚨 **คืนเฉพาะเมื่อขั้นและวันของตารางยังเป็นชุดเดิม** (`dataset.view`) — จับคู่แค่ใบแล้ว ขั้นที่ถูกซ่อนจาก
   *    เครื่องอื่นทำให้ `renderProcessControls()` สลับขั้นใต้มือ โฟกัสไปตกช่องของใบเดียวกันในอีกขั้น แล้วลูกศรถัดไป
   *    บันทึกเหตุผลลงขั้นที่คนไม่ได้เลือกเงียบ ๆ (A2 · ผลตรวจ codex รันเจอ) */
  const tbl = document.getElementById('entryTable'), view = currentProcess+'|'+date;
  const act = document.activeElement;
  const keepNote = act && act.matches && act.matches('#entryTable .row-note') && tbl.dataset.view === view
    ? act.dataset.order : null;
  const seen = keepNote != null && noteGap(act).seen;   // จำ "ก่อนวาด" ว่าช่องอยู่ในจอไหม (ดูที่เลื่อนข้างล่าง)
  tbl.dataset.view = view;
  tbl.innerHTML =
    `<thead><tr><th>#</th><th>สัปดาห์</th><th>PO No.</th><th>P/N</th><th>Order Qty</th><th title="อายุงาน — จำนวนวันนับจากวันที่สั่งถึง &quot;วันนี้&quot; · สีเทียบกับกำหนดของขั้นที่เลือกอยู่ ขั้นที่ยังไม่ตั้งจำนวนวันจะเป็นเลขเปล่าไม่มีสี · เขียว = ยังไม่เลยกำหนดเท่านั้น ใบที่ทำครบแล้วแต่เลยกำหนดก็ยังแดง">Aging<br>(วัน)</th>
     <th>สะสม ${escapeHtml(procLabel)}</th><th>คงเหลือ</th><th>${isShip ? 'ยอดวันนี้<br><span class="small">(แก้ที่ใบส่งสินค้า)</span>' : 'ยอดวันนี้'}</th>
     <th>หมายเหตุ</th></tr></thead>
     <tbody>${rowsHtml || emptyRow(10, hiddenDone
       ? `ทำครบขั้นนี้แล้วทั้ง ${hiddenDone} ใบ · เอาติ๊ก "ซ่อนที่เสร็จ Process นี้แล้ว" ออกเพื่อดูย้อนหลัง`
       : 'ไม่พบบรรทัดแผนงาน — นำเข้าแผนงานก่อน หรือปรับตัวกรอง')}</tbody>`;
  document.getElementById('entryHideDoneN').textContent = hiddenDone ? `(ซ่อน ${hiddenDone} ใบ)` : '';
  if(keepNote != null){
    const el = noteInputOf(keepNote);
    if(el){
      el.focus({preventScroll:true});
      /* ⚠️ แต่ถ้าแถวหลุดกรอบที่มองเห็น (เช่น "ซ่อนที่เสร็จ" ซ่อนใบข้างบนไปหลายใบ) ต้องเลื่อนมาให้เห็น
       *    ไม่งั้นลูกศรถัดไปบันทึกลงใบที่คนมองไม่เห็น (ผลตรวจ codex) · ยังอยู่ในกรอบ = ห้ามเลื่อน
       *    ขอบล่างรวมข้อความเตือนใต้ช่องด้วย · ขอบบน: กรอบตารางเลื่อน → ใต้ `th` (sticky อยู่ที่ th ไม่ใช่ thead)
       *    ทั้งหน้าเลื่อน → ใต้แถบแท็บ (th ติดอยู่กับกรอบ ไม่ได้บังแถวบนจอ · ผู้ตรวจ #151) */
      const g = noteGap(el);   // 🚨 วาดเพราะคนกดที่แถวนี้เอง (`byRow` · ถูกปฏิเสธ ข้อความอยู่ใต้ช่อง) → เลื่อนเสมอ (Tess #161)
      if(g.d && (seen || byRow === keepNote)) g.sc.scrollBy(0, g.d);   // นอกนั้น (รอบซิงค์) เลื่อนเฉพาะเมื่อก่อนวาดเห็นอยู่ (Tess #151)
    }
  }

  document.querySelectorAll('#entryTable input.row-input').forEach(inputEl=>{
    inputEl.addEventListener('keydown', function(e){
      if(e.key==='Enter'){
        e.preventDefault();
        const idx = lastRenderedOrderIds.indexOf(this.dataset.order);
        pendingFocusOrderId = lastRenderedOrderIds[idx+1] || null;
        this.blur();
      }
    });
    inputEl.addEventListener('change', function(){
      saveEntryValue(this.dataset.order, this.value, date);
      renderEntryTable();
      renderRecordEditor();
      renderSyncBadge();
      if(pendingFocusOrderId){
        const el = document.querySelector(`#entryTable input[data-order="${CSS.escape(pendingFocusOrderId)}"]`);
        if(el){ el.focus(); el.select(); }
        pendingFocusOrderId = null;
      }
    });
  });

  /* ช่องเลือกเหตุผล
   *
   * ⚠️ วาดตารางใหม่ **เฉพาะตอนที่หน้าตาของตารางเปลี่ยนจริง** — `saveEntryNote()` บอกมาเอง
   *    เปลี่ยนเหตุผลของรายการที่มีอยู่แล้วไม่ทำให้ช่องไหนบนตารางเปลี่ยนเลย (เหตุผลอยู่ในตัว
   *    `select` ซึ่งเบราว์เซอร์อัปเดตให้แล้ว) การวาดใหม่จึงเป็นงานเปล่า
   *    และไม่ใช่งานเปล่าที่ถูก ๆ — ตารางขนาดของจริง (712 ใบ) วาดครั้งละ ~95 ms
   *    ส่วนการกดลูกศรยิง change **ทุกครั้ง** ต่างจากช่องยอดที่ยิงครั้งเดียวตอนออกจากช่อง
   *    ไล่เหตุผลจากตัวแรกถึงตัวท้ายจึงเคยเสียเวลาวาดตารางเปล่า ๆ เจ็ดรอบ
   *    (ผู้ตรวจ #115 วัดได้ 274 ms ต่อการกดลูกศรหนึ่งครั้งบนตาราง 712 ใบ)
   *
   * ⚠️ แต่ตอนที่ **ต้อง** วาดก็ต้องวาดจริง ๆ — **เงื่อนไขอยู่ที่ค่าที่ `saveEntryNote()` คืน
   *    ที่เดียว ไปอ่านที่นั่น** · หลักการคือวาดใหม่เมื่อสิ่งที่ตาเห็นในแถวเปลี่ยน
   *    (ช่อง "ยอดวันนี้" · ป้ายสืบทอด · ตัวเลือก "(ค่าเดิม)") ดู `CLAUDE.md` ประกอบ
   *
   *    ⚠️ **ห้ามเขียนรายการกรณีไว้ตรงนี้** — เคยเขียนแล้วสามรอบ และนับไม่ครบทั้งสามรอบ
   *    (#115 ตกข้อ "ค่าเดิมนอกรายการ" · #117 ตกทั้งสองทิศของความว่าง รอบละทิศ)
   *    รายการที่ต้องนับมือให้ตรงกับโค้ดที่อยู่คนละที่ คือของที่จะหลุดเสมอ */
  document.querySelectorAll('#entryTable select.row-note').forEach(sel=>{
    sel.addEventListener('change', function(){
      const oid = this.dataset.order, key = oid+'|'+currentProcess+'|'+date;
      const res = saveEntryNote(oid, currentProcess, date, {note: this.value});
      const hadMsg = !!noteMsg && noteMsg.key === key;
      if(!res.ok) noteMsg = {key, why: res.why};
      else if(hadMsg) noteMsg = null;   // บันทึกได้แล้ว ข้อความปฏิเสธเก่าของแถวนี้ต้องไม่ค้าง
      renderRecordEditor();
      renderSyncBadge();
      /* ถูกปฏิเสธต้องวาดใหม่เสมอ — ดีดช่องกลับเป็นค่าที่บันทึกไว้ และขึ้นข้อความใต้ช่อง
       * ⚠️ ไม่ต้องคืนโฟกัสเองแล้ว `renderEntryTable()` คืนให้ช่องเหตุผลเอง (ดูที่นั่น) */
      if(!res.ok || res.redraw || hadMsg) renderEntryTable(oid);   // ส่งใบนี้ = วาดเพราะคนกดที่แถวนี้ ต้องเลื่อนตาม
    });
  });
  noteDlgSync();   // หน้าต่างที่เปิดอยู่: เทียบค่าที่เพิ่งซิงค์มากับตอนเปิด (ใบ 3 · ข้อ 10 61)
}

/* ---------- Record editor: แก้ไข/ลบรายการที่บันทึกแล้ว ---------- */
let recSelectedIds = new Set();

function renderRecordEditor(){
  const dateF = document.getElementById('recFilterDate').value;
  const procF = document.getElementById('recFilterProcess').value;
  const srcF = document.getElementById('recFilterSource').value;
  const search = document.getElementById('recFilterSearch').value.trim().toLowerCase();
  const showVoided = document.getElementById('recShowVoided').checked;

  const orderById = {}; state.orders.forEach(o=>orderById[o.id]=o);
  let rows = state.records.filter(r=>showVoided ? true : !r.voided);
  if(dateF) rows = rows.filter(r=>r.date===dateF);
  if(procF) rows = rows.filter(r=>r.process===procF);
  if(srcF==='ship') rows = rows.filter(r=>r.note===SOURCE_SHIP_IMPORT);
  if(srcF==='manual') rows = rows.filter(r=>r.note!==SOURCE_SHIP_IMPORT);
  if(search){
    rows = rows.filter(r=>{
      const o = orderById[r.orderId];
      return o && (String(o.poNo).toLowerCase().includes(search) || String(o.pn).toLowerCase().includes(search));
    });
  }
  rows.sort((a,b)=> (b.date||'').localeCompare(a.date) || (b.updatedAt||'').localeCompare(a.updatedAt));

  const total = rows.length;
  // เลือกวันที่เจาะจงแล้วไม่ตัดที่ 300 แถว — วันเดียวต้องได้ครบใบ ไม่งั้นกระดาษที่พิมพ์ขาดหายโดยคนพิมพ์ไม่รู้ตัว
  const limited = dateF ? rows : rows.slice(0, 300);
  // เลิกจำ selection ของรายการที่ไม่อยู่ในผลกรองปัจจุบันแล้ว กัน "ลบรายการที่เลือก" ลบของที่มองไม่เห็นอยู่
  const visibleIds = new Set(limited.map(r=>r.id));
  recSelectedIds.forEach(id=>{ if(!visibleIds.has(id)) recSelectedIds.delete(id); });

  const bodyHtml = limited.map(r=>{
    const o = orderById[r.orderId];
    const source = r.note===SOURCE_SHIP_IMPORT ? 'ใบส่งงาน'
                 : r.note===SOURCE_DELIVERY ? 'ใบส่งสินค้า' : 'กรอกมือ';
    const actionBtn = r.voided
      ? `<button class="btn small" data-restore="${escapeHtml(r.id)}">↩️ กู้คืน</button>`
      : `<button class="btn danger small" data-delete="${escapeHtml(r.id)}">🗑️ ลบ</button>`;
    return `<tr class="${r.voided?'row-voided':''}">
      <td><input type="checkbox" class="rec-chk" data-id="${escapeHtml(r.id)}" ${recSelectedIds.has(r.id)?'checked':''}></td>
      <td>${escapeHtml(fmtDateTH(r.date))}</td>
      <td class="left">${escapeHtml(PROCESS_LABELS[r.process]||r.process)}</td>
      <td class="left">${escapeHtml(o?o.poNo:'?')}</td>
      <td class="left">${escapeHtml(o?o.pn:'?')}</td>
      <td><input type="number" min="0" class="row-input rec-qty-input" data-id="${escapeHtml(r.id)}" value="${escapeHtml(r.qty)}" ${r.voided?'disabled':''}></td>
      <td class="left">${source}${r.voided?' <span class="badge gray">ลบแล้ว</span>':''}</td>
      <td class="left">${escapeHtml(r.deviceName||'-')}</td>
      <td>${actionBtn}</td>
    </tr>`;
  }).join('');

  document.getElementById('recordEditorTable').innerHTML =
    `<thead><tr><th></th><th>วันที่</th><th>Process</th><th>PO No.</th><th>P/N</th><th>จำนวน</th><th>แหล่งที่มา</th><th>เครื่องที่กรอก</th><th></th></tr></thead>
     <tbody>${bodyHtml || emptyRow(9,'ไม่พบรายการตามตัวกรองนี้')}</tbody>`;
  const oldNote = document.getElementById('recTruncNote'); if(oldNote) oldNote.remove();   // ไม่งั้นข้อความ "แสดงไม่ครบ" ของรอบก่อนค้างอยู่ แล้วติดไปบนกระดาษทั้งที่ตอนนี้แสดงครบแล้ว
  if(total>limited.length){
    document.getElementById('recordEditorTable').insertAdjacentHTML('afterend',
      `<div id="recTruncNote" class="small muted" style="margin-top:6px;">แสดง ${numFmt(limited.length)} จาก ${numFmt(total)} รายการ — กรองตามวันที่หรือค้นหาเพื่อดูรายการที่เหลือ</div>`);
  }

  document.getElementById('recSelectedCount').textContent = recSelectedIds.size;

  document.querySelectorAll('#recordEditorTable .rec-chk').forEach(el=>{
    el.addEventListener('change', function(){
      if(this.checked) recSelectedIds.add(this.dataset.id); else recSelectedIds.delete(this.dataset.id);
      document.getElementById('recSelectedCount').textContent = recSelectedIds.size;
    });
  });
  document.querySelectorAll('#recordEditorTable .rec-qty-input').forEach(el=>{
    el.addEventListener('change', function(){
      const qty = Number(this.value);
      if(isNaN(qty) || qty<0){ toast('กรุณากรอกตัวเลขที่ถูกต้อง (>= 0)'); renderRecordEditor(); return; }
      const idx = state.records.findIndex(r=>r.id===this.dataset.id);
      if(idx>-1){
        state.records[idx].qty = qty;
        state.records[idx].updatedAt = new Date().toISOString();
        state.records[idx]._dirty = true;
        saveState(); renderAll(); doSync();
      }
    });
  });
  document.querySelectorAll('#recordEditorTable [data-delete]').forEach(el=>{
    el.addEventListener('click', function(){
      if(!confirm('ลบรายการนี้? (กู้คืนได้ทีหลัง)')) return;
      voidRecords([this.dataset.delete]);
    });
  });
  document.querySelectorAll('#recordEditorTable [data-restore]').forEach(el=>{
    el.addEventListener('click', function(){
      const idx = state.records.findIndex(r=>r.id===this.dataset.restore);
      if(idx>-1){
        state.records[idx].voided = false;
        state.records[idx].updatedAt = new Date().toISOString();
        state.records[idx]._dirty = true;
        saveState(); renderAll(); doSync();
      }
    });
  });
}

/** ลบแบบ soft-delete (ตั้ง voided:true) — ไม่ลบถาวรเพราะจะขัดกับการซิงค์ Google Sheets */
function voidRecords(ids){
  const now = new Date().toISOString();
  const idSet = new Set(ids);
  let n=0;
  state.records.forEach(r=>{
    if(idSet.has(r.id) && !r.voided){ r.voided = true; r.updatedAt = now; r._dirty = true; n++; }
  });
  saveState();
  recSelectedIds.clear();
  renderAll();
  doSync();
  return n;
}

function saveEntryValue(orderId, rawVal, date){
  /* ⚠️ ด่านนี้ไม่ใช่ของซ้ำกับการไม่วาดช่องกรอก — มันกันทางที่เหลือ
   *    ยอดส่งของต้องมีทางเขียนทางเดียวคือ saveAllocation() ของหน้าใบส่งสินค้า (A2)
   *    ถ้าวันหนึ่งมีใครวาดช่องกรอกกลับมา หรือเรียกฟังก์ชันนี้จากที่อื่น
   *    กุญแจ orderId|shipping|date จะถูกเขียนจากสองที่แล้วทับกันเงียบ ๆ อีกรอบ */
  if(currentProcess === 'shipping'){
    toast('ยอดส่งของคีย์ที่หน้าใบส่งสินค้า — หน้านี้แสดงผลอย่างเดียว');
    return;
  }
  const idx = state.records.findIndex(r=>r.orderId===orderId && r.process===currentProcess && r.date===date);
  if(rawVal===''||rawVal==null){
    // เจตนาไม่ลบบันทึกเดิมเมื่อเคลียร์ช่องว่าง (ต่างจากเดิม) — เพื่อไม่ให้ขัดกับการซิงค์ข้าม
    // เครื่อง: ถ้าลบในเครื่องเดียวแต่เซิร์ฟเวอร์ยังมีอยู่ ซิงค์รอบถัดไปจะดึงกลับมาใหม่เหมือนเดิม
    // ถ้าต้องการแก้ยอดที่กรอกผิด ให้พิมพ์ 0 ทับแทนการลบ
    return;
  }
  const qty = Number(rawVal);
  if(isNaN(qty) || qty<0){ toast('กรุณากรอกตัวเลขที่ถูกต้อง (>= 0)'); return; }
  // ถามยืนยันก่อนบันทึก ถ้ายอดสะสมของขั้นนี้จะเกิน Order Qty — แค่ถาม ไม่ห้าม
  // (ผลิตเกินจริงเกิดขึ้นได้ และห้ามทิ้งยอดที่พนักงานคีย์ไว้ — INVARIANTS D3/D7)
  const ord = state.orders.find(o=>o.id===orderId);
  const ordQty = ord ? Number(ord.orderQty) : NaN;
  if(!isNaN(ordQty) && ordQty>0){
    const curCum = ((buildCumMap(state.records)[orderId])||emptyCum())[currentProcess] || 0;
    // คีย์ทับคือ "แทนที่" ไม่ใช่ "บวกเพิ่ม" จึงต้องหักยอดเดิมของวันนั้นออกก่อน
    const oldQty = (idx>-1 && !state.records[idx].voided) ? (Number(state.records[idx].qty)||0) : 0;
    const newCum = curCum - oldQty + qty;
    if(newCum > ordQty){
      const label = PROCESS_LABELS[currentProcess] || currentProcess;
      if(!confirm(`ยอดสะสม ${label} ของ ${ord.poNo} จะเป็น ${numFmt(newCum)} ซึ่งเกิน Order Qty ${numFmt(ordQty)}\nยืนยันบันทึกหรือไม่?`)) return;
    }
  }
  const now = new Date().toISOString();
  if(idx>-1){
    state.records[idx].qty = qty;
    state.records[idx].updatedAt = now;
    state.records[idx].deviceName = state.deviceName;
    state.records[idx].voided = false; // พิมพ์ค่าใหม่ทับรายการที่เคยลบ = กู้คืนรายการนั้น
    state.records[idx]._dirty = true;
  } else {
    state.records.push({id:uid(), date, orderId, process:currentProcess, qty, note:'', deviceName:state.deviceName, createdAt:now, updatedAt:now, voided:false, _dirty:true});
  }
  saveState();
  doSync();
}

/** ช่องเหตุผลของใบนั้นในตารางคีย์ยอด (ตัวเลือก `.row-note` ครอบทั้ง select และช่องพิมพ์) */
function noteInputOf(oid){
  return document.querySelector(`#entryTable .row-note[data-order="${CSS.escape(oid)}"]`);
}
/** ช่องเหตุผลอยู่ในกรอบที่มองเห็นไหม: `d` ระยะที่ขาด (0 = เห็นครบ) · `sc` ตัวเลื่อน · `seen` โผล่บ้าง — ขอบตามคอมเมนต์ใน `renderEntryTable` */
function noteGap(el){
  const r = el.getBoundingClientRect(), wrap = el.closest('.table-wrap');
  const sc = wrap && wrap.scrollHeight > wrap.clientHeight ? wrap : document.scrollingElement;
  const cap = sc === wrap ? wrap.querySelector('th') : document.querySelector('nav.tabs');
  const msg = el.closest('td').querySelector('.note-msg'), rb = (msg || el).getBoundingClientRect().bottom;
  const top = Math.max(cap ? cap.getBoundingClientRect().bottom : 0, 0);
  const bottom = Math.min(wrap ? wrap.getBoundingClientRect().bottom : innerHeight, innerHeight);
  return {sc, seen: r.bottom > top && r.top < bottom, d: r.top < top ? r.top - top : rb > bottom ? Math.min(rb - bottom, r.top - top) : 0};
}

/** สถานะของหมายเหตุที่ตาเห็นบนแถว — ว่าง · ปิด · ข้อความ (หลักการวาดใหม่ของ `saveEntryNote()`) */
function noteLook(s){
  const t = String(s==null?'':s).trim();
  return !t ? 'ว่าง' : t === NOTE_CLEARED ? 'ปิด' : 'ข้อความ';
}

/** ข้อความใต้ช่องเหตุผลของแถวที่ถูกปฏิเสธ · ข้อความ voided คือข้อความเดิมของ toast ทุกตัวอักษร (ย้ายแค่ที่) */
function noteMsgText(m, typed, fix){   // typed = เหตุผลที่พิมพ์ (หน้าต่าง) · fix = ส่วนวิธีแก้ · ใบ 5 ถอดตารางแล้วต้องคงตัวนี้
  return m.why === 'voided' ? 'รายการของวันนี้ถูกยกเลิกไว้ — ถ้าต้องการใช้อีกครั้ง ให้คีย์ยอดทับก่อน'
    : m.why === 'reserved' ? (String(typed).trim() === NOTE_CLEARED ? 'คำนี้ใช้ไม่ได้ — พิมพ์คำอื่น' : 'คำนี้ระบบใช้บอกที่มาของยอด — พิมพ์คำอื่น')
    : m.why === 'long' ? `ยาวเกิน ${NOTE_MAX} ตัวอักษร — ไม่ได้บันทึก`
    : m.why === 'fixLong' ? `วิธีแก้ยาวเกิน ${FIX_MAX} ตัวอักษร — ไม่ได้บันทึก`
    : m.why === 'nameLong' ? `ชื่อยาวเกิน ${NAME_MAX} ตัวอักษร — ไม่ได้บันทึก`
    : m.why === 'noName' ? (fix ? 'ใส่ชื่อผู้ลงวิธีแก้ก่อนบันทึก' : 'ใส่ชื่อผู้กรอกก่อนบันทึก')
    : m.why === 'legacyClosed' ? 'ปิดแล้ว (ข้อมูลเก่า) — เหตุผลก่อนวันนี้ไม่ยกมาแล้ว · วันนี้แก้ไม่ได้ ใส่เหตุผลในวันถัดไปแทน'
    : m.why === 'noText' ? (fix ? 'ใส่ชื่อผู้ลงวิธีแก้ไว้ แต่ไม่ได้พิมพ์วิธีแก้ — ถ้าไม่ได้จะลงวิธีแก้ ให้ลบชื่อออก' : 'ใส่ชื่อผู้กรอกไว้ แต่ไม่ได้พิมพ์เหตุผล — ถ้าไม่ได้จะเปลี่ยนเหตุผล ให้ลบชื่อออก')   // ใส่ชื่อแต่ช่องข้อความว่าง · บอกตรงเหตุ (Tess ก)
    : m.why === 'noReason' ? 'แถวนี้ไม่มีเหตุผลแล้ว จึงลงวิธีแก้ไม่ได้ — ลบวิธีแก้ให้ว่างแล้วบันทึกได้'
    : 'บันทึกเหตุผลไม่ได้';
}

/** บันทึกเหตุผลและวิธีแก้ของแถวในหน้าคีย์ยอดรายวัน — เขียน record ของ `orderId|process|date`
 *
 *  `patch` มีได้สองส่วน ส่วนไหนไม่มีคีย์ = ไม่แตะ: `{note, noteBy}` · `{fixNote, fixBy}` (13 ธ.ค. 2569)
 *  ⚠️ ผู้เรียกส่ง `process` กับ `date` ที่จับไว้เอง — ห้ามให้ตัวนี้อ่าน `currentProcess` (ขั้นสลับใต้มือได้)
 *  ⚠️ **ตรวจครบทุกส่วนก่อน แล้วเขียนครั้งเดียว `updatedAt` เดียว** — ขาดข้อเดียวไม่เขียนอะไรเลยทั้งสองส่วน
 *  คืน `{ok, changed, redraw}` หรือ `{ok:false, why}` (ไม่มีอะไรถูกเขียน)
 *  · `why`: `ship` `voided` `legacyClosed` `long` `reserved` `noName` `nameLong` `fixLong` `noReason`
 *    ผู้เรียกเอาไปขึ้นข้อความใต้ช่องของแถวนั้น (`noteMsgText`) · ต้องวาดใหม่เสมอเพื่อดีดช่องกลับ
 *  · `redraw` = ตารางต้องถูกวาดใหม่ไหม (หลักการอยู่ที่ `return` ของทาง record เดิม)
 *  ⚠️ ลำดับด่าน: ส่งของ → ยกเลิกไว้ → วันคำปิดเก่า → ส่วนเหตุผล → ส่วนวิธีแก้ → ค่าไม่เปลี่ยน · ห้ามสลับ
 *
 *  ⚠️ ด่านเดียวกับ saveEntryValue — ยอดส่งของมีทางเขียนทางเดียวคือหน้าใบส่งสินค้า (A2)
 *     และ `note` ของแถว shipping คือคำว่า "จากใบส่งสินค้า" ที่ระบบใช้บอกที่มาของยอด
 *     ทับแล้วคอลัมน์แหล่งที่มากับตัวกรองของหน้าแก้ไขรายการจะนับยอดนั้นเป็นยอดคีย์มือ
 *     ด่านนี้ไม่ใช่ของซ้ำกับการไม่วาดช่องเลือก — มันกันทางที่เหลือถ้ามีใครเรียกฟังก์ชันนี้จากที่อื่น */
function saveEntryNote(orderId, process, date, patch){
  if(process === 'shipping'){
    toast('แถวส่งของแก้ที่หน้าใบส่งสินค้า — หน้านี้แสดงผลอย่างเดียว');
    return {ok:false, why:'ship'};   // คง toast — แถวส่งของไม่มีช่องเหตุผล จึงไม่มีที่ให้เขียนข้อความใต้ช่อง
  }
  // ขึ้นบรรทัดเป็นช่องว่าง แล้วตัดหัวท้าย **ก่อนนับความยาว** (ข้อความที่วางมาหลายบรรทัด)
  const one = v => String(v==null?'':v).replace(/\r?\n/g, ' ').trim();
  const idx = state.records.findIndex(r=>r.orderId===orderId && r.process===process && r.date===date);
  const rec = idx>-1 ? state.records[idx] : null;
  const raw = f => String(rec && rec[f]!=null ? rec[f] : '');   // ข้อมูลเก่าไม่มีสามช่องใหม่ = ว่าง (E2)
  const cur = raw('note');
  /* ⚠️ ด่าน voided ต้องมา **ก่อน** ด่าน "ค่าไม่เปลี่ยน" ข้างล่าง
   *    ไม่งั้นการเลือกค่าที่บังเอิญตรงกับเหตุผลเดิมของแถวที่ยกเลิกไว้ จะคืนค่าเงียบสนิท
   *    ไม่มีข้อความอะไรเลย แล้วช่องเด้งกลับเป็น "— ไม่ระบุ —" เอง (เพราะแถวที่ยกเลิกไม่เข้าดัชนี)
   *    คนกดจึงไม่รู้ว่าเกิดอะไรขึ้น · เลือกค่าอื่นได้ข้อความเตือน แต่ตัวที่ตรงกับของเก่าไม่ได้
   *    = พฤติกรรมสองแบบบนการกดเดียวกัน (ผู้ตรวจ #115 รันเจอ)
   *
   *    saveEntryValue ปลุกรายการที่ยกเลิกให้เมื่อพิมพ์ยอดทับ เพราะนั่นคือการกู้คืนโดยเจตนา
   *    แต่การใส่เหตุผลไม่ใช่ — ปลุกแล้วยอดที่ถูกยกเลิกจะกลับเข้ายอดสะสมโดยคนกดไม่ได้สั่ง (B1) */
  if(rec && rec.voided) return {ok:false, why:'voided'};
  /* 🚧 ของชั่วคราวใบ 1–4 (ช่องเลือกยังอยู่ · ใบ 5 ถอด): ช่องเลือกส่ง `{note}` อย่างเดียว จึงยังปิดเรื่อง
   *    และเปิดวันคำปิดได้ · ชื่อบังคับเฉพาะเมื่อส่ง `noteBy` มา (ช่องเลือกไม่รู้ว่าใครเลือก ชื่อจึงถูกเขียนว่าง) */
  const viaSelect = !('noteBy' in patch) && !('fixNote' in patch);
  /* วันที่เคยกด "เคลียร์แล้ว" (ข้อมูลเก่า) อ่านอย่างเดียวทั้งวัน — เจ้าของเคาะ 13 ธ.ค. 2569
   * คำปิดคือเครื่องหมายเดียวที่บอกว่าเรื่องเก่าจบตรงนั้น ทับเมื่อไหร่เหตุผลก่อนปิดกลับมายกต่อ */
  if(!viaSelect && cur.trim() === NOTE_CLEARED) return {ok:false, why:'legacyClosed'};
  const set = {};
  if('note' in patch){
    const note = one(patch.note), by = note ? one(patch.noteBy) : '';   // ล้างเหตุผล = ล้างชื่อด้วย
    /* สองด่านนี้แทนด่าน "ต้องอยู่ใน ENTRY_NOTES" เดิม (11 ธ.ค. 2569 — เจ้าของให้พิมพ์เหตุผลเองได้)
     * · ยาวเกิน — ช่องพิมพ์บนจอจะมี maxlength อยู่แล้ว ด่านนี้กันทางที่เรียกฟังก์ชันตรง
     * · คำสงวน — `note` ทำสองหน้าที่ (ดู `SOURCE_*`) ซ้ำแล้วคอลัมน์แหล่งที่มากับตัวกรอง "กรอกมือ" พังเงียบ
     *   ⚠️ ต้องเทียบผ่านค่าคงที่เท่านั้น — `tests/entry-note.spec.js` แดงถ้าเทียบข้อความดิบ */
    if(note.length > NOTE_MAX) return {ok:false, why:'long'};
    if(note === SOURCE_SHIP_IMPORT || note === SOURCE_DELIVERY) return {ok:false, why:'reserved'};
    /* คำปิดเก่าเป็นคำสงวนของทางหน้าต่าง — เขียนลงไปแล้ววันนั้นติด `legacyClosed` ถาวร ไม่มีที่ไหนปลดได้
     * (หน้าแก้ไขรายการแก้ `note` ไม่ได้) และวิธีแก้วันนั้นหายจาก `buildFixIndex` (Tess #154) · ช่องเลือกยังปิดได้จนใบ 5 */
    if(!viaSelect && note === NOTE_CLEARED) return {ok:false, why:'reserved'};
    if(note && !by && 'noteBy' in patch) return {ok:false, why:'noName'};
    if(by.length > NAME_MAX) return {ok:false, why:'nameLong'};
    // ⚠️ เทียบกับค่าดิบ ไม่ trim ฝั่งค่าเดิม — `' เครื่องเสีย '` ที่ซิงค์มาต้องถูกเขียนเป็นค่าที่ตัดแล้วได้
    //    ไม่งั้นเลือก 'เครื่องเสีย' แล้วไม่บันทึก ช่องเด้งกลับเป็น "(ค่าเดิม)" (ผลตรวจ codex)
    if(note !== cur || ('noteBy' in patch && by !== raw('noteBy'))) Object.assign(set, {note, noteBy: by});
  }
  if('fixNote' in patch){
    const fix = one(patch.fixNote), by = fix ? one(patch.fixBy) : '';   // ล้างวิธีแก้ = ล้างชื่อด้วย
    if(fix.length > FIX_MAX) return {ok:false, why:'fixLong'};
    if(fix && !by) return {ok:false, why:'noName'};
    if(by.length > NAME_MAX) return {ok:false, why:'nameLong'};
    /* ต้องมีเหตุผลปัจจุบัน — ของวันนั้น (หลังใส่ส่วนเหตุผลข้างบน) หรือยกมาจากวันก่อน
     * กันทางเรียกตรง · ยกมาใช้ `buildCarryIndex()` ตัวเดิม โดยตัด record ของวันนี้ออก */
    if(fix && !('note' in set ? set.note : cur.trim())){
      const c = buildCarryIndex(state.records.filter(x=>x!==rec && x.orderId===orderId && x.process===process),
        date)[orderId+'|'+process];
      if(!c || c.note.trim() === NOTE_CLEARED) return {ok:false, why:'noReason'};
    }
    if(fix !== raw('fixNote') || by !== raw('fixBy')) Object.assign(set, {fixNote: fix, fixBy: by});
  }
  if(!Object.keys(set).length) return {ok:true, changed:false, redraw:false};   // ไม่มีอะไรต่างจากเดิม
  const now = new Date().toISOString();
  if(rec){
    /* ⚠️ ห้ามแตะ `deviceName` ตรงนี้ — คอลัมน์ในหน้าแก้ไขรายการชื่อ "เครื่องที่กรอก"
     *    และสิ่งที่คนไปหาคำตอบคือ **ใครคีย์ยอดจำนวนนี้** · การที่อีกคนมาเลือกเหตุผล
     *    ให้แถวนั้นแล้วชื่อเครื่องเปลี่ยนตาม = คำตอบนั้นผิดโดยไม่มีใครรู้
     *
     *    ⚠️ **สามทางที่แก้ record เขียนช่องนี้ไม่เหมือนกัน และยังไม่มีกฎกลาง**
     *      `saveEntryValue()` (คีย์ยอดบนหน้านี้) — **ทับ**
     *      ช่องแก้ยอดในหน้าแก้ไขรายการ — **ไม่ทับ**
     *      `saveEntryNote()` (ที่นี่) — **ไม่ทับ**
     *    อย่าสรุปว่ากฎคือ "ใครพิมพ์ยอดเป็นเจ้าของช่องนี้" — ไม่จริงในโค้ดวันนี้
     *    (ผู้ตรวจ #115 รันยืนยันทั้งสามทาง) · จะตั้งกฎกลางต้องแก้ทั้งสามทางพร้อมกัน
     *    ไม่ใช่แก้ทางเดียวให้ต่างจากที่เหลือ ซึ่งจะยิ่งเพิ่มความไม่ตรงกัน
     *
     *    ตอนสร้างแถวใหม่ข้างล่างยังบันทึกชื่อเครื่องตามเดิม เพราะคนนั้นสร้างแถวจริง
     *    "ใครกรอกเหตุผล/วิธีแก้" เก็บใน `noteBy` `fixBy` แทน (13 ธ.ค. 2569) — ชื่อที่พิมพ์เอง ไม่ใช่ชื่อเครื่อง */
    // ⚠️ ล้างค่าเขียน '' เสมอ ห้าม delete — ฟิลด์ที่หายไป Apps Script คืนค่าเดิมให้ (KEEP_IF_ABSENT)
    Object.assign(rec, set, {updatedAt: now, _dirty: true});
    saveState();
    doSync();
    /* ⚠️ ค่าเดิมที่เป็นค่านอกรายการต้องวาดใหม่ — ตัวเลือก "(ค่าเดิม)" ถูกวาดไว้เฉพาะตอนที่
     *    มันเป็นค่าปัจจุบันของแถว · เปลี่ยนไปค่าอื่นแล้วไม่วาดใหม่ มันจะค้างอยู่ในรายการ
     *    แล้วถ้าคนเลือกย้อนกลับไปหามัน จะได้ข้อความ "เหตุผลนี้ไม่อยู่ในรายการ"
     *    ทั้งที่มันอยู่บนจอตรงหน้า = จอกับพฤติกรรมไม่ตรงกัน ซึ่งเป็นสิ่งที่การประหยัด
     *    การวาดใหม่ต้องไม่สร้างขึ้นมา (ผู้ตรวจ #115 รันเจอ) */
    /* ⚠️ **ป้ายสืบทอดขึ้นกับ "หมายเหตุของวันนี้ว่างหรือไม่" ตัวเดียว**
     *    (ดู `carried` ใน renderEntryTable) · ความว่างนั้นเปลี่ยนเมื่อไหร่ จอต้องวาดใหม่ทันที
     *    ไม่งั้นช่องจะค้างอยู่คนละสถานะกับข้อมูล — ผู้ตรวจ #117 เจอทั้งสองทิศ รอบละทิศ
     *      ว่าง → มีค่า   ช่องค้างเป็นตัวเอียงสีจางพร้อม tooltip ของวันเก่า ทั้งที่เป็นของวันนี้แล้ว
     *                     (ทางนี้คือเส้นทางที่คนใช้จริงมากที่สุด: คีย์ยอดก่อน แล้วค่อยใส่เหตุผล)
     *      มีค่า → ว่าง   ช่องค้างเป็น "— ไม่ระบุ —" ทั้งที่เรื่องของวันก่อนยังไม่ปิด
     *
     *    ⚠️ อย่าเขียนเป็นรายการกรณี แล้วไล่เติมทีละข้อ — สามรอบก่อนทำแบบนั้นแล้วตกทุกรอบ
     *    ตั้งแต่ 11 ธ.ค. 2569 เงื่อนไขคือ **"สถานะสามแบบเปลี่ยน"** (`noteLook()` ว่าง · ปิด · ข้อความ)
     *    ครอบทั้งความว่างข้างบน และคำปิด (ปุ่มปิดเรื่องของช่องพิมพ์ในใบถัดไปขึ้นกับมัน)
     *    ข้อความหนึ่งไปอีกข้อความ ไม่มีอะไรบนตารางเปลี่ยน จึงไม่ต้องวาด
     *    ⚠️ `|| !ENTRY_NOTES.includes(cur)` เป็นของชั่วคราวตราบที่ยังเป็นช่องเลือก (ตัวเลือก "(ค่าเดิม)"
     *       ข้างบน) · ลบพร้อมช่องเลือกในใบถัดไป */
    return {ok:true, changed:true,
      redraw: 'note' in set && (noteLook(cur) !== noteLook(set.note) || !ENTRY_NOTES.includes(cur))};
  } else {
    // ไม่มีรายการ และทุกค่าว่าง = ไม่ถึงตรงนี้ (`set` ว่าง) · ไม่สร้างแถวเปล่า
    /* ⚠️ เจ้าของเลือก 27 ต.ค. 2026 ให้เลือกเหตุผลได้แม้ยังไม่คีย์ยอด แล้ว **บันทึกยอดเป็น 0**
     *    เพราะเหตุผลมักจำเป็นตอน "วันนี้ไม่ได้ผลิต" ซึ่งคือตอนที่ยังไม่มียอด
     *    ผลที่ตามมาและยอมรับไว้: เกิดรายการยอด 0 ขึ้นจริง ซึ่งมีความหมายว่า "วันนี้ผลิต 0"
     *    ไม่ใช่ "ยังไม่ได้คีย์" · โผล่ในหน้าแก้ไขรายการ และนับเป็นการคีย์ของวันนั้น
     *    ยอดสะสมไม่ขยับเพราะบวก 0 · ล้างเหตุผลทีหลังจะเหลือรายการยอด 0 ไว้ ไม่ลบให้ (B1) */
    //    วิธีแก้ในวันที่เหตุผลยกมาก็สร้าง record ยอด 0 แบบเดียวกัน (`note` ว่าง)
    state.records.push(Object.assign({id:uid(), date, orderId, process, qty:0, note:'', noteBy:'', fixNote:'',
      fixBy:'', deviceName:state.deviceName, createdAt:now, updatedAt:now, voided:false, _dirty:true}, set));
  }
  saveState();
  doSync();
  return {ok:true, changed:true, redraw:true};   // แถวใหม่โผล่บนตาราง ช่อง "ยอดวันนี้" เปลี่ยนจากว่างเป็น 0
}

/* ---------- หน้าต่างเหตุผล + ลงชื่อ + วิธีแก้รายวัน (13 ธ.ค. 2569 · ใบ 2/5 ส่วนกรอก) ----------
 * HTML คงที่ `#noteDlg` นอก `<main>` — ตารางถูกเขียนทับทุกรอบซิงค์ อยู่ในนั้นแล้วหายกลางที่พิมพ์ (เกณฑ์ข้อ 9)
 * ยังไม่มีทางเปิดจากตาราง (ใบ 5 ต่อปุ่มในเซลล์) · ⚠️ ถือ `oid proc date` ของตอนเปิด ห้ามอ่าน `currentProcess`
 * หรือ `#entryDate` ตอนบันทึก · สถานะอยู่ใน `noteDlgAt` ไม่ลง `state` (E1) · ชื่อตัวแปรห้ามซ้ำ id ของอิลิเมนต์ */
let noteDlgAt = null;
const ndEl = id => document.getElementById(id), ndDm = d => d.slice(8,10)+'/'+d.slice(5,7);
const ndVals = () => ({note: ndEl('ndNote').value, noteBy: ndEl('ndNoteBy').value, fixNote: ndEl('ndFix').value, fixBy: ndEl('ndFixBy').value});
function ndSetFoot(text, bad){ ndEl('ndFoot').textContent = text; ndEl('ndFoot').classList.toggle('bad', !!bad); }
function openNoteDlg(oid, proc = currentProcess, date = ndEl('entryDate').value || todayISO()){
  const o = state.orders.find(x=>x.id===oid), recs = state.records.filter(r=>r.orderId===oid && r.process===proc);
  if(!o || proc === 'shipping') return;   // แถวส่งของไม่มีเหตุผล (ด่านเดียวกับตัวบันทึก)
  const rec = recs.find(r=>r.date===date), live = rec && !rec.voided ? rec : null;
  const s = f => String(live && live[f]!=null ? live[f] : '').trim(), by = v => v ? 'บันทึกไว้โดย '+v : 'ไม่ได้ลงชื่อไว้';
  const legacy = s('note') === NOTE_CLEARED, own = legacy ? '' : s('note'), ro = !!(rec && rec.voided) || legacy;
  const c = legacy ? null : buildCarryIndex(recs.filter(r=>r.date!==date), date)[oid+'|'+proc];   // ยกมาโดยไม่นับวันนั้น: แถบยกมา + บรรทัดส้มตอนล้าง
  const prev = c && c.note.trim() !== NOTE_CLEARED ? c : null, carry = own ? null : prev;   // ค่า String() ทุกตัวลง textContent เท่านั้น (G3)
  ndEl('ndTitle').textContent = `${o.poNo} · ${o.pn}`;
  ndEl('ndSub').textContent = `${PROCESS_LABELS[proc] || proc} · วันที่ ${ndDm(date)}/${+date.slice(0,4)+543} · ประวัติถึงวันที่นี้`;   // พ.ศ. ตามข้อความของ Mira
  ndEl('ndVoided').hidden = !(rec && rec.voided); ndEl('ndOld').hidden = !legacy; ndEl('ndCarry').hidden = !carry;
  ndEl('ndCarry').textContent = carry ? `↩ ยกมาตั้งแต่ ${ndDm(carry.date)} · ${carry.note.trim()} · ` + (String((recs.find(r=>
    !r.voided && r.date===carry.date) || {}).noteBy || '').trim() || 'ไม่ได้ลงชื่อไว้') : '';
  ndEl('ndNoteLbl').textContent = `เหตุผลของวันที่ ${ndDm(date)}`; ndEl('ndFixLbl').textContent = `วิธีแก้ไขของวันที่ ${ndDm(date)}`;
  ndEl('ndNote').placeholder = carry ? 'พิมพ์ถ้าจะเปลี่ยนเหตุผล' : 'พิมพ์เหตุผล';
  ndEl('ndNote').value = own; ndEl('ndFix').value = s('fixNote');
  ndEl('ndNoteBy').value = ndEl('ndFixBy').value = '';   // 🚨 ช่องชื่อว่างทุกครั้ง ไม่เติมให้เอง (เจ้าของสั่ง 13 ธ.ค. 2569)
  ndEl('ndNoteMeta').textContent = own ? by(s('noteBy')) : ''; ndEl('ndFixMeta').textContent = s('fixNote') ? by(s('fixBy')) : '';
  // ส่วนวิธีแก้โผล่เมื่อมีเหตุผลที่บันทึกแล้ว (ข้อ 19 59) · หรือวันนั้นมีวิธีแก้ค้างทั้งที่ไม่มีเหตุผลแล้ว — ให้ล้างได้
  const fixSec = !ro && !!(own || carry || s('fixNote'));
  ndEl('ndFixSec').hidden = !fixSec;
  ['ndNote','ndNoteBy','ndFix','ndFixBy','ndSave'].forEach(id=>{ ndEl(id).disabled = ro; ndEl(id).classList.remove('bad'); });
  ndEl('ndNoteMsg').hidden = ndEl('ndFixMsg').hidden = true;
  ndEl('ndSave').textContent = 'บันทึก'; ndEl('ndConflict').hidden = true; ndCount('ndNote'); ndCount('ndFix');
  // ประวัติ (ใบ 3) แถวเทาท้ายรายการ = คำปิดเก่า · 🚨 ที่เดียวในหน้าต่างที่ใช้ innerHTML ค่าจากผู้ใช้ทุกตัวผ่าน escapeHtml (G3 · มีเทส)
  const h = noteHistoryOf(oid, proc, date), hl = (k, t, b, cls = '', pre = '') => t ? `<div class="nd-hl${cls}"><span>${k}</span>`
    + `<span>${pre}${escapeHtml(t)}</span><span class="by${b ? '' : ' none'}">${b ? escapeHtml(b) : 'ไม่ได้ลงชื่อไว้'}</span></div>` : '';
  ndEl('ndList').innerHTML = (h.days.map(d=>`<li><span>${escapeHtml(ndDm(d.date))}</span><div>${hl('เหตุผล', d.note, d.noteBy, '',
    carry && d.date === carry.date ? '↩ ' : '')}${hl('วิธีแก้', d.fixNote, d.fixBy, ' fix')}</div></li>`).join('')
    + (h.clearedDate && h.clearedDate < date ? `<li><span>${escapeHtml(ndDm(h.clearedDate))}</span><div class="nd-hl"><span>ปิดแล้ว</span>`
    + '<span class="none">ข้อมูลเก่า — ก่อนหน้านี้ไม่แสดง</span></div></li>' : '')) || '<li class="none">ยังไม่มีวันก่อนหน้า</li>';
  ndEl('ndList').scrollTop = 0; ndEl('ndHistN').textContent = h.days.length ? h.days.length+' วัน' : '';
  ndEl('ndAfter').hidden = !h.after; ndEl('ndAfter').textContent = `หลังวันที่ ${ndDm(date)} มีบันทึกอีก ${h.after} วัน — เปลี่ยนวันที่ที่หน้าคีย์ยอดถ้าจะดู`;
  const foot = ro ? '' : `บันทึกแล้วเขียนทับของวันที่ ${ndDm(date)}`, i = lastRenderedOrderIds.indexOf(oid);
  ndSetFoot(foot);
  noteDlgAt = {oid, proc, date, fixSec, foot, ro, prev, init: ndVals(), escArmed: false, after: i > -1 ? lastRenderedOrderIds.slice(i+1) : [],
    seen: !!noteInputOf(oid) && noteGap(noteInputOf(oid)).seen};
  noteDlgAt.snap = ndSnap(noteDlgAt);
  ndEl('noteDlg').classList.add('show');
  document.querySelector('main').inert = true;   // กันคลิกและ Tab หลุดเข้าตารางข้างหลัง
  // เคอร์เซอร์ (§11): อ่านอย่างเดียว → ปุ่มปิด · มีเหตุผลปัจจุบัน → วิธีแก้ · ยังไม่มี → เหตุผล
  ndEl(ro ? 'ndClose' : own || carry ? 'ndFix' : 'ndNote').focus();
}
/** ประวัติของเรื่อง — คิดตอนเปิดหน้าต่างเท่านั้น (ข้อ 51) · ใบ×ขั้นเดียวกัน ไม่ยกเลิก หลังคำปิดเก่าล่าสุด ≤ date ก่อน date ใหม่สุดก่อน
 *  `after` = จำนวนวันหลัง date ที่มีบันทึก (ดูวันในอดีตแล้วไม่หลงว่าจบแค่นั้น · Mira §6 ข้อ 9) */
function noteHistoryOf(orderId, process, date){
  const t = v => String(v==null?'':v).trim();
  const recs = state.records.filter(r=>!r.voided && r.orderId===orderId && r.process===process)
    .map(r=>({date: t(r.date), note: t(r.note), noteBy: t(r.noteBy), fixNote: t(r.fixNote), fixBy: t(r.fixBy)}));
  const clearedDate = recs.reduce((m, r)=>r.note === NOTE_CLEARED && r.date <= date && r.date > m ? r.date : m, '');
  return {clearedDate, days: recs.filter(r=>r.date > clearedDate && r.date < date && (r.note || r.fixNote))
    .sort((a, b)=>a.date < b.date ? 1 : a.date > b.date ? -1 : 0),
    after: new Set(recs.filter(r=>r.date > date && (r.note || r.fixNote)).map(r=>r.date)).size};
}
const ndCount = id => { const el = ndEl(id), n = el.value.length, c = ndEl(id+'Cnt');   // ตัวนับ เช่น 92/100 ขึ้นตั้งแต่ 80% (Mira)
  c.textContent = n >= el.maxLength * .8 ? n+'/'+el.maxLength : ''; c.classList.toggle('full', n >= el.maxLength); };
/** ข้อความใต้ช่อง — ย้ายไปอยู่ใต้ช่องที่ผิดเสมอ (ขาดชื่อ = ใต้ช่องชื่อ ไม่ใช่ใต้ช่องข้อความ · Tess ข) · warn = ส้ม */
function ndMsg(f, text, warn){
  const m = ndEl(f.startsWith('ndFix') ? 'ndFixMsg' : 'ndNoteMsg');
  ndEl(f).parentNode.appendChild(m); m.textContent = text; m.hidden = !text; m.classList.toggle('warn', !!warn);
}
/** ยกเลิก/คำปิดเกิดระหว่างเปิด: แถบบนสุด ล็อกปุ่ม ไม่ล้างคำ · `foot` เปลี่ยนด้วย ไม่งั้นพิมพ์หลัง Esc กลับเป็น "บันทึกแล้วเขียนทับ…" (Tess ค)
 *  ปุ่มที่โฟกัสอยู่ถูก disable → โฟกัสตก BODY นอกหน้าต่าง Esc/Tab หลุด → ย้ายไปปุ่มปิดก่อน (Tess #156) */
function ndLock(bar, move){
  const sv = ndEl('ndSave');
  if(move || document.activeElement === sv) ndEl('ndClose').focus({preventScroll:true});
  ndEl(bar).hidden = false; sv.disabled = true; ndSetFoot(noteDlgAt.foot = 'ยังไม่ได้บันทึก', true);
}
const ndClr = at => 'ล้างเหตุผลของวันนี้ · ' + (at.prev ? `↩ “${at.prev.note.trim()}” จาก ${ndDm(at.prev.date)} จะกลับมาแสดง` : 'แถวนี้จะไม่มีเหตุผล')
  + (at.snap.fixNote ? ' · วิธีแก้ของวันนี้ยังอยู่' : '');   // บรรทัดส้มตอนล้าง — คิดจากค่าที่บันทึกอยู่ตอนนี้ (`snap` รอบซิงค์เลื่อนให้) ไม่ใช่ตอนเปิด (Tess #161)
const ndSnap = at => { const r = state.records.find(x=>x.orderId===at.oid && x.process===at.proc && x.date===at.date) || {},
  t = v => String(v==null?'':v).trim(); return {note: t(r.note), noteBy: t(r.noteBy), fixNote: t(r.fixNote), fixBy: t(r.fixBy), voided: !!r.voided}; };
/** ชนกันระหว่างเครื่อง (ข้อ 10 61) — เรียกท้าย `renderEntryTable()` · เทียบ **ค่าฟิลด์** กับ `snap` ไม่ใช่ `updatedAt` (ขยับทุกครั้งที่คีย์ยอด = เตือนหลอก)
 *  ช่องข้อความที่ยังไม่ได้พิมพ์ → เติมค่าใหม่ + เลื่อน `init` · พิมพ์ค้าง → คงไว้ ปุ่มเป็น "บันทึกทับ" · ไม่แตะช่องชื่อเด็ดขาด */
function noteDlgSync(){
  const at = noteDlgAt, now = at && !at.ro && ndSnap(at);
  if(!now || JSON.stringify(now) === JSON.stringify(at.snap)) return;
  const was = at.snap, said = [], kept = [], cf = ndEl('ndConflict');
  at.snap = now;
  if(now.voided || now.note === NOTE_CLEARED) return ndLock(now.voided ? 'ndVoided' : 'ndOld');   // ตัวบันทึกปฏิเสธซ้ำอีกชั้น
  [['note', 'noteBy', 'ndNote', 'เหตุผล'], ['fixNote', 'fixBy', 'ndFix', 'วิธีแก้']].forEach(([f, b, id, w])=>{
    if(now[f] === was[f] && now[b] === was[b]) return;
    said.push(now[f] ? `เครื่องอื่นเพิ่งบันทึก${w}ของวันนี้: “${now[f]}” · ${now[b] || 'ไม่ได้ลงชื่อไว้'}` : `เครื่องอื่นเพิ่งล้าง${w}ของวันนี้`);
    if(ndEl(id).value !== at.init[f]) kept.push(id); else { ndEl(id).value = at.init[f] = now[f]; ndCount(id); }
    ndEl(id+'Meta').textContent = now[f] ? (now[b] ? 'บันทึกไว้โดย '+now[b] : 'ไม่ได้ลงชื่อไว้') : '';
  });
  cf.textContent = said.join(' · ') + (kept.length ? ' — ที่คุณพิมพ์ยังอยู่ กด “บันทึกทับ” ถ้าจะใช้ของคุณแทน' : '');   // textContent (G3)
  cf.hidden = !said.length; if(kept.length) ndEl('ndSave').textContent = 'บันทึกทับ';
  at.fixSec = at.fixSec || !!(now.note || now.fixNote); ndEl('ndFixSec').hidden = !at.fixSec;   // กฎเดียวกับตอนเปิด · เปิดเพิ่มได้ ไม่ซ่อนของที่อาจพิมพ์ค้าง (Tess #161)
}
function closeNoteDlg(){   // ถอด inert ก่อนคืนโฟกัส — ของใน inert รับโฟกัสไม่ได้
  const at = noteDlgAt;
  if(at){ noteDlgAt = null; ndEl('noteDlg').classList.remove('show'); document.querySelector('main').inert = false; ndBack(at); }
}
/** คืนโฟกัสให้ช่องของแถวเดิม (หาใหม่ — ตารางอาจถูกวาดใหม่) · แถวหายแล้วถอยไปแถวถัดไป แล้ว `#entryDate` · ห้ามตก BODY */
function ndBack(at){
  const id = [at.oid].concat(at.after).find(x=>noteInputOf(x)), el = id != null ? noteInputOf(id) : ndEl('entryDate');
  el.focus({preventScroll:true});
  const g = id != null && at.seen && noteGap(el);   // อยู่ในจอตอนเปิดแต่ถูกดันออก → เลื่อนตาม (เกณฑ์เดียวกับตาราง)
  if(g && g.d) g.sc.scrollBy(0, g.d);
}
/** ปุ่มบันทึกปุ่มเดียว — ส่งเฉพาะส่วนที่เปลี่ยน · พิมพ์ชื่อลงช่องของส่วนไหน = ส่วนนั้นเปลี่ยน (แก้ชื่อที่ลงผิด)
 *  ⚠️ ส่วนเหตุผลต้องส่ง `noteBy` ทุกครั้ง — ตัวบันทึกแยกทางหน้าต่างจากช่องเลือกด้วยรูปของ patch (Tess #154) */
function saveNoteDlg(){
  const at = noteDlgAt, v = ndVals(), one = x => x.trim();
  if(!at || ndEl('ndSave').disabled) return;
  const rc = v.note !== at.init.note || !!one(v.noteBy), fc = at.fixSec && (v.fixNote !== at.init.fixNote || !!one(v.fixBy));
  if(!rc && !fc){ closeNoteDlg(); return; }   // ไม่มีอะไรเปลี่ยน = ไม่สร้าง record
  // ใส่ชื่อแต่ข้อความว่าง และไม่ได้ตั้งใจล้างของเดิม → ตัวบันทึกจะคืน "ไม่มีอะไรเปลี่ยน" แล้วหน้าต่างปิดเงียบ ต้องบอกก่อน (Tess #156)
  const blank = (t, b, i) => !one(t) && !!one(b) && !one(i);
  const res = rc && blank(v.note, v.noteBy, at.init.note) ? {why:'noText', f:'ndNoteBy'} : fc && blank(v.fixNote, v.fixBy, at.init.fixNote)
    ? {why:'noText', f:'ndFixBy'} : saveEntryNote(at.oid, at.proc, at.date, Object.assign({}, rc && {note: v.note, noteBy: v.noteBy}, fc && {fixNote: v.fixNote, fixBy: v.fixBy}));
  ['ndNote','ndNoteBy','ndFix','ndFixBy'].forEach(id=>ndEl(id).classList.remove('bad'));
  ndEl('ndNoteMsg').hidden = ndEl('ndFixMsg').hidden = true;
  if(res.ok){ closeNoteDlg(); if(res.changed){ renderEntryTable(); renderRecordEditor(); renderSyncBadge(); ndBack(at); } return; }
  // ถูกปฏิเสธ: ข้อความในหน้าต่าง ไม่ปิด คำที่พิมพ์อยู่ครบ เคอร์เซอร์ไปช่องที่ผิด · ยกเลิก/ปิดจากเครื่องอื่นระหว่างเปิด → ล็อกปุ่ม
  const f = {long:'ndNote', reserved:'ndNote', fixLong:'ndFix', noReason:'ndFix', noName: rc && one(v.note) && !one(v.noteBy) ? 'ndNoteBy' : 'ndFixBy',
    nameLong: rc && one(v.noteBy).length > NAME_MAX ? 'ndNoteBy' : 'ndFixBy', voided:'ndVoided', legacyClosed:'ndOld'}[res.why] || res.f || 'ndNote';
  if(f === 'ndVoided' || f === 'ndOld') return ndLock(f, true);
  ndMsg(f, noteMsgText(res, one(v.note), f.startsWith('ndFix'))); ndEl(f).classList.add('bad'); ndEl(f).focus();
  at.blank = res.why === 'noText' ? f.slice(0, -2) : '';   // noText ชี้ช่องชื่อ แต่แก้ได้ด้วยการพิมพ์ข้อความ (ดูตัวจับ input)
  ndSetFoot('ยังไม่ได้บันทึก', true);
}
ndEl('noteDlg').addEventListener('keydown', e=>{
  const at = noteDlgAt, v = ndVals();
  if(!at) return;
  if(e.key === 'Escape'){   // พิมพ์ค้าง: ครั้งแรกเตือน ครั้งที่สองปิดโดยไม่บันทึก (ข้อ 58)
    e.preventDefault();
    if(at.escArmed || Object.keys(v).every(k=>v[k] === at.init[k])) return closeNoteDlg();
    at.escArmed = true; ndSetFoot('ที่พิมพ์ไว้ยังไม่ได้บันทึก — กด Esc อีกครั้งเพื่อปิด', true);
  } else if(e.key === 'Enter' && !e.isComposing && e.keyCode !== 229 && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)){
    e.preventDefault(); saveNoteDlg();   // Enter ในช่องไหนก็ได้ = บันทึก · ระหว่าง IME ยังไม่ยืนยันตัวอักษรไม่นับ (ข้อ 57)
  } else if(e.key === 'Tab'){   // วน Tab อยู่ในหน้าต่าง
    const f = [...ndEl('noteDlg').querySelectorAll('input,textarea,button,[tabindex]')].filter(x=>!x.disabled && x.offsetParent);
    const i = f.indexOf(document.activeElement);
    if(e.shiftKey ? i <= 0 : i === f.length - 1){ e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
  }
});
ndEl('noteDlg').addEventListener('input', e=>{
  // วิธีแก้ขึ้นบรรทัดไม่ได้ — ข้อความที่วางหลายบรรทัดถูกต่อเป็นบรรทัดเดียว (ช่องบรรทัดเดียวเบราว์เซอร์ทำให้เอง)
  if(/\n/.test(e.target.value)) e.target.value = e.target.value.replace(/\s*\r?\n\s*/g, ' ');
  if(e.target.classList.contains('bad')){ e.target.classList.remove('bad'); ndEl(e.target.id.startsWith('ndFix') ? 'ndFixMsg' : 'ndNoteMsg').hidden = true; }   // ล้างคำเตือนด้วย (Tess #156)
  const at = noteDlgAt, id = e.target.id;
  if(at && at.escArmed){ at.escArmed = false; ndSetFoot(at.foot, ndEl('ndSave').disabled); }   // พิมพ์ต่อ = นับ Esc ใหม่ · ปุ่มล็อก = คำตอนล็อก (Tess ค)
  if(at && (id === 'ndNote' || id === 'ndFix')){   // ตัวนับ · บรรทัดส้มเมื่อลบของที่บันทึกไว้จนว่าง (ข้อ 36) — ล้างได้ ไม่ต้องใส่ชื่อ
    const k = id === 'ndNote' ? 'note' : 'fixNote', m = ndEl(id+'Msg');
    if(at.blank === id){ at.blank = ''; ndEl(id+'By').classList.remove('bad'); m.hidden = true; }   // พิมพ์ข้อความตามคำเตือน noText → ล้างคำเตือนที่ช่องชื่อ (Tess #161)
    const hint = e.target.value.trim() || !at.snap[k] ? '' : k === 'note' ? ndClr(at) : 'ล้างวิธีแก้ของวันนี้ · เหตุผลไม่เปลี่ยน';
    ndCount(id); if(hint || m.classList.contains('warn')) ndMsg(id, hint, true);
  }
});
ndEl('noteDlg').addEventListener('paste', e=>{   // วางยาวเกิน: ตัดแล้วบอก (maxlength ตัดเงียบ) · ขึ้นบรรทัดเป็นช่องว่างก่อนนับ · ช่องชื่อตัดเงียบ (Mira §7)
  const el = e.target;
  if(el.id !== 'ndNote' && el.id !== 'ndFix') return;
  const t = (e.clipboardData.getData('text') || '').replace(/\s*\r?\n\s*/g, ' '), a = el.selectionStart, z = el.selectionEnd;
  const all = el.value.length - (z - a) + t.length, max = el.maxLength;
  e.preventDefault(); el.setRangeText(t.slice(0, Math.max(0, t.length - (all - max))), a, z, 'end');
  el.dispatchEvent(new Event('input', {bubbles: true}));
  if(all > max) ndMsg(el.id, `ยาวเกิน ตัดเหลือ ${max} ตัว (วางมา ${all} ตัว) — ยังแก้ได้ก่อนบันทึก`, true);
});
// คลิกพื้นหลังไม่ปิด และไม่ดึงโฟกัสออกจากช่องที่พิมพ์อยู่ (ข้อ 7)
ndEl('noteDlg').addEventListener('mousedown', e=>{ if(e.target.id === 'noteDlg') e.preventDefault(); });
ndEl('ndClose').addEventListener('click', closeNoteDlg);
ndEl('ndSave').addEventListener('click', saveNoteDlg);
ndEl('ndVoided').textContent = noteMsgText({why:'voided'}); ndEl('ndOld').textContent = noteMsgText({why:'legacyClosed'});   // ฉบับเดียว ห้ามเขียนซ้ำใน HTML

/* ---------- Render: ยอดคงคลัง FG ---------- */

const fgUnit = () => document.getElementById('fgUnit').value;
const fgQuery = () => document.getElementById('fgSearch').value.trim().toLowerCase();

/** ช่องส่วนต่างจาก Delta — เตือนอย่างเดียว ไม่บล็อกอะไรทั้งสิ้น (เจ้าของสั่ง)
 *  ใบส่งของใช้เลขของ Delta อยู่แล้ว หน้านี้มีไว้ตอบตอน Delta ถามว่าทำไมไม่ตรง */
function fgDiffCell(g){
  // ส่งครบทุกใบแล้ว = ไม่มีอะไรต้องเทียบ · ข้อความต้องไม่ชวนให้รอไฟล์ที่ Delta ไม่มีเหตุต้องส่งมา
  if(!g.deltaHave) return `<span class="hint">${g.noDelta
    ? 'ยังไม่มียอดของ Delta' : 'ส่งครบแล้ว ไม่มีอะไรต้องเทียบ'}</span>`;

  // ⚠️ เทียบได้ไม่ครบทุกใบ ห้ามขึ้นเขียวว่า "ตรงกัน" เฉย ๆ
  //    คนกวาดตาผ่านจะอ่านว่าทุกอย่างเรียบร้อย ทั้งที่ยังมีใบที่ไม่รู้ว่าตรงหรือเปล่า
  //    และคอลัมน์ซ้ายมือโชว์ยอดทั้งกลุ่มซึ่งไม่ใช่เลขที่เอามาเทียบ ยิ่งชวนเข้าใจผิด
  const partial = g.noDelta > 0;
  // ตัวหารคือ "ใบที่ต้องเทียบ" ไม่ใช่ทุกใบในกลุ่ม — ใบที่ส่งครบแล้วไม่มีอะไรให้เทียบ (ดู noDelta)
  const cover = `เทียบได้ ${numFmt(g.deltaHave)}/${numFmt(g.deltaHave + g.noDelta)} ใบ`;
  const tip = `เทียบ ${numFmt(g.ourWipCmp)} (เฉพาะใบที่ Delta มีข้อมูล) กับ ${numFmt(g.deltaWip)} ของ Delta`;

  if(g.diff === 0){
    return partial
      ? `<span class="badge amber" title="${tip}">ตรงเท่าที่เทียบได้ · ${cover}</span>`
      : `<span class="badge green" title="${tip}">ตรงกันทุกใบ</span>`;
  }
  return `<span class="badge red" title="${tip}">${g.diff > 0 ? '+' : ''}${numFmt(g.diff)}</span>`
       + (partial ? ` <span class="hint">${cover}</span>` : '');
}

/* กลุ่มที่กางรายการ PO ออกมาอยู่ — ของเครื่องใครเครื่องมัน ไม่เก็บลง state (E1–E4 · กฎเดียวกับ dayProcess)
 *
 * 🚨 ต้องจำข้ามการวาดใหม่ — renderAll() วาดหน้านี้ใหม่ทุกครั้งที่รอบซิงค์ดึงแถวลงมาได้
 *    (`if(pulledCount > 0 || processesChanged)`) คือทุกครั้งที่เครื่องอื่นคีย์ยอด ไม่ใช่ทุก 20 วิเสมอ
 *    ไม่จำแล้วแถวที่คนเพิ่งกางจะหุบเองกลางที่กำลังอ่าน แบบเดียวกับกล่องคำอธิบายของหน้ายอดค้างรายวัน (G2)
 * กุญแจคือ `pn|unit` ตัวเดียวกับที่ fgRows() ใช้จัดกลุ่ม · ค่าคือ "กล่องการเคลื่อนไหวเปิดอยู่ไหม" */
const fgOpen = new Map();
function fgKey(pn, unit){ return pn + '|' + unit; }

function renderFg(){
  fillSelect('fgUnit', uniqueSorted(activeOrders().map(o=>o.subName)));
  const unit = fgUnit(), q = fgQuery();
  const hideZero = document.getElementById('fgHideZero').checked;

  /* 🚨 สองบล็อกนี้ต้องอ่าน DOM **ก่อน** สร้าง html ข้างล่าง — ของที่กางอยู่ถูกเขียนลงไปในนั้นแล้ว
        (เขียนไว้ใกล้ ๆ จุดเขียนทับตอนแรก แล้วกล่องการเคลื่อนไหวหุบทุกครั้ง เทสจับได้) */
  /* จำของที่โฟกัสอยู่ไว้คืนให้ที่ท้ายฟังก์ชัน — ตารางนี้ถูกวาดใหม่ทุกรอบซิงค์ถ้าเปิดแท็บนี้ค้างไว้
     ไม่คืนแล้วคนที่ไล่ด้วยแป้นพิมพ์ตกไป BODY กลางคัน ต้อง Tab จากต้นหน้าใหม่ (G2)
     🚨 ต้องครบทั้งสามชิ้นที่กดได้ในตารางนี้ ไม่ใช่แค่ปุ่ม P/N — ปุ่ม ✎ แก้ กับหัวกล่องการเคลื่อนไหว
        อยู่ในแถวที่กาง ซึ่งอยู่ในตารางเดียวกัน จึงถูกเขียนทับพร้อมกัน
        (ของเดิมปุ่ม ✎ แก้ อยู่ในการ์ดที่ renderAll() ไม่เคยวาดใหม่ โฟกัสจึงรอด · ผู้ตรวจ #142) */
  const focused = fgFocusOf(document.activeElement);
  /* สถานะของกล่องการเคลื่อนไหวอ่านจาก DOM ไม่พึ่ง event `toggle` ของ <details>
     ซึ่งเบราว์เซอร์ยิงเป็น task แยก จึงมาทีหลังการวาดใหม่ที่เกิดติด ๆ กันได้ */
  document.querySelectorAll('#fgTable tr.fg-sub').forEach(sub=>{
    const k = fgKey(sub.dataset.pn, sub.dataset.unit);
    const d = sub.querySelector('details.fg-moves');
    if(d && fgOpen.has(k)) fgOpen.set(k, d.open);
  });

  const all = fgRows();
  let rows = all;
  if(unit) rows = rows.filter(g=> g.unit === unit);
  if(q) rows = rows.filter(g=> g.pn.toLowerCase().includes(q));
  if(hideZero) rows = rows.filter(g=> g.fg !== 0);

  const html = rows.map(g=>{
    // ยอดติดลบเตือนได้ แต่ห้ามบล็อก — ของจริงมีคีย์ย้อนหลัง (แบบเดียวกับ Bin Card v2)
    const neg = g.fg < 0
      ? ' <span class="badge red" title="ส่งออกมากกว่าที่ผ่าน Inspection — น่าจะคีย์ย้อนหลังหรือคีย์ผิดลำดับ">⚠ ติดลบ</span>'
      : '';
    const open = fgOpen.has(fgKey(g.pn, g.unit));
    return `<tr class="fg-row${open ? ' open' : ''}" data-pn="${escapeHtml(g.pn)}" data-unit="${escapeHtml(g.unit)}" style="cursor:pointer">
      <td class="left"><button type="button" class="fg-pn" aria-expanded="${open}"><span class="fg-caret" aria-hidden="true">▶</span>${escapeHtml(g.pn)}</button></td>
      <td class="left">${escapeHtml(g.unit)}</td>
      <td>${numFmt(g.inQty)}</td>
      <td>${numFmt(g.outQty)}</td>
      <td><b>${numFmt(g.fg)}</b>${neg}</td>
      <td>${numFmt(g.ourWip)}</td>
      <td>${g.deltaHave ? numFmt(g.deltaWip) : '—'}</td>
      <td>${fgDiffCell(g)}</td>
    </tr>` + fgSubRow(g, open);
  }).join('');

  document.getElementById('fgTable').innerHTML =
    `<thead><tr><th>P/N</th><th style="width:110px">Sub-Name</th>
      <th style="width:100px">รับเข้า</th><th style="width:100px">ส่งออก</th>
      <th style="width:110px">FG คงเหลือ</th>
      <th style="width:110px">ค้างส่ง (เรา)</th><th style="width:110px">ค้างส่ง (Delta)</th>
      <th style="width:150px">ต่าง</th></tr></thead>
     <tbody>${html || emptyRow(8, q ? `ไม่พบ P/N ที่ตรงกับ "${escapeHtml(q)}"` : 'ยังไม่มีข้อมูล')}</tbody>`;

  const totalFg = all.reduce((n,g)=> n + g.fg, 0);
  const mismatch = all.filter(g=> g.deltaHave && g.diff !== 0).length;
  const curWeek = currentDeltaWeek();
  document.getElementById('fgSummary').innerHTML =
    `${numFmt(all.length)} กลุ่ม · <b>FG รวมทั้งหมด ${numFmt(totalFg)} ชิ้น</b>` +
    (rows.length !== all.length ? ` · แสดงอยู่ ${numFmt(rows.length)} กลุ่ม` : '') +
    (mismatch ? ` · <b style="color:var(--warn)">${numFmt(mismatch)} กลุ่มยอดค้างไม่ตรงกับ Delta</b>` : '') +
    /* 🚨 เลขของ Delta ทั้งหน้านี้ถูกกั้นด้วยงวด — ไม่บอกว่ายึดงวดไหน คนที่เจอคอลัมน์
       "ค้างส่ง (Delta)" ว่างทั้งคอลัมน์จะไม่มีทางรู้ว่าเกิดจากนำเข้าไฟล์ผิดงวด */
    (curWeek ? ` · ยึดยอด Delta จากไฟล์งวด <b>wk${escapeHtml(curWeek)}</b>` : '') +
    ` · กดที่แถวเพื่อดูใบสั่งของ P/N นั้น`;

  document.querySelectorAll('#fgTable tr.fg-row').forEach(tr=>{
    tr.addEventListener('click', ev=>{
      /* 🚨 ลากเลือกตัวเลขบนแถวต้องไม่พลิกแถว — เบราว์เซอร์ยิง `click` ให้การลากด้วย
         หน้านี้คือหน้าที่คนก๊อปเลขไปเทียบกับไฟล์ Call In ของ Delta ทีละบรรทัด
         ลากคลุมเลขแล้วแถวที่กางอยู่หุบทิ้งทันที (ผู้ตรวจ #142 รอบ 11 รันวัด)
         ⚠️ เป็นของใหม่จากใบนี้ — ตัวจับเดิมเรียก `renderFgCard()` ซึ่งกดซ้ำได้ไม่เปลี่ยนอะไร
            ตัวนี้สลับกาง/พับ จึงเสียของที่คนกางไว้
         ⚠️ ไม่ย้ายตัวจับไปที่ปุ่ม `.fg-pn` อย่างเดียว เพราะ `#fgSummary` เขียนชวนว่า "กดที่แถว"
         🚨 `ev.detail` ต้องมาก่อน — `ev.detail === 0` คือคลิกที่เกิดจาก **แป้นพิมพ์**
            (Enter/Space บนปุ่ม) ซึ่งไม่เกี่ยวกับการลากเมาส์เลย · ไม่เช็กแล้วใครที่กด Ctrl+A ไว้
            จะกด Enter กางแถวไม่ได้จนกว่าจะคลิกที่อื่น (G2 · ผู้ตรวจ #142 รอบ 12 รันวัด) */
      if(ev.detail && !document.getSelection().isCollapsed) return;
      fgToggle(tr.dataset.pn, tr.dataset.unit);
    });
  });
  document.querySelectorAll('#fgTable tr.fg-sub').forEach(sub=>{ if(!sub.hidden) fgBindSub(sub); });

  if(focused) fgRefocus(focused);
}

/** สิ่งที่โฟกัสอยู่ในตาราง FG — คืนค่าที่พาหาตัวมันกลับมาได้หลังวาดใหม่ หรือ null
 *  ⚠️ ต้องจำว่าเป็นชิ้นไหน ไม่ใช่จำแค่ว่าอยู่กลุ่มไหน — คืนให้ผิดชิ้นก็ยังเหวี่ยงคนที่ไล่ด้วยแป้นพิมพ์
 *  `.fg-dw-edit` ระบุด้วย `data-dw` เพราะกลุ่มหนึ่งมีได้หลายใบ · หัวกล่องการเคลื่อนไหวมีแถวละอัน */
function fgFocusOf(el){
  if(!el || !el.closest) return null;
  const row = el.closest('tr.fg-row, tr.fg-sub');
  if(!row || !row.closest('#fgTable')) return null;   // <details> ที่อื่นของแอปต้องไม่เข้ามา
  const at = el.classList.contains('fg-pn') ? 'pn'
    : el.classList.contains('fg-dw-edit') ? 'dw'
    : el.tagName === 'SUMMARY' ? 'moves' : null;
  return at ? {pn: row.dataset.pn, unit: row.dataset.unit, at, dw: el.dataset.dw || ''} : null;
}

/** คืนโฟกัสให้ชิ้นเดิมหลังวาดใหม่ — หาไม่เจอให้ถอยไปที่ปุ่ม P/N ของกลุ่มนั้น
 *  ปุ่ม ✎ แก้ หายได้จริงเมื่อ Delta ตัดใบนั้นออกจากไฟล์งวดใหม่ (deltaWipOf คืนเฉพาะงวดล่าสุด) */
function fgRefocus(f){
  const find = cls => Array.from(document.querySelectorAll('#fgTable tr.' + cls))
    .find(tr=> tr.dataset.pn === f.pn && tr.dataset.unit === f.unit) || null;
  const row = find('fg-row'), sub = find('fg-sub');
  let el = null;
  /* หาปุ่มด้วยการไล่ `dataset` ไม่ใช่ attribute selector — ค่านี้ซิงค์มาได้
     ใส่ลง selector ตรง ๆ แล้วพังตอนมีอักขระพิเศษ (หลักเดียวกับ G3) */
  if(f.at === 'dw' && sub) el = Array.from(sub.querySelectorAll('.fg-dw-edit')).find(b=> b.dataset.dw === f.dw) || null;
  else if(f.at === 'moves' && sub) el = sub.querySelector('details.fg-moves > summary');
  if(!el && row) el = row.querySelector('.fg-pn');
  /* 🚨 preventScroll ห้ามถอด — el.focus() เปล่า ๆ เลื่อนของที่โฟกัสเข้ามาในจอให้ด้วย
     และของที่คืนโฟกัสคราวนี้อยู่ "ใน" .table-wrap ที่คนใช้เลื่อนอ่าน (กรอบ 70vh)
     → จอกระโดดกลับไปที่แถวนั้นเองกลางที่กำลังอ่าน · ผู้ตรวจ #142 รอบ 5 รันวัดได้ 874 → 274
     (เด้งขึ้น 600px) ตอนโฟกัสอยู่ที่หัวกล่องการเคลื่อนไหว และ 953 → 0 ตอนอยู่ที่ปุ่ม P/N แถวแรก
     ⚠️ หน้ายอดรายวันทุกขั้นคืนโฟกัสให้ปุ่มขั้นแบบเดียวกันแต่ไม่เจออาการนี้ เพราะปุ่มนั้น
        อยู่ "นอก" กรอบที่เลื่อน — เส้นแบ่งคือของที่โฟกัสอยู่ในกรอบที่เลื่อนหรือไม่
     ⚠️ เทสที่วัดแค่ activeElement จับข้อนี้ไม่ได้ (เขียวทั้งก่อนและหลังแก้) ต้องวัด scrollTop */
  if(el) el.focus({preventScroll:true});
}

/** แถวที่กางออกมาใต้แถวของกลุ่ม — ราย PO ของ P/N นั้น ระดับที่ Delta ถามมาจริง
 *
 *  ⚠️ เนื้อในวาดเฉพาะตอนกางอยู่ ไม่ใช่วาดไว้ล่วงหน้าแล้วซ่อน — fgMovesHtml() เดินผ่าน record
 *     ทั้งก้อนหนึ่งรอบต่อกลุ่ม ของจริง 180 กลุ่ม × ~14,000 รายการ = จ่ายทุกรอบซิงค์โดยไม่มีใครดู */
function fgSubRow(g, open){
  return `<tr class="fg-sub" data-pn="${escapeHtml(g.pn)}" data-unit="${escapeHtml(g.unit)}"${open ? '' : ' hidden'}>`
    + `<td colspan="8">${open ? fgSubInner(g) : ''}</td></tr>`;
}

/** ใบที่ "จบแล้ว" ของหน้านี้ — ไม่เหลือของในคลัง · ไม่เหลือยอดค้างส่ง · ไม่เหลืออะไรให้เทียบกับ Delta
 *
 *  🚨 ต้องครบสามข้อ ห้ามตัดข้อไหนทิ้ง แต่ละข้อกันคนละอาการ และทุกข้อมีเทสคุม
 *  1 · `ourWip === 0` อย่างเดียวไม่พอ — `wipBalance()` ครอบที่ 0 มาแต่เดิม ใบที่ส่งเกินยอดสั่ง
 *      จึงได้ 0 ทั้งที่ FG ติดลบค้างอยู่ → ใบที่ FG ติดลบ (ป้าย `⚠ ติดลบ`) หายไปเงียบ ๆ
 *      ⚠️ **มันกันแค่ "FG ติดลบ" ไม่ได้กัน "ส่งเกินยอดสั่ง" ทุกแบบ** — ใบยอดสั่ง 1,000 ที่คีย์
 *         inspection 1,200 แล้วส่ง 1,200 ได้ FG 0 · ค้างส่ง 0 จึงยังถูกซ่อน ทั้งที่คู่
 *         `PO qty. 1,000` กับ `ส่งออก 1,200` คือคู่ที่ตาจับได้ว่าคีย์ผิด · ติ๊กช่องก็เห็นคืน
 *         และหัวแถวบอกจำนวนที่ซ่อนไว้แล้ว (ผู้ตรวจ #144 รอบ 3 รันเจอ · รับไว้ ไม่ได้แก้)
 *  2 · `inQty - outQty === 0` คือของในคลังหมดจริง
 *  3 · `!delta || delta.left === 0` — ใบที่บัญชีเราจบแล้ว แต่ Delta ลง Wip bal. ไว้มากกว่าที่เราส่ง
 *      ยังมี `ต่าง` ติดลบอยู่ ซ่อนแล้วแถวกลุ่มจะขึ้นป้ายแดงว่า "ยอดไม่ตรงกับ Delta" ขณะที่กางลงมา
 *      ไม่เจอใบต้นเหตุ ทั้งที่หน้าเขียนเองว่า "กดที่แถวเพื่อดู" · และปุ่ม `✎ แก้` ซึ่งเป็นทางเดียว
 *      ที่แก้ยอดของ Delta ได้ ก็อยู่บนแถวนั้นพอดี (ผู้ตรวจ #144 รันพิสูจน์)
 *
 *  ⚠️ สามข้อนี้เองที่ทำให้ `FG คงเหลือ` · `ค้างส่ง (เรา)` · `ค้างส่ง (Delta)` · `ต่าง` ของแถวที่เหลือ
 *     **ยังบวกเท่าแถวกลุ่ม** เพราะแถวที่ซ่อนไม่เพิ่มอะไรให้ผลรวมสักช่อง
 *     🚨 **ไม่ใช่เพราะ "เป็น 0 ทั้งสี่ช่อง"** — สองช่องแรกเป็น 0 จริง ส่วนสองช่องขวาเป็น 0 เฉพาะ
 *        ใบที่มีแถวในไฟล์ Delta · ใบที่ไม่มีโชว์ `ไม่มี`/`—` ซึ่ง `fgRows()` ไม่นับเข้าผลรวมอยู่แล้ว
 *        (ผู้ตรวจ #144 รอบ 2 ทักว่าฉบับแรกเขียนแข็งกว่าหลักฐาน · ผลบวกถูก แต่เหตุผลไม่ตรงกับที่เห็น)
 *     ที่ไม่เท่าคือ `PO qty.` · `รับเข้า` · `ส่งออก` ซึ่ง fgSubInner() เขียนบอกไว้บนหัวแถว */
function fgPoDone(x){
  return x.ourWip === 0 && (x.inQty - x.outQty) === 0 && (!x.delta || x.delta.left === 0);
}

function fgSubInner(g){
  // ⚠️ ครอบ Number() ทุกครั้งที่บวกยอดสั่ง — ค่าที่ซิงค์มาเป็นสตริงได้ แล้ว '100' + 100 = '100100'
  const qty = g.orders.reduce((n,x)=> n + (Number(x.o.orderQty)||0), 0);
  /* ใบที่จบแล้วซ่อนตั้งแต่แรก · ช่องติ๊ก "แสดง PO ที่จบแล้ว" เปิดดูย้อนหลังได้ (เจ้าของสั่ง 20 พ.ย. 2569)
     เหตุ: กลุ่มที่ทยอยส่งจบไปหลายใบ กางออกมาแล้วมีแต่แถว 0 เรียงกัน ใบที่ยังต้องตามหาไม่เจอ
     🚨 ช่องติ๊กคุมทั้งหน้า ไม่ใช่รายแถว — กางสองกลุ่มมาเทียบกันต้องกรองด้วยเกณฑ์เดียวกันเสมอ
        (หลักเดียวกับ Sub-Name อันเดียวที่คุมทั้งหน้ายอดค้างรายวัน) */
  const shown = document.getElementById('fgShowDone').checked
    ? g.orders : g.orders.filter(x=> !fgPoDone(x));
  const hid = g.orders.length - shown.length;
  /* 🚨 ประโยค "บวกไม่เท่าแถวกลุ่ม" ต้องขึ้นเฉพาะตอนที่มันไม่เท่าจริง — ใบที่ซ่อนเป็น 0 ทั้งสามช่องได้
     (ใบยอดสั่ง 0 ที่ซิงค์มาและไม่เคยคีย์อะไร เข้าเกณฑ์จบแล้วครบสามข้อ) แล้วผลบวกยังตรงทุกช่อง
     เตือนไว้ก่อนดูเหมือนปลอดภัย แต่มันส่งคนไปนั่งหาส่วนต่างที่ไม่มีอยู่ บนหน้าที่มีไว้ไล่ของผิด
     (ผู้ตรวจ #144 รอบ 4 รันเจอ) · เทียบผลบวกจริง ไม่ใช่ `.some()` ทีละแถว — สองแถวที่หักล้างกัน
     (ยอดติดลบจากการคีย์ผิด) ก็ยังทำให้แถวกลุ่มเท่าเดิม */
  const gone = hid ? g.orders.filter(fgPoDone) : [];
  const lost = k => gone.reduce((n,x)=> n + k(x), 0) !== 0;
  const sumsOff = lost(x=> Number(x.o.orderQty)||0) || lost(x=> x.inQty) || lost(x=> x.outQty);
  return `<div class="fg-sub-wrap">
    <div class="fg-sub-head">ใบสั่งของ P/N ${escapeHtml(g.pn)} · ${hid ? `${numFmt(shown.length)} จาก ` : ''}${numFmt(g.orders.length)} ใบ
      <span class="hint">PO qty. รวม ${numFmt(qty)} ชิ้น · FG คงเหลือของกลุ่ม ${numFmt(g.fg)} ชิ้น${
        hid ? ` · ซ่อนใบที่จบแล้ว ${numFmt(hid)} ใบ` : ''}${
        sumsOff ? ` — PO qty. · รับเข้า · ส่งออก จึงบวกไม่เท่าแถวกลุ่ม` : ''}</span></div>
    <div class="table-wrap"><table class="fg-cmp"><thead><tr>
      <th class="left">PO No.</th><th style="width:105px">PO Date</th><th style="width:100px">PO qty.</th>
      <th style="width:100px">รับเข้า</th><th style="width:100px">ส่งออก</th><th style="width:110px">FG คงเหลือ</th>
      <th style="width:110px">ค้างส่ง (เรา)</th><th style="width:140px">ค้างส่ง (Delta)</th>
      <th style="width:70px">งวด</th><th style="width:90px">ต่าง</th>
    </tr></thead><tbody>${shown.map(fgPoRow).join('')
      || emptyRow(10, 'ใบของ P/N นี้จบแล้วทุกใบ · ติ๊ก "แสดง PO ที่จบแล้ว" เพื่อดูย้อนหลัง')}</tbody></table></div>
    ${fgMovesHtml(g)}
  </div>`;
}

/** วันที่สั่งของใบ — ใบที่ไม่มีวัน (หรือวันที่อ่านไม่ออก) ต้องได้ขีด **ตัวเดียวกับช่องอื่นในแถว**
 *  `fmtDateTH()` คืน `-` (hyphen) ส่วนช่องว่างอื่นของสองตารางนี้ใช้ `—` (em dash)
 *  ปล่อยไว้แล้วแถวเดียวมีขีดสองชนิดคนละความยาว (ผู้ตรวจ #142 รอบ 7 ทัก)
 *  ⚠️ ทำที่นี่ ห้ามไปแก้ `fmtDateTH()` — มันถูกใช้กับ textContent ด้วย
 *     (กฎนี้เขียนไว้ที่หัว `tests/escape-date.spec.js`)
 *  ⚠️ เคยอ้างหน้ายอดรายวันทุกขั้นเป็นแบบอย่าง (`odTxt === '-' ? dash : odTxt`) — **โค้ดนั้นหายไป
 *     แล้วตอน #143 ถอดคอลัมน์ `Order Date` ออกจากหน้านั้น** กฎข้อนี้จึงยืนด้วยเหตุผลของตัวเอง
 *     ไม่ใช่ด้วยการชี้ไปที่โค้ดที่อื่น (ป้ายที่ชี้ไปที่ที่ไม่มีอะไร แย่กว่าไม่มีป้าย)
 *  🚨 ยัง escape เหมือนเดิม — ค่าวันที่ที่เพี้ยนไปลง innerHTML ได้จริง (G3) */
function fgDate(v){
  const s = escapeHtml(fmtDateTH(v));
  return s === '-' ? '—' : s;
}

/** หนึ่งใบสั่งในแถวที่กางออกมา
 *  PO Date มาจาก `orderDate` ช่องเดียวกับที่หน้าคีย์ยอดใช้คิด Aging — ไม่ได้เพิ่มข้อมูลใหม่ */
function fgPoRow({o, inQty, outQty, ourWip, delta, dw}){
  const d = delta ? delta.left : null;
  const diff = d == null ? null : ourWip - d;
  // ยอดฐานของการหักคือยอดที่แก้มือถ้ามี (deltaWipNum) — บอกให้ชัดว่าเลขนั้นมาจากไฟล์หรือจากคนแก้
  const edited = dw && deltaWipOverride(dw) != null;
  const cut = delta && delta.uncounted > 0
    ? `<div class="hint" title="ยอดสั่ง − Wip bal. = Delta นับส่งแล้ว ${numFmt(delta.counted)} · เราส่งมากกว่านั้น ${numFmt(delta.uncounted)}">`
      + `${edited ? 'แก้มือ' : 'ไฟล์'} ${numFmt(delta.raw)} − Delta ยังไม่นับ ${numFmt(delta.uncounted)}</div>` : '';
  const tools = (edited ? `<div><span class="badge amber" title="${escapeHtml(deltaOverrideTip(dw))}">แก้มือ</span></div>` : '')
    + (dw ? `<button type="button" class="btn-mini fg-dw-edit" data-dw="${escapeHtml(dw.id)}"`
      + ` title="แก้ Wip bal. ของ Delta ด้วยมือ — ต้องใส่เหตุผลและชื่อผู้แก้">✎ แก้</button>` : '');
  return `<tr>
    <td class="left">${escapeHtml(o.poNo)}</td>
    <td>${fgDate(o.orderDate)}</td>
    <td>${numFmt(Number(o.orderQty)||0)}</td>
    <td>${numFmt(inQty)}</td>
    <td>${numFmt(outQty)}</td>
    <td><b>${numFmt(inQty - outQty)}</b></td>
    <td>${numFmt(ourWip)}</td>
    <td>${(d == null ? '<span class="hint">ไม่มี</span>' : numFmt(d) + cut) + tools}</td>
    <td>${delta && delta.week ? 'wk'+escapeHtml(delta.week) : '—'}</td>
    <td>${diff == null ? '—'
         : diff === 0 ? '<span class="badge green">ตรง</span>'
         : `<span class="badge amber">${diff>0?'+':''}${numFmt(diff)}</span>`}</td>
  </tr>`;
}

/** การเคลื่อนไหวรายวันของกลุ่ม — พับไว้ เพราะคนเปิดแถวมาเพื่อดูราย PO ก่อน */
function fgMovesHtml(g){
  const moves = fgMoves(g.pn, g.unit);
  const open = fgOpen.get(fgKey(g.pn, g.unit)) ? ' open' : '';
  return `<details class="fg-moves"${open}>`
    + `<summary>การเคลื่อนไหวรายวัน (${numFmt(moves.length)} รายการ)</summary>`
    /* `PO Date` · `PO qty.` ใช้คำอังกฤษตามไฟล์ Call In ของ Delta เหมือนตารางราย PO ข้างบน
       และเรียงต่อจาก `PO No.` ลำดับเดียวกัน — สองตารางอยู่ในแถวเดียวกัน คนกวาดตาลงมา
       ต้องเจอคอลัมน์เดิมใน "ลำดับ" เดิม ไม่ต้องไล่อ่านหัวตารางใหม่
       ⚠️ ตรงกันแค่ลำดับ ไม่ใช่ตำแหน่ง — ตารางนี้มี `วันที่` นำหน้า คอลัมน์จึงเลื่อนไปทางขวาทั้งแถบ
          (ผู้ตรวจ #142 รอบ 6 วัดที่จอ 819: `PO No.` 60 vs 166 · `PO Date` 151 vs 257)
       ⚠️ สองค่านี้เป็นของ "ใบ" ไม่ใช่ของ "วัน" จึงซ้ำทุกแถวของใบเดียวกันโดยธรรมชาติ
          ตารางนี้ไม่มีแถวรวม จึงไม่มีที่ไหนชวนให้เอามาบวกกัน (ยอดรวมของใบอยู่ที่ตารางข้างบน) */
    + `<div class="table-wrap"><table class="fg-mv"><thead><tr><th style="width:110px">วันที่</th><th class="left">PO No.</th>`
    + `<th style="width:110px">PO Date</th><th style="width:110px">PO qty.</th>`
    + `<th style="width:100px">รับเข้า</th><th style="width:100px">ส่งออก</th>`
    /* 🚨 ต้องเขียนว่า "ทั้งกลุ่ม" — เลขนี้เป็นยอดวิ่งของ **ทุกใบใน P/N + หน่วยนี้รวมกัน**
       ขณะที่ตารางราย PO ข้างบนมีคอลัมน์ `FG คงเหลือ` ซึ่งเป็น **ของใบนั้นใบเดียว**
       สองเลขอยู่ในแถวที่กางเดียวกัน และแถวนี้มี `PO No.`/`PO qty.` กำกับอยู่ด้วย
       คนจึงอ่านว่าเป็นของใบนั้นได้ง่าย แล้วสรุปว่า "ยอดไม่ตรง" ทั้งที่ทั้งคู่ถูกตามนิยามของตัวเอง
       (ฉาก 2 ใบ: ราย PO ของ PO-A1 = 700 · ยอดวิ่งแถวเดียวกัน = 1,200 · ผู้ตรวจ #142 รอบ 10 รันวัด)
       ⚠️ ใส่เป็นข้อความบนจอ ไม่ใช่ `title` — `title` ไม่ติดกระดาษและคนไล่ด้วยแป้นพิมพ์อ่านไม่ได้
          (บทเรียนเดียวกับป้ายสถานะที่ย้ายเข้า `title` ของหน้ายอดรายวันทุกขั้น)
       ⚠️ แยกบรรทัดด้วย `<span class="hint">` เพื่อไม่ให้คอลัมน์กว้างขึ้น — กระดาษ A4 เหลือที่ 16px */
    + `<th style="width:110px">คงเหลือ<span class="hint">(ทั้งกลุ่ม)</span></th></tr></thead><tbody>`
    + (moves.map(m=>`<tr>
        <td>${fgDate(m.date)}</td>
        <td class="left">${escapeHtml(m.po)}</td>
        <td>${fgDate(m.poDate)}</td>
        <td>${numFmt(m.poQty)}</td>
        <td>${m.kind==='inspection' ? numFmt(m.qty) : ''}</td>
        <td>${m.kind==='shipping' ? numFmt(m.qty) : ''}</td>
        <td><b>${numFmt(m.balance)}</b></td>
      </tr>`).join('') || emptyRow(7, 'ยังไม่มีการเคลื่อนไหว'))
    + `</tbody></table></div></details>`;
}

/** กาง/พับกลุ่มหนึ่ง — แก้แค่สองแถวนั้น ไม่วาดทั้งตารางใหม่
 *  โฟกัสของปุ่มที่เพิ่งกดจึงไม่ตก และการกางไม่ต้องจ่ายค่าวาดทั้งตาราง (G2) */
function fgToggle(pn, unit){
  const find = cls => Array.from(document.querySelectorAll('#fgTable tr.' + cls))
    .find(tr=> tr.dataset.pn === pn && tr.dataset.unit === unit) || null;
  const row = find('fg-row'), sub = find('fg-sub');
  if(!row || !sub) return;
  const k = fgKey(pn, unit);
  if(fgOpen.has(k)){
    fgOpen.delete(k);
    sub.hidden = true;
    sub.firstElementChild.innerHTML = '';   // คืนแรงให้การวาดรอบหน้า ไม่ต้องคิดของแถวที่พับแล้ว
  } else {
    const g = fgRows().find(x=> x.pn === pn && x.unit === unit);
    if(!g) return;
    fgOpen.set(k, false);
    sub.firstElementChild.innerHTML = fgSubInner(g);
    sub.hidden = false;
    fgBindSub(sub);
  }
  const open = fgOpen.has(k);
  row.classList.toggle('open', open);
  row.querySelector('.fg-pn').setAttribute('aria-expanded', String(open));
}

/** ผูกปุ่มในแถวที่กางออกมา
 *  (กล่องการเคลื่อนไหวไม่ต้องผูกอะไร — renderFg() อ่านสถานะของมันจาก DOM ก่อนวาดใหม่) */
function fgBindSub(sub){
  sub.querySelectorAll('.fg-dw-edit').forEach(el=>{
    /* แก้แล้วเลขของแถวกลุ่มข้างบนเปลี่ยนด้วย ต้องวาดทั้งตาราง — editDeltaWip() เรียก renderAll()
       ซึ่งเรียก renderFg() ให้อยู่แล้วเมื่อเปิดแท็บนี้อยู่ · แถวที่กางค้างไว้กลับมาเองจาก fgOpen
       (ของเดิมวาดใหม่แค่การ์ด เลขบนแถวกลุ่มจึงค้างของเก่าจนกว่าจะสลับแท็บ) */
    el.addEventListener('click', function(e){ e.stopPropagation(); editDeltaWip(this.dataset.dw); });
  });
}

/* ---------- Render: ยอดรายวันทุกขั้น ----------
 *
 * หน้าอ่านอย่างเดียวสำหรับคนอ่านตัวจริง (คุณพ่อของเจ้าของ · ใช้คอมไม่เก่ง)
 * **อ่าน CLAUDE.md §1 บล็อกของหน้านี้ให้จบก่อนแก้** — มีคำตัดสินที่ลองแล้วตกมาสองรูปแบบ
 * สิ่งที่ห้ามพังสั้น ๆ: เลขบนปุ่ม = ยอดรวมของวันนั้นทุกขั้น (ห้ามยุบทิ้ง) · ตารางดูทีละขั้น ·
 * ขั้นยอด 0 ยังมีปุ่ม · ห้ามใส่ช่องกรอก · "—" ไม่ใช่ "0" · สถานะเป็นของทั้งใบ ณ วันนี้
 * ตั้งต้นโชว์เฉพาะใบที่ "ผลิตได้จริง" ของวันนั้น (18 พ.ย. 2569) — ใบที่ผลิต 0 อยู่หลัง "แสดงทุกใบ" */

/** ขั้นที่หน้านี้กำลังดู · คนละตัวกับ `currentProcess` ของหน้าคีย์ยอดโดยตั้งใจ (G2) */
let dayProcess = null;

function renderDayTable(){
  const date = document.getElementById('dayDate').value || todayISO();
  const search = document.getElementById('daySearch').value.trim().toLowerCase();
  const weekFilter = document.getElementById('dayWeekFilter').value;
  const subFilter = document.getElementById('daySubFilter').value;
  const showAll = document.getElementById('dayShowAll').checked;
  // ขั้นที่กำลังดูถูกซ่อนจากเครื่องอื่น → ตกกลับไปขั้นแรกของสายการผลิต (A3 · แบบเดียวกับ renderProcessControls)
  if(!PROCESSES.includes(dayProcess)) dayProcess = MAIN_PROCESSES[0];

  const recIndex = buildRecordIndex(state.records);
  const allCum = buildCumMap(state.records);
  const ref = todayISO();

  // ตัวกรองชุดเดียวกับหน้าคีย์ยอดทุกข้อ รวมการเทียบ subName แบบตรงตัว (ห้ามเดาหน่วยจากรหัส PO ตรงนี้)
  let orders = activeOrders().filter(o=>o.status!=='closed');
  if(weekFilter) orders = orders.filter(o=>o.week===weekFilter);
  if(subFilter) orders = orders.filter(o=>o.subName===subFilter);
  if(search) orders = orders.filter(o=> String(o.poNo).toLowerCase().includes(search) || String(o.pn).toLowerCase().includes(search));
  // สามชั้นและต้องตรงกับหน้าคีย์ยอด — ดู CLAUDE.md (ของจริง orderDate ซ้ำกันทั้งไฟล์)
  orders = orders.slice().sort((a,b)=> cmpText(a.week, b.week)
    || cmpText(a.orderDate, b.orderDate) || cmpText(a.poNo, b.poNo));

  // เลขบนปุ่ม = ยอดรวมของวันนั้นทุกขั้น · คิดจากชุดใบที่กรองแล้ว จึงตรงกับตารางข้างล่างเสมอ
  const dayTotals = {};
  orders.forEach(o=> PROCESSES.forEach(p=>{
    const v = recIndex[o.id+'|'+p+'|'+date];
    if(v!=null && v!=='') dayTotals[p] = (dayTotals[p]||0) + (Number(v)||0);
  }));
  const btns = document.getElementById('dayProcBtns');
  /* คืนโฟกัสให้ปุ่มเดิมหลังวาดแถบใหม่ — แถบถูกวาดใหม่ทั้งแถบทุกครั้งเพราะเลขบนปุ่มต้องขยับ
   * ไม่คืนแล้วคนที่ไล่ด้วยแป้นพิมพ์จะตกไป BODY แล้วต้องเริ่มจากต้นหน้าใหม่ทุกครั้งที่เปลี่ยนขั้น
   * (ผู้ตรวจ #118 รอบแปด · แบบเดียวกับ pendingFocusOrderId ของหน้าคีย์ยอด) */
  const a = document.activeElement;
  const refocus = a && a.dataset && a.dataset.proc && btns.contains(a) ? a.dataset.proc : null;
  btns.innerHTML = PROCESSES.map(p=>{
    const d = PROCESS_BY_ID[p], t = dayTotals[p];
    return `<button type="button" class="btn${p===dayProcess?' primary':''}" data-proc="${escapeHtml(p)}">`
      + `${escapeHtml(d.icon + ' ' + d.label)} <span class="day-n${t ? '' : ' zero'}">${t==null ? '—' : numFmt(t)}</span></button>`;
  }).join('');
  btns.querySelectorAll('button').forEach(b=> b.addEventListener('click', ()=>{
    dayProcess = b.dataset.proc;
    renderDayTable();
  }));
  if(refocus){
    const back = btns.querySelector('button[data-proc="' + CSS.escape(refocus) + '"]');
    if(back) back.focus();
  }

  const procLabel = PROCESS_BY_ID[dayProcess].label;
  const dash = '<span class="none">—</span>';
  let total = null, n = 0, zeroN = 0, rowsHtml = '';
  orders.forEach(o=>{
    const v = recIndex[o.id+'|'+dayProcess+'|'+date];
    const todayVal = (v==null || v==='') ? null : v;   // "—" ไม่ใช่ "0" — ห้ามเขียน !v
    /* ตั้งต้นโชว์เฉพาะใบที่ "ผลิตได้จริง" ของวันนั้น — ใบที่คีย์ไว้ว่า 0 คือใบที่ไม่ได้ผลิต
       (เจ้าของสั่ง 18 พ.ย. 2569) · การเลือกเหตุผลตอนยังไม่มียอดสร้าง record ยอด 0 ให้เอง
       ตามคำตัดสิน 27 ต.ค. 2026 ของจริงจึงมีใบที่ไม่ได้ผลิตปนมาวันละหลายสิบใบ
       ⚠️ ซ่อนจากค่าตั้งต้นเท่านั้น ไม่ได้ตัดทิ้ง — ติ๊ก "แสดงทุกใบ" ยังเห็นครบ และตรงนั้น
          ช่องต้องขึ้น "0" ไม่ใช่ "—" เพราะสองอย่างนี้คนละความหมาย (กฎเดิมของหน้านี้ ยังอยู่ครบ)
       ⚠️ เทียบ `!== 0` ไม่ใช่ `> 0` — ยอดติดลบหรือค่าที่อ่านเป็นเลขไม่ได้ต้องยังโผล่ให้เห็น
          ไม่ใช่หายไปพร้อมกับศูนย์ (หลักเดียวกับ fgRows: ครอบแล้วข้อมูลที่คีย์ผิดจะหาย) */
    const zeroDay = todayVal!=null && Number(todayVal)===0;
    if(zeroDay) zeroN++;
    if((todayVal==null || zeroDay) && !showAll) return;
    if(todayVal!=null) total = (total||0) + (Number(todayVal)||0);   // ช่องขีดไม่ใช่ศูนย์ จึงไม่บวก
    const cum = (allCum[o.id] && allCum[o.id][dayProcess]) || 0;
    const st = computeStatus(o, allCum[o.id] || emptyCum(), computeDeadlines(o), ref);
    /* ⚠️ `data-aging` กับ `agingCell(` ต้องอยู่บรรทัดเดียวกัน — เทสกันสูตรซ้ำใน
       `tests/entry-ui.spec.js` อ่านทีละบรรทัด แยกคนละบรรทัดแล้วมันฟ้องว่าเขียนสูตรขึ้นใหม่ */
    const stTip = `สถานะของใบนี้ ณ วันนี้: ${escapeHtml(st.label)}`;
    n++;
    rowsHtml += `<tr><td>${n}</td>`
      + `<td class="left">${escapeHtml(o.week)}</td><td class="left">${escapeHtml(o.poNo)}</td>`
      + `<td class="left">${escapeHtml(o.pn)}</td><td class="left">${escapeHtml(o.subName)}</td>`
      + `<td>${numFmt(o.orderQty)}</td><td>${numFmt(cum)}</td>`
      + `<td class="rem">${numFmt(Math.max(0, o.orderQty - cum))}</td>`
      /* ⚠️ ค่าที่ `Number()` อ่านไม่ออก (เซลล์ที่ซิงค์มาเป็นข้อความมั่ว) ต้องโชว์ค่าดิบ
         **ห้ามปล่อยให้ `numFmt()` แปลงเป็น "0"** ซึ่งเป็นพฤติกรรมของมัน (`Number(n)||0`)
         ตัวกรองตั้งต้นจงใจไม่ซ่อนค่าแบบนั้นเพราะมันไม่ใช่ศูนย์ — ถ้าช่องยังเขียนว่า 0
         จะได้แถวที่อ่านว่า "ผลิต 0" โผล่ในมุมมองที่เพิ่งประกาศว่าซ่อนใบที่ผลิต 0
         = จอขัดกับข้อความของตัวเอง และกลบข้อมูลที่คีย์ผิดไปด้วย (หลักเดียวกับ `fgRows()`)
         ⚠️ แถวรวมกับเลขบนปุ่มยังบวกค่านั้นเป็น 0 ตามเดิม — สองที่นั้นเป็น "ผลรวม"
            ซึ่งเอาค่าที่ไม่ใช่ตัวเลขไปบวกไม่ได้อยู่แล้ว · ที่ต้องไม่โกหกคือ "ช่องของแถวนั้น"
         🚨 **ต้องมี `title` บอกว่าค่านี้ไม่ถูกนับในยอดรวม** — ฉากที่คมที่สุดคือยอดที่ซิงค์มาเป็น
            `'1,234'` (มีลูกคิดอยู่ในสตริง) ซึ่ง **อ่านเป็นเลขได้ทั้งแถว** แต่แถวรวมกับปุ่มขึ้น 0
            คนกวาดตาลงไปอ่านยอดรวมจะเจอเลขที่ขัดกับแถวข้างบนพอดี แล้วสรุปว่า "ยอดไม่ตรง"
            ทั้งที่ทั้งสองฝั่งถูกตามนิยามของตัวเอง · `title` คือที่ที่อธิบายได้โดยไม่กินที่บนจอ
            (ผู้ตรวจ #143 รอบ 6 รันเจอ · รอบ 2 เคยทักฉาก `'abc'` ซึ่งไม่คมเท่า) */
      + (todayVal==null ? `<td>${dash}</td>`
          : Number.isFinite(Number(todayVal)) ? `<td><b>${numFmt(todayVal)}</b></td>`
          /* ⚠️ `title` อยู่ที่ `<td>` ไม่ใช่ที่ `<b>` — ติดที่ตัวหนาแล้วชี้ขอบช่องนอกตัวเลข
             ป้ายไม่ขึ้น · ช่อง Aging ในตารางเดียวกันก็ติดที่ `td` อยู่แล้ว (ผู้ตรวจ #143 รอบ 7)
             ⚠️ `title` **ไม่ติดกระดาษ และคนที่ไล่ด้วยแป้นพิมพ์อ่านไม่ได้** (G2) — ชั้นเดียวกับ
             ป้ายสถานะที่ย้ายไปอยู่ใน `title` เมื่อ 14 พ.ย. 2569 ซึ่งเจ้าของเคาะรับไว้แล้ว */
          : `<td title="ยอดนี้อ่านเป็นตัวเลขไม่ได้ จึงไม่ถูกนับในยอดรวมและเลขบนปุ่ม — แก้ได้ที่หน้าแก้ไขรายการ">`
            + `<b>${escapeHtml(String(todayVal))}</b></td>`)
      /* ⚠️ ส่ง `ref` ตัวเดียวกับหน้าคีย์ยอด (= วันนี้) ไม่ใช่วันที่เลือกบนจอ
         ไม่งั้นใบเดียวกันขึ้นอายุงานไม่ตรงกันสองหน้า ทุกครั้งที่มีคนคีย์ย้อนหลัง
         ⚠️ สถานะของใบยังคิดอยู่ และข้อความเต็มไปอยู่ใน `title` ของช่อง — ป้ายถูกถอดออกจากจอ
         ไม่ได้ถูกถอดออกจากข้อมูล · `st.code` ที่ส่งให้ `agingCell()` เหลือหน้าที่เดียวคือป้าย "วันที่ผิด" */
      + `<td data-aging title="${stTip}">${agingCell(o.orderDate, ref, st.code, dayProcess)}</td></tr>`;
  });

  /* ข้อความต้องตัดสินจาก "มีใบที่ตรงกี่ใบ" ไม่ใช่จากปุ่มที่ถูกกด และต้องแนะทางที่กดแล้วได้ผล
   * (ผู้ตรวจ #118 จับสองรอบ · เลขบนปุ่มบอกเองว่าขั้นไหนมีของ จึงชี้ไปที่ปุ่มด้วย) */
  /* ⚠️ ต้องแยกกรณี "คีย์ไว้ว่าผลิต 0 ทุกใบ" ออกจาก "ไม่มีใครคีย์เลย" ตั้งแต่ใบที่ผลิต 0
     ถูกซ่อนจากค่าตั้งต้น — เขียนว่า "ยังไม่มีการคีย์ยอด" ทั้งที่มีคนคีย์ไว้ คือข้อความที่
     ขัดกับเลขบนปุ่มซึ่งขึ้น "0" อยู่ตรงนั้นพอดี (ปุ่มยังนับใบที่ผลิต 0 เหมือนเดิม) */
  const emptyMsg = orders.length
    ? zeroN
      ? `ขั้น ${escapeHtml(procLabel)} ของวันนั้นไม่มีใบไหนผลิตได้ — มี ${numFmt(zeroN)} ใบที่คีย์ไว้ว่าผลิต 0 `
        + `· ติ๊ก "แสดงทุกใบ" เพื่อดูทั้ง ${numFmt(orders.length)} ใบ · หรือเลือกวันอื่น`
      : `ขั้น ${escapeHtml(procLabel)} ของวันนั้นยังไม่มีการคีย์ยอด — ดูเลขบนปุ่มด้านบนว่าขั้นไหนมีของ `
        + `· ติ๊ก "แสดงทุกใบ" เพื่อดูทั้ง ${numFmt(orders.length)} ใบ · หรือเลือกวันอื่น`
    : (search || weekFilter || subFilter)
      ? 'ไม่มีใบที่ตรงกับตัวกรองที่ตั้งไว้ — ล้างช่องค้นหา สัปดาห์ หรือ Sub-Name แล้วดูอีกครั้ง'
      : 'ไม่พบบรรทัดแผนงาน — นำเข้าแผนงานก่อน';
  document.getElementById('dayTable').innerHTML = `<thead><tr>`
    + `<th style="width:52px" title="ลำดับของแถวที่เห็นอยู่ตอนนี้ — เปลี่ยนตัวกรองแล้วเลขเปลี่ยนตาม">Item No.</th>`
    + `<th>สัปดาห์</th><th>PO No.</th><th>P/N</th><th>Sub-Name</th><th>Order Qty</th>`
    + `<th>สะสม ${escapeHtml(procLabel)}</th><th>คงเหลือ</th><th>ยอดวันนั้น</th>`
    /* ⚠️ คอลัมน์ "หมายเหตุ" กับ "Order Date" ถูกถอดออกเมื่อ 18 พ.ย. 2569 (เจ้าของสั่ง)
       Order Date ซ้ำกับวันที่ท้ายช่อง "สัปดาห์" (`WK 43 28.10.26`) ซึ่งของจริงเป็นวันเดียวกัน
       Aging ยังต้องมีวันให้อ่านคู่กันเพื่อตรวจตัวเองได้ `title` จึงชี้ไปที่ช่องนั้นแทน
       ⚠️ **เขียนว่า "ปกติตรงกับ" ห้ามเขียนว่า "คือ"** — ช่องสัปดาห์คือ *ชื่อชีต* ของไฟล์ลูกค้า
          (`week: name.trim()`) หนึ่งค่าต่อชีต ส่วน Aging คิดจาก `o.orderDate` **รายใบ**
          ไม่มีอะไรบังคับให้สองวันตรงกัน · ยืนยันเกินหลักฐานแล้วคนที่ลองลบวันเองจะคิดว่า Aging เพี้ยน */
    + `<th title="อายุงาน — จำนวนวันนับจากวันที่สั่งของใบนั้นถึง &quot;วันนี้&quot; ไม่ใช่ถึงวันที่เลือกดู · ปกติตรงกับวันที่ท้ายช่อง &quot;สัปดาห์&quot; · สีเทียบกับกำหนดของขั้นที่เลือกดู ขั้นที่ยังไม่ตั้งจำนวนวันจะเป็นเลขเปล่าไม่มีสี · เขียว = ยังไม่เลยกำหนดเท่านั้น ใบที่ทำครบแล้วแต่เลยกำหนดก็ยังแดง · เอาเมาส์ชี้ที่ช่องเพื่อดูสถานะของใบ">Aging</th></tr></thead>`
    + `<tbody>${rowsHtml || emptyRow(10, emptyMsg)}</tbody><tfoot><tr>`
    /* ⚠️ ต้องบอกจำนวนใบที่ถูกซ่อน ไม่ใช่ปล่อยให้คนติ๊กสวิตช์แล้วนับเอง
       ข้อความคงที่ใต้หัวข้อบอก "กติกา" แต่ไม่ได้บอก "ของวันนี้มีกี่ใบ" ซึ่งเป็นสิ่งที่คนอ่านอยากรู้
       (ผู้ตรวจ #143 รอบ 3 รันเจอ: 1 ใบผลิต 120 + 3 ใบยอด 0 → ทั้งแท็บไม่มีเลข 3 อยู่ที่ไหนเลย)
       ⚠️ ขึ้นเฉพาะตอนที่ "ซ่อนอยู่จริง" — ติ๊กแสดงทุกใบแล้วไม่มีอะไรถูกซ่อน ข้อความนี้ต้องหายไป
          ไม่งั้นมันกลายเป็นคำโกหกที่ค้างอยู่บนแถวที่คนใช้อ่านยอดรวม */
    + `<td colspan="8">รวมขั้น ${escapeHtml(procLabel)} ของวันที่ ${escapeHtml(fmtDateTH(date))} · ${numFmt(n)} ใบ`
      + `${(!showAll && zeroN) ? ` · ซ่อนใบที่คีย์ไว้ว่าผลิต 0 ไว้ ${numFmt(zeroN)} ใบ` : ''}</td>`
    + `<td>${total!=null ? numFmt(total) : '—'}</td><td></td></tr></tfoot>`;
}

/* ---------- Render: สถานะการผลิตรายขั้น ----------
 *
 * แทนใบกระดาษ Status Report (เจ้าของสั่ง 12–13 ธ.ค. 2569) · จออยู่ใน #view-status (ใบ 2–4) · ชื่อผู้ตรวจบนกล่อง (ใบ 5ข) · กดกล่องลงชื่อ (ใบ 5ค)
 * ยอดอ่านอย่างเดียว · ยอดรวมของการ์ดเอาจาก `buildCumMap()` ตัวเดียวกับหน้าอื่น **ห้ามบวกชุดที่สอง**
 * ทุกวันเป็นกล่องแยก รวมอาทิตย์ ไม่รวบ · ยอด 0 เป็นกล่อง · ใบที่ยังไม่ครบวิ่งถึงวันนี้ (ข้อ 12) */

const SR_DOW = ['จ.','อ.','พ.','พฤ.','ศ.','ส.','อา.'];   // เริ่มจันทร์ ตาม `MONDAY_ANCHOR`
/** ผลของ `srDay()` ขึ้นกับวันที่อย่างเดียว ทุกการ์ดใช้ปฏิทินเดียวกัน จึงจำไว้ทั้งโปรแกรม */
const srDayMemo = new Map();

/** หัวกล่อง `{head:'ศ. 11/12', full:'ศ. 11/12/2026', next}` — ใช้แสดงอย่างเดียว ห้ามเก็บหรือเทียบ (C3)
 *  ⚠️ หาวันในสัปดาห์จากสตริงล้วนแบบ `bucketWeekly()` ห้าม `new Date().getDay()` (วันเลื่อนตามเขตเวลา)
 *  ⚠️ `MONDAY_ANCHOR` ประกาศด้วย const ใต้ section นี้ — ห้ามเรียก `srDay` ระหว่างโหลดไฟล์ (TDZ) */
function srDay(iso){
  let v = srDayMemo.get(iso);
  if(!v){
    const dow = SR_DOW[((daysBetween(MONDAY_ANCHOR, iso) % 7) + 7) % 7], f = fmtDateTH(iso);
    v = {head: dow + ' ' + f.slice(0, 5), full: dow + ' ' + f, next: addDaysISO(iso, 1)};
    srDayMemo.set(iso, v);
  }
  return v;
}

/** ทุกใบที่ยังไม่ยกเลิกและยังไม่ปิด (ข้อ 6) ของขั้น `proc` · เรียงสามชั้นแบบหน้าคีย์ยอด
 *  คืน `{o, od, recs, badDates, tot, oq, st, has, badN}` (`od` = วันสั่งที่ใช้ได้หรือ null) · ไม่กรองค้นหา/สัปดาห์/Sub-Name (renderStatusReport กรอง)
 *  🚨 เดินสมุดยอด **รอบเดียว** — ห้าม `state.records.filter()` ต่อใบ (700 ใบ × ~15,000 รายการ) */
function srRows(proc){
  const today = todayISO(), byOrder = new Map();
  for(const r of state.records){
    // ยอดว่างคือ "ไม่มีการคีย์" ไม่ใช่ 0 (แบบหน้ายอดรายวันทุกขั้น) · คีย์ด้วย String แบบกุญแจของ buildCumMap
    if(r.voided || r.process !== proc || r.qty == null || r.qty === '') continue;
    const k = String(r.orderId);
    (byOrder.get(k) || byOrder.set(k, []).get(k)).push(r);
  }
  const cum = buildCumMap(state.records);
  return activeOrders().filter(o=>o.status!=='closed')
    .sort((a,b)=> cmpText(a.week, b.week) || cmpText(a.orderDate, b.orderDate) || cmpText(a.poNo, b.poNo))
    .map(o=>{
      const recs = [], badDates = [];
      // ข้อตกลง 26 (14 ธ.ค. 2569): ก่อนวันสั่งเกิน 30 วัน หรือหลังวันนี้ = วันที่ผิด · ใบที่วันสั่งใช้ไม่ได้ใช้แค่ "หลังวันนี้"
      const od = /^\d{4}-\d{2}-\d{2}$/.test(o.orderDate) && !implausibleDate(o.orderDate, today) ? o.orderDate : null, lo = od ? addDaysISO(od, -30) : null;
      /* วันที่ผิดรูป เป็นไปไม่ได้ (ปี 1901) หรือไม่มีจริง (30 ก.พ.) ไม่เข้าเส้นเวลา — ไม่งั้นการ์ดเดียวยาว
         หลายหมื่นกล่องจนหน้าค้าง · ยอดของมันยังอยู่ใน buildCumMap ผู้วาดจึงต้องต่อท้ายเป็นกล่อง "วันที่ผิด" */
      for(const r of byOrder.get(String(o.id)) || []){
        const ok = /^\d{4}-\d{2}-\d{2}$/.test(r.date) && addDaysISO(r.date, 0) === r.date
          && !implausibleDate(r.date, today) && r.date <= today && !(lo && r.date < lo);
        (ok ? recs : badDates).push(r);
      }
      const byDate = (a,b)=> cmpText(a.date, b.date) || cmpText(a.id, b.id);
      recs.sort(byDate); badDates.sort(byDate);
      const tot = (cum[o.id] && cum[o.id][proc]) || 0;
      // ยอดสั่งว่าง/อ่านเป็นเลขไม่ได้ ('1,500') = ไม่รู้ยอดสั่ง → ไม่มีทาง "ครบแล้ว" และไม่มี NaN
      const n = String(o.orderQty == null ? '' : o.orderQty).trim() === '' ? NaN : Number(o.orderQty);
      const oq = Number.isFinite(n) ? n : null;
      // `<= 0` ไม่ใช่ `=== 0` — ยอดรวมติดลบต้องตกกลุ่มใดกลุ่มหนึ่ง ทุกใบอยู่สถานะเดียวเสมอ
      const st = tot <= 0 ? 'none' : (oq != null && tot >= oq) ? 'done' : 'doing';
      const badN = recs.concat(badDates).filter(r=> !Number.isFinite(Number(r.qty))).length;
      return {o, od, recs, badDates, tot, oq, st, has: recs.length + badDates.length > 0, badN};
    });
}

/** รายการกล่องของการ์ด `[{d, r?}]` (ไม่มี `r` = วันไม่มียอด) · `badDates` ไม่อยู่ในนี้ ผู้วาดต่อท้ายเอง
 *  เริ่มวันแรกที่มีรายการ (รวมยอด 0) · ครบแล้วจบวันสุดท้ายที่คีย์ · อื่น ๆ จบ max(วันนี้, วันสุดท้าย) */
function srTimeline(row, today){
  const recs = row.recs;
  if(!recs.length) return [];
  const last = recs[recs.length-1].date;
  const end = row.st === 'done' || last > today ? last : today, out = [];
  for(let d = recs[0].date, i = 0; d && d <= end; d = srDay(d).next){
    const at = out.length;
    while(i < recs.length && recs[i].date <= d) out.push({d, r: recs[i++]});   // วันเดียวหลายรายการ → หลายกล่อง
    if(out.length === at) out.push({d});
  }
  return out;
}

/* ชื่อผู้ตรวจบนกล่อง (ใบ 5ข · 3-grant §12.10) — กุญแจ `orderId|ขั้น|วันที่ดิบของกล่อง` แบบ saveDayCheck */
/** ยอดทั้งวันเป็นข้อความ — `list` = รายการไม่ยกเลิก ยอดไม่ว่าง ของใบ+ขั้น+วันนั้น · ไม่มี → ''
 *  เรียงตาม id ต่อด้วย ' + ' · เทียบยอดอย่างเดียว ไม่เทียบเหตุผล · '120' = 120 · '1,250' ≠ 1250 (ค่าดิบคงรูป) */
function srCur(list){
  return (list.length < 2 ? list : list.slice().sort((a,b)=> cmpText(a.id, b.id)))
    .map(r=>{ const n = Number(r.qty); return Number.isNaN(n) ? String(r.qty) : String(n); }).join(' + ');
}
/** ยอดตอนตรวจ/ตอนนี้บนจอ: '' → ไม่มียอด · อ่านเป็นเลขไม่ได้ → ใส่ "" ให้เห็นว่าเป็นค่าดิบ */
function srFv(s){ return s === '' ? 'ไม่มียอด' : Number.isNaN(Number(s)) ? `"${s}"` : numFmt(Number(s)); }
/** เวลาลงชื่อเป็นเวลาท้องถิ่นถึงนาที · วันจาก localDayOf() 🚫 ห้าม iso.slice(0,10) — เป็นวัน UTC (C1) · อ่านไม่ได้ → — */
function srWhen(iso){
  const t = new Date(String(iso == null ? '' : iso)), d = localDayOf(iso), p = n=> String(n).padStart(2, '0');
  return isNaN(t.getTime()) || !/^\d{4}-\d{2}-\d{2}$/.test(d) ? '—' : srDay(d).head + ' ' + p(t.getHours()) + ':' + p(t.getMinutes());
}
/** id → แถวผู้ตรวจ (ข้ามแถวที่ยกเลิก) · สร้างครั้งเดียวต่อรอบวาด 🚨 ห้าม state.dayChecks.find() ต่อกล่อง (เทส 62) */
function srCheckIndex(){
  const m = new Map();
  for(const c of state.dayChecks) if(!c.voided) m.set(String(c.id), c);
  return m;
}
/** none = ยังไม่มีใครลง · ok = ยอดตอนนี้เท่ายอดตอนตรวจ · re = ยอดเปลี่ยนหลังตรวจ (ชื่อไม่ขึ้นบนกล่อง)
 *  เทียบเป็นข้อความเสมอ — qtyAt ที่ซิงค์มาเป็น number ได้ (CLAUDE.md dayChecks) · ชื่อว่าง (แก้มือบนชีต) = ยังไม่ตรวจ */
function srCheckOf(key, cur, idx){
  const c = idx.get(key), at = c ? String(c.qtyAt == null ? '' : c.qtyAt) : '';
  return !c || !String(c.checker == null ? '' : c.checker).trim() ? {st: 'none'} : {st: at === cur ? 'ok' : 're', c, at, cur};
}

/* วาดหน้าและการ์ด — ใบ 2 โครง · ใบ 3 สี บับเบิล ความเร็ว · ใบ 4 ปุ่มแท็บ + ตัวกรอง · ใบ 5ข ชื่อผู้ตรวจ · ใบ 5ค กล่องเป็นปุ่มลงชื่อ มาพร้อมตัวจับ
 * (เจ้าของไม่รับปุ่มที่กดแล้วไม่มีอะไรเกิด) · ทุกค่าจากข้อมูลผ่าน escapeHtml (G3) */
/** ขั้นและสถานะที่หน้านี้ดูอยู่ · คนละตัวกับ `dayProcess`/`currentProcess` (G2) · ไม่เก็บลง state (E1–E4) */
let srProc = null, srStatus = 'doing';
const SR_ST = [['doing','กำลังทำ'], ['none','ยังไม่เริ่ม'], ['done','ครบแล้ว'], ['all','ทั้งหมด']];
/** srMemo = html ข้างในล่าสุดของแต่ละกรอบการ์ด (element → html)
 * srLast = ผลการวาดล่าสุด · ช่องลงชื่อ (srOpen) กับการแก้การ์ดเดียว (srPatch) อ่านอยู่ — อย่าลบ
 *  srGen = รอบวาดล่าสุด — ทุกทางเข้าเรียก renderStatusReport() ซึ่งบวกเลขนี้ ชุดที่ค้างของรอบเก่าเห็นแล้วเลิกเอง
 *  srCkVer = รุ่นของ state.dayChecks (saveDayCheck บวก) — ชุดที่ค้างเห็นเลขเปลี่ยนแล้วสร้างดัชนีใหม่ ไม่งั้นทับชื่อที่ srPatch เพิ่งเขียน (Tess #165) */
const srMemo = new WeakMap(); let srLast = {byId: new Map(), P: null, today: ''}, srBars = '', srTone = '', srGen = 0, srCkVer = 0;
/** ทยอยวาด (ข้อ 28): งบต่อชุดนับเป็นเวลา ms (3-grant-r5 §8.2 — เครื่องเร็ว/ช้าได้ขนาดชุดเอง) · ค่าเดาความสูงการ์ดวัดที่จอ 819 (ข้อ 6) */
const SR_SLICE = 40, SR_HEAD = 140, SR_ROW = 79, SR_BOXW = 108, SR_FT = 29, SR_FT2 = 20;   // ส่วนล่างชื่อ 1 บรรทัด · แถบต้องตรวจใหม่สูงกว่าอีก 1 บรรทัด
/** ตรวจ `#rrggbb` เอง — validProcessList() ไม่ตรวจช่อง color และ escapeHtml ไม่กัน `;` `url(...)` (CLAUDE.md สีขั้น G3) */
function srColor(p){ const c = String((PROCESS_BY_ID[p] || {}).color || ''); return /^#[0-9a-f]{6}$/i.test(c) ? c : '#6b7280'; }
/** ผสมขาว (Mira 16.3) → `rgb(r,g,b)` จากตัวเลขล้วน · คิดใน JS ไม่ใช้ color-mix() (Chrome 111+ · เครื่องเก่าได้หัวขาวเงียบ ๆ) */
function srTint(hex, pct){ return 'rgb(' + [1, 3, 5].map(i=> Math.round(255 + (parseInt(hex.slice(i, i + 2), 16) - 255) * pct / 100)) + ')'; }

function renderStatusReport(){
  /* ขั้นที่ดูอยู่ถูกซ่อนจากเครื่องอื่น → ตกกลับขั้นแรกของสายหลัก (A3) · 🚨 ห้ามถอดแม้เทสไม่แดง —
     ถอดแล้วไม่ใช่แค่ "ไม่พัง" แต่ยอดรวมกลายเป็น 0 ขณะกล่องมียอด (`emptyCum` ไม่มีกุญแจของขั้นที่ซ่อน)
     ทุกทางเข้า (ปุ่มขั้น · รอบซิงค์ · ปุ่มแท็บใบ 4) ต้องเรียกฟังก์ชันนี้ ไม่เรียก srRows ตรง */
  if(!PROCESSES.includes(srProc)) srProc = MAIN_PROCESSES[0];
  const listW = document.getElementById('srList').clientWidth;   // อ่านก่อนเขียนอะไร — ไม่สลับอ่าน-เขียนในลูป
  // ตัวกรองก่อนนับเลขบนปุ่ม — เลขบนปุ่มกับรายการต้องไม่ขัดกัน (Dean #16) · เทียบตรงตัวด้วย String (ค่าที่ซิงค์มาเป็น number ได้ · ห้ามเดา Sub-Name จาก PO)
  const q = document.getElementById('srSearch').value.trim().toLowerCase(), wk = document.getElementById('srWeek').value, sub = document.getElementById('srSub').value;
  const all = srRows(srProc).filter(({o})=> (!wk || String(o.week) === wk) && (!sub || String(o.subName) === sub)
    && (!q || String(o.poNo).toLowerCase().includes(q) || String(o.pn).toLowerCase().includes(q)));
  const today = todayISO(), P = PROCESS_BY_ID[srProc], n = {doing:0, none:0, done:0, all:all.length};
  all.forEach(r=>{ n[r.st]++; });
  // สีขั้นลงเป็นตัวแปร CSS บนแท็บ ไม่อยู่ในสตริงการ์ด (G3) — srMemo จึงไม่พลาดเพราะสี
  const view = document.getElementById('view-status'), c = srColor(srProc);
  if(c !== srTone){ srTone = c; view.style.setProperty('--sr-card', srTint(c, 20)); view.style.setProperty('--sr-day', srTint(c, 24)); }
  const pb = document.getElementById('srProcBtns'), sb = document.getElementById('srStatus'), a = document.activeElement;
  const ph = PROCESSES.map(p=> `<button type="button" class="btn${p===srProc?' primary':''}" data-proc="${escapeHtml(p)}" aria-pressed="${p===srProc}">`
    + `${escapeHtml(PROCESS_BY_ID[p].icon + ' ' + PROCESS_BY_ID[p].label)}</button>`).join('');
  const sh = SR_ST.map(([k,t])=> `<button type="button" class="btn${k===srStatus?' primary':''}" data-st="${k}" aria-pressed="${k===srStatus}">`
    + `${t} <span class="sr-cnt">${numFmt(n[k])}</span></button>`).join('');
  // แถบเท่ารอบก่อนไม่เขียน — รอบซิงค์ปกติโฟกัสจึงไม่หลุดเลย
  if(ph + sh !== srBars){
    const back = pb.contains(a) ? ['proc', a.dataset.proc, pb] : sb.contains(a) ? ['st', a.dataset.st, sb] : null;
    srBars = ph + sh; pb.innerHTML = ph; sb.innerHTML = sh;
    // คืนโฟกัสปุ่มเดิมจาก dataset (G3) · หาไม่เจอ (ขั้นเพิ่งถูกซ่อน) ถอยไปปุ่มแรกแบบ fgRefocus() ไม่งั้นตก BODY (G2)
    if(back){ const bs = [...back[2].querySelectorAll('button')], b = bs.find(x=> x.dataset[back[0]] === back[1]) || bs[0]; if(b) b.focus({preventScroll:true}); }
  }
  const rows = srStatus === 'all' ? all : all.filter(r=> r.st === srStatus), L = P.label;
  srLast = {byId: new Map(rows.map(r=> [String(r.o.id), r])), P, today, showSub: !sub};
  const box = document.getElementById('srList');
  if(!rows.length){
    // มีตัวกรองค้าง → คำเดียวทุกสถานะ ไม่งั้น "ไม่มีใบที่กำลังทำขั้น X" อ่านผิดว่าโรงงานไม่มีงาน
    // ทั้งหมด + ไม่มีตัวกรอง = ไม่มีใบที่ยังไม่ปิดเลย — เจ้าของเคาะคำ 15 ธ.ค. 2569 (ข้อ 30)
    const h = `<div class="sr-empty">${escapeHtml(q || wk || sub ? 'ไม่มีใบที่ตรงกับตัวกรอง'
      : {doing:'ไม่มีใบที่กำลังทำขั้น ' + L, none:'ทุกใบเริ่มขั้น ' + L + ' แล้ว', done:'ยังไม่มีใบที่ทำขั้น ' + L + ' ครบ',
        all:'ไม่มีใบในขั้นนี้'}[srStatus])}</div>`;
    ++srGen; if(srMemo.get(box) !== h){ box.innerHTML = h; srMemo.set(box, h); }
    box.setAttribute('aria-busy', 'false');
    return srPopSync();
  }
  srMemo.delete(box);
  srPaint(box, rows, P, today, Math.max(1, Math.floor(listW / SR_BOXW)), !sub, srCheckIndex());   // Sub-Name บนการ์ดเฉพาะตอนกรองเป็นทั้งหมด (ข้อ 22)
}

/** วาดการ์ดแบบทยอย + แก้ในที่ (ข้อ 28 · 3-grant-r5) — ชุดแรกทันที แต่ละชุดวาดจนครบงบ SR_SLICE ms แล้วพักด้วย setTimeout
 *  การ์ดที่ไม่เปลี่ยนแค่เทียบสตริง (ถูก) จึงได้หลายใบต่อชุดเอง · การ์ดใหญ่กว่างบวาดทั้งใบในชุดเดียว ไม่ตัดกลางการ์ด
 *  🚨 กรอบการ์ด (<article data-sr-key>) สร้างครั้งเดียวต่อกุญแจ ข้อมูลเปลี่ยน → แก้ innerHTML ข้างใน **ห้ามถอยกลับไปแทน element**
 *     การ์ดใช้ content-visibility:auto — element ใหม่ไม่เคยถูกวาด เบราว์เซอร์จึงใช้ค่าเดาแทนความสูงจริง → จอเด้ง (บทเรียน wtLd #150)
 *  กุญแจ = ขั้น|id (สลับขั้นแล้วการ์ดขั้นเก่าถูกลบหมดในชุดแรก) · ตั้งผ่าน dataset จับคู่ด้วย dataset (G3)
 *  ค่าเดาความสูงตั้งครั้งเดียวตอนสร้างกรอบ ตัวเลขล้วน · ห้ามตั้งทับทีหลัง (`auto` จำความสูงจริงไว้แล้ว)
 *  aria-busy="true" = ยังวาดไม่ครบ (โปรแกรมอ่านหน้าจอ · เทสรอด้วย srSettle) · ทุกชุดเลิกเองถ้ามีรอบใหม่หรือออกจากแท็บ
 *  (กลับเข้าแท็บ = ตัวจับปุ่มแท็บเริ่มรอบใหม่) · การ์ดที่วาดพังเป็นการ์ดบอกเหตุ .sr-err แล้ววาดใบถัดไปต่อ — ไม่หายเงียบ (Tess #160 ข้อ 3) */
function srPaint(box, rows, P, today, perRow, showSub, idx){
  const gen = ++srGen, view = document.getElementById('view-status'), keyOf = r=> srProc + '|' + r.o.id;
  const want = new Set(rows.map(keyOf)), have = new Map();
  for(const el of [...box.children]){ const k = el.dataset.srKey; if(k == null || !want.has(k) || have.has(k)) el.remove(); else have.set(k, el); }
  box.setAttribute('aria-busy', 'true');
  let i = 0, prev = null, ver = srCkVer;
  const step = ()=>{
    if(gen !== srGen || !view.classList.contains('active')) return;
    if(ver !== srCkVer){ ver = srCkVer; idx = srCheckIndex(); }   // ลงชื่อระหว่างทยอย · ดัชนีเดียวต่อชุด ไม่ find ต่อกล่อง
    for(const t0 = performance.now(); i < rows.length && performance.now() - t0 < SR_SLICE; i++){   // ใบแรกของชุดผ่านเสมอ (เพิ่งจับเวลา)
      const r = rows[i], k = keyOf(r);
      let html;
      try{ html = srCardHtml(r, P, today, showSub, idx); }
      catch(e){ console.error('แท็บสถานะ: วาดการ์ดไม่ได้', r.o.id, e); r.nBox = r.nFt = r.nRe = 0;
        html = `<div class="sr-top"><div class="sr-id"><span class="sr-tv">PO: ${escapeHtml(r.o.poNo)}</span><span class="sr-tv">P/N: ${escapeHtml(r.o.pn)}</span></div></div>`
          + '<div class="sr-body sr-err">แสดงใบนี้ไม่ได้ — ข้อมูลบางช่องผิดรูป แจ้งผู้ดูแล</div>'; }
      let el = have.get(k);
      if(!el){
        el = document.createElement('article'); el.className = 'sr-c'; el.dataset.srKey = k;
        const n = Math.ceil(r.nBox / perRow);   // แถวที่มีส่วนล่างสูงขึ้นทั้งแถว (Tess #164 ข้อ 1) · ตัวเลขล้วน (G3)
        el.style.containIntrinsicSize = `auto ${Math.round(SR_HEAD + n * SR_ROW + Math.min(n, r.nFt) * SR_FT + Math.min(n, r.nRe) * SR_FT2)}px`;
      }
      if(srMemo.get(el) !== html){
        // กล่องที่โฟกัสอยู่ในการ์ดนี้ → จำวันกับลำดับ แล้วคืนโฟกัสให้กล่องใหม่ (G2 · 3-grant-r5)
        const a = el.contains(document.activeElement) ? document.activeElement : null, at = a && [a.dataset.d, srBoxesIn(el, a.dataset.d).indexOf(a)];
        el.innerHTML = html; srMemo.set(el, html); const nb = at && srBoxesIn(el, at[0])[at[1]]; if(nb) nb.focus({preventScroll: true}); }
      const at = prev ? prev.nextElementSibling : box.firstElementChild;
      if(el !== at) box.insertBefore(el, at);
      prev = el;
    }
    if(i < rows.length) return void setTimeout(step, 0);
    box.setAttribute('aria-busy', 'false'); srPopSync();   // ไม่มีการ์ดเกินท้าย: ลูปแรกลบกุญแจที่ไม่อยู่ใน rows แล้ว ที่เหลือถูกย้ายเข้าที่ครบ
  };
  step();
}

/** เนื้อในการ์ดหนึ่งใบ (กรอบ <article> อยู่ที่ srPaint) · ตั้ง `row.nBox` = จำนวนกล่อง · `showSub` = ตัวกรอง Sub-Name เป็น "ทั้งหมด" (ข้อ 22 · ใบ 4)
 *  `idx` = srCheckIndex() ของรอบวาดนี้ (srPaint สร้างใหม่เมื่อ srCkVer เปลี่ยน) */
function srCardHtml(row, P, today, showSub, idx){
  const o = row.o, run = {sum: 0}, raw = String(o.orderQty == null ? '' : o.orderQty).trim(), dash = '<b class="sr-none">—</b>';
  // คงเหลือคิดตอนวาด (srRows ไม่คืน) · ห้ามครอบที่ 0 — ยอดเกินต้องเห็นเป็นตัวเลข (หลักเดียวกับ fgRows)
  const left = row.oq == null ? null : row.oq - row.tot;
  // บรรทัดตัวตน (ข้อ 22–23): ป้ายแค่ PO: กับ P/N: · Sub-Name กับสัปดาห์เป็นค่าอย่างเดียว · ทั้งแถวตัวหนา
  const ids = [['PO: ', o.poNo], ['P/N: ', o.pn]].concat(showSub ? [['', o.subName]] : [], [['', o.week]])
    .map(([l,v])=> [l, String(v == null ? '' : v)]).filter(([l,v])=> l || v.trim());   // ค่าว่างไม่วาด span (ช่องเปล่า 48 px · Tess #157)
  /* วันที่ผิดต่อท้ายสุด · ห้ามส่งเข้า srDay — srDay('abc') คืน "จ. -" ดูเป็นวันจริงที่อ่านไม่ออก (Tess 3) */
  const its = srTimeline(row, today).concat(row.badDates.map(r=> ({r}))), day = new Map(), dOf = it=> it.d || String(it.r.date == null ? '' : it.r.date);
  // วันเดียวหลายรายการ: ยอดทั้งวันเทียบกับยอดตอนตรวจ · ชื่อ/แถบอยู่ที่กล่องสุดท้ายของวันนั้นกล่องเดียว (§12.10)
  its.forEach((it, i)=>{ const g = day.get(dOf(it)) || day.set(dOf(it), {last: 0, list: []}).get(dOf(it)); g.last = i; if(it.r) g.list.push(it.r); });
  // หัวการ์ดนับ "วัน" จึงไม่นับกล่องวันที่ผิด (Tess #164 ข้อ 3) — กล่องนั้นยังมีแถบของมันเอง · nFt nRe ใช้คิดค่าเดาความสูง
  let re = 0, nFt = 0, nRe = 0;
  const boxes = its.map((it, i)=>{
    const d = dOf(it), g = day.get(d), chk = g.last === i ? srCheckOf(row.o.id + '|' + srProc + '|' + d, srCur(g.list), idx) : null;
    if(chk && chk.st !== 'none'){ nFt++; if(chk.st === 're'){ nRe++; if(it.d) re++; } }
    return srBoxHtml(it, row, run, today, chk);
  }).join('');
  Object.assign(row, {nBox: its.length, nFt, nRe});
  return `<div class="sr-top"><div class="sr-id">`
    + ids.map(([l,v])=> `<span class="sr-tv">${l}${escapeHtml(v)}</span>`).join('')
    + `<span class="sr-rec"${re ? '' : ' hidden=""'}>⚠ ต้องตรวจใหม่ ${numFmt(re)} วัน</span></div>`
    + `<div class="sr-nums"><div class="sr-k"><small>ยอดสั่ง</small>${row.oq == null ? `<b class="sr-none" title="${escapeHtml(raw
      ? `ยอดสั่งในข้อมูลคือ "${raw}" อ่านเป็นตัวเลขไม่ได้` : 'ไม่มียอดสั่งในข้อมูล')}">—</b>` : `<b>${numFmt(row.oq)}</b>`}</div>`
    // ติดลบโชว์เลขจริง (Tess 4) — ไม่ใช่ "—" ซึ่งแปลว่าไม่มีรายการ
    + `<div class="sr-k"><small>ยอดรวม ${escapeHtml(P.label)}</small>${row.has ? `<b>${numFmt(row.tot)}</b>` : dash}`
    + `${row.badN ? `<small class="sr-x">ไม่รวม ${numFmt(row.badN)} รายการ</small>` : ''}</div>`
    + `<div class="sr-k"><small>คงเหลือ</small>${left == null ? dash : left < 0 ? `<b class="sr-over">เกิน ${numFmt(-left)}</b>`
      : `<b${left === 0 ? ' class="sr-ok"' : ''}>${numFmt(left)}</b>`}</div></div></div>`
    + `<div class="sr-body">${boxes ? `<div class="sr-days">${boxes}</div>` : 'ยังไม่มีการคีย์ยอดของขั้นนี้'}</div>`;
}

/** กล่องหนึ่งวัน (`it.d` ว่าง = รายการวันที่ผิด) · "วันนี้" ซ้อนได้ทุกแบบ
 * `run.sum` สะสมเฉพาะยอดที่อ่านเป็นตัวเลขได้และไม่ใช่ 0 · วันที่ผิดต่อท้ายสุดจึงสะสมหลังกล่องปกติทั้งหมด (ฐานเดียวกับหัว "เกิน N" · Tess #158) · ใบที่ยอดสั่งว่างหรืออ่านไม่ได้ (`row.oq == null`) ไม่สะสมเลย
 * เพราะ `+=` อยู่หลัง `&&` (short-circuit) · ใช้ตัดสินหัวแดง "เกินยอดสั่ง" อย่างเดียว ไม่ใช่ยอดรวมบนการ์ด */
function srBoxHtml(it, row, run, today, chk){
  const r = it.r, q = r ? Number(r.qty) : NaN, d = it.d || String(r.date == null ? '' : r.date);
  const note = r ? String(r.note == null ? '' : r.note).trim() : '', head = it.d ? srDay(it.d).head : 'วันที่ผิด';
  const who = note === SOURCE_DELIVERY ? SOURCE_DELIVERY : note === SOURCE_SHIP_IMPORT ? 'นำเข้าจากไฟล์ใบส่งงาน (ยอดเก่า)'
    : 'เครื่องที่คีย์ ' + (r && r.deviceName ? r.deviceName : '—');
  // เหตุของวันที่ผิด (ข้อตกลง 26) ให้คนไล่ต่อได้ · ลำดับเดียวกับเงื่อนไข ok ใน srRows
  const why = it.d ? '' : !/^\d{4}-\d{2}-\d{2}$/.test(d) || addDaysISO(d, 0) !== d ? 'รูปแบบวันที่ผิด' : d > today ? 'เป็นวันหลังวันนี้'
    : row.od && d < addDaysISO(row.od, -30) ? `ก่อนวันสั่ง (${fmtDateTH(row.od)}) เกิน 30 วัน` : 'ก่อนปี 2000';
  let cls = it.d ? '' : ' bad', body, tip = it.d ? srDay(it.d).full : `วันที่ผิด "${d}" ${why}`;
  if(!r){ cls = ' gap'; body = '<small class="sr-t">ไม่มียอด</small>'; tip += ' · ไม่มีรายการของขั้นนี้'; }
  else if(!Number.isFinite(q)){
    cls = ' bad'; body = `<b class="sr-q">${escapeHtml(String(r.qty))}</b><small class="sr-t">อ่านเป็นตัวเลขไม่ได้<br>ไม่นับในยอดรวม</small>`;
    tip += ` · ค่าที่คีย์ "${r.qty}" อ่านเป็นตัวเลขไม่ได้ · ${who}`;
  } else if(q === 0){
    // เหตุผลของ Shipping คือที่มาของยอด ไม่ใช่เหตุผล — ไม่โชว์สองคำที่จองไว้ (3-grant §2)
    const why = note === SOURCE_DELIVERY || note === SOURCE_SHIP_IMPORT ? '' : note;
    if(it.d) cls = ' zero';
    body = `<b class="sr-q">0</b>${why ? `<small class="sr-t">${escapeHtml(why)}</small>` : ''}`;
    tip += ` · คีย์ไว้ว่าผลิต 0${why ? ' · เหตุผล ' + why : ''} · ${who}`;
  } else {
    const over = row.oq != null && (run.sum += q) > row.oq;   // ทุกกล่องหลังจุดที่สะสมเกินแดง
    if(over && it.d) cls = ' over';   // วันที่ผิดร่วมสะสมท้ายสุด แต่คงหัวลายขีด (Tess #158)
    body = `<b class="sr-q">${numFmt(q)}</b>${over ? '<small class="sr-t">เกินยอดสั่ง</small>' : ''}`;
    tip += ` · ${numFmt(q)} ชิ้น · ${who}${over ? ' · ยอดสะสมถึง' + (it.d ? 'วันนี้ ' : 'รายการนี้ ') + numFmt(run.sum) + ' เกินยอดสั่ง' : ''}`;
  }
  // ส่วนล่าง = การตรวจ (Mira 12.4) · ยังไม่ตรวจไม่มีส่วนล่างเลย กล่องสูงเท่าเดิม · ชื่อ/ค่าดิบผ่าน escapeHtml (G3)
  let ft = '';
  if(chk && chk.st === 'ok'){
    ft = `<span class="sr-ft ok"><span aria-hidden="true">✓</span> ${escapeHtml(String(chk.c.checker))}</span>`;
    tip += ` · ผู้ตรวจ ${chk.c.checker} · ${srWhen(chk.c.checkedAt)} · เครื่อง ${chk.c.deviceName || '—'}`;
  } else if(chk && chk.st === 're'){
    cls += ' sr-re'; ft = `<span class="sr-ft re">⚠ ต้องตรวจใหม่<span class="sr-ev">${escapeHtml(srFv(chk.at) + ' → ' + srFv(chk.cur))}</span></span>`;
    tip += ` · ยอดเปลี่ยนหลังตรวจ ต้องตรวจใหม่ · ตอนตรวจ ${srFv(chk.at)} (${chk.c.checker} · ${srWhen(chk.c.checkedAt)}) · ตอนนี้ ${srFv(chk.cur)}`;
  }
  const now = it.d === today, raw = it.d ? '' : `<small class="sr-t">${escapeHtml(d)}</small>`;
  // ปุ่มมาพร้อมตัวจับในใบ 5ค (ใบ 2–5ข เป็น <div> — ปุ่มที่ยังไม่มีตัวจับ = ปุ่มตายบนจอพนักงาน)
  return `<button type="button" class="sr-d${cls}${now ? ' today' : ''}" data-d="${escapeHtml(d)}" title="${escapeHtml(tip)}" aria-haspopup="dialog" aria-expanded="false">`
    + `<span class="sr-h">${escapeHtml(now ? 'วันนี้ ' + head.slice(head.indexOf(' ') + 1) : head)}</span>${raw}${body}${ft}</button>`;
}

/** ลงชื่อผู้ตรวจหนึ่งกล่อง (ข้อตกลง 13–15 · 20) — ผู้เรียกบนจอคือ srSave() (ใบ 5ค)
 *  คิด id = `orderId|process|date` เอง (date = วันที่ดิบของกล่อง รวมกล่องวันที่ผิด) — 🚨 หาแถวด้วย id เท่านั้น ห้ามประกอบจากช่อง date
 *  ด่านอยู่ที่นี่แบบ saveEntryNote (Tess #163 · #164): ชื่อยุบเว้นวรรค ตัดหัวท้าย · ว่าง → {ok:false, why:'noName'} · ยาวเกิน NAME_MAX → {ok:false, why:'nameLong'} (ไม่ตัดเงียบ)
 *  nameLong จากจอพิมพ์ให้ถึงไม่ได้ (ช่องมี maxlength = NAME_MAX) — ทางเดียวคือชื่อยาวที่มาจากชีตแล้วถูกแก้ในช่อง · 🚫 ห้ามถอดด่านเพราะ "ไม่มีเคส"
 *  qtyAt = ยอดตอนตรวจ (ผู้เรียกส่ง srCur() ของวันนั้น) เก็บเป็นข้อความเสมอ
 *  พิมพ์ทับไม่เก็บชื่อเดิม — เจ้าของเลือก 13 ธ.ค. 2569 (3ก) · สองเครื่องลงกล่องเดียวกัน ที่ส่งถึงชีตทีหลังชนะ (2ก)
 *  🚫 ห้าม splice แถว (B1) · id/createdAt คงเดิม (B4) · deviceName ทับทุกครั้ง (ต่างจาก Records)
 *  🚨 ไม่เรียก renderAll() — จอแก้เฉพาะกล่องนั้นเอง (3-grant §12.10 ข้อ 5ค-4) */
function saveDayCheck(oid, proc, date, name, qtyAt){
  const who = String(name == null ? '' : name).replace(/\s+/g, ' ').trim();
  if(!who) return {ok: false, why: 'noName'};
  if(who.length > NAME_MAX) return {ok: false, why: 'nameLong'};
  date = String(date == null ? '' : date);
  const key = `${oid}|${proc}|${date}`, now = new Date().toISOString(), row = state.dayChecks.find(d=> d.id === key);
  const v = {checker: who, qtyAt: String(qtyAt == null ? '' : qtyAt), checkedAt: now, deviceName: state.deviceName || '',
    voided: false, updatedAt: now, _dirty: true};
  if(row) Object.assign(row, v);
  else state.dayChecks.push(Object.assign({id: key, orderId: oid, process: proc, date, createdAt: now}, v));
  srCkVer++;   // รอบวาดที่ค้างต้องสร้างดัชนีใหม่ (srPaint)
  saveState(); renderSyncBadge(); doSync();
  return {ok: true};
}

/* ช่องลงชื่อ (ใบ 5ค · 3-grant §12.10 5ค-1…7 · Mira 12.2–12.5) — ที่เขียนได้มีแค่ state.dayChecks ผ่าน saveDayCheck
 * srPop = {key, oid, proc, date, n, qtyAt} ของกล่องที่เปิดอยู่ (ตัวแปร let บัง window.srPop ที่เบราว์เซอร์สร้างจาก id — element ใช้ getElementById)
 * srPress/srPatchQ: ระหว่างนิ้วหรือเมาส์กดค้าง ห้ามแก้กล่อง (กล่องสูงขึ้น แถวล่างเลื่อน click ไปตกที่อื่น) · srSameBox: กล่อง (element) ที่เปิดช่องอยู่ตอนกดลง —
 * กดกล่องนั้นซ้ำ = บันทึกแล้วปิด · กล่องอื่นของวันเดียวกัน (กุญแจเดียวกัน) = บันทึกแล้วเปิดกล่องใหม่ จึงเทียบ element ไม่เทียบกุญแจ (Tess #165) */
let srPop = null, srPress = false, srPatchQ = [], srSameBox = null;
const srEl = id=> document.getElementById(id);
/** กล่องของวันนั้นในการ์ด (วันเดียวหลายรายการ = หลายกล่อง) · จับคู่ด้วย dataset ไม่ประกอบ selector จากค่า (G3) */
function srBoxesIn(card, d){ return [...card.querySelectorAll('.sr-d')].filter(b=> b.dataset.d === d); }
function srCardOf(p){ return [...srEl('srList').children].find(el=> el.dataset.srKey === p.proc + '|' + p.oid) || null; }
function srFindBox(p){ const c = srCardOf(p), bs = c ? srBoxesIn(c, p.date) : []; return bs[p.n] || bs[bs.length - 1] || null; }
/** กุญแจเต็มของกล่อง = id ใน state.dayChecks · oid ตัดจากกุญแจการ์ด (oid มี | ได้) */
function srBoxOf(b){ const card = b.closest('[data-sr-key]'), oid = card.dataset.srKey.slice(srProc.length + 1), date = b.dataset.d;
  return {key: `${oid}|${srProc}|${date}`, oid, proc: srProc, date, n: srBoxesIn(card, date).indexOf(b)}; }
/** วางใต้กล่อง ชิดซ้าย ไม่ล้นขอบแท็บ (Mira 12.6.9) · ตัวเลขล้วน (G3) */
function srPlace(b){ const el = srEl('srPop'), o = el.offsetParent; if(!o) return;   // แท็บถูกซ่อน (ช่องค้างเพราะชื่อยาวเกิน) — กลับเข้าแท็บแล้ว srPopSync วางให้ (Tess #166)
  const s = o.getBoundingClientRect(), r = b.getBoundingClientRect();
  el.style.left = Math.max(8, Math.min(r.left - s.left, s.width - el.offsetWidth - 8)) + 'px'; el.style.top = Math.round(r.bottom - s.top + 8) + 'px'; }
function srOpen(b){
  // ชื่อยาวเกิน = ช่องเดิมค้างไว้ให้แก้ ไม่เปิดกล่องใหม่ · โฟกัสกลับช่องชื่อ ให้แก้ต่อหรือ Esc ได้ทันที (Tess #166)
  if(!srSave('blur')) return srEl('srPopName').focus({preventScroll: true});
  const p = srBoxOf(b), row = srLast.byId.get(p.oid); if(!row) return;
  const list = row.recs.concat(row.badDates).filter(r=> String(r.date == null ? '' : r.date) === p.date);
  // 🚨 ยอดตอนตรวจ = ค่าที่เห็นตอนกด — รอบซิงค์เปลี่ยนยอดระหว่างพิมพ์ บันทึกแล้วกล่องขึ้นต้องตรวจใหม่ทันที (ล.8)
  p.qtyAt = srCur(list); srPop = p;
  const g = srCheckOf(p.key, p.qtyAt, srCheckIndex()), c = g.c, r = list[0], q = r ? Number(r.qty) : NaN;
  const note = r ? String(r.note == null ? '' : r.note).trim() : '', src = note === SOURCE_DELIVERY || note === SOURCE_SHIP_IMPORT;
  const bad = row.badDates.some(x=> String(x.date == null ? '' : x.date) === p.date);
  srEl('srPopH').innerHTML = [bad ? `วันที่ผิด "${p.date}"` : srDay(p.date).full, srLast.P.label, row.o.poNo]
    .map(t=> `<span>${escapeHtml(String(t == null ? '' : t))}</span>`).join('');
  srEl('srPopV').textContent = !r ? 'ไม่มียอด' : list.length > 1 ? 'ยอด ' + list.map(x=> srFv(srCur([x]))).join(' + ')
    : !Number.isFinite(q) ? `ยอด "${r.qty}" อ่านเป็นตัวเลขไม่ได้` : q === 0 ? 'ยอด 0' + (note && !src ? ' เหตุผล: ' + note : '')
    : 'ยอด ' + numFmt(q) + (note === SOURCE_DELIVERY ? ' จากใบส่งสินค้า' : note === SOURCE_SHIP_IMPORT ? ' นำเข้าจากไฟล์ใบส่งงาน (ยอดเก่า)' : '');
  const e = v=> escapeHtml(String(v == null ? '' : v));
  srEl('srPopM').innerHTML = g.st === 'ok' ? `ลงไว้แล้ว: <b>${e(c.checker)}</b><br>${e(srWhen(c.checkedAt))} เครื่อง ${e(c.deviceName || '—')}`
    : g.st === 're' ? `<span class="sr-warn">⚠ ยอดเปลี่ยนหลังตรวจ ต้องตรวจใหม่</span><br>ตอนตรวจ ${e(srFv(g.at))} (${e(c.checker)} ${e(srWhen(c.checkedAt))})<br>ตอนนี้ ${e(srFv(g.cur))}` : '';
  const inp = srEl('srPopName'), el = srEl('srPop'); inp.value = g.st === 'ok' ? String(c.checker) : '';
  el.hidden = false; b.setAttribute('aria-expanded', 'true'); srPlace(b);
  inp.focus({preventScroll: true}); inp.select(); el.scrollIntoView({block: 'nearest'});
}
function srClose(restore){ if(!srPop) return; const b = srFindBox(srPop); srPop = null; srEl('srPop').hidden = true;
  if(b){ b.setAttribute('aria-expanded', 'false'); if(restore) b.focus({preventScroll: true}); } }
/** how = 'enter' | 'button' | 'blur' · ไม่เขียน: ช่องว่าง · ชื่อเดิมกับยอดเดิม · บันทึกสำเร็จไม่ขึ้นข้อความ (Mira 12.5)
 *  ไม่ตัดชื่อเอง — saveDayCheck ตัดสิน · ยาวเกิน (nameLong) = บอกแล้วช่องไม่ปิด คืน false (Tess #165)
 *  พิมพ์ให้ถึงไม่ได้ (maxlength) แต่ชื่อยาวจากชีตที่ถูกแก้ในช่องถึงได้ — 🚫 ห้ามถอดเพราะ "ไม่มีเคส" */
function srSave(how){
  if(!srPop) return true;
  const p = srPop, name = srEl('srPopName').value.replace(/\s+/g, ' ').trim(), g = srCheckOf(p.key, p.qtyAt, srCheckIndex()); let msg = '', res;
  if(!name) msg = g.st === 'ok' ? 'ช่องว่าง ไม่ได้บันทึก · ชื่อเดิมยังอยู่' : 'ช่องว่าง ไม่ได้บันทึก';
  else if(g.st === 'ok' && String(g.c.checker) === name) msg = 'ชื่อเดิม ไม่มีอะไรเปลี่ยน';
  else if((res = saveDayCheck(p.oid, p.proc, p.date, name, p.qtyAt)).ok) srPress ? srPatchQ.push(p) : srPatch(p);
  else if(res.why === 'nameLong'){ toast(`ชื่อยาวเกิน ${NAME_MAX} ตัวอักษร — ไม่ได้บันทึก`); return false; }   // คำเดียวกับหน้าต่างเหตุผล
  srClose(how !== 'blur'); if(msg && how !== 'blur') toast(msg); return true;
}
/** แก้กล่องเดียวในที่ (5ค-4) — ห้ามวาดทั้งรายการ · 🚨 srMemo ของการ์ดต้องเป็น html ใหม่ ไม่งั้นรอบซิงค์ถัดไปแทนการ์ดทั้งใบ */
function srPatch(p){
  const card = srCardOf(p), row = srLast.byId.get(p.oid); if(!card || !row || p.proc !== srProc) return;
  const html = srCardHtml(row, srLast.P, srLast.today, srLast.showSub, srCheckIndex()), t = document.createElement('template'); t.innerHTML = html;
  const b = srBoxesIn(card, p.date).pop(), nb = srBoxesIn(t.content, p.date).pop(), rc = card.querySelector('.sr-rec'), nr = t.content.querySelector('.sr-rec');
  if(b && nb){ b.className = nb.className; b.title = nb.title; const f = b.querySelector('.sr-ft'), nf = nb.querySelector('.sr-ft'); if(f) f.remove(); if(nf) b.append(nf); }
  if(rc && nr){ rc.hidden = nr.hidden; rc.textContent = nr.textContent; }
  srMemo.set(card, html);
  const ob = srPop && srFindBox(srPop); if(ob) srPlace(ob);   // กล่องในแถวเดียวกันสูงขึ้น (✓) ช่องที่เปิดอยู่ต้องเลื่อนตาม (Tess #166)
}
/** หลังวาดครบ: ช่องที่เปิดอยู่เกาะกล่องเดิม · กล่องหายจากรายการ → ทิ้งข้อความที่พิมพ์ไม่จบ ไม่บันทึก (12.9 ข้อ 7) */
function srPopSync(){ const b = srPop && srFindBox(srPop); if(!srPop) return;
  if(b){ b.setAttribute('aria-expanded', 'true'); return srPlace(b); } srClose(false); toast('กล่องที่กำลังลงชื่อไม่อยู่ในรายการแล้ว · ยังไม่ได้บันทึก');
}

/* ---------- ของที่ใช้ร่วมกัน: รายการใบย้อนแย้ง · ยอดรายวัน · กราฟแท่งกลุ่ม ----------
 * เดิมบล็อกนี้ชื่อ "Render: Dashboard tab" · แท็บนั้นถูกลบทั้งแท็บเมื่อ 12 พ.ย. 2569
 * ที่เหลือในบล็อกนี้คือของที่หน้าอื่นยังใช้อยู่ — อย่าลบตามไปโดยคิดว่าเป็นของแดชบอร์ด
 * · รายการใบย้อนแย้ง (lastKeyedOf · anomalyListHtml · openRecordsForPo) → แถบ #wtAnom
 * · ยอดรายวันกับการรวมรายสัปดาห์ (buildDailyTotals · bucketWeekly) → กราฟยอดผลิตรายวัน
 * · drawGroupedBars → สองกราฟล่างของหน้ายอดค้างรายวัน
 */

/** วันล่าสุดที่มีคนคีย์ยอดของ (ใบ, ขั้น) ที่ขอมา — เดินผ่านสมุดรอบเดียว
 *  รับกุญแจที่ต้องการมาก่อน จึงไม่ต้องทำดัชนีทั้งสมุดให้ใบที่ไม่ได้ถาม
 *  ⚠️ ข้ามรายการที่ยกเลิกแล้ว — ยอดนั้นไม่ได้อยู่ในยอดสะสมที่ทำให้ย้อนแย้ง จะชี้ให้คนไปดูผิดรายการ
 *  เทียบวันเป็นสตริงตรง ๆ ได้ เพราะ record.date เป็น YYYY-MM-DD ที่ normalize แล้ว */
function lastKeyedOf(keys){
  const m = {};
  if(!keys.size) return m;
  state.records.forEach(r=>{
    if(r.voided) return;
    const k = r.orderId + '|' + r.process;
    if(!keys.has(k)) return;
    const cur = m[k];
    if(!cur || (r.date||'') > cur.date) m[k] = { date: r.date||'', qty: Number(r.qty)||0, by: r.deviceName||'' };
  });
  return m;
}

/** รายการใบย้อนแย้งใต้แถบเตือน — บอกว่า "ใบไหน ขั้นไหนเพี้ยน เกินเท่าไหร่ ใครคีย์ล่าสุด"
 *  แถบเตือนบอกแค่จำนวน ซึ่งตามต่อไม่ได้ · นี่คือส่วนที่ทำให้ตามต่อได้ (เจ้าของขอ 8 พ.ย. 2026)
 *  ⚠️ ทุกค่าที่ลง innerHTML ต้องผ่าน escapeHtml() — P/N กับชื่อขั้นซิงค์ข้ามเครื่องได้ (G3)
 *     ยกเว้นเลขที่ผ่าน numFmt() แล้ว ซึ่งเป็นตัวเลขล้วน */
function anomalyListHtml(list){
  const short = id => (PROCESS_BY_ID[id] || {}).short || id;
  const keys = new Set();
  list.forEach(x=> x.bad.forEach(b=> keys.add(x.o.id + '|' + b.p)));
  const last = lastKeyedOf(keys);
  /* เรียงเองเสมอ — ลำดับใน state.orders ต่างกันระหว่างเครื่องที่นำเข้าเองกับที่ซิงค์มา
     ⚠️ ครอบ String() ก่อน localeCompare — ตัวเลขไม่มีเมธอดนี้ รายการจะพังทั้งก้อน
     เหตุผลเต็มอยู่ที่ cmpText */
  const worst = x => Math.max.apply(null, x.bad.map(b=> b.over));
  list = list.slice().sort((a, b)=> worst(b) - worst(a)
    || String(a.o.poNo).localeCompare(String(b.o.poNo))
    || String(a.o.pn).localeCompare(String(b.o.pn)));
  const pair = b => `<u class="hi">${escapeHtml(short(b.p))}\u00A0${numFmt(b.cur)}</u> &gt; `
    + `<u>${escapeHtml(short(b.prev))}\u00A0${numFmt(b.bef)}</u> · `
    + `<b>เกิน\u00A0${numFmt(b.over)}</b>`;
  const when = (o, b) => {
    const L = last[o.id + '|' + b.p];
    if(!L) return '—';
    return `<u>${escapeHtml(fmtDateTH(L.date))}\u00A0·\u00A0${numFmt(L.qty)}</u>`
      + (L.by ? ` · <u>${escapeHtml(L.by)}</u>` : '');
  };
  return `<div class="wanl"><div class="wanh"><span>PO No.</span><span>P/N</span><span>Sub-Name</span>`
    + `<span class="r">สัปดาห์</span><span class="r">ยอดสั่ง</span>`
    + `<span>ขั้นที่เพี้ยน (สะสม)</span>`
    + `<span>รายการล่าสุดของขั้นนั้น</span></div>`
    + list.map(({ o, bad })=>`<div class="wanr" data-anom-row="${escapeHtml(String(o.id))}" data-anom-pn="${escapeHtml(String(o.pn))}">`
      + `<span><button type="button" class="lnk" data-anom-po="${escapeHtml(String(o.poNo))}"`
      + ` title="เปิดหน้าแก้ไข/ลบรายการ แล้วกรองเฉพาะใบนี้">${escapeHtml(String(o.poNo))}</button></span>`
      + `<span>${escapeHtml(String(o.pn))}</span><span>${escapeHtml(o.subName || '—')}</span>`
      + `<span class="r">${escapeHtml(String(o.week || '—'))}</span>`
      + `<span class="r">${numFmt(Number(o.orderQty) || 0)}</span>`
      + `<span>${bad.map(pair).join('<br>')}</span>`
      + `<span>${bad.map(b=> when(o, b)).join('<br>')}</span></div>`).join('')
    + `</div>`;
}

/** กดเลข PO บนรายการย้อนแย้ง -> ไปหน้าแก้ไขรายการ กรองเหลือเฉพาะใบนั้น
 *  ⚠️ **ต้องล้างช่องวันที่ ขั้น และแหล่งที่มาด้วย** ไม่ใช่แค่ใส่ช่องค้นหา
 *     ถ้ามีตัวกรองค้างอยู่จากครั้งก่อน ตารางจะว่าง แล้วคนอ่านว่า "ใบนี้ไม่มีรายการ"
 *     ทั้งที่มันถูกกรองทิ้ง ซึ่งแย่กว่าไม่มีปุ่มนี้เลย
 *  ⚠️ ไม่ตั้งช่องขั้นเป็นขั้นที่เพี้ยน — ต้องเห็นทั้งขั้นนั้นและขั้นก่อนหน้าถึงจะรู้ว่าใบไหนคีย์ผิด
 *  ไม่แตะช่อง "แสดงรายการที่ลบแล้ว" เพราะเป็นค่าที่คนตั้งไว้เอง */
function openRecordsForPo(po){
  /* ⚠️ ตั้งตัวกรอง **ก่อน** กดแท็บ — ตัวจับคลิกแท็บเรียก renderRecordEditor() ให้อยู่แล้ว
     กดก่อนแล้วค่อยตั้ง จะวาดด้วยตัวกรองเก่าหนึ่งรอบแล้ววาดใหม่อีกรอบ = เดินสมุดสองเที่ยว
     ที่ 712 ใบ / ~14,000 รายการ นั่นไม่ฟรี (ผู้ตรวจ #127 ทัก) */
  const search = document.getElementById('recFilterSearch');
  document.getElementById('recFilterDate').value = '';
  document.getElementById('recFilterProcess').value = '';
  document.getElementById('recFilterSource').value = '';
  search.value = po;
  document.querySelector('.tab-btn[data-tab="entry"]').click();
  document.getElementById('recordEditorTable').scrollIntoView({ behavior:'smooth', block:'center' });
  /* ⚠️ ปุ่มที่เพิ่งกดถูกซ่อนไปพร้อมแท็บที่คนกดมา โฟกัสจึงตกไป BODY (G2 · ผู้ตรวจ #127 รันพิสูจน์)
     คนไล่ด้วยแป้นพิมพ์ต้อง Tab จากต้นหน้าใหม่ · ส่งไปที่ช่องค้นหาซึ่งเป็นที่ที่เขากำลังจะทำงานต่อ
     กฎเดียวกับปุ่มกางรายการ · #dayProcBtns · pendingFocusOrderId */
  search.focus();
}



const MAX_CHART_DAYS = 366;


/** สร้าง label รายวัน + ยอดรวมต่อ process ต่อวัน ระหว่าง startISO–endISO (รวมทั้งสองปลาย)
 *  ไล่ด้วย addDaysISO/daysBetween (คำนวณบนสตริงล้วน) แทน new Date()+setDate() แบบเดิม
 *  เพื่อเลี่ยงปัญหา timezone drift เดียวกับที่แก้ไปแล้วตอน parse วันที่จากไฟล์ Excel */
function buildDailyTotals(startISO, endISO, subName){
  /* กรองตาม Sub-Name ผ่าน "ใบสั่งของเรคคอร์ดนั้น" เพราะเรคคอร์ดไม่ได้เก็บหน่วยไว้เอง
   * ⚠️ ดูจาก state.orders ทั้งหมด ไม่ใช่ activeOrders() — ตรงนี้ต้องเป็นการกรองหน่วยล้วน ๆ
   *    ถ้าเผลอกรองใบที่ยกเลิกออกไปด้วย กราฟตอนเลือก "ทุกหน่วย" จะไม่เท่ากับตอนไม่กรอง
   *    ซึ่งเป็นการเปลี่ยนความหมายของกราฟไปโดยไม่มีใครสั่ง */
  let subOf = null;
  if(subName){
    subOf = {};
    state.orders.forEach(o=>{ subOf[o.id] = o.subName; });
  }
  const dayCount = daysBetween(startISO, endISO)+1;
  const labels = []; const data = Object.fromEntries(PROCESSES.map(p=>[p, []]));
  for(let i=0;i<dayCount;i++){
    labels.push(addDaysISO(startISO, i));
    PROCESSES.forEach(p=>data[p].push(0));
  }
  const idxByDate = {}; labels.forEach((l,i)=>idxByDate[l]=i);
  state.records.forEach(r=>{
    if(r.voided) return;
    if(subOf && subOf[r.orderId] !== subName) return;
    if(idxByDate[r.date]!=null && data[r.process]) data[r.process][idxByDate[r.date]] += Number(r.qty)||0;
  });
  return {labels, data};
}




/* เกินกี่วันจึงเลิกวาดรายวัน แล้วรวมเป็นรายสัปดาห์ — 21 วันคือช่วงยาวที่สุดที่แท่งยังหนาพออ่าน */
const CHART_DAILY_MAX = 21;
/* หลักไมล์สำหรับหาว่าวันไหนอยู่สัปดาห์เดียวกัน — 1970-01-05 เป็นวันจันทร์ */
const MONDAY_ANCHOR = '1970-01-05';

/** รวมยอดรายวันเป็นรายสัปดาห์ (จันทร์–อาทิตย์)
 *
 *  ⚠️ ต้องยึดวันจันทร์จริง ไม่ใช่นับทีละเจ็ดวันจากวันแรกของช่วงที่เลือก
 *     ไม่งั้นเลือกช่วงต่างกันสองครั้ง แท่งตำแหน่งเดียวกันจะกินคนละชุดวัน เอามาเทียบกันไม่ได้
 *     ผลที่ตามมาคือหัวกับท้ายอาจเป็นสัปดาห์ไม่เต็ม — spans จึงเก็บช่วงวันจริงไว้ให้ tooltip บอก
 *
 *  ⚠️ หาวันในสัปดาห์ด้วย daysBetween บนสตริงล้วน ไม่ใช่ new Date().getDay()
 *     ด้วยเหตุผลเดียวกับที่ buildDailyTotals เลี่ยงไว้ — timezone drift */
function bucketWeekly(labels, data){
  const out = {labels:[], data:{}, spans:[]};
  PROCESSES.forEach(x=>out.data[x]=[]);
  let idx = -1, prevKey = null;
  labels.forEach((iso,i)=>{
    const dow = ((daysBetween(MONDAY_ANCHOR, iso) % 7) + 7) % 7;
    const monday = addDaysISO(iso, -dow);
    if(monday !== prevKey){
      prevKey = monday; idx++;
      out.labels.push(monday);
      out.spans.push({from: iso, to: iso});
      PROCESSES.forEach(x=>out.data[x].push(0));
    }
    out.spans[idx].to = iso;
    PROCESSES.forEach(x=>{ out.data[x][idx] += data[x][i]; });
  });
  return out;
}

/** วาดกราฟแท่งกลุ่มลงในกล่องที่ส่งมา — **ที่เดียวที่วาดกราฟแท่งกลุ่มของทั้งแอป**
 *
 *  แยกออกมาจากกราฟของแดชบอร์ดเมื่อ 9 พ.ย. 2026 ตอนเพิ่มหน้า "ยอดค้างรายวัน"
 *  (แท็บนั้นถูกลบทั้งแท็บเมื่อ 12 พ.ย. 2569 · ตอนนี้เหลือผู้เรียกเดียวคือหน้ายอดค้างรายวัน)
 *  ⚠️ ห้ามก๊อปไปทำชุดที่สอง — สองกราฟที่อยู่หน้าเดียวกันแต่คนละสูตร จะมีวันหน้าตาไม่ตรงกัน
 *     แล้วคนอ่านจะเทียบสองกราฟนั้นด้วยตาไม่ได้ ซึ่งเป็นเหตุผลทั้งหมดที่เอามาวางคู่กัน
 *
 *  ⚠️ สีต้องผ่าน escapeHtml() — สีของขั้นที่ไม่ใช่ห้าขั้นตั้งต้นมาจากรายการที่ซิงค์มา
 *     และ validProcessList() ไม่ตรวจช่อง color เลย · `#111" onmouseover="…` ปิด attribute
 *     แล้วแทรกของใหม่ได้ (ผู้ตรวจรันพิสูจน์บน #131)
 *     ⚠️ ที่นี่ไม่มีรู CSS เพิ่ม — สีลง `fill` ของ SVG ซึ่งไม่โหลด URL ภายนอก (ผู้ตรวจ #131 รอบ 3 รันยืนยัน)
 *        รู CSS อยู่ที่ที่เขียนสีลง `style` attribute ดู renderWipTrend() และ wtLegend()
 *
 *  labels = วัน (ISO) · data = {ขั้น: [ค่าแต่ละวัน]} · procs = ขั้นที่จะวาดจริง
 *  opts.spans = ช่วงวันจริงของแต่ละแท่งตอนรวมรายสัปดาห์ · opts.tipPrefix = คำนำหน้าใน tooltip
 */
function drawGroupedBars(wrapEl, labels, data, procs, opts){
  const o = opts || {};
  const spans = o.spans || null;
  /* ความกว้างของกราฟ = ความกว้างของกล่องที่มันอยู่ ไม่ใช่เลขตายตัว (เจ้าของสั่งเมื่อ 8 ก.ย. 2026)
   *
   * ⚠️ ของเดิมคิดจากจำนวนวัน × พิกเซลต่อวัน แล้วตรึงขั้นต่ำ 600px
   *    ช่วงสั้น (7 หรือ 14 วัน) จึงได้กราฟกว้าง 600px ค้างอยู่กลางจอกว้าง ๆ เสมอ
   *
   *    ตอนนี้ยึดความกว้างจริงของกล่องเป็นหลัก แล้วค่อยขยายเกินกล่องเมื่อช่องแคบเกินอ่าน
   *    (ต่ำกว่า minPerSlot) — กรณีนั้น .chart-wrap เลื่อนดูได้เหมือนเดิม */
  const minPerSlot = o.minPerSlot || 14;
  const avail = Math.max(320, Math.floor(wrapEl.clientWidth) || 0);
  const w = Math.max(avail, labels.length*minPerSlot);
  /* ⚠️ แถวตัวเลขรวมใต้วันที่เปิดเฉพาะผู้เรียกที่ส่ง `totals` มา (หน้ายอดค้างรายวัน)
     ⚠️ **ยังเป็นแบบเลือกเปิดอยู่ ทั้งที่ผู้เรียกทุกรายส่งมันมา** — ตั้งแต่ลบแท็บแดชบอร์ด
        (12 พ.ย. 2569) เหลือ **call site เดียว** (`wtDrawSection`) ซึ่งวาดสองกราฟ
        (`#wtWip` · `#wtDaily`) และส่ง `totals` ทั้งคู่
        ใครเอา drawGroupedBars ไปใช้ที่อื่นต้องได้กราฟเปล่า ๆ ก่อน แล้วค่อยเลือกเปิดเอง
        ไม่ใช่ได้แถวเลขรวมติดมาโดยไม่ได้สั่ง (กฎเดียวกับ `hitKey` · `wrap`)
        🚨 **เทสที่คุมข้อนี้เรียกฟังก์ชันตรง ๆ โดยไม่ส่ง `totals`** (`tests/wip-trend.spec.js`)
           ของเดิมคุมด้วยกราฟของแดชบอร์ด ซึ่งหายไปพร้อมแท็บ — เหลือคอมเมนต์อย่างเดียว
           ไม่พอ เพราะกฎที่ไม่มีกลไกคุมคือกฎที่หลุดรอบถัดไป (ผู้ตรวจ #134 รอบ 7)
     ⚠️ รวมเฉพาะ **ขั้นที่แสดงอยู่** ไม่ใช่ทุกขั้น — ปิดขั้นจากคำอธิบายสีแล้วเลขต้องเท่ากับ
        ผลบวกของแท่งที่ตาเห็น ไม่งั้นคนที่ลองบวกแท่งเองจะได้คนละเลข แล้วเลิกเชื่อทั้งกราฟ
     ⚠️ เพิ่มความสูงของ svg ไม่ใช่กินที่ของกราฟ — ลด plotH แล้วแท่งทั้งแถบเตี้ยลง
        ซึ่งสวนทางกับเรื่องที่หน้านี้ทั้งหน้าพยายามแก้ (แท่งเตี้ยอ่านไม่ออก) */
  const totals = o.totals ? labels.map((_, i)=>procs.reduce((s, x)=>s + data[x][i], 0)) : null;
  /* ⚠️ วัดจาก **ตัวเลขกับลูกคิดแยกกัน** ไม่ใช่นับจำนวนตัวอักษรคูณค่าเฉลี่ย — ลูกคิดแคบ
     กว่าตัวเลขครึ่งหนึ่ง (วัดบน Chromium ที่ 12px ตัวหนา: ตัวเลข 6.7px · ลูกคิด 3.4px)
     นับรวมกันทำให้เลขเจ็ดหลักดูกว้างเกินจริง 7px แล้วข้ามวันทิ้งทั้งที่มีที่พอ */
  const numW = totals ? Math.max(...totals.map(v=>{
    const s = numFmt(v), commas = s.length - s.replace(/,/g, '').length;
    return (s.length - commas)*6.7 + commas*3.4;
  })) : 0;
  /* 🚨 **ต้องเผื่อที่ฝั่งขวาเมื่อมีแถวเลขรวม** — เลขวางกลางช่องของวันนั้น ช่องสุดท้ายชิดขอบ `viewBox`
     พอดี ครึ่งขวาของเลขจึงล้นออกไปแล้วถูกตัด **โดยไม่มีแถบเลื่อนให้ไปดู**
     `2,000,000` เหลือ `2,000,00` ซึ่ง **ยังอ่านออกว่าเป็นเลข** คนอ่านตัวจริง (อ่านด้วยสายตา
     ไม่ได้ตีความ) จะอ่านว่ายอดวันล่าสุดตกไปสิบเท่า — แย่กว่าเลขหายทั้งตัว
     ผู้ตรวจ #133 รอบ 2 วัดได้ล้น 11px ที่จอ 819 (จอ 1024 ซูม 125% = เครื่องหน้างาน) ช่วง 21 วัน
     ⚠️ เกิดเฉพาะตอน `(จำนวนวัน−1)` หารด้วย `labelStep` ลงตัว คือวันสุดท้ายเป็นวันที่ถูกติดป้ายพอดี
        ฉาก 14 วัน (labelStep 2) ป้ายสุดท้ายเป็นวันที่ 13 จึงไม่มีทางเจอ — เทสต้องใช้ 21 วัน
     ⚠️ **แก้ด้วยการรั้ง x ของเลขตัวริมไม่พอ** — ระยะระหว่างเลขสองตัวที่จอนั้นเหลือ 11px พอดี
        รั้งเข้ามา 11px แล้วเลขสองตัวสุดท้ายจะติดกันแทน · ต้องย่อช่องทุกช่องลงเท่า ๆ กัน */
  const padR = totals ? Math.ceil(numW/2) + 2 : 0;
  const h = 220 + (totals ? 16 : 0), padL=44, padB=28 + (totals ? 16 : 0), padT=10;
  /* ⚠️ สเกลต้องคิดจากขั้นที่แสดงอยู่เท่านั้น ไม่งั้นปิดขั้นที่ยอดสูงสุดทิ้งแล้ว
     แท่งที่เหลือยังเตี้ยติดพื้นเหมือนเดิม ทั้งที่จุดประสงค์ของการปิดคือขอดูให้ชัดขึ้น */
  const maxVal = Math.max(1, ...procs.map(x=>Math.max(...data[x])));
  const plotH = h-padT-padB;
  const groupW = (w-padL-padR)/labels.length;
  /* กลุ่มกินแค่ 75% ของช่องแต่ละวัน ที่เหลือเป็นช่องว่างให้ตาแยกวันออกจากกัน
   * ⚠️ ของเดิมกลุ่มกิน 93% เหลือช่องว่างระหว่างวันแค่ 6.7% แท่งทั้งแถบจึงอ่านเป็นพืดเดียว
   *    สูตรนี้คิดกลับจากความกว้างที่กลุ่มควรกิน จึงชดเชยให้เองเมื่อขั้นถูกซ่อนไปบางขั้น */
  const GROUP_FILL = 0.75;
  const barW = Math.max(2, Math.min(28, GROUP_FILL*groupW/(1.15*procs.length - 0.15)));
  const gap = Math.max(0.5, barW*0.15);

  /* แถบพื้นหลังสลับช่องเว้นช่อง — ตัวช่วยที่สองในการแยกกลุ่ม สำคัญตอนแท่งเตี้ยจนแทบไม่มีอะไรให้เกาะ */
  let bands='';
  labels.forEach((lab,i)=>{
    if(i % 2 === 0) return;
    bands += `<rect x="${(padL+i*groupW).toFixed(1)}" y="${padT}" width="${groupW.toFixed(1)}" height="${plotH}" fill="#f1f5f9"/>`;
  });

  let grid='';
  for(let g=0; g<=4; g++){
    const val = Math.round(maxVal*g/4);
    const y = padT+plotH-(val/maxVal)*plotH;
    grid += `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${w-padR}" y2="${y.toFixed(1)}" stroke="#e2e6ed" stroke-width="1"/><text x="${padL-6}" y="${(y+3).toFixed(1)}" font-size="10" text-anchor="end" fill="#6b7280">${val}</text>`;
  }
  let bars='', hits='';
  // ตำแหน่งซ้าย-ขวาของแต่ละขั้นในกลุ่ม คิดจากจำนวนขั้นที่แสดงอยู่ กลุ่มจึงอยู่กลางช่องเสมอ
  const series = procs.map((key,i)=>[key, PROCESS_COLORS[key], i - (procs.length-1)/2]);
  // ป้ายกำกับแกน X ถี่เกินไปจะทับกันเมื่อช่วงยาว — เว้นระยะให้เหลือไม่เกิน ~18 ป้าย
  /* ⚠️ เลขรวมกว้างกว่าวันที่หลายเท่า (ยอดค้างของจริงถึงเจ็ดหลัก) ด่าน "ไม่เกิน ~18 ป้าย"
     จึงไม่พอ ต้องคิดจาก **ความกว้างจริงของเลขที่ยาวที่สุด** (`numW` ข้างบน) ด้วย
     ไม่งั้นเลขของวันที่ติดกันเกยกันจนอ่านไม่ออกทั้งแถว · ยอมโชว์น้อยวันแต่อ่านออก
     ดีกว่าโชว์ครบแล้วอ่านไม่ได้เลย · เลขของ **ทุกวัน** ยังอ่านได้ครบจากป้ายตอนเอาเมาส์ชี้
     และจากการย่อช่วงวันลง · บวก 5px เป็นช่องว่างขั้นต่ำระหว่างเลขของวันที่ติดกัน */
  const labelStep = Math.max(1, Math.ceil(labels.length/18), numW ? Math.ceil((numW + 5)/groupW) : 1);
  labels.forEach((lab,i)=>{
    const gx = padL + i*groupW + groupW/2;
    // แท่งรายสัปดาห์ต้องบอกช่วงวันจริงของมัน เพราะหัวกับท้ายอาจเป็นสัปดาห์ไม่เต็ม
    const when = spans ? `${fmtDateTH(spans[i].from)}–${fmtDateTH(spans[i].to)}` : lab;
    series.forEach(([key,color,offsetIdx])=>{
      const val = data[key][i];
      const barH = (val/maxVal)*plotH;
      const x = gx + offsetIdx*(barW+gap) - barW/2;
      const y = padT+plotH-barH;
      bars += `<rect data-proc="${key}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${barH.toFixed(1)}" fill="${escapeHtml(color)}" rx="1.5"><title>${when} ${escapeHtml((o.tipPrefix||'') + PROCESS_LABELS[key])}: ${numFmt(val)}</title></rect>`;
    });
    /* ช่องรับเมาส์เป็น "ทั้งวัน" ไม่ใช่ทีละแท่ง — แท่งกว้างไม่กี่พิกเซล จิ้มไม่โดน
       เปิดเฉพาะผู้เรียกที่ส่ง hitKey มา (ตอนนี้คือหน้ายอดค้างรายวันหน้าเดียว) */
    if(o.hitKey){
      hits += `<rect class="wthit" data-wt-tip="day" data-wt-key="${o.hitKey}" data-wt-i="${i}"`
           + ` x="${(padL+i*groupW).toFixed(1)}" y="${padT}" width="${groupW.toFixed(1)}" height="${plotH}"/>`;
    }
    if(i % labelStep === 0){
      bars += `<text x="${gx.toFixed(1)}" y="${h-(totals ? 24 : 8)}" font-size="10" text-anchor="middle" fill="#6b7280">${lab.slice(5)}</text>`;
      /* เลขรวมตัวโตกว่าและเข้มกว่าวันที่ เพราะเป็นสิ่งที่เจ้าของขอให้ "อ่านได้ชัดไปเลย"
         ไม่ใช่ของประกอบวันที่ (เจ้าของสั่ง 11 พ.ย. 2569) */
      if(totals) bars += `<text x="${gx.toFixed(1)}" y="${h-7}" font-size="12" font-weight="700"`
        + ` text-anchor="middle" fill="#1f2937">${numFmt(totals[i])}</text>`;
    }
  });
  /* ต้องมีคำกำกับหัวแถว ไม่งั้นเลขสองชั้นใต้แกนอ่านได้ว่าเป็นวันที่กับอะไรก็ไม่รู้
     วางที่เดียวกับป้ายของแกน Y (ชิดขวาที่ padL) จึงอ่านเป็นหัวแถวของมันเอง */
  /* ⚠️ ที่จอแคบ ช่องของหนึ่งวันแคบกว่าตัวเลข เลขของวันแรกจึงล้ำมาทับคำว่า "รวม"
     กลายเป็น "รว2,435,027" อ่านไม่ออกทั้งคู่ ซึ่งแย่กว่าไม่มีคำกำกับเลย
     กรณีนั้นตัดคำกำกับทิ้ง — คำอธิบายที่พับไว้ใต้หัวข้อบอกไว้อยู่แล้วว่าแถวนั้นคือผลรวมของขั้นที่แสดงอยู่
     (ประโยคนั้นเคยอยู่ใต้กราฟ · ย้ายขึ้นไปอยู่ใน `<details class="wtexp">` เมื่อ 12 พ.ย. 2569) */
  const totLab = totals && (groupW - numW)/2 >= -4
    ? `<text x="${padL-6}" y="${h-7}" font-size="10" text-anchor="end" fill="#6b7280">รวม</text>` : '';
  const svg = `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${bands}${grid}${bars}${hits}${totLab}</svg>`;
  wrapEl.innerHTML = o.wrap ? `<div class="chart-wrap">${svg}</div>` : svg;
}


/* ---------- ยอดค้างรายวัน (แท็บใหม่ · เจ้าของสั่ง 9 พ.ย. 2026) ----------
 *
 * คนอ่านตัวจริงขอ "ยอดค้างที่เปลี่ยนไปในแต่ละวัน เหมือนกราฟยอดผลิต"
 * ทำเป็นแท็บแยกไว้ก่อนเพื่อให้เลือกได้ · เจ้าของเลือกแล้วเมื่อ 12 พ.ย. 2569 และสั่งลบแท็บแดชบอร์ดทิ้งทั้งแท็บ
 *
 * ⚠️ สามกราฟบนหน้านี้ใช้ชุดขั้นไม่เท่ากัน และนั่นถูกแล้ว
 *    · จำนวน PO และ ยอดผลิตรายวัน → PROCESSES (ทุกขั้น) เพราะทุกขั้นมีช่องให้คีย์ยอด
 *    · ยอดค้างรายวัน              → MAIN_PROCESSES เพราะของค้างคิดจาก "ขั้นก่อนหน้า ลบ ขั้นนี้"
 *      ซึ่งขั้นนับแยกไม่มีขั้นก่อนหน้า และไม่ได้ส่งต่อให้ขั้นไหน (A3 · A5)
 *    มีข้อความกำกับไว้บนหน้าแล้ว ไม่งั้นคนนับแท่งแล้วคิดว่าขั้นหนึ่งหายไป
 */

/** กี่ใบที่ยัง "ทำขั้นนั้นไม่เสร็จ" ณ วันนี้
 *  = เกณฑ์เดียวกับช่อง "ซ่อนที่เสร็จแล้ว" ของหน้าคีย์ยอดรายวัน (`cum >= orderQty` คือเสร็จ)
 *    เลขนี้จึงเท่ากับจำนวนแถวที่เหลือบนหน้านั้นเสมอ ซึ่งเป็นสิ่งที่เจ้าของขอให้ตรงกัน
 *  ⚠️ ตรงกับหน้านั้นเป๊ะทุกค่าที่เกิดขึ้นจริง (`''` `0` `null` และสตริงตัวเลข)
 *     ต่างกันเฉพาะตอน `orderQty` **หายไปทั้งฟิลด์** ซึ่งที่นั่นได้ `cum>=undefined` = NaN = ยังไม่เสร็จ
 *     ส่วนที่นี่ `Number(undefined)||0` = 0 = เสร็จแล้ว · **ระบบสร้างข้อมูลแบบนั้นเองไม่ได้**
 *     ตัวอ่านไฟล์แผนทิ้งแถวที่ยอดไม่ใช่เลขบวก และที่ซิงค์มาได้ `''` (ผู้ตรวจ #131 รอบ 4)
 *  ⚠️ เลขนี้ **มากขึ้นเรื่อย ๆ ตามลำดับของสาย** เพราะใบที่ยังทำขั้นก่อนหน้าไม่เสร็จ
 *     ก็ยังทำขั้นหลังไม่เสร็จด้วยแน่นอน · **ห้ามเอามาบวกกัน** และห้าม "แก้" ให้มันลดลง */
function poNotDoneNow(subName){
  const cum = buildCumMap(state.records);
  const out = {};
  PROCESSES.forEach(p=>out[p] = 0);
  activeOrders().forEach(o=>{
    if(subName && o.subName !== subName) return;
    const c = cum[o.id] || emptyCum();
    const q = Number(o.orderQty)||0;
    PROCESSES.forEach(p=>{ if((c[p]||0) < q) out[p]++; });
  });
  return out;
}

/** ยอดค้างหน้าแต่ละขั้น ณ **สิ้นวัน** ของทุกวันในช่วง — คิดสดจากสมุดยอด ไม่ได้เก็บไว้ที่ไหน
 *
 *  ค้างหน้าขั้นแรก  = ยอดสั่ง − ยอดสะสมของขั้นแรก
 *  ค้างหน้าขั้นถัดไป = ยอดสะสมของขั้นก่อนหน้า − ยอดสะสมของขั้นนั้น
 *
 *  ⚠️ **ต้องกรองด้วย importedAt** — ใบที่เพิ่งนำเข้าเมื่อวาน ห้ามไปโผล่เป็นของค้างของเดือนที่แล้ว
 *     ไม่งั้นจอเล่าอดีตด้วยข้อมูลของอนาคต (C1) และกราฟจะกระโดดทั้งเส้นทุกครั้งที่นำเข้าไฟล์ใหม่
 *     ใบที่ไม่มี importedAt (ข้อมูลเก่ามาก) ถือว่ามีมาตั้งแต่ต้น ดีกว่าทำให้มันหายทั้งใบ
 *  ⚠️ **ครอบ Math.min(สะสม, orderQty) ต่อใบ** ไม่งั้นใบที่คีย์เกินยอดสั่ง
 *     จะดันยอดค้างของขั้นถัดไปให้ติดลบ แล้วแท่งหายไปเฉย ๆ โดยไม่มีอะไรฟ้อง
 *  ⚠️ เดินทีละวันจากยอดก่อนเริ่มช่วง ไม่ใช่คิดใหม่ทั้งก้อนทุกวัน — ที่ 712 ใบ × 90 วัน
 *     แบบหลังคือการไล่ records ทั้งหมด 90 รอบ */
/** วันตามปฏิทิน**ของเครื่อง** จาก timestamp ISO ซึ่งเก็บเป็น UTC
 *  ⚠️ ตัดสิบตัวแรกตรง ๆ ไม่ได้ — ไทยเป็น UTC+7 ใบที่นำเข้าก่อนเจ็ดโมงเช้าจะได้วันของเมื่อวาน
 *     แล้วโผล่ในกราฟเร็วกว่าจริงหนึ่งวัน (ผู้ตรวจ #131 รอบ 2)
 *  ⚠️ ค่าที่แปลงไม่ได้ ตกกลับไปใช้สิบตัวแรก ดีกว่าทำให้ใบนั้นหายทั้งใบ */
function localDayOf(ts){
  const s = String(ts == null ? '' : ts);
  if(!s) return '';
  const d = new Date(s);
  return isNaN(d.getTime()) ? s.slice(0,10) : isoLocal(d);
}

/** ยอดค้างหน้าแต่ละขั้นของ **ใบเดียว** — บวกเข้า `acc` แล้วคืน `acc` ตัวเดิม
 *  `q` = ยอดสั่งที่เป็นตัวเลขแล้ว (`Number(orderQty)||0`) · `cumArr` = ยอดสะสมเรียงตาม MAIN_PROCESSES
 *  ขั้นแรก = ยอดสั่ง − ที่ทำเสร็จ · ขั้นถัดไป = ที่ไหลเข้ามา − ที่ทำเสร็จ
 *
 *  🔒 **สูตรเดียวของ "ค้างหน้าขั้น" ทั้งแอป** (11 ธ.ค. 2569) — `wipDailySeries()` กับกราฟรายใบ
 *     ของรายการใบที่ยังส่งไม่ครบ (`wtDueData()`) เรียกตัวนี้ร่วมกัน · เขียนชุดที่สองเมื่อไหร่
 *     ผลรวมรายใบกับกราฟยอดค้างรายวันจะหลุดจากกันโดยไม่มีอะไรฟ้อง (A1 · A3)
 *  ⚠️ บวกเข้าอาร์เรย์ที่ส่งมา ไม่คืนอาร์เรย์ใหม่ — `wipDailySeries()` เรียกมัน ใบ × วัน
 *     (712 × 90 รอบที่ช่วง 90 วัน) สร้างอาร์เรย์ใหม่ทุกรอบโดยไม่จำเป็น
 *  ⚠️ ไม่ได้กรอง voided เอง — ผู้เรียกต้องส่งยอดสะสมที่ข้าม record ที่ยกเลิกแล้วมา (A1) */
function wipFlowAdd(q, cumArr, acc){
  let prev = q;
  for(let s=0; s<cumArr.length; s++){
    /* ⚠️ ของที่ไหลต่อไปขั้นถัดไป ต้องไม่เกินของที่ไหลเข้ามา
       ใบที่ข้อมูลย้อนแย้ง (คีย์ขั้นหลังมากกว่าขั้นหน้า) ถ้าไม่ครอบตรงนี้
       ยอดค้างรวมทุกขั้นจะโตเกินยอดสั่งของใบนั้น ซึ่งเป็นเลขที่ไม่มีอยู่จริง
       ความย้อนแย้งมีแถบฟ้องของมันเองอยู่บนหน้านี้แล้ว (#wtAnom · hasOrderAnomaly) */
    const done = Math.min(cumArr[s], q, prev);
    acc[s] += prev - done;
    prev = done;
  }
  return acc;
}

function wipDailySeries(startISO, endISO, subName){
  const mains = MAIN_PROCESSES;
  const orders = activeOrders().filter(o=> !subName || o.subName === subName);
  const pos = {};
  orders.forEach((o,i)=>{ pos[o.id] = i; });
  const qty = orders.map(o=> Number(o.orderQty)||0);
  const cum = orders.map(()=> mains.map(()=>0));

  const byDate = {};
  const firstRec = {};   // ดัชนีใบ -> วันของ record แรกสุดของใบนั้น
  state.records.forEach(r=>{
    if(r.voided) return;
    const i = pos[r.orderId];
    if(i == null) return;
    /* ⚠️ จำวันแรกสุด **ก่อน** คัดขั้น — record ของขั้นนับแยกก็เป็นหลักฐานว่าใบนี้มีอยู่แล้ว */
    if(firstRec[i] == null || r.date < firstRec[i]) firstRec[i] = r.date;
    const sIdx = mains.indexOf(r.process);
    if(sIdx < 0) return;
    (byDate[r.date] || (byDate[r.date] = [])).push([i, sIdx, Number(r.qty)||0]);
  });

  /* วันที่ถือว่าใบนี้ "มีอยู่แล้ว" = วันที่นำเข้า **หรือวันของ record แรกสุด แล้วแต่อันไหนก่อน**
   *
   * ⚠️ เอา importedAt อย่างเดียวไม่ได้ · เครื่องที่สองนำเข้าไฟล์แผนเองก่อนเคยซิงค์ใบนั้นลงมา
   *    จะได้ importedAt เป็นวันนี้ แล้ว push ทับทุกเครื่อง (mergeRowsInto ตัดสินด้วย updatedAt
   *    ซึ่งของเครื่องที่นำเข้าทีหลังใหม่กว่าเสมอ) · ผลคือ **ใบนั้นมียอดที่คีย์ไว้เมื่อห้าวันก่อน
   *    แต่กราฟยอดค้างขึ้นศูนย์ทั้งแถบ** ส่วนกราฟยอดผลิตข้างล่างขึ้นยอดของวันนั้น
   *    อ่านคู่กันได้ว่า "วันนั้นผลิต 300 แต่ของค้างไม่ขยับ" ซึ่งเป็นการขัดกันเองของสองกราฟ
   *    ที่หน้านี้วางคู่กันมาเพื่อให้อ่านด้วยกัน (ผู้ตรวจ #131 รอบ 5 รันวัดได้)
   *
   * ⚠️ **ยังรักษาด่าน C1 ไว้ครบ** — ใบที่เพิ่งนำเข้าและยังไม่เคยคีย์อะไรเลย ไม่มี record
   *    จึงยังใช้ importedAt เหมือนเดิม ไม่โผล่ย้อนหลัง */
  /* ⚠️ ครอบไม่ให้เกินวันนี้ — นาฬิกาของอีกเครื่องล้ำแล้วนำเข้าไฟล์แผน จะได้ importedAt เป็นวันหน้า
     แล้ว **ใบนั้นหายจากกราฟทั้งแถบรวมวันนี้** ทั้งที่ของมันยังค้างอยู่จริง
     (ผู้ตรวจ #131 รอบ 6 รันวัดได้ ตอนนั้นเทียบกับหัวเลข "ยังไม่ได้ส่ง" ของแดชบอร์ดซึ่งถูกลบไปแล้ว) */
  const today = todayISO();
  const born = orders.map((o,i)=>{
    const imp = localDayOf(o.importedAt);
    if(!imp) return '';
    const b = (firstRec[i] && firstRec[i] < imp) ? firstRec[i] : imp;
    return b > today ? today : b;
  });
  // ยอดก่อนวันแรกของช่วง บวกเข้าไปก่อน — กราฟจึงเริ่มจากสภาพจริง ไม่ใช่จากศูนย์
  Object.keys(byDate).forEach(d=>{
    if(d < startISO) byDate[d].forEach(([i,sIdx,q])=>{ cum[i][sIdx] += q; });
  });

  const labels = [];
  const data = {};
  mains.forEach(p=>data[p] = []);
  const days = daysBetween(startISO, endISO) + 1;
  for(let k=0; k<days; k++){
    const iso = addDaysISO(startISO, k);
    labels.push(iso);
    (byDate[iso]||[]).forEach(([i,sIdx,q])=>{ cum[i][sIdx] += q; });
    const tot = mains.map(()=>0);
    for(let i=0; i<orders.length; i++){
      if(born[i] && born[i] > iso) continue;
      wipFlowAdd(qty[i], cum[i], tot);
    }
    mains.forEach((p,sIdx)=>data[p].push(tot[sIdx]));
  }
  return {labels, data};
}

/** รวมยอดค้างเป็นรายสัปดาห์ — **เอาค่าของวันสุดท้ายในสัปดาห์ ไม่ใช่ผลบวก**
 *  ⚠️ ห้ามใช้ bucketWeekly() กับยอดค้าง · ตัวนั้นบวกทุกวันเข้าด้วยกันซึ่งถูกสำหรับ "ยอดที่ทำได้"
 *     แต่ยอดค้างเป็นของที่กองอยู่ ไม่ใช่ของที่ทำได้ บวกเจ็ดวันแล้วได้เลขที่ไม่มีความหมายอะไรเลย
 *     (และสูงกว่าความจริงเจ็ดเท่า) */
function bucketWeeklyLast(labels, data, procs){
  const out = {labels:[], data:{}, spans:[]};
  procs.forEach(x=>out.data[x]=[]);
  let idx = -1, prevKey = null;
  labels.forEach((iso,i)=>{
    const dow = ((daysBetween(MONDAY_ANCHOR, iso) % 7) + 7) % 7;
    const monday = addDaysISO(iso, -dow);
    if(monday !== prevKey){
      prevKey = monday; idx++;
      out.labels.push(monday);
      out.spans.push({from: iso, to: iso});
      procs.forEach(x=>out.data[x].push(0));
    }
    out.spans[idx].to = iso;
    procs.forEach(x=>{ out.data[x][idx] = data[x][i]; });
  });
  return out;
}

/** กราฟแท่งเดี่ยวต่อขั้น (ภาพนิ่งวันนี้) — ใช้กับจำนวน PO
 *  มีเลขกำกับบนหัวแท่ง เพราะกราฟนี้มีแค่หกเจ็ดแท่ง จึงมีที่ว่างพอ และคนอ่านอายุ 60+ */
function drawStageBars(wrapEl, procs, values){
  const avail = Math.max(320, Math.floor(wrapEl.clientWidth) || 0);
  /* ⚠️ ช่องขั้นต่ำต่อขั้นต้องพอให้ **ทุกขั้นอยู่ในกรอบที่จอ 1024** ซึ่งเป็นจอของเครื่องหน้างาน
     ใบนี้ย่อกราฟเหลือครึ่งจอตามที่เจ้าของสั่ง กล่องจึงเหลือ ~462px · ของเดิม 110px/ขั้น
     ทำให้ 7 ขั้นกินไปถึง 770px แล้ว Inspection กับ ส่งของ **อยู่นอกกรอบตั้งแต่เปิดมา**
     มีแถบเลื่อนให้ก็จริง แต่กราฟนี้เป็นภาพนิ่งที่มีไว้ "กวาดตาครั้งเดียว" ของคนอ่านอายุ 60+
     และแท่งส่งของคือแท่งที่ตอบว่ายังส่งไม่ครบกี่ใบ (ผู้ตรวจ #132 รอบ 8 วัดได้ 770 ใน 462)
     56px/ขั้น → 7 ขั้นกิน 392px พอดีกับกล่องตั้งแต่จุดตัดสองคอลัมน์ (900px) ขึ้นไป
     ⚠️ ฟังก์ชันนี้ถูกเรียกที่ #wtPo ที่เดียว */
  const w = Math.max(avail, procs.length*56);
  const h = 220, padL=44, padB=30, padT=20;
  const maxVal = Math.max(1, ...procs.map(p=>values[p]||0));
  const plotH = h-padT-padB;
  const slotW = (w-padL)/procs.length;
  const barW = Math.min(64, slotW*0.5);
  let out = '';
  for(let g=0; g<=4; g++){
    const val = Math.round(maxVal*g/4);
    const y = padT+plotH-(val/maxVal)*plotH;
    out += `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${w}" y2="${y.toFixed(1)}" stroke="#e2e6ed" stroke-width="1"/><text x="${padL-6}" y="${(y+3).toFixed(1)}" font-size="10" text-anchor="end" fill="#6b7280">${val}</text>`;
  }
  let hits = '';
  procs.forEach((p,i)=>{
    const v = values[p]||0;
    const gx = padL + i*slotW + slotW/2;
    /* ช่องรับเมาส์เต็มความสูงของช่อง ไม่ใช่เฉพาะตัวแท่ง — แท่งเตี้ย ๆ จิ้มไม่โดน
       ⚠️ ต้องวางหลังแท่งทั้งหมดใน DOM ไม่งั้นแท่งทับช่องรับเมาส์ */
    hits += `<rect class="wthit" data-wt-tip="one" data-wt-name="${escapeHtml(PROCESS_LABELS[p])}"`
         + ` data-wt-color="${escapeHtml(PROCESS_COLORS[p])}" data-wt-unit="ใบ" data-wt-v="${v}"`
         + ` data-wt-sub="ยังทำขั้นนี้ไม่เสร็จ" x="${(padL+i*slotW).toFixed(1)}" y="${padT}"`
         + ` width="${slotW.toFixed(1)}" height="${plotH}"/>`;
    const barH = (v/maxVal)*plotH;
    const y = padT+plotH-barH;
    out += `<rect data-proc="${p}" x="${(gx-barW/2).toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${barH.toFixed(1)}" fill="${escapeHtml(PROCESS_COLORS[p])}" rx="1.5">`
         + `<title>${escapeHtml(PROCESS_LABELS[p])} ยังไม่เสร็จ: ${numFmt(v)} ใบ</title></rect>`
         + `<text x="${gx.toFixed(1)}" y="${(y-6).toFixed(1)}" font-size="13" font-weight="700" text-anchor="middle" fill="#1f2937">${numFmt(v)}</text>`
         /* ⚠️ ใช้ชื่อสั้น ไม่ใช่ชื่อเต็ม — ช่องกว้าง ~56px ชื่อเต็มอย่าง "Winding/Trimming"
            จะทับช่องข้าง ๆ · ชื่อเต็มยังอ่านได้ที่คำอธิบายสีเหนือกราฟ และในป้ายตอนเอาเมาส์ชี้
            จึงไม่มีข้อมูลหาย (ของเดิมเป็นชื่อเต็มตอนกราฟยังกินเต็มจอ) */
         + `<text x="${gx.toFixed(1)}" y="${h-10}" font-size="10" text-anchor="middle" fill="#6b7280">${escapeHtml((PROCESS_BY_ID[p] || {}).short || PROCESS_LABELS[p])}</text>`;
  });
  wrapEl.innerHTML = `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${out}${hits}</svg>`;
}

/* ---------- หน้า "ยอดค้างรายวัน": ตัวกรองของหน้านี้เอง ----------
 *
 * 🔒 **Sub-Name เป็นของหน้านี้เอง ไม่ได้ยืมของแดชบอร์ดแล้ว** (เจ้าของสั่ง 11 พ.ย. 2569)
 *    เหตุผลเดิมที่ยืมมาคือ "ไม่เพิ่มค่าที่ต้องเก็บใหม่" แต่คนอ่านตัวจริงต้องข้ามไปอีกแท็บ
 *    แล้วกลับมา ซึ่งเป็นสิ่งที่เขาทำไม่ได้ · **อันเดียวคุมทั้งหน้า** ตามที่สั่ง —
 *    กราฟ PO · โดนัท · รายการใบที่เลยกำหนด · แถบย้อนแย้ง · และกราฟล่างทั้งสอง
 *    ถ้าบางที่กรองบางที่ไม่กรอง คนเอาสองที่มาเทียบจะสรุปว่ายอดไม่ตรง ทั้งที่ทั้งคู่ถูก
 *    (หลักเดียวกับที่แดชบอร์ดถูกทำให้ทั้งหน้าใช้ค่าเดียวกันเมื่อ 8 ก.ย. 2026)
 *
 * 🔒 **ช่วงวันแยกของแต่ละ section** (เจ้าของสั่ง 11 พ.ย. 2569) — เดิมใช้ของแดชบอร์ดร่วมกันทั้งหน้า
 *    ⚠️ ผลพ่วงที่ต้องฟ้อง: สองกราฟล่างถูกวางคู่กันเพื่อ **กวาดตาลงมาอ่านทีละวัน**
 *       ตั้งช่วงไม่เท่ากันเมื่อไหร่ คอลัมน์ก็ไม่ตรงกัน การอ่านคู่กันกลายเป็นการอ่านผิด
 *       จึงมีแถบเหลืองขึ้นเองเมื่อสองช่วงต่างกัน (#wtDiff) **ห้ามถอด**
 *
 * ⚠️ ทั้งสองอย่าง **ไม่เก็บลง state** เหมือนตัวกรองอื่นของหน้านี้ (E1–E4)
 *    เปิดโปรแกรมใหม่เริ่มที่ "ทั้งหมด" และ 14 วันเสมอ
 */
function wtSubName(){
  const el = document.getElementById('wtSubFilter');
  return el ? el.value : '';
}

const WT_DEFAULT_DAYS = 14;
const wtRange = {wip: null, daily: null};
const wtMode  = {wip: 'group', daily: 'group'};
/** ชุดที่วาดอยู่จริงของแต่ละ section — ป้ายตอนเอาเมาส์ชี้อ่านจากตรงนี้ */
const wtCur   = {wip: null, daily: null};
const WT_IDS  = {wip: {from:'wtWipFrom', to:'wtWipTo', cap:'wtCaption', body:'wtWip', legend:'wtWipLegend'},
                 daily:{from:'wtDailyFrom', to:'wtDailyTo', cap:'wtDailyCaption', body:'wtDaily', legend:'wtDailyLegend'}};

function wtSetRange(key, days){
  const endISO = todayISO();
  wtRange[key] = {startISO: addDaysISO(endISO, -(days - 1)), endISO};
}
/** อ่านช่วงจากช่องวันที่ แล้วตรวจ — คืน {error} เมื่อใช้ไม่ได้ ไม่เดาค่าให้ */
function wtReadRange(key){
  const startISO = document.getElementById(WT_IDS[key].from).value;
  const endISO = document.getElementById(WT_IDS[key].to).value;
  if(!startISO || !endISO) return {error: 'เลือกทั้ง "จากวันที่" และ "ถึงวันที่"'};
  if(startISO > endISO) return {error: 'ช่วงวันกลับข้าง — "จากวันที่" อยู่หลัง "ถึงวันที่" จึงไม่มีวันไหนเข้าเงื่อนไขเลย'};
  if(daysBetween(startISO, endISO) + 1 > MAX_CHART_DAYS) return {error: `ช่วงเวลายาวเกินไป (สูงสุด ${MAX_CHART_DAYS} วัน)`};
  return {startISO, endISO};
}
function wtSyncInputs(key){
  const r = wtRange[key];
  document.getElementById(WT_IDS[key].from).value = r.startISO;
  document.getElementById(WT_IDS[key].to).value = r.endISO;
  const n = daysBetween(r.startISO, r.endISO);
  document.querySelectorAll(`.wtrng[data-rng="${key}"] button`).forEach(b=>{
    // ไฮไลต์ปุ่มสำเร็จรูปเฉพาะตอนช่วงตรงกับมันเป๊ะ และจบที่วันนี้
    b.setAttribute('aria-pressed', String(n != null && n + 1 === +b.dataset.days && r.endISO === todayISO()));
  });
}
/** ⚠️ ช่วงวันต่างกัน = อ่านคู่กันทีละวันไม่ได้อีก — ต้องบอก ไม่ใช่ปล่อยเงียบ */
function wtRenderDiff(){
  const el = document.getElementById('wtDiff');
  const a = wtRange.wip, b = wtRange.daily;
  // ฝั่งไหนช่วงใช้ไม่ได้ ก็ไม่มีอะไรให้เทียบ — ข้อความของฝั่งนั้นบอกอยู่แล้วว่าผิดตรงไหน
  if(a.invalid || b.invalid){ el.hidden = true; return; }
  const same = a.startISO === b.startISO && a.endISO === b.endISO;
  el.hidden = same;
  if(!same) el.innerHTML = '<span>⚠️</span><div><b>ช่วงวันของสองกราฟล่างไม่เท่ากัน</b> — '
    + `ยอดค้าง ${escapeHtml(fmtDateTH(a.startISO))} – ${escapeHtml(fmtDateTH(a.endISO))} · `
    + `ยอดผลิต ${escapeHtml(fmtDateTH(b.startISO))} – ${escapeHtml(fmtDateTH(b.endISO))} · `
    + 'คอลัมน์จึงไม่ตรงกัน <b>กวาดตาลงมาอ่านคู่กันทีละวันไม่ได้</b></div>';
}

/** คำอธิบายสีของ section หนึ่ง — ของใครของมัน บอกเฉพาะขั้นที่กราฟนั้นวาดจริง
 *  ⚠️ แถบเดียวรวมบนสุดเคยบอกครบเจ็ดขั้น ทั้งที่กราฟยอดค้างวาดแค่ขั้นในสาย (A3)
 *  ⚠️ สีต้องผ่าน escapeHtml() — ลง style attribute และ validProcessList() ไม่ตรวจช่อง color (G3) */
function wtLegend(elId, procs, key){
  const hidden = key ? wtHidden[key] : null;
  const el = document.getElementById(elId);
  /* ⚠️ จำปุ่มที่โฟกัสค้างไว้ก่อนวาดทับ แล้วคืนให้ — ไม่ใช่แค่ตอนกด
     ซิงค์อัตโนมัติเรียก renderWipTrend() ทุก 20 วิ คนที่ Tab มาค้างบนชื่อขั้นจะตกไป BODY
     เองโดยไม่ได้กดอะไร (G2 · ผู้ตรวจ #132 รอบ 2 วัดได้ BUTTON/winding → BODY) */
  const act = document.activeElement;
  const wasProc = act && el.contains(act) && act.dataset ? act.dataset.proc : null;
  el.innerHTML = procs.map(x=>{
    const off = hidden && hidden.has(x);
    const col = `<i style="background:${escapeHtml(PROCESS_COLORS[x])}"></i>${escapeHtml(PROCESS_LABELS[x])}`;
    return key
      ? `<button type="button" class="legend-item${off ? ' off' : ''}" data-wt-lg="${key}" data-proc="${x}"`
        + ` aria-pressed="${off ? 'false' : 'true'}" title="${off ? 'กดเพื่อแสดงขั้นนี้' : 'กดเพื่อซ่อนขั้นนี้'}">${col}</button>`
      : `<span class="legend-item" style="cursor:default">${col}</span>`;
  }).join('');
  /* ⚠️ คอมเมนต์เดิมตรงนี้เขียนว่า "id ของขั้นไม่ได้กรองอักขระ" — **ไม่จริง**
     `validProcessList()` บังคับ /^[a-z][a-z0-9_]{1,23}$/ และทุกทางที่เรียก `applyProcessList()`
     ผ่าน `composeProcesses()` · `data-proc="${p}"` ข้างบนที่ไม่ escape จึงปลอดภัย **เพราะด่านนั้น**
     ไม่ใช่เพราะโชค · `CSS.escape` ที่นี่เป็นด่านชั้นสอง เผื่อวันหนึ่งด่าน id ถูกผ่อน (G3)
     เขียนเหตุผลผิดไว้ก็เท่ากับทำให้คนถัดไปเชื่อว่าด่านนั้นไม่มี (ผู้ตรวจ #132 รอบ 7) */
  if(wasProc){
    const back = el.querySelector(`[data-proc="${CSS.escape(wasProc)}"]`);
    if(back) back.focus();
  }
}
const wtHidden = {wip: new Set(), daily: new Set()};
/** ขั้นที่จะวาดจริงของ section นี้ — และ **ทำให้ `wtHidden` ตรงกับของที่วาดเสมอ**
 *
 *  🚨 คำอธิบายสีวาดจาก `wtHidden` ส่วนกราฟวาดจากค่าที่คืนตรงนี้ · สองอย่างต้องตรงกันเสมอ
 *     ไม่งั้นได้จอที่ขัดกับตัวเอง — ปุ่มขีดฆ่าทั้งแถวขณะที่กราฟยังวาดครบ
 *  ⚠️ รายการขั้นเปลี่ยนกลางทางได้ผ่านการซิงค์ · id ที่ถูกซ่อนไปแล้วจะค้างใน Set
 *     แล้วนับรวมในด่าน "ต้องเหลืออย่างน้อยหนึ่งขั้น" ทั้งที่ไม่มีขั้นนั้นอยู่จริง
 *  ⚠️ ตกกลับแล้วต้องล้าง Set ด้วย ไม่ใช่แค่คืน all — ไม่งั้นปุ่มยังขีดฆ่าอยู่ทั้งแถว
 *     (ผู้ตรวจ #132 รอบ 6 รันเจอทางซิงค์ · อาการเดียวกับที่รอบ 2 บล็อกไว้ทางการกด) */
function wtProcs(key, all){
  Array.from(wtHidden[key]).forEach(x=>{ if(!all.includes(x)) wtHidden[key].delete(x); });
  const vis = all.filter(x=>!wtHidden[key].has(x));
  if(vis.length) return vis;
  wtHidden[key].clear();
  return all.slice();
}

/* ---------- ภาพนิ่งวันนี้: ใบที่ยังไม่เสร็จ แบ่งตามสถานะเวลา ----------
 *
 * ⚠️ **ห้ามแบ่งตามขั้น** — กราฟแท่งข้าง ๆ ก็เป็นเลขรายขั้น แต่คนละเกณฑ์
 *    (แท่ง = ใบเดียวนับได้หลายขั้น · อันนี้ = ใบละช่องเดียว) ขั้นเดียวกันจะได้สองเลข
 *    เจ้าของทักเองว่าคนอ่านจะสรุปว่า "ยอดไม่ตรง" และคำกำกับใต้กราฟไม่ช่วย เพราะไม่มีใครอ่าน
 *    พอตัวแบ่งไม่ใช่ "ขั้น" ก็ไม่เหลือเลขคู่ไหนให้เอามาเทียบผิดคู่ได้เลย
 * ⚠️ ใช้ computeStatus ตัวเดียวกับทั้งระบบ (A4 · A5) ห้ามเขียนเกณฑ์ล่าช้าขึ้นใหม่
 * ⚠️ ใบที่วันที่สั่งผิดหรือไม่มีวันที่สั่ง แยกเป็นช่องของตัวเอง ไม่ยัดรวมกับ "ยังมีเวลา"
 *    ซึ่งจะกลบข้อมูลที่คีย์ผิดไว้ (หลักเดียวกับที่ fgRows เขียนไว้) */
function wtDueData(sub){
  const cum = buildCumMap(state.records);
  const ref = todayISO();
  const n = {late: 0, soon: 0, ok: 0, unknown: 0};
  const rows = [];
  activeOrders().forEach(o=>{
    if(sub && o.subName !== sub) return;
    const c = cum[o.id] || emptyCum();
    const dl = computeDeadlines(o);
    const st = computeStatus(o, c, dl, ref);
    if(st.code === 'done') return;
    /* 🔒 **รายการท้ายพาเนล = ทุกใบที่ยังส่งไม่ครบ เรียงจาก Aging มากไปน้อย** — เจ้าของสั่ง 12 ธ.ค. 2569
       (แทนเกณฑ์ "เลยกำหนดส่งแล้ว" ของ 11 ธ.ค. 2569) · ชุดใบเดียวกับวงกลมพอดี จำนวนแถวจึงเท่าเลขกลางวง
       ⚠️ ใบที่วันที่สั่งผิดหรือไม่มี **ยังอยู่ในรายการ** (ท้ายสุด) — Aging คิดไม่ได้ แต่ใบยังค้างส่งจริง
          ตัดทิ้งแล้วข้อมูลที่คีย์ผิดหายจากจอ (หลักเดียวกับช่อง "ตัดสินไม่ได้" ของวงกลม)
       ⚠️ Aging = daysBetween(orderDate, วันนี้) นิยามเดียวกับ agingCell() — เลขบนแถวต้องเท่าช่อง Aging
          ของหน้าคีย์ยอดและหน้ายอดรายวันทุกขั้นเสมอ */
    const bad = !o.orderDate || st.code === 'baddate';
    if(bad) n.unknown++;
    else if(st.code === 'late') n.late++;
    else if(st.code === 'soon') n.soon++;
    else n.ok++;
    const q = Number(o.orderQty) || 0;
    /* ยอดค้างรายขั้นนับทุกยอดที่คีย์ไว้ (buildCumMap ตัวเดียวกับกราฟ PO) ตามข้อตกลง 11 ธ.ค. 2569
       คิดทุกแถวเพราะแถวต้องมี "ค้างรวม" · ราคาแค่ไม่กี่การบวกต่อใบ */
    const wip = wipFlowAdd(q, MAIN_PROCESSES.map(p=>Number(c[p]) || 0), MAIN_PROCESSES.map(()=>0));
    // "ค้างที่" = แท่งซ้ายสุดที่ไม่ใช่ 0 ของกราฟรายใบ — คำบนแถวกับกราฟจึงชี้ขั้นเดียวกันเสมอ
    const ai = wip.findIndex(v=>v > 0);
    rows.push({o, c, q, wip, st: bad ? (o.orderDate ? 'baddate' : 'nodate') : st.code,
      aging: bad ? null : daysBetween(o.orderDate, ref),
      tot: wip.reduce((a, v)=>a + v, 0), at: ai < 0 ? null : MAIN_PROCESSES[ai]});
  });
  /* Aging มากสุดก่อน · ใบที่ไม่มี Aging ไว้ท้ายสุด
     ⚠️ cmpText ไม่ใช่ localeCompare ตรง ๆ — รหัส PO / P/N ที่ซิงค์มาเป็น number ได้ */
  rows.sort((a, b)=>((a.aging == null) - (b.aging == null))
    || (a.aging == null ? 0 : b.aging - a.aging)
    || cmpText(a.o.poNo, b.o.poNo) || cmpText(a.o.pn, b.o.pn));
  return {n, rows};
}

/** ปัดเปอร์เซ็นต์ให้ผลรวมเป็น 100 เสมอ — แจกเศษที่เหลือให้ช่องที่เศษมากสุดก่อน
 *  คืนอาร์เรย์เรียงตามลำดับที่รับมา · total = 0 คืน 0 ทุกช่อง */
function wtPctShares(values, total){
  if(!total) return values.map(()=>0);
  const raw = values.map(v=>v / total * 100);
  const out = raw.map(x=>Math.floor(x));
  let left = 100 - out.reduce((a, b)=>a + b, 0);
  // เรียงตามเศษจากมากไปน้อย · เศษเท่ากันตัดสินด้วยลำดับเดิม เพื่อให้ผลเหมือนกันทุกเครื่อง
  const order = raw.map((x, i)=>[x - Math.floor(x), i])
    .sort((a, b)=> b[0] - a[0] || a[1] - b[1]);
  for(let k = 0; k < order.length && left > 0; k++, left--) out[order[k][1]]++;
  return out;
}

function wtRenderDue(sub){
  const {n, rows} = wtDueData(sub);
  const slices = [
    /* ⚠️ "ล่าช้า" ไม่ใช่ "เลยกำหนดส่งแล้ว" — เกณฑ์คือขั้นไหนขั้นหนึ่งเลยกำหนดของขั้นนั้น (A5)
       ใบที่เพิ่งเริ่มช้าจะเข้าช่องนี้ตั้งแต่ยังไม่ถึงกำหนดส่งอีกหลายวัน · คำเดิมแคบกว่าของที่นับจริง */
    {id: 'late', name: 'ล่าช้า', color: 'var(--red)', v: n.late},
    {id: 'soon', name: 'ใกล้ครบกำหนด (เหลือ ≤ 3 วัน)', color: 'var(--amber)', v: n.soon},
    {id: 'ok', name: 'ยังมีเวลา', color: 'var(--green)', v: n.ok},
    {id: 'unknown', name: 'วันที่สั่งผิดหรือไม่มี — ตัดสินไม่ได้', color: '#9ca3af', v: n.unknown}
  ].filter(s=>s.v > 0 || s.id !== 'unknown');
  const total = slices.reduce((a, s)=>a + s.v, 0);
  /* ⚠️ ปัดเปอร์เซ็นต์ทีละแถวแล้วรวมได้ 99 หรือ 101 (เช่น 3 ใบแบ่ง 3 ช่อง ได้ 33+33+33)
     หน้าที่มีเลข "รวมแล้วเท่ากับเลขกลางวงพอดี" เขียนกำกับอยู่ จะกลายเป็นจอที่ขัดกับตัวเอง
     จึงปัดแบบเหลือเศษมากสุดได้ก่อน (largest remainder) ให้ผลรวมเป็น 100 เสมอ
     จำนวน "ใบ" ไม่ได้ถูกแตะ — ยังเป็นเลขจริงทุกแถว (ผู้ตรวจ #132 รอบ 3) */
  const pct = wtPctShares(slices.map(s=>s.v), total);
  const size = 190, r = 72, cx = size / 2, cy = size / 2, sw = 30, C = 2 * Math.PI * r;
  let acc = 0, out = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="var(--gray-light)" stroke-width="${sw}"/>`;
  slices.forEach((s, si)=>{
    if(!s.v || !total) return;
    const frac = s.v / total;
    out += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${s.color}" stroke-width="${sw}"`
      + ` stroke-dasharray="${(frac * C).toFixed(2)} ${C.toFixed(2)}" stroke-dashoffset="${(-acc * C).toFixed(2)}"`
      + ` transform="rotate(-90 ${cx} ${cy})" class="wthit" data-wt-tip="one" data-wt-name="${escapeHtml(s.name)}"`
      + ` data-wt-color="${s.color}" data-wt-unit="ใบ" data-wt-v="${s.v}"`
      // ⚠️ ใช้ pct ชุดเดียวกับรายการข้าง ๆ — คิดใหม่ตรงนี้แล้วเลขของช่องเดียวกันต่างกันได้ 1%
      + ` data-wt-sub="${pct[si]}% ของใบที่ยังไม่เสร็จ"/>`;
    acc += frac;
  });
  out += `<text x="${cx}" y="${cy - 4}" font-size="26" font-weight="700" text-anchor="middle" fill="var(--text)">${numFmt(total)}</text>`
    + `<text x="${cx}" y="${cy + 16}" font-size="11.5" text-anchor="middle" fill="var(--text-dim)">ใบที่ยังไม่เสร็จ</text>`;
  document.getElementById('wtDue').innerHTML = `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"`
    + ` role="img" aria-label="สัดส่วนใบที่ยังไม่เสร็จ แบ่งตามสถานะเวลา">${out}</svg>`;

  document.getElementById('wtDueList').innerHTML = slices.map(s=>
    `<div class="wtdr"><i style="background:${s.color}"></i><span class="nm">${escapeHtml(s.name)}</span>`
    + `<span class="qt">${numFmt(s.v)}</span>`
    + `<span class="pc">${pct[slices.indexOf(s)]}%</span></div>`).join('')
    + `<div class="wtnote">รวม ${numFmt(total)} ใบ — เท่ากับเลขกลางวงพอดี`
    + (sub ? ` · เฉพาะ ${escapeHtml(sub)}` : '') + '</div>';

  /* ส่วนล่างของพาเนล "ใบที่ยังส่งไม่ครบ" (เจ้าของเคาะ 11 ธ.ค. 2569 · เปลี่ยนเกณฑ์เป็นทุกใบ 12 ธ.ค. 2569)
     จำนวนแถวเท่าเลขกลางวงนี้เสมอ เพราะคิดจากชุดใบเดียวกันใน wtDueData() */
  wtRenderLd(sub, rows);
}

/* ---------- ส่วนล่าง: ใบที่ยังส่งไม่ครบ (เรียงตาม Aging) · กราฟยอดค้างรายขั้นของใบที่เลือก ----------
 * 🔒 เจ้าของเคาะผังและข้อตกลงทั้งชุด 11 ธ.ค. 2569 (รายการซ้าย กราฟขวา · ทุกใบ เลื่อนในกรอบ ·
 *    เปิดมาเลือกแถวแรก · ใบที่เลือกหลุดจากรายการ → เลือกแถวแรก + บอกว่าใบเดิมไม่อยู่แล้ว)
 * 🚨 HTML ของส่วนนี้ (หัว · ช่องค้นหา · กล่องพับ) อยู่ใน HTML คงที่ สคริปต์วาดเฉพาะแถว หัวกราฟ และกราฟ
 *    ซิงค์อัตโนมัติวาดหน้านี้ใหม่บ่อย — ใบที่เลือก · คำค้น · ตำแหน่งเลื่อน · โฟกัส ต้องรอดทุกรอบ (G2)
 * ⚠️ ใช้คำนำหน้า wtLd / .ld — ชื่อ #wtLate .wtlate .wtlh .wtlr ว่างแล้วแต่ห้ามเอากลับมาใช้ */

/** วาดหัวส่วน + ตัดสินใบที่เลือก แล้ววาดแถวกับกราฟ · rows มาจาก wtDueData() เรียงแล้ว */
function wtRenderLd(sub, rows){
  const prevRows = wtLd.rows;
  wtLd.rows = rows;
  const cnt = document.getElementById('wtLdCount'), grid = document.getElementById('wtLdGrid');
  const subChanged = sub !== wtLd.sub;
  wtLd.sub = sub;
  // เปลี่ยน Sub-Name เอง = คนรู้ตัวว่ารายการเปลี่ยน บรรทัด "ไม่อยู่ในรายการแล้ว" ของหน่วยเดิมจึงล้างทิ้ง
  if(subChanged) wtLd.gone = '';
  if(!rows.length){
    cnt.textContent = sub ? `ไม่มีใบที่ยังส่งไม่ครบใน ${sub}` : 'ไม่มีใบที่ยังส่งไม่ครบ';
    // ⚠️ style.display ไม่ใช่ attribute hidden — .ldgrid เป็น display:grid ซึ่งชนะ [hidden] (กับดักเดียวกับ .wtanom)
    grid.style.display = 'none';
    return;
  }
  grid.style.display = '';
  /* 📜 ท้ายบรรทัดนี้เคยมี "อีก N ใบในช่อง “ล่าช้า” ยังไม่ถึงกำหนดส่ง" ตอนรายการเป็นส่วนหนึ่งของช่องนั้น
     ถอดแล้ว 12 ธ.ค. 2569 — รายการเป็นทุกใบที่ยังส่งไม่ครบ ไม่ได้ตามช่อง "ล่าช้า" อีก */
  cnt.textContent = `${numFmt(rows.length)} ใบ · เรียงจาก Aging มากสุด`;
  if(!rows.some(r=>String(r.o.id) === wtLd.sel)){
    /* ใบที่เลือกหลุดเพราะข้อมูลเปลี่ยน (คีย์ส่งครบ · ยกเลิก · ซิงค์มา) → เลือกแถวแรก และบอก ห้ามสลับเงียบ ๆ
       หลุดเพราะคนเปลี่ยน Sub-Name เอง → เลือกแถวแรกเงียบ ๆ (ตาม mock ที่เจ้าของตรวจผ่าน) */
    const old = wtLd.sel == null ? null : prevRows.find(r=>String(r.o.id) === wtLd.sel);
    if(old && !subChanged) wtLd.gone = String(old.o.poNo == null ? '' : old.o.poNo);
    wtLd.sel = String(rows[0].o.id);
  }
  wtLdRowsDraw();
  wtLdDetail();
}

/** สีของ Aging บนแถว = สีของช่องในวงกลมที่ใบนั้นถูกนับ (12 ธ.ค. 2569)
 *  ⚠️ ไม่ได้ตั้งเกณฑ์ใหม่ — `st` มาจาก computeStatus() ตัวเดียวกับวงกลม (A4 · A5)
 *     แถวแดงจึงเท่ากับจำนวนในช่อง "ล่าช้า" พอดี · ใบที่ยังทันอยู่เป็นสีตัวหนังสือปกติ ไม่ทาเขียว
 *     (เขียวบนหน้านี้ไม่มีความหมายเพิ่ม และทั้งรายการคือใบที่ยังค้างส่ง) */
/* ⚠️ เป็น function ไม่ใช่ const ระดับบนสุด — ประกาศแบบ function ถูกยกขึ้นก่อน ไม่ติด TDZ ไม่ว่าใครเรียกเมื่อไหร่ */
function wtLdSt(code){ return ({
  late: {cls: 'st-late', tip: 'ล่าช้า — นับอยู่ในช่องสีแดงของวงกลม'},
  soon: {cls: 'st-soon', tip: 'ใกล้ครบกำหนดส่ง (เหลือ ≤ 3 วัน) — นับอยู่ในช่องสีส้มของวงกลม'},
  ok: {cls: 'st-ok', tip: 'ยังมีเวลา — นับอยู่ในช่องสีเขียวของวงกลม'},
  baddate: {cls: 'st-unk', tip: 'วันที่สั่งเป็นไปไม่ได้ จึงคิด Aging ไม่ได้ — ตรวจไฟล์แผน · นับอยู่ในช่องสีเทาของวงกลม', txt: 'วันที่สั่งผิด'},
  nodate: {cls: 'st-unk', tip: 'ใบนี้ไม่มีวันที่สั่ง จึงคิด Aging ไม่ได้ · นับอยู่ในช่องสีเทาของวงกลม', txt: 'ไม่มีวันที่สั่ง'}
})[code]; }

/** วาดแถวในกรอบ — ใช้ทั้งตอนวาดหน้าและตอนพิมพ์ค้นหา (กราฟไม่เปลี่ยนตามการพิมพ์) */
function wtLdRowsDraw(){
  const box = document.getElementById('wtLdRows'), sub = wtLd.sub, rows = wtLd.rows;
  const raw = document.getElementById('wtLdSearch').value.trim();
  const q = raw.toLowerCase();
  // ⚠️ ครอบ String() — รหัส PO / P/N ที่ซิงค์มาเป็น number ได้ · null ต้องไม่กลายเป็นคำว่า "null"
  const low = v=>String(v == null ? '' : v).toLowerCase();
  const shown = q ? rows.filter(r=>low(r.o.poNo).includes(q) || low(r.o.pn).includes(q)) : rows;
  document.getElementById('wtLdFound').textContent = !q ? ''
    : shown.length ? `พบ ${numFmt(shown.length)} จาก ${numFmt(rows.length)} ใบ` : `ไม่พบใบที่ตรงกับ “${raw}”`;
  const items = shown.map(r=>{
    const o = r.o;
    const pn = o.pn == null || o.pn === '' ? '—' : String(o.pn);
    // เลือก Sub-Name อยู่แล้วไม่ต้องซ้ำชื่อหน่วยทุกแถว
    const who = sub ? pn : `${pn} · ${o.subName || '—'}`;
    const atName = r.at ? ((PROCESS_BY_ID[r.at] || {}).short || r.at) : '—';
    const tot = `ค้างที่ ${atName} · ค้างรวม ${numFmt(r.tot)}`;
    const ls = wtLdSt(r.st);
    /* บรรทัดล่าง: ซ้ายยอมถูกตัดด้วย … ขวา (ค้างที่ · ค้างรวม) ไม่ถูกตัด · title เก็บทั้งบรรทัดไว้
       ⚠️ ทุกค่าที่ลง innerHTML ผ่าน escapeHtml() (G3) · key ไปทาง dataset ซึ่งไม่ตีความ HTML */
    const inner = `<span class="l1"><span class="po">${escapeHtml(o.poNo)}</span>`
      + `<span class="dd ${ls.cls}" title="${ls.tip}">`
      + (r.aging == null ? ls.txt : `Aging ${numFmt(r.aging)} วัน`) + '</span></span>'
      + `<span class="l2" title="${escapeHtml(who + ' · ' + tot)}"><span class="wh">${escapeHtml(who)}</span>`
      + `<span class="tot">${escapeHtml(tot)}</span></span>`;
    return { key: String(o.id), inner, pressed: String(String(o.id) === wtLd.sel) };
  });
  const sig = items.map(x=>x.key + '' + x.pressed + '' + x.inner).join('');
  /* รอบซิงค์ส่วนใหญ่ข้อมูลไม่เปลี่ยน → แถวเหมือนเดิมทุกตัวอักษร ไม่ต้องแตะ
     ประหยัดการจัดหน้า 700 แถวทุก 20 วิ
     ⚠️ ตัวจับคลิกแถวแก้ aria-pressed ตรง ๆ จึงล้าง wtLd.html ทุกครั้ง — ไม่งั้นค่าที่จำไว้ไม่ตรงกับจอ */
  if(sig === wtLd.html) return;
  wtLd.html = sig;
  /* 🚨 แก้แถวเดิม "ในที่" ห้ามเขียนทับทั้งกรอบด้วย innerHTML — แถวใช้ content-visibility:auto
     แถวที่สร้างใหม่และยังไม่ถูกวาดสูงเท่าค่าเดา (contain-intrinsic-size 34px) ส่วนแถวเดิมจำความสูงจริงไว้
     ความสูงจริงขึ้นกับฟอนต์ของเครื่อง (เครื่องผู้เขียน 47 = พอดีค่าเดา · เครื่องของ Tess 55)
     เขียนทับทั้งกรอบเมื่อไหร่ แถวเหนือกรอบหดเป็นค่าเดาทั้งแถบ แล้วตำแหน่งเลื่อนชี้ไปคนละแถว
     (Tess ตรวจ #150 วัดได้เด้ง 8px ทุกรอบ บางรอบ 176px · G2)
     🚫 ลองแล้วว่า "จำแถวบนสุดแล้วคืนตามแถวนั้น" ไม่พอ — ตอนวัดหลังเขียนทับ เบราว์เซอร์ยังไม่ได้วาดแถวใหม่
        ตำแหน่งที่วัดได้จึงคิดจากค่าเดาเหมือนกัน (เจอเองตอนลองบังคับให้แถวสูงไม่เท่าค่าเดา)
     แก้ในที่ → element เดิมอยู่ต่อ จำความสูงจริงไว้ต่อ ไม่มีอะไรต้องวัดหรือเดา · และโฟกัสไม่หลุดเอง */
  const act = document.activeElement;
  const wasKey = act && box.contains(act) && act.dataset ? act.dataset.ldKey : null;
  const want = new Set(items.map(x=>x.key));
  const have = new Map();
  [...box.children].forEach(el=>{
    // ⚠️ คีย์ซ้ำ (ไม่ควรมี — id ของใบไม่ซ้ำ) หรือแถวที่หลุดไปแล้ว → ทิ้ง
    if(!el.dataset || !want.has(el.dataset.ldKey) || have.has(el.dataset.ldKey)) el.remove();
    else have.set(el.dataset.ldKey, el);
  });
  items.forEach((x, i)=>{
    let el = have.get(x.key);
    if(!el){
      el = document.createElement('button');
      el.type = 'button';
      el.className = 'ldrow';
      el.dataset.ldKey = x.key;
    }
    if(el.__ldInner !== x.inner){ el.innerHTML = x.inner; el.__ldInner = x.inner; }
    if(el.getAttribute('aria-pressed') !== x.pressed) el.setAttribute('aria-pressed', x.pressed);
    // ย้ายเฉพาะเมื่อไม่อยู่ที่ของมัน — ปกติมีแค่แถวใหม่ที่ถูกแทรก แถวอื่นไม่ขยับ
    if(box.children[i] !== el) box.insertBefore(el, box.children[i] || null);
  });
  if(wasKey != null && document.activeElement !== act){
    /* ถึงตรงนี้ได้เมื่อแถวที่โฟกัสอยู่ถูกย้ายที่ (เบราว์เซอร์ปลดโฟกัสตอนย้าย) หรือหลุดจากรายการ
       ⚠️ หาแถวด้วย dataset ไม่ใช่ attribute selector — ค่ามาจากข้อมูลที่ซิงค์ได้ (กฎเดียวกับหน้า FG)
       ⚠️ focus({preventScroll:true}) เสมอ — focus() เปล่าเลื่อนกรอบ/หน้าไปหาแถวเองกลางที่คนอ่านอยู่ */
    const els = [...box.querySelectorAll('.ldrow')];
    const back = els.find(b=>b.dataset.ldKey === wasKey)
      || els.find(b=>b.getAttribute('aria-pressed') === 'true')
      || document.getElementById('wtLdSearch');
    back.focus({preventScroll: true});
  }
}

/** หัวกราฟ + กราฟของใบที่เลือก · หาใบจาก wtLd.rows ไม่ใช่จากแถวที่เห็น — ใบที่ถูกคำค้นกรองหายยังวาดได้ */
function wtLdDetail(){
  document.getElementById('wtLdGone').textContent = wtLd.gone ? `${wtLd.gone} ไม่อยู่ในรายการแล้ว` : '';
  const hd = document.getElementById('wtLdHd'), svgBox = document.getElementById('wtLdSvg');
  const r = wtLd.rows.find(x=>String(x.o.id) === wtLd.sel);
  if(!r){ hd.innerHTML = ''; svgBox.innerHTML = ''; return; }
  const o = r.o, q = r.q;
  const pn = o.pn == null || o.pn === '' ? '—' : String(o.pn);
  const full = `${pn} · ${o.subName || '—'}`;
  const anom = hasOrderAnomaly(r.c);
  let h = `<div class="l1"><span class="po">${escapeHtml(o.poNo)}</span>`
    + (anom ? '<span class="badge amber" title="เลขของใบนี้ถูกครอบไว้ ยอดดิบดูได้ที่หน้าแก้ไขรายการ">ข้อมูลย้อนแย้ง</span>' : '')
    + `<span class="pn" title="${escapeHtml(full)}">${escapeHtml(wtLd.sub ? pn : full)}</span></div>`;
  /* ⚠️ ยอดสั่งอ่านเป็นเลขไม่ได้ (เช่น '1,234' ที่ซิงค์มา) หรือเป็น 0 → สเกลของกราฟไม่มีฐาน
     ห้ามปล่อยให้ NaN หรือแกนหารศูนย์โผล่บนจอ (G1) */
  if(!(q > 0)){
    hd.innerHTML = h + '<div class="l2"><span class="eq"><span class="k">ยอดสั่ง</span> <b>—</b></span></div>';
    svgBox.innerHTML = '<div class="ldempty">ใบนี้ไม่มียอดสั่ง จึงวาดกราฟไม่ได้</div>';
    return;
  }
  /* "ส่งแล้ว" = ยอดสั่ง − ค้างรวม (ค่าที่ครอบแล้ว) ให้สมการบนจอลงตัวเสมอ · ใบปกติเท่ากับยอดส่งที่คีย์ไว้พอดี
     ใบย้อนแย้งไม่เท่า จึงมีบรรทัดสีส้มบอกยอดที่คีย์ไว้ (ข้อตกลงตาม mock ที่เจ้าของตรวจผ่าน) */
  const shipped = q - r.tot;
  // มากสุด: เสมอกันเอาขั้นแรกในสาย (`>` ไม่ใช่ `>=`)
  let mx = 0;
  for(let i=1; i<r.wip.length; i++) if(r.wip[i] > r.wip[mx]) mx = i;
  const mp = MAIN_PROCESSES[mx];
  h += '<div class="l2"><span class="eq">'
    + `<span class="k">ยอดสั่ง</span> <b>${numFmt(q)}</b><span class="op">−</span>`
    + `<span class="k">ส่งแล้ว</span> <b>${numFmt(shipped)}</b><span class="op">=</span>`
    + `<span class="k">ค้างรวม</span> <b>${numFmt(r.tot)}</b></span>`
    + `<span class="mx"><span class="k">มากสุด</span><i style="background:${escapeHtml(PROCESS_COLORS[mp])}"></i>`
    + `<span class="k">ค้างหน้า ${escapeHtml((PROCESS_BY_ID[mp] || {}).short || mp)}</span> <b>${numFmt(r.wip[mx])}</b></span></div>`;
  const keyed = Number(r.c.shipping) || 0;
  if(anom && shipped !== keyed)
    /* ข้อความบนจอ ไม่ใช่ title — ต้องอ่านได้โดยไม่ต้องชี้ และติดกระดาษ
       ⚠️ ห้ามเขียนว่า "มากกว่าที่ขั้นก่อนหน้าทำได้" — ขั้นที่ครอบยอดอาจอยู่ต้นน้ำไกลกว่านั้น
          (Winding 0 · Inspection 100 · ส่ง 20 → ไหลมาถึง 0 แต่ขั้นก่อนหน้าคีย์ไว้ครบ) ข้อความเดิมจึงโทษผิดขั้น
          "ยอดที่ไหลมาถึงตามสาย" จริงทุกกรณี · keyed ≥ shipped เสมอเพราะ shipped ผ่าน Math.min กับ keyed มาแล้ว
          (codex ตรวจ PR #150 ข้อ 4 · เจ้าของเลือกแก้ 11 ธ.ค. 2569) */
    h += `<div class="ldan">ยอดส่งที่คีย์ไว้ ${numFmt(keyed)} มากกว่ายอดที่ไหลมาถึงขั้นส่งตามสาย (${numFmt(shipped)}) `
      + `หน้านี้จึงนับ ${numFmt(shipped)} · ยอดดิบดูได้ที่หน้าแก้ไขรายการ</div>`;
  hd.innerHTML = h;
  wtLdBars(svgBox, r);
}

/** กราฟแท่งรายขั้นของใบเดียว หน่วยชิ้น · บนสุดของแกน = ยอดสั่งของใบนั้น (ข้อตกลง 11 ธ.ค. 2569)
 *  ⚠️ **ฟังก์ชันใหม่ ไม่ขยาย drawStageBars()** — ตัวนั้นฝังหน่วย "ใบ" ไว้สามที่ · สเกลของมันคือ
 *     "แท่งสูงสุดเต็มแกน" · ช่อง 0 วาดแท่งสูง 0 + เลขตัวหนา และถูกเรียกที่ #wtPo ที่เดียวโดยมีเทสคุม
 *     ส่วนที่ห้ามซ้ำคือ **สูตร** (wipFlowAdd) ไม่ใช่โค้ดวาด
 *  ⚠️ ทุกขั้นของ MAIN_PROCESSES ไม่สนการปิดขั้นของกราฟยอดค้าง — แท่งต้องบวกได้เท่าค้างรวมเสมอ */
function wtLdBars(wrapEl, row){
  const procs = MAIN_PROCESSES, n = procs.length, q = row.q, wip = row.wip;
  const po = String(row.o.poNo == null ? '' : row.o.poNo);
  const avail = Math.max(300, Math.floor(wrapEl.clientWidth) || 0);
  /* ⚠️ padT 42 ไม่ใช่ 26 — ป้าย "ยอดสั่ง N" ชิดขวาบนเส้นประ ส่วนเลขของแท่งที่ค้างเต็มยอดสั่ง
     (เช่นตรวจครบแล้วยังไม่ได้ส่ง) อยู่เหนือเส้นเดียวกันพอดี · ระยะที่น้อยกว่านี้ทำให้กรอบของสองข้อความ
     ทับกันในช่องท้าย (วัดด้วย getBoundingClientRect ที่จอ 819 · เทส "จอหน้างาน" คุมไว้)
     h 264 ชดเชย 4px ที่เพิ่มให้ padT ความสูงของแกนจึงเท่าเดิม
     ⚠️ 52px ต่อขั้น: ที่จอ 819 (1024 ซูม 125%) กล่องกราฟเหลือ ~424px · เจ็ดขั้นใช้ 416 ยังอยู่ในกรอบ */
  const padL = 48, padR = 4, padT = 42, padB = 30, h = 264;
  const w = Math.max(avail, padL + padR + n * 52);
  const plotH = h - padT - padB, slotW = (w - padL - padR) / n, barW = Math.min(64, slotW * 0.5);
  let out = '', hits = '';
  for(let g=0; g<=4; g++){
    const val = Math.round(q * g / 4), y = padT + plotH - (val / q) * plotH, top = g === 4;
    out += `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${w - padR}" y2="${y.toFixed(1)}"`
      + ` stroke="${top ? '#9ca3af' : '#e2e6ed'}" stroke-width="1"${top ? ' stroke-dasharray="5 4"' : ''}/>`
      + `<text x="${padL - 6}" y="${(y + 3).toFixed(1)}" font-size="10" text-anchor="end" fill="#6b7280">${numFmt(val)}</text>`;
    if(top) out += `<text class="ldtop" x="${w - padR}" y="${(y - 24).toFixed(1)}" font-size="11" text-anchor="end" fill="#6b7280">ยอดสั่ง ${numFmt(q)}</text>`;
  }
  out += `<text x="${padL - 6}" y="${padT - 24}" font-size="10" text-anchor="end" fill="#6b7280">ชิ้น</text>`;
  const sub = `${po} · ยอดสั่ง ${numFmt(q)}`;
  procs.forEach((p, i)=>{
    const v = wip[i], gx = padL + i * slotW + slotW / 2;
    const name = PROCESS_LABELS[p], color = escapeHtml(PROCESS_COLORS[p]);
    // ค่ามากกว่า 0 แต่น้อยมากสูงอย่างน้อย 2px ให้ต่างจาก 0 · ค่า 0 ไม่มีแท่งเลย (ห้ามมีขีดสีจากความสูงขั้นต่ำ)
    const bh = v > 0 ? Math.max(2, v / q * plotH) : 0, y = padT + plotH - bh;
    if(v > 0) out += `<rect data-proc="${escapeHtml(p)}" x="${(gx - barW / 2).toFixed(1)}" y="${y.toFixed(1)}"`
      + ` width="${barW.toFixed(1)}" height="${bh.toFixed(1)}" fill="${color}" rx="1.5">`
      + `<title>ค้างหน้า ${escapeHtml(name)}: ${numFmt(v)} ชิ้น</title></rect>`;
    out += `<text x="${gx.toFixed(1)}" y="${(y - 6).toFixed(1)}" font-size="13" font-weight="${v > 0 ? 700 : 400}"`
      + ` text-anchor="middle" fill="${v > 0 ? '#1f2937' : '#6b7280'}">${numFmt(v)}</text>`
      + `<text x="${gx.toFixed(1)}" y="${h - 10}" font-size="10" text-anchor="middle" fill="#6b7280">`
      + `${escapeHtml((PROCESS_BY_ID[p] || {}).short || name)}</text>`;
    /* ช่องรับเมาส์เต็มความสูงของช่อง วางหลังแท่งทั้งหมด · ป้าย #wtTip ใช้กิ่ง 'one' ของ wtTipHtml()
       ซึ่ง escape ค่าที่อ่านกลับจาก dataset ซ้ำอยู่แล้ว (G3) */
    hits += `<rect class="wthit" data-wt-tip="one" data-wt-name="${escapeHtml('ค้างหน้า ' + name)}"`
      + ` data-wt-color="${color}" data-wt-unit="ชิ้น" data-wt-v="${v}" data-wt-sub="${escapeHtml(sub)}"`
      + ` x="${(padL + i * slotW).toFixed(1)}" y="${padT}" width="${slotW.toFixed(1)}" height="${plotH}"/>`;
  });
  wrapEl.innerHTML = `<div class="chart-wrap"><svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"`
    + ` role="img" aria-label="${escapeHtml('ยอดค้างหน้าแต่ละขั้นของ ' + po)}">${out}${hits}</svg></div>`;
}

/* ---------- มุมมองแยกรายขั้น: แท่งนอน มีตัวเลขทุกแท่ง ----------
 *
 * 🔒 เจ้าของเก็บมุมมองนี้ไว้คู่กับ "รวมทุกขั้น" (11 พ.ย. 2569) — **ยังไม่ตัดสิน รอคนอ่านตัวจริงดูก่อน**
 *    ห้ามลบเองถ้าไม่ได้สั่ง · แท่งเป็นแนวนอนเพราะตัวเลขหลักล้านยัดบนหัวแท่งแนวตั้งไม่ลง */
function wtCards(key, labels, data, procs, weekly){
  const rows = (sid)=>labels.map((lab, i)=>{
    const v = data[sid][i], max = Math.max(1, ...data[sid]);
    const pct = (v / max) * 100;
    return `<div class="wtrow${i === labels.length - 1 ? ' last' : ''}${v ? '' : ' zero'}">`
      + `<span class="dy">${escapeHtml(lab.slice(5))}</span>`
      + `<span class="tr"><span class="fl" style="width:${pct.toFixed(1)}%;background:${escapeHtml(PROCESS_COLORS[sid])}"></span></span>`
      + `<span class="vl">${numFmt(v)}</span></div>`;
  }).join('');
  document.getElementById(WT_IDS[key].body).innerHTML = '<div class="wtcards">' + procs.map(sid=>{
    const max = Math.max(0, ...data[sid]);
    return `<div class="wtcard"><div class="ch"><i style="background:${escapeHtml(PROCESS_COLORS[sid])}"></i>`
      + `<span class="nm">${escapeHtml(PROCESS_LABELS[sid])}</span>`
      + `<span class="pk">สูงสุด ${numFmt(max)}</span></div>`
      + `<div class="wtnote" style="margin:0 0 4px">สเกลของการ์ดนี้เอง</div>`
      + `<div class="rows">${rows(sid)}</div></div>`;
  }).join('') + '</div>'
    /* ⚠️ กฎเดียวกับกราฟรวมทุกขั้น — เหลือเฉพาะประโยคของรายสัปดาห์ ที่เหลือพับไว้ใต้หัวข้อ
       คำว่า "สเกลของการ์ดนี้เอง" ยังอยู่บนหัวการ์ดทุกใบ จึงไม่ได้หายไปจากจอ */
    + (weekly ? '<div class="wtnote"><b>หนึ่งแถว = หนึ่งสัปดาห์</b> วันที่ที่เห็นคือวันจันทร์ต้นสัปดาห์ · '
        + wtWeeklyNote(key) + '</div>' : '');
  /* ⚠️ เลื่อนลงสุดให้ด้วย — การ์ดสูงได้ไม่เกิน 360px ช่วง 15–21 วันจึงล้น
     แล้วเปิดมาเห็นวันเก่าสุด ขณะที่คำอธิบายที่พับไว้ใต้หัวข้อเขียนว่า "แถวล่างสุดคือล่าสุด"
     (ประโยคนั้นเคยอยู่ใต้การ์ด · ย้ายขึ้นไปอยู่ในกล่องพับเมื่อ 12 พ.ย. 2569)
     คนอ่านตัวจริงใช้คอมไม่เก่ง และต้องเลื่อนแยกทีละการ์ด (ผู้ตรวจ #132 รอบ 6 วัดได้ scrollTop 0)
     ปุ่มสำเร็จรูปไม่โดนข้อนี้ (7/14 วันสั้นพอ · 30/90 วันกลายเป็นรายสัปดาห์) แต่ช่องกรอกเองโดน */
  document.querySelectorAll(`#${WT_IDS[key].body} .wtcard .rows`)
    .forEach(el=>{ el.scrollTop = el.scrollHeight; });
}

/** ประโยคบอกว่าแท่งหนึ่งแท่งคืออะไรตอนรวมรายสัปดาห์
 *  🚨 **ห้ามตัดทิ้งเพื่อความสั้น** — "ยอดค้างของสัปดาห์" อ่านได้สองแบบ และผิดไปเจ็ดเท่าถ้าอ่านผิดแบบ */
function wtWeeklyNote(key){
  // ไม่มี " · " นำหน้าแล้ว — ตั้งแต่ 12 พ.ย. 2569 ประโยคนี้ยืนเป็นบรรทัดของตัวเองได้
  return key === 'daily'
    ? 'แท่งหนึ่งแท่ง = <b>ผลบวกของทั้งสัปดาห์</b>'
    : 'แท่งหนึ่งแท่ง = <b>ยอดค้าง ณ วันสุดท้ายของสัปดาห์</b> ไม่ใช่ผลบวก'
      + ' เพราะยอดค้างเป็นของที่กองอยู่ ไม่ใช่ของที่ทำได้';
}

/* ---------- ป้ายตัวเลขตัวใหญ่ตอนเอาเมาส์ชี้ ----------
 *
 * ทำเองแทน <title> ของ SVG เพราะตัวนั้นรอเป็นวินาทีกว่าจะขึ้น ตัวหนังสือเล็ก และปรับขนาดไม่ได้
 * ซึ่งเป็นข้อเดียวที่เจ้าของขอ ("ให้คนแก่อ่านได้ง่าย ๆ")
 *
 * ⚠️ **<title> ยังอยู่ใน DOM ทุกแท่ง ห้ามถอด** — เป็นชื่อสำหรับโปรแกรมอ่านหน้าจอ
 *    และเทสทั้งไฟล์ tests/wip-trend.spec.js อ่านค่าจริงจากตรงนั้น
 *    ที่กันไม่ให้มันโผล่มาแข่งคือ CSS `pointer-events:none` บนแท่ง
 * ⚠️ ช่องรับเมาส์เป็น **ทั้งคอลัมน์ของวัน** ไม่ใช่ทีละแท่ง — แท่งกว้างไม่กี่พิกเซล จิ้มไม่โดน
 *    และการเห็นทุกขั้นของวันนั้นพร้อมกันคือสิ่งที่คนอ่านอยากรู้อยู่แล้ว
 * ⚠️ รองรับนิ้วด้วย (pointerdown) — จอสัมผัสไม่มี hover */
function wtTipShow(html, x, y){
  const el = document.getElementById('wtTip');
  el.innerHTML = html;
  el.hidden = false;
  const b = el.getBoundingClientRect();
  const vw = document.documentElement.clientWidth, vh = document.documentElement.clientHeight;
  // พลิกด้านเมื่อชนขอบ ไม่งั้นป้ายของวันขวาสุด ซึ่งเป็นวันล่าสุด = วันที่คนดูบ่อยที่สุด จะโดนตัดครึ่ง
  let left = x + 16; if(left + b.width > vw - 8) left = Math.max(8, x - 16 - b.width);
  let top = y + 16;  if(top + b.height > vh - 8)  top = Math.max(8, y - 16 - b.height);
  el.style.left = left + 'px';
  el.style.top = top + 'px';
}
function wtTipHide(){ const el = document.getElementById('wtTip'); if(el) el.hidden = true; }

function wtTipHtml(t){
  const d = t.dataset;
  if(d.wtTip === 'one')
    /* ⚠️ สีต้องผ่าน escapeHtml() ตรงนี้ด้วย — ค่าที่อ่านกลับจาก dataset เป็นค่าดิบ
       ที่ escape ไว้ตอนเขียน attribute ถูกเบราว์เซอร์ถอดกลับให้แล้ว · สีของขั้นที่ซิงค์มา
       ไม่ถูกตรวจรูปแบบที่ไหนเลย (validProcessList ไม่ดูช่อง color) จึงแตก attribute ได้จริง
       ผู้ตรวจ #132 รันพิสูจน์ว่าสคริปต์ทำงาน — แรงกว่ารู CSS ที่ CLAUDE.md จดไว้ (G3) */
    return `<div class="th"><span style="display:inline-block;width:9px;height:9px;border-radius:2px;`
      + `background:${escapeHtml(d.wtColor)}"></span> ${escapeHtml(d.wtName)}</div>`
      + `<div><span class="big">${numFmt(+d.wtV)}</span><span class="unit">${escapeHtml(d.wtUnit || '')}</span></div>`
      + (d.wtSub ? `<div class="th" style="margin:4px 0 0">${escapeHtml(d.wtSub)}</div>` : '');
  const c = wtCur[d.wtKey];
  if(!c) return '';
  const i = +d.wtI;
  const when = c.spans ? `${fmtDateTH(c.spans[i].from)} – ${fmtDateTH(c.spans[i].to)}` : fmtDateTH(c.labels[i]);
  /* 🔒 **เรียงตามลำดับขั้นในสาย ห้ามเรียงมากไปน้อย** (เจ้าของสั่ง 11 พ.ย. 2569)
     ของเดิมเรียงมากไปน้อย ซึ่งทำให้ลำดับของขั้น **สลับที่ทุกครั้งที่เลื่อนไปวันอื่น**
     คนอ่านจึงต้องอ่านชื่อขั้นใหม่ทุกป้าย แทนที่จะจำได้ว่าบรรทัดที่สามคือขั้นไหน
     `c.procs` เรียงตาม PROCESSES / MAIN_PROCESSES มาแล้ว จึงไม่ต้องเรียงอะไรเพิ่ม
     และตรงกับลำดับของคำอธิบายสี แถบแท่งในกลุ่ม และปุ่มของหน้าคีย์ยอด */
  return `<div class="th">${escapeHtml(when)} · หน่วยเป็นชิ้น`
    + (c.weekly ? (d.wtKey === 'daily' ? ' (รวมทั้งสัปดาห์)' : ' (ณ วันสุดท้าย)') : '') + '</div>'
    + c.procs.map(sid=>{
        const v = c.data[sid][i];
        return `<div class="r${v ? '' : ' dim'}"><i style="background:${escapeHtml(PROCESS_COLORS[sid])}"></i>`
          + `<span class="n">${escapeHtml(PROCESS_LABELS[sid])}</span><b>${numFmt(v)}</b></div>`;
      }).join('')
    /* 🔒 แถวรวม — เจ้าของขอเมื่อ 12 พ.ย. 2569 เพราะเลขใต้กราฟ "ตัวเล็กไปนิดนึง" สำหรับคนอ่านตัวจริง
       ⚠️ ต้องบวกจาก `c.procs` ซึ่งเป็นชุดเดียวกับแถวที่เพิ่งวาดไปข้างบน ไม่ใช่ทุกขั้น
          ไม่งั้นคนที่บวกแถวในป้ายตามจะได้คนละเลขกับบรรทัดรวมที่อยู่ใต้มันเอง
       ⚠️ เลขนี้ต้องเท่ากับเลขใต้วันที่บนแกนเสมอ — ทั้งคู่คิดจากขั้นที่แสดงอยู่เหมือนกัน */
    + `<div class="r tot"><i></i><span class="n">รวม</span>`
      + `<b>${numFmt(c.procs.reduce((a, sid)=>a + c.data[sid][i], 0))}</b></div>`;
}

/* ---------- วาดหน้า ---------- */

function wtDrawSection(key){
  const ids = WT_IDS[key], body = document.getElementById(ids.body);
  const all = key === 'wip' ? MAIN_PROCESSES : PROCESSES;
  const procs = wtProcs(key, all);
  wtLegend(ids.legend, all, key);
  const r = wtReadRange(key);
  if(r.error){
    body.innerHTML = `<div class="empty-hint">${escapeHtml(r.error)}</div>`;
    document.getElementById(ids.cap).textContent = '';
    wtCur[key] = null;
    /* ⚠️ ต้องทำเครื่องหมายว่าช่วงนี้ใช้ไม่ได้ ไม่ใช่ปล่อย wtRange ค้างของเก่าไว้
       ไม่งั้นแถบเทียบช่วงจะอ้างวันที่ที่ไม่ตรงกับช่องบนจอ = จอโกหก (ผู้ตรวจ #132) */
    wtRange[key] = Object.assign({}, wtRange[key], {invalid: true});
    // ปุ่มสำเร็จรูปต้องไม่ไฮไลต์ค้าง ไม่งั้นจอบอกว่ากำลังดู 14 วันทั้งที่ช่วงใช้ไม่ได้
    document.querySelectorAll(`.wtrng[data-rng="${key}"] button`)
      .forEach(b=>b.setAttribute('aria-pressed', 'false'));
    return;
  }
  wtRange[key] = {startISO: r.startISO, endISO: r.endISO};
  wtSyncInputs(key);
  const sub = wtSubName();
  const raw = key === 'wip'
    ? wipDailySeries(r.startISO, r.endISO, sub)
    : buildDailyTotals(r.startISO, r.endISO, sub);
  /* 🚨 สองกราฟรวมรายสัปดาห์ **คนละวิธี และสลับกันไม่ได้เด็ดขาด**
     · ยอดผลิต = ผลบวกทั้งสัปดาห์ (ของที่ทำได้)
     · ยอดค้าง = ค่าของวันสุดท้าย (ของที่กองอยู่) — บวกเจ็ดวันได้เลขสูงกว่าความจริงเจ็ดเท่า */
  const weekly = raw.labels.length > CHART_DAILY_MAX;
  const b = !weekly ? raw
    : (key === 'wip' ? bucketWeeklyLast(raw.labels, raw.data, all) : bucketWeekly(raw.labels, raw.data));
  wtCur[key] = {labels: b.labels, data: b.data, procs, spans: weekly ? b.spans : null, weekly};
  document.getElementById(ids.cap).textContent =
    `${fmtDateTH(r.startISO)} – ${fmtDateTH(r.endISO)} (${raw.labels.length} วัน)`
    + (weekly ? ` · รวมรายสัปดาห์ จ–อา · ${b.labels.length} สัปดาห์` : '');
  if(wtMode[key] === 'cards'){ wtCards(key, b.labels, b.data, procs, weekly); return; }
  drawGroupedBars(body, b.labels, b.data, procs, {
    spans: weekly ? b.spans : null, minPerSlot: weekly ? 46 : 14,
    tipPrefix: key === 'wip' ? 'ค้างหน้า ' : '', hitKey: key, wrap: true, totals: true
  });
  /* ⚠️ ใต้กราฟเหลือเฉพาะประโยคที่ **ขึ้นกับสิ่งที่เห็นตรงหน้า** — คำอธิบายคงที่ย้ายไปอยู่ใน
     <details class="wtexp"> ใต้หัวข้อแล้ว (เจ้าของสั่ง 12 พ.ย. 2569 "ปกติผู้ใช้ไม่อ่านอยู่แล้ว")
     🚨 **ประโยคของการรวมรายสัปดาห์ห้ามพับตาม** — "ยอดค้างของสัปดาห์" อ่านได้สองแบบ
        และผิดไปเจ็ดเท่าถ้าอ่านผิดแบบ · มันขึ้นเฉพาะตอนรวมสัปดาห์ จึงไม่ได้รกตลอดเวลา
     ⚠️ ห้ามย้ายคำอธิบายคงที่กลับมาวาดด้วยสคริปต์ — กล่อง <details> ที่คนเพิ่งกางจะหุบเอง
        ทุกครั้งที่ซิงค์อัตโนมัติวาดหน้าใหม่ (ทุก 20 วิ) และโฟกัสตกไป BODY (G2) */
  if(weekly) body.insertAdjacentHTML('beforeend', `<div class="wtnote">${wtWeeklyNote(key)}</div>`);
}

/** หน้า "ยอดค้างรายวัน" — ภาพนิ่งวันนี้สองใบ แล้วเส้นเวลาสองชุด ชุดละช่วงวันของตัวเอง */
function renderWipTrend(){
  const sub = wtSubName();
  wtLegend('wtPoLegend', PROCESSES, null);
  drawStageBars(document.getElementById('wtPo'), PROCESSES, poNotDoneNow(sub));
  wtRenderDue(sub);
  document.getElementById('wtSubNote').textContent = sub
    ? `กำลังดูเฉพาะ ${sub} — มีผลกับทุกกราฟและรายการในหน้านี้`
    : 'กำลังดูรวมทุกหน่วย';

  /* ⚠️ ใบที่ยอดสะสมย้อนแย้ง (คีย์ขั้นหลังมากกว่าขั้นหน้า) ถูกครอบให้ "ของที่ไหลต่อ ≤ ของที่ไหลเข้า"
     เลขบนหน้านี้ของใบพวกนั้นจึงไม่ใช่ยอดดิบ · ถ้าหน้านี้เงียบ คนที่เอาไปเทียบกับยอดที่คีย์ไว้จริง
     จะสรุปว่า "ยอดไม่ตรง" ทั้งที่การครอบเป็นสิ่งที่ตั้งใจทำ */
  const cumAll = buildCumMap(state.records);
  const anom = activeOrders()
    .filter(o=>(!sub || o.subName === sub) && hasOrderAnomaly(cumAll[o.id] || emptyCum()))
    .map(o=>({o, bad: orderAnomalyPairs(cumAll[o.id] || emptyCum())}));
  const anomEl = document.getElementById('wtAnom');
  /* ⚠️ ต้องคุมด้วย style.display ไม่ใช่ .hidden — .wtanom ตั้ง display:flex ไว้ ซึ่งชนะ [hidden] */
  anomEl.style.display = anom.length ? 'flex' : 'none';
  if(anom.length){
    /* ⚠️ จำว่าโฟกัสค้างอยู่ปุ่มไหนก่อนวาดทับ — ซิงค์อัตโนมัติเรียก renderWipTrend() ทุก 20 วิ
       คนที่ Tab มาค้างไว้จะตกไป BODY เองโดยไม่ได้กดอะไร (G2 · กฎเดียวกับปุ่มคำอธิบายสี) */
    const act = document.activeElement;
    const wasToggle = !!(act && act.id === 'wtAnomToggle');
    const wasPo = act && act.dataset ? act.dataset.anomPo : null;
    anomEl.innerHTML = `<span class="badge amber">ข้อมูลย้อนแย้ง ${numFmt(anom.length)} ใบ</span> `
      + '<span>คีย์ขั้นหลังมากกว่าขั้นหน้า '
      + 'หน้านี้ถือว่า<b>ของที่ไหลต่อไปขั้นถัดไปไม่เกินของที่ไหลเข้ามา</b> '
      + 'ยอดค้างรวมจึงไม่เกินยอดสั่ง · <b>เลขของใบพวกนี้จึงเป็นค่าที่ถูกครอบไว้ ไม่ใช่ยอดดิบที่คีย์มา</b> '
      + 'ยอดดิบดูได้ที่หน้าแก้ไขรายการ · ใบที่ไม่ย้อนแย้งไม่ถูกครอบเลย</span>'
      + `<button type="button" class="wanom-t" id="wtAnomToggle" aria-expanded="${wtAnomOpen}">`
      + `${wtAnomOpen ? 'ซ่อนรายการ ▴' : 'ดูรายการ ▾'}</button>`
      + (wtAnomOpen ? anomalyListHtml(anom) : '');
    const tg = document.getElementById('wtAnomToggle');
    if(tg) tg.addEventListener('click', ()=>{ wtAnomOpen = !wtAnomOpen; renderWipTrend(); });
    /* 🚨 ปุ่มเลข PO ต้องพาไปหน้าแก้ไขรายการจริง — `anomalyListHtml()` วาดปุ่มที่มี title
       สัญญาว่าจะพาไป แต่ตัวมันเองไม่ได้ผูกตัวจับคลิกให้ กล่องไหนเอาไปใช้ต้องผูกเอง
       ไม่ผูก = ปุ่มหน้าตาเป็นลิงก์ที่กดแล้วเงียบ ซึ่งลบล้างข้อ "ตามต่อได้" ที่เป็นเหตุผลของแถบนี้
       (ผู้ตรวจ #132 รันพิสูจน์ว่ากดแล้วแท็บไม่เปลี่ยนและช่องค้นหายังว่าง) */
    anomEl.querySelectorAll('[data-anom-po]').forEach(el=>{
      el.addEventListener('click', ()=> openRecordsForPo(el.dataset.anomPo));
    });
    // CSS.escape เพราะรหัส PO ซิงค์ข้ามเครื่องได้ และไม่ได้กรองอักขระ (G3)
    if(wasToggle){ if(tg) tg.focus(); }
    else if(wasPo){
      const back = anomEl.querySelector(`[data-anom-po="${CSS.escape(wasPo)}"]`);
      if(back) back.focus();
    }
  }

  wtDrawSection('wip');
  wtDrawSection('daily');
  wtRenderDiff();
}
/* ⚠️ ต้องอยู่นอกฟังก์ชัน — แถบถูกวาดใหม่ทั้งก้อนทุกครั้งที่เปลี่ยนตัวกรอง
   เก็บไว้ข้างในแล้วรายการจะหุบเองทุกครั้งที่คนขยับตัวกรอง
   ⚠️ **ไม่เก็บลง state** เหมือนตัวกรองอื่นของหน้านี้ (E1–E4) · เปิดโปรแกรมใหม่เริ่มที่หุบเสมอ
   (เคยมีตัวแปรฝาแฝดชื่อ anomOpen ของแดชบอร์ด ซึ่งถูกลบไปพร้อมแท็บนั้นเมื่อ 12 พ.ย. 2569) */
let wtAnomOpen = false;
/* ใบที่เลือกในส่วน "ใบที่ยังส่งไม่ครบ" — sel = o.id (poNo|pn ไม่ใช่ poNo เฉย ๆ · PO เดียวกันคนละ P/N มีได้)
   gone = เลข PO ของใบที่เพิ่งหลุดจากรายการ · sub = Sub-Name ตอนวาดครั้งก่อน (แยก "คนเปลี่ยนหน่วยเอง"
   ออกจาก "ข้อมูลเปลี่ยน") · rows = รายการชุดล่าสุด ให้การคลิกกับช่องค้นหาใช้โดยไม่ต้องคิดใหม่
   html = สตริงของแถวที่เขียนลงจอล่าสุด (ข้ามการเขียนทับเมื่อเหมือนเดิม · null = ต้องเขียนใหม่)
   ⚠️ **ไม่เก็บลง state** เหมือน wtAnomOpen (E1–E4) · เปิดโปรแกรมใหม่เริ่มที่แถวแรก ช่องค้นหาว่าง
   ⚠️ คำค้นอ่านจากช่อง #wtLdSearch ตรง ๆ ไม่มีตัวแปรซ้ำ — ช่องอยู่ใน HTML คงที่ จึงรอดการวาดใหม่เอง */
const wtLd = {sel: null, gone: '', sub: null, rows: [], html: null};

/* ---------- แท็บยอดค้างรายวัน: ผูกปุ่ม ----------
 * ⚠️ ตั้งช่วงวันตั้งต้นลงช่องก่อน แล้วค่อยวาดครั้งแรก — wtReadRange() อ่านจากช่อง
 *    ถ้าช่องยังว่าง การวาดครั้งแรกจะขึ้นข้อความ "เลือกทั้งจากวันที่และถึงวันที่" ทั้งที่ไม่ได้ผิดอะไร
 *    (กฎเดียวกับที่แดชบอร์ดเคยต้องตั้งช่วงวันก่อน openState() ก่อนถูกลบทั้งแท็บ) */
wtSetRange('wip', WT_DEFAULT_DAYS);
wtSetRange('daily', WT_DEFAULT_DAYS);
wtSyncInputs('wip');
wtSyncInputs('daily');

document.getElementById('wtSubFilter').addEventListener('change', renderWipTrend);

document.getElementById('view-wiptrend').addEventListener('click', e=>{
  const rb = e.target.closest('.wtrng button');
  if(rb){
    const key = rb.closest('.wtrng').dataset.rng;
    wtSetRange(key, +rb.dataset.days);
    wtSyncInputs(key);
    wtDrawSection(key);
    wtRenderDiff();
    return;
  }
  const seg = e.target.closest('.wtseg button');
  if(seg){
    const key = seg.dataset.view;
    wtMode[key] = seg.dataset.mode;
    [...seg.parentNode.children].forEach(b=>b.setAttribute('aria-pressed', String(b === seg)));
    wtDrawSection(key);
    return;
  }
  const lg = e.target.closest('[data-wt-lg]');
  if(lg){
    const key = lg.dataset.wtLg, p = lg.dataset.proc;
    /* ⚠️ ห้ามปิดจนไม่เหลือสักขั้น
       ด่านตกกลับใน wtProcs() กันกราฟเปล่าไว้ก็จริง แต่ทำให้จอขัดกับตัวเอง —
       ทุกปุ่มขีดฆ่าและ aria-pressed=false ขณะที่กราฟยังวาดครบทุกขั้น (ผู้ตรวจ #132 รันเจอ)
       ต้องเช็กก่อนเพิ่มลง Set เพราะ Set นี้อยู่ถาวรตลอดอายุของหน้า ไม่ได้สร้างใหม่ทุกครั้งที่วาด */
    const all = key === 'wip' ? MAIN_PROCESSES : PROCESSES;
    /* ⚠️ นับเฉพาะขั้นที่ยังมีอยู่จริง — wtHidden เก็บ id ไว้ถาวร ขั้นที่ถูกซ่อนจากแผงจัดการขั้น
       ทีหลังจะค้างอยู่ใน Set แล้วทำให้ด่านนี้ปฏิเสธเร็วกว่าที่ควร (ผู้ตรวจ #132 รอบ 2 อ่านโค้ดเจอ) */
    const offNow = all.filter(x=>wtHidden[key].has(x)).length;
    if(!wtHidden[key].has(p) && offNow + 1 >= all.length){
      toast('ต้องเหลือไว้อย่างน้อยหนึ่งขั้น');
      return;
    }
    if(wtHidden[key].has(p)) wtHidden[key].delete(p); else wtHidden[key].add(p);
    wtDrawSection(key);
    /* ⚠️ คืนโฟกัสให้ปุ่มเดิม — คำอธิบายสีถูกวาดใหม่ทั้งแถบ ไม่คืนแล้วคนที่ไล่ด้วยแป้นพิมพ์
       ตกไป BODY แล้วต้องเริ่มจากต้นหน้าใหม่ทุกครั้งที่ปิดขั้น (G2 · กฎเดียวกับ #dayProcBtns) */
    const back = document.querySelector(`[data-wt-lg="${key}"][data-proc="${p}"]`);
    if(back) back.focus();
  }
});

/* ส่วน "ใบที่ยังส่งไม่ครบ": มอบหมายที่กรอบ เพราะแถวถูกวาดใหม่ทุกรอบ
   คลิกแถว = เปลี่ยนแค่กราฟ ไม่วาดรายการใหม่และไม่เลื่อนกรอบ */
document.getElementById('wtLdRows').addEventListener('click', e=>{
  const b = e.target.closest('.ldrow');
  if(!b) return;
  wtLd.sel = b.dataset.ldKey;
  wtLd.gone = '';
  wtLd.html = null;
  e.currentTarget.querySelectorAll('.ldrow').forEach(x=>x.setAttribute('aria-pressed', String(x === b)));
  wtLdDetail();
});
// ลูกศรขึ้น/ลงย้ายแถวและเลือกไปด้วย — รายการยาวเป็นร้อยแถวไม่ต้อง Tab ทีละแถว
document.getElementById('wtLdRows').addEventListener('keydown', e=>{
  if(e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
  const rows = [...e.currentTarget.querySelectorAll('.ldrow')], i = rows.indexOf(document.activeElement);
  if(i < 0) return;
  e.preventDefault();
  const nx = rows[Math.max(0, Math.min(rows.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))];
  nx.focus({preventScroll: true});
  nx.scrollIntoView({block: 'nearest'});
  nx.click();
});
// รอหยุดพิมพ์ก่อนค่อยกรอง · วาดเฉพาะแถว กราฟไม่เปลี่ยนตามการพิมพ์ (เปลี่ยนเมื่อคลิกแถวเท่านั้น)
let wtLdTimer = 0;
document.getElementById('wtLdSearch').addEventListener('input', ()=>{
  clearTimeout(wtLdTimer);
  wtLdTimer = setTimeout(wtLdRowsDraw, 250);
});

['wtWipFrom', 'wtWipTo'].forEach(id=>
  document.getElementById(id).addEventListener('change', ()=>{ wtDrawSection('wip'); wtRenderDiff(); }));
['wtDailyFrom', 'wtDailyTo'].forEach(id=>
  document.getElementById(id).addEventListener('change', ()=>{ wtDrawSection('daily'); wtRenderDiff(); }));

/* pointer ครอบทั้งเมาส์และนิ้ว — จอสัมผัสไม่มี hover จิ้มแล้วต้องขึ้น */
function wtOnPoint(e){
  const t = e.target.closest ? e.target.closest('[data-wt-tip]') : null;
  if(t) wtTipShow(wtTipHtml(t), e.clientX, e.clientY); else wtTipHide();
}
document.addEventListener('pointermove', wtOnPoint);
document.addEventListener('pointerdown', wtOnPoint);
window.addEventListener('scroll', wtTipHide, true);
window.addEventListener('blur', wtTipHide);

/* เดิมชื่อ renderDashFilterOptions() — เปลี่ยนเมื่อ 12 พ.ย. 2569 ตอนลบแท็บ Dashboard
   มันเติมรายชื่อให้ช่องเลือกของสามหน้า (คีย์ยอด · ยอดรายวันทุกขั้น · ยอดค้างรายวัน) ไม่ใช่ของแดชบอร์ดอย่างเดียว */
function renderFilterOptions(){
  fillSelect('entryWeekFilter', uniqueSorted(activeOrders().map(o=>o.week)));
  // รายชื่อมาจากข้อมูลจริง ไม่ fix ไว้ — โรงงานเพิ่มหน่วยใหม่แล้วต้องโผล่เอง
  // เหมือนที่หน้ายอดคงคลัง FG ทำอยู่
  fillSelect('entrySubFilter', uniqueSorted(activeOrders().map(o=>o.subName)));
  fillSelect('dayWeekFilter', uniqueSorted(activeOrders().map(o=>o.week)));
  fillSelect('daySubFilter', uniqueSorted(activeOrders().map(o=>o.subName)));
  fillSelect('wtSubFilter', uniqueSorted(activeOrders().map(o=>o.subName)));
  // แท็บสถานะ: ค่าเป็นสตริงก่อนเข้า fillSelect — สัปดาห์ที่ซิงค์มาเป็น number ไม่งั้นค่าที่เลือกหลุดทุกรอบซิงค์ (includes เทียบชนิด)
  for(const [id, k] of [['srWeek', 'week'], ['srSub', 'subName']]) fillSelect(id, uniqueSorted(activeOrders().map(o=> o[k] == null ? '' : String(o[k]))));
}


/* ช่อง Aging — ระบายสีให้กวาดตาเจอใบที่ค้างนานได้ทันที (issue #41)
 * 🔒 สีเทียบกับกำหนดของ **ขั้นที่หน้านั้นกำลังเลือกดู** ไม่ใช่กำหนดส่ง — เจ้าของสั่ง 3 ธ.ค. 2569
 * 🚨 **สีตอบคำถามเรื่องวันอย่างเดียว — "ทำครบแล้ว" ห้ามทาเขียว** เจ้าของสั่ง 4 ธ.ค. 2569
 *    เขียวมีความหมายเดียวคือ "ยังไม่เลยกำหนดของขั้นนี้" · ขั้นที่ทำครบแล้วแต่เลยกำหนดไปแล้วต้องยังแดง
 *    ไม่งั้นเขียวแปลได้สองอย่างในคอลัมน์เดียว แล้วคนอ่านแยกไม่ออกว่าอันไหนเป็นอันไหน
 * ⚠️ ป้าย "วันที่ผิด" ยังเขียวได้ถ้าใบส่งครบแล้ว — เป็นป้ายบอกข้อมูลเสีย ไม่ใช่คำตอบเรื่องกำหนดวัน
 * ⚠️ ขั้นที่ยังไม่ตั้งจำนวนวัน (null/undefined) ห้ามเดาเป็น 0 → เลขเปล่าไม่มีสี (A4)
 * เหตุผลเต็ม · กฎเดิมที่ถูกแทน · ผลพ่วงที่เจ้าของรับไว้: CLAUDE.md ค้นด้วย `สีของช่อง Aging` */
function agingCell(orderDate, ref, statusCode, process){
  if(implausibleDate(orderDate, ref))
    return `<span class="badge ${statusCode==='done' ? 'green' : 'red'}" title="วันที่สั่ง ${escapeHtml(String(orderDate))} เป็นไปไม่ได้ — ตรวจไฟล์แผน แล้วกด &quot;ดึงข้อมูลใหม่ทั้งหมด&quot; ในหน้าข้อมูล &amp; แชร์">วันที่ผิด</span>`;
  const aging = daysBetween(orderDate, ref);
  if(aging==null) return '—';
  const txt = numFmt(aging);
  /* 🚨 ขั้นนับแยกไม่ถูกตัดสินด้วยกำหนดวัน (A3 · A5) — ที่นี่แปลว่า "สายการผลิต" จึงต้องไม่รวมมัน
   *    แผงตั้งค่าวาดช่องจำนวนวันให้ขั้นนับแยกด้วย (เจ้าของสั่งเผื่อไว้ 20 ก.ย. 2026) และค่านั้นลง
   *    คอลัมน์ deadline ของรายงาน Excel = มีเหตุให้คนกรอกจริง · กรอกแล้วแท็บนั้นแดงทุกใบตลอดไป
   *    เพราะยอดขั้นนับแยกไม่ได้ไหลมาจากขั้นไหนและไม่ได้ส่งต่อให้ขั้นไหน กำหนดของมันจึงไม่ได้แปลว่าช้า (ผู้ตรวจ #147) */
  const sp = PROCESS_BY_ID[process];
  const off = sp && sp.standalone ? null : state.deadlineOffsets[process];
  if(off==null) return txt;
  if(aging > off) return `<span class="badge red">${txt}</span>`;
  if(off - aging <= 3) return `<span class="badge amber">${txt}</span>`;
  return `<span class="badge green">${txt}</span>`;
}








/* ---------- Render: Data tab ---------- */
function loadSettingsIntoForm(){
  document.getElementById('deviceName').value = state.deviceName || '';
  fillOffsetInputs();
}

/* ---------- Merge logic ---------- */
function computeMergePlan(incoming){
  const plan = {newOrders:[], updOrders:[], newRecords:[], conflictRecords:[], skipRecords:0};
  // ไฟล์ที่ export มาจากเครื่องที่ยังมีวันที่เพี้ยน (ก่อนแก้บั๊กนี้) ต้องซ่อมก่อนนำมาเทียบ
  // ไม่งั้นการจับคู่ record ด้วย key ที่มี date จะไม่ตรงและได้รายการซ้ำ
  (incoming.orders||[]).forEach(o=>normalizeRowDates(o, ORDER_DATE_FIELDS));
  (incoming.records||[]).forEach(r=>normalizeRowDates(r, RECORD_DATE_FIELDS));
  const orderMap = {}; state.orders.forEach(o=>orderMap[o.id]=o);
  (incoming.orders||[]).forEach(io=>{
    const existing = orderMap[io.id];
    if(!existing) plan.newOrders.push(io);
    else if(new Date(io.updatedAt||0) > new Date(existing.updatedAt||0)) plan.updOrders.push(io);
  });
  const recKey = r=>r.orderId+'|'+r.process+'|'+r.date;
  const localRecMap = {}; state.records.forEach(r=>localRecMap[recKey(r)] = r);
  (incoming.records||[]).forEach(ir=>{
    const k = recKey(ir);
    const local = localRecMap[k];
    if(!local){ plan.newRecords.push(ir); }
    else if(Number(local.qty)===Number(ir.qty)){ plan.skipRecords++; }
    else {
      const irNewer = new Date(ir.updatedAt||0) > new Date(local.updatedAt||0);
      plan.conflictRecords.push({local, incoming:ir, winner: irNewer? 'incoming':'local'});
    }
  });
  return plan;
}
function showMergeModal(plan){
  let html = `<p>รายการแผนงาน: ใหม่ <b>${plan.newOrders.length}</b> รายการ, จะอัปเดต <b>${plan.updOrders.length}</b> รายการ</p>
    <p>บันทึกยอดรายวัน: ใหม่ <b>${plan.newRecords.length}</b> รายการ, ซ้ำเหมือนเดิม <b>${plan.skipRecords}</b> รายการ${plan.conflictRecords.length? `, <span style="color:var(--red)">ขัดแย้งกัน ${plan.conflictRecords.length} รายการ (ใช้ค่าล่าสุดตามเวลาบันทึก)</span>`:''}</p>`;
  if(plan.conflictRecords.length){
    html += `<div class="small muted">ตัวอย่างรายการขัดแย้ง:<br>` +
      plan.conflictRecords.slice(0,6).map(c=>{
        const winVal = c.winner==='incoming'? c.incoming.qty : c.local.qty;
        return `${escapeHtml(c.local.orderId)} (${escapeHtml(c.local.process)}, ${escapeHtml(c.local.date)}): ${escapeHtml(c.local.qty)} vs ${escapeHtml(c.incoming.qty)} → ใช้ ${escapeHtml(winVal)}`;
      }).join('<br>') + `</div>`;
  }
  if(!plan.newOrders.length && !plan.updOrders.length && !plan.newRecords.length && !plan.conflictRecords.length){
    html += `<p class="muted">ไม่มีข้อมูลใหม่ที่จะรวม — ข้อมูลทั้งสองเครื่องเหมือนกันแล้ว</p>`;
  }
  document.getElementById('mergeSummary').innerHTML = html;
  document.getElementById('mergeModal').classList.add('show');
}
function applyMerge(plan){
  // ติด _dirty:true ให้ทุกรายการที่รวมเข้ามาจากไฟล์ — เผื่อเครื่องนี้ต่อ Google Sheets อยู่ด้วย
  // จะได้ส่งขึ้นเซิร์ฟเวอร์ต่อในซิงค์รอบถัดไป (ไม่ใช่แค่รวมในเครื่องนี้เฉย ๆ)
  const orderMap = {}; state.orders.forEach((o,i)=>orderMap[o.id]=i);
  plan.newOrders.forEach(io=>state.orders.push(Object.assign({}, io, {_dirty:true})));
  plan.updOrders.forEach(io=>{ const i=orderMap[io.id]; if(i!=null) state.orders[i]=Object.assign({}, io, {_dirty:true}); });
  plan.newRecords.forEach(ir=>state.records.push(Object.assign({}, ir, {_dirty:true})));
  plan.conflictRecords.forEach(c=>{
    const idx = state.records.findIndex(r=>r.orderId===c.local.orderId && r.process===c.local.process && r.date===c.local.date);
    if(idx>-1) state.records[idx] = Object.assign({}, c.winner==='incoming' ? c.incoming : c.local, {_dirty:true});
  });
  /* 🚨 ต้องคลายตรงนี้ด้วย — นี่คือ "ประตู" ที่แถวเลื่อนเข้าสู่เครื่องที่ **ยังไม่ได้ตั้งค่า Google Sheets**
   * เครื่องแบบนั้น doSync() คืนค่าที่บรรทัดแรก ผู้เรียกที่ 2 กับ 3 จึงไม่เคยวิ่งเลย
   * ถ้าปล่อยให้แถวเลื่อนนอนอยู่ แล้วมีคน "นำเข้าไฟล์แผนทับ" ก่อนเปิดโปรแกรมรอบหน้า จะได้ **รูปผสม**:
   * วันแผนถูกจากไฟล์แล้ว แต่ท้ายยังเลื่อน · ลายเซ็นยังเข้า ตัวคลายจึงหมุนวันแผนที่เพิ่งถูกไปผิดช่อง
   * (ผู้ตรวจ #138 รันพิสูจน์ · ไม่ได้มาร์ค _dirty เอง จึงไม่ขัดกฎ 🚨🚨) */
  unshiftShiftedOrders(state.orders);
  saveState();
  doSync();
}

/* ---------- Excel report export ---------- */
async function exportExcelReport(){
  const allCum = buildCumMap(state.records);
  const summaryRows = activeOrders().map(o=>{
    const c = allCum[o.id] || emptyCum();
    const dl = computeDeadlines(o);
    return {
      'สัปดาห์': o.week, 'PO No.': o.poNo, 'P/N': o.pn, 'Sub-Name': o.subName,
      'Order Qty': o.orderQty, 'Order Date': o.orderDate,
      // ⚠️ ลำดับคอลัมน์ต้องคงที่ — สะสมครบทุกขั้น แล้ว WIP แล้ว Deadline (ไฟล์ถูกส่งต่อไปใช้ข้างนอก)
      ...Object.fromEntries(PROCESSES.map(p=>[ptext(p, 'cumExport'), c[p]||0])),
      ...Object.fromEntries(MAIN_PROCESSES.slice(1).map((p, i)=>[ptext(p, 'waitExport'), Math.max(0, (c[MAIN_PROCESSES[i]]||0) - (c[p]||0))])),
      ...Object.fromEntries(PROCESSES.map(p=>[ptext(p, 'deadlineExport'), dl[p]]))
    };
  });
  const recordRows = state.records.filter(r=>!r.voided).sort((a,b)=>(a.date||'').localeCompare(b.date)).map(r=>{
    const o = state.orders.find(x=>x.id===r.orderId);
    return {
      'วันที่': r.date,
      'PO No.': o? o.poNo : (r.orderId||'').split('|')[0],
      'P/N': o? o.pn : (r.orderId||'').split('|')[1],
      'Process': r.process, 'จำนวน': r.qty, 'เครื่อง': r.deviceName||''
    };
  });
  const wb = new ExcelJS.Workbook();
  addSheetFromObjects(wb, 'สรุป WIP', summaryRows);
  addSheetFromObjects(wb, 'บันทึกรายวัน', recordRows);
  const buf = await wb.xlsx.writeBuffer();
  downloadBlob(buf, `รายงาน_production_${todayISO()}.xlsx`,
               'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
}

/** เขียนอาร์เรย์ของ object ลงชีตใหม่ โดยใช้ key ของตัวแรกเป็นหัวคอลัมน์
 *  แทนที่ json_to_sheet ของไลบรารีเดิม — ลำดับคอลัมน์ต้องคงที่ ไม่งั้นไฟล์ที่ส่งต่อไปข้างนอกเปลี่ยนรูปทุกครั้ง */
function addSheetFromObjects(wb, name, rows){
  const ws = wb.addWorksheet(name);
  if(!rows.length) return ws;
  const cols = Object.keys(rows[0]);
  ws.addRow(cols);
  rows.forEach(r => ws.addRow(cols.map(c => r[c] === undefined ? null : r[c])));
  return ws;
}

/* ---------- กรอกฟอร์มใบส่งสินค้า FM-ST-07 ---------- */
/*
 * ใช้วิธีเดียวกับ Call In คือเปิดไฟล์เป็นซิปแล้วแก้เฉพาะช่องที่ต้องแก้
 * ❗ ห้ามเปลี่ยนไปใช้ ExcelJS เขียนไฟล์นี้ — ทดสอบกับฟอร์มจริงแล้ว xl/drawings/ ถูกตัดทิ้งทั้งหมด
 *    ไฟล์โลโก้ยังอยู่ในซิปแต่ไม่มีอะไรบอกว่าให้วางตรงไหน โลโก้บริษัทจึงไม่ขึ้นบนกระดาษ
 *
 * ผังของฟอร์ม — อ่านจากข้อความหัวตารางทุกครั้ง ไม่ fix ตัวอักษรคอลัมน์หรือเลขแถว (ดู dnLayout)
 *   หัวใบ: ช่อง "Date___D/M/YY__(WK nn)" · หน่วยอยู่คอลัมน์ B แถวเดียวกัน
 *   แถวหัวตาราง = แถวที่มีช่อง P/N · ข้อมูลเริ่มแถวถัดไป · จบก่อนแถวแรกที่มีสูตร SUM (แถวรวม)
 *
 * ⚠️ แต่ละชีตยาวไม่เท่ากัน — TUE-U/TUE-T แถวรวมอยู่ที่ 96 แต่ TUE-H อยู่ที่ 78 (ตรวจไฟล์จริง 11 ก.ย. 2026)
 *    ของเดิม fix แถว 10-95 ทุกชีต จึงล้างยอดรวมกับช่องลงชื่อของ TUE-H ทิ้งมาตั้งแต่ 30 ส.ค. 2026
 * ⚠️ เจ้าของแทรกคอลัมน์ "ยอดส่งงาน" เมื่อ 11 ก.ย. 2026 คอลัมน์ตั้งแต่ M จึงเลื่อนไปหนึ่งช่อง
 *    ฟอร์มที่ไม่มีคอลัมน์นี้ต้องถูกปฏิเสธ ห้ามเดา — เดาผิดคือยอดลงผิดช่องบนใบที่ส่งลูกค้า
 *
 * ⚠️ ห้ามแตะ Aging · Fail · แถวรวม · ช่องลงชื่อใต้แถวรวม — เป็นของฟอร์มเอง
 * ⚠️ จำนวน/PCS = ต่อกล่อง × กล่อง + เศษ คือยอดรวมทั้งกลุ่ม P/N · ยอดราย PO ลงคอลัมน์ยอดส่งงาน
 *    #77 (8 ก.ย. 2026) เขียนยอดราย PO ทับช่องจำนวน/PCS พนักงานอ่านแล้วงง เจ้าของสั่งย้าย 11 ก.ย. 2026
 */

/** ป้ายหัวตารางที่ต้องมี -> ชื่อที่โค้ดใช้ · เทียบแบบตัดช่องว่างทิ้งและไม่สนตัวพิมพ์ ("PO  NO" = "PO NO") */
const DN_HEAD = [['P/N','pn'], ['PO NO','po'], ['Order Date','orderDate'], ['PO QTY','orderQty'],
  ['Wip bal.','wip'], ['ยอดส่งงาน','shipQty'], ['จำนวนต่อกล่อง','perBox'], ['จำนวนกล่อง','boxes'],
  ['จำนวนเศษ','remainder'], ['จำนวน/PCS','pcs'], ['Remark','remark']];
const dnKey = s => String(s).replace(/\s+/g, '').toLowerCase();

/** ผังของชีตนี้ { col, first, last, dateRef } — ขาดอะไรต้อง throw บอกคนใช้ ห้ามเดาตำแหน่ง */
function dnLayout(doc, shared){
  const rows = Array.from(doc.getElementsByTagNameNS(XL_NS, 'row'));
  const rowNo = r => Number(r.getAttribute('r'));
  const head = rows.find(r => Array.from(r.children).some(c => dnKey(cellText(c, shared)) === 'p/n'));
  if(!head) throw new Error('หาแถวหัวตาราง (ช่อง P/N) ในชีตนี้ไม่เจอ');
  const want = new Map(DN_HEAD.map(([label, k]) => [dnKey(label), k]));
  const col = {};
  Array.from(head.children).forEach(c => {
    const k = want.get(dnKey(cellText(c, shared)));
    // Remark มีสองช่อง ช่องแรกเป็นคอลัมน์ที่ซ่อนไว้ · ช่องที่พิมพ์ออกกระดาษคือช่องท้ายตาราง จึงให้ตัวหลังชนะ
    if(k && (!col[k] || k === 'remark')) col[k] = colOfRef(c.getAttribute('r'));
  });
  if(!col.shipQty) throw new Error('ฟอร์มนี้ยังเป็นฉบับเก่าที่ไม่มีคอลัมน์ "ยอดส่งงาน" — ใช้ฟอร์มฉบับที่แทรกคอลัมน์นี้แล้ว');
  const miss = DN_HEAD.filter(([, k]) => !col[k]).map(([label]) => label);
  if(miss.length) throw new Error('ฟอร์มนี้ไม่มีหัวคอลัมน์ ' + miss.join(', '));
  const first = rowNo(head) + 1;
  const total = rows.find(r => rowNo(r) >= first && Array.from(r.getElementsByTagNameNS(XL_NS, 'f'))
    .some(f => /^\s*SUM\(/i.test(f.textContent)));
  if(!total) throw new Error('หาแถวยอดรวมท้ายตาราง (สูตร SUM) ไม่เจอ');
  const dateCell = rows.filter(r => rowNo(r) < first).flatMap(r => Array.from(r.children))
    .find(c => /^Date_/i.test(cellText(c, shared)));
  if(!dateCell) throw new Error('หาช่องวันที่บนหัวใบ (Date___) ไม่เจอ');
  return { col, first, last: rowNo(total) - 1, dateRef: dateCell.getAttribute('r') };
}

/** เขียนข้อความลงช่อง โดยรักษารูปแบบเดิมไว้
 *  ใช้ inlineStr เพื่อไม่ต้องไปยุ่งกับตาราง sharedStrings ที่ใช้ร่วมกันทั้งไฟล์
 *  แตะตารางนั้นเมื่อไหร่ ช่องอื่นที่อ้างเลขเดียวกันจะเปลี่ยนตามไปด้วย */
function setTextCell(doc, rowEl, col, text, fallbackStyle){
  const c = ensureCell(doc, rowEl, col, fallbackStyle);
  c.setAttribute('t', 'inlineStr');
  while(c.firstChild) c.removeChild(c.firstChild);
  const is = doc.createElementNS(XL_NS, 'is');
  const t = doc.createElementNS(XL_NS, 't');
  t.textContent = String(text);
  is.appendChild(t); c.appendChild(is);
}

/** เขียนสูตรจำนวน/PCS ของฟอร์ม (ต่อกล่อง × กล่อง + เศษ) ลงแถวนี้
 *
 *  ใช้กับทุกแถวที่ออกใบ — แถวแรกของกลุ่มคิดยอดรวมทั้งกลุ่ม แถวที่เหลือถูก merge ทับและคิดได้ 0
 *  และกับแถวที่ไม่ได้ใช้ซึ่งมีตัวเลขนิ่งค้างจากใบที่รุ่น 8-11 ก.ย. 2026 ออกให้
 *  ถ้าปล่อยตัวเลขนั้นไว้ มันจะถูกบวกเข้ายอดรวมท้ายตารางบนใบใหม่โดยไม่มีอะไรฟ้อง
 *
 *  ⚠️ ฟอร์มจริงเก็บสูตรคอลัมน์นี้แบบ shared (ตรวจไฟล์จริง 11 ก.ย. 2026)
 *     ช่องแรกถือสูตร <f t="shared" ref="Q10:Q54" si="1">N10*O10+P10</f> ช่องที่เหลือเก็บแค่ <f t="shared" si="1"/>
 *     พอเขียนทับช่องแรก ช่องที่เหลือจะอ้างถึงสูตรที่ไม่มีอยู่ — ลูปล้างแถวท้ายจึงต้องเขียนสูตรคืนให้ช่องพวกนั้นด้วย
 *
 *  ⚠️ ห้ามใช้ clearCell() กับช่องนี้ · มันลบลูกทุกตัวรวมทั้ง <f> = ลบสูตรของฟอร์มลูกค้าทิ้ง */
function restoreQtyFormula(doc, rowEl, col, fallbackStyle){
  const n = rowEl.getAttribute('r');
  const c = ensureCell(doc, rowEl, col.pcs, fallbackStyle);
  c.removeAttribute('t');
  while(c.firstChild) c.removeChild(c.firstChild);
  const f = doc.createElementNS(XL_NS, 'f');
  f.textContent = `${col.perBox}${n}*${col.boxes}${n}+${col.remainder}${n}`;
  c.appendChild(f);
}

/** ล้างค่าในช่องแต่คงรูปแบบ (เส้นขอบ สี) ไว้ — ใช้กับแถวที่เหลือจากใบครั้งก่อน */
function clearCell(doc, rowEl, col){
  const ref = col + rowEl.getAttribute('r');
  for(const el of Array.from(rowEl.children)){
    if(el.getAttribute('r') === ref){
      el.removeAttribute('t');
      while(el.firstChild) el.removeChild(el.firstChild);
      return;
    }
  }
}

/** หา <c> ของคอลัมน์นี้ สร้างใหม่ให้ถูกลำดับถ้ายังไม่มี */
function ensureCell(doc, rowEl, col, fallbackStyle){
  const ref = col + rowEl.getAttribute('r');
  for(const el of Array.from(rowEl.children)){
    if(el.getAttribute('r') === ref) return el;
  }
  const c = doc.createElementNS(XL_NS, 'c');
  c.setAttribute('r', ref);
  if(fallbackStyle != null) c.setAttribute('s', fallbackStyle);
  const want = colIndex(col);
  let before = null;
  for(const el of Array.from(rowEl.children)){
    if(colIndex(colOfRef(el.getAttribute('r'))) > want){ before = el; break; }
  }
  rowEl.insertBefore(c, before);
  return c;
}

/** ตั้งค่า merge ของช่วงข้อมูลใหม่ทั้งหมด — ของเดิมในช่วงแถวข้อมูลถูกล้างก่อนเสมอ
 *  ไม่งั้น merge ของใบครั้งก่อนจะค้างและซ้อนทับกับของใบใหม่จนไฟล์เสีย
 *  ⚠️ ต้องเป็นช่วงแถวของชีตนี้ ไม่ใช่ 10-95 · merge ช่อง "รวม" (B78:E78) ของชีต TUE-H เคยหายเพราะเลขตายตัว */
function setDataMerges(doc, ranges, first, last){
  let mc = doc.getElementsByTagNameNS(XL_NS, 'mergeCells')[0];
  if(!mc){
    const sheetData = doc.getElementsByTagNameNS(XL_NS, 'sheetData')[0];
    if(!sheetData) return;
    mc = doc.createElementNS(XL_NS, 'mergeCells');
    sheetData.parentNode.insertBefore(mc, sheetData.nextSibling);
  }
  const inData = ref => {
    const m = /^[A-Z]+(\d+):[A-Z]+(\d+)$/.exec(ref || '');
    return m && Number(m[1]) >= first && Number(m[2]) <= last;
  };
  Array.from(mc.children).forEach(el => { if(inData(el.getAttribute('ref'))) mc.removeChild(el); });
  ranges.forEach(ref => {
    const el = doc.createElementNS(XL_NS, 'mergeCell');
    el.setAttribute('ref', ref);
    mc.appendChild(el);
  });
  mc.setAttribute('count', String(mc.children.length));
  if(!mc.children.length && mc.parentNode) mc.parentNode.removeChild(mc);
}

/** กรอกฟอร์มแล้วคืนไฟล์ใหม่ · groups มาจาก deliveryGroups() */
/** ใบสั่งที่คนติ๊กไว้เองว่าให้ขึ้นในใบ ทั้งที่รอบนี้ไม่ได้ส่งของใบนั้น
 *
 *  ⚠️ ตั้งใจ "ไม่เก็บลงข้อมูลและไม่ซิงค์" ตามที่เจ้าของสั่ง 3 ก.ย. 2026
 *     เหตุผลของเจ้าของ — คนที่ปริ้นใบคือคนที่เซฟไฟล์ออกมาอยู่แล้ว การซิงค์จึงไม่มีประโยชน์
 *     และถ้าติ๊กค้างไว้ข้ามวัน พนักงานจะเลิกตรวจสอบว่ารอบนี้ควรใส่ใบไหนบ้าง
 *
 *  จึงล้างทิ้งทุกครั้งที่เปลี่ยนวันที่หรือหน่วย — บังคับให้ตัดสินใจใหม่ทุกใบ */
let dnExtraRows = new Set();
let dnExtraKey = '';

/** ใบสั่งที่จะได้บรรทัดบนกระดาษจริง
 *
 *  ⚠️ ต่างจากบนจอโดยตั้งใจ · บนจอต้องเห็นทุกใบของกลุ่ม ไม่งั้นไม่มีช่องให้กรอก
 *     บนกระดาษเอาเฉพาะใบที่มีของส่งรอบนี้ เพราะใบส่งสินค้าคือรายการ "ของที่ส่งไปกับรอบนี้"
 *     ไม่ใช่รายการใบสั่งที่ยังค้างอยู่ (PR #43)
 *
 *  ...บวกใบที่คนติ๊กไว้เอง — เจ้าของเจอกรณีจริงที่ Delta ยังค้างใบหนึ่งอยู่
 *  และอยากให้ใบนั้นปรากฏบนกระดาษ ทั้งที่ของรอบนี้ตัดเข้าใบอื่นไปหมดแล้ว
 *  ใส่จำนวนให้ใบนั้นไม่ได้เพราะยอดส่งจะเกินของจริง จึงต้องเป็นการเลือกด้วยมือ */
const shippedOrders = g => g.orders.filter(x => x.alloc > 0 || dnExtraRows.has(x.o.id));

async function fillDeliveryForm(zip, path, unit, date, groups, week){
  const doc = parseXml(await zip.file(path).async('string'));
  const L = dnLayout(doc, await readSharedStrings(zip));
  const col = L.col;
  const lineCount = groups.reduce((s,g)=> s + shippedOrders(g).length, 0);
  if(lineCount > L.last - L.first + 1){
    throw new Error(`ชีต ${unit} มีที่ให้ ${L.last-L.first+1} บรรทัด แต่มี ${lineCount} บรรทัดที่จะส่ง — ต้องแยกเป็นสองใบ`);
  }
  const rowByNo = {};
  Array.from(doc.getElementsByTagNameNS(XL_NS, 'row'))
    .forEach(r => { rowByNo[Number(r.getAttribute('r'))] = r; });

  // รูปแบบประจำคอลัมน์ เอาไว้ใช้กับแถวที่ยังไม่มีช่องนั้นอยู่เลย
  // ⚠️ สำคัญกับคอลัมน์ Order Date เป็นพิเศษ — ช่องที่สร้างใหม่โดยไม่มีรูปแบบ
  //    จะโชว์เป็นเลขดิบแทนที่จะเป็นวันที่ ซึ่งอ่านไม่รู้เรื่องบนกระดาษ
  const styleOf = {};
  Object.values(col).forEach(letter=>{
    for(let n=L.first; n<=L.last; n++){
      const rowEl = rowByNo[n];
      if(!rowEl) continue;
      const c = Array.from(rowEl.children).find(x=>x.getAttribute('r')===letter+n);
      if(c && c.getAttribute('s') != null){ styleOf[letter] = c.getAttribute('s'); break; }
    }
  });

  const d = date.split('-');
  const dateLabel = `Date___${Number(d[2])}/${Number(d[1])}/${d[0].slice(2)}__(WK ${week})`;
  const headRow = rowByNo[Number(L.dateRef.replace(/^[A-Z]+/, ''))];
  setTextCell(doc, headRow, 'B', unit);
  setTextCell(doc, headRow, colOfRef(L.dateRef), dateLabel);

  let n = L.first;
  const merges = [];
  for(const g of groups){
    const first = n;
    for(const {o, wip, alloc, deltaWip} of shippedOrders(g)){
      const rowEl = rowByNo[n];
      if(rowEl){
        setTextCell(doc, rowEl, col.pn, g.pn, styleOf[col.pn]);
        setTextCell(doc, rowEl, col.po, o.poNo, styleOf[col.po]);
        if(o.orderDate) setNumberCell(doc, rowEl, col.orderDate, isoToExcelSerial(o.orderDate), styleOf[col.orderDate]);
        else clearCell(doc, rowEl, col.orderDate);
        setNumberCell(doc, rowEl, col.orderQty, Number(o.orderQty)||0, styleOf[col.orderQty]);
        // ⚠️ ช่องนี้ต้องเป็นยอดของ Delta ไม่ใช่ยอดที่เราคิดเอง (เจ้าของสั่ง 1 ก.ย. 2026)
        //    เพราะเลขบนใบต้องตรงกับที่ลูกค้าถืออยู่ ไม่ใช่ตรงกับบัญชีเรา
        //    ใบที่ Delta ไม่มีข้อมูล เว้นว่างไว้ ห้ามเดาด้วยยอดของเรา
        //    ห้ามหักยอดที่ Delta ยังไม่นับด้วย — เจ้าของเลือกให้หักเฉพาะหน้า FG (deltaWipLeft)
        if(deltaWip == null) clearCell(doc, rowEl, col.wip);
        else setNumberCell(doc, rowEl, col.wip, deltaWip, styleOf[col.wip]);

        /* ยอดส่งของ "ราย PO" — Delta ขอเมื่อ 8 ก.ย. 2026 · ลงคอลัมน์ยอดส่งงาน (เจ้าของสั่ง 11 ก.ย. 2026)
         *
         * ⚠️ ห้ามลงช่องจำนวน/PCS · ช่องนั้นคือยอดรวมทั้งกลุ่มที่พนักงานกับ Delta อ่าน
         *    #77 เคยลงยอดราย PO ทับช่องนั้น ยอดรวมของกลุ่มหายจากกระดาษ พนักงานอ่านแล้วงง
         *
         * ⚠️ ผลบวกยอดส่งงานของกลุ่มเท่ากับจำนวน/PCS บนกระดาษเสมอ เพราะด่าน packQty !== qty กันไว้ก่อนออกใบ */
        setNumberCell(doc, rowEl, col.shipQty, Number(alloc)||0, styleOf[col.shipQty]);
        // จำนวน/PCS เป็นสูตรทุกแถวที่ใช้ · แถวแรกคิดยอดรวมกลุ่ม แถวที่เหลือกล่อง/เศษว่างจึงคิดได้ 0 และถูก merge ทับ
        // ต้องเขียนเอง ไม่ใช่ปล่อยไว้ — ฟอร์มจริงมีสูตรแค่บางช่วงแถว และใบที่รุ่นก่อนออกให้มีตัวเลขนิ่งค้าง
        restoreQtyFormula(doc, rowEl, col, styleOf[col.pcs]);
        // ยอดบรรจุลงเฉพาะแถวแรกของกลุ่ม แถวที่เหลือเว้นว่าง เพราะกล่อง/เศษเป็นของทั้งกลุ่ม
        if(n === first){
          /* ⚠️ กลุ่มที่รอบนี้ไม่ได้ส่งของเลย — มีแต่แถวที่คนติ๊กให้ขึ้นกระดาษ
           *
           * ต้องเว้นช่องบรรจุไว้ ห้ามพิมพ์ 0 · กระดาษที่เขียนว่า "กล่องละ 0 · 0 กล่อง · เศษ 0"
           * เป็นการประกาศเรื่องการแพ็คที่ไม่จริง ทั้งที่ความจริงคือรอบนี้ไม่ได้ส่งใบนี้
           *
           * ⚠️ ช่องยอดส่งงานต่างออกไป — ตรงนั้นเขียน 0 ลงไปจริง เพราะ "รอบนี้ส่ง 0 ชิ้น"
           *    เป็นความจริงและเป็นข้อมูลที่ Delta ขอ ไม่ใช่การประกาศเรื่องที่ไม่เคยเกิด
           *
           * Remark ยังลงตามปกติ เพราะเป็นที่เดียวที่อธิบายได้ว่าทำไมใบนี้ถึงมาอยู่บนกระดาษ */
          if(g.qty > 0){
            setNumberCell(doc, rowEl, col.perBox, g.perBox, styleOf[col.perBox]);
            setNumberCell(doc, rowEl, col.boxes, g.boxes, styleOf[col.boxes]);
            setNumberCell(doc, rowEl, col.remainder, g.remainder, styleOf[col.remainder]);
          } else {
            [col.perBox, col.boxes, col.remainder]
              .forEach(c => clearCell(doc, rowEl, c));
          }
          const remark = g.remark;
          if(remark) setTextCell(doc, rowEl, col.remark, remark, styleOf[col.remark]);
          else clearCell(doc, rowEl, col.remark);
        } else {
          [col.perBox, col.boxes, col.remainder, col.remark]
            .forEach(c => clearCell(doc, rowEl, c));
        }
      }
      n++;
    }
    // จำนวน/PCS merge ทั้งกลุ่มเหมือนกล่อง/เศษ · ยอดส่งงานห้าม merge เพราะเป็นยอดราย PO
    if(n - first > 1) [col.perBox, col.boxes, col.remainder, col.pcs].forEach(c => merges.push(`${c}${first}:${c}${n-1}`));
  }

  // แถวที่เหลือจากใบครั้งก่อนต้องล้าง ไม่งั้นใบใหม่จะมีของเก่าปนโดยไม่มีใครสังเกต
  // ⚠️ ล้างแค่ถึงแถวก่อนแถวรวมของชีตนี้ · แถวรวมกับช่องลงชื่อข้างใต้เป็นของฟอร์ม
  for(; n <= L.last; n++){
    const rowEl = rowByNo[n];
    if(!rowEl) continue;
    ['pn','po','orderDate','orderQty','wip','shipQty','perBox','boxes','remainder','remark']
      .forEach(k => clearCell(doc, rowEl, col[k]));
    // ช่องจำนวนต้องกลับเป็นสูตรธรรมดา ถ้าเป็นตัวเลขนิ่งที่ค้างมา หรือยังเป็นสูตร shared (ดู restoreQtyFormula)
    // ⚠️ รวมช่องแรกของช่วง shared ที่เรายังไม่ได้แตะด้วย — ช่วง (ref) ของมันครอบช่องถัดไปที่ถูกแปลงเป็นสูตรธรรมดาแล้ว
    //    ปล่อยไว้ไฟล์จะมีช่วง shared ที่ไม่ตรงกับของจริง ซึ่ง Excel อาจฟ้องว่าไฟล์เสีย
    // ช่องที่ฟอร์มไม่มีสูตรมาแต่แรกปล่อยว่าง — เติมให้ทุกแถวไม่ได้ กระดาษจะขึ้น 0 เต็มคอลัมน์
    const pc = Array.from(rowEl.children).find(x => x.getAttribute('r') === col.pcs + n);
    const pf = pc && pc.getElementsByTagNameNS(XL_NS, 'f')[0];
    const keep = pf && pf.textContent && pf.getAttribute('t') !== 'shared';
    if(pc && pc.firstChild && !keep) restoreQtyFormula(doc, rowEl, col, null);
  }

  setDataMerges(doc, merges, L.first, L.last);
  // ต้องทำหลังเติมค่าเสร็จ ไม่งั้นช่องสูตรที่เราเพิ่งแตะจะแคชค่าเก่าไว้อีก
  clearCachedFormulaValues(doc);
  await setFullCalcOnLoad(zip);
  zip.file(path, serializeXml(doc));
  // ⚠️ ต้องสั่ง DEFLATE เอง ค่าเริ่มต้นของ JSZip คือไม่บีบอัดเลย (เคยทำไฟล์โต 5 เท่ามาแล้ว)
  return await zip.generateAsync({type:'blob', compression:'DEFLATE', compressionOptions:{level:6},
    mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}

/* ---------- หน้าจอใบส่งสินค้า ---------- */

const dnDate = () => document.getElementById('dnDate').value;
const dnUnit = () => document.getElementById('dnUnit').value;
const dnWeek = () => document.getElementById('dnWeek').value;

/** หน่วยที่มีอยู่จริงในข้อมูล ไม่ fix ไว้ในโค้ด — โรงงานเพิ่มหน่วยใหม่แล้วต้องโผล่เอง
 *
 *  ⚠️ ไม่ใช้ fillSelect() เพราะตัวนั้นใส่ตัวเลือก "ทั้งหมด" ให้เสมอ ซึ่งถูกสำหรับตัวกรอง
 *     แต่ผิดสำหรับที่นี่ — ใบส่งสินค้าหนึ่งใบเป็นของหน่วยเดียว ไม่มีใบ "ทุกหน่วย"
 *     ถ้าปล่อยให้เลือกได้ ตารางจะว่างเปล่าตั้งแต่เปิดหน้ามาโดยไม่มีอะไรบอกว่าทำไม */
function renderDnUnits(){
  const el = document.getElementById('dnUnit');
  const units = uniqueSorted(activeOrders().map(o=>o.subName));
  const cur = el.value;
  el.innerHTML = units.map(v=>`<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join('');
  if(units.includes(cur)) el.value = cur;
}

const dnQuery = () => document.getElementById('dnSearch').value.trim();

/** กรองกลุ่มที่จะแสดงตามคำค้น — ตรงกับ P/N หรือ PO ใบไหนก็ได้ในกลุ่ม
 *
 *  ⚠️ เจอกลุ่มแล้วต้องโชว์ "ทั้งกลุ่ม" ไม่ใช่เฉพาะใบที่ตรงกับคำค้น
 *     เพราะยอดบรรจุเป็นของทั้งกลุ่ม ถ้าซ่อนบางใบไป ช่อง "เหลือต้องตัดอีก"
 *     จะดูเหมือนกรอกผิดทั้งที่ถูก แล้วคนจะไปแก้ตัวเลขที่ถูกอยู่แล้วให้ผิด
 *
 *  ⚠️ นี่คือการกรองสิ่งที่ "เห็น" อย่างเดียว การออกใบไม่ผ่านทางนี้
 *     ห้ามเอาผลของฟังก์ชันนี้ไปใช้ตอนสร้างไฟล์ ไม่งั้นของที่ถูกซ่อนจะหายจากใบจริง */
function dnFilter(groups){
  const q = dnQuery().toLowerCase();
  if(!q) return groups;
  return groups.filter(g => String(g.pn).toLowerCase().includes(q)
                         || g.orders.some(({o}) => String(o.poNo).toLowerCase().includes(q)));
}

/** ข้อความตอนตารางว่าง — ต้องบอกให้ตรงว่าว่างเพราะอะไร
 *
 *  ⚠️ ช่องติ๊ก "ซ่อนใบที่ไม่มียอด Delta" ติ๊กไว้เป็นค่าเริ่มต้น
 *     ถ้าสัปดาห์นั้นยังไม่ได้นำเข้าไฟล์ Call In ตารางจะว่างทั้งหน้า
 *     ถ้าไม่บอกเหตุผล คนจะคิดว่าข้อมูลหายหรือโปรแกรมพัง แล้วโทรตามกันวุ่น
 *     ทั้งที่แค่ปลดติ๊กก็เห็นครบ */
function dnEmptyMsg(all){
  if(dnQuery()) return `ไม่พบ P/N หรือ PO ที่ตรงกับ "${escapeHtml(dnQuery())}" ในหน่วยนี้`;
  return 'หน่วยนี้ไม่มีใบที่ค้างส่งแล้ว';
}

/** ซ่อนใบที่ไม่มียอด Delta ออกจากหน้าจอ — เจ้าของสั่ง 4 ก.ย. 2026
 *
 *  ⚠️ นี่คือ "การซ่อนบนหน้าจอ" ไม่ใช่การตัดออกจากตัวกรองหลัก และต่างกันมาก
 *
 *     กฎที่ตั้งไว้ใน #49 ยังอยู่ครบ — ยอด Delta ใช้ "เพิ่มแถว" ได้ ใช้ "ตัดแถว" ไม่ได้
 *     ถ้าเอาไปตัดใน deliveryGroups() ใบที่ Delta ยังไม่ส่งไฟล์มาจะหายจนส่งของไม่ได้เลย
 *     ตัวนี้จึงกรองทีหลัง เป็นชั้นของการแสดงผลล้วน ๆ และปลดติ๊กก็กลับมาเห็นทันที
 *
 *  ⚠️ เกณฑ์คือ "ใบนั้นอยู่ในไฟล์ Call In งวดล่าสุดหรือไม่" ไม่ใช่ "มียอด Delta หรือไม่"
 *     เปลี่ยนเมื่อ 5 ก.ย. 2026 ตามที่เจ้าของสั่ง — ใบที่อยู่ในไฟล์แต่เขาเว้นช่อง Wip bal.
 *     ว่างไว้ ยังต้องอยู่บนจอ เพราะเขาเอ่ยถึงใบนั้นแปลว่ายังรอของอยู่ แค่ไม่ได้บอกยอด
 *     (ไฟล์จริงของ WK 35 มีแบบนี้ 39 ใบ)
 *
 *  ⚠️ ห้ามซ่อนแถวที่ "กำลังใช้งานอยู่" — มีจำนวนที่ส่งแล้ว หรือถูกติ๊กใส่ในใบไว้
 *     ซ่อนแล้วคนจะแก้ยอดที่ตัวเองเพิ่งคีย์ไม่ได้ ทั้งที่ยอดนั้นจะลงกระดาษจริง
 *
 *  ⚠️ การออกใบไม่สนใจตัวกรองนี้ (เหมือนที่ไม่สนใจช่องค้นหา) ของที่ซ่อนอยู่
 *     แต่มีจำนวนคีย์ไว้ ยังลงไฟล์ตามปกติ — ยอดสรุปด้านบนจึงต้องบอกว่าซ่อนไว้กี่ใบ */
function dnHideNoDelta(){
  const el = document.getElementById('dnHideNoDelta');
  return !el || el.checked;
}

function dnApplyNoDeltaHide(groups){
  if(!dnHideNoDelta()) return {groups, hidden: 0};

  /* ⚠️ ถ้ารอบนี้ยังไม่มียอด Delta สักใบเดียว = ยังไม่ได้นำเข้าไฟล์ Call In ของสัปดาห์นี้
   *    กรณีนั้นห้ามซ่อนอะไรเลย ไม่งั้นหน้าจอว่างทั้งหน้าและส่งของไม่ได้ทั้งหน่วย
   *
   *    ตัวกรองนี้มีไว้ "ตัดเสียงรบกวนตอนมีของให้เทียบ" ไม่ใช่ "ปิดหน้าจอตอนไม่มีข้อมูล"
   *    เจอตอนรันเทส — ตั้งซ่อนตรง ๆ แล้วเทสเดิมตก 17 ข้อ ทุกข้อคือกรณีที่ยังไม่มีข้อมูล Delta
   *    ซึ่งตรงกับสภาพจริงของสัปดาห์ที่ไฟล์ยังมาไม่ถึง */
  const anyInCallIn = groups.some(g => g.orders.some(x => x.inCallIn));
  if(!anyInCallIn) return {groups, hidden: 0};
  let hidden = 0;
  const out = [];
  groups.forEach(g=>{
    const keep = g.orders.filter(x=>{
      if(x.inCallIn) return true;
      if(x.alloc > 0 || dnExtraRows.has(x.o.id)) return true;   // กำลังใช้งานอยู่
      hidden++;
      return false;
    });
    if(keep.length) out.push(Object.assign({}, g, {orders: keep}));
  });
  return {groups: out, hidden};
}

function renderDeliveryNote(){
  renderDnUnits();
  const date = dnDate(), unit = dnUnit();
  if(!date || !unit){
    document.getElementById('dnTable').innerHTML = '';
    document.getElementById('dnSummary').textContent = 'เลือกวันที่และหน่วยก่อน';
    return;
  }
  // เปลี่ยนวันหรือหน่วยเมื่อไหร่ ล้างที่ติ๊กไว้ทิ้ง — ใบใหม่ต้องตัดสินใจใหม่
  const key = date + '|' + unit;
  if(key !== dnExtraKey){ dnExtraKey = key; dnExtraRows = new Set(); }

  const all = deliveryGroups(date, unit);

  // เลข Item ต้องนับจากลำดับจริงของทั้งวัน ไม่ใช่ลำดับที่เห็นตอนกรอง
  // ไม่งั้นเลขบนจอกับเลขบนกระดาษที่ปริ้นออกมาจะไม่ตรงกัน
  let item = 0;
  const itemOf = new Map();
  all.forEach(g=> g.orders.forEach(({o})=> itemOf.set(o.id, ++item)));

  const groups = dnApplyNoDeltaHide(dnFilter(all)).groups;

  const html = groups.map(g=>{
    const pn = escapeHtml(g.pn);
    // v === 0 ต้องโชว์เลข 0 ไม่ใช่ช่องว่าง เพราะเป็นค่าที่โปรแกรมคิดให้ ไม่ใช่ค่าที่ยังไม่มี
    const num = (f, v, ph) => `<input type="number" min="0" class="row-input dn-pack" data-f="${f}" data-pn="${pn}" value="${(v === '' || v == null) ? '' : v}" placeholder="${ph}">`;

    /* ⚠️ ช่องของ "กลุ่ม P/N" ใช้ rowspan คร่อมทุกใบสั่งของกลุ่ม ไม่ใช่แถวหัวกลุ่มลอยด้านบน
     *
     *    เจ้าของแจ้ง 3 ก.ย. 2026 ว่าพนักงานอ่านหน้านี้ยาก เพราะโครงบนจอไม่เหมือนกระดาษ
     *    บนกระดาษ P/N เป็นคอลัมน์แรกของทุกบรรทัด และช่องบรรจุถูก merge คร่อมทั้งกลุ่ม
     *    จอเดิมกลับเอา P/N ไปเป็นแถวพาดหัว แล้ววางช่องบรรจุไว้บนแถวนั้น
     *    คนที่ถือกระดาษอยู่จึงต้องแปลโครงในหัวทุกครั้งที่กวาดตาหาบรรทัด
     *
     *    rowspan ให้ผลเหมือน merge บนกระดาษเป๊ะ ๆ และยังกรอกครั้งเดียวต่อกลุ่มเหมือนเดิม */
    const span = g.orders.length;
    const packCells =
      `<td class="dn-merge" rowspan="${span}">${num('perBox', g.perBox || '', 'ต่อกล่อง')}</td>
       <td class="dn-merge" rowspan="${span}">${num('boxes', g.qty ? g.boxes : '', 'กล่อง')}</td>
       <td class="dn-merge" rowspan="${span}">${num('remainder', g.qty ? g.remainder : '', 'เศษ')}</td>
       <td class="dn-merge" rowspan="${span}" data-pcs="${pn}"><b>${g.qty? numFmt(g.qty) : '—'}</b></td>
       <td class="dn-merge" rowspan="${span}" data-left="${pn}">${dnLeftCell(g)}</td>
       <td class="dn-merge" rowspan="${span}"><input type="text" class="row-input dn-pack" data-f="remark"
              data-pn="${pn}" value="${escapeHtml(g.remark)}" style="width:88px" placeholder="Remark"
              title="ลงช่อง Remark ของใบส่งสินค้า เช่น NEW / RETURN / แพค 3 กล่องไม่เต็ม"></td>`;

    return g.orders.map(({o, wip, alloc, deltaWip, deltaRow, deltaWeek, inCallIn, onlyDelta, wipBefore}, i)=>{
      const first = i === 0;
      return `<tr${first ? ' class="dn-group"' : ''}>`
        + (first ? `<td class="dn-pn left" rowspan="${span}"><b>${pn}</b>
             <div class="hint">${span} ใบสั่ง</div></td>` : '')
        + `<td>${itemOf.get(o.id)}</td>
        <td class="left">${escapeHtml(o.poNo)}</td>
        <td>${escapeHtml(fmtDateTH(o.orderDate))}</td>
        <td>${numFmt(o.orderQty)}</td>
        <td data-ourwip="${escapeHtml(o.id)}">${numFmt(wip)}</td>
        <td data-deltawip="${escapeHtml(o.id)}">${dnDeltaCell(deltaWip, deltaWeek, wip, inCallIn, deltaRow)}</td>
        <td><input type="number" min="0" class="row-input dn-alloc" data-order="${escapeHtml(o.id)}" data-pn="${pn}" value="${alloc||''}" placeholder="จำนวนที่ส่ง"></td>
        <td data-include="${escapeHtml(o.id)}">${dnIncludeCell(o.id, alloc)}</td>`
        + (first ? packCells : '')
        /* หมายเหตุอยู่ท้ายสุด (เจ้าของขอ 3 ก.ย. 2026) — ส่วนใหญ่ว่าง จึงไม่ควรไปคั่น
         * ระหว่างช่องที่คนคีย์จริง แต่ยังต้องอยู่บนจอ เพราะในนี้มีคำเตือน "เกิน"
         * ที่เคยตายมาหลายเดือนจนปลุกกลับมาใน #49 และป้ายบอกว่าแถวนี้โผล่มาเพราะ Delta */
        + `<td class="hint dn-note" data-note="${escapeHtml(o.id)}">${dnRowNote(wipBefore, alloc, deltaWip, onlyDelta)}</td>`
        + `</tr>`;
    }).join('');
  }).join('');

  /* หัวตารางสองแถว — แถวบนบอกว่ากลุ่มคอลัมน์นั้นตอบคำถามอะไร แถวล่างคือชื่อช่องจริง
   * ลำดับคอลัมน์เรียงตามใบจริง P/N -> PO -> Order Date -> PO QTY -> Wip bal. -> บรรจุ -> Remark */
  document.getElementById('dnTable').innerHTML =
    `<thead>
      <tr>
        <th rowspan="2" style="width:95px">P/N</th>
        <th rowspan="2" style="width:44px" title="บรรทัดที่เท่าไหร่บนกระดาษ">Item</th>
        <th rowspan="2">PO No.</th>
        <th rowspan="2" style="width:92px">Order Date</th>
        <th rowspan="2" style="width:80px">PO QTY</th>
        <th colspan="2" title="ยอดค้างส่ง — เทียบบัญชีเรากับไฟล์ Call In ของ Delta">Wip bal. · ยอดค้างส่ง</th>
        <th rowspan="2" style="width:76px">จำนวนที่ส่ง</th>
        <th rowspan="2" style="width:70px" title="ใบที่รอบนี้ไม่ได้ส่งของ แต่อยากให้ปรากฏบนกระดาษ">ใส่ในใบ</th>
        <th colspan="5" title="กรอกครั้งเดียวใช้ทั้งกลุ่ม P/N เหมือนช่องที่ merge ไว้ในใบจริง">บรรจุ · ทั้งกลุ่ม P/N</th>
        <th rowspan="2" style="width:96px" title="ลงช่อง Remark ของใบส่งสินค้า">Remark</th>
        <th rowspan="2" class="dn-note" style="width:1%" title="แถวนี้มีอะไรต้องระวัง">หมายเหตุ</th>
      </tr>
      <tr>
        <th style="width:85px" title="ยอดสั่ง ลบ ยอดที่ส่งไปแล้ว ตามบัญชีเรา — ตัวที่คุมว่ารอบนี้ส่งได้เท่าไหร่">ของเรา</th>
        <th style="width:86px" title="ยอดที่ Delta บันทึกว่าเรายังค้างเขาอยู่ — ตัวนี้คือเลขที่พิมพ์ลงกระดาษ">Delta</th>
        <th style="width:70px">ต่อกล่อง</th>
        <th style="width:64px">กล่อง</th>
        <th style="width:64px">เศษ</th>
        <th style="width:78px">จำนวน/PCS</th>
        <th style="width:72px" title="กลุ่มนี้ออกใบได้หรือยัง">ตรวจบรรจุ</th>
      </tr>
     </thead>
     <tbody>${html || emptyRow(16, dnEmptyMsg(all))}</tbody>`;

  /* หัวตารางแถวล่างต้องเลื่อนลงมาเท่าความสูงของแถวบน ไม่งั้นสองแถวทับกันตอนเลื่อนดู
   * วัดจากของจริงเพราะความสูงเปลี่ยนตามฟอนต์และการซูมของเครื่องแต่ละคน
   *
   * ⚠️ ห้ามวัดจาก th ตัวแรกของแถวบน — ตัวนั้นเป็น rowspan="2" ความสูงที่ได้จึงเป็น
   *    ของสองแถวรวมกัน แถวล่างจะถูกดันลงไปทับแถวข้อมูลแถวแรก (พลาดมาแล้วรอบหนึ่ง)
   *    วัดจากระยะของแถวล่างเทียบกับขอบบนของตารางแทน = ความสูงของแถวบนพอดี
   *
   * ล้าง top ที่เคยตั้งไว้ก่อนวัด ไม่งั้นรอบถัดไปจะวัดทับค่าของรอบก่อน
   * แท็บที่ยังซ่อนอยู่วัดได้ 0 — กรณีนั้นปล่อยให้ใช้ค่าตั้งต้นใน CSS ไป */
  const tbl = document.getElementById('dnTable');
  const leaf = Array.from(tbl.querySelectorAll('thead tr:nth-child(2) th'));
  leaf.forEach(th=> th.style.top = '0px');
  const rowTop = leaf.length
    ? leaf[0].getBoundingClientRect().top - tbl.getBoundingClientRect().top : 0;
  if(rowTop > 0) leaf.forEach(th=> th.style.top = rowTop + 'px');

  renderDnSummary();
  bindDnInputs();
}

/** ยอดสรุปเหนือตาราง — แยกออกมาเพราะต้องอัปเดตทุกครั้งที่ตัวเลขเปลี่ยน
 *  ไม่ใช่เฉพาะตอนวาดตารางใหม่ ไม่งั้นคำเตือน "ออกใบไม่ได้" จะขึ้นช้าไปหนึ่งจังหวะ
 *  อยู่นอกตารางจึงเขียนใหม่ได้ทั้งก้อนโดยไม่กระทบโฟกัสของช่องที่กำลังคีย์ */
function renderDnSummary(){
  const el = document.getElementById('dnSummary');
  if(!el) return;
  const all = deliveryGroups(dnDate(), dnUnit());
  const curWeek = currentDeltaWeek();

  /* ⚠️ ต้องเก็บผลของ "ตัวค้นหา" ไว้ก่อน แล้วค่อยเอาไปผ่านตัวกรอง Delta
   *
   *    dnFilter() คัดกลุ่มเดิมออกมาตรง ๆ เทียบด้วย indexOf ได้
   *    แต่ dnApplyNoDeltaHide() สร้างกลุ่มใหม่ด้วย Object.assign เพื่อตัดแถวข้างใน
   *    ถ้าเอาผลของมันไปเทียบ indexOf จะหาไม่เจอสักกลุ่ม แล้วตัวนับของตัวค้นหา
   *    จะกลายเป็น "ทุกกลุ่มที่มียอด" ทั้งที่คนไม่ได้ค้นหาอะไรเลย
   *
   *    ผู้ตรวจจับได้ใน #61 — จอขึ้นว่า "ตัวค้นหาซ่อนอยู่ 1 กลุ่ม (กรอกไว้แล้ว 1 กลุ่ม)"
   *    ทั้งที่กลุ่มที่ซ่อนไม่มียอดสักชิ้น เป็นคำเตือนหลอกบนหน้าจอที่คนใช้ตัดสินใจก่อนออกใบ */
  const searched = dnFilter(all);
  const hideRes = dnApplyNoDeltaHide(searched);
  const groups = hideRes.groups;

  // ⚠️ นับยอดรวมจากทุกกลุ่มของวันนั้นเสมอ ไม่ใช่เฉพาะกลุ่มที่ค้นหาเจอ
  //    ถ้านับตามที่เห็นบนจอ คนจะกดออกใบโดยเข้าใจว่ากรอกไปเท่าที่เห็น
  //    แต่ไฟล์ที่ออกมามีของที่ถูกกรองซ่อนอยู่ด้วย เพราะการออกใบไม่สนใจตัวค้นหา
  const totalPcs = all.reduce((s,g)=> s + g.qty, 0);
  const mismatch = all.filter(g => g.packQty !== g.qty).length;
  const hidden = all.length - searched.length;
  const hiddenFilled = all.filter(g => searched.indexOf(g) < 0 && g.qty > 0).length;

  /* ⚠️ นับเฉพาะใบที่ติ๊กไว้ "และยังไม่มียอดส่ง" — ไม่ใช่ dnExtraRows.size ดื้อ ๆ
   *
   * ติ๊กไว้ก่อนแล้วมาคีย์จำนวนทีหลังได้ พอมีจำนวนแล้วแถวนั้นขึ้นกระดาษเพราะจำนวน
   * ไม่ใช่เพราะติ๊ก การนับรวมจึงขัดกับข้อความที่เขียนว่า "ใบที่รอบนี้ไม่ได้ส่งของ"
   * (ที่ติ๊กไว้ไม่ถูกลบตอนคีย์จำนวน เพราะถ้าลบยอดออกทีหลัง คนจะเสียที่ติ๊กไปฟรี ๆ) */
  const extraNoShip = all.reduce((n, g) =>
    n + g.orders.filter(x => x.alloc <= 0 && dnExtraRows.has(x.o.id)).length, 0);

  el.innerHTML =
    `${numFmt(all.length)} กลุ่ม P/N · รวมที่จะส่งวันนี้ <b id="dnTotal">${numFmt(totalPcs)}</b> ชิ้น` +
    (mismatch? ` · <b style="color:var(--red)">มี ${numFmt(mismatch)} กลุ่มที่กล่อง/เศษไม่ตรงกับยอดที่คีย์ — ออกใบไม่ได้จนกว่าจะแก้</b>` : '') +
    // ต้องบอกว่ามีของถูกซ่อนอยู่ และซ่อนของที่กรอกไว้แล้วกี่กลุ่ม
    // เพราะการออกใบไม่สนใจตัวค้นหา ของที่มองไม่เห็นก็ยังลงไปในไฟล์
    (hidden ? ` · <b id="dnHidden">ตัวค้นหาซ่อนอยู่ ${numFmt(hidden)} กลุ่ม` +
       (hiddenFilled ? ` (กรอกไว้แล้ว ${numFmt(hiddenFilled)} กลุ่ม)` : '') +
       ` — การออกใบไม่สนใจตัวค้นหา ของที่ซ่อนอยู่ก็ลงในไฟล์ด้วย</b>` : '') +
    (extraNoShip ? ` · <b>ใส่ในใบเพิ่มอีก ${numFmt(extraNoShip)} ใบที่รอบนี้ไม่ได้ส่งของ</b>` : '') +
    // ซ่อนอยู่ต้องรู้ตัว ไม่งั้นคนหาใบไม่เจอแล้วคิดว่าข้อมูลหาย
    (hideRes.hidden ? ` · <b id="dnHiddenNoDelta">ซ่อนใบที่ไม่อยู่ในไฟล์ Call In อยู่ ${numFmt(hideRes.hidden)} ใบ</b>` : '') +
    /* ⚠️ ต้องบอกว่ากำลังยึดงวดไหนอยู่ · เปิดไฟล์งวดเก่าดูย้อนหลังแล้วกดเก็บ จะทำให้งวดเก่า
     *    กลายเป็น "ล่าสุด" ทั้งเครื่อง แล้วใบของงวดปัจจุบันถูกซ่อนหมด
     *    เราไม่กันการกดเก็บ (เจ้าของอาจตั้งใจตามเก็บงวดเก่าจริง) แต่ต้องเห็นด้วยตาทันที
     *    ห้ามเดาว่างวดไหน "ใหม่กว่า" ด้วยการเทียบเลข — ปลายปี wk52 -> wk01 เลขน้อยลงแต่ใหม่กว่า */
    (curWeek ? ` · ยึดยอด Delta จากไฟล์งวด <b>wk${escapeHtml(curWeek)}</b>` : '') +
    ` · ยอดที่กรอกลงสมุดเป็นยอดส่งของให้อัตโนมัติแล้ว ไม่ต้องไปคีย์ซ้ำที่แท็บบันทึกยอดรายวัน`;
}

/** ช่องติ๊ก "ใส่ในใบ" — มีความหมายเฉพาะแถวที่รอบนี้ไม่ได้ส่งของ
 *  แถวที่มีจำนวนแล้วขึ้นกระดาษอยู่แล้ว จึงติ๊กค้างไว้และกดไม่ได้ ไม่ใช่ซ่อน
 *  เพราะการเห็นว่ามันติ๊กอยู่ ช่วยให้อ่านตารางได้ว่าแถวไหนจะขึ้นบ้าง */
function dnIncludeCell(orderId, alloc){
  if(alloc > 0){
    return `<input type="checkbox" checked disabled title="มีจำนวนที่ส่งแล้ว จึงขึ้นในใบอยู่แล้ว">`;
  }
  const on = dnExtraRows.has(orderId) ? ' checked' : '';
  return `<input type="checkbox" class="dn-include" data-order="${escapeHtml(orderId)}"${on}`
       + ` title="ติ๊กเพื่อให้ใบสั่งนี้ปรากฏบนกระดาษ ทั้งที่รอบนี้ไม่ได้ส่งของ">`;
}

/** ป้ายท้ายแถวของใบสั่งหนึ่งใบ
 *
 *  ⚠️ "เกิน" ต้องวัดกับยอดค้างที่ "มากที่สุดของสองฝั่ง" ไม่ใช่ของเราอย่างเดียว
 *     ใบที่เราส่งครบแล้วแต่ Delta ยังค้าง ยอดของเราเป็น 0 ถ้าวัดกับของเรา
 *     ทุกจำนวนที่คีย์จะขึ้น "เกิน" หมด ซึ่งเป็นเสียงรบกวนบนแถวที่เราเพิ่งตั้งใจให้โผล่มา
 *     คำว่าเกินควรแปลว่า "มากกว่าที่ทั้งสองฝั่งคิดว่าค้างอยู่" */
function dnRowNote(wipBefore, alloc, deltaWip, onlyDelta){
  const limit = Math.max(Number(wipBefore) || 0, Number(deltaWip) || 0);
  const over = alloc > limit
    ? ` <span class="badge red" title="มากกว่ายอดค้างของทั้งสองฝั่ง (${numFmt(limit)})">⚠ เกิน</span>` : '';
  if(!onlyDelta) return over.trim();
  return `<span class="badge amber" title="บัญชีเราส่งครบแล้ว แต่ไฟล์ Call In ของ Delta ยังบันทึกว่าค้างอยู่ `
       + `— แถวนี้จึงยังขึ้นให้ส่งของได้">เราส่งครบแล้ว · Delta ยังค้าง</span>${over}`;
}

/** บอกว่าเลขที่จะลงกระดาษมาจากไหน — คนคีย์ต้องรู้ก่อนกดออกใบ ไม่ใช่รู้ตอนใบถึงมือลูกค้า */
/** ช่องยอดค้างฝั่ง Delta — คู่กับช่องยอดค้างของเราที่อยู่ติดกันซ้ายมือ
 *
 *  เจ้าของขอให้แยกเป็นสองคอลัมน์เทียบกัน (3 ก.ย. 2026) แทนป้ายต่อท้ายบรรทัดเดิม
 *  เพราะเลขฝั่ง Delta คือตัวที่พิมพ์ลงกระดาษ ส่วนเลขฝั่งเราคือตัวที่คุมว่าส่งได้เท่าไหร่
 *  วางคู่กันแล้วเห็นทันทีว่าสองฝั่งห่างกันอยู่หรือเปล่า โดยไม่ต้องเปิดหน้ายอดคงคลัง FG
 *
 *  ⚠️ ไม่ตรงกันไม่ใช่ความผิดพลาด และห้ามกันการออกใบ — Delta ตัดยอดช้ากว่าเราเป็นเรื่องปกติ */
function dnDeltaCell(deltaWip, deltaWeek, ourWip, inCallIn, dw){
  /* ตัวแก้มือ (เจ้าของสั่ง 15 ก.ย. 2026) — แก้ได้เฉพาะใบที่มีแถวของงวดล่าสุด (dw)
   * ใบที่ไม่อยู่ในไฟล์ไม่มีแถวให้แก้ และกระดาษของใบนั้นเว้นว่างตามกติกาเดิม */
  const edited = dw && deltaWipOverride(dw) != null;
  const tools = (edited ? `<div><span class="badge amber" title="${escapeHtml(deltaOverrideTip(dw))}">แก้มือ</span></div>` : '')
    + (dw ? `<button type="button" class="btn-mini dn-dw-edit" data-dw="${escapeHtml(dw.id)}"`
      + ` title="แก้ Wip bal. ของ Delta ด้วยมือ — ต้องใส่เหตุผลและชื่อผู้แก้">✎ แก้</button>` : '');
  /* ⚠️ สองกรณีนี้ต่างกัน และคนคีย์ต้องแยกออกจากข้อความบนจอ
   *    อยู่ในไฟล์แต่เว้นช่องว่าง = เขายังรอของ แต่ไม่ได้บอกยอด
   *    ไม่อยู่ในไฟล์เลย        = รอบนี้เขาไม่ได้เรียกใบนี้ (ปกติถูกซ่อนอยู่แล้ว) */
  if(deltaWip == null){
    const wkTxt = deltaWeek ? ` (wk${escapeHtml(deltaWeek)})` : '';
    return (inCallIn
      ? `<span class="badge amber" title="ใบนี้อยู่ในไฟล์ Call In${wkTxt} แต่ Delta เว้นช่อง Wip bal. ว่างไว้ `
        + `— ช่อง Wip bal. บนกระดาษจะเว้นว่างตาม">ไม่ระบุยอด</span>`
      : `<span class="badge amber" title="ไม่มีใบนี้ในไฟล์ Call In รอบล่าสุด — ช่อง Wip bal. บนกระดาษจะเว้นว่าง">`
        + `ไม่อยู่ในไฟล์</span>`) + tools;
  }
  const wk = deltaWeek ? `<div class="hint">wk${escapeHtml(deltaWeek)}</div>` : '';
  const diff = (Number(deltaWip) || 0) - (Number(ourWip) || 0);
  const style = diff === 0 ? '' : ' style="color:var(--amber)"';
  const tip = diff === 0
    ? 'ตรงกับยอดค้างของเรา'
    : `ต่างจากยอดค้างของเรา ${diff > 0 ? '+' : ''}${numFmt(diff)} — Delta ตัดยอดช้ากว่าเราได้ ไม่ใช่ความผิดพลาด`;
  return `<b${style} title="${tip}">${numFmt(deltaWip)}</b>${wk}${tools}`;
}

/** แก้ Wip bal. ของ Delta ด้วยมือ — เจ้าของสั่ง 15 ก.ย. 2026 (Delta ทำยอดในไฟล์ผิดได้)
 *
 *  ⚠️ บังคับเหตุผลกับชื่อผู้แก้ทุกครั้ง รวมตอนยกเลิก · ช่องชื่อไม่เติมชื่อเครื่องให้ ไม่งั้นคนกดผ่านโดยไม่ได้ลงชื่อจริง
 *  ⚠️ ยอดจากไฟล์ (wip) ไม่ถูกทับ — ตัวแก้อยู่คู่กันบนแถวของงวดนั้น จึงหมดอายุเองเมื่อนำเข้าไฟล์งวดใหม่
 *  ⚠️ ยกเลิกต้องเขียน wipOverride เป็น '' ตรง ๆ ห้ามลบฟิลด์ทิ้ง — Apps Script คงค่าเดิมไว้ถ้าฟิลด์หายไป
 *     (KEEP_IF_ABSENT กันเครื่องรุ่นเก่าล้างยอดที่แก้) ลบฟิลด์ = ยกเลิกไม่ได้บนเซิร์ฟเวอร์
 *  คืน true ถ้าบันทึก */
function editDeltaWip(dwId){
  const d = state.deltaWip.find(x => x.id === dwId && !x.voided);
  if(!d) return false;
  const file = deltaWipFileNum(d), cur = deltaWipOverride(d);
  const ans = prompt(`Wip bal. ที่ถูกต้อง (wk${d.week}) — ในไฟล์ของ Delta: ${file == null ? 'ว่าง' : numFmt(file)}`
    + (cur != null ? ` · ตอนนี้แก้มือไว้เป็น ${numFmt(cur)}` : '')
    + `\nเว้นว่าง = ยกเลิกการแก้มือ กลับไปใช้ยอดในไฟล์`, cur != null ? String(cur) : '');
  if(ans === null) return false;
  const txt = String(ans).replace(/,/g, '').trim();
  const clearing = txt === '';
  if(clearing && cur == null){ toast('ยังไม่ได้แก้มือไว้ — ไม่มีอะไรให้ยกเลิก'); return false; }
  const n = Number(txt);
  if(!clearing && (!isFinite(n) || n < 0)){ toast('ยอดต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป — ยังไม่ได้บันทึก'); return false; }
  const note = String(prompt(clearing ? 'เหตุผลที่ยกเลิกการแก้มือ (บังคับ)'
    : 'รายละเอียด / เหตุผลที่แก้ (บังคับ) — เช่น เทียบกับใบส่งของใบไหน', '') || '').trim();
  if(note.length < 3){ toast('ต้องใส่เหตุผลอย่างน้อย 3 ตัวอักษร — ยังไม่ได้บันทึก'); return false; }
  const by = String(prompt('ชื่อผู้แก้ (บังคับ)', '') || '').trim();
  if(!by){ toast('ต้องใส่ชื่อผู้แก้ — ยังไม่ได้บันทึก'); return false; }
  const now = new Date().toISOString();
  Object.assign(d, {wipOverride: clearing ? '' : n, overrideNote: clearing ? 'ยกเลิกการแก้: ' + note : note,
    overrideBy: by, overrideAt: now, updatedAt: now, _dirty: true});
  saveState();
  doSync();
  renderAll();
  // ⚠️ renderAll() ไม่วาดหน้าใบส่งสินค้า (หน้านั้นวาดตอนกดแท็บ) — แก้จากหน้านั้นต้องวาดเอง ไม่งั้นจอค้างเลขเก่า
  if(document.getElementById('view-delivery').classList.contains('active')) renderDeliveryNote();
  toast(clearing ? 'ยกเลิกการแก้มือแล้ว — กลับไปใช้ยอดในไฟล์ของ Delta' : `แก้ Wip bal. เป็น ${numFmt(n)} แล้ว`);
  return true;
}

/** ช่องสถานะของกลุ่ม — ตัวเลขที่คนต้องมองก่อนกดออกใบ
 *
 *  สิ่งที่ต้องเตือนคือ "เลขที่กระดาษจะพิมพ์ ไม่ตรงกับที่คีย์ไว้"
 *  เพราะสิ่งที่ลูกค้านับคือเลขบนกระดาษ ซึ่ง Excel คิดเองจาก ต่อกล่อง × กล่อง + เศษ
 *  ถ้าปล่อยให้ไม่ตรง ยอดที่ส่งจริงกับยอดที่แจ้งลูกค้าจะคนละตัว โดยไม่มีใครเห็น */
function dnLeftCell(g){
  const recalc = `<button type="button" class="btn-mini dn-recalc" data-pn="${escapeHtml(g.pn)}">คำนวณให้</button>`;
  if(!g.qty && !g.packQty) return '<span class="hint">ยังไม่กรอก</span>';
  const diff = g.packQty - g.qty;
  if(diff !== 0){
    return `<span class="badge red" title="กระดาษจะพิมพ์ ${numFmt(g.packQty)} แต่คีย์ไว้ ${numFmt(g.qty)}">`
         + `กล่อง/เศษ ไม่ตรงยอด ${diff > 0 ? '+' : ''}${numFmt(diff)}</span> ` + recalc;
  }
  if(g.manual){
    return `<span class="badge amber" title="โปรแกรมจะไม่คิดกล่องให้ใหม่เอง จนกว่าจะกดคำนวณให้">แก้กล่องเอง</span> ` + recalc;
  }
  return `<span class="badge green">ยอดตรง</span>`;
}

/** ⚠️ ห้ามวาดตารางใหม่ทั้งใบตอน change — change ยิงตอนกด Tab ซึ่งโฟกัสย้ายไปช่องถัดไปแล้ว
 *     ถ้าวาดใหม่ ช่องที่เพิ่งได้โฟกัสจะถูกทิ้ง พนักงานต้องคลิกทีละช่องทั้งวัน (INVARIANTS G2)
 *     จึงอัปเดตเฉพาะตัวเลขที่เปลี่ยนจริงของกลุ่มนั้น */
function bindDnInputs(){
  const num = (el, cb) => el.addEventListener('change', function(){
    const v = Number(this.value);
    if(this.value !== '' && (isNaN(v) || v < 0)){ toast('กรุณากรอกตัวเลขที่ถูกต้อง (>= 0)'); this.value=''; return; }
    cb.call(this, this.value === '' ? 0 : v);
    refreshDnGroup(this.dataset.pn);
    renderSyncBadge();
  });

  document.querySelectorAll('#dnTable .dn-pack').forEach(el=>{
    if(el.dataset.f === 'remark'){
      el.addEventListener('change', function(){
        savePacking(dnDate(), dnUnit(), this.dataset.pn, {remark: this.value.trim()});
        renderSyncBadge();
      });
      return;
    }
    num(el, function(v){
      savePacking(dnDate(), dnUnit(), this.dataset.pn, {[this.dataset.f]: v});
    });
  });
  document.querySelectorAll('#dnTable .dn-alloc').forEach(el=>{
    num(el, function(v){ saveAllocation(this.dataset.order, dnDate(), v); });
  });
  bindDnRecalc(document);

  document.querySelectorAll('#dnTable .dn-include').forEach(el=>{
    el.addEventListener('change', function(){
      if(this.checked) dnExtraRows.add(this.dataset.order);
      else dnExtraRows.delete(this.dataset.order);
      renderDnSummary();
    });
  });
  document.querySelectorAll('#dnTable .dn-dw-edit').forEach(el=>{
    el.addEventListener('click', function(){ editDeltaWip(this.dataset.dw); });
  });
}

/** ทางกลับออกจากโหมดแก้กล่องเอง — ต้องมีเสมอ ไม่งั้นคนติดอยู่กับเลขที่ตัวเองแก้ไว้
 *  ปุ่มนี้ถูกวาดใหม่ทุกครั้งที่สถานะกลุ่มเปลี่ยน จึงต้องผูกใหม่ทุกครั้งด้วย */
function bindDnRecalc(root){
  root.querySelectorAll('.dn-recalc').forEach(el=>{
    el.addEventListener('click', function(){
      resetPacking(dnDate(), dnUnit(), this.dataset.pn);
      renderDeliveryNote();
    });
  });
}

/** อัปเดตเฉพาะตัวเลขของกลุ่มที่เพิ่งแก้ ไม่แตะโฟกัส */
function refreshDnGroup(pn){
  const groups = deliveryGroups(dnDate(), dnUnit());
  const g = groups.find(x => samePn(x.pn, pn));
  if(g){
    const pcs = document.querySelector(`#dnTable td[data-pcs="${CSS.escape(pn)}"]`);
    if(pcs) pcs.innerHTML = `<b>${g.qty? numFmt(g.qty) : '—'}</b>`;
    const left = document.querySelector(`#dnTable td[data-left="${CSS.escape(pn)}"]`);
    if(left){ left.innerHTML = dnLeftCell(g); bindDnRecalc(left); }

    // ⚠️ ช่องเตือนท้ายแถวต้องอัปเดตด้วย ไม่งั้นคำเตือน "เกิน" จะไม่มีวันโผล่ตอนคีย์
    //    เพราะแถวไม่ได้ถูกวาดใหม่ทั้งใบ (จงใจ เพื่อไม่ให้โฟกัสหลุด — G2)
    g.orders.forEach(({o, alloc, deltaWip, onlyDelta, wipBefore})=>{
      const td = document.querySelector(`#dnTable td[data-note="${CSS.escape(o.id)}"]`);
      if(td) td.innerHTML = dnRowNote(wipBefore, alloc, deltaWip, onlyDelta);

      // ช่องติ๊กต้องสะท้อนสถานะใหม่ด้วย — คีย์จำนวนแล้วแถวนั้นขึ้นกระดาษอยู่แล้ว
      // ถ้าไม่อัปเดต ช่องจะยังว่างทั้งที่แถวจะถูกพิมพ์ ซึ่งอ่านแล้วเข้าใจผิด
      const inc = document.querySelector(`#dnTable td[data-include="${CSS.escape(o.id)}"]`);
      if(inc && inc.querySelector('input') !== document.activeElement){
        inc.innerHTML = dnIncludeCell(o.id, alloc);
        inc.querySelectorAll('.dn-include').forEach(el=> el.addEventListener('change', function(){
          if(this.checked) dnExtraRows.add(this.dataset.order);
          else dnExtraRows.delete(this.dataset.order);
          renderDnSummary();
        }));
      }
    });

    // กล่องกับเศษถูกคิดใหม่ให้ ต้องอัปเดตช่องตามไปด้วย
    // อัปเดตแม้ช่องนั้นกำลังโฟกัสอยู่ — คนเพิ่งกด Tab เข้ามา ยังไม่ได้พิมพ์อะไร
    // และต้องเห็นเลขที่โปรแกรมคิดให้ทันที ไม่ใช่ช่องว่างที่ดูเหมือนโปรแกรมไม่ทำงาน
    // เหตุการณ์ change ยิงตอนออกจากช่องเท่านั้น จึงไม่มีทางทับเลขที่กำลังพิมพ์ค้างอยู่
    ['boxes','remainder'].forEach(f=>{
      const inp = document.querySelector(`#dnTable input.dn-pack[data-pn="${CSS.escape(pn)}"][data-f="${f}"]`);
      if(inp) inp.value = g.qty ? String(g[f]) : '';
    });
  }
  renderDnSummary();
  // ⚠️ ต้องวาด log ใหม่ด้วย — แก้ยอดบรรจุหลังออกใบไปแล้ว ป้าย "ข้อมูลเปลี่ยนหลังออกใบ" ต้องโผล่ทันที
  //    ไม่ใช่รอจนกว่าจะวาดทั้งหน้า ไม่งั้นคนกดออกไฟล์ซ้ำโดยไม่รู้ว่ามันจะไม่ตรงกับกระดาษที่ส่งไปแล้ว
  renderDnLog();
}

/* ---------- ออกไฟล์ใบส่งสินค้า FM-ST-07 ---------- */

/* ฟอร์ม FM-ST-07 ที่เจ้าของเลือกมา — เก็บ **ไบต์ดิบ** ไม่ใช่ object ของ JSZip
 *
 * ⚠️ ห้ามเก็บ zip ที่โหลดแล้วไว้ใช้ซ้ำ · fillDeliveryForm() เขียนกลับเข้า zip ที่ได้รับ
 *    ถ้าเป็นตัวเดียวกันทุกครั้ง ชีตที่เขียนไว้รอบก่อนจะค้างอยู่แล้วติดไปในไฟล์รอบถัดไป
 *    ออกใบ TUE-U แล้วออก TUE-H ต่อ ไฟล์ของ TUE-H จะพกใบของ TUE-U ไปด้วย
 *    (ผู้ตรวจ #103 รันพบ · ชีตที่จะปริ้นถูกต้องเสมอ แต่ไฟล์พกข้อมูลของอีกนิติบุคคลไป)
 *
 *    plan ลอกวิธีของ bincard v2 ที่สร้างไฟล์ใหม่จากศูนย์ไม่ได้ — ExcelJS เขียนไฟล์ใหม่ทั้งไฟล์
 *    แล้ว xl/drawings/ หายจนโลโก้บริษัทไม่ขึ้น · ทางที่เหลือคือโหลดใหม่จากไบต์ดิบทุกครั้ง */
let dnTemplate = null;   // {buf, sheetMap, fileName, savedAt}

/** รับไบต์ของฟอร์มเข้ามาเป็นเทมเพลตที่ใช้งานอยู่
 *  ใช้ร่วมกันระหว่าง "เลือกไฟล์" กับ "กู้คืนของที่จำไว้" — ต้องเป็นเส้นทางเดียวกัน
 *  ไม่งั้นฟอร์มที่กู้คืนมาอาจผ่านด่านคนละชุดกับฟอร์มที่เพิ่งเลือก
 *
 *  ⚠️ ไม่เก็บ sheetMap ลงฐานข้อมูล — คิดใหม่จากไบต์ทุกครั้ง
 *     กติกาเดียวกับกล่อง/เศษ: ห้ามเก็บของที่คิดได้ ไม่งั้นมันค้างไม่ตรงกับไฟล์จริง */
async function useDnTemplate(buf, fileName, savedAt, fromMemory){
  const zip = await JSZip.loadAsync(buf);
  if(!zip.file('xl/workbook.xml')) throw new Error('ไม่ใช่ไฟล์ Excel (.xlsx)');
  const sheetMap = await sheetPathMap(zip);
  /* เลข WK เป็นสัปดาห์การผลิตของโรงงาน ไม่ตรงกับสัปดาห์ ISO ที่คำนวณเองได้
   * จึงอ่านจากฟอร์มที่เจ้าของ "เพิ่งเลือก" มาเป็นค่าตั้งต้น แล้วให้แก้บนหน้าจอได้
   *
   * ⚠️ **ห้ามเติมจากฟอร์มที่จำไว้** — เจตนาเดิมคือ "ไฟล์ที่เพิ่งหยิบมาคือฟอร์มของสัปดาห์นี้"
   *    ซึ่งไม่จริงกับไฟล์ที่ค้างอยู่ในเครื่องมาหลายสัปดาห์ · ถ้าเติมให้ทุกครั้งที่เปิดโปรแกรม
   *    ด่าน "กรอกเลขสัปดาห์ (WK) ก่อนครับ" จะไม่มีโอกาสทำงานอีกเลย แล้ว WK ของสัปดาห์เก่า
   *    จะไหลลงกระดาษที่ส่ง Delta เองโดยไม่มีใครพิมพ์ (ผู้ตรวจ #112 รันเจอ) */
  if(!fromMemory){
    const wk = await weekFromTemplate(zip, sheetMap);
    if(wk && !dnWeek()) document.getElementById('dnWeek').value = wk;
  }
  /* ⚠️ **ตั้ง `dnTemplate` เป็นบรรทัดท้ายสุด** หลังงานที่โยนได้ทั้งหมด
   *    ไฟล์ .xlsx ที่ผ่านด่าน xl/workbook.xml แต่พังทีหลัง (ขาด rels · โดนตัดครึ่ง)
   *    เคยทิ้ง dnTemplate ที่ใช้ไม่ได้ไว้ก่อนโยน · แล้วด่านกันแข่งจังหวะใน
   *    restoreDnTemplate() (`if(dnTemplate) return;`) เห็นว่ามีของอยู่แล้วเลยไม่กู้ของดีกลับมา
   *
   *    ผลคือเลือกไฟล์เสียมาทับครั้งเดียว แล้วออกใบไม่ได้ทั้งปุ่มหลักและลิงก์ออกไฟล์ซ้ำ
   *    จนกว่าจะรีเฟรช — ลิงก์ใน log เช็กแค่ `if(!dnTemplate)` ซึ่งไม่ null แต่เป็นของพัง
   *    จึงหลุดด่านไปตายข้างในแล้วได้ข้อความอังกฤษ (ผู้ตรวจ #112 รันเจอ)
   *
   *    ตั้งท้ายสุดแล้ว ด่านกันแข่งจังหวะยังทำงานเหมือนเดิม เพราะการเลือกไฟล์ที่สำเร็จ
   *    ยังตั้งค่าให้ก่อนที่ restoreDnTemplate() จะอ่านฐานข้อมูลเสร็จอยู่ดี */
  dnTemplate = {buf, sheetMap, fileName, savedAt: savedAt || null};
  document.getElementById('btnDnExport').disabled = false;
  /* ⚠️ ไม่วาดกล่องที่นี่ — ตอนนี้ `savedAt` ยังว่างเสมอบนเส้นทางเลือกไฟล์
   *    วาดเลยจะขึ้น "เครื่องนี้จำไว้ให้ไม่ได้" แวบหนึ่งทุกครั้ง ซึ่งเห็นได้จริงถ้าฟอร์มใหญ่
   *    ให้ผู้เรียกวาดหลังรู้ผลการจำแล้ว (ผู้ตรวจ #112 ทัก) */
}

/** บอกบนจอว่าเครื่องนี้จำฟอร์มไหนไว้ และจำไว้เมื่อไหร่
 *  ⚠️ ห้ามจำเงียบ ๆ — บริษัทแก้ฟอร์มเมื่อไหร่ เครื่องที่ยังใช้ของเก่าจะออกใบด้วยผังเก่า
 *     โดยไม่มีอะไรฟ้องเลย · ชื่อไฟล์กับวันที่คือสิ่งเดียวที่ทำให้คนสังเกตได้
 *
 *  ⚠️ และห้ามบอกว่า "จำแล้ว" ตอนที่จำไม่สำเร็จ — `savedAt` ต้องมาจากการเขียนลงฐานข้อมูล
 *     ที่สำเร็จจริงเท่านั้น ไม่ใช่จากเวลาที่กดเลือกไฟล์ · เครื่องที่เปิด IndexedDB ไม่ได้ (E3)
 *     หรือพื้นที่เต็ม ต้องรู้ว่าตัวเองต้องเลือกไฟล์ใหม่ทุกครั้ง ไม่ใช่เชื่อว่าจำให้แล้ว
 *     (ผู้ตรวจ #112 รันเจอ — ของเดิมกลับด้านกับเจตนาของใบนี้เอง) */
function renderDnTplInfo(){
  const box = document.getElementById('dnTplInfo');
  const txt = document.getElementById('dnTplInfoText');
  box.hidden = !dnTemplate;
  if(box.hidden) return;
  txt.textContent = dnTemplate.savedAt
    ? `จำฟอร์มไว้แล้ว: ${dnTemplate.fileName} (เลือกเมื่อ ${fmtDateTimeTH(dnTemplate.savedAt)})`
      + ' — ไม่ต้องเลือกไฟล์ใหม่ทุกครั้ง · ถ้าบริษัทแก้ฟอร์ม ให้เลือกไฟล์ใหม่ทับ'
    : `ใช้ฟอร์ม ${dnTemplate.fileName} ได้ในรอบนี้ แต่เครื่องนี้จำไว้ให้ไม่ได้`
      + ' — เปิดโปรแกรมใหม่ครั้งหน้าต้องเลือกไฟล์ฟอร์มอีกครั้ง';
  document.getElementById('btnDnTplForget').hidden = !dnTemplate.savedAt;
}

/** วันเวลาตามนาฬิกาเครื่อง — ห้ามตัดสิบตัวแรกของ ISO มาใช้ นั่นเป็นวันแบบ UTC (C1)
 *  เลือกไฟล์ตอนเช้าก่อนเจ็ดโมงจะโชว์วันก่อนหน้าหนึ่งวัน (ผู้ตรวจ #112 ทัก) */
function fmtDateTimeTH(iso){
  const d = new Date(iso);
  return isNaN(d) ? String(iso||'') : d.toLocaleString('th-TH');
}

/** จำไว้ในเครื่องนี้ — ล้มเหลวได้โดยไม่พังอะไร เทมเพลตยังใช้ได้ในรอบนี้อยู่ดี
 *  ⚠️ ไม่มี IndexedDB = ไม่จำ · ห้ามยัด ArrayBuffer ลง localStorage เด็ดขาด
 *     มันเก็บได้แต่ข้อความ ต้องแปลงเป็น base64 ซึ่งโตขึ้นหนึ่งในสามและชนเพดานทันที */
async function rememberDnTemplate(){
  if(!dnTemplate) return false;
  // เครื่องที่เปิด IndexedDB ไม่ได้ยังใช้ localStorage อยู่ (E3) — จำฟอร์มให้ไม่ได้ และต้องบอก ไม่ใช่เงียบ
  if(!stateDb) return false;
  try{
    const savedAt = new Date().toISOString();
    await idbTx('readwrite', st => st.put(
      {buf: dnTemplate.buf, fileName: dnTemplate.fileName, savedAt}, DN_TPL_KEY));
    dnTemplate.savedAt = savedAt;   // ตั้งหลังเขียนสำเร็จเท่านั้น — กล่องบนจออ่านค่านี้
    return true;
  }catch(err){
    /* ⚠️ **จำของใหม่ไม่ได้ ก็ต้องไม่เหลือของเก่าไว้ให้กู้**
     *    ไม่งั้นแถวของฟอร์มเก่ายังอยู่ แล้วรอบถัดไปโปรแกรมกู้ "ฟอร์มเก่า" ขึ้นมาให้ออกใบได้ทันที
     *    ทั้งที่เพิ่งบอกผู้ใช้ไปว่าครั้งหน้าต้องเลือกไฟล์ใหม่ — เขาจะไม่พกไฟล์มา
     *    แล้วกระดาษออกจากผังฟอร์มเก่า ซึ่งคือความเสี่ยงที่ใบนี้ตั้งใจกันทั้งใบ
     *    (ผู้ตรวจ #112 รันเจอ) · การลบยังช่วยคืนพื้นที่ให้ด้วย ซึ่งมักเป็นสาเหตุที่เขียนไม่สำเร็จ */
    try{ await idbTx('readwrite', st => st.delete(DN_TPL_KEY)); }catch(e){}
    return false;
  }
}

/** กู้ฟอร์มที่จำไว้ตอนเปิดโปรแกรม
 *  ⚠️ ห้ามให้ตัวนี้ถ่วงหรือทำให้การเปิดหน้าพัง — ฟอร์มเสียต้องแค่ "ไม่มีฟอร์ม" ไม่ใช่เปิดโปรแกรมไม่ได้
 *     (กฎเดียวกับ #100 ที่วาดจอพังแล้วห้ามทำทั้งหน้าค้างจาง) */
async function restoreDnTemplate(){
  let saved = null;
  try{
    if(stateDb) saved = await idbTx('readonly', st => st.get(DN_TPL_KEY));
  }catch(err){ saved = null; }   // อ่านพลาดชั่วคราว — ห้ามลบของที่จำไว้ทิ้ง
  try{
    /* ⚠️ restoreDnTemplate() ถูกเรียกแบบไม่ await ตอนเปิดหน้า — ถ้ามีคนเลือกไฟล์แทรกเข้ามา
     *    ระหว่างที่กำลังอ่านฐานข้อมูล **ของใหม่ต้องชนะ** ห้ามเอาฟอร์มเก่าทับ
     *    ไม่งั้นคนเลือกไฟล์ใหม่แล้วออกใบด้วยฟอร์มเก่าโดยไม่รู้ตัว ซึ่งเป็นบั๊กชนิดเดียว
     *    กับที่ใบนี้ตั้งใจกัน (ผู้ตรวจ #112 จดว่าเป็นมุมที่ยังไม่ได้ดู) */
    if(dnTemplate) return;
    /* แถวที่เขียนค้างครึ่ง ๆ (ไม่มี buf) กู้ไม่ได้ — ล้างทิ้ง
     * ⚠️ ต้องอยู่ **หลัง** ด่านข้างบน · เคยวางไว้ก่อนแล้วผู้ตรวจ #112 ทักว่าได้การแข่งจังหวะอีกทิศ
     *    คือถ้ามีคนเลือกไฟล์แล้วจำสำเร็จพอดีในช่วงนั้น แถวใหม่จะถูกลบ
     *    ระหว่าง "ลบแถวใหม่ของคนอื่น" กับ "แถวเสียค้างอยู่เฉย ๆ" อย่างหลังปลอดภัยกว่าชัดเจน */
    if(saved && !saved.buf){ try{ await idbTx('readwrite', st => st.delete(DN_TPL_KEY)); }catch(e){} }
    if(saved && saved.buf) await useDnTemplate(saved.buf, saved.fileName, saved.savedAt, true);
    renderDnTplInfo();
  }catch(err){
    /* ถึงตรงนี้แปลว่าไบต์ที่เก็บไว้เปิดเป็นไฟล์ Excel ไม่ได้จริง — เก็บไว้ก็ไม่มีประโยชน์ */
    dnTemplate = null;
    try{ await idbTx('readwrite', st => st.delete(DN_TPL_KEY)); }catch(e){}
    renderDnTplInfo();
    toast('ฟอร์มที่จำไว้เปิดไม่ได้ — กรุณาเลือกไฟล์ฟอร์มใหม่');
  }finally{
    document.documentElement.dataset.dnTplReady = '1';   // ป้ายให้เทสรู้ว่าลองกู้คืนจบแล้ว (ได้หรือไม่ได้ก็ตาม)
  }
}

document.getElementById('dnTemplateInput').addEventListener('change', async (e)=>{
  const file = e.target.files[0];
  dnTemplate = null;
  document.getElementById('btnDnExport').disabled = true;
  renderDnTplInfo();
  /* ⚠️ **ทุกทางออก**ของตัวจับนี้ต้องกู้ฟอร์มที่จำไว้กลับมา ไม่ใช่เฉพาะทางที่แกะ zip ไม่ผ่าน
   *    เลือก .xls มาทับ หรือกดยกเลิกหน้าต่างเลือกไฟล์ ก็ไม่ควรทำให้ของที่จำไว้หายไปจากจอ
   *    ทั้งที่ยังอยู่ในฐานข้อมูล แล้วต้องให้คนไปรีเฟรชเอง (ผู้ตรวจ #112 รันเจอ สองรอบติด) */
  if(!file || rejectLegacyXls(file)){ await restoreDnTemplate(); return; }
  toast('กำลังอ่านไฟล์...');
  try{
    await useDnTemplate(await file.arrayBuffer(), file.name, null, false);
  }catch(err){
    toast('เปิดไฟล์ไม่สำเร็จ: '+err.message);
    /* ⚠️ เลือกไฟล์เสียมาทับ ไม่ควรทำให้ฟอร์มที่จำไว้หายไปจากหน้าจอด้วย
     *    ของที่จำไว้ยังอยู่ในฐานข้อมูล แค่หลุดจากหน่วยความจำ — ดึงกลับมาเลย
     *    ไม่ใช่ให้คนไปรีเฟรชเอง (ผู้ตรวจ #112 ทัก) */
    await restoreDnTemplate();
    return;
  }
  const kept = await rememberDnTemplate();
  renderDnTplInfo();
  toast(kept ? 'อ่านเทมเพลตแล้ว และจำไว้ให้ — ครั้งหน้าไม่ต้องเลือกไฟล์อีก'
             : 'อ่านเทมเพลตแล้ว — แต่เครื่องนี้จำไว้ให้ไม่ได้ ครั้งหน้าต้องเลือกไฟล์อีกครั้ง');
});

document.getElementById('btnDnTplForget').addEventListener('click', async ()=>{
  // ไม่ใช้ตัวขึ้นบรรทัดใหม่ตรง ๆ — กติกาเดียวกับที่อื่นในไฟล์ เคยถูกกลืนจนสตริงไม่ปิดมาแล้ว
  if(!confirm('ล้างฟอร์มที่จำไว้ในเครื่องนี้?'
    + String.fromCharCode(10) + String.fromCharCode(10)
    + 'ครั้งหน้าที่เปิดโปรแกรมต้องเลือกไฟล์ฟอร์มใหม่')) return;
  try{ if(stateDb) await idbTx('readwrite', st => st.delete(DN_TPL_KEY)); }catch(e){}
  dnTemplate = null;
  document.getElementById('btnDnExport').disabled = true;
  document.getElementById('dnTemplateInput').value = '';
  renderDnTplInfo();
  toast('ล้างฟอร์มที่จำไว้แล้ว');
});

/** เลขที่ใบส่งสินค้า — คิดจากหน่วย+วัน ไม่ใช่เลขรัน (เจ้าของเลือก 10 ต.ค. 2026)
 *
 *  ⚠️ เลขรันที่นับจากข้อมูลในเครื่องตัวเอง **ชนกันได้** เมื่อสองเครื่องออกใบตอนยังไม่ได้ซิงค์
 *     แล้วกระดาษถึงมือลูกค้าไปก่อนที่ใครจะรู้ ซึ่งแก้ย้อนหลังไม่ได้
 *     แบบนี้ทุกเครื่องคำนวณได้เลขเดียวกันเสมอโดยไม่ต้องคุยกัน และออฟไลน์ได้เต็มที่ (F2)
 *
 *  TUE-U + 2026-10-11 → TUEU-261011 · ออกใบหน่วย+วันเดิมซ้ำจึงได้เลขเดิม ซึ่งตั้งใจ
 *  เพราะในความจริงคือใบเดิมที่พิมพ์ใหม่ ไม่ใช่ใบใหม่ — กุญแจของแถว log คือ id ไม่ใช่ no */
function deliveryNoteNo(unit, date){
  const u = String(unit||'').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  const d = String(date||'').split('-');
  return d.length===3 ? `${u}-${d[0].slice(2)}${d[1]}${d[2]}` : u;
}

/** ชื่อชีตของหน่วยนี้ในไฟล์ฟอร์ม — ชื่อจริงในไฟล์มีช่องว่างท้ายบ้าง จึงเทียบแบบตัดช่องว่าง */
function dnSheetNameFor(unit){
  return Object.keys(dnTemplate.sheetMap)
    .find(n => n.trim().replace(/\s+/g,' ').toUpperCase().endsWith(unit.toUpperCase()));
}

/** สร้างไฟล์ใบส่งสินค้าแล้วดาวน์โหลด — ใช้ร่วมกันระหว่างปุ่มออกใบกับลิงก์ออกไฟล์ซ้ำ
 *
 *  ⚠️ ไม่เก็บไฟล์ไว้ที่ไหนเลย สร้างใหม่จากยอดบรรจุทุกครั้ง (วิธีเดียวกับ fbReissue ของ repo store)
 *     จึงต้องมีไฟล์ฟอร์มอยู่ในมือเสมอ — plan แก้ไฟล์ของผู้ใช้ด้วย JSZip ไม่ได้เขียนฟอร์มขึ้นใหม่
 *     เหมือน store เพราะ ExcelJS ตัด xl/drawings/ ทิ้งจนโลโก้บริษัทหายจากกระดาษ */
async function writeDeliveryFile(unit, date, week, groups, sheetName){
  /* ⚠️ ด่านกล่อง/เศษอยู่ที่นี่ ไม่ใช่ที่ปุ่ม — ทุกทางที่ออกไฟล์ต้องผ่านด่านเดียวกัน
   *    ของเดิมด่านอยู่ในตัวจับคลิกของปุ่มอย่างเดียว พอมีทางที่สอง (ลิงก์ออกไฟล์ซ้ำ)
   *    ทางนั้นข้ามด่านไปเลย แล้วกระดาษที่ส่งลูกค้าจะแจ้งจำนวนคนละตัวกับของที่ส่งจริง
   *    (ผู้ตรวจ #103 รันพิสูจน์แล้วว่าออกไฟล์ซ้ำข้ามด่านได้จริง) */
  const bad = groups.filter(g => g.packQty !== g.qty);
  if(bad.length){
    throw new Error(`กล่องกับเศษไม่ตรงกับยอดที่คีย์ ${bad.length} กลุ่ม — `
      + bad.map(g=>`P/N ${g.pn} กระดาษจะพิมพ์ ${numFmt(g.packQty)} แต่คีย์ไว้ ${numFmt(g.qty)}`).join(' · '));
  }
  const sheet = sheetName || dnSheetNameFor(unit);
  if(!sheet) throw new Error(`ไม่พบชีตของหน่วย ${unit} ในฟอร์มนี้ — มีชีต: ${Object.keys(dnTemplate.sheetMap).join(', ')}`);
  /* โหลด zip ใหม่จากไบต์ดิบทุกครั้ง — ดูเหตุผลที่คอมเมนต์ของ dnTemplate
   * ค่าใช้จ่ายต่ำ loadAsync อ่านแค่สารบัญของ zip ส่วนการแตะ XML ของชีตเกิดต่อครั้งอยู่แล้ว */
  const zip = await JSZip.loadAsync(dnTemplate.buf);
  const blob = await fillDeliveryForm(zip, dnTemplate.sheetMap[sheet], unit, date, groups, week);
  downloadBlob(blob, `${deliveryNoteNo(unit, date)}.xlsx`,
               'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
}

/** เขียนแถว log ว่ามีการออกใบ — เรียกหลังไฟล์ออกสำเร็จเท่านั้น
 *  ออกใบซ้ำได้แถวใหม่เสมอ ไม่ทับของเดิม เพราะ log คือบันทึกว่า "เกิดอะไรขึ้นกี่ครั้ง" */
function logDeliveryIssue(unit, date, week, groups){
  const now = new Date().toISOString();
  state.deliveryLog.push({
    id: uid(), no: deliveryNoteNo(unit, date), date, unit, week: String(week||''),
    groups: groups.length,
    lines: groups.reduce((s,g)=> s + shippedOrders(g).length, 0),
    qty: groups.reduce((s,g)=> s + (Number(g.qty)||0), 0),
    deviceName: state.deviceName, createdAt: now, updatedAt: now, voided: false, _dirty: true
  });
  saveState();
  doSync();
  renderDnLog();
}

/** กลุ่มที่จะลงกระดาษตอน "ออกไฟล์ซ้ำ" — เอาเฉพาะใบที่มียอดตัดจริง
 *
 *  ⚠️ ห้ามใช้ shippedOrders() ตรง ๆ ที่นี่ · มันอ่าน dnExtraRows ซึ่งเป็นช่องติ๊กของ
 *     "วันและหน่วยที่เลือกอยู่บนจอตอนนี้" (ล้างเมื่อเปลี่ยนวัน) ส่วนการออกไฟล์ซ้ำทำงานกับ
 *     วันของแถว log ซึ่งมักไม่ใช่วันเดียวกัน — แถวที่ติ๊กไว้ของวันอื่นจะไหลลงกระดาษเงียบ ๆ
 *     (ผู้ตรวจ #103 รันพิสูจน์แล้วว่าเกิดจริง)
 *  ตัด orders ทิ้งตั้งแต่ตรงนี้ ไม่ใช่แค่กรองกลุ่ม เพราะ fillDeliveryForm เรียก shippedOrders() เองอีกชั้น */
function dnReissueGroups(date, unit){
  return deliveryGroups(date, unit)
    .map(g => Object.assign({}, g, {orders: g.orders.filter(x => x.alloc > 0)}))
    .filter(g => g.orders.length > 0);
}

/** ยอดที่จะลงกระดาษตอนนี้ ต่างจากตอนที่ออกใบไปแล้วหรือเปล่า
 *  ถ้าต่าง ไฟล์ที่ออกซ้ำจะไม่ตรงกับกระดาษใบเดิมที่ส่งลูกค้าไปแล้ว — ต้องบอกก่อน ไม่ใช่ให้ไปเจอเอง
 *
 *  ⚠️ เทียบ "เนื้อข้อมูล" ไม่ใช่ "เวลา" · ของเดิมเทียบ updatedAt ของบรรทัดกับ createdAt ของแถว log
 *     ซึ่งเป็นเวลาคนละเรือนนาฬิกา — doSync() เขียน updatedAt ทับด้วย serverTime หลัง push (D4)
 *     แต่ createdAt ของ log เป็นนาฬิกาเครื่อง · ป้ายจึงโผล่เองหลังซิงค์ทั้งที่ไม่มีใครแก้อะไร
 *     และกลับกัน ถ้านาฬิกาเครื่องล้ำกว่าเซิร์ฟเวอร์ ของที่ถูกแก้จริงจะไม่ขึ้นป้าย
 *     นี่คืออาการที่ D4 เตือนไว้ตรง ๆ (ผู้ตรวจ #103 รันพิสูจน์ทั้งสองทาง)
 *
 *  เทียบด้วย qty รวมอย่างเดียว เพราะเป็นตัวเดียวที่ไม่ขึ้นกับช่องติ๊ก dnExtraRows
 *  (ใบที่ติ๊กให้โผล่มี alloc = 0 จึงบวกยอดเป็นศูนย์) และเป็นเลขที่ผิดแล้วลูกค้าเสียหายจริง */
function dnLogStale(entry){
  if(entry.qty == null) return false;
  const now = dnReissueGroups(entry.date, entry.unit)
    .reduce((s,g)=> s + (Number(g.qty)||0), 0);
  return now !== (Number(entry.qty)||0);
}

/** รายละเอียดของใบที่ออกไปแล้ว อ่านได้บนจอ **โดยไม่ต้องมีไฟล์ฟอร์ม FM-ST-07**
 *  (เจ้าของสั่ง 25 ต.ค. 2026 — คนที่ไม่มีฟอร์มในมือก็ต้องตามได้ว่าใบนั้นส่งอะไรไป)
 *
 *  ⚠️ สิ่งที่หน้านี้แสดงคือข้อมูลของใบนั้น **ณ วันนี้ ไม่ใช่สำเนาของกระดาษที่ส่งไปแล้ว**
 *     ระบบไม่เก็บไฟล์และไม่เก็บเนื้อของกระดาษไว้เลย ทุกช่องคิดใหม่จากยอดบรรจุของหน่วย
 *     และวันนั้นทุกครั้ง (เหตุผลเดียวกับ writeDeliveryFile) · หน้านี้ต้องพูดเรื่องนี้ออกมาตรง ๆ
 *     เพราะคนที่เปิดดูคือคนที่ไม่มีฟอร์ม จึงเทียบกับไฟล์เองไม่ได้ และจะไม่รู้เลยว่า
 *     เลขที่เห็นอาจไม่ใช่เลขบนกระดาษ — ที่เปลี่ยนเองเงียบที่สุดคือ Wip bal. ของ Delta
 *
 *  ⚠️ ต้องผ่าน dnReissueGroups() เท่านั้น ห้ามเรียก deliveryGroups() ตรง ๆ ที่นี่
 *     เหตุผลอยู่ที่คอมเมนต์ของ dnReissueGroups — ช่องติ๊ก dnExtraRows เป็นของวันที่เลือก
 *     อยู่บนจอ ไม่ใช่วันของแถว log · ใบที่ติ๊กไว้ของวันอื่นจะไหลมาโชว์บนใบนี้เงียบ ๆ
 *     (ตระกูลเดียวกับที่ผู้ตรวจ #103 รันเจอบนเส้นทางออกไฟล์ซ้ำ)
 *
 *  ช่องที่โชว์เรียงตามกระดาษ (ดู fillDeliveryForm) — ราย PO: P/N · PO No. · Order Date ·
 *  PO QTY · Wip bal. · ยอดส่งงาน · ของทั้งกลุ่ม: ต่อกล่อง · กล่อง · เศษ · จำนวน/PCS · Remark
 *  ⚠️ ป้ายหัวคอลัมน์ทุกช่องต้องเป็นคำที่ **มีใช้อยู่จริงบนกระดาษ (`DN_HEAD`) หรือบนตาราง
 *     `#dnTable`** ที่พนักงานคีย์ทุกวัน · สองที่นั้นใช้คำไม่เหมือนกันทุกช่อง (กระดาษ `ยอดส่งงาน`
 *     จอ `จำนวนที่ส่ง` · กระดาษ `จำนวนต่อกล่อง` จอ `ต่อกล่อง`) จึงไม่มีชุดคำที่ "ตรงทั้งคู่"
 *     ที่ห้ามคือคำที่ไม่มีใครในสายใบส่งสินค้าใช้ — เช่น `Order Q'ty` ซึ่งเป็นป้ายของ
 *     **ไฟล์แผนงานฝั่งลูกค้า** (`PLAN_HEAD`) คนละเอกสารกัน (ผู้ตรวจ #113 ทักทั้งสองรอบ)
 *     เทสบังคับกฎนี้ด้วยการอ่าน `DN_HEAD` กับหัวตาราง `#dnTable` มาเทียบ ไม่ใช่รายการที่พิมพ์ไว้เอง
 *
 *  ⚠️ **ทุกค่าที่ลง `innerHTML` ต้องผ่าน `escapeHtml()` รวมวันที่** (G3)
 *     `fmtDateTH()` ไม่ใช่ตัวทำให้ปลอดภัย — `normalizeDateOnly()` คืนค่าเดิมให้สตริงที่ไม่ใช่รูปวันที่
 *     ค่าเพี้ยนจากชีต `DeliveryLog` หรือจากไฟล์นำเข้าจึงไหลผ่าน `prepareState()` กับการ pull
 *     มาถึง `innerHTML` ได้ครบ · ผู้ตรวจ #113 รันพิสูจน์แล้วว่าโค้ดเดิมของใบนี้รัน `onerror` ได้จริง
 *     ใบนี้เป็นที่แรกที่วาด `deliveryLog.date` ลงจอ จึงเป็นรูที่ใบนี้สร้างเอง ไม่ใช่ของเดิม */
function dnPreviewHtml(entry){
  const groups = dnReissueGroups(entry.date, entry.unit);
  const head = `<div class="desc">
      หน่วย <b>${escapeHtml(entry.unit)}</b> · วันที่ <b>${escapeHtml(fmtDateTH(entry.date))}</b>
      · WK บนใบ <b>${escapeHtml(String(entry.week||'') || '—')}</b><br>
      ออกเมื่อ ${escapeHtml(entry.createdAt ? new Date(entry.createdAt).toLocaleString('th-TH') : '—')}
      จากเครื่อง ${escapeHtml(entry.deviceName||'—')}</div>`;

  /* ⚠️ "ณ ตอนที่กดเปิด" ไม่ใช่ "ณ วันนี้" — กล่องนี้เป็นภาพนิ่ง ไม่มีกลไกวาดใหม่
   *    แก้ยอดหรือซิงค์เข้ามาขณะกล่องเปิดอยู่ ตัวเลขในกล่องไม่ขยับ (ผู้ตรวจ #113 รอบ 6 รันแล้ว)
   *    ถ้าวันหนึ่งทำให้มันวาดใหม่ได้ ให้แก้คำนี้ด้วย ไม่ใช่ปล่อยให้คำกับพฤติกรรมคลาดกัน */
  const why = `<div class="desc">⚠️ <b>นี่คือข้อมูลของใบนี้ ณ ตอนที่กดเปิด ไม่ใช่สำเนาของกระดาษที่ส่งไปแล้ว</b>
      — ระบบไม่ได้เก็บไฟล์หรือเนื้อของกระดาษไว้ แต่คิดใหม่จากยอดบรรจุของหน่วยและวันนั้นทุกครั้ง
      ถ้ามีอะไรเปลี่ยนไปหลังออกใบ ตัวเลขที่เห็นจะไม่เท่ากับกระดาษ โดยเฉพาะ <b>Wip bal.</b>
      ซึ่งเป็นยอดของ <b>งวดล่าสุดที่นำเข้าไว้ ไม่ใช่ของ WK ที่เขียนบนใบ</b>
      จึงเปลี่ยนเองทุกครั้งที่นำเข้าไฟล์ Call In งวดใหม่</div>`;

  /* ⚠️ สภาพ "กลุ่มว่าง" มีได้สี่สาเหตุ และหน้านี้แยกจากกันไม่ได้ จึงต้องบอกครบทั้งสี่
   *    ห้ามเขียนชี้แค่บางสาเหตุเหมือนรู้คำตอบ (ผู้ตรวจ #113 ทักสองรอบ รอบละสาเหตุ)
   *    สาเหตุที่สามเกิดจาก `doSync()` ดึง `DeliveryLog` **ก่อน** `Orders`/`Records`
   *    และบล็อกนั้นมี try/catch ของตัวเอง ส่วน Orders/Records ไม่มี — เน็ตหลุดหลังดึง log
   *    ทั้งรอบจึงหลุดไป catch ชั้นนอกโดยที่แถว log เข้ามาอยู่ในหน่วยความจำแล้ว
   *    และหน้านี้ทำมาเพื่อคนที่นั่งเครื่องอื่น ซึ่งคือเครื่องที่เจอสภาพนี้ง่ายที่สุด
   *
   *    สาเหตุที่สี่คือ **ใบถูกย้ายหน่วย** · `deliveryGroups()` กรองด้วย `o.subName === unit`
   *    ใบที่ย้ายไปหน่วยอื่นจึงหายจากใบเดิมทันที · เกิดจากปุ่ม "คำนวณ Sub-Name ใหม่"
   *    (เจ้าของกดของจริง 25 ต.ค. 2026 แล้วมี 1 ใบย้าย TUE-H→TUE-T) และจากการนำเข้า
   *    ไฟล์แผนทับด้วยกฎ `subNameFromPo()` ที่เข้มขึ้น — สองทางนั้นไม่ได้แตะยอดอะไรเลย
   *    ถ้าไม่บอกไว้ ข้อความจะไปโทษว่ามีคนแก้ยอดหรือยกเลิกใบ ทั้งที่ไม่มีใครทำ */
  if(!groups.length){
    return head + why + `<div class="desc"><b>ไม่เหลือยอดบรรจุของใบนี้แล้ว</b> —
      ยอดที่ตัดเข้าใบถูกแก้เป็น 0 · ใบสั่งถูกยกเลิกไปหลังออกใบ · ใบสั่งถูกย้ายหน่วย
      · หรือข้อมูลของวันนั้นยังไม่ซิงค์มาถึงเครื่องนี้ · จึงไม่มีรายการให้แสดง
      และออกไฟล์ซ้ำไม่ได้ด้วย · ตัวกระดาษที่ส่งไปแล้วยังเป็นหลักฐานตามเดิม</div>`;
  }

  /* เทียบยอดรวมกับตอนออกใบ — ใช้ dnLogStale() เป็นตัวตัดสินจุดเดียว ไม่ตั้งเกณฑ์ใหม่ที่นี่
   * ⚠️ แถวที่ไม่ได้บันทึก qty ไว้ (ซิงค์มาจากเครื่องรุ่นก่อน) เทียบไม่ได้ ต้องบอกว่าเทียบไม่ได้
   *    ห้ามขึ้นว่า "เท่ากับตอนออกใบ" ซึ่งเป็นคำที่ไม่มีหลักฐานรองรับ — dnLogStale() คืน false
   *    ทั้งกรณี "เท่ากัน" และ "ไม่มีอะไรให้เทียบ" แยกสองกรณีนี้จากค่าที่มันคืนไม่ได้ */
  const now = groups.reduce((s,g)=> s + (Number(g.qty)||0), 0);
  const cmp = entry.qty == null
    ? `<div class="desc">แถวนี้ไม่ได้บันทึกยอดรวมตอนออกใบไว้ จึงเทียบไม่ได้ว่าข้อมูลเปลี่ยนไปหรือยัง
        · ยอดรวมวันนี้ <b>${numFmt(now)}</b></div>`
    : dnLogStale(entry)
    ? `<div class="desc"><span class="badge amber">ข้อมูลเปลี่ยนหลังออกใบ</span>
        ยอดรวมตอนออกใบ <b>${numFmt(Number(entry.qty)||0)}</b> · ยอดรวมวันนี้ <b>${numFmt(now)}</b></div>`
    : `<div class="desc">ยอดรวม <b>${numFmt(now)}</b> เท่ากับตอนออกใบ</div>`;

  /* ⚠️ ยอดรวมเท่าเดิมไม่ได้แปลว่ากระดาษเหมือนเดิม — จำนวนบรรทัดต่างกันได้โดยยอดรวมไม่ขยับ
   *    เพราะใบที่ถูกติ๊กให้ขึ้นกระดาษทั้งที่รอบนั้นไม่ได้ส่งของมี `alloc = 0` จึงบวกยอดเป็นศูนย์
   *    `dnLogStale()` มองไม่เห็นโดยออกแบบ (#103 บันทึกไว้แล้วว่าจะจับได้ต้องเพิ่มคอลัมน์)
   *    แต่แถว log เก็บ `lines` ไว้อยู่แล้ว จึงเทียบได้ฟรีโดยไม่ต้องเพิ่มคอลัมน์และไม่ต้อง redeploy
   *    ใบนี้เป็นที่แรกที่วางสองเลขนี้ไว้ใกล้กันให้คนเทียบ จึงต้องไม่ปล่อยให้ขัดกันเงียบ ๆ
   *    (ผู้ตรวจ #113 รอบ 5 รันเจอ: log บอก 2 บรรทัด กล่องโชว์ 1 พร้อมคำว่า "เท่ากับตอนออกใบ")
   * ⚠️ สาเหตุบอกแบบ "ที่พบบ่อยคือ" เท่านั้น — บรรทัดหายเพราะใบถูกยกเลิกหรือย้ายหน่วยก็ได้
   *    ซึ่งกรณีนั้นยอดรวมมักเปลี่ยนตามด้วย และหน้านี้แยกสาเหตุจากกันไม่ได้ */
  const nowLines = groups.reduce((s,g)=> s + shippedOrders(g).length, 0);
  /* ⚠️ ต้องเป็นตัวเลขจริงเท่านั้น · ค่าที่ซิงค์กลับมาเป็นสตริงว่างให้ 0 และสตริงอื่นให้ NaN
   *    ซึ่ง NaN !== nowLines เสมอ → ป้ายขึ้นพร้อมเลข 0 ที่ไม่มีใครเคยออกใบด้วย (ผู้ตรวจ #113) */
  const keptNum = Number(entry.lines);
  const keptLines = (entry.lines == null || entry.lines === '' || !isFinite(keptNum))
    ? null : keptNum;
  const lineCmp = (keptLines != null && keptLines !== nowLines)
    ? `<div class="desc"><span class="badge amber">จำนวนบรรทัดไม่เท่าตอนออกใบ</span>
        ตอนออกใบ <b>${numFmt(keptLines)}</b> บรรทัด · วันนี้ <b>${numFmt(nowLines)}</b> บรรทัด —
        ถ้ายอดรวมเท่าเดิม สาเหตุที่พบบ่อยคือใบที่ถูกติ๊กให้ขึ้นกระดาษทั้งที่รอบนั้นไม่ได้ส่งของ
        ซึ่งย้อนรู้ไม่ได้ว่าใบไหน</div>`
    : '';

  /* ด่านเดียวกับที่ writeDeliveryFile() กันไว้ก่อนออกไฟล์ — บอกที่นี่ด้วย
   * เพราะคนที่ไม่มีฟอร์มกดออกไฟล์ซ้ำเพื่อดูเหตุไม่ได้ และนี่คือเหตุที่พบบ่อยที่สุด */
  const bad = groups.filter(g => g.packQty !== g.qty);
  const warn = bad.length ? `<div class="desc"><span class="badge red">กล่องกับเศษไม่ตรงกับยอด</span>
      ${bad.map(g=>`P/N ${escapeHtml(g.pn)} กระดาษจะพิมพ์ ${numFmt(g.packQty)} แต่คีย์ไว้ ${numFmt(g.qty)}`).join(' · ')}
      — ออกไฟล์ซ้ำไม่ได้จนกว่าจะแก้ให้ตรง</div>` : '';

  const rows = groups.map(g=>{
    /* shippedOrders() ปลอดภัยที่นี่เพราะ dnReissueGroups() ตัดเหลือเฉพาะ alloc > 0 แล้ว
     * ช่องติ๊กจึงเพิ่มแถวอะไรไม่ได้ · และด้วยเหตุเดียวกัน qty ของทุกกลุ่มมากกว่า 0 เสมอ
     * จึงไม่มีกรณี "กลุ่มที่ไม่ได้ส่งของเลย" ที่กระดาษเว้นช่องบรรจุไว้ ให้ต้องรองรับที่นี่
     *
     * ⚠️ Wip bal. ที่ Delta ไม่ได้ให้ยอดมา ต้องเว้นว่างเหมือนกระดาษ ห้ามโชว์ 0
     *    เลข 0 แปลว่า "Delta บอกว่าไม่ค้างแล้ว" ซึ่งคนละเรื่องกับ "Delta ไม่ได้บอก" */
    const lines = shippedOrders(g);
    return lines.map((x,i)=>{
      const grp = i > 0 ? `` : `
        <td class="dn-merge" rowspan="${lines.length}">${numFmt(g.perBox)}</td>
        <td class="dn-merge" rowspan="${lines.length}">${numFmt(g.boxes)}</td>
        <td class="dn-merge" rowspan="${lines.length}">${numFmt(g.remainder)}</td>
        <td class="dn-merge" rowspan="${lines.length}">${numFmt(g.packQty)}</td>
        <td class="dn-merge left" rowspan="${lines.length}">${escapeHtml(g.remark)}</td>`;
      return `<tr>
        <td class="left">${escapeHtml(g.pn)}</td>
        <td class="left">${escapeHtml(x.o.poNo)}</td>
        <td>${x.o.orderDate ? escapeHtml(fmtDateTH(x.o.orderDate)) : '—'}</td>
        <td>${numFmt(Number(x.o.orderQty)||0)}</td>
        <td>${x.deltaWip == null ? '—' : numFmt(x.deltaWip)}</td>
        <td>${numFmt(Number(x.alloc)||0)}</td>${grp}
      </tr>`;
    }).join('');
  }).join('');

  return head + why + cmp + lineCmp + warn + `<div class="table-wrap"><table id="dnPreviewTable">
    <thead><tr><th class="left">P/N</th><th class="left">PO No.</th><th>Order Date</th>
      <th>PO QTY</th><th>Wip bal.</th><th>ยอดส่งงาน</th><th>ต่อกล่อง</th><th>กล่อง</th>
      <th>เศษ</th><th>จำนวน/PCS</th><th class="left">Remark</th></tr></thead>
    <tbody>${rows}</tbody></table></div>`;
}

function showDnPreview(entry){
  document.getElementById('dnPreviewTitle').textContent = 'รายละเอียดใบ ' + entry.no;
  document.getElementById('dnPreviewBody').innerHTML = dnPreviewHtml(entry);
  document.getElementById('dnPreviewModal').classList.add('show');
}

function renderDnLog(){
  const table = document.getElementById('dnLogTable');
  if(!table) return;
  const log = (state.deliveryLog||[]).filter(e=>!e.voided);
  // "ครั้งที่ N" นับจากแถวที่เลขซ้ำกัน เรียงตามเวลาออกจริง — คิดสดตอนวาด ไม่เก็บลงฐานข้อมูล
  const seqOfRow = {}, countOfNo = {};
  log.slice().sort((a,b)=> String(a.createdAt).localeCompare(String(b.createdAt)))
     .forEach(e=>{ seqOfRow[e.id] = countOfNo[e.no] = (countOfNo[e.no]||0) + 1; });

  const rows = log.slice()
    .sort((a,b)=> String(b.createdAt).localeCompare(String(a.createdAt)))
    .map(e=>{
      const again = seqOfRow[e.id] > 1 ? ` <span class="badge amber">ครั้งที่ ${seqOfRow[e.id]}</span>` : '';
      const stale = dnLogStale(e)
        ? ' <span class="badge amber" title="ยอดรวมของใบนี้ไม่เท่ากับตอนออกใบ — แก้ยอดบรรจุ แก้ยอดที่ตัดเข้าใบ หรือใบสั่งถูกยกเลิก · ไฟล์ที่ออกซ้ำจะไม่ตรงกับกระดาษใบเดิม">ข้อมูลเปลี่ยนหลังออกใบ</span>' : '';
      return `<tr>
        <td class="left"><a href="#" data-dn-reissue="${escapeHtml(e.id)}" title="ออกไฟล์ใบนี้อีกครั้ง">${escapeHtml(e.no)}</a>${again}${stale}</td>
        <td>${e.createdAt ? new Date(e.createdAt).toLocaleString('th-TH') : ''}</td>
        <td class="left">${escapeHtml(e.unit)}</td>
        <td>${escapeHtml(String(e.week||''))}</td>
        <td>${numFmt(Number(e.groups)||0)}</td>
        <td>${numFmt(Number(e.lines)||0)}</td>
        <td>${numFmt(Number(e.qty)||0)}</td>
        <td class="left">${escapeHtml(e.deviceName||'')}</td>
        <td><a href="#" data-dn-preview="${escapeHtml(e.id)}"
               title="ดูรายการบนใบนี้บนจอ — ไม่ต้องมีไฟล์ฟอร์ม">ดูรายละเอียด</a></td>
      </tr>`;
    }).join('');

  table.innerHTML =
    `<thead><tr><th class="left">เลขที่</th><th>เวลาที่ออก</th><th class="left">หน่วย</th><th>WK</th>
       <th>กลุ่ม P/N</th><th>บรรทัด</th><th>ยอดรวม</th><th class="left">เครื่อง</th>
       <th class="left">รายละเอียด</th></tr></thead>
     <tbody>${rows || emptyRow(9,'ยังไม่มีใบส่งสินค้าที่ออกไป')}</tbody>`;
}

/* กดเลขที่ใบ = ออกไฟล์ใบนั้นอีกครั้ง · สร้างใหม่จากยอดบรรจุของหน่วย+วันนั้น ไม่ได้เก็บไฟล์ไว้ */
document.getElementById('dnLogTable').addEventListener('click', async (e)=>{
  const a = e.target.closest('[data-dn-reissue]');
  if(!a) return;
  e.preventDefault();
  const entry = (state.deliveryLog||[]).find(x=>x.id===a.dataset.dnReissue);
  if(!entry) return;
  if(!dnTemplate){ toast('เลือกไฟล์ฟอร์ม FM-ST-07 ก่อนครับ — ระบบไม่ได้เก็บไฟล์ใบเก่าไว้ แต่สร้างใหม่ให้'); return; }

  const groups = dnReissueGroups(entry.date, entry.unit);
  if(!groups.length){ toast('ไม่เหลือยอดบรรจุของใบนี้แล้ว — ออกไฟล์ซ้ำไม่ได้'); return; }
  /* ⚠️ ถามยืนยัน **ทุกครั้ง** ไม่ใช่เฉพาะตอนป้ายขึ้น
   *    เพราะ dnLogStale() จับได้แค่ยอดรวมเปลี่ยน · ของที่มันจับไม่ได้แต่เปลี่ยนจริงมีอีกหลายอย่าง
   *    ที่หนักสุดคือ **Wip bal. บนกระดาษ** ซึ่งมาจากไฟล์ Call In งวดล่าสุด —
   *    นำเข้าไฟล์งวดใหม่ตามปกติทุกสัปดาห์ เลขบนกระดาษก็เปลี่ยนแล้วโดยไม่มีใครแตะยอดอะไรเลย
   *    และนั่นคือเลขที่ Delta อ่าน (ผู้ตรวจ #103 รันพิสูจน์: งวด 34 ค้าง 5,000 → งวด 35 ได้ 3,000)
   *    รวมถึงกลุ่มที่ขึ้นกระดาษเพราะติ๊กให้โผล่ (alloc = 0) ซึ่งจะหายไปจากไฟล์ที่ออกซ้ำ
   *    บอกให้ชัดว่านี่คือ "สร้างใหม่จากข้อมูลวันนี้" ดีกว่าปล่อยให้เข้าใจว่าเป็นสำเนาของกระดาษใบเดิม */
  const warn = dnLogStale(entry)
    ? `\n\n⚠️ ยอดที่จะลงกระดาษตอนนี้ไม่เท่ากับตอนออกใบ (${numFmt(Number(entry.qty)||0)})` : '';
  if(!confirm(`ออกไฟล์ใบ ${entry.no} (${entry.unit} ${fmtDateTH(entry.date)}) ใหม่\n\n`
      + 'ไฟล์นี้สร้างใหม่จากข้อมูลวันนี้ ไม่ใช่สำเนาของกระดาษใบเดิม\n'
      + 'ถ้ามีอะไรเปลี่ยนไปตั้งแต่วันที่ออกใบ — รวมถึง Wip bal. ที่มาจากไฟล์ Call In งวดล่าสุด —\n'
      + 'เลขบนกระดาษจะไม่เท่ากับใบที่ส่งไปแล้ว' + warn + '\n\nออกไฟล์ต่อหรือไม่?')) return;

  try{
    await writeDeliveryFile(entry.unit, entry.date, entry.week, groups);
    toast(`ออกไฟล์ใบ ${entry.no} อีกครั้งแล้ว`);
  }catch(err){ toast('ออกไฟล์ไม่สำเร็จ: '+err.message); }
});

/* กดดูรายละเอียด = อ่านบนจอ ไม่สร้างไฟล์ จึงไม่ต้องมีฟอร์มและไม่ต้องถามยืนยันอะไร
 * แยกตัวจับคลิกจากของ "ออกไฟล์ซ้ำ" ตั้งใจ — ทางนั้นมีด่าน dnTemplate กับกล่องยืนยันอยู่ก่อน
 * ถ้าเอามารวมกัน ทางนี้จะติดด่านที่ไม่เกี่ยวกับมันเลย */
document.getElementById('dnLogTable').addEventListener('click', (e)=>{
  const a = e.target.closest('[data-dn-preview]');
  if(!a) return;
  e.preventDefault();
  const entry = (state.deliveryLog||[]).find(x=>x.id===a.dataset.dnPreview);
  if(entry) showDnPreview(entry);
});

document.getElementById('dnPreviewCloseBtn').addEventListener('click', ()=>{
  document.getElementById('dnPreviewModal').classList.remove('show');
});

// คลิกฉากหลังก็ปิด — รูปแบบเดียวกับ mergeModal · ไม่มีอะไรต้องเก็บ จึงไม่ต้องล้างสถานะ
document.getElementById('dnPreviewModal').addEventListener('click', (e)=>{
  if(e.target.id==='dnPreviewModal') e.currentTarget.classList.remove('show');
});

document.getElementById('btnDnExport').addEventListener('click', async ()=>{
  if(!dnTemplate){ toast('เลือกไฟล์ฟอร์มก่อนครับ'); return; }
  const date = dnDate(), unit = dnUnit();
  // กลุ่มที่ไม่มีของส่งเลย แต่มีใบที่คนติ๊กไว้ ก็ต้องได้ขึ้น — ไม่งั้นติ๊กแล้วไม่เกิดอะไรขึ้น
  const groups = deliveryGroups(date, unit).filter(g => shippedOrders(g).length > 0);
  if(!groups.length){ toast('ยังไม่มีกลุ่มไหนกรอกยอดไว้ในวันนี้'); return; }

  // ⚠️ ด่านนี้ห้ามเป็นแค่คำถามให้กดผ่าน — ต้องกันจริง
  //    เลขที่ Excel พิมพ์คือ ต่อกล่อง × กล่อง + เศษ ถ้ามันไม่ตรงกับยอดที่คีย์
  //    ใบที่ส่งลูกค้าจะแจ้งจำนวนคนละตัวกับของที่ส่งจริง โดยไม่มีใครเห็นบนจอ
  //    ทางออกอยู่ใกล้มือ — ปุ่ม "คำนวณให้" ในแถวของกลุ่มนั้น จึงไม่ใช่การกันแล้วติดตาย
  const bad = groups.filter(g => g.packQty !== g.qty);
  if(bad.length){
    // ไม่ใช้ตัวหนีบรรทัดใหม่ตรง ๆ เพราะเคยถูกกลืนจนสตริงไม่ปิดมาแล้ว
    const nl = String.fromCharCode(10);
    const detail = bad.map(g=>`  P/N ${g.pn} — กระดาษจะพิมพ์ ${numFmt(g.packQty)} แต่คีย์ไว้ ${numFmt(g.qty)}`).join(nl);
    alert(`ออกใบไม่ได้ — มี ${bad.length} กลุ่มที่กล่องกับเศษไม่ตรงกับยอดที่คีย์${nl}${nl}${detail}`
        + `${nl}${nl}กดปุ่ม "คำนวณให้" ในแถวของกลุ่มนั้น เพื่อให้โปรแกรมแบ่งกล่องใหม่`
        + `${nl}หรือแก้กล่อง/เศษเองให้ผลคูณตรงกับยอดที่คีย์`);
    return;
  }

  // ชีตของหน่วยนี้ — ชื่อจริงในไฟล์มีช่องว่างท้ายบ้าง จึงเทียบแบบตัดช่องว่าง
  const sheetName = Object.keys(dnTemplate.sheetMap)
    .find(n => n.trim().replace(/\s+/g,' ').toUpperCase().endsWith(unit.toUpperCase()));
  if(!sheetName){
    toast(`ไม่พบชีตของหน่วย ${unit} ในฟอร์มนี้ — มีชีต: ${Object.keys(dnTemplate.sheetMap).join(', ')}`);
    return;
  }

  if(!dnWeek()){ toast('กรอกเลขสัปดาห์ (WK) ก่อนครับ — อยู่บนหัวใบส่งสินค้า'); return; }

  const btn = document.getElementById('btnDnExport');
  btn.disabled = true;
  try{
    await writeDeliveryFile(unit, date, dnWeek(), groups, sheetName);
    logDeliveryIssue(unit, date, dnWeek(), groups);
    toast(`ออกใบส่งสินค้าแล้ว ${groups.length} กลุ่ม P/N`);
  }catch(err){
    toast('ออกใบไม่สำเร็จ: '+err.message);
  }finally{ btn.disabled = false; }
});

/** เลข WK ที่มีอยู่ในฟอร์ม — ใช้เป็นค่าตั้งต้นให้คนไม่ต้องพิมพ์เองทุกครั้ง */
async function weekFromTemplate(zip, map){
  const first = Object.values(map)[0];
  if(!first) return '';
  const doc = parseXml(await zip.file(first).async('string'));
  const shared = await readSharedStrings(zip);
  // หาจากข้อความ ไม่ใช่ตำแหน่ง — ช่องนี้ย้ายจาก U7 ไป V7 ตอนเจ้าของแทรกคอลัมน์ยอดส่งงาน (11 ก.ย. 2026)
  const cell = Array.from(doc.getElementsByTagNameNS(XL_NS,'c')).find(c=>/^Date_/i.test(cellText(c, shared)));
  const m = /WK\s*(\d+)/i.exec(cellText(cell, shared));
  return m ? m[1] : '';
}

/* ---------- ยอดของขั้นที่โปรแกรมรุ่นนี้ไม่รู้จัก ---------- */
/* เจ้าของสั่งเมื่อ 12 ก.ย. 2026 ให้เพิ่มขั้นการผลิตได้จากในโปรแกรม และซิงค์ไปทุกเครื่อง
 * เครื่องที่ยังเปิดโปรแกรมรุ่นก่อนหน้าค้างไว้จะดึงยอดของขั้นใหม่มาเก็บได้ แต่ไม่รู้จักขั้นนั้น
 *
 * ⚠️ buildCumMap · buildDailyTotals ข้ามยอดของขั้นที่ไม่รู้จักแบบเงียบ ๆ
 *    กราฟกับตารางบนเครื่องนั้นจึงต่ำกว่าเครื่องอื่นโดยไม่มีอะไรฟ้อง — ต้องเตือนให้เห็น
 *    ห้ามแก้ด้วยการ throw ในตัวคิดยอด เพราะมันวิ่งทุกครั้งที่วาดจอ throw = หน้าขาวทั้งแอป */
function unknownProcessCounts(records){
  // ขั้นที่ซ่อนก็นับว่ารู้จัก — ยอดของมันไม่ถูกนับโดยตั้งใจ ไม่ใช่ขั้นแปลกหน้า
  const known = new Set(Object.keys(PROCESS_BY_ID));
  const counts = {};
  for(const r of records){
    if(r.voided || known.has(r.process)) continue;
    counts[r.process] = (counts[r.process] || 0) + 1;
  }
  return counts;
}

let processWarnShown = false;
function renderProcessWarning(){
  const counts = unknownProcessCounts(state.records);
  const names = Object.keys(counts);
  const el = document.getElementById('unknownProcessWarn');
  el.hidden = names.length === 0;
  if(!names.length){ processWarnShown = false; return; }
  const total = names.reduce((s, k) => s + counts[k], 0);
  // ชื่อขั้นมาจากข้อมูลที่ซิงค์มา ต้องใส่เป็นข้อความเท่านั้น ห้ามต่อเป็น HTML
  el.querySelector('.msg').textContent =
    `เครื่องนี้ใช้โปรแกรมรุ่นเก่า — มียอด ${numFmt(total)} รายการของขั้นที่รุ่นนี้ไม่รู้จัก (${names.join(', ')}) ` +
    `· ยอดบนจอจึงต่ำกว่าเครื่องอื่น กดโหลดโปรแกรมรุ่นใหม่ก่อนใช้ตัวเลข`;
  // เพิ่งเจอครั้งแรก — เช็กรุ่นใหม่ทันทีไม่ต้องรอรอบ 30 นาที (ห้ามยิงทุกครั้งที่วาดจอ ไฟล์เกือบ 1 MB)
  if(!processWarnShown){ processWarnShown = true; lastUpdateCheck = 0; checkAppUpdate(); }
}

/* ---------- Orchestration ---------- */
function renderAll(){
  renderProcessWarning();
  renderProcessAdmin();
  renderFilterOptions();
  renderImportHistory();
  renderOrderVoidTable();
  renderEntryTable();
  renderRecordEditor();
  // ถ้านั่งค้างหน้า FG ไว้แล้วซิงค์ดึงข้อมูลใหม่เข้ามา ตัวเลขต้องขยับตาม
  // ไม่ใช่ค้างของเก่าจนกว่าจะสลับแท็บ — เป็นหน้ายอดคงเหลือ คนจะจ้องมันแล้วเชื่อเลข
  if(document.getElementById('view-fg').classList.contains('active')) renderFg();
  /* log ใบส่งสินค้าซิงค์ข้ามเครื่อง — เครื่องที่นั่งค้างหน้านี้ไว้ต้องเห็นใบที่เครื่องอื่นเพิ่งออก
   * ⚠️ เช็กแท็บก่อนเหมือน renderFg() บรรทัดบน — ทุกแถว log เรียก deliveryGroups() ใหม่หนึ่งรอบ
   *    ปล่อยให้วิ่งทุกครั้งที่ซิงค์ เครื่องที่นั่งอยู่หน้าอื่นจะเสียเวลาฟรีทุกรอบ
   *    (ผู้ตรวจ #103 วัดได้ 121 ms ที่ log 300 แถว / 4,000 record) */
  if(document.getElementById('view-delivery').classList.contains('active')) renderDnLog();
  /* เครื่องที่นั่งค้างหน้านี้ไว้ ต้องเห็นยอดที่เครื่องอื่นเพิ่งคีย์หลังซิงค์
   * เช็กแท็บก่อนเหมือนสองบรรทัดบน — หน้านี้เดินผ่าน record ทั้งก้อนหนึ่งรอบต่อการวาด */
  if(document.getElementById('view-daily').classList.contains('active')) renderDayTable();
  /* เหตุผลเดียวกัน — หน้านี้เดินสมุดยอดทั้งก้อน · 🚨 ด่านเช็กแท็บนี้กันหน้าคีย์ยอดช้าลง (G2 ของ INVARIANTS) */
  if(document.getElementById('view-status').classList.contains('active')) renderStatusReport();
  /* เหตุผลเดียวกับสามบรรทัดบน — หน้านี้เดินผ่าน record ทั้งก้อน × จำนวนวันในช่วง
     ปล่อยให้วิ่งทุกครั้งที่ซิงค์ เครื่องที่ไม่ได้เปิดหน้านี้จะเสียเวลาฟรีทุกรอบ */
  if(document.getElementById('view-wiptrend').classList.contains('active')) renderWipTrend();
  renderSyncBadge();
}

/* ---------- Event bindings ---------- */
document.querySelectorAll('.tab-btn').forEach(btn=>{
  btn.addEventListener('click', ()=>{
    document.querySelectorAll('.tab-btn').forEach(b=>b.classList.remove('active'));
    btn.classList.add('active');
    const tab = btn.dataset.tab;
    document.querySelectorAll('.view').forEach(v=>v.classList.remove('active'));
    document.getElementById('view-'+tab).classList.add('active');
    if(tab==='entry'){ renderFilterOptions(); renderEntryTable(); renderRecordEditor(); }
    if(tab==='import'){ renderImportHistory(); renderOrderVoidTable(); }
    if(tab==='data'){ loadSettingsIntoForm(); }
    /* renderDnLog() ต้องอยู่ที่นี่ด้วย ไม่ใช่พึ่ง renderAll() ตอนเปิดหน้า —
     * renderAll() มีด่านเช็กแท็บของตัวเองแล้ว ซึ่งตอนเปิดหน้าแท็บ import ยัง active อยู่
     * ถ้าไม่วาดตอนกดเข้ามา ตารางจะว่างทั้งหัวตาราง อ่านได้ว่า 'ยังไม่ออกใบ' แล้วคนออกกระดาษซ้ำ */
    if(tab==='delivery'){ renderDeliveryNote(); renderDnLog(); }
    if(tab==='fg'){ renderFg(); }
    if(tab==='daily'){ renderFilterOptions(); renderDayTable(); }
    /* 🚨 กดเข้าแท็บสถานะต้องเรียก renderStatusReport() ทุกครั้ง — ทยอยวาดหยุดเองเมื่อออกจากแท็บ (srPaint เช็ก .active)
       เติม .active เฉย ๆ ทิ้งรายการค้างครึ่งทางและ aria-busy ค้าง true (Tess #160 ข้อ 1 · เทส 92) · เหตุผลที่สองเหมือนแท็บอื่น (#103) */
    if(tab==='status'){ renderFilterOptions(); renderStatusReport(); }
    /* ⚠️ ต้องวาดตอนกดเข้าแท็บ — renderAll() ตอนเปิดโปรแกรมวิ่งขณะแท็บ import ยัง active
       กล่องกราฟจึงกว้าง 0 แล้ว drawGroupedBars คิดความกว้างจากกล่อง ได้กราฟแคบติดกัน
       (บทเรียนเดียวกับ renderDnLog ของใบ #103) */
    if(tab==='wiptrend'){ renderFilterOptions(); renderWipTrend(); }
  });
});

document.getElementById('voidSearch').addEventListener('input', renderOrderVoidTable);
document.getElementById('voidShowVoided').addEventListener('change', renderOrderVoidTable);

document.getElementById('fileInput').addEventListener('change', async (e)=>{
  const file = e.target.files[0];
  if(!file) return;
  if(rejectLegacyXls(file)) return;
  // ไฟล์แผนจริงเกือบ 2 MB สามสิบกว่าชีต ใช้เวลาอ่านหลายวินาทีบนเครื่องโรงงาน
  // ถ้าไม่บอกอะไรเลย คนจะกดซ้ำเพราะนึกว่าไม่ติด
  toast('กำลังอ่านไฟล์...');
  try{
    workbookGlobal = new ExcelJS.Workbook();
    await workbookGlobal.xlsx.load(await file.arrayBuffer());
  }catch(err){
    toast('เปิดไฟล์ไม่สำเร็จ: '+err.message);
    return;
  }
  const sel = document.getElementById('sheetSelect');
  sel.innerHTML = '';
  let best=null, bestNum=-1;
  workbookGlobal.worksheets.forEach(ws=>{
    const nm = ws.name;
    const opt = document.createElement('option');
    opt.value = nm;
    opt.textContent = nm + (isHiddenSheet(ws) ? ' (ซ่อน)' : '');
    sel.appendChild(opt);
    const m = nm.match(/WK\s*(\d+)/i);
    if(m && !isHiddenSheet(ws)){
      const num = parseInt(m[1],10);
      if(num>bestNum){ bestNum=num; best=nm; }
    }
  });
  if(best) sel.value = best;
  sel.disabled = false;
  document.getElementById('btnParseSheet').disabled = false;
  document.getElementById('previewPanel').style.display = 'none';
  pendingImportItems = null;
});

document.getElementById('btnParseSheet').addEventListener('click', ()=>{
  const parsed = parseSelectedSheet();
  if(!parsed){ toast('กรุณาเลือกไฟล์และ sheet ก่อน'); return; }
  // หัวตารางผิดผัง หรือขาดคอลัมน์ที่จำเป็น — บอกให้ชัด ดีกว่าเดาตำแหน่งแล้วนำเข้าผิดเงียบ ๆ
  if(parsed.error){ toast(parsed.error); return; }
  if(parsed.items.length===0){ toast('ไม่พบข้อมูลที่ถูกต้องใน sheet นี้'); return; }
  pendingImportItems = parsed.items;
  renderPreview(parsed);
});

document.getElementById('btnCancelImport').addEventListener('click', ()=>{
  pendingImportItems = null;
  document.getElementById('previewPanel').style.display = 'none';
});

document.getElementById('btnConfirmImport').addEventListener('click', ()=>{
  if(!pendingImportItems || !pendingImportItems.length) return;
  const now = new Date().toISOString();
  const orderMap = {}; state.orders.forEach((o,i)=>orderMap[o.id]=i);
  let newCount=0, updCount=0, sumQty=0;
  pendingImportItems.forEach(it=>{
    sumQty += it.orderQty;
    const i = orderMap[it.id];
    if(i!=null){
      state.orders[i] = Object.assign({}, state.orders[i], it, {updatedAt:now, _dirty:true});
      updCount++;
    } else {
      state.orders.push(Object.assign({}, it, {status:'active', importedAt:now, updatedAt:now, _dirty:true}));
      newCount++;
    }
  });
  state.importHistory = state.importHistory || [];
  state.importHistory.push({ts:Date.now(), week: document.getElementById('sheetSelect').value, newCount, updCount, sumQty});
  saveState();
  pendingImportItems = null;
  document.getElementById('previewPanel').style.display = 'none';
  toast(`นำเข้าสำเร็จ: ใหม่ ${newCount} รายการ, อัปเดต ${updCount} รายการ`);
  renderAll();
  doSync();
});


/* คิด Sub-Name ใหม่ให้ใบสั่งที่มีอยู่แล้ว — ของที่นำเข้าไว้ก่อน 4 ก.ย. 2026
 * ได้ค่ามาจากคอลัมน์ C ซึ่งมีที่พิมพ์ผิดปนอยู่ (สำรวจไฟล์จริงพบ 84 แถว ไม่นับ DLG-H)
 *
 * ⚠️ แตะเฉพาะ subName — ห้ามแตะยอด วันแผน หรือ records
 *    การนำเข้าไฟล์ซ้ำก็ได้ผลเหมือนกัน แต่มันทับยอดสั่งกับวันแผนไปด้วย
 *    ปุ่มนี้จึงมีไว้ให้แก้เรื่อง Sub-Name อย่างเดียวได้ โดยไม่กระทบอย่างอื่น
 *
 * ⚠️ ใบที่ subNameFromPo() ตัดสินไม่ได้ ต้อง "ไม่แตะ" ไม่ใช่ล้างเป็นค่าว่าง
 *    ใบที่ตอนนี้มีหน่วยอยู่แล้วและใช้งานได้ ถ้าโดนล้างจะหายจากหน้าใบส่งสินค้าทันที
 *    ทำให้ส่งของใบนั้นไม่ได้ — เสียมากกว่าได้ */
document.getElementById('btnRecalcSubName').addEventListener('click', ()=>{
  const changes = [];
  let unresolved = 0, unchanged = 0;
  activeOrders().forEach(o=>{
    const to = subNameFromPo(o.poNo);
    if(!to){ unresolved++; return; }
    const from = String(o.subName == null ? '' : o.subName);
    if(from === to){ unchanged++; return; }
    changes.push({o, from: from || '(ว่าง)', to});
  });

  const nl = String.fromCharCode(10);
  if(!changes.length){
    toast(`ไม่มีใบไหนต้องเปลี่ยน — ตรงอยู่แล้ว ${numFmt(unchanged)} ใบ`
        + (unresolved? ` · ตัดสินจากรหัส PO ไม่ได้ ${numFmt(unresolved)} ใบ` : ''));
    return;
  }

  const tally = {};
  changes.forEach(c=>{ const k = c.from + ' → ' + c.to; tally[k] = (tally[k]||0) + 1; });
  const detail = Object.entries(tally).sort((a,b)=>b[1]-a[1])
    .map(([k,n])=> '  ' + k + '   ' + numFmt(n) + ' ใบ').join(nl);

  if(!confirm(`จะเปลี่ยน Sub-Name ของ ${numFmt(changes.length)} ใบสั่ง${nl}${nl}${detail}${nl}${nl}`
    + `ไม่เปลี่ยน ${numFmt(unchanged)} ใบ (ตรงอยู่แล้ว)`
    + (unresolved? ` · ไม่แตะ ${numFmt(unresolved)} ใบ (ตัดสินจากรหัส PO ไม่ได้)` : '')
    + `${nl}${nl}ยอดที่คีย์ไว้ ยอดสั่ง และวันแผน ไม่ถูกแตะ`)) return;

  const now = new Date().toISOString();
  changes.forEach(c=>{ c.o.subName = c.to; c.o.updatedAt = now; c.o._dirty = true; });
  saveState();
  renderAll();
  renderSyncBadge();
  doSync();
  toast(`เปลี่ยน Sub-Name แล้ว ${numFmt(changes.length)} ใบ`);
});

/** ส่วนของหน้าจอที่มีหนึ่งช่องต่อหนึ่งขั้น — วาดจาก PROCESSES ทั้งหมด ไม่มี HTML ตายตัวของขั้นไหนเหลือ
 *  หัวจอ · ปุ่มเลือกขั้นหน้าคีย์ยอด · ตัวกรองขั้นในตารางแก้ไข · ช่องวันกำหนดส่ง
 *  (ตัวกรอง "ค้างอยู่ที่ขั้น" ถูกลบไปพร้อมแท็บ Dashboard เมื่อ 12 พ.ย. 2569)
 *
 *  ⚠️ เดิมปุ่มเป็น HTML ตายตัวแต่ผูกด้วย PROCESSES.forEach — เพิ่มขั้นโดยลืมเพิ่มปุ่ม
 *     getElementById คืน null แล้ว throw ตอนโหลด โค้ดส่วน Init ไม่ถูกรัน แอปพังทั้งหน้า
 *  ⚠️ ต้องถูกเรียกก่อน loadSettingsIntoForm เพราะช่องวันกำหนดส่งถูกสร้างที่นี่ */
function renderProcessControls(){
  /* ขั้นที่กำลังคีย์อยู่ถูกซ่อนจากเครื่องอื่น — กลับไปขั้นแรก ไม่งั้นหน้าคีย์ยอดไม่มีปุ่มไหนถูกเลือก
   * ⚠️ กลับไปขั้นแรก "ของสายการผลิต" ไม่ใช่ PROCESSES[0] — ถ้าขั้นนับแยกถูกแทรกเป็นขั้นแรก
   *    คนเปิดหน้ามาจะเจอปุ่มงานซ่อมถูกเลือกไว้แทน Winding ซึ่งไม่ใช่งานประจำวันของใคร
   *    (เลือกขั้นนับแยกเองยังได้ตามปกติ ตรงนี้คุมแค่ค่าตั้งต้นกับตอนตกกลับ) */
  if(!PROCESSES.includes(currentProcess)) currentProcess = MAIN_PROCESSES[0];
  // บรรทัดนี้คือ "สายการผลิต" ที่วาดด้วยลูกศร — ขั้นนับแยกอยู่ในนั้นจะอ่านว่าต่อจากขั้นก่อนหน้า
  document.getElementById('processFlow').textContent = 'Thai Union Electronics — '
    + MAIN_PROCESSES.filter(p=>p!=='shipping').map(p=>PROCESS_LABELS[p]).join(' → ');

  const btns = document.getElementById('procButtons');
  btns.innerHTML = PROCESSES.map(p=>{
    const d = PROCESS_BY_ID[p];
    return `<button class="btn${p===currentProcess?' primary':''}" id="procBtn-${p}" data-proc="${p}">${escapeHtml(d.icon + ' ' + d.label)}</button>`;
  }).join('');
  btns.querySelectorAll('button').forEach(b=> b.addEventListener('click', ()=>{
    currentProcess = b.dataset.proc;
    btns.querySelectorAll('button').forEach(x=> x.classList.toggle('primary', x===b));
    renderEntryTable();
  }));

  const refill = (id, html) => {
    const sel = document.getElementById(id);
    const keep = sel.value;
    sel.innerHTML = html;
    sel.value = keep;
    if(sel.value !== keep) sel.value = '';
  };
  refill('recFilterProcess', '<option value="">ทั้งหมด</option>'
    + PROCESSES.map(p=>`<option value="${p}">${escapeHtml(PROCESS_LABELS[p])}</option>`).join(''));

  document.getElementById('offsetFields').innerHTML = PROCESSES.map(p=>{
    const d = PROCESS_BY_ID[p];
    return `<div class="field"><label>${escapeHtml(ptext(p, 'offset'))}</label>`
      + `<input type="number" id="${offsetInputId(d)}" min="0" style="width:90px"${d.defaultOffset===null ? ' placeholder="ยังไม่กำหนด"' : ''}></div>`;
  }).join('');
}
/** ค่าในช่องวันกำหนดส่ง — ยังไม่ตั้งค่า (null) ต้องโชว์เป็นช่องว่าง ไม่ใช่ 0 (0 = deadline เท่ากับวันสั่งซื้อ) */
function fillOffsetInputs(){
  PROCESSES.forEach(p=>{
    const el = document.getElementById(offsetInputId(PROCESS_BY_ID[p]));
    const v = state.deadlineOffsets[p];
    if(el) el.value = v==null ? '' : v;
  });
}

/* ---------- จัดการขั้นการผลิต (หน้าข้อมูล & แชร์) ---------- */
/* เจ้าของสั่ง 12 ก.ย. 2026 · ข้อตกลง: เพิ่ม · เปลี่ยนชื่อ · ซ่อน เท่านั้น · Inspection กับ ส่งของ ล็อก
 * ลบขั้นไม่ได้ · ต้องต่อ Google Sheets · ต้องใส่รหัสหัวหน้า
 *
 * ⚠️ บันทึกขึ้นเซิร์ฟเวอร์ก่อน สำเร็จแล้วค่อยเปลี่ยนในเครื่อง — ห้ามกลับลำดับ
 *    ถ้าเปลี่ยนในเครื่องก่อนแล้วส่งไม่ผ่าน (เน็ตหลุด หรือเซิร์ฟเวอร์ปฏิเสธเพราะเครื่องอื่นเพิ่มขั้นไปก่อน)
 *    เครื่องนี้จะคีย์ยอดลงขั้นที่เครื่องอื่นไม่รู้จัก แล้วยอดนั้นหายจากทุกผลรวมของเครื่องอื่น
 * ⚠️ รหัสหัวหน้าเป็นรั้วกันกดพลาด ไม่ใช่ความปลอดภัยจริง — ค่าที่เข้ารหัสกับ salt อยู่ในข้อมูลที่ทุกเครื่องดึงได้
 *    ไม่เก็บรหัสจริงไว้ที่ไหนเลย ทั้งในเครื่องและบนเซิร์ฟเวอร์ */
const PROCESS_UNLOCK_MS = 10 * 60 * 1000;
let processAdminInfo = null;       // {hash, salt, setBy, setAt} จากเซิร์ฟเวอร์ · null = ยังไม่เคยตั้งรหัส
let processUnlockedUntil = 0;
let processPinMode = '';           // set · verify · change
let processPinVerified = false;    // ใส่รหัสเดิมผ่านแล้ว จึงตั้งรหัสใหม่ทับได้
const processUnlocked = () => Date.now() < processUnlockedUntil;

function randomHex(bytes){
  const a = new Uint8Array(bytes);
  crypto.getRandomValues(a);
  return Array.from(a, b=>b.toString(16).padStart(2, '0')).join('');
}
/** ⚠️ crypto.subtle มีเฉพาะหน้าที่เปิดผ่าน https หรือ localhost — เปิดไฟล์จากเครื่องตรง ๆ ต้องบอกคนใช้ ไม่ใช่เงียบ */
async function sha256Hex(text){
  if(!(window.crypto && crypto.subtle)) throw new Error('เบราว์เซอร์ตรวจรหัสไม่ได้ — เปิดโปรแกรมผ่านลิงก์เว็บ (https) แทนการเปิดไฟล์ในเครื่อง');
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf), b=>b.toString(16).padStart(2, '0')).join('');
}

/** รับรายการขั้นใหม่มาใช้ — คืน true ถ้าเปลี่ยนจริง · รูปผิดไม่รับ คงรายการเดิมไว้ */
function adoptProcessList(list){
  if(!validProcessList(list)) return false;
  if(JSON.stringify(list) === JSON.stringify(state.processes)) return false;
  state.processes = list;
  applyProcessList(composeProcesses(list));
  renderProcessControls();
  fillOffsetInputs();
  return true;
}

/** รายการเต็มในเครื่อง → รูปที่เก็บบนเซิร์ฟเวอร์ · ขั้นตั้งต้นไม่ต้องพกไอคอนกับสี เพราะอยู่ในโค้ดแล้ว
 *
 *  ⚠️ ฟังก์ชันนี้คัดฟิลด์แบบ whitelist — ฟิลด์ที่ลืมใส่จะหายจากเซิร์ฟเวอร์ถาวร ไม่ใช่แค่ไม่ถูกส่ง
 *     เพราะ saveProcessList() เอาผลของตัวนี้ไป adoptProcessList() ทับในเครื่องต่อด้วย
 *     ลืม standalone แล้วใครกดเปลี่ยนชื่อ/ซ่อนขั้นไหนก็ได้ ขั้นนับแยกจะกลับเข้าสายหลักทุกเครื่อง
 *     แล้วทุกใบจะขึ้นล่าช้า ซึ่งเป็นอาการที่ A3/A5 ตั้งใจกันไว้พอดี */
function storedProcessList(list){
  return list.map(p=>{
    const o = {id:p.id, label:p.label, short:p.short, hidden:!!p.hidden};
    if(!DEFAULT_BY_ID[p.id]){ o.icon = p.icon; o.color = p.color; }
    if(p.standalone) o.standalone = true;
    PROCESS_AUDIT_KEYS.forEach(k=>{ if(p[k]) o[k] = p[k]; });
    return o;
  });
}

/** ดึงรายการขั้นกับข้อมูลรหัสล่าสุดจากเซิร์ฟเวอร์ — ใช้ก่อนแก้ทุกครั้ง ห้ามเชื่อของที่ค้างในเครื่อง */
async function refreshProcessSettings(){
  const ds = await gsApi('pullSettings', {});
  processAdminInfo = ds.processAdmin || null;
  if(adoptProcessList(ds.processes)){ saveState(); renderAll(); }
}

async function saveProcessList(list, doneMsg){
  if(!processUnlocked()){ toast('หมดเวลาแก้ไข — ใส่รหัสหัวหน้าใหม่'); renderProcessAdmin(); return false; }
  const next = storedProcessList(list);
  if(!validProcessList(next)){ toast('รายการขั้นไม่ถูกต้อง — ไม่ได้บันทึก'); return false; }
  try{
    await gsApi('pushSettings', {processes: next});
  }catch(e){
    // ส่วนใหญ่คือเครื่องอื่นเพิ่มขั้นไปก่อน — ดึงของจริงบนเซิร์ฟเวอร์กลับมาให้เห็นก่อนลองใหม่
    toast('บันทึกรายการขั้นไม่สำเร็จ: ' + e.message);
    try{ await refreshProcessSettings(); }catch(_){ /* เน็ตหลุด — คงรายการเดิมไว้ */ }
    renderProcessAdmin();
    return false;
  }
  adoptProcessList(next);
  saveState();
  renderAll();
  toast(doneMsg);
  return true;
}

/* คิวของการบันทึกรายการขั้น — เรียงทีละใบ และ **สร้างรายการใหม่ตอนถึงคิว ไม่ใช่ตอนกด**
 *
 * ⚠️ ทุกทางที่แก้รายการขั้นสร้างรายการใหม่จาก PROCESS_LIST ซึ่งถูกเขียนทับใน adoptProcessList()
 *    **หลัง** pushSettings ตอบกลับ · กดสองครั้งเร็วกว่าหนึ่งรอบ push ใบหลังจะสร้างจากรายการ
 *    ที่ยังไม่มีของใบแรก แล้วทับกลับ — **ของใบแรกหายเงียบ ๆ ทั้งที่ toast ขึ้นว่าสำเร็จ**
 *    (ผู้ตรวจ #130 รันพิสูจน์ที่ push ช้า 1.2 วิ ซึ่งเป็นระดับปกติของ Apps Script)
 *    ทางเปลี่ยนชื่อกับซ่อนมี prompt/confirm คั่น จึงเอื้อมถึงยาก แต่ **ทางสีไม่มีอะไรคั่นเลย**
 *    และช่องสีที่เพิ่งเปิดให้แก้มีไว้ให้เจ้าของจัดชุดสีใหม่ = แก้หลายขั้นติดกันพอดี
 *
 * ⚠️ build() ต้องอ่าน PROCESS_LIST **ตอนถูกเรียก** ห้ามปิดทับรายการที่สร้างไว้ก่อนเข้าคิว
 *    ไม่งั้นคิวไม่ช่วยอะไรเลย · คืน null = เลิกทำใบนั้น (เงื่อนไขเพิ่งตกเพราะใบก่อนหน้าเปลี่ยนรายการไปแล้ว)
 *
 * ⚠️ .catch ไว้ที่สาย ไม่ใช่ที่ใบที่คืนให้ผู้เรียก — ใบถัดไปต้องยังได้คิวแม้ใบก่อนหน้าพัง
 *    และผู้เรียกต้องยังเห็นผลของใบตัวเอง (ตัวจับปุ่มเพิ่มขั้นล้างช่องกรอกจากค่านี้) */
let processSaveChain = Promise.resolve();
function queueProcessSave(build, doneMsg){
  const run = processSaveChain.then(()=>{
    const list = build();
    return list ? saveProcessList(list, doneMsg) : false;
  });
  processSaveChain = run.catch(()=>{});
  return run;
}

function renderProcessAdmin(){
  const table = document.getElementById('processTable');
  if(!table) return;
  const unlocked = processUnlocked();
  const counts = {};
  state.records.forEach(r=>{ if(!r.voided) counts[r.process] = (counts[r.process] || 0) + 1; });
  table.innerHTML = '<thead><tr><th>#</th><th>ชื่อขั้น</th><th>ชื่อสั้น</th><th title="สีของแท่งในกราฟ จุดบนการ์ด และคำอธิบายสีเหนือกราฟ">สี</th><th>สถานะ</th><th>ยอดที่คีย์ไว้ (รายการ)</th><th></th></tr></thead><tbody>'
    + PROCESS_LIST.map((p, i)=>{
      const locked = LOCKED_PROCESS_IDS.includes(p.id);
      const status = (locked ? '<span class="badge gray">ล็อก</span>'
        : p.hidden ? '<span class="badge amber">ซ่อนอยู่</span>' : '<span class="badge green">แสดง</span>')
        // ชนิดของขั้นเปลี่ยนทีหลังไม่ได้ จึงต้องเห็นได้ตลอดว่าขั้นไหนไม่ได้อยู่ในสายการผลิต
        // ⚠️ ต้องมีคลาสสีด้วย — `.badge` เปล่า ๆ ไม่มีพื้นหลัง จะออกมาเป็นตัวหนาเล็ก ๆ ไม่เหมือนป้ายอื่น
        + (p.standalone ? ' <span class="badge gray" title="ยอดไม่เกี่ยวกับสายหลัก ไม่มีแท่งในกราฟยอดค้างรายวัน และไม่ถูกตัดสินล่าช้า">นับแยก</span>' : '');
      const who = p.updatedBy || p.addedBy;
      const audit = who ? `<div class="hint">${escapeHtml((p.updatedBy ? 'แก้ล่าสุดโดย ' : 'เพิ่มโดย ') + who)}</div>` : '';
      /* สีเก็บใน state.processes เฉพาะขั้นที่เพิ่มเอง (ดู storedProcessList)
         ห้าขั้นตั้งต้นจึงเปลี่ยนสีไม่ได้ — สีของมันวัดมาเป็นชุดใน #124
         และการเก็บสีของขั้นตั้งต้นต้องเพิ่มฟิลด์ที่ต้องซิงค์ ซึ่งเกินขอบเขตของใบนี้
         โชว์สีให้เห็นทุกขั้น แต่แก้ได้เฉพาะขั้นที่เพิ่มเอง */
      const canColor = unlocked && !DEFAULT_BY_ID[p.id];
      const colorCell = canColor
        ? `<input type="color" class="proc-color" data-proc-color="${p.id}" value="${escapeHtml(p.color)}"`
          + ` title="เปลี่ยนสีของขั้นนี้ — มีผลกับกราฟและการ์ดทุกเครื่อง">`
        : `<i class="proc-swatch" style="background:${escapeHtml(p.color)}"`
          + ` title="${DEFAULT_BY_ID[p.id] ? 'สีของขั้นตั้งต้น เปลี่ยนในโปรแกรมไม่ได้' : 'ใส่รหัสหัวหน้าก่อนถึงแก้สีได้'}"></i>`;
      const actions = unlocked && !locked
        ? `<button class="btn-mini" data-proc-rename="${p.id}">เปลี่ยนชื่อ</button> `
          + `<button class="btn-mini" data-proc-toggle="${p.id}">${p.hidden ? 'เลิกซ่อน' : 'ซ่อน'}</button>` : '';
      return `<tr data-proc-row="${p.id}"><td>${i + 1}</td><td class="left">${escapeHtml(p.icon + ' ' + p.label)}${audit}</td>`
        + `<td class="left">${escapeHtml(p.short)}</td><td>${colorCell}</td><td>${status}</td><td>${numFmt(counts[p.id] || 0)}</td><td>${actions}</td></tr>`;
    }).join('') + '</tbody>';

  document.getElementById('btnProcessUnlock').hidden = unlocked;
  document.getElementById('btnProcessLock').hidden = !unlocked;
  document.getElementById('btnProcessChangePin').hidden = !unlocked;
  document.getElementById('processAddRow').hidden = !unlocked;
  if(unlocked){
    // ตำแหน่งแทรกได้แค่ก่อน Inspection — ตัวเลือกจึงมีแต่ขั้นที่ไม่ล็อก
    const sel = document.getElementById('newProcAfter');
    const keep = sel.value;
    const open = PROCESS_LIST.filter(p=>!LOCKED_PROCESS_IDS.includes(p.id));
    sel.innerHTML = '<option value="__first__">เป็นขั้นแรก</option>'
      + open.map(p=>`<option value="${p.id}">ต่อจาก ${escapeHtml(p.label)}</option>`).join('');
    sel.value = keep==='__first__' || open.some(p=>p.id===keep) ? keep : (open.length ? open[open.length - 1].id : '__first__');
  }
}

function showProcessPin(mode){
  processPinMode = mode;
  document.getElementById('processPinLabel').textContent =
    {set:'ตั้งรหัสหัวหน้าใหม่ (อย่างน้อย 4 ตัว)', verify:'รหัสหัวหน้า', change:'รหัสหัวหน้าเดิม'}[mode];
  document.getElementById('processPin2Field').hidden = mode !== 'set';
  document.getElementById('processPin').value = '';
  document.getElementById('processPin2').value = '';
  document.getElementById('processPinRow').hidden = false;
  document.getElementById('processPin').focus();
}

async function submitProcessPin(){
  const pin = document.getElementById('processPin').value;
  try{
    if(processPinMode === 'set'){
      // ตั้งรหัสทับได้เฉพาะตอนยังไม่เคยมีรหัส หรือเพิ่งใส่รหัสเดิมผ่าน
      if(processAdminInfo && !processPinVerified){ toast('ต้องใส่รหัสหัวหน้าเดิมก่อน'); return; }
      if(pin.length < 4){ toast('รหัสหัวหน้าต้องยาวอย่างน้อย 4 ตัว'); return; }
      if(pin !== document.getElementById('processPin2').value){ toast('รหัสสองช่องไม่ตรงกัน'); return; }
      const salt = randomHex(16);
      const admin = {hash: await sha256Hex(salt + ':' + pin), salt, setBy: state.deviceName || '', setAt: new Date().toISOString()};
      await gsApi('pushSettings', {processAdmin: admin});
      processAdminInfo = admin;
      toast('ตั้งรหัสหัวหน้าแล้ว');
    }else{
      const ok = processAdminInfo && await sha256Hex(processAdminInfo.salt + ':' + pin) === processAdminInfo.hash;
      if(!ok){ toast('รหัสหัวหน้าไม่ถูกต้อง'); return; }
      if(processPinMode === 'change'){ processPinVerified = true; showProcessPin('set'); return; }
    }
    processPinVerified = false;
    processUnlockedUntil = Date.now() + PROCESS_UNLOCK_MS;
    setTimeout(renderProcessAdmin, PROCESS_UNLOCK_MS + 500);   // หมดเวลาแล้วล็อกกลับเอง
    document.getElementById('processPinRow').hidden = true;
    renderProcessAdmin();
  }catch(e){ toast('ทำรายการไม่สำเร็จ: ' + e.message); }
}

document.getElementById('btnProcessUnlock').addEventListener('click', async ()=>{
  if(!syncCfg.url){ toast('ต้องเชื่อมต่อ Google Sheets ก่อน — รายการขั้นต้องเหมือนกันทุกเครื่อง'); return; }
  try{ await refreshProcessSettings(); }
  catch(e){ toast('ดึงรายการขั้นจากเซิร์ฟเวอร์ไม่สำเร็จ: ' + e.message); return; }
  processPinVerified = false;
  showProcessPin(processAdminInfo ? 'verify' : 'set');
});
document.getElementById('btnProcessPinOk').addEventListener('click', submitProcessPin);
['processPin', 'processPin2'].forEach(id=> document.getElementById(id).addEventListener('keydown', e=>{
  if(e.key === 'Enter'){ e.preventDefault(); submitProcessPin(); }
}));
document.getElementById('btnProcessLock').addEventListener('click', ()=>{ processUnlockedUntil = 0; renderProcessAdmin(); });
document.getElementById('btnProcessChangePin').addEventListener('click', ()=>{ processPinVerified = false; showProcessPin('change'); });

document.getElementById('btnProcessAdd').addEventListener('click', ()=>{
  const label = document.getElementById('newProcLabel').value.trim();
  const short = document.getElementById('newProcShort').value.trim() || label;
  if(!label){ toast('ใส่ชื่อขั้นก่อน'); return; }
  if(label.length > 40 || short.length > 20){ toast('ชื่อขั้นยาวไม่เกิน 40 ตัว · ชื่อสั้นไม่เกิน 20 ตัว'); return; }
  if(PROCESS_LIST.some(p=>p.label === label || p.short === short)){ toast('มีขั้นชื่อนี้อยู่แล้ว'); return; }
  const after = document.getElementById('newProcAfter').value;
  const standalone = document.getElementById('newProcStandalone').checked;
  // ตรวจตำแหน่งก่อนถามยืนยัน เพื่อไม่ให้ถามแล้วค่อยบอกว่าทำไม่ได้ — แต่ดัชนีที่ใช้จริงคิดใหม่ตอนถึงคิว
  if(after !== '__first__' && !PROCESS_BY_ID[after]){ toast('เลือกตำแหน่งของขั้นก่อน'); return; }
  const where = after === '__first__' ? 'เป็นขั้นแรก' : 'ต่อจาก ' + PROCESS_LABELS[after];
  // ⚠️ ชนิดของขั้นเปลี่ยนทีหลังไม่ได้ (มีแต่เปลี่ยนชื่อกับซ่อน) จึงต้องบอกให้ชัดตั้งแต่ตอนกด
  const kind = standalone
    ? ' · เป็นขั้นนับแยก ยอดไม่เกี่ยวกับสายหลัก ไม่มีแท่งในกราฟยอดค้างรายวัน และไม่ถูกตัดสินล่าช้า'
    : ' · อยู่ในสายการผลิต';
  if(!confirm(`เพิ่มขั้น "${label}" ${where}?${kind}\n— ทุกเครื่องจะเห็นขั้นนี้หลังซิงค์ · ลบทีหลังไม่ได้ ซ่อนได้อย่างเดียว · ชนิดของขั้นเปลี่ยนทีหลังไม่ได้`)) return;
  /* ⚠️ สร้างรายการในนี้ ไม่ใช่ข้างนอก — การเลือกสีต้องเห็นขั้นที่ใบก่อนหน้าในคิวเพิ่งเพิ่มเข้าไป
     ไม่งั้นเพิ่มสองขั้นติดกันจะได้สีเดียวกันทั้งคู่ ซึ่งเป็นอาการเดียวกับที่คิวนี้มาแก้ */
  queueProcessSave(()=>{
    const list = PROCESS_LIST.slice();
    const at = after === '__first__' ? 0 : list.findIndex(p=>p.id === after) + 1;
    if(after !== '__first__' && at <= 0){ toast('ขั้นที่เลือกไว้หายไประหว่างบันทึก — ไม่ได้เพิ่ม'); return null; }
    list.splice(at, 0, {id: 'p' + Date.now().toString(36), label, short, icon: standalone ? '🧰' : '🔹',
      color: PROCESS_PALETTE.find(c=>!list.some(p=>p.color === c)) || PROCESS_PALETTE[0],
      hidden: false, standalone, addedBy: state.deviceName || '', addedAt: new Date().toISOString()});
    return list;
  }, `เพิ่มขั้น ${label} แล้ว`).then(ok=>{
    if(ok){ document.getElementById('newProcLabel').value = ''; document.getElementById('newProcShort').value = '';
      document.getElementById('newProcStandalone').checked = false; }
  });
});

/* เปลี่ยนสีประจำขั้น — ใช้ช่องสีของเบราว์เซอร์ ซึ่งคืนค่าเป็น #rrggbb เสมอ
 *
 * ⚠️ **ยังตรวจรูปแบบซ้ำก่อนบันทึก** ถึงแม้ช่องจะคืน #rrggbb ให้อยู่แล้ว —
 *    ทางนี้ไม่ใช่ทางเดียวที่เขียน color ได้ (ค่าที่ซิงค์มาจากเครื่องอื่นก็ลงที่เดียวกัน)
 *    และทุกที่ที่สีถูกยัดลง DOM พึ่งรูปแบบนี้อยู่ (G3) — renderChartLegend · fill= ของแท่งกราฟ
 *    (drawGroupedBars กับ drawStageBars) · การ์ดของมุมมองแยกรายขั้น (สีเหลี่ยม + แถบสัดส่วน) ·
 *    และ .proc-swatch ในแผงนี้เอง · รายชื่อฉบับเต็มอยู่ใน CLAUDE.md หัวข้อสีประจำขั้น
 *    (เคยเขียน renderWipCards ไว้ตรงนี้ ซึ่งหายไปพร้อมแท็บแดชบอร์ด 12 พ.ย. 2569)
 *
 * ⚠️ **แก้ได้เฉพาะขั้นที่เพิ่มเอง** — ห้าขั้นตั้งต้นไม่เก็บ color ลง state.processes
 *    (ดู storedProcessList) สีของมันวัดมาเป็นชุดใน #124 แล้ว การเปิดให้แก้
 *    ต้องเพิ่มฟิลด์ที่ต้องซิงค์ ซึ่งเกินขอบเขตของใบนี้
 *
 * ⚠️ ใช้ 'change' ไม่ใช่ 'input' — ช่องสียิง input รัว ๆ ระหว่างลากเมาส์
 *    ผูกกับ input แล้วจะยิง pushSettings ขึ้นเซิร์ฟเวอร์เป็นสิบครั้งต่อการเลือกสีหนึ่งครั้ง */
document.getElementById('processTable').addEventListener('change', e=>{
  const id = e.target.dataset.procColor;
  if(!id) return;
  const p = PROCESS_BY_ID[id];
  const color = String(e.target.value || '').toLowerCase();
  if(!p || DEFAULT_BY_ID[id]){ renderProcessAdmin(); return; }
  if(!/^#[0-9a-f]{6}$/.test(color)){ toast('สีไม่ถูกรูปแบบ — ไม่ได้บันทึก'); renderProcessAdmin(); return; }
  if(color === String(p.color || '').toLowerCase()) return;
  const by = state.deviceName || '', now = new Date().toISOString();
  queueProcessSave(()=> PROCESS_LIST.map(x=> x.id === id ? Object.assign({}, x, {color, updatedBy: by, updatedAt: now}) : x),
    `เปลี่ยนสีของ ${p.label} แล้ว`);
});

document.getElementById('processTable').addEventListener('click', e=>{
  const renameId = e.target.dataset.procRename, toggleId = e.target.dataset.procToggle;
  const id = renameId || toggleId;
  const p = id && PROCESS_BY_ID[id];
  if(!p || LOCKED_PROCESS_IDS.includes(id)) return;
  const by = state.deviceName || '', now = new Date().toISOString();
  if(renameId){
    const l = prompt('ชื่อขั้น — ขึ้นบนปุ่มเลือกขั้นและหัวคอลัมน์สะสม (ไม่เกิน 40 ตัว)', p.label);
    if(l === null || !l.trim()) return;
    /* ⚠️ ต้องนับที่ที่ชื่อสั้นโผล่ให้ครบ — หัวหน้าที่เปลี่ยนชื่อต้องรู้ว่ากระทบอะไร
       **รายการที่ถือเป็นหลักอยู่ที่คอมเมนต์หัวทะเบียนขั้น** (ค้นคำว่า `short          ชื่อสั้น`)
       ประโยคนี้เป็นฉบับย่อของรายการนั้น · แก้ที่หนึ่งต้องตามไปแก้อีกที่
       ⚠️ กล่องใบที่ล่าช้านับเป็น "ที่เดียว" ในประโยคนี้ทั้งที่มีสองบรรทัด เพราะคนกดเห็นเป็นกล่องเดียว
          (ผู้ตรวจ #134 รอบ 12 · รอบ 13) */
    const s = prompt('ชื่อสั้น — ใช้บนแกนกราฟ PO · ป้ายสถานะล่าช้า · กล่องใบที่ล่าช้า · คอลัมน์ขั้นที่เพี้ยน · รายงาน Excel · และตารางนี้ (ไม่เกิน 20 ตัว)', p.short);
    if(s === null) return;
    const label = l.trim(), short = s.trim() || label;
    if(label.length > 40 || short.length > 20){ toast('ชื่อขั้นยาวไม่เกิน 40 ตัว · ชื่อสั้นไม่เกิน 20 ตัว'); return; }
    if(PROCESS_LIST.some(x=>x.id !== id && (x.label === label || x.short === short))){ toast('มีขั้นชื่อนี้อยู่แล้ว'); return; }
    queueProcessSave(()=> PROCESS_LIST.map(x=> x.id === id ? Object.assign({}, x, {label, short, updatedBy: by, updatedAt: now}) : x),
      `เปลี่ยนชื่อเป็น ${label} แล้ว`);
    return;
  }
  // ⚠️ นับเฉพาะขั้นในสายการผลิต — ขั้นนับแยกไม่ใช่ขั้นผลิต ถ้านับรวมด้วยจะซ่อนสายหลักจนหมด
  //    แล้วเหลือแต่ขั้นนับแยก ซึ่งแปลว่าไม่มีขั้นไหนป้อนยอดเข้าสายให้ Inspection อีกเลย
  if(!p.hidden && !p.standalone && PROCESS_LIST.filter(x=>!x.hidden && !x.standalone && !LOCKED_PROCESS_IDS.includes(x.id)).length <= 1){
    toast('ต้องเหลือขั้นผลิตที่แสดงอยู่อย่างน้อยหนึ่งขั้น'); return;
  }
  const n = state.records.filter(r=>!r.voided && r.process === id).length;
  /* ⚠️ ของที่หาย/กลับมาเป็นชุดเดียวกัน สองข้อความจึงใช้รายการเดียวกัน
     "ปุ่มเลือกขั้น" ครอบสองแถบ — หน้าคีย์ยอดรายวัน และ #dayProcBtns ของหน้ายอดรายวันทุกขั้น
     ซึ่งวาดจาก PROCESSES เหมือนกัน · เขียนว่า "ปุ่มคีย์ยอด" แคบกว่าของจริง (ผู้ตรวจ #123 รอบ 11)
     ⚠️ **ขั้นนับแยกไม่มีแท่งในกราฟยอดค้างรายวันตั้งแต่แรก** (กราฟนั้นวาดจาก MAIN_PROCESSES)
     บอกว่าแท่งจะหาย/จะกลับมาคือส่งคนไปหาของที่ไม่มี และขัดกับอีกสามที่ที่แอปเขียนไว้เอง
     (ป้ายนับแยก · คำยืนยันตอนเพิ่มขั้น · title ของช่องติ๊ก) — ผู้ตรวจ #123 รอบ 12
     ⚠️ **ข้อความนี้เคยเขียนว่า "คอลัมน์ · แถวในบัญชีของค้าง" ซึ่งเป็นของบนแดชบอร์ด**
     แท็บนั้นถูกลบทั้งแท็บเมื่อ 12 พ.ย. 2569 · ของที่หายจริงตอนนี้คือปุ่มเลือกขั้นกับแท่งในกราฟ
     ⚠️ **ต้องนับกราฟ PO ด้วย** — `drawStageBars(#wtPo, PROCESSES, …)` วาดจากทุกขั้น
     ซ่อนขั้นแล้วแท่งของมันหายจากกราฟนั้นเหมือนกัน · ของเดิมก็ไม่ได้บอก แต่จังหวะแก้คือตอนนี้
     (ผู้ตรวจ #134 รอบ 3) · กราฟยอดค้างใช้ MAIN_PROCESSES จึงยังเป็นข้อที่ขั้นนับแยกไม่มี */
  const list = 'ปุ่มเลือกขั้น · แท่งในกราฟ PO · แท่งในกราฟยอดผลิตรายวัน'
    + (p.standalone ? '' : ' · แท่งในกราฟยอดค้างรายวัน');
  const msg = p.hidden ? `เลิกซ่อนขั้น "${p.label}"? ${list} จะกลับมาทุกเครื่อง`
    : `ซ่อนขั้น "${p.label}"? ${list} จะหายไปจากทุกเครื่อง`
      + (n ? ` · ยอดที่คีย์ไว้ ${numFmt(n)} รายการยังอยู่ แต่จะไม่ถูกนับจนกว่าจะเลิกซ่อน` : '');
  if(!confirm(msg)) return;
  queueProcessSave(()=> PROCESS_LIST.map(x=> x.id === id ? Object.assign({}, x, {hidden: !p.hidden, updatedBy: by, updatedAt: now}) : x),
    p.hidden ? `เลิกซ่อน ${p.label} แล้ว` : `ซ่อน ${p.label} แล้ว`);
});

document.getElementById('entryDate').addEventListener('change', renderEntryTable);
/* แท็บสถานะการผลิตรายขั้น — ผูกครั้งเดียวที่กรอบ (แถบและการ์ดถูกวาดใหม่ทุกครั้ง) */
document.getElementById('srProcBtns').addEventListener('click', e=>{ const b = e.target.closest('button[data-proc]'); if(b){ srProc = b.dataset.proc; renderStatusReport(); } });
document.getElementById('srStatus').addEventListener('click', e=>{ const b = e.target.closest('button[data-st]'); if(b){ srStatus = b.dataset.st; renderStatusReport(); } });
// ตัวกรองแท็บสถานะ: ค่าอยู่ในช่องเท่านั้น ไม่เก็บลง state (E1–E4) · ค้นหารอหยุดพิมพ์ 250 ms ก่อนวาด (ทุกรอบคิดทั้งรายการ)
let srTyping = 0;
/* ⚠️ ออกจากแท็บก่อนครบ 250 ms ห้ามวาด — srPaint ตั้ง aria-busy=true แล้วเลิกทันทีเพราะแท็บไม่ active จึงค้าง true (Tess #162)
   ไม่เสียอะไร: กลับเข้าแท็บ ตัวจับปุ่มแท็บวาดใหม่ด้วยคำค้นในช่องเสมอ */
document.getElementById('srSearch').addEventListener('input', ()=>{ clearTimeout(srTyping);
  srTyping = setTimeout(()=>{ if(document.getElementById('view-status').classList.contains('active')) renderStatusReport(); }, 250); });
['srWeek', 'srSub'].forEach(id=> document.getElementById(id).addEventListener('change', renderStatusReport));
// ช่องลงชื่อ (ใบ 5ค-5 · 5ค-6)
srEl('srList').addEventListener('click', e=>{ const b = e.target.closest('button.sr-d'); if(!b) return;
  if(srSameBox === b){ srSameBox = null; return srSave('blur'); }   // กดกล่องที่เปิดอยู่ = บันทึกแล้วปิด ไม่เปิดซ้ำ (ไม่ใช้ตัวจับเวลาแบบ mock)
  srOpen(b);
});
document.addEventListener('pointerdown', e=>{ const b = e.target.closest ? e.target.closest('#srList button.sr-d') : null;
  srPress = true; srSameBox = srPop && b && b === srFindBox(srPop) ? b : null; }, true);
// รันหลัง click ของการกดนั้น — แก้กล่องที่รอไว้ตอนนิ้วปล่อยแล้ว
['pointerup', 'pointercancel'].forEach(t=> document.addEventListener(t, ()=> setTimeout(()=>{ srPress = false; srPatchQ.splice(0).forEach(srPatch); }, 0), true));
// Enter ที่ยืนยันตัวช่วยพิมพ์ (IME) ไม่ใช่บันทึก — กันแบบ #noteDlg
srEl('srPopName').addEventListener('keydown', e=>{ if(e.key === 'Enter' && !e.isComposing && e.keyCode !== 229){ e.preventDefault(); srSave('enter'); } });
srEl('srPop').addEventListener('keydown', e=>{ if(e.key === 'Escape'){ e.preventDefault(); srClose(true); } });
srEl('srPop').addEventListener('mousedown', e=>{ if(!e.target.closest('input')) e.preventDefault(); });   // กดปุ่มในช่องแล้วโฟกัสไม่หลุด
srEl('srPop').addEventListener('focusout', ()=> setTimeout(()=>{ if(srPop && !srEl('srPop').contains(document.activeElement)) srSave('blur'); }, 0));
srEl('srPopSave').addEventListener('click', ()=> srSave('button'));
srEl('srPopCancel').addEventListener('click', ()=> srClose(true));
window.addEventListener('resize', ()=>{ const b = srPop && srFindBox(srPop); if(b) srPlace(b); });
['dayDate','daySearch','dayWeekFilter','daySubFilter','dayShowAll'].forEach(id=>{
  const el = document.getElementById(id);
  el.addEventListener(id==='daySearch' ? 'input' : 'change', renderDayTable);
});
document.getElementById('entrySearch').addEventListener('input', renderEntryTable);
document.getElementById('entryWeekFilter').addEventListener('change', renderEntryTable);
document.getElementById('entrySubFilter').addEventListener('change', renderEntryTable);
document.getElementById('entryHideDone').addEventListener('change', renderEntryTable);

document.getElementById('recFilterDate').addEventListener('change', renderRecordEditor);
document.getElementById('recFilterProcess').addEventListener('change', renderRecordEditor);
document.getElementById('recFilterSource').addEventListener('change', renderRecordEditor);
document.getElementById('recFilterSearch').addEventListener('input', renderRecordEditor);
document.getElementById('recShowVoided').addEventListener('change', renderRecordEditor);
document.getElementById('btnRecDeleteSelected').addEventListener('click', ()=>{
  if(!recSelectedIds.size){ toast('ยังไม่ได้เลือกรายการ'); return; }
  if(!confirm(`ลบ ${recSelectedIds.size} รายการที่เลือก? (กู้คืนได้ทีหลัง)`)) return;
  const n = voidRecords(Array.from(recSelectedIds));
  toast(`ลบแล้ว ${n} รายการ`);
});

['fgUnit','fgHideZero','fgShowDone'].forEach(id=>
  document.getElementById(id).addEventListener('change', renderFg));
// ช่องค้นหาอยู่นอกตาราง การวาดใหม่จึงไม่แย่งโฟกัส พิมพ์รัวได้ (INVARIANTS G2)
document.getElementById('fgSearch').addEventListener('input', renderFg);

document.getElementById('dnDate').addEventListener('change', renderDeliveryNote);
// ช่องค้นหาอยู่นอกตาราง การวาดตารางใหม่จึงไม่แย่งโฟกัสไปจากมัน พิมพ์รัวได้ (INVARIANTS G2)
document.getElementById('dnSearch').addEventListener('input', renderDeliveryNote);
document.getElementById('dnHideNoDelta').addEventListener('change', renderDeliveryNote);
document.getElementById('dnUnit').addEventListener('change', renderDeliveryNote);

/* หัวกระดาษของกล่อง "แก้ไข / ลบรายการที่บันทึกแล้ว"
   ⚠️ เคยมีหัวกระดาษของแดชบอร์ดอีกใบ (`fillPrintHeader`) ซึ่งถูกลบไปพร้อมแท็บนั้นเมื่อ 12 พ.ย. 2569
   ตัวนี้เป็นคนละตัวกรองและคนละ "ณ วันที่" — ถ้าวันหนึ่งมีหน้าอื่นต้องพิมพ์ ให้ทำหัวของตัวเอง
   อย่าเอามารวมใบเดียว เพราะกระดาษจะอ่านผิดวัน */
function fillRecPrintHeader(){
  const selText = id=>{ const el=document.getElementById(id); const o=el.options[el.selectedIndex]; return o ? o.textContent : 'ทั้งหมด'; };
  const dateF = document.getElementById('recFilterDate').value;
  const parts = [
    'ยอดของวันที่: '+(dateF ? fmtDateTH(dateF) : 'ทุกวัน'),
    'Process: '+selText('recFilterProcess'),
    'แหล่งที่มา: '+selText('recFilterSource')
  ];
  const search = document.getElementById('recFilterSearch').value.trim();
  if(search) parts.push('ค้นหา: '+search);
  const now = new Date();
  const hhmm = String(now.getHours()).padStart(2,'0')+':'+String(now.getMinutes()).padStart(2,'0');
  parts.push('พิมพ์เมื่อ '+fmtDateTH(todayISO())+' '+hhmm);
  parts.push('รุ่น '+(APP_VERSION||'ไม่ทราบ'));
  document.getElementById('recPrintMeta').textContent = parts.join(' · ');
}
document.getElementById('btnPrintRecords').addEventListener('click', ()=>{ fillRecPrintHeader(); window.print(); });
window.addEventListener('beforeprint', fillRecPrintHeader);
/* ย่อ/ขยายหน้าต่างแล้ววาดกราฟใหม่ — ความกว้างของกราฟยึดจากกล่องที่มันอยู่ ถ้าไม่วาดใหม่
   กราฟจะค้างขนาดเดิมจนล้นออกนอกจอ (บนมือถือคือตอนหมุนเครื่อง)
   หน่วงไว้ก่อนวาด เพราะเบราว์เซอร์ยิง resize รัวมากระหว่างลาก และข้ามไปถ้าแท็บอื่นเปิดอยู่ */
let chartResizeTimer = null;
window.addEventListener('resize', ()=>{
  clearTimeout(chartResizeTimer);
  chartResizeTimer = setTimeout(()=>{
    const wt = document.getElementById('wtWip');
    if(wt && wt.clientWidth > 0
       && document.getElementById('view-wiptrend').classList.contains('active')) renderWipTrend();
  }, 150);
});

document.getElementById('btnSaveSettings').addEventListener('click', ()=>{
  state.deviceName = document.getElementById('deviceName').value.trim();
  /* ⚠️ เริ่มจากค่าเดิมทั้งก้อน ไม่ใช่สร้างใหม่จากช่องบนจอ
   *    ค่าวันของขั้นที่เครื่องนี้ไม่มีช่องกรอก (เช่นขั้นที่เครื่องอื่นเพิ่มไว้) ต้องไม่หายตอนกดบันทึก
   *    เดิมสร้างใหม่จากห้าช่อง key อื่นจึงหายแล้วถูกดันขึ้นเซิร์ฟเวอร์ทับของทุกเครื่อง
   * ช่องว่าง: ขั้นที่ตั้งต้นว่า "ยังไม่กำหนด" เก็บเป็น null · ขั้นอื่นเก็บเป็น 0 ตามพฤติกรรมเดิม */
  const offsets = Object.assign({}, state.deadlineOffsets);
  PROCESSES.forEach(p=>{
    const d = PROCESS_BY_ID[p];
    const raw = document.getElementById(offsetInputId(d)).value.trim();
    offsets[p] = raw==='' && d.defaultOffset===null ? null : (Number(raw)||0);
  });
  state.deadlineOffsets = offsets;
  saveState();
  toast('บันทึกการตั้งค่าแล้ว');
  /* ⚠️ **ไม่ต้องวาดหน้าอื่นใหม่ตรงนี้ และห้ามเติมกลับ** — ฟอร์มนี้อยู่ในแท็บ "ข้อมูล & แชร์"
     แท็บอื่นจึงไม่มีทาง active ขณะกดปุ่มนี้ · เขียนเป็น `if(active) render…` ก็เป็นโค้ดตาย
     (ผู้ตรวจ #134 รอบ 1 ทัก · ของเดิมเรียก renderWipCards/renderDashTable ตรง ๆ ไม่มีด่าน
      จึงวาดจริงแม้มองไม่เห็น) · วันกำหนดที่เพิ่งบันทึกถูกอ่านใหม่ตอนกดเข้าแท็บนั้นอยู่แล้ว */
  if(syncCfg.url){ gsApi('pushSettings', {deadlineOffsets: state.deadlineOffsets}).catch(()=>{}); }
});

document.getElementById('btnExportJson').addEventListener('click', ()=>{
  const payload = JSON.stringify(state, null, 2);
  const safeName = (state.deviceName||'device').replace(/[^a-zA-Z0-9ก-๙_-]+/g,'_');
  downloadBlob(payload, `order_tracker_${safeName}_${todayISO()}.json`, 'application/json');
});

document.getElementById('mergeFileInput').addEventListener('change', async (e)=>{
  const file = e.target.files[0];
  if(!file) return;
  try{
    const text = await file.text();
    const incoming = JSON.parse(text);
    if(!incoming || !Array.isArray(incoming.orders) || !Array.isArray(incoming.records)){
      toast('ไฟล์ไม่ถูกต้อง — ต้องเป็นไฟล์ที่ export จากโปรแกรมนี้');
      e.target.value=''; return;
    }
    pendingMerge = computeMergePlan(incoming);
    showMergeModal(pendingMerge);
  }catch(err){
    toast('อ่านไฟล์ไม่สำเร็จ: '+err.message);
  }
  e.target.value='';
});
document.getElementById('mergeCancelBtn').addEventListener('click', ()=>{
  document.getElementById('mergeModal').classList.remove('show');
  pendingMerge = null;
});
document.getElementById('mergeModal').addEventListener('click', (e)=>{
  if(e.target.id==='mergeModal'){
    e.currentTarget.classList.remove('show');
    pendingMerge = null;
  }
});
document.getElementById('mergeConfirmBtn').addEventListener('click', ()=>{
  if(!pendingMerge) return;
  applyMerge(pendingMerge);
  document.getElementById('mergeModal').classList.remove('show');
  pendingMerge = null;
  toast('รวมข้อมูลสำเร็จ');
  renderAll();
});

document.getElementById('btnExportExcel').addEventListener('click', exportExcelReport);

/* ---------- หน้าจอ: กรอกฟอร์ม Daily Call In ---------- */

function resetCallIn(){
  pendingCallIn = null;
  document.getElementById('callInPreviewPanel').style.display = 'none';
  document.getElementById('callInSheets').textContent = '— เปิดไฟล์ก่อน —';
  document.getElementById('btnCallInScan').disabled = true;
}

/** รายการชีตให้ติ๊ก — **กฎทุกข้อกับเหตุผลอยู่ใน CLAUDE.md** (ค้นด้วย `ติ๊กหลายชีต`)
 *  🚨 ติ๊กให้เฉพาะชีตที่อ่านได้และไม่ถูกซ่อน · ทั้งสองแบบยังติ๊กได้เอง ห้าม disabled (G1)
 *  🚨 ชีตที่ซ่อนต้องมีคำว่า "ซ่อน" บนจอ · ⚠️ อ้างด้วย data-idx ไม่ใช่ชื่อ (ชื่อจริงมี ' อยู่ในตัว) */
function renderCallInSheets(){
  document.getElementById('callInSheets').innerHTML = pendingCallIn.sheets.map((s, i)=>{
    const note = s.error
      ? ` · <span style="color:var(--red)">${escapeHtml(s.error)}</span>`
      : ` · ${s.week ? 'wk' + escapeHtml(s.week) : 'ชื่อชีตไม่บอกงวด'} · ${numFmt(s.items.length)} ใบ`;
    const hid = s.hidden ? ' · <b style="color:var(--amber)">ชีตที่ซ่อนไว้</b>' : '';
    return `<label class="cisheet"><input type="checkbox" data-idx="${i}"`
      + `${s.error || s.hidden ? '' : ' checked'}>`
      + `<span><b>${escapeHtml(s.name)}</b>${hid}${note}</span></label>`;
  }).join('');
}

document.getElementById('callInFileInput').addEventListener('change', async (e)=>{
  const file = e.target.files[0];
  if(!file) return;
  resetCallIn();
  if(rejectLegacyXls(file)) return;
  toast('กำลังอ่านไฟล์...');
  try{
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    if(!zip.file('xl/workbook.xml')) throw new Error('ไม่ใช่ไฟล์ Excel (.xlsx)');
    pendingCallIn = {zip, sheetMap: await sheetPathMap(zip), fileName: file.name,
      hidden: await hiddenSheetNames(zip)};
  }catch(err){
    toast('เปิดไฟล์ไม่สำเร็จ: '+err.message);
    return;
  }
  /* อ่านทุกชีตตอนเปิดไฟล์ครั้งเดียว — ได้สองอย่างจากงานเดียว
     ติ๊กให้เฉพาะชีตที่อ่านได้จริง และตอนกดเทียบยอดไม่ต้องแกะ XML ซ้ำ
     ไฟล์ Call In จริงมี 2-4 ชีต จึงไม่ใช่งานหนัก (ไฟล์แผนงาน 36 ชีตเป็นอีกหน้า) */
  pendingCallIn.sheets = [];
  for(const nm of Object.keys(pendingCallIn.sheetMap)){
    /* 🚨 ต้อง try/catch ทีละชีต — ลูปอยู่นอก try ที่ครอบการโหลดซิป ชีตเดียวที่ throw
       ทำให้ **ทั้งไฟล์ตายเงียบ** (CLAUDE.md หัวข้อ `ติ๊กหลายชีต`) */
    let read;
    try{
      read = await readCallInSheet(pendingCallIn.zip, pendingCallIn.sheetMap[nm]);
    }catch(err){
      read = {error: 'อ่านชีตนี้ไม่ได้ — ' + err.message};
    }
    const items = read.items || [];
    pendingCallIn.sheets.push({
      name: nm, week: weekFromSheetName(nm), items,
      hidden: pendingCallIn.hidden.has(nm),
      error: read.error || (items.length ? '' : 'ไม่พบแถวที่มีทั้ง P/N และ PO ในชีตนี้')
    });
  }
  renderCallInSheets();
  document.getElementById('btnCallInScan').disabled = false;
});

document.getElementById('btnCallInScan').addEventListener('click', ()=>{
  if(!pendingCallIn){ toast('เลือกไฟล์ก่อนครับ'); return; }
  const ticked = Array.from(document.querySelectorAll('#callInSheets input[data-idx]'))
    .filter(b=>b.checked).map(b=>pendingCallIn.sheets[Number(b.dataset.idx)]);
  if(!ticked.length){
    /* ไม่มีชีตไหนติ๊กอยู่ · ถ้าเป็นเพราะทุกชีตในไฟล์อ่านไม่ได้ ต้องบอกเหตุของชีตนั้น
       ไม่ใช่สั่งให้ "ติ๊กก่อน" ซึ่งเป็นคำแนะนำที่ทำตามไม่ได้ (G1)
       มีชีตที่ติ๊กได้แต่คนปลดติ๊กเอง = สั่งให้ติ๊กถูกแล้ว */
    const first = pendingCallIn.sheets.find(s=>s.error);
    toast(first && pendingCallIn.sheets.every(s=>s.error)
      ? `ชีต "${first.name}" — ${first.error}`
      : 'ติ๊กชีตที่จะเทียบก่อนครับ');
    return;
  }

  /* ชีตที่อ่านไม่ได้แม้แต่ชีตเดียว = ไม่เทียบอะไรทั้งนั้น
     ข้ามมันไปเฉย ๆ แล้วเทียบที่เหลือ คือทางที่ทำให้คนลืมชีตโดยไม่รู้ตัว (G1) */
  const bad = ticked.find(s=>s.error);
  if(bad){ toast(`ชีต "${bad.name}" — ${bad.error}`); return; }

  /* 🚨 ทุกชีตที่ติ๊กต้องเป็นงวดเดียวกัน — saveDeltaWip() เก็บได้งวดเดียวต่อครั้ง
     ปล่อยให้ปนงวดแล้วใบของชีตหนึ่งจะถูกเก็บเป็นงวดของอีกชีต = ยอดผิดงวดแบบเงียบ
     คนละเรื่องกับด่านของ deltaWeekSwitchLoss() ซึ่งคุมการเปลี่ยน "งวดที่ยึดอยู่" */
  const weeks = Array.from(new Set(ticked.map(s=>s.week).filter(Boolean)));
  if(weeks.length > 1){
    toast('ชีตที่ติ๊กอยู่คนละงวด (' + weeks.map(w=>'wk'+w).join(' · ')
      + ') — เก็บได้งวดเดียวต่อครั้ง ติ๊กเฉพาะชีตของงวดเดียวกันครับ');
    return;
  }

  /* ใบที่อยู่หลายชีตเอาค่าของชีตท้ายสุด = ผลเดียวกับการนำเข้าทีละชีตตามลำดับ
     🚨 แต่ค่าที่ไม่เท่ากันของใบเดียวกัน **ต้องฟ้อง ห้ามเงียบ** — การยุบก่อนเทียบทำให้ค่าของ
        ชีตแรกไม่เคยถึง planCallIn() เลย รวมคำเตือน PO QTY · ⚠️ และนับ "ใบ" ไม่ใช่ "แถวที่ยุบ"
     เหตุผลเต็มกับฉากที่เกิดอยู่แล้ววันนี้: CLAUDE.md หัวข้อ `ติ๊กหลายชีต` */
  const byId = new Map();
  ticked.forEach(s=> s.items.forEach(it=> byId.has(it.id)
    ? byId.get(it.id).push({sheet: s.name, it}) : byId.set(it.id, [{sheet: s.name, it}])));
  /* ⚠️ fileQty เป็น 0 = ชีตนั้นไม่มีคอลัมน์ PO QTY ให้เทียบ ไม่ใช่ "ยอดสั่งศูนย์" (กฎเดิมของ B5) */
  const sameVal = (a, b)=> String(a.fileWip || '').trim() === String(b.fileWip || '').trim()
    && (!a.fileQty || !b.fileQty || a.fileQty === b.fileQty);
  const items = [], clash = []; let multi = 0;
  byId.forEach(rows=>{
    items.push(rows[rows.length - 1].it);                       // ชีตท้ายสุดชนะ (กฎเดิม)
    if(new Set(rows.map(r=>r.sheet)).size > 1) multi++;
    if(rows.some(r=> !sameVal(r.it, rows[0].it))) clash.push(rows.map(r=>r.sheet));
  });

  pendingCallIn.week = weeks[0] || '';
  pendingCallIn.picked = ticked.map(s=>s.name);
  pendingCallIn.multi = multi;
  pendingCallIn.clash = clash;
  pendingCallIn.items = items;
  pendingCallIn.plan = planCallIn(items);
  renderCallInPreview();
});

function renderCallInPreview(){
  const p = pendingCallIn.plan;
  const willChange = p.update.filter(u=>u.changed);

  const rows = [];
  willChange.slice(0, 200).forEach(u=>{
    rows.push(`<tr>
      <td><span class="badge amber">ไม่ตรงกัน</span></td>
      <td>${escapeHtml(u.it.rowNo)}</td>
      <td class="left">${escapeHtml(u.it.po)}</td>
      <td class="left">${escapeHtml(u.it.pn)}</td>
      <td>${escapeHtml(u.it.fileWip || '—')}</td>
      <td><b>${numFmt(u.wip)}</b></td>
    </tr>`);
  });
  p.missingRow.slice(0, 50).forEach(m=>{
    rows.push(`<tr>
      <td><span class="badge gray">ไม่มีในไฟล์ Delta</span></td>
      <td>—</td>
      <td class="left">${escapeHtml(m.o.poNo)}</td>
      <td class="left">${escapeHtml(m.o.pn)}</td>
      <td>—</td>
      <td><b>${numFmt(m.wip)}</b></td>
    </tr>`);
  });
  // แถวพวกนี้ไม่ต้องทำอะไร แสดงไว้พอให้เห็นว่ามีอยู่ ถ้าโชว์หมดจะดันแถวที่ต้องดูจริงตกจอ
  p.missingOrder.slice(0, 15).forEach(it=>{
    rows.push(`<tr>
      <td><span class="badge gray">ไม่มีใบนี้ในแอป</span></td>
      <td>${escapeHtml(it.rowNo)}</td>
      <td class="left">${escapeHtml(it.po)}</td>
      <td class="left">${escapeHtml(it.pn)}</td>
      <td>${escapeHtml(it.fileWip || '—')}</td>
      <td>—</td>
    </tr>`);
  });

  document.getElementById('callInTable').innerHTML =
    `<thead><tr><th style="width:130px">ประเภท</th><th style="width:60px">แถว</th><th>PO No.</th><th>P/N</th>
      <th style="width:110px">ยอด Delta</th><th style="width:110px">ยอดเรา</th></tr></thead>
     <tbody>${rows.join('') || emptyRow(6,'ไม่มีอะไรต้องเปลี่ยน')}</tbody>`;

  const parts = [
    `เทียบจาก <b>${numFmt(pendingCallIn.picked.length)}</b> ชีต: `
      + pendingCallIn.picked.map(n=>'<b>'+escapeHtml(n)+'</b>').join(' · ')
      + (pendingCallIn.multi
          ? ` · ใบที่อยู่หลายชีต ${numFmt(pendingCallIn.multi)} ใบ ใช้ค่าของชีตท้ายสุด` : ''),
    `จับคู่ PO ได้ <b>${numFmt(p.update.length)}</b> แถว · <b>ยอดไม่ตรงกัน ${numFmt(willChange.length)} แถว</b>`,
    `แถวในไฟล์ที่ไม่มีใบนั้นในแอป <b>${numFmt(p.missingOrder.length)}</b> — Delta รู้จัก เราไม่รู้จัก`,
    `ใบที่เรายังส่งไม่ครบ แต่ไม่มีแถวในไฟล์ <b>${numFmt(p.missingRow.length)}</b> — เรารู้จัก Delta ไม่มี`
  ];
  if(pendingCallIn.clash.length){
    const ns = Array.from(new Set([].concat(...pendingCallIn.clash)));
    parts.push(`🚨 <b style="color:var(--red)">ไฟล์ให้ค่าของใบเดียวกันไม่เท่ากัน `
      + `${numFmt(pendingCallIn.clash.length)} ใบ</b> — ใช้ค่าของแถวท้ายสุด ต้องหาว่าแถวไหนถูก`
      + ` (${ns.map(n=>'<b>'+escapeHtml(n)+'</b>').join(' · ')})`);
  }
  if(p.qtyMismatch.length){
    parts.push(`⚠️ <b>PO QTY ไม่ตรงกัน ${numFmt(p.qtyMismatch.length)} แถว</b> — ร้ายแรงกว่ายอดค้างไม่ตรง ต้องหาว่าฝั่งไหนถูก`);
  }
  if(p.missingOrder.length > 15) parts.push(`(ตารางข้างล่างแสดงแถวที่ไม่มีใบในแอปแค่ 15 จาก ${numFmt(p.missingOrder.length)} แถว)`);
  /* 🚨 งวดที่ยึดอยู่ต้องเห็น "ก่อน" กดเก็บ — จุดที่คนพลาดคือหน้านี้
     ของเดิมบอกงวดไว้ที่หน้าใบส่งสินค้าที่เดียว ซึ่งไม่ใช่หน้าที่คนเปิดตอนนำเข้าไฟล์
     ผลของการพลาดอยู่ที่คอมเมนต์ของ deltaWeekSwitchLoss() */
  const curWk = currentDeltaWeek();
  if(pendingCallIn.week && curWk && String(curWk) !== String(pendingCallIn.week)){
    const lost = deltaWeekSwitchLoss(pendingCallIn.week, pendingCallIn.items);
    parts.push(`🚨 <b style="color:var(--red)">งวดไม่ตรงกับที่ยึดอยู่</b> — ยึดอยู่ <b>wk${escapeHtml(curWk)}</b>`
      + ` · ไฟล์นี้เป็น <b>wk${escapeHtml(pendingCallIn.week)}</b>`
      + (lost.length
          ? ` · เก็บแล้ว <b>${numFmt(lost.length)} ใบที่ยังค้างส่งจะไม่มียอดของ Delta</b>` : ''));
  } else if(pendingCallIn.week){
    parts.push(`งวดของไฟล์นี้ <b>wk${escapeHtml(pendingCallIn.week)}</b>`
      + (curWk ? ' · ตรงกับงวดที่ยึดอยู่' : ' · ยังไม่มีงวดไหนถูกยึดไว้'));
  }
  parts.push('หน้านี้อ่านอย่างเดียว ไม่แก้ไฟล์ของ Delta และไม่เปลี่ยนข้อมูลในแอป');
  document.getElementById('callInSummary').innerHTML = parts.join('<br>');
  document.getElementById('callInPreviewPanel').style.display = '';
}

document.getElementById('btnDeltaWipSave').addEventListener('click', ()=>{
  if(!pendingCallIn || !pendingCallIn.items) return;
  const week = pendingCallIn.week
    || prompt('ชื่อชีตไม่ได้บอกเลขสัปดาห์ — พิมพ์เลขสัปดาห์ของไฟล์นี้ (เช่น 34)');
  if(!week) return;

  /* 🚨 ด่านงวด — เหตุผลเต็มและเหตุที่กู้คืนไม่ได้อยู่ที่ deltaWeekSwitchLoss()
     ถามเฉพาะตอนมีของจะเสียจริง · งวดเดิมหรือยังไม่เคยนำเข้า จะไม่ถามอะไรเลย */
  const lossIds = deltaWeekSwitchLoss(week, pendingCallIn.items);
  if(lossIds.length && !confirm(
      `งวดที่ยึดอยู่ตอนนี้คือ wk${currentDeltaWeek()} แต่ไฟล์นี้เป็น wk${week}\n\n`
    + `เก็บแล้ว ใบที่ยังค้างส่งอีก ${numFmt(lossIds.length)} ใบจะไม่มียอดของ Delta ทันที\n`
    + `(หายจากหน้ายอดคงคลัง FG · หน้าใบส่งสินค้า · และช่อง Wip bal. บนกระดาษ)\n\n`
    + `กดนำเข้าไฟล์เดิมซ้ำกู้คืนไม่ได้ — ต้องนำเข้าไฟล์ของหน่วยนั้นด้วยชื่อชีตที่เป็น wk${week}`
    + `\n\nยืนยันว่าจะเก็บ?`)) return;

  const r = saveDeltaWip(pendingCallIn.items, week, pendingCallIn.fileName);
  /* ⚠️ ห้ามรายงาน r.cleared เป็น "ลบไปกี่ใบ" — ขอบเขตการล้างคือใบที่อยู่ในชีตนี้
   *    ทุกใบที่ถูกล้างจึงถูกเขียนทับด้วยของใหม่ทันทีเสมอ ไม่มีอะไรหายไปจริง */
  const total = r.added + r.updated;
  toast(`เก็บยอดของ Delta งวด wk${week} แล้ว — ${total} ใบจาก ${pendingCallIn.picked.length} ชีต`
      + (r.blank ? ` (มียอด ${total - r.blank} · Delta เว้นช่องว่างไว้ ${r.blank})` : '')
      + ` · ใบที่ไม่ได้อยู่ในชีตที่ติ๊กไม่ถูกแตะ`);
  renderSyncBadge();
  renderDeliveryNote();
});

document.getElementById('btnCallInCancel').addEventListener('click', ()=>{
  resetCallIn();
  document.getElementById('callInFileInput').value = '';
});

document.getElementById('btnClearAll').addEventListener('click', ()=>{
  if(!confirm('ยืนยันลบข้อมูลทั้งหมด? การกระทำนี้ไม่สามารถย้อนกลับได้')) return;
  /* ⚠️ **ฟอร์ม FM-ST-07 ที่จำไว้ไม่ถูกลบ** — เจ้าของเคาะเมื่อ 25 ต.ค. 2026
   *    เป็นฟอร์มเปล่าของบริษัท ไม่ใช่ข้อมูลธุรกิจ จึงไม่อยู่ในความหมายของ "ลบข้อมูลทั้งหมด"
   *    แต่ต้องเขียนไว้ในกล่องยืนยัน ไม่ใช่เหลือของไว้เงียบ ๆ ทั้งที่ปุ่มอ้างว่าลบทั้งหมด
   *    (ผู้ตรวจ #112 ทักว่าคำกับของไม่ตรงกัน) · ล้างได้ที่ปุ่มของมันเองในหน้าใบส่งสินค้า */
  if(!confirm('ยืนยันอีกครั้ง: ต้องการลบข้อมูลแผนงานและบันทึกทั้งหมดในเครื่องนี้จริงหรือไม่?'
    + String.fromCharCode(10) + String.fromCharCode(10)
    + 'หมายเหตุ: ฟอร์ม FM-ST-07 ที่เครื่องนี้จำไว้ จะไม่ถูกลบ'
    + String.fromCharCode(10) + 'ถ้าต้องการล้างด้วย ให้กดปุ่มล้างฟอร์มที่จำไว้ในหน้าใบส่งสินค้า')) return;
  state = defaultState();
  saveState();
  if(stateDb) idbTx('readwrite', s=>s.delete(LEGACY_COPY_KEY)).catch(e=>console.error('ลบสำเนาตอนย้ายไม่ได้', e));   // สำเนาก็เป็นข้อมูลในเครื่อง
  /* ล้างเฉพาะข้อมูลในเครื่องนี้ ไม่แตะเซิร์ฟเวอร์ — ถ้าเคยต่อ Google Sheets ไว้ ให้รีเซ็ตเวลา
   * ดึงข้อมูลกลับไปเป็นค่าว่าง เพื่อให้ซิงค์รอบถัดไปดึงของทั้งหมดจากเซิร์ฟเวอร์กลับมาใหม่
   *
   * ⚠️ ต้องเรียก resetPullClocks() ห้ามเขียนรายชื่อนาฬิกาเองที่นี่
   *    ของเดิมเขียนเอง แล้วล้างแค่ Orders กับ Records ทั้งที่ defaultState() ล้างทุกตาราง
   *    ใบส่งสินค้ากับยอดของ Delta จึงหายถาวรจากเครื่องนี้ ทั้งที่เซิร์ฟเวอร์ยังมีครบ
   *    (ผู้ตรวจจับได้ใน #70) */
  if(syncCfg.url){ resetPullClocks(); saveSyncCfg(); }
  toast('ลบข้อมูลทั้งหมดแล้ว');
  loadSettingsIntoForm();
  renderAll();
  renderSyncBadge();
  if(syncCfg.url) doSync();
});

/* ---------- Google Sheets sync: UI bindings ---------- */
document.getElementById('gsUrl').addEventListener('change', ()=>{
  syncCfg.url = document.getElementById('gsUrl').value.trim();
  saveSyncCfg(); renderSyncBadge();
});
document.getElementById('gsToken').addEventListener('change', ()=>{
  syncCfg.token = document.getElementById('gsToken').value;
  saveSyncCfg();
});
document.getElementById('gsAuto').addEventListener('change', ()=>{
  syncCfg.auto = document.getElementById('gsAuto').checked;
  saveSyncCfg();
});
document.getElementById('btnGsTest').addEventListener('click', ()=>{
  syncCfg.url = document.getElementById('gsUrl').value.trim();
  syncCfg.token = document.getElementById('gsToken').value;
  gsTestConn();
});
document.getElementById('btnGsConnect').addEventListener('click', ()=>{
  syncCfg.url = document.getElementById('gsUrl').value.trim();
  syncCfg.token = document.getElementById('gsToken').value;
  gsConnectAndPull();
});
document.getElementById('btnGsCopyLink').addEventListener('click', gsCopySetupLink);
document.getElementById('btnGsResetPull').addEventListener('click', gsResetPullClock);
document.getElementById('btnGsGuide').addEventListener('click', ()=>{
  toast('ดูวิธีตั้งค่าได้ในไฟล์ คู่มือติดตั้ง_GoogleSheets.md (โฟลเดอร์เดียวกับไฟล์นี้)');
});
document.getElementById('syncBadge').addEventListener('click', ()=>doSync(false));

/* ---------- App version / update check ---------- */
/* เครื่องในโรงงานเปิดโปรแกรมค้างไว้ทั้งวัน และเบราว์เซอร์ก็ cache ไฟล์เก่าไว้ได้
   เลขรุ่นบนหัวจอคือสิ่งเดียวที่ใช้ตัดสินทางโทรศัพท์ได้ว่าสองเครื่องใช้ของเดียวกันไหม
   วิธีเช็กรุ่นใหม่: fetch ไฟล์ตัวเองแบบข้าม cache แล้วอ่าน <meta> จากข้อความที่ได้มา
   ⚠️ ?_v= ข้าม cache ได้แค่ไฟล์ HTML — ไฟล์ที่หน้าโหลด (app.js · lib/) ข้ามได้เพราะแท็ก <script src>
   ต่อท้าย ?v=<เลขรุ่น> ไว้ HTML ใหม่จึงชี้ URL ใหม่เสมอ · ด่านคุมให้เลขตรงกับ <meta> (INVARIANTS F4) */
const APP_VERSION = (document.querySelector('meta[name="app-version"]')||{}).content || '';
const APP_VERSION_RE = /<meta\s+name="app-version"\s+content="([^"]*)"/i;
const UPDATE_CHECK_MS = 30*60*1000;   // ไฟล์เกือบ 1 MB — เช็กถี่กว่านี้เน็ตโรงงานรับไม่ไหว
let lastUpdateCheck = 0;

async function checkAppUpdate(){
  // กันยิงรัวตอนคนสลับหน้าจอไปมา
  if(Date.now() - lastUpdateCheck < UPDATE_CHECK_MS) return;
  if(!APP_VERSION) return;
  if(location.protocol !== 'http:' && location.protocol !== 'https:') return;  // เปิดจากไฟล์ในเครื่อง = เช็กไม่ได้
  lastUpdateCheck = Date.now();
  try{
    const bust = (location.search ? location.search+'&' : '?') + '_v=' + Date.now();
    const res = await fetch(location.pathname + bust, { cache:'no-store' });
    if(!res.ok) return;
    const m = APP_VERSION_RE.exec(await res.text());
    if(m && m[1] && m[1] !== APP_VERSION) document.getElementById('updateBadge').hidden = false;
  }catch(e){
    // เน็ตโรงงานหลุดเป็นเรื่องปกติ — เช็กไม่ได้ก็เงียบไว้ ห้ามขึ้น error ขวางการคีย์ยอด
  }
}

document.getElementById('appVersion').textContent = APP_VERSION || 'ไม่ทราบ';
// ห้ามโหลดหน้าใหม่เอง — รอให้คนกดปุ่มเท่านั้น (ยอดที่คีย์ค้างในช่องถูกบันทึกตอนออกจากช่องอยู่แล้ว)
// ใส่ query กันไว้ไม่ให้เบราว์เซอร์หยิบไฟล์เก่าใน cache กลับมาให้อีก
document.getElementById('updateBadge').addEventListener('click', ()=>{
  location.replace(location.pathname + '?_v=' + Date.now());
});
document.getElementById('btnProcessWarnReload').addEventListener('click', ()=>{
  location.replace(location.pathname + '?_v=' + Date.now());
});
document.addEventListener('visibilitychange', ()=>{ if(!document.hidden) checkAppUpdate(); });
setInterval(checkAppUpdate, UPDATE_CHECK_MS);
checkAppUpdate();

/* ---------- Init ---------- */
document.getElementById('entryDate').value = todayISO();
document.getElementById('dayDate').value = todayISO();
document.getElementById('dnDate').value = todayISO();

// เครื่องใหม่เปิดผ่านลิงก์ตั้งค่า (#gsurl=...&gstoken=...) — ตั้งค่าและดึงข้อมูลให้อัตโนมัติ
// แล้วลบรหัสออกจากแถบที่อยู่ทันทีเพื่อไม่ให้ค้างอยู่ในประวัติเบราว์เซอร์
(function(){
  const hash = location.hash.slice(1);
  if(!hash) return;
  const params = new URLSearchParams(hash);
  const hUrl = params.get('gsurl');
  if(!hUrl) return;
  syncCfg.url = hUrl;
  syncCfg.token = params.get('gstoken') || '';
  saveSyncCfg();
  history.replaceState(null, '', location.pathname + location.search);
  gsConnectAndPull();
})();

document.getElementById('gsUrl').value = syncCfg.url;
document.getElementById('gsToken').value = syncCfg.token;
document.getElementById('gsAuto').checked = syncCfg.auto;
renderSyncBadge();
if(syncCfg.url && syncCfg.auto){ doSync(); }
syncIntervalId = setInterval(()=>{ if(syncCfg.url && syncCfg.auto) doSync(); }, 20000);
document.documentElement.dataset.scriptsRan = '1';   // อ่านไฟล์จบ · หลังจากนี้ TypeError ไม่ใช่เรื่องแคช (bootFailed)
openState();



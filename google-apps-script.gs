/**
 * ระบบติดตามแผนงาน Production — Google Apps Script backend
 * ใช้คู่กับไฟล์ production_plan_tracker.html
 *
 * วิธีติดตั้งดูใน คู่มือติดตั้ง_GoogleSheets.md (ในโฟลเดอร์เดียวกัน)
 * แก้ TOKEN ด้านล่างเป็นรหัสของคุณเองก่อนใช้งานจริง
 */

// ═══════════ ตั้งค่า ═══════════
const TOKEN = 'CHANGE-ME-1234';   // ⚠️ ต้องเปลี่ยน และต้องตรงกับที่กรอกในโปรแกรม

// Orders / Records ใช้ระบบ upsert รายแถวอิง id — ห้ามลบคอลัมน์ id กับ updatedAt
/* 🚨 **กฎ "คอลัมน์ใหม่ต่อท้ายเท่านั้น" — ฉบับหลักอยู่ที่นี่**
   `SYNC_COLS` ใน app.js ชี้มาที่นี่ (ไม่มีเนื้อซ้ำแล้ว)
   ⚠️ **แต่ยังมีเนื้ออยู่อีกสองที่โดยตั้งใจ และต้องตามไปแก้ด้วยทุกครั้ง**
      · CLAUDE.md — คนอ่านก่อนแตะโค้ด ต้องเจอกฎนี้โดยไม่ต้องเปิด .gs
      · หัว tests/node/sync-cols.test.js — อธิบายว่าทำไมด่านนั้นถึงมี
   (ผู้ตรวจ #136 รอบ 3 ทักว่าถ้อยคำนี้เคยกระจายอยู่ห้าที่แล้วมีสองที่ขัดกันเอง · รอบ 4 ทักว่า
    คำว่า "ที่เดียว" ที่เขียนไว้รอบก่อนยังไม่จริง เพราะยุบได้แค่สองที่ — บรรทัดนี้จึงบอกตรง ๆ ว่าเหลือสามที่)

   doPushRows เขียนแถวด้วย **ตำแหน่ง** (toRow ตามลำดับ cols)
   ส่วน sheetOf() เติมคอลัมน์ที่ชีตยังไม่มี **ต่อท้ายหัวตาราง** เสมอ
   ลำดับสองฝั่งจึงตรงกันได้ต่อเมื่อของใหม่ถูกเติมท้ายทั้งคู่ (เช่น batchId · override* อยู่หลัง voided)
   แทรกกลางรายการเมื่อไหร่ ชีตที่มีอยู่แล้วจะเขียนข้อมูลเหลื่อมคอลัมน์ **โดยไม่มี error**

   เกิดขึ้นจริงแล้ว: planSupport ถูกแทรกไว้กลางรายการตอนไปแก้ให้มันซิงค์ได้ (issue #17)
   ขณะที่ในชีต sheetOf() เติมมันต่อท้าย → เยื้องกัน **หนึ่งช่อง** แล้วกระทบต่อเนื่อง **ห้าคอลัมน์**
   ข้อมูล **441 จาก 918 ใบ** เพี้ยนเงียบ ๆ หลายเดือน (พบ 14 พ.ย. 2569)
   นับจากชีตจริงผ่าน pullRows ไม่ใช่จากสำเนาในเครื่อง — สำเนาในเครื่องตอนนั้นมี 876 ใบ (ขาด 42)
   จึงนับได้แค่ 398 เพี้ยน ส่วนในชีตเป็น 441

   ทั้งสองชุดแบ่งเป็นสามกลุ่ม ไม่ใช่สองกลุ่ม — เลขถึงจะลงตัว:
     สำเนาในเครื่อง 876 = เลื่อนชั้นเดียว 398 + เลื่อนสองชั้น 2 + ปกติ 476
     ชีตจริง        918 = เลื่อนชั้นเดียว 441 + เลื่อนสองชั้น 2 + ปกติ 475
   แยกกลุ่มด้วยว่าคำว่า active ไปโผล่ที่ช่องไหน — importedAt คือเลื่อนชั้นเดียว · updatedAt คือเลื่อนสองชั้น
   กลุ่มเลื่อนสองชั้นคือ 2 ใบที่กู้ importedAt ไม่ได้ เพราะวันนำเข้าตัวจริงถูกหมุนตกขอบไปแล้ว

   🚨 **ทำไมสำเนาในเครื่องถึงขาด — เป็นผลพ่วงของบั๊กตัวเดียวกันนี้เอง**
   ช่อง updatedAt ของแถวที่เลื่อน เก็บค่า importedAt (วันที่สร้างใบ) ไม่ใช่เวลาที่แก้ล่าสุด
   การ pull ส่งเฉพาะแถวที่ updatedAt >= since จึง **ไม่เคยส่งแถวพวกนั้นให้เครื่องที่ดึงไปทีหลัง**
   ทั้งที่หน้าจอขึ้น "ซิงค์แล้ว" ถูกต้อง เพราะการซิงค์สำเร็จจริง แค่ไม่มีอะไรถูกส่งมา
   ทางแก้เฉพาะหน้าคือกดปุ่ม "ดึงรายการทั้งหมดใหม่" ซึ่งล้าง since ทิ้งแล้วเอาชีตเป็นฝ่ายถูก

   ⚠️ **ตัวเลขสองชุดต่างกัน 42 ใบ แต่ช่อง "เพี้ยน" โตขึ้น 43** — เพราะมีใบที่ตอนนั้นยังปกติ
   แล้วถูก push ทับจนเลื่อนในภายหลัง · อ่านได้ว่า **ความเสียหายยังเดินอยู่** ไม่ได้หยุดรอใครแก้

   ⚠️ **ลำดับข้างล่างคือหัวตารางของชีต production ตัวจริง ไม่ใช่ลำดับที่อ่านแล้วสวย** ห้ามเรียงใหม่
      tests/node/sync-cols.test.js ตรึงไว้ ของใหม่ต่อท้ายได้อย่างเดียว
   ⚠️ **สเปรดชีตที่ถูกสร้างระหว่าง 30 ส.ค. 2026 ถึงก่อน deploy ฉบับนี้ จะมีหัวตารางแบบเก่า**
      (planSupport อยู่กลางรายการ) เพราะ sheetOf() ลอกจาก ORDER_COLS ณ ตอนนั้น
      หัวตารางของชีตใหม่มาจาก sheetOf(…, ORDER_COLS) ฝั่งนี้เท่านั้น และฝั่งนี้เพิ่งเริ่มส่ง
      planSupport เมื่อ 30 ส.ค. 2026 (ดูหมายเหตุของ ROW_TABLES ข้างล่าง)
      ⚠️ บรรทัดนี้เคยเขียนผิดมาแล้วสองรอบคนละทิศ — "2 ก.ย." (วันที่ไฟล์นี้เข้า repo) แล้วแก้เป็น
      "14 ส.ค." (วันที่ฝั่งไคลเอนต์แทรก planSupport กลางรายการ ซึ่งตอนนั้น .gs ยังไม่อยู่ใน repo ด้วยซ้ำ)
      ชีตที่สร้าง 14–30 ส.ค. ได้หัวตารางที่ **ไม่มี planSupport เลย** แล้วถูกต่อท้ายทีหลัง = ลำดับใหม่ซึ่งถูกอยู่แล้ว
      บทเรียน: วันที่ของฝั่งไคลเอนต์กับฝั่งเซิร์ฟเวอร์ไม่ใช่วันเดียวกัน (ผู้ตรวจ #136 รอบ 17)
      ถ้ามีชีตที่สอง (ชีตทดลอง/สำรอง) ในช่วงนั้น ต้องแก้หัวตารางให้ตรงกันก่อนใช้ ไม่งั้นเพี้ยนกลับทาง
      ชีตที่สร้าง **หลัง** deploy ฉบับนี้ได้ลำดับใหม่ซึ่งถูกแล้ว ไม่ต้องทำอะไร
      (ผู้ตรวจ #136 รอบ 3 ทักฉาก · รอบ 4 ทักว่าฉบับแรกขาดขอบบน) */
const ORDER_COLS  = ['id','week','poNo','pn','subName','osc','pc','orderQty','orderDate',
  'planWinding','planAssembly','planInspection','status','importedAt','updatedAt',
  'planSupport','voided'];
// noteBy fixNote fixBy = ชื่อผู้กรอกเหตุผล · วิธีแก้ของวันนั้น · ชื่อผู้ลงวิธีแก้ (13 ธ.ค. 2569 · ต่อท้ายเท่านั้น)
const RECORD_COLS = ['id','date','orderId','process','qty','note','deviceName','createdAt','updatedAt','voided','batchId',
  'noteBy','fixNote','fixBy'];

// ใบส่งสินค้า FM-ST-07 — หนึ่งแถว = หนึ่งบรรทัดบนใบ ไม่ใช่หนึ่งใบ
// ไม่มีคอลัมน์ qty เพราะมันคือ perBox*boxes+remainder อยู่แล้ว เก็บสองที่เมื่อไหร่ก็ไม่ตรงกันเมื่อนั้น
// orderId ว่างได้ — ในใบจริงมีบรรทัด RETURN/REWORK ที่ไม่มี PO แต่มี P/N
const DELIVERY_COLS = ['id','date','unit','orderId','pn','perBox','boxes','remainder','remark','billNo',
  'deviceName','createdAt','updatedAt','voided'];

// ยอดค้างส่งที่ Delta บันทึกไว้ อ่านมาจากไฟล์ Call In รายสัปดาห์
// หนึ่งแถว = หนึ่งใบสั่ง ต่อหนึ่งงวด — เก็บทุกงวด ไม่ทับของเก่า เพื่อให้ย้อนตรวจได้ตอน Delta ถาม
// override* = ตัวแก้มือเมื่อ Delta ทำ Wip bal. ผิด (เจ้าของสั่ง 15 ก.ย. 2026) — อยู่บนแถวของงวดนั้น
//   จึงหมดอายุเองเมื่อนำเข้าไฟล์งวดใหม่ · wip เดิมจากไฟล์ไม่ถูกทับ · บังคับชื่อผู้แก้กับเหตุผลที่ฝั่งแอป
//   ⚠️ ต่อท้ายหลัง voided — ชีตที่มีอยู่แล้วถูกเติมหัวคอลัมน์ต่อท้าย ต้องเรียงตรงกัน (ดูคอมเมนต์ข้างบน)
const DELTAWIP_COLS = ['id','orderId','week','wip','fileName',
  'deviceName','createdAt','updatedAt','voided',
  'wipOverride','overrideNote','overrideBy','overrideAt'];

// log การออกใบส่งสินค้า — หนึ่งแถว = หนึ่งครั้งที่กดออกใบสำเร็จ (เจ้าของสั่ง 10 ต.ค. 2026)
// ตอบคำถามว่า "ใบของหน่วยนี้วันนี้ออกไปแล้วหรือยัง" ซึ่งดูจากตาราง DeliveryNotes ไม่ได้
// เพราะที่นั่นบอกแค่ว่ามีคนคีย์ยอดบรรจุไว้ ไม่ได้บอกว่ากดออกใบแล้ว
//   no    เลขที่ใบส่งของ คิดจากหน่วย+วัน จึง "ซ้ำได้" เมื่อออกใบเดิมซ้ำ — กุญแจของแถวคือ id
//   qty   ยอดรวมทั้งใบ ณ ตอนกดออก · groups/lines จำนวนกลุ่ม P/N และบรรทัดบนกระดาษ
const DELIVERYLOG_COLS = ['id','no','date','unit','week','groups','lines','qty',
  'deviceName','createdAt','updatedAt','voided'];

// ชื่อผู้ตรวจรายวัน (13 ธ.ค. 2569 · แท็บสถานะการผลิตรายขั้น) — หนึ่งแถว = หนึ่งกล่อง (ใบ+ขั้น+วัน)
//   id      `${orderId}|${process}|${date}` คิดจากกุญแจ ไม่สุ่ม → สองเครื่องลงกล่องเดียวกันได้แถวเดียว ที่ส่งถึงทีหลังชนะ
//   qtyAt   ยอดของกล่องตอนตรวจ "เป็นข้อความเสมอ" (QUOTE) แอปเทียบกับยอดตอนนี้เพื่อขึ้น "ต้องตรวจใหม่"
//   checkedAt เวลาที่กดบันทึก (timestamp) · deviceName เครื่องที่ลงล่าสุด (ทับทุกครั้ง)
//   voided  แอปเขียน false เสมอ (ไม่มีปุ่มลบ) — มีไว้ให้ยกเลิกชื่อได้วันหน้าโดยไม่ต้อง redeploy
// ⚠️ เติมคอลัมน์ให้ตารางนี้วันหน้า ต้องเติม KEEP_IF_ABSENT พร้อมกัน (เครื่องรุ่นเก่าจะล้างช่องใหม่ · แบบ DeltaWip)
const DAYCHECK_COLS = ['id','orderId','process','date','checker','qtyAt','checkedAt',
  'deviceName','createdAt','updatedAt','voided'];

// คอลัมน์ที่ doPushRows ต้องคงค่าเดิมไว้ ถ้าแถวที่ส่งมาไม่มีช่องนั้นเลย (undefined)
// ⚠️ เครื่องที่ยังใช้แอปรุ่นเก่าไม่รู้จักคอลัมน์ตัวแก้มือ cleanForPush ของมันจึงไม่ส่งช่องพวกนี้
//    ถ้าไม่กันไว้ toRow จะเขียนค่าว่างทับ — ยอดที่หัวหน้าแก้มือไว้หายเงียบ ๆ ทุกครั้งที่เครื่องนั้นซิงค์แถวนั้น
//    แอปรุ่นใหม่ที่ตั้งใจยกเลิกการแก้ต้องส่งค่าว่าง ('' หรือ null) มาตรง ๆ ไม่ใช่ละช่องไว้
// ⚠️ Records: สามช่องของหน้าต่างเหตุผล (13 ธ.ค. 2569) — แอปรุ่นก่อนไม่รู้จัก ถ้าไม่กันไว้วิธีแก้หายเงียบ
//    ทุกครั้งที่เครื่องนั้นคีย์ยอดแถวเดียวกัน · ไม่ใส่ note เพราะแอปทุกรุ่นส่งมันมาเสมอ
var KEEP_IF_ABSENT = { DeltaWip: ['wipOverride', 'overrideNote', 'overrideBy', 'overrideAt'],
                       Records: ['noteBy', 'fixNote', 'fixBy'] };

// ⚠️ เพิ่มตารางใหม่ ต้องเติมให้ครบทั้งสี่ที่ในไฟล์นี้ + setupSheets()
//    ตกหล่นที่ไหนที่หนึ่งจะไม่มี error แต่ข้อมูลคอลัมน์นั้นจะหายเงียบ ๆ ทุกครั้งที่ซิงค์
//    (planSupport เคยตกหล่นแบบนี้มาตั้งแต่ issue #17 จนถึง 30 ส.ค. 2026)
var ROW_TABLES = { Orders: ORDER_COLS, Records: RECORD_COLS, DeliveryNotes: DELIVERY_COLS,
                   DeltaWip: DELTAWIP_COLS, DeliveryLog: DELIVERYLOG_COLS, DayChecks: DAYCHECK_COLS };

// คอลัมน์ที่เก็บ "วันปฏิทินล้วน" (YYYY-MM-DD) — Sheets ชอบแปลงสตริงพวกนี้เป็นเซลล์ชนิดวันที่ให้เอง
// ถ้าไม่กันไว้ พออ่านกลับด้วย getValues() จะได้ Date object แทนสตริง ทำให้ client คำนวณ deadline พัง
var DATE_ONLY_COLS = {
  Orders: ['orderDate', 'planWinding', 'planAssembly', 'planSupport', 'planInspection'],
  Records: ['date'],
  DeliveryNotes: ['date'],
  DeliveryLog: ['date'],
  DayChecks: ['date']
};
// เผื่อ Sheets แปลง timestamp เต็ม (เช่น updatedAt) เป็นเซลล์ชนิดวันที่-เวลาด้วยเช่นกัน — ต่างจาก
// DATE_ONLY_COLS ตรงที่แปลงกลับด้วย toISOString() (คง เวลา+โซน ไว้) ไม่ใช่ 'yyyy-MM-dd'
var TIMESTAMP_COLS = {
  Orders: ['importedAt', 'updatedAt'],
  Records: ['createdAt', 'updatedAt'],
  DeliveryNotes: ['createdAt', 'updatedAt'],
  DeltaWip: ['createdAt', 'updatedAt', 'overrideAt'],
  DeliveryLog: ['createdAt', 'updatedAt'],
  DayChecks: ['createdAt', 'updatedAt', 'checkedAt']
};

// คอลัมน์ที่ต้องคงเป็น "ข้อความ" ทั้งที่ไม่ใช่วันที่ — Sheets แปลงสตริงที่เป็นตัวเลขล้วนเป็นตัวเลขเอง
// แล้ว "เลขศูนย์นำหน้าหายถาวร" โดยไม่มี error · ผู้ตรวจ #102 ยืนยันด้วยการรัน:
//   push no:'0261010' → pull ได้ number 261010
// no คือเลขที่ใบส่งของที่ไปถึงลูกค้า จึงห้ามให้เพี้ยนไม่ว่ารูปแบบเลขจะเปลี่ยนไปเป็นแบบไหนในอนาคต
// ⚠️ ต้องกันที่นี่ตั้งแต่ใบวางท่อ เพราะแก้ทีหลัง = redeploy ทุกเครื่องอีกรอบ
var TEXT_COLS = { DeliveryLog: ['no', 'week'] };

/* คอลัมน์ที่ต้องเติม ' (อัญประกาศเดี่ยว) นำหน้าทุกค่าที่เป็นข้อความไม่ว่าง ตอนเขียนลงชีต (toRow)
 * เพิ่มเมื่อ 11 ธ.ค. 2569 — ช่องเหตุผลของหน้าคีย์ยอดเปลี่ยนเป็นพิมพ์เองได้ทุกตัวอักษร
 * ชีตเห็น ' นำหน้าเป็นตัวบอกว่า "นี่คือข้อความ" แล้วไม่เก็บ ' ไว้ในค่า → getValues() คืนข้อความเดิมตรงตัว
 * ฝั่งอ่าน (doPullRows · readObjects) จึงไม่ต้องตัดอะไรออก
 *
 * 🚨 ตั้งรูปแบบ '@' แบบ TEXT_COLS อย่างเดียว "ไม่พอ" — ลองกับชีตจริงแล้ว (สเปรดชีตชั่วคราว ·
 *    setValues แล้ว getValues/getFormulas · 15 ค่า) เขียนค่าตรง ๆ ลงคอลัมน์ '@' เพี้ยน 4 ค่า:
 *      '=1+1' ได้ 2 (กลายเป็นสูตร) · '=A1' ได้ค่าของช่อง A1 · '=SUM(1,2)' ได้ 3
 *      "'ขึ้นต้นอัญประกาศ" ได้ 'ขึ้นต้นอัญประกาศ' (อัญประกาศตัวแรกหาย)
 *    เติม ' นำหน้าแล้ว ตรงทุกค่าทั้งในคอลัมน์ '@' และคอลัมน์ปกติ (อ่านกลับเป็น string ไม่มี ' เกิน)
 *    ค่าที่ลองครบชุด: =1+1 · =A1 · =SUM(1,2) · +66 · -ขาด 5 ชิ้น · @ไลน์2 · 'ขึ้นต้นอัญประกาศ ·
 *    0123 · 1234 · 1,234 · 12% · 12/11 · 2026-12-11 · TRUE · ข้อความไทยปกติ
 *    สูตรที่หลุดเข้าไปอันตรายสองชั้น: ข้อความที่คนพิมพ์หายเงียบ ๆ และผลของสูตรไหลลงทุกเครื่องตอนซิงค์
 * ⚠️ ค่าว่างเขียนเป็น '' ตามเดิม ห้ามเติม ' ให้ — ไม่ได้ลองกับชีตจริงว่า ' เปล่า ๆ อ่านกลับเป็นอะไร
 * ⚠️ เติมเฉพาะค่าชนิด string · ตัวเลข/boolean ที่ส่งมาเขียนตามเดิม (แอปส่ง note เป็นข้อความเสมอ)
 * ⚠️ ไม่ได้ใส่ note ใน TEXT_COLS ด้วย เพราะ ' อย่างเดียวพอแล้วตามผลทดลอง และไม่ต้องเสีย setNumberFormat ทุก push
 * ⚠️ ค่าเก่าที่อยู่ในชีตแล้วไม่ถูกแตะ — มีผลเฉพาะแถวที่ถูก push หลัง deploy */
var QUOTE_COLS = { Records: ['note', 'noteBy', 'fixNote', 'fixBy'],   // ชื่อกับวิธีแก้ก็พิมพ์เองทุกตัวอักษร
                   DayChecks: ['checker', 'qtyAt'] };   // ชื่อผู้ตรวจ · ยอดตอนตรวจ ('1,250' ห้ามกลายเป็น 1250)

// ═══════════ จุดเข้า ═══════════
function doGet(e)  { return handle(e, {}); }
function doPost(e) {
  var body = {};
  try { body = JSON.parse(e.postData.contents); } catch (err) {}
  return handle(e, body);
}

function handle(e, body) {
  var p = e && e.parameter ? e.parameter : {};
  var action = body.action || p.action || 'ping';
  var token  = body.token  || p.token  || '';

  if (token !== TOKEN) return json({ ok: false, error: 'token ไม่ถูกต้อง' });

  try {
    switch (action) {
      case 'ping':        return json(doPing());
      case 'pullRows':    return json(doPullRows(body.table || p.table, body.since || p.since || ''));
      case 'pushRows':    return json(doPushRows(body.table, body.rows || [], body.device || ''));
      case 'pullSettings':return json(doPullSettings());
      case 'pushSettings':return json(doPushSettings(body));
      case 'clearTable':  return json(doClearTable(body.table, body.confirm));
      default:            return json({ ok: false, error: 'ไม่รู้จักคำสั่ง: ' + action });
    }
  } catch (err) {
    return json({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

// ═══════════ ตัวช่วยจัดการชีต ═══════════
function ss() { return SpreadsheetApp.getActiveSpreadsheet(); }

function sheetOf(name, cols) {
  var s = ss().getSheetByName(name);
  if (!s) {
    s = ss().insertSheet(name);
    s.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold');
    s.setFrozenRows(1);
    return s;
  }
  var w = Math.max(1, s.getLastColumn());
  var head = s.getRange(1, 1, 1, w).getValues()[0].map(String);
  var missing = cols.filter(function (c) { return head.indexOf(c) < 0; });
  if (missing.length) {
    var start = head.filter(String).length + 1;
    s.getRange(1, start, 1, missing.length).setValues([missing]).setFontWeight('bold');
    s.setFrozenRows(1);
  }
  return s;
}

function readObjects(sheet) {
  var last = sheet.getLastRow();
  if (last < 2) return [];
  var w = sheet.getLastColumn();
  var vals = sheet.getRange(1, 1, last, w).getValues();
  var head = vals[0].map(String);
  var out = [];
  for (var i = 1; i < vals.length; i++) {
    var o = {}, empty = true;
    for (var c = 0; c < head.length; c++) {
      var v = vals[i][c];
      if (v !== '' && v !== null) empty = false;
      o[head[c]] = v;
    }
    if (!empty) { o._row = i + 1; out.push(o); }
  }
  return out;
}

/* สร้างแถวสำหรับเขียนลงชีต — เรียงตาม **หัวตารางจริง** (head) ไม่ใช่ตามลำดับของ cols
 *   head = แถวหัวตารางของชีต · cols = รายชื่อคอลัมน์ที่โปรแกรมนี้รู้จัก
 *   base = ค่าเดิมของแถวนั้น (null = แถวใหม่) ใช้คงค่าคอลัมน์ที่ไม่ใช่ของเราไว้
 *
 * 🚨 เดิมฟังก์ชันนี้เรียงตาม cols แล้วเขียนทับคอลัมน์ที่ 1..cols.length — ถูกเฉพาะตอนสองลำดับตรงกัน
 *    พอ planSupport ถูกแทรกกลางรายการ ค่าทุกช่องตั้งแต่จุดนั้นก็เลื่อนไปหนึ่งคอลัมน์ **เงียบ ๆ**
 *    ข้อมูล 441 จาก 918 ใบเพี้ยนอยู่หลายเดือน (14 พ.ย. 2569) · แมปด้วยชื่อแล้วถูกกับชีตทุกแบบ
 * ⚠️ ฟิลด์ที่แถวไม่ได้ส่งมาเขียนเป็นค่าว่างเหมือนเดิม (นั่นคือเหตุผลที่ KEEP_IF_ABSENT มีอยู่)
 *    เปลี่ยนเฉพาะ "ลงคอลัมน์ไหน" ไม่ได้เปลี่ยน "เขียนค่าอะไร"
 * quote = รายชื่อคอลัมน์ที่ต้องเติม ' นำหน้าข้อความไม่ว่าง (QUOTE_COLS ของตารางนั้น · ดูเหตุผลที่นั่น) */
function toRow(obj, head, cols, base, quote) {
  return head.map(function (name, i) {
    if (!name || cols.indexOf(name) < 0) return base ? base[i] : '';   // ไม่ใช่คอลัมน์ของเรา
    var v = obj[name];
    if (v === undefined || v === null) return '';
    if (quote && quote.indexOf(name) >= 0 && typeof v === 'string' && v !== '') return "'" + v;
    return v;
  });
}

function nowIso() { return new Date().toISOString(); }

/** เซลล์ในคอลัมน์วันที่อาจถูก Sheets แปลงเป็น Date object เองแม้เราจะส่งสตริงไป — ถ้าเจอ Date
 *  ให้แปลงกลับเป็น 'yyyy-MM-dd' ด้วยโซนเวลาของสเปรดชีต (ไม่ใช้ toISOString ตรง ๆ เพราะนั่นเป็น UTC
 *  จะทำให้วันคลาดไป 1 วันสำหรับโซนเวลาไทย) ค่าที่เป็นสตริงอยู่แล้วปล่อยผ่านตามเดิม */
function fixDateOnlyCols(row, cols) {
  var tz = ss().getSpreadsheetTimeZone();
  for (var i = 0; i < cols.length; i++) {
    var v = row[cols[i]];
    if (v instanceof Date) row[cols[i]] = Utilities.formatDate(v, tz, 'yyyy-MM-dd');
  }
}

/** เหมือน fixDateOnlyCols แต่สำหรับคอลัมน์ timestamp เต็ม — คงเวลาไว้ด้วย toISOString() */
function fixTimestampCols(row, cols) {
  for (var i = 0; i < cols.length; i++) {
    var v = row[cols[i]];
    if (v instanceof Date) row[cols[i]] = v.toISOString();
  }
}

/** ตั้ง number format ของคอลัมน์ที่ต้องเป็นข้อความ ('@') ก่อนเขียน
 *  กัน Sheets ตีความสตริงวันที่เป็นเซลล์ชนิดวันที่ และตีความสตริงตัวเลขล้วนเป็นตัวเลข (ดู TEXT_COLS)
 *  ตอน setValues() — ครอบคลุมถึงแถวที่กำลังจะเพิ่มใหม่ด้วย (+buffer กันคลาด) */
function ensureTextFormat(sheet, head, textFieldNames, incomingRowCount) {
  if (!textFieldNames.length) return;
  var rowSpan = Math.max(sheet.getLastRow(), 1) + incomingRowCount + 5;
  textFieldNames.forEach(function (name) {
    var idx = head.indexOf(name) + 1;
    if (idx > 0) sheet.getRange(2, idx, rowSpan, 1).setNumberFormat('@');
  });
}

/** แถวหัวตารางจริงของชีต — **ทุกอย่างที่เขียนลงชีตต้องอ้างตำแหน่งจากตัวนี้ ไม่ใช่จาก cols**
 *  เรียกหลัง sheetOf() เสมอ จึงมั่นใจได้ว่าทุกชื่อใน cols มีอยู่ในหัวตารางแล้ว
 *  (ดูเหตุผลเต็มที่บล็อกของ ORDER_COLS — ลำดับใน cols กับในชีตไม่ตรงกันเคยทำข้อมูลเพี้ยน 441 ใบ) */
function headOf(sheet, cols) {
  var w = Math.max(sheet.getLastColumn(), cols.length, 1);
  return sheet.getRange(1, 1, 1, w).getValues()[0].map(String);
}

function meta(key, value) {
  var s = sheetOf('Meta', ['key', 'value']);
  var rows = readObjects(s);
  var hit = null;
  for (var i = 0; i < rows.length; i++) if (String(rows[i].key) === key) hit = rows[i];
  if (value === undefined) return hit ? String(hit.value) : '';
  if (hit) s.getRange(hit._row, 2).setValue(value);
  else s.appendRow([key, value]);
  return value;
}

// ═══════════ คำสั่ง ═══════════
function doPing() {
  var o = sheetOf('Orders', ORDER_COLS);
  var r = sheetOf('Records', RECORD_COLS);
  return {
    ok: true,
    serverTime: nowIso(),
    orderCount: Math.max(0, o.getLastRow() - 1),
    recordCount: Math.max(0, r.getLastRow() - 1),
    spreadsheet: ss().getName()
  };
}

/** ดึงรายการที่เปลี่ยนแปลงหลังเวลา since (ISO string) — ใช้ได้ทั้ง Orders และ Records */
/** ⚠️ ประทับ serverTime "ก่อน" อ่านชีตเสมอ ห้ามย้ายไปไว้ตอนท้าย
 *
 *    doPushRows ประทับ stamp ตอนเริ่ม แล้วเขียนทีละแถวซึ่งกินเวลาหลายวินาที
 *    ถ้า pull ประทับเวลาตอนอ่านเสร็จ จะได้เวลาที่ใหม่กว่าแถวที่ push ยังเขียนไม่ถึง
 *    เครื่องที่ดึงเอาเวลานั้นไปเก็บเป็น lastPull รอบหน้า แล้วแถวที่เหลือของ push ก้อนนั้น
 *    จะเก่ากว่า since ตลอดไป = เครื่องนั้นไม่ได้รับแถวพวกนั้นอีกเลย
 *    ทางกู้ทางเดียวคือปุ่ม "ดึงรายการทั้งหมดใหม่" ซึ่งไม่มีอะไรบอกให้กด
 *
 * ⚠️ เทียบแบบ ">=" ไม่ใช่ ">" — แถวที่ประทับเวลาชนกับ serverTime ของรอบก่อนพอดี
 *    ถ้าใช้ ">" จะไม่ถูกส่งอีกเลยตลอดกาล
 *    ส่งซ้ำเสียแค่แบนด์วิดท์ ฝั่งแอปรวมข้อมูลซ้ำได้อยู่แล้ว (mergeRowsInto เทียบ updatedAt)
 *    แต่ส่งขาดคือข้อมูลหาย — สองอย่างนี้ราคาไม่เท่ากัน
 *
 * ⚠️ จับ lock ตัวเดียวกับ push ไม่งั้นยังอ่านชีตที่ push เขียนไปได้ครึ่งเดียวอยู่ดี */
function doPullRows(table, since) {
  var cols = ROW_TABLES[table];
  if (!cols) return { ok: false, error: 'ไม่รู้จักตาราง: ' + table };

  var stamp = nowIso();
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return { ok: false, error: 'ระบบกำลังถูกใช้งาน ลองใหม่อีกครั้ง' };
  var rows;
  try {
    rows = readObjects(sheetOf(table, cols));
  } finally {
    lock.releaseLock();
  }
  var out = [];
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    // แก้ updatedAt ก่อนเทียบ since เสมอ (แม้แถวนี้จะไม่ถูกส่งออกไปก็ตาม) เพราะถ้า Sheets แปลงเป็น
    // Date object แล้วปล่อยผ่าน String(Date) จะได้รูปแบบอ่านง่ายที่ไม่ใช่ ISO เทียบกับ since ไม่ได้
    fixTimestampCols(r, TIMESTAMP_COLS[table] || []);
    if (!since || String(r.updatedAt || '') >= since) {
      delete r._row;
      fixDateOnlyCols(r, DATE_ONLY_COLS[table] || []);
      if (table === 'Orders') r.orderQty = Number(r.orderQty) || 0;
      if (table === 'Records') r.qty = Number(r.qty) || 0;
      // ⚠️ ทุกตารางที่มีคอลัมน์ voided ต้องส่งกลับเป็น boolean — เดิมทำเฉพาะ Records
      //    ถ้าเซลล์กลายเป็นข้อความ 'FALSE' (คนแก้ชีตมือ หรือ format เพี้ยน) ฝั่งแอปจะอ่านเป็น truthy
      //    แล้วทุกแถวของตารางนั้นกลายเป็นยกเลิกในทุกเครื่องหลังซิงค์ = จอว่าง (CTO เจอตอนประเมิน 7 ก.ย. 2026)
      if (cols.indexOf('voided') >= 0) r.voided = String(r.voided).toUpperCase() === 'TRUE';
      out.push(r);
    }
  }
  return { ok: true, serverTime: stamp, rows: out };
}

/** เพิ่มหรืออัปเดตรายการ — อิง id เป็นหลัก ใครแก้ทีหลังชนะ (ตัดสินที่ฝั่ง client ก่อนส่งมาแล้ว) */
function doPushRows(table, rows, device) {
  var cols = ROW_TABLES[table];
  if (!cols) return { ok: false, error: 'ไม่รู้จักตาราง: ' + table };
  if (!rows.length) return { ok: true, serverTime: nowIso(), saved: 0 };

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return { ok: false, error: 'ระบบกำลังถูกใช้งาน ลองใหม่อีกครั้ง' };
  try {
    var sheet = sheetOf(table, cols);
    var head = headOf(sheet, cols);   // ตำแหน่งจริงของทุกคอลัมน์ — ห้ามใช้ลำดับของ cols แทน
    // บังคับคอลัมน์วันที่ให้เป็น format ข้อความก่อนเขียน กัน Sheets แปลงเป็นเซลล์ชนิดวันที่เอง
    // (ครอบคลุมแถวที่มีอยู่ + จำนวนแถวที่กำลังจะเขียนเผื่อไว้ ไม่ต้องกวาดทั้งคอลัมน์ทุกครั้ง)
    ensureTextFormat(sheet, head, (DATE_ONLY_COLS[table] || []).concat(TEXT_COLS[table] || []), rows.length);
    var last = sheet.getLastRow();
    var index = {};
    if (last >= 2) {
      var ids = sheet.getRange(2, 1, last - 1, 1).getValues();
      for (var i = 0; i < ids.length; i++) index[String(ids[i][0])] = i + 2;
    }
    var stamp = nowIso();
    var appends = [];
    // คอลัมน์ที่ต้องคงค่าเดิมเมื่อแถวที่ส่งมา "ไม่มีช่องนั้นเลย" — อ่านของเดิมครั้งเดียวทั้งตาราง ไม่อ่านทีละแถว
    var keep = KEEP_IF_ABSENT[table] || [];
    var quote = QUOTE_COLS[table] || [];   // ข้อความที่คนพิมพ์เอง — เติม ' กันชีตแปลงเป็นสูตร/ตัวเลข
    /* 🚨 คอลัมน์ในหัวตารางที่ไม่ใช่ของเรา (คนเติมมือ / ช่องไม่มีชื่อ) ต้องคงค่าเดิมไว้
       ปกติไม่มีเลย จึงไม่ต้องอ่านทั้งตาราง — อ่านเฉพาะตอนมีจริงเท่านั้น */
    var alien = head.some(function (h, i) { return i < head.length && (!h || cols.indexOf(h) < 0); });
    var existing = (alien && last >= 2) ? sheet.getRange(2, 1, last - 1, head.length).getValues() : [];
    /* ⏱ keep อ่านเฉพาะคอลัมน์ที่ต้องใช้ ไม่อ่านทั้งตาราง (13 ธ.ค. 2569 · Tess #154: Records 15,000 แถว
       อ่านทั้งแผ่นทุก push ในล็อก) · Records ต้องอ่าน note ด้วยเพื่อกฎล้างชื่อข้างล่าง */
    var old = {};
    if (!alien && keep.length && last >= 2) {
      keep.concat(table === 'Records' ? ['note'] : []).forEach(function (c) {
        var ci = head.indexOf(c);
        if (ci >= 0) old[c] = sheet.getRange(2, ci + 1, last - 1, 1).getValues();
      });
    }
    function oldOf(at, c) {
      if (existing.length) { var ci = head.indexOf(c); return ci >= 0 ? existing[at - 2][ci] : undefined; }
      return old[c] ? old[c][at - 2][0] : undefined;
    }
    for (var k = 0; k < rows.length; k++) {
      var r = rows[k];
      if (!r.id) continue;
      r.updatedAt = stamp;
      var atRow = index[String(r.id)];
      /* Records: แถวที่ไม่ส่ง noteBy มา (แอปรุ่นก่อน) แต่เปลี่ยน note → ล้างชื่อเดิม ไม่คงไว้ด้วย keep
         ไม่งั้นเหตุผลที่คนอื่นเลือกจากหน้ารุ่นเก่าจะขึ้นว่า "บันทึกไว้โดย" คนที่ไม่ได้เขียนมัน */
      if (atRow && table === 'Records' && r.noteBy === undefined) {
        var on = oldOf(atRow, 'note');
        if (on !== undefined && String(r.note == null ? '' : r.note) !== String(on)) r.noteBy = '';
      }
      if (atRow && keep.length) {
        for (var q = 0; q < keep.length; q++) {
          var ov = oldOf(atRow, keep[q]);
          if (r[keep[q]] === undefined && ov !== undefined) r[keep[q]] = ov;
        }
      }
      if (table === 'Records') {
        if (!r.deviceName) r.deviceName = device || '';
        r.voided = r.voided ? 'TRUE' : 'FALSE';
      }
      var at = index[String(r.id)];
      var base = (at && existing.length) ? existing[at - 2] : null;
      if (at) sheet.getRange(at, 1, 1, head.length).setValues([toRow(r, head, cols, base, quote)]);
      else appends.push(toRow(r, head, cols, null, quote));
    }
    if (appends.length) {
      sheet.getRange(sheet.getLastRow() + 1, 1, appends.length, head.length).setValues(appends);
    }
    SpreadsheetApp.flush();
    return { ok: true, serverTime: stamp, saved: rows.length, added: appends.length };
  } finally {
    lock.releaseLock();
  }
}

/**
 * ล้างข้อมูลในชีต (เหลือแถวหัวตาราง)
 * ต้องส่ง confirm มาให้ตรงกับชื่อตาราง เพื่อกันเรียกพลาด
 */
function doClearTable(table, confirm) {
  var cols = ROW_TABLES[table];
  if (!cols) return { ok: false, error: 'ล้างตารางนี้ไม่ได้: ' + table };
  if (confirm !== table) return { ok: false, error: 'confirm ไม่ตรงกับชื่อตาราง' };

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return { ok: false, error: 'ระบบกำลังถูกใช้งาน ลองใหม่อีกครั้ง' };
  try {
    var sheet = sheetOf(table, cols);
    var last = sheet.getLastRow();
    var removed = Math.max(0, last - 1);
    if (removed > 0) sheet.deleteRows(2, removed);
    SpreadsheetApp.flush();
    return { ok: true, serverTime: nowIso(), table: table, removed: removed };
  } finally {
    lock.releaseLock();
  }
}

// ═══════════ ตั้งค่ากลางที่ต้องเหมือนกันทุกเครื่อง ═══════════
/* deadlineOffsets  วันกำหนดส่งของแต่ละขั้น
 * processes        รายการขั้นการผลิต — เจ้าของสั่ง 12 ก.ย. 2026 ให้เพิ่มขั้นได้จากในโปรแกรม
 * processAdmin     ข้อมูลรหัสหัวหน้าของหน้าจัดการขั้น · เซิร์ฟเวอร์เก็บอย่างเดียว ด่านตรวจรหัสอยู่ฝั่งหน้าจอ
 *
 * ⚠️ เครื่องรุ่นเก่าอ่านแค่ deadlineOffsets กับ setupVersion — ห้ามเปลี่ยนชื่อหรือรูปของสอง key นั้น */

/* ห้าขั้นที่มีมาตั้งแต่แรก — ยอดที่คีย์ไว้ทั้งหมดผูกกับ id พวกนี้อยู่แล้ว ต้องอยู่ในรายการเสมอ */
var BASE_PROCESS_IDS = ['winding', 'assembly', 'support', 'inspection', 'shipping'];
/* สองขั้นท้ายสุดล็อกไว้ — หน้า FG (inspection − shipping) ใบส่งของ Call In ในแอปผูกกับ id นี้ตรง ๆ */
var LOCKED_TAIL_IDS = ['inspection', 'shipping'];

/** ตรวจรายการขั้นก่อนเก็บ — คืนข้อความผิดพลาดภาษาไทย หรือ '' ถ้าผ่าน
 *
 *  ⚠️ ด่านนี้ต้องอยู่ฝั่งเซิร์ฟเวอร์ ไม่ใช่แค่ในหน้าจัดการขั้น
 *     เครื่องที่เปิดหน้าค้างไว้ก่อนมีคนเพิ่มขั้น จะส่งรายการเก่าที่ไม่มีขั้นใหม่ขึ้นมาทับได้
 *     ถ้าไม่กันที่นี่ ขั้นใหม่จะหายจากทุกเครื่อง แล้วยอดของขั้นนั้นไม่ถูกนับอีกเลยโดยไม่มีใครรู้
 *  ⚠️ ลบขั้นไม่ได้ทุกกรณี ให้ซ่อนแทน · ขั้นที่ลบแล้วยอดเก่าจะหลุดจากทุกผลรวมเงียบ ๆ */
function processListError(list, stored) {
  if (!Array.isArray(list) || !list.length) return 'รายการขั้นต้องเป็นรายการที่ไม่ว่าง';
  var seen = {};
  for (var i = 0; i < list.length; i++) {
    var p = list[i];
    if (!p || typeof p.id !== 'string' || !/^[a-z][a-z0-9_]{1,23}$/.test(p.id)) {
      return 'รหัสขั้นไม่ถูกต้อง (ใช้ a-z ตัวเลข _ ยาว 2-24 ตัว): ' + (p && p.id);
    }
    if (seen[p.id]) return 'รหัสขั้นซ้ำ: ' + p.id;
    seen[p.id] = true;
    if (typeof p.label !== 'string' || !p.label.trim() || p.label.length > 40) {
      return 'ชื่อขั้นต้องไม่ว่างและยาวไม่เกิน 40 ตัวอักษร: ' + p.id;
    }
  }
  var ids = list.map(function (p) { return p.id; });
  if (ids.slice(-LOCKED_TAIL_IDS.length).join(',') !== LOCKED_TAIL_IDS.join(',')) {
    return 'Inspection กับ ส่งของ ต้องอยู่ท้ายสุดตามลำดับนี้เสมอ';
  }
  var must = BASE_PROCESS_IDS.concat((Array.isArray(stored) ? stored : []).map(function (p) { return p && p.id; }));
  for (var j = 0; j < must.length; j++) {
    if (must[j] && ids.indexOf(must[j]) < 0) return 'ลบขั้นไม่ได้ ซ่อนได้อย่างเดียว: ' + must[j];
  }
  return '';
}

/** ค่าใน Meta ที่เก็บเป็น JSON — อ่านไม่ออกถือว่ายังไม่มี ไม่ throw */
function metaJson(key) {
  var raw = meta(key);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch (e) { return null; }
}

function doPullSettings() {
  return { ok: true, setupVersion: meta('setupVersion'), deadlineOffsets: metaJson('deadlineOffsets'),
           processes: metaJson('processes'), processAdmin: metaJson('processAdmin') };
}

function doPushSettings(body) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return { ok: false, error: 'ระบบกำลังถูกใช้งาน ลองใหม่อีกครั้ง' };
  try {
    // ⚠️ ตรวจให้ครบก่อนเขียนอะไรลงชีต — ผิดข้อเดียวต้องไม่มีค่าไหนถูกเก็บเลย
    if (body.processes !== undefined) {
      var err = processListError(body.processes, metaJson('processes'));
      if (err) return { ok: false, error: err };
    }
    if (body.deadlineOffsets) meta('deadlineOffsets', JSON.stringify(body.deadlineOffsets));
    if (body.processes !== undefined) meta('processes', JSON.stringify(body.processes));
    if (body.processAdmin) meta('processAdmin', JSON.stringify(body.processAdmin));
    var v = nowIso();
    meta('setupVersion', v);
    SpreadsheetApp.flush();
    return { ok: true, setupVersion: v };
  } finally {
    lock.releaseLock();
  }
}

// ═══════════ เมนูช่วยเหลือในสเปรดชีต ═══════════
function onOpen() {
  SpreadsheetApp.getUi().createMenu('ระบบติดตามแผนงาน')
    .addItem('สร้างชีตที่จำเป็นทั้งหมด', 'setupSheets')
    .addItem('ซ่อมรูปแบบวันที่ (ทำครั้งเดียวหลังอัปเดต)', 'repairDateColumns')
    .addItem('ตรวจสอบสถานะ', 'showStatus')
    .addToUi();
}

function setupSheets() {
  sheetOf('Orders', ORDER_COLS);
  sheetOf('Records', RECORD_COLS);
  sheetOf('DeliveryNotes', DELIVERY_COLS);
  sheetOf('DeltaWip', DELTAWIP_COLS);
  sheetOf('DeliveryLog', DELIVERYLOG_COLS);
  sheetOf('DayChecks', DAYCHECK_COLS);
  sheetOf('Meta', ['key', 'value']);
  SpreadsheetApp.getUi().alert('สร้างชีตครบแล้ว');
}

/**
 * ซ่อมคอลัมน์วันที่ที่ Sheets เคยแปลงเป็นเซลล์ชนิดวันที่ให้กลับเป็นข้อความ 'yyyy-MM-dd' ถาวร
 * รันครั้งเดียวหลัง deploy โค้ดเวอร์ชันนี้ — ไม่งั้นแถวเก่าที่เพี้ยนอยู่แล้วจะยังส่ง Date object
 * กลับไปให้ client เรื่อย ๆ แม้ doPullRows จะแปลงให้ตอนอ่านก็ตาม (แก้ที่ปลายทางทุกครั้งเสียเวลากว่า
 * แก้ที่ต้นตอครั้งเดียว) ปลอดภัยที่จะรันซ้ำได้เสมอ
 */
function repairDateColumns() {
  var tz = ss().getSpreadsheetTimeZone();
  var totalFixed = 0;
  Object.keys(DATE_ONLY_COLS).forEach(function (table) {
    var cols = ROW_TABLES[table];
    var fields = DATE_ONLY_COLS[table];
    var sheet = sheetOf(table, cols);
    var head = headOf(sheet, cols);   // ตำแหน่งจริง ไม่ใช่ลำดับของ cols
    var last = sheet.getLastRow();
    if (last < 2) return;

    ensureTextFormat(sheet, head, fields, 0);

    fields.forEach(function (name) {
      var idx = head.indexOf(name) + 1;
      if (idx < 1) return;
      var range = sheet.getRange(2, idx, last - 1, 1);
      var values = range.getValues();
      var changed = false;
      for (var i = 0; i < values.length; i++) {
        var v = values[i][0];
        if (v instanceof Date) {
          values[i][0] = Utilities.formatDate(v, tz, 'yyyy-MM-dd');
          changed = true;
          totalFixed++;
        }
      }
      if (changed) range.setValues(values);
    });
  });
  SpreadsheetApp.flush();
  SpreadsheetApp.getUi().alert('ซ่อมวันที่เสร็จแล้ว — แก้ไป ' + totalFixed + ' ช่อง');
}

function showStatus() {
  var s = doPing();
  SpreadsheetApp.getUi().alert(
    'บรรทัดแผนงาน (Orders): ' + s.orderCount + '\n' +
    'บันทึกยอดรายวัน (Records): ' + s.recordCount + '\n' +
    'เวลาเซิร์ฟเวอร์: ' + s.serverTime);
}

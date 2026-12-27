// ตัวเชื่อมต่อฐานข้อมูล ทุกไฟล์ใน services เรียกผ่านตัวนี้
import { createClient } from '@supabase/supabase-js';

// ค่าเชื่อมต่อมาจากไฟล์ config.js
const { url, publishableKey: key } = window.COMLAB_CONFIG ?? {};

export const isConfigured = Boolean(url && key);

// ฐานข้อมูล COMLAB เปิดให้หน้าเว็บใช้เฉพาะ schema ชื่อ api
export const supabase = isConfigured ? createClient(url, key, { db: { schema: 'api' } }) : null;

// อ่านข้อมูลจากคำสั่ง supabase ถ้าผิดพลาดให้ส่งต่อเป็น error
export async function run(query) {
  const { data, error } = await query;
  if (error) throw error;
  return data;
}

// เรียกคำสั่งในฐานข้อมูล เช่น rpc('my_lessons', { p_classroom_id: 1 })
export const rpc = (name, params) => run(supabase.rpc(name, params));

// อ่านทุกแถวแม้เกิน 1,000 แถว ส่งฟังก์ชันที่สร้างคำสั่งใหม่ทุกครั้ง
export async function readAll(createQuery, size = 1000) {
  const rows = [];
  for (let from = 0; ; from += size) {
    const page = await run(createQuery().range(from, from + size - 1));
    rows.push(...page);
    if (page.length < size) return rows;
  }
}

// เรียก Edge Function (งานที่ต้องทำฝั่งเซิร์ฟเวอร์)
export async function callFunction(name, body) {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (!error) return data;
  const detail = await error.context?.json?.().catch(() => null);
  throw new Error(detail?.message ?? 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ ลองใหม่อีกครั้ง');
}

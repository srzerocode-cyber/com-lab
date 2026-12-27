// แปลงข้อผิดพลาดเป็นภาษาไทยที่ผู้ใช้เข้าใจ
const BY_CODE = {
  23505: 'มีข้อมูลนี้อยู่แล้ว',
  23503: 'ข้อมูลนี้ถูกใช้งานอยู่ จึงลบหรือเปลี่ยนไม่ได้',
  23514: 'ข้อมูลไม่อยู่ในช่วงที่กำหนด ตรวจสอบแล้วลองใหม่',
  42501: 'คุณไม่มีสิทธิ์ทำรายการนี้',
  PGRST106: 'ยังไม่ได้เปิด schema api ใน Supabase ดูวิธีใน README',
};

export function errorText(error) {
  const message = error?.message ?? '';
  // ข้อความจากฐานข้อมูลที่เป็นภาษาไทย แสดงได้ทันที
  if (/[ก-๙]/.test(message)) return message;
  if (BY_CODE[error?.code]) return BY_CODE[error.code];
  if (/fetch|network/i.test(message)) return 'เชื่อมต่อไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่';
  if (/password/i.test(message)) return 'รหัสผ่านไม่ตรงตามเงื่อนไข ใช้อย่างน้อย 8 ตัวอักษรและไม่ซ้ำรหัสเดิม';
  return 'ทำรายการไม่สำเร็จ ลองใหม่อีกครั้ง';
}

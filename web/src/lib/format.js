// จัดรูปแบบวันที่ ตัวเลข และข้อความให้เหมือนกันทั้งเว็บ
const ZONE = 'Asia/Bangkok';
const dateTime = new Intl.DateTimeFormat('th-TH', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: ZONE,
});
const dateOnly = new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium', timeZone: ZONE });

export const formatDateTime = (value) => (value ? `${dateTime.format(new Date(value))} น.` : '-');
export const formatDate = (value) => (value ? dateOnly.format(new Date(value)) : '-');

// ตัวเลขทศนิยมไม่เกิน 2 ตำแหน่ง ค่าว่างแสดงขีด ไม่แสดงเป็น 0
export const formatNumber = (value) =>
  value === null || value === undefined
    ? '-'
    : Number(value).toLocaleString('th-TH', { maximumFractionDigits: 2 });
export const formatPercent = (value) =>
  value === null || value === undefined ? '-' : `${formatNumber(value)}%`;

// ค่าเฉลี่ยเฉพาะช่องที่มีคะแนน
export function average(values) {
  const list = values.filter((v) => v !== null && v !== undefined).map(Number);
  return list.length ? list.reduce((sum, v) => sum + v, 0) / list.length : null;
}

// เวลาไทยสำหรับช่องกรอก datetime-local
export function toInputDateTime(value) {
  return new Date(new Date(value).getTime() + 7 * 3600e3).toISOString().slice(0, 16);
}
export const fromInputDateTime = (value) => new Date(`${value}:00+07:00`).toISOString();

export const initials = (name = '') =>
  name
    .replace(/^(นาย|นางสาว|นาง|ด\.ช\.|ด\.ญ\.|เด็กชาย|เด็กหญิง)\s*/, '')
    .replace(/^[เแโใไ]/, '')
    .slice(0, 1) || '?';
export const currentThaiYear = () => new Date().getFullYear() + 543;

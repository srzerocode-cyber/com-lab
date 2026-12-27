// จำว่านักเรียนอ่านหัวข้อใดแล้ว เก็บในเบราว์เซอร์เครื่องนี้
// ฐานข้อมูลบันทึกเฉพาะตอนอ่านครบทั้งบท
import { useState } from 'react';

const read = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? [];
  } catch {
    return [];
  }
};

export function useReadTopics(key, total, allDone) {
  const [topics, setTopics] = useState(() => read(key).filter((index) => index < total));
  const done = allDone ? Array.from({ length: total }, (_, index) => index) : topics;
  // คืนรายการล่าสุดหลังเพิ่มหัวข้อที่เพิ่งอ่านจบ
  const markRead = (index) => {
    const next = [...new Set([...done, index])];
    setTopics(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // เบราว์เซอร์ไม่ให้เก็บข้อมูล อ่านต่อได้แต่ไม่จำ
    }
    return next;
  };
  return { done, markRead };
}

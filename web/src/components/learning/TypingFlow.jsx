// ภาพเส้นทางของตัวอักษรหนึ่งตัว: รับข้อมูล ประมวลผล พักข้อมูล แสดงผล
import { useState } from 'react';
import { ArrowRight, Cpu, Keyboard, MemoryStick, Monitor } from 'lucide-react';

const STEPS = [
  {
    icon: Keyboard,
    name: 'รับข้อมูล',
    part: 'แป้นพิมพ์',
    text: 'เมื่อคุณกดแป้น แป้นพิมพ์ส่งรหัสของปุ่มไปยังเครื่อง ระบบปฏิบัติการแปลรหัสตามภาษาที่เลือกไว้',
  },
  {
    icon: Cpu,
    name: 'ประมวลผล',
    part: 'CPU',
    text: 'CPU ทำตามคำสั่งของโปรแกรมเอกสารเพื่อเพิ่มตัวอักษรที่ตำแหน่งเคอร์เซอร์ แล้วคำนวณตำแหน่งของตัวอักษรบนบรรทัด',
  },
  {
    icon: MemoryStick,
    name: 'พักข้อมูล',
    part: 'RAM',
    text: 'ระหว่างแก้ไข โปรแกรมใช้ RAM เก็บข้อความและตำแหน่งเคอร์เซอร์ จึงย้อนกลับไปแทรกหรือลบคำได้ทันที',
  },
  {
    icon: Monitor,
    name: 'แสดงผล',
    part: 'จอภาพ',
    text: 'ระบบกราฟิกสร้างภาพจากข้อความและแบบอักษร จอภาพแสดงจุดสีต่าง ๆ เรียงกันจนเราเห็นคำว่า “บ้าน”',
  },
];

export default function TypingFlow() {
  const [active, setActive] = useState(0);
  return (
    <div className="flow">
      <ol>
        {STEPS.map(({ icon: Icon, name, part }, index) => (
          <li key={name}>
            <button
              type="button"
              className={`flow__step flow__step--${index}`}
              aria-pressed={index === active}
              onClick={() => setActive(index)}
            >
              <span>
                <Icon size={26} aria-hidden />
              </span>
              <strong>{name}</strong>
              <small>{part}</small>
            </button>
            {index < STEPS.length - 1 && <ArrowRight size={18} aria-hidden />}
          </li>
        ))}
      </ol>
      <p aria-live="polite">{STEPS[active].text}</p>
    </div>
  );
}

// การ์ดเปิดหน้าสำรวจอุปกรณ์ 3D แบบเต็มจอ ตัวหน้าอยู่ที่ public/explorers
import { useEffect, useRef, useState } from 'react';
import {
  CircuitBoard,
  Cpu,
  Disc3,
  Fan,
  Gpu,
  HardDrive,
  Headphones,
  Keyboard,
  MemoryStick,
  Mic,
  Monitor,
  Mouse,
  PcCase,
  PlugZap,
  Wrench,
} from 'lucide-react';
import Button from '@/components/ui/Button';

const devices = {
  mouse: {
    icon: Mouse,
    name: 'เมาส์ไร้สาย Razer Viper V3 Pro',
    detail: 'แยกเมาส์ดูข้างใน ลองกดปุ่ม และดูวิธีทำงานทีละขั้น',
    action: 'เปิดดูเมาส์ 3D',
    title: 'สำรวจเมาส์ 3D',
    page: './explorers/viper-mouse/index.html',
  },
  keyboard: {
    icon: Keyboard,
    name: 'คีย์บอร์ด Razer Huntsman V3 Pro',
    detail: 'แยกคีย์บอร์ดดูข้างใน ลองกดปุ่ม และดูวิธีทำงานทีละขั้น',
    action: 'เปิดดูคีย์บอร์ด 3D',
    title: 'สำรวจคีย์บอร์ด 3D',
    page: './explorers/huntsman-keyboard/index.html',
  },
  monitor: {
    icon: Monitor,
    name: 'จอภาพ MSI MAG 255F X24',
    detail: 'แยกจอดูข้างใน ลองเสียบสาย และดูว่าภาพบนจอเกิดขึ้นได้ยังไง',
    action: 'เปิดดูจอภาพ 3D',
    title: 'สำรวจจอภาพ 3D',
    page: './explorers/msi-monitor/index.html',
  },
  cpu: {
    icon: Cpu,
    name: 'ซีพียู AMD Ryzen 5 5500X3D',
    detail: 'เปิดฝาดูชิปข้างใน ลองวางลงซ็อกเก็ตและต่อจอ และดูว่าคอร์หยิบข้อมูลยังไง',
    action: 'เปิดดูซีพียู 3D',
    title: 'สำรวจซีพียู 3D',
    page: './explorers/amd-cpu/index.html',
  },
  mic: {
    icon: Mic,
    name: 'ไมโครโฟน Razer Seiren V3 Pro',
    detail: 'แยกไมค์ดูข้างใน ลองปรับเกนและเสียบสาย และดูว่าเสียงกลายเป็นข้อมูลยังไง',
    action: 'เปิดดูไมโครโฟน 3D',
    title: 'สำรวจไมโครโฟน 3D',
    page: './explorers/seiren-mic/index.html',
  },
  headset: {
    icon: Headphones,
    name: 'ชุดหูฟัง HyperX Cloud Flight 2',
    detail: 'แยกหูฟังดูข้างใน ลองต่อไร้สาย และดูว่าสัญญาณกลายเป็นเสียงยังไง',
    action: 'เปิดดูชุดหูฟัง 3D',
    title: 'สำรวจชุดหูฟัง 3D',
    page: './explorers/cloud-flight-headset/index.html',
  },
  board: {
    icon: CircuitBoard,
    name: 'เมนบอร์ด MSI A520M-A PRO',
    detail: 'ดูซ็อกเก็ตและสล็อตทีละจุด ลองประกอบ และดูว่าชิ้นส่วนเชื่อมกันยังไง',
    action: 'เปิดดูเมนบอร์ด 3D',
    title: 'สำรวจเมนบอร์ด 3D',
    page: './explorers/msi-motherboard/index.html',
  },
  ram: {
    icon: MemoryStick,
    name: 'แรม BLACKBERRY ASGARD DDR4 32 GB',
    detail: 'แยกแรมดูข้างใน ลองใส่ลงสล็อต และดูว่าแรมทำงานยังไง',
    action: 'เปิดดูแรม 3D',
    title: 'สำรวจแรม 3D',
    page: './explorers/gskill-ram/index.html',
  },
  gpu: {
    icon: Gpu,
    name: 'การ์ดจอ COLORFUL iGame RTX 5070 Ti',
    detail: 'แยกการ์ดจอดูข้างใน ลองเสียบการ์ด ต่อไฟและต่อจอ และดูว่าการ์ดจอวาดภาพยังไง',
    action: 'เปิดดูการ์ดจอ 3D',
    title: 'สำรวจการ์ดจอ 3D',
    page: './explorers/colorful-gpu/index.html',
  },
  cooler: {
    icon: Fan,
    name: 'ชุดระบายความร้อน ID-COOLING SE-214-XT V2 PLUS',
    detail: 'แยกชิ้นส่วนดู ลองวางฐาน ใส่พัดลมและต่อสาย และดูว่าความร้อนออกจาก CPU ไปทางไหน',
    action: 'เปิดดูชุดระบายความร้อน 3D',
    title: 'สำรวจชุดระบายความร้อน 3D',
    page: './explorers/idcooling-cooler/index.html',
  },
  case: {
    icon: PcCase,
    name: 'เคสคอมพิวเตอร์ NZXT S5 RGB Deluxe',
    detail: 'แยกเคสดูข้างใน ลองวางเมนบอร์ด ใส่การ์ดจอและเดินสาย และดูว่าลมเข้าออกทางไหน',
    action: 'เปิดดูเคส 3D',
    title: 'สำรวจเคสคอมพิวเตอร์ 3D',
    page: './explorers/nzxt-case/index.html',
  },
  psu: {
    icon: PlugZap,
    name: 'พาวเวอร์ซัพพลาย GIGABYTE P650SS ICE',
    detail: 'ดูภาพจำลองข้างใน ลองใส่ลงเคสและต่อสายไฟ และดูว่าไฟบ้านกลายเป็นไฟของคอมพิวเตอร์ยังไง',
    action: 'เปิดดูพาวเวอร์ซัพพลาย 3D',
    title: 'สำรวจพาวเวอร์ซัพพลาย 3D',
    page: './explorers/gigabyte-psu/index.html',
  },
  hdd: {
    icon: Disc3,
    name: 'ฮาร์ดดิสก์ WD Blue 1 TB',
    detail: 'แยกฮาร์ดดิสก์ดูข้างใน ลองใส่เข้าช่องและต่อสาย และดูว่าจานหมุนอ่านไฟล์ยังไง',
    action: 'เปิดดูฮาร์ดดิสก์ 3D',
    title: 'สำรวจฮาร์ดดิสก์ 3D',
    page: './explorers/wd-hdd/index.html',
  },
  ssd: {
    icon: HardDrive,
    name: 'SSD WD_BLACK SN850X 2 TB',
    detail: 'แยก SSD ดูข้างใน ลองใส่ลงสล็อต M.2 และดูว่าไฟล์เดินทางยังไง',
    action: 'เปิดดู SSD 3D',
    title: 'สำรวจ SSD 3D',
    page: './explorers/wd-ssd/index.html',
  },
  build: {
    icon: Wrench,
    name: 'ประกอบคอมพิวเตอร์ทั้งเครื่อง',
    detail: 'ใส่ทุกชิ้นตามลำดับในบทนี้ เปิดเครื่องครั้งแรก แล้วลองหาสาเหตุเมื่อเครื่องไม่ปกติ',
    action: 'เปิดห้องประกอบ 3D',
    title: 'ประกอบคอมพิวเตอร์ทั้งเครื่อง 3D',
    page: './explorers/pc-build/index.html',
  },
};

export default function ExplorerCard({ device }) {
  const { icon: Icon, name, detail, action, title, page } = devices[device];
  const dialog = useRef(null);
  const [open, setOpen] = useState(false);

  // ปุ่มกลับบทเรียนอยู่ในหน้าสำรวจ เมื่อกดจะส่งข้อความมาให้ปิด
  useEffect(() => {
    if (!open) return;
    dialog.current.showModal();
    const onMessage = (event) => {
      if (event.origin === window.location.origin && event.data === 'comlab:close-explorer')
        dialog.current.close();
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [open]);

  return (
    <div className="explorer-card">
      <Icon size={28} aria-hidden />
      <div>
        <strong>{name}</strong>
        <p>{detail}</p>
      </div>
      <Button onClick={() => setOpen(true)}>{action}</Button>
      {open && (
        <dialog ref={dialog} className="explorer-dialog" aria-label={title} onClose={() => setOpen(false)}>
          <iframe src={page} title={title} allow="fullscreen" />
        </dialog>
      )}
    </div>
  );
}

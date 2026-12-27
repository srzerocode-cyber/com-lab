// การ์ดเปิดหน้าสำรวจเมาส์ 3D แบบเต็มจอ ตัวหน้าอยู่ที่ public/explorers/viper-mouse
import { useEffect, useRef, useState } from 'react';
import { Mouse } from 'lucide-react';
import Button from '@/components/ui/Button';

export default function MouseExplorer() {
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
      <Mouse size={28} aria-hidden />
      <div>
        <strong>เมาส์ไร้สาย Razer Viper V3 Pro</strong>
        <p>แยกเมาส์ดูข้างใน ลองกดปุ่ม และดูวิธีทำงานทีละขั้น</p>
      </div>
      <Button onClick={() => setOpen(true)}>เปิดดูเมาส์ 3D</Button>
      {open && (
        <dialog
          ref={dialog}
          className="explorer-dialog"
          aria-label="สำรวจเมาส์ 3D"
          onClose={() => setOpen(false)}
        >
          <iframe src="./explorers/viper-mouse/index.html" title="สำรวจเมาส์ 3D" allow="fullscreen" />
        </dialog>
      )}
    </div>
  );
}

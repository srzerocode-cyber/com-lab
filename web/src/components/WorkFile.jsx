// ปุ่มเปิดไฟล์งานที่ส่ง ขอลิงก์ชั่วคราวเมื่อกด
import { FileText } from 'lucide-react';
import Button from '@/components/ui/Button';
import { useAction } from '@/hooks/useAction';
import { fileUrl } from '@/services/storage';

export default function WorkFile({ path, label = 'เปิดไฟล์ที่ส่ง' }) {
  const { busy, act } = useAction();
  const open = () => {
    // เปิดหน้าต่างก่อนขอลิงก์ เบราว์เซอร์จะไม่บล็อก
    const tab = window.open('', '_blank');
    act(async () => {
      try {
        const url = await fileUrl('student-work', path);
        if (tab) {
          tab.opener = null;
          tab.location.href = url;
        } else window.location.assign(url);
      } catch (error) {
        tab?.close();
        throw error;
      }
    });
  };
  return (
    <Button variant="secondary" icon={FileText} busy={busy} onClick={open}>
      {label}
    </Button>
  );
}

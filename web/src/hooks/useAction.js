// ทำรายการ เช่น บันทึกหรือลบ กันกดซ้ำและแจ้งผลให้อัตโนมัติ
import { useCallback, useRef, useState } from 'react';
import { useToast } from '@/components/ui/Toast';
import { errorText } from '@/lib/errors';

export function useAction() {
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const toast = useToast();

  // คืนค่า true เมื่อสำเร็จ
  const act = useCallback(
    async (work, successText) => {
      if (running.current) return false;
      running.current = true;
      setBusy(true);
      try {
        await work();
        if (successText) toast(successText);
        return true;
      } catch (error) {
        toast(errorText(error), 'error');
        return false;
      } finally {
        running.current = false;
        setBusy(false);
      }
    },
    [toast],
  );
  return { busy, act };
}

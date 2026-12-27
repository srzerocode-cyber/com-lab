// กล่องโต้ตอบ ปิดด้วยปุ่ม Esc หรือปุ่มกากบาท
import { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import Button from '@/components/ui/Button';

export default function Modal({ title, onClose, children }) {
  const ref = useRef(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="modal"
      aria-labelledby={id}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <header>
        <h2 id={id}>{title}</h2>
        <button type="button" className="icon-button" onClick={onClose} aria-label="ปิด">
          <X size={20} />
        </button>
      </header>
      {children}
    </dialog>
  );
}

// กล่องยืนยันก่อนทำรายการสำคัญ
export function ConfirmModal({ title, text, confirmLabel, danger, busy, onConfirm, onClose }) {
  return (
    <Modal title={title} onClose={onClose}>
      <p>{text}</p>
      <footer className="modal__footer">
        <Button variant="secondary" onClick={onClose}>
          ยกเลิก
        </Button>
        <Button variant={danger ? 'danger' : 'primary'} busy={busy} onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </footer>
    </Modal>
  );
}

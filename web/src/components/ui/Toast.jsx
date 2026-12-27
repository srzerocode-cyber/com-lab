// ข้อความแจ้งผลมุมล่าง หายเองใน 4 วินาที
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { CircleAlert, CircleCheck } from 'lucide-react';

const ToastContext = createContext(() => {});
export const useToast = () => useContext(ToastContext);

let nextId = 1;
export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const box = useRef(null);
  const show = useCallback((text, type = 'success') => {
    const id = nextId++;
    setItems((old) => [...old.slice(-2), { id, text, type }]);
    setTimeout(() => setItems((old) => old.filter((item) => item.id !== id)), type === 'error' ? 7000 : 4000);
  }, []);
  // ยกขึ้นชั้นบนสุดทุกครั้ง เพื่อให้เห็นแม้เปิดกล่องโต้ตอบอยู่
  useEffect(() => {
    if (box.current?.matches(':popover-open')) box.current.hidePopover();
    if (items.length) box.current?.showPopover?.();
  }, [items]);

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div ref={box} popover="manual" className="toasts" role="status" aria-live="polite">
        {items.map((item) => (
          <div key={item.id} className={`toast toast--${item.type}`}>
            {item.type === 'error' ? <CircleAlert size={18} /> : <CircleCheck size={18} />}
            {item.text}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

// รับปุ่มลูกศรและ WASD ระหว่างเล่นเกม ปุ่มอื่นส่งต่อผ่าน onKey
import { useEffect, useRef } from 'react';

// ใช้ event.code จึงกดได้แม้แป้นพิมพ์อยู่ภาษาไทย
const DIRECTION = {
  ArrowUp: 'up',
  ArrowLeft: 'left',
  ArrowDown: 'down',
  ArrowRight: 'right',
  KeyW: 'up',
  KeyA: 'left',
  KeyS: 'down',
  KeyD: 'right',
};

export function useGameKeys(onMove, onKey) {
  const handlers = useRef({});
  handlers.current = { onMove, onKey };
  useEffect(() => {
    const press = (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.target.closest('input, textarea, select, dialog')) return;
      const direction = DIRECTION[event.code];
      if (direction) {
        event.preventDefault();
        handlers.current.onMove(direction);
        return;
      }
      // เว้นวรรคและ Enter บนปุ่ม ให้ปุ่มทำงานตามปกติ
      if (event.repeat || (event.code === 'Space' && event.target.closest('button, a, summary'))) return;
      if (handlers.current.onKey?.(event.code)) event.preventDefault();
    };
    document.addEventListener('keydown', press);
    return () => document.removeEventListener('keydown', press);
  }, []);
}

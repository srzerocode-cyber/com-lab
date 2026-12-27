// ปุ่มเดินบนจอ สำหรับมือถือและเมาส์
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from 'lucide-react';

const BUTTONS = [
  ['up', 'เดินขึ้น', ArrowUp],
  ['left', 'เดินซ้าย', ArrowLeft],
  ['down', 'เดินลง', ArrowDown],
  ['right', 'เดินขวา', ArrowRight],
];

export default function GamePad({ onMove }) {
  return (
    <div className="pad">
      {BUTTONS.map(([direction, label, Icon]) => (
        <button
          key={direction}
          type="button"
          className={`pad__${direction}`}
          onClick={() => onMove(direction)}
          aria-label={label}
        >
          <Icon size={20} />
        </button>
      ))}
    </div>
  );
}

// โมเดลฮาร์ดดิสก์: สำรวจชิ้นส่วน และดูขั้นตอนอ่านหรือเขียนข้อมูล
import { useEffect, useRef, useState } from 'react';
import { RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import Button from '@/components/ui/Button';
import { createHddScene } from './hddScene';
import { HDD_PARTS, HDD_STEPS } from './hddText';

const MODES = [
  ['explore', 'สำรวจ'],
  ['read', 'อ่านข้อมูล'],
  ['write', 'เขียนข้อมูล'],
];
const START = { mode: 'explore', step: 0, selected: 2, expanded: false };

export default function HddModel() {
  const frame = useRef(null);
  const stage = useRef(null);
  const card = useRef(null);
  const line = useRef(null);
  const scene = useRef(null);
  const [view, setView] = useState(START);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    // เส้นชี้จากชิ้นส่วนไปยังคำอธิบาย ซ่อนเองเมื่อจอแคบ (ดู .hdd__line ใน lesson.css)
    const placeLine = (point) => {
      line.current.style.visibility = point ? 'visible' : 'hidden';
      if (!point) return;
      const outer = frame.current.getBoundingClientRect();
      const inner = stage.current.getBoundingClientRect();
      const target = card.current.getBoundingClientRect();
      const x = inner.left - outer.left + point.x;
      const y = inner.top - outer.top + point.y;
      const endX = target.left - outer.left;
      const endY = target.top - outer.top + 28;
      line.current.querySelector('path').setAttribute('d', `M${x} ${y} L${endX - 32} ${endY} H${endX}`);
      line.current.querySelector('circle').setAttribute('cx', x);
      line.current.querySelector('circle').setAttribute('cy', y);
    };
    try {
      scene.current = createHddScene(stage.current, {
        onPick: (selected) => setView((old) => ({ ...old, selected, fromModel: true })),
        onMarker: placeLine,
      });
    } catch {
      setFailed(true); // เครื่องหรือเบราว์เซอร์ไม่รองรับสามมิติ
      return undefined;
    }
    return () => {
      scene.current.dispose();
      scene.current = null;
    };
  }, []);
  useEffect(() => {
    scene.current?.show(view, view.mode !== 'explore');
  }, [view]);

  const { mode, step, selected, expanded } = view;
  const exploring = mode === 'explore';
  const steps = HDD_STEPS[mode];
  const info = exploring ? HDD_PARTS[selected] : steps[step];
  const change = (part) => setView({ ...view, fromModel: false, ...part });

  return (
    <section className="hdd" ref={frame} aria-label="โมเดลฮาร์ดดิสก์สามมิติ">
      <svg className="hdd__line" ref={line} aria-hidden>
        <path />
        <circle r="5" />
      </svg>
      <div className="stage">
        <div ref={stage} className="stage__canvas" />
        {failed && <p className="stage__message">เครื่องนี้ไม่รองรับโมเดลสามมิติ อ่านคำอธิบายด้านข้างได้</p>}
        <div className="stage__bar">
          <button
            type="button"
            className="icon-button"
            onClick={() => scene.current?.magnify(1.18)}
            aria-label="ซูมเข้า"
          >
            <ZoomIn size={20} />
          </button>
          <button
            type="button"
            className="icon-button"
            onClick={() => scene.current?.magnify(1 / 1.18)}
            aria-label="ซูมออก"
          >
            <ZoomOut size={20} />
          </button>
          <button
            type="button"
            className="icon-button"
            onClick={() => scene.current?.resetView()}
            aria-label="คืนมุมมอง"
          >
            <RotateCcw size={20} />
          </button>
          <Button
            variant="quiet"
            disabled={!exploring}
            onClick={() => change({ expanded: !expanded, selected: expanded && !selected ? 2 : selected })}
          >
            {expanded ? 'รวมชิ้นส่วน' : 'แยกชิ้นส่วน'}
          </Button>
        </div>
      </div>

      <div className="hdd__side">
        <div className="inline" role="group" aria-label="โหมดฮาร์ดดิสก์">
          {MODES.map(([id, label]) => (
            <Button
              key={id}
              variant={id === mode ? 'primary' : 'secondary'}
              aria-pressed={id === mode}
              onClick={() => id !== mode && setView({ ...START, mode: id })}
            >
              {label}
            </Button>
          ))}
        </div>
        <div className="hdd__info" ref={card} aria-live="polite">
          {!exploring && (
            <small className="muted">
              ขั้นที่ {step + 1} จาก {steps.length}
            </small>
          )}
          <h4>{info.title}</h4>
          <p>{info.text}</p>
          <p className="hdd__hint">
            <strong>ลองสังเกต</strong> {info.hint}
          </p>
        </div>
        {exploring ? (
          <ul className="part-list">
            {HDD_PARTS.map((part, index) => (
              <li key={part.title}>
                <button
                  type="button"
                  aria-pressed={index === selected}
                  onClick={() => change({ selected: index })}
                >
                  {part.title}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <div className="inline">
            <Button variant="secondary" disabled={!step} onClick={() => change({ step: step - 1 })}>
              ย้อนกลับ
            </Button>
            <Button onClick={() => change({ step: (step + 1) % steps.length })}>
              {step === steps.length - 1 ? 'เริ่มใหม่' : 'ถัดไป'}
            </Button>
          </div>
        )}
        <small className="muted">
          โมเดลสาธิตใช้จานหนึ่งแผ่น และขยายระยะระหว่างหัวกับจานให้เห็นชัด ลากเพื่อหมุน เลื่อนเพื่อซูม
        </small>
      </div>
    </section>
  );
}

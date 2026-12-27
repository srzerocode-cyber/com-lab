// เกมภารกิจ: หาอะไหล่ที่ตรงกับอาการแล้วนำไปซ่อมเครื่อง
// ส่งอะไหล่ทุกชิ้นที่ลองใช้ไปให้เซิร์ฟเวอร์คิดคะแนน เลือกผิดหักครั้งละ 20 ต่ำสุด 60
import { useEffect, useRef, useState } from 'react';
import Button from '@/components/ui/Button';
import GamePad from '@/components/game/GamePad';
import { createQuestMap, QUEST_SIZE } from '@/components/game/questMap';
import { useGameKeys } from '@/components/game/useGameKeys';
import { drawAvatar } from '@/components/learning/avatar/drawAvatar';

export default function QuestGame({ content, wardrobe, busy, onFinish }) {
  const canvas = useRef(null);
  const map = useRef(null);
  const [started, setStarted] = useState(false);
  const [held, setHeld] = useState('');
  const [tried, setTried] = useState([]);
  const [done, setDone] = useState(false);
  const [message, setMessage] = useState('เดินขึ้น 1 ช่อง แล้วคุยกับช่างหมวกแดงเพื่อเริ่มภารกิจ');

  useEffect(() => {
    map.current = createQuestMap(canvas.current, drawAvatar(wardrobe.look, wardrobe.worn));
  }, [wardrobe]);

  const move = (direction) => !done && map.current.move(direction);
  const interact = () => {
    if (done) return;
    const near = map.current.nearby();
    if (!near) return setMessage('เดินไปอยู่ช่องติดกันทางบน ล่าง ซ้าย หรือขวาก่อน');
    if (near.kind === 'npc') {
      setStarted(true);
      return setMessage('ช่วยค้นกล่อง 1 ถึง 3 เลือกอะไหล่แล้วนำไปซ่อมเครื่องมุมล่างซ้ายหน่อย');
    }
    if (!started) return setMessage('ไปคุยกับช่างหมวกแดงเพื่อรับภารกิจก่อน');
    if (near.kind === 'box') {
      const part = content.boxes[near.number - 1];
      setHeld(part);
      return setMessage(`พบ ${part} ในกล่อง ${near.number} เดินไปที่เครื่องหรือหาของชิ้นอื่น`);
    }
    if (!held) return setMessage('ไปหาอุปกรณ์ในกล่องก่อน');
    setTried([...tried, held]);
    if (held !== content.answer) {
      setHeld('');
      return setMessage('อะไหล่ไม่ตรงกับอาการ ลองอ่านเป้าหมายแล้วค้นกล่องอื่น');
    }
    setDone(true);
    map.current.repair();
    return setMessage(`ซ่อมสำเร็จ ใช้ ${held} ลองผิด ${tried.length} ครั้ง`);
  };
  useGameKeys(move, (code) => {
    if (code !== 'Space') return false;
    interact();
    return true;
  });

  return (
    <div className="play">
      <div className="play__map">
        <canvas ref={canvas} {...QUEST_SIZE} aria-label="แผนที่เกม" />
      </div>
      <section className="panel stack">
        <div>
          <h2>เป้าหมาย</h2>
          <p className="muted">{content.goal}</p>
        </div>
        <div className="play__say" role="status">
          <p>{message}</p>
          <small>ถืออยู่: {held || 'ไม่มีอุปกรณ์'}</small>
        </div>
        {done ? (
          <Button busy={busy} onClick={() => onFinish(tried)}>
            ส่งงาน
          </Button>
        ) : (
          <>
            <GamePad onMove={move} />
            <Button onClick={interact}>โต้ตอบ (Space)</Button>
            <small className="muted">ใช้ปุ่มลูกศรหรือ WASD เดินไปยืนข้างตัวละคร กล่อง หรือคอมพิวเตอร์ แล้วกด Space</small>
          </>
        )}
      </section>
    </div>
  );
}

// หน้าดันเจี้ยน: แผนที่ ปุ่มบังคับ และเครื่องควบคุมประตู (เรียนรู้เรื่อง RAM กับ SSD)
import { useEffect, useRef, useState } from 'react';
import Button from '@/components/ui/Button';
import { createDungeon, DUNGEON_ROOMS, DUNGEON_SIZE } from '@/components/game/dungeonMap';
import GamePad from '@/components/game/GamePad';
import { useGameKeys } from '@/components/game/useGameKeys';
import { drawAvatar } from '@/components/learning/avatar/drawAvatar';

// ใบส่งของต้องบันทึกลง SSD ก่อนเริ่มระบบใหม่ ไม่อย่างนั้นงานใน RAM จะหาย
const TERMINAL = {
  draft: {
    text: 'ใบส่งของเปิดอยู่บนเครื่องและยังไม่ได้บันทึก',
    actions: [
      ['บันทึกลง SSD', 'saved'],
      ['เริ่มระบบใหม่', 'missing'],
    ],
  },
  saved: { text: 'ใบส่งของถูกบันทึกลง SSD แล้ว', actions: [['เริ่มระบบใหม่', 'restarted']] },
  missing: {
    text: 'งานที่เปิดค้างใน RAM หายไปเมื่อเริ่มระบบใหม่',
    actions: [['จัดรายการใบส่งของใหม่', 'draft']],
  },
  restarted: {
    text: 'เริ่มระบบใหม่แล้ว เปิดใบส่งของที่บันทึกไว้เพื่อปลดล็อกประตู',
    actions: [['เปิดใบส่งของจาก SSD', 'open']],
  },
  open: { text: 'อ่านใบส่งของสำเร็จ ประตูเปิดแล้ว', actions: [] },
};
const PHASE = { strike: 'กำลังโจมตีช่องแดง', recover: 'กำลังพัก' };

export default function Dungeon({ wardrobe, progress, note, onClear, onUnlock, onExit }) {
  const canvas = useRef(null);
  const game = useRef(null);
  const start = useRef(progress); // ใช้ค่าตอนเข้าเท่านั้น
  const handlers = useRef({});
  handlers.current = { onClear, onExit };
  const [status, setStatus] = useState({ room: 0, hp: 5, enemyHp: 1, cleared: 0 });
  const [say, setSay] = useState('');
  const [terminal, setTerminal] = useState(false);
  const [file, setFile] = useState(progress.doorUnlocked ? 'open' : 'draft');

  useEffect(() => {
    game.current = createDungeon(canvas.current, {
      hero: drawAvatar(wardrobe.look, wardrobe.worn),
      progress: start.current,
      onStatus: setStatus,
      onSay: setSay,
      onTerminal: setTerminal,
      onClear: (room) => handlers.current.onClear(room),
      onExit: () => handlers.current.onExit(),
    });
    return () => game.current.dispose();
  }, [wardrobe]);

  useGameKeys(
    (direction) => game.current.move(direction),
    (code) => {
      const action = {
        Space: 'attack',
        KeyE: 'interact',
        ShiftLeft: 'dash',
        ShiftRight: 'dash',
      }[code];
      if (action) game.current[action]();
      return Boolean(action);
    },
  );
  const operate = (next) => {
    setFile(next);
    if (next === 'open') {
      game.current.unlockDoor();
      onUnlock();
    }
  };
  const room = DUNGEON_ROOMS[status.room];

  return (
    <div className="play">
      <div className="play__map">
        <canvas ref={canvas} {...DUNGEON_SIZE} aria-label="แผนที่ดันเจี้ยน" />
      </div>
      <section className="panel stack">
        <div>
          <h2>
            ห้อง {status.room + 1} จาก {DUNGEON_ROOMS.length} {room.name}
          </h2>
          <p className="muted">{note}</p>
        </div>
        <p>
          พลังชีวิต {status.hp}/5
          <br />
          {status.enemyHp
            ? `${room.enemy} ${status.enemyHp}/${room.hp} HP ${PHASE[status.phase] ?? ''}`
            : 'เคลียร์ห้องแล้ว'}
        </p>
        <div className="play__say" role="status">
          <p>{say}</p>
        </div>
        {terminal && (
          <div className="play__terminal">
            <h3>เครื่องควบคุมประตู</h3>
            <p>{TERMINAL[file].text}</p>
            <div className="inline">
              {TERMINAL[file].actions.map(([label, next]) => (
                <Button key={next} variant="secondary" onClick={() => operate(next)}>
                  {label}
                </Button>
              ))}
            </div>
          </div>
        )}
        <GamePad onMove={(direction) => game.current.move(direction)} />
        <div className="inline">
          <Button onClick={() => game.current.attack()}>ฟาดประแจ</Button>
          <Button variant="secondary" onClick={() => game.current.dash()}>
            พุ่งหลบ
          </Button>
          <Button variant="secondary" onClick={() => game.current.interact()}>
            โต้ตอบ
          </Button>
        </div>
        <small className="muted">
          ลูกศรหรือ WASD เดิน, Space ฟาด, Shift พุ่ง, E โต้ตอบ หลบพื้นที่แดงแล้วฟาดตอนมอนสเตอร์พัก จะแรงสองเท่า
        </small>
      </section>
    </div>
  );
}

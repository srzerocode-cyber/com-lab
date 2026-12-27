// เกมร้านช่างใต้เมือง: ลงดันเจี้ยนหาเงิน ซื้ออะไหล่ที่ใช้ร่วมกันได้ ประกอบเครื่อง แล้วส่งงาน
// คะแนนคิดที่เซิร์ฟเวอร์จาก "ตัวเลือกแรก" ของการซื้อและการติดตั้งแต่ละชิ้น
import { useState } from 'react';
import { Swords } from 'lucide-react';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import Dungeon from '@/components/game/Dungeon';

const PAY_PER_ROOM = 45;
const START = {
  accepted: false,
  cleared: [], // ห้องที่ผ่านแล้ว
  doorUnlocked: false,
  bought: [], // ลำดับอะไหล่ที่ซื้อแล้ว
  firstBuy: {}, // ตัวเลือกแรกของแต่ละชนิด
  installed: [],
  firstInstall: {},
  test: 0, // ขั้นตรวจเครื่องหลังประกอบ
};
const TEST_STEPS = [
  { action: 'เปิดเครื่องและตรวจใน UEFI', done: 'พบ RAM และ SSD ตรงตามใบสั่งงาน' },
  { action: 'บันทึกไฟล์ตัวอย่างลง SSD', done: 'บันทึกไฟล์แล้ว' },
  { action: 'เริ่มระบบใหม่', done: 'เริ่มระบบใหม่แล้ว' },
  { action: 'เปิดไฟล์ตัวอย่างจาก SSD', done: 'เปิดไฟล์ตัวอย่างจาก SSD ได้สำเร็จ' },
];

// จำความคืบหน้าในเครื่องนี้ ปิดหน้าแล้วกลับมาเล่นต่อได้ ผลจริงบันทึกเมื่อส่งงาน
function useSaved(key) {
  const [state, setState] = useState(() => {
    try {
      return { ...START, ...JSON.parse(localStorage.getItem(key)) };
    } catch {
      return START;
    }
  });
  const change = (part) =>
    setState((old) => {
      const next = { ...old, ...(typeof part === 'function' ? part(old) : part) };
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {
        // เบราว์เซอร์ไม่ให้เก็บข้อมูล เล่นต่อได้แต่ไม่จำ
      }
      return next;
    });
  const clear = () => {
    try {
      localStorage.removeItem(key);
    } catch {
      // ไม่มีข้อมูลให้ลบ
    }
  };
  return [state, change, clear];
}

export default function WorkshopGame({ content, wardrobe, saveKey, busy, onFinish }) {
  const { parts } = content;
  const [state, change, clear] = useSaved(saveKey);
  const [place, setPlace] = useState('shop');
  const [message, setMessage] = useState('');
  const [holding, setHolding] = useState(null);
  const credits =
    state.cleared.length * PAY_PER_ROOM - state.bought.reduce((sum, index) => sum + parts[index].price, 0);

  const buy = (index, name) => {
    const part = parts[index];
    if (credits < part.price) return setMessage('เงินร้านไม่พอ ลงดันเจี้ยนเพื่อรับค่าจ้างเพิ่ม');
    const right = name === part.name;
    change((old) => ({
      firstBuy: { [index]: name, ...old.firstBuy },
      bought: right ? [...old.bought, index] : old.bought,
    }));
    return setMessage(right ? `ซื้อ ${name} แล้ว` : part.hint);
  };
  const install = (slot) => {
    if (holding === null) return setMessage('เลือกอะไหล่จากถาดก่อนติดตั้ง');
    const right = holding === slot;
    change((old) => ({
      firstInstall: { [slot]: parts[holding].name, ...old.firstInstall },
      installed: right ? [...old.installed, slot] : old.installed,
    }));
    if (right) setHolding(null);
    return setMessage(right ? `ติดตั้ง ${parts[slot].name} แล้ว` : 'ช่องนี้ใช้กับอะไหล่อีกชนิด ลองเทียบชื่อช่องกับชิ้นส่วนที่ถืออยู่');
  };
  const deliver = async () => {
    const answers = [
      ...parts.map((_, index) => state.firstBuy[index]),
      ...parts.map((_, index) => state.firstInstall[index]),
    ];
    if (await onFinish(answers)) clear();
  };

  if (place === 'dungeon') {
    return (
      <>
        <div>
          <Button variant="secondary" onClick={() => setPlace('shop')}>
            กลับร้านช่าง
          </Button>
        </div>
        <Dungeon
          wardrobe={wardrobe}
          progress={state}
          note={`เงินร้าน ${credits} เหรียญ`}
          onClear={(room) => change((old) => ({ cleared: [...new Set([...old.cleared, room])] }))}
          onUnlock={() => change({ doorUnlocked: true })}
          onExit={() => setPlace('shop')}
        />
      </>
    );
  }

  const allBought = state.bought.length === parts.length;
  const allInstalled = state.installed.length === parts.length;
  return (
    <>
      <section className="shop-banner">
        <h2>ร้านช่างใต้เมือง</h2>
        <p>พรุ่งนี้ห้องเรียนคอมจะเปิดแล้ว ช่างหมวกแดงฝากให้คุณช่วยประกอบเครื่องสำหรับเปิดโปรแกรมและบันทึกการบ้าน</p>
        <Badge tone="good">เงินร้าน {credits} เหรียญ</Badge>
      </section>

      {!state.accepted && (
        <section className="panel stack">
          <h2>ออเดอร์เครื่องห้องเรียน</h2>
          <p>
            ร้านมีเมนบอร์ด เคส และชุดจ่ายไฟพร้อมแล้ว ต้องหาเงิน {parts.reduce((sum, part) => sum + part.price, 0)}{' '}
            เหรียญเพื่อซื้ออะไหล่ที่เหลือ
          </p>
          <div>
            <Button onClick={() => change({ accepted: true })}>รับออเดอร์</Button>
          </div>
        </section>
      )}

      {state.accepted && !allBought && (
        <>
          <section className="panel stack">
            <header className="panel__title">
              <h2>งานในคลังใต้เมือง</h2>
              <Badge>ผ่านแล้ว {state.cleared.length} จาก 3 ห้อง</Badge>
            </header>
            <p>ปราบมอนสเตอร์สามห้องเพื่อรับค่าจ้างห้องละ {PAY_PER_ROOM} เหรียญ</p>
            <div>
              <Button icon={Swords} onClick={() => setPlace('dungeon')}>
                ลงดันเจี้ยน
              </Button>
            </div>
          </section>
          <section className="panel">
            <h2>แผงขายอะไหล่</h2>
            <p className="muted">คู่มือเครื่องระบุซ็อกเก็ต A, RAM DDR4 และช่อง M.2 ที่รองรับ NVMe</p>
            <ul className="rows rows--plain">
              {parts.map((part, index) => (
                <li key={part.name}>
                  <div className="rows__main">
                    <strong>{part.kind}</strong>
                    <small>{part.price} เหรียญ</small>
                  </div>
                  {state.bought.includes(index) ? (
                    <Badge tone="good">ซื้อแล้ว</Badge>
                  ) : (
                    [part.name, part.alternate].map((name) => (
                      <Button key={name} variant="secondary" onClick={() => buy(index, name)}>
                        {name}
                      </Button>
                    ))
                  )}
                </li>
              ))}
            </ul>
          </section>
        </>
      )}

      {allBought && (
        <section className="panel stack">
          <h2>โต๊ะประกอบเครื่อง</h2>
          {!allInstalled && (
            <>
              <p>เครื่องจำลองปิดอยู่และถอดปลั๊กแล้ว เลือกอะไหล่จากถาดแล้วกดช่องบนแผงเมนบอร์ด</p>
              <ul className="part-list" aria-label="ถาดอะไหล่">
                {parts.map(
                  (part, index) =>
                    !state.installed.includes(index) && (
                      <li key={part.name}>
                        <button
                          type="button"
                          aria-pressed={holding === index}
                          onClick={() => setHolding(index)}
                        >
                          {part.name}
                        </button>
                      </li>
                    ),
                )}
              </ul>
            </>
          )}
          <div className="bench" role="group" aria-label="แผงจำลองเมนบอร์ด">
            {parts.map((part, index) =>
              state.installed.includes(index) ? (
                <span key={part.slot}>{part.name}</span>
              ) : (
                <button key={part.slot} type="button" onClick={() => install(index)}>
                  {part.slot}
                </button>
              ),
            )}
          </div>
          {allInstalled && (
            <>
              {state.test > 0 && <p role="status">{TEST_STEPS[state.test - 1].done}</p>}
              <div>
                {state.test < TEST_STEPS.length ? (
                  <Button onClick={() => change({ test: state.test + 1 })}>
                    {TEST_STEPS[state.test].action}
                  </Button>
                ) : (
                  <Button busy={busy} onClick={deliver}>
                    ส่งงาน
                  </Button>
                )}
              </div>
            </>
          )}
        </section>
      )}
      {message && !allInstalled && (
        <p className="notice notice--info" role="status">
          {message}
        </p>
      )}
    </>
  );
}

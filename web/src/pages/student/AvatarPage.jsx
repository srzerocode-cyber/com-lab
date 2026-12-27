// ตู้เสื้อผ้า: แต่งตัวฟรี ปลดล็อกไอเทมด้วยเกณฑ์แต้ม (แต้มไม่ถูกหัก) บันทึกให้อัตโนมัติ
import { useEffect, useRef, useState } from 'react';
import { Check, Lock, Package, Sparkles } from 'lucide-react';
import { useAuth } from '@/app/AuthProvider';
import AvatarFigure from '@/components/learning/avatar/AvatarFigure';
import { isSet, LOOK_GROUPS, SET_LOOKS, withDefaults } from '@/components/learning/avatar/avatarOptions';
import PageHeader from '@/components/layout/PageHeader';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import { Load } from '@/components/ui/States';
import { useAction } from '@/hooks/useAction';
import { useLoad } from '@/hooks/useLoad';
import { formatNumber } from '@/lib/format';
import { equipClothing, getWardrobe, saveLook, unlockClothing } from '@/services/rewards';

const TABS = [
  ...LOOK_GROUPS,
  { id: 'extras', label: 'ไอเทมพิเศษ', icon: Sparkles },
  { id: 'sets', label: 'ชุดสำเร็จ', icon: Package },
];
const refreshTopbar = () => window.dispatchEvent(new Event('comlab:player'));

export default function AvatarPage() {
  const state = useLoad(getWardrobe);
  return (
    <>
      <PageHeader title="อวตารของฉัน" note="ตัวละครของคุณในเกม" />
      <Load state={state}>{(wardrobe) => <Closet wardrobe={wardrobe} reload={state.reload} />}</Load>
    </>
  );
}

function Closet({ wardrobe, reload }) {
  const { account } = useAuth();
  const { avatarId, items, worn, points } = wardrobe;
  const [look, setLook] = useState(() => withDefaults(wardrobe.look));
  const [tab, setTab] = useState('face');
  const { busy, act } = useAction();
  const saved = useAutoSave(look, avatarId);

  const group = LOOK_GROUPS.find((item) => item.id === tab);
  const change = async (work, text) => {
    if (!(await act(work, text))) return;
    await reload();
    refreshTopbar();
  };
  const unlock = (item) => change(() => unlockClothing(item.id), `ปลดล็อก ${item.title} แล้ว`);
  // ไอเทมสวมทับได้ ส่วนชุดสำเร็จเปลี่ยนเสื้อ กางเกง และรองเท้าให้พร้อมกัน
  const wear = (item) =>
    isSet(item)
      ? setLook({ ...look, ...SET_LOOKS[item.asset_ref] })
      : change(() => equipClothing(item.id, !item.own.is_equipped));

  return (
    <div className="closet">
      <section className="closet__preview">
        <div className="closet__scene">
          <AvatarFigure look={look} worn={worn} />
        </div>
        <p>
          <strong>{account.display_name}</strong>
          <small role="status">
            <Check size={14} aria-hidden /> {saved ? 'บันทึกแล้ว' : 'กำลังบันทึก'}
          </small>
        </p>
      </section>

      <section className="panel">
        <header>
          <h2>ตู้เสื้อผ้า</h2>
          <Badge tone="wait">{formatNumber(points)} แต้ม</Badge>
        </header>
        <div className="closet__tabs" role="group" aria-label="หมวดแต่งตัว">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              className="option"
              aria-pressed={id === tab}
              onClick={() => setTab(id)}
            >
              <Icon size={17} aria-hidden /> {label}
            </button>
          ))}
        </div>
        {group ? (
          group.fields.map((field) => (
            <Choices
              key={field.key}
              field={field}
              value={look[field.key]}
              onChange={(value) => setLook({ ...look, [field.key]: value })}
            />
          ))
        ) : (
          <>
            <p className="muted">แต้มถึงเกณฑ์แล้วปลดล็อกได้ แต้มไม่ลดลง ปลดล็อกแล้วสวมสลับได้ตลอด</p>
            <ul className="rows rows--plain">
              {items
                .filter((item) => isSet(item) === (tab === 'sets'))
                .map((item) => (
                  <Item key={item.id} {...{ item, look, points, busy, unlock, wear }} />
                ))}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}

// รอให้หยุดเลือกครู่หนึ่งแล้วบันทึก คืน true เมื่อบันทึกครบแล้ว
function useAutoSave(look, avatarId) {
  const { act } = useAction();
  const last = useRef(JSON.stringify(look));
  const [saved, setSaved] = useState(true);
  useEffect(() => {
    const text = JSON.stringify(look);
    if (text === last.current) return undefined;
    setSaved(false);
    const timer = setTimeout(async () => {
      if (await act(() => saveLook(avatarId, look))) {
        last.current = text;
        setSaved(true);
        refreshTopbar();
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [look, avatarId, act]);
  return saved;
}

function Choices({ field, value, onChange }) {
  return (
    <fieldset className="choices">
      <legend>{field.label}</legend>
      {field.options.map(({ name, color }, index) => (
        <button
          key={name}
          type="button"
          className="option"
          aria-pressed={index === value}
          onClick={() => onChange(index)}
        >
          {color && <span className="swatch" style={{ background: color }} />}
          {name}
        </button>
      ))}
    </fieldset>
  );
}

function Item({ item, look, points, busy, unlock, wear }) {
  const short = item.required_points - points;
  // ภาพตัวอย่างเมื่อสวมไอเทมนี้
  const sample = isSet(item) ? { ...look, ...SET_LOOKS[item.asset_ref] } : look;
  return (
    <li>
      <AvatarFigure look={sample} worn={[item.asset_ref]} size={48} />
      <div className="rows__main">
        <strong>{item.title}</strong>
        <small>{item.own?.is_equipped ? 'สวมอยู่' : `เกณฑ์ ${formatNumber(item.required_points)} แต้ม`}</small>
      </div>
      {item.own ? (
        <Button
          variant="secondary"
          busy={busy}
          onClick={() => wear(item)}
          aria-label={`${item.own.is_equipped ? 'ถอด' : 'สวม'} ${item.title}`}
        >
          {item.own.is_equipped ? 'ถอด' : 'สวม'}
        </Button>
      ) : short > 0 ? (
        <Badge>
          <Lock size={13} aria-hidden /> ขาดอีก {formatNumber(short)} แต้ม
        </Badge>
      ) : (
        <Button busy={busy} onClick={() => unlock(item)} aria-label={`ปลดล็อก ${item.title}`}>
          ปลดล็อก
        </Button>
      )}
    </li>
  );
}

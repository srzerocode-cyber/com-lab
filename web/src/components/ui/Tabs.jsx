// แท็บที่จำค่าไว้ในที่อยู่เว็บ (?tab=...) ย้อนกลับแล้วอยู่แท็บเดิม
import { useSearchParams } from 'react-router';

export function useTab(fallback) {
  const [params, setParams] = useSearchParams();
  const setTab = (tab) => setParams({ tab }, { replace: true });
  return [params.get('tab') ?? fallback, setTab];
}

export default function Tabs({ items, value, onChange }) {
  return (
    <div className="tabs" role="group" aria-label="ส่วนของหน้า">
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          aria-pressed={value === item.id}
          onClick={() => onChange(item.id)}
        >
          {item.label}
          {item.count > 0 && <span className="tabs__count">{item.count}</span>}
        </button>
      ))}
    </div>
  );
}

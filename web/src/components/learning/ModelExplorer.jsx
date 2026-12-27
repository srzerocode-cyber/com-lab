// สำรวจโมเดล: หมุน ซูม แยกและรวมชิ้นส่วน เลือกดูคำอธิบาย
import { useEffect, useState } from 'react';
import ModelStage from '@/components/learning/ModelStage';

export default function ModelExplorer({ model }) {
  const [scene, setScene] = useState(null);
  const [found, setFound] = useState([]);
  const [spread, setSpread] = useState(0);
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    scene?.setSpread(spread);
  }, [scene, spread]);
  useEffect(() => {
    scene?.select(selected);
  }, [scene, selected]);
  const part = model.parts.find((item) => item.id === selected);

  return (
    <section className="model">
      <ModelStage
        model={model}
        onPick={setSelected}
        onScene={(newScene, ids) => {
          setScene(newScene);
          setFound(ids);
        }}
      >
        {found.length > 0 && (
          <label className="stage__spread">
            รวม
            <input
              type="range"
              min="0"
              max="1"
              step="0.01"
              value={spread}
              onChange={(e) => setSpread(Number(e.target.value))}
              aria-label="แยกหรือรวมชิ้นส่วน"
            />
            แยก
          </label>
        )}
      </ModelStage>
      <div className="model__side">
        <h2>{model.title}</h2>
        {model.parts.length > 0 ? (
          <>
            <div className="model__detail" aria-live="polite">
              {part ? (
                <>
                  <h3>{part.title}</h3>
                  <p>{part.description || 'ยังไม่มีคำอธิบาย'}</p>
                </>
              ) : (
                <p className="muted">เลือกชิ้นส่วนจากโมเดลหรือรายการด้านล่างเพื่ออ่านคำอธิบาย</p>
              )}
            </div>
            <ul className="part-list">
              {model.parts.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    aria-pressed={item.id === selected}
                    onClick={() => setSelected(item.id === selected ? null : item.id)}
                  >
                    {item.title}
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="muted">โมเดลนี้ยังไม่มีข้อมูลชิ้นส่วน</p>
        )}
      </div>
    </section>
  );
}

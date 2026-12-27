// โมเดลสามมิติของบท เปิดดูทีละโมเดล
import { lazy, Suspense, useState } from 'react';
import { PageLoading } from '@/components/ui/States';

const ModelExplorer = lazy(() => import('@/components/learning/ModelExplorer'));

export default function ModelList({ models }) {
  const [selected, setSelected] = useState(models[0]?.id);
  const model = models.find((item) => item.id === selected);
  if (!model) return null;
  return (
    <section className="section">
      <header>
        <h2>โมเดล 3D ประจำบท</h2>
      </header>
      {models.length > 1 && (
        <ul className="part-list model-tabs">
          {models.map((item) => (
            <li key={item.id}>
              <button type="button" aria-pressed={item.id === selected} onClick={() => setSelected(item.id)}>
                {item.title}
              </button>
            </li>
          ))}
        </ul>
      )}
      <Suspense fallback={<PageLoading />}>
        <ModelExplorer key={model.id} model={model} />
      </Suspense>
    </section>
  );
}

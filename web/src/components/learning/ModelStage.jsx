// กรอบแสดงโมเดล พร้อมปุ่มหมุน ซูม และจัดมุมมอง
import { useEffect, useRef, useState } from 'react';
import { RotateCcw, RotateCw, Scan, ZoomIn, ZoomOut } from 'lucide-react';
import { useLoad } from '@/hooks/useLoad';
import { createModelScene } from '@/components/learning/modelScene';
import { fileUrl } from '@/services/storage';

export default function ModelStage({ model, onPick, onScene, children }) {
  const host = useRef(null);
  const scene = useRef(null);
  const handlers = useRef({});
  handlers.current = { onPick, onScene };
  const [status, setStatus] = useState('loading');
  const { data: url, error } = useLoad(() => fileUrl('models-3d', model.asset_ref), [model.asset_ref]);

  useEffect(() => {
    if (!url) return undefined;
    setStatus('loading');
    try {
      scene.current = createModelScene(host.current, {
        url,
        parts: model.parts,
        onPick: (id) => handlers.current.onPick?.(id),
        onReady: (ids) => {
          setStatus('ready');
          handlers.current.onScene?.(scene.current, ids);
        },
        onError: () => setStatus('error'),
      });
    } catch {
      setStatus('error'); // เครื่องหรือเบราว์เซอร์ไม่รองรับสามมิติ
      return undefined;
    }
    return () => scene.current?.dispose();
  }, [url, model]);

  const failed = error || status === 'error';
  return (
    <div className="stage">
      <div ref={host} className="stage__canvas" />
      {(failed || status === 'loading') && (
        <p className="stage__message">{failed ? 'เปิดโมเดลไม่ได้ ลองโหลดหน้าใหม่' : 'กำลังโหลดโมเดล'}</p>
      )}
      {status === 'ready' && (
        <div className="stage__tools">
          <button type="button" onClick={() => scene.current.rotate(0.4)} aria-label="หมุนซ้าย">
            <RotateCcw size={18} />
          </button>
          <button type="button" onClick={() => scene.current.rotate(-0.4)} aria-label="หมุนขวา">
            <RotateCw size={18} />
          </button>
          <button type="button" onClick={() => scene.current.zoom(0.8)} aria-label="ซูมเข้า">
            <ZoomIn size={18} />
          </button>
          <button type="button" onClick={() => scene.current.zoom(1.25)} aria-label="ซูมออก">
            <ZoomOut size={18} />
          </button>
          <button type="button" onClick={() => scene.current.resetView()} aria-label="มุมมองเริ่มต้น">
            <Scan size={18} />
          </button>
        </div>
      )}
      {status === 'ready' && children}
    </div>
  );
}

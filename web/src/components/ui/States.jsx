// สถานะของหน้า: กำลังโหลด ไม่มีข้อมูล และผิดพลาด
import { CircleAlert } from 'lucide-react';
import Button from '@/components/ui/Button';
import { errorText } from '@/lib/errors';

export function PageLoading() {
  return (
    <div className="loading" role="status">
      <span className="loading__bar" />
      กำลังโหลด
    </div>
  );
}

export function Empty({ icon: Icon, title, text, action }) {
  return (
    <div className="empty">
      {Icon && <Icon size={32} strokeWidth={1.5} aria-hidden />}
      <strong>{title}</strong>
      {text && <p>{text}</p>}
      {action}
    </div>
  );
}

// ครอบข้อมูลที่มาจาก useLoad แสดงสถานะให้เอง
export function Load({ state, children }) {
  if (state.error && !state.data) {
    return (
      <Empty
        icon={CircleAlert}
        title="โหลดข้อมูลไม่ได้"
        text={errorText(state.error)}
        action={
          <Button variant="secondary" onClick={state.reload}>
            ลองใหม่
          </Button>
        }
      />
    );
  }
  if (state.loading || state.data === null) return <PageLoading />;
  return children(state.data);
}

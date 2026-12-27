// หน้าที่แสดงเมื่อเกิดข้อผิดพลาดที่ไม่คาดไว้
import AuthLayout from '@/pages/auth/AuthLayout';
import Button from '@/components/ui/Button';

export default function RouteError() {
  return (
    <AuthLayout title="หน้านี้เปิดไม่ได้" note="โหลดหน้าใหม่อีกครั้ง ถ้ายังไม่ได้ให้กลับไปหน้าหลัก">
      <div className="form">
        <Button className="button--wide" onClick={() => window.location.reload()}>
          โหลดใหม่
        </Button>
        <Button
          variant="secondary"
          className="button--wide"
          onClick={() => {
            window.location.hash = '#/';
            window.location.reload();
          }}
        >
          ไปหน้าหลัก
        </Button>
      </div>
    </AuthLayout>
  );
}

// ไม่พบหน้า
import AuthLayout from '@/pages/auth/AuthLayout';
import Button from '@/components/ui/Button';

export default function NotFound() {
  return (
    <AuthLayout title="ไม่พบหน้านี้" note="ลิงก์อาจถูกเปลี่ยนหรือพิมพ์ผิด">
      <Button to="/" className="button--wide">
        ไปหน้าหลัก
      </Button>
    </AuthLayout>
  );
}

// ลืมรหัสผ่าน: ส่งลิงก์ตั้งรหัสใหม่ไปที่อีเมลของบัญชี
import { useState } from 'react';
import { Link } from 'react-router';
import AuthLayout from '@/pages/auth/AuthLayout';
import Button from '@/components/ui/Button';
import Field from '@/components/ui/Field';
import { useAction } from '@/hooks/useAction';
import { requestPasswordReset } from '@/services/auth';

export default function ForgotPassword() {
  const [username, setUsername] = useState('');
  const [sent, setSent] = useState(false);
  const { busy, act } = useAction();

  const submit = async (event) => {
    event.preventDefault();
    if (await act(() => requestPasswordReset(username))) setSent(true);
  };

  if (sent) {
    return (
      <AuthLayout
        title="ตรวจอีเมลของคุณ"
        note="ถ้าชื่อผู้ใช้ถูกต้อง ระบบส่งลิงก์ตั้งรหัสผ่านใหม่ไปที่อีเมลของบัญชีแล้ว ถ้าไม่พบให้ดูในจดหมายขยะ"
      >
        <Button to="/login" variant="secondary" className="button--wide">
          กลับไปเข้าสู่ระบบ
        </Button>
      </AuthLayout>
    );
  }
  return (
    <AuthLayout title="ลืมรหัสผ่าน" note="กรอกชื่อผู้ใช้ ระบบจะส่งลิงก์ตั้งรหัสผ่านใหม่ไปที่อีเมลของบัญชี">
      <form className="form" onSubmit={submit}>
        <Field
          label="ชื่อผู้ใช้"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          autoComplete="username"
          autoCapitalize="none"
          required
          autoFocus
        />
        <Button type="submit" className="button--wide" busy={busy}>
          ส่งลิงก์
        </Button>
        <Link to="/login" className="auth__link">
          กลับไปเข้าสู่ระบบ
        </Link>
      </form>
    </AuthLayout>
  );
}

// ตั้งรหัสผ่านใหม่ เปิดจากลิงก์ในอีเมลเท่านั้น
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import AuthLayout from '@/pages/auth/AuthLayout';
import Button from '@/components/ui/Button';
import PasswordField from '@/components/ui/PasswordField';
import { PageLoading } from '@/components/ui/States';
import { useAction } from '@/hooks/useAction';
import { supabase } from '@/lib/supabase';
import { setNewPassword } from '@/services/auth';

export default function ResetPassword() {
  const [hasSession, setHasSession] = useState(null);
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const { busy, act } = useAction();
  const navigate = useNavigate();

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setHasSession(Boolean(data.session)));
  }, []);

  const submit = async (event) => {
    event.preventDefault();
    const done = await act(async () => {
      if (password !== again) throw new Error('รหัสผ่านสองช่องไม่ตรงกัน');
      await setNewPassword(password);
      await supabase.auth.signOut();
    }, 'ตั้งรหัสผ่านใหม่แล้ว เข้าสู่ระบบได้เลย');
    if (done) navigate('/login', { replace: true });
  };

  if (hasSession === null) return <PageLoading />;
  if (!hasSession) {
    return (
      <AuthLayout title="ลิงก์ใช้ไม่ได้" note="ลิงก์หมดอายุหรือถูกใช้ไปแล้ว ขอลิงก์ใหม่ได้">
        <Button to="/forgot-password" className="button--wide">
          ขอลิงก์ใหม่
        </Button>
      </AuthLayout>
    );
  }
  return (
    <AuthLayout title="ตั้งรหัสผ่านใหม่">
      <form className="form" onSubmit={submit}>
        <PasswordField
          label="รหัสผ่านใหม่"
          hint="อย่างน้อย 8 ตัวอักษร"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          minLength={8}
          autoComplete="new-password"
          required
        />
        <PasswordField
          label="ยืนยันรหัสผ่านใหม่"
          value={again}
          onChange={(e) => setAgain(e.target.value)}
          minLength={8}
          autoComplete="new-password"
          required
        />
        <Button type="submit" className="button--wide" busy={busy}>
          บันทึกรหัสผ่าน
        </Button>
      </form>
    </AuthLayout>
  );
}

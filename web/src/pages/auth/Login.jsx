// หน้าเข้าสู่ระบบ ใช้ชื่อผู้ใช้และรหัสผ่าน หน้าเดียวทั้ง 3 บทบาท
import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router';
import { useAuth } from '@/app/AuthProvider';
import AuthLayout from '@/pages/auth/AuthLayout';
import Button from '@/components/ui/Button';
import Field from '@/components/ui/Field';
import PasswordField from '@/components/ui/PasswordField';
import { PageLoading } from '@/components/ui/States';
import { errorText } from '@/lib/errors';

export default function Login() {
  const { account, ready, signIn } = useAuth();
  const { state } = useLocation();
  const [form, setForm] = useState({ username: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!ready) return <PageLoading />;
  if (account) {
    const home = `/${account.account_type}`;
    return <Navigate to={state?.from?.startsWith(home) ? state.from : home} replace />;
  }

  const change = (event) => setForm({ ...form, [event.target.name]: event.target.value });
  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await signIn(form.username, form.password);
    } catch (problem) {
      setError(errorText(problem));
      setBusy(false);
    }
  };

  return (
    <AuthLayout title="เข้าสู่ระบบ" note="ใช้ชื่อผู้ใช้ที่ครูหรือผู้ดูแลระบบให้ไว้">
      <form className="form" onSubmit={submit}>
        <Field
          label="ชื่อผู้ใช้"
          name="username"
          value={form.username}
          onChange={change}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
          autoFocus
        />
        <PasswordField
          label="รหัสผ่าน"
          name="password"
          value={form.password}
          onChange={change}
          autoComplete="current-password"
          required
        />
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <Button type="submit" className="button--wide" busy={busy}>
          {busy ? 'กำลังเข้าสู่ระบบ' : 'เข้าสู่ระบบ'}
        </Button>
        <Link to="/forgot-password" className="auth__link">
          ลืมรหัสผ่าน
        </Link>
      </form>
    </AuthLayout>
  );
}

// โครงหน้าเข้าสู่ระบบ: ภาพเต็มจอและกล่องแบบฟอร์ม
import Logo from '@/components/layout/Logo';

export default function AuthLayout({ title, note, children }) {
  return (
    <main className="auth">
      <div className="auth__card">
        <Logo />
        <h1>{title}</h1>
        {note && <p className="muted">{note}</p>}
        {children}
      </div>
    </main>
  );
}

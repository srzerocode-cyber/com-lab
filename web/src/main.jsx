// จุดเริ่มต้นของเว็บ
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/ibm-plex-sans-thai/400.css';
import '@fontsource/ibm-plex-sans-thai/500.css';
import '@fontsource/ibm-plex-sans-thai/600.css';
import '@fontsource/ibm-plex-sans-thai/700.css';
import '@fontsource/plus-jakarta-sans/latin-500.css';
import '@fontsource/plus-jakarta-sans/latin-600.css';
import '@fontsource/plus-jakarta-sans/latin-700.css';
import '@fontsource/plus-jakarta-sans/latin-800.css';
import '@/styles/tokens.css';
import '@/styles/base.css';
import '@/styles/layout.css';
import '@/styles/components.css';
import '@/styles/pages.css';
import '@/styles/lesson.css';
import '@/styles/game.css';
import { isConfigured, supabase } from '@/lib/supabase';
import SetupNeeded from '@/pages/shared/SetupNeeded';

async function start() {
  const root = createRoot(document.getElementById('root'));
  if (!isConfigured) {
    root.render(<SetupNeeded />);
    return;
  }
  // เปิดจากลิงก์ลืมรหัสผ่านในอีเมล: ให้ Supabase อ่านรหัสในลิงก์ก่อน แล้วไปหน้าตั้งรหัสผ่านใหม่
  if (/[#&](access_token|error)=/.test(window.location.hash)) {
    await supabase.auth.getSession();
    window.history.replaceState(null, '', '#/reset-password');
  }
  const { default: App } = await import('@/app/App');
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
start();

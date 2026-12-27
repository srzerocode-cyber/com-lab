// เข้าสู่ระบบ ออกจากระบบ และรหัสผ่าน
import { callFunction, rpc, run, supabase } from '@/lib/supabase';

// เข้าด้วยชื่อผู้ใช้ เซิร์ฟเวอร์เป็นผู้แปลงเป็นอีเมล หน้าเว็บไม่เห็นอีเมล
export async function signIn(username, password) {
  const session = await callFunction('login', { username, password });
  const { error } = await supabase.auth.setSession(session);
  if (error) throw error;
  await rpc('log_access', { p_event: 'login' });
}

export async function signOut() {
  await rpc('log_access', { p_event: 'logout' }).catch(() => {});
  await supabase.auth.signOut({ scope: 'local' });
}

export const requestPasswordReset = (username) => callFunction('forgot-password', { username });

export async function setNewPassword(password) {
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw error;
}

// เปลี่ยนรหัสผ่านต้องยืนยันรหัสเดิมก่อน
export async function changePassword(username, currentPassword, newPassword) {
  try {
    await callFunction('login', { username, password: currentPassword });
  } catch {
    throw new Error('รหัสผ่านปัจจุบันไม่ถูกต้อง');
  }
  await setNewPassword(newPassword);
}

// บัญชีของผู้ที่เข้าสู่ระบบ ฐานข้อมูลให้ครูและ Admin เห็นบัญชีประเภทตนเพียงบัญชีเดียว
export async function getMyAccount() {
  const fields = 'id, account_type, username, display_name, cover_ref';
  const staff = await run(
    supabase
      .from('account')
      .select(fields)
      .in('account_type', ['admin', 'teacher'])
      .order('account_type')
      .limit(1),
  );
  if (staff.length) return staff[0];
  const students = await run(supabase.from('account').select(fields).limit(1));
  return students[0] ?? null;
}

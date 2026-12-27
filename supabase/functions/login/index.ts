// เข้าสู่ระบบด้วยชื่อผู้ใช้ แปลงเป็นอีเมลที่เซิร์ฟเวอร์ ไม่ส่งอีเมลกลับไปหน้าเว็บ
import { check, readText, serve, server, UserError, visitor } from '../_shared/server.ts';

serve(async (body) => {
  const username = readText(body.username, 50);
  const password = typeof body.password === 'string' ? body.password.slice(0, 200) : '';
  // ใช้ข้อความเดียวกันทุกกรณี เพื่อไม่บอกว่าชื่อผู้ใช้ใดมีอยู่จริง
  const wrong = new UserError('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง', 401);
  if (!username || !password) throw wrong;

  const email = check(await server.rpc('login_email', { p_username: username }));
  const { data, error } = await visitor().auth.signInWithPassword({
    email: email ?? 'nobody@comlab.invalid',
    password,
  });
  if (error?.status === 429) throw new UserError('ลองหลายครั้งเกินไป รอสักครู่แล้วลองใหม่', 429);
  if (error || !data.session) throw wrong;
  return {
    access_token: data.session.access_token,
    refresh_token: data.session.refresh_token,
  };
});

// ส่งลิงก์ตั้งรหัสผ่านใหม่ไปที่อีเมลของบัญชี ตอบเหมือนกันไม่ว่าพบบัญชีหรือไม่
import { check, readText, serve, server, visitor } from '../_shared/server.ts';

// ที่อยู่หน้าเว็บ หน้าเว็บจะพาไปตั้งรหัสผ่านใหม่เอง
const siteUrl = Deno.env.get('SITE_URL') ?? 'http://127.0.0.1:5500/live/index.html';

serve(async (body) => {
  const username = readText(body.username, 50);
  const email = username ? check(await server.rpc('login_email', { p_username: username })) : null;
  if (email) {
    const { error } = await visitor().auth.resetPasswordForEmail(email, {
      redirectTo: siteUrl,
    });
    if (error) console.error(error.message);
  }
  return { sent: true };
});

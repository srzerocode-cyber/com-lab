// จัดการบัญชี: Admin สร้างครู ครูสร้างนักเรียน อ่านและแก้อีเมล
import { check, readIds, readText, requireUser, serve, server, UserError } from '../_shared/server.ts';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
function readEmail(value: unknown) {
  const email = readText(value, 254).toLowerCase();
  if (!EMAIL.test(email)) throw new UserError('รูปแบบอีเมลไม่ถูกต้อง');
  return email;
}

serve(async (body, request) => {
  const { id: actor, asUser } = await requireUser(request);

  if (body.action === 'create') {
    // ครูเห็นบัญชีครูเฉพาะของตน นักเรียนไม่เห็นเลย จึงใช้ตรวจบทบาทได้ก่อนสร้าง
    const staff = check(
      await asUser.from('account').select('id').in('account_type', ['admin', 'teacher']).limit(1),
    );
    if (!staff?.length) throw new UserError('ไม่มีสิทธิ์สร้างบัญชี', 403);

    const username = readText(body.username, 50).toLowerCase();
    const displayName = readText(body.display_name, 150);
    const email = readEmail(body.email);
    const password = typeof body.password === 'string' ? body.password : '';
    if (!/^[a-z0-9][a-z0-9._-]{2,49}$/.test(username)) throw new UserError('ชื่อผู้ใช้ไม่ถูกต้อง');
    if (!displayName) throw new UserError('กรอกชื่อและนามสกุล');
    if (password.length < 8 || password.length > 72) throw new UserError('รหัสผ่านต้องยาว 8 ถึง 72 ตัวอักษร');
    if (check(await server.rpc('login_email', { p_username: username })))
      throw new UserError('ชื่อผู้ใช้นี้ถูกใช้แล้ว');

    const { data, error } = await server.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
    if (error?.code === 'email_exists') throw new UserError('อีเมลนี้ถูกใช้แล้ว');
    if (error) throw new UserError('สร้างบัญชีไม่ได้ ตรวจอีเมลและรหัสผ่านแล้วลองใหม่');
    try {
      return {
        id: check(
          await server.rpc('create_account', {
            p_actor: actor,
            p_new_user: data.user.id,
            p_username: username,
            p_display_name: displayName,
          }),
        ),
      };
    } catch (problem) {
      await server.auth.admin.deleteUser(data.user.id); // ไม่ทิ้งผู้ใช้ค้างเมื่อบันทึกบัญชีไม่สำเร็จ
      throw problem;
    }
  }

  // อีเมลอ่านและแก้ได้เฉพาะบัญชีที่ตนดูแล ฐานข้อมูลเป็นผู้ตัดสิน
  const [accountId] = readIds(body, 'account_id');
  const target = check(
    await server.rpc('managed_auth_user', {
      p_actor: actor,
      p_account_id: accountId,
    }),
  );
  if (!target) throw new UserError('ไม่มีสิทธิ์จัดการบัญชีนี้', 403);

  if (body.action === 'get-email') {
    const { data, error } = await server.auth.admin.getUserById(target);
    if (error) throw error;
    return { email: data.user.email ?? '' };
  }
  if (body.action === 'set-email') {
    const { error } = await server.auth.admin.updateUserById(target, {
      email: readEmail(body.email),
      email_confirm: true,
    });
    if (error?.code === 'email_exists') throw new UserError('อีเมลนี้ถูกใช้แล้ว');
    if (error) throw error;
    return { saved: true };
  }
  throw new UserError('คำขอไม่ถูกต้อง');
});

// ข้อมูลส่วนตัว: รูป ชื่อที่แสดง และรหัสผ่าน ครูใช้รูปถ่าย นักเรียนใช้อวตาร
import { useRef, useState } from 'react';
import { Camera, Shirt, Trash2 } from 'lucide-react';
import { useAuth } from '@/app/AuthProvider';
import { ROLE_NAME } from '@/app/menu';
import PageHeader from '@/components/layout/PageHeader';
import AvatarFigure from '@/components/learning/avatar/AvatarFigure';
import Button from '@/components/ui/Button';
import Field from '@/components/ui/Field';
import { ConfirmModal } from '@/components/ui/Modal';
import PasswordField from '@/components/ui/PasswordField';
import UserPhoto from '@/components/ui/UserPhoto';
import { useAction } from '@/hooks/useAction';
import { useLoad } from '@/hooks/useLoad';
import { updateAccount } from '@/services/accounts';
import { changePassword } from '@/services/auth';
import { getWardrobe } from '@/services/rewards';
import { removeFile, uploadFile } from '@/services/storage';

const NO_PASSWORD = { current: '', next: '', again: '' };

export default function Profile() {
  const { account, refresh } = useAuth();
  const [name, setName] = useState(account.display_name);
  const [password, setPassword] = useState(NO_PASSWORD);
  const { busy, act } = useAction();

  const saveName = (event) => {
    event.preventDefault();
    act(async () => {
      await updateAccount(account.id, { display_name: name.trim() });
      await refresh();
    }, 'บันทึกชื่อแล้ว');
  };

  const savePassword = async (event) => {
    event.preventDefault();
    const done = await act(async () => {
      if (password.next !== password.again) throw new Error('รหัสผ่านใหม่สองช่องไม่ตรงกัน');
      await changePassword(account.username, password.current, password.next);
    }, 'เปลี่ยนรหัสผ่านแล้ว');
    if (done) setPassword(NO_PASSWORD);
  };
  const typePassword = (event) => setPassword({ ...password, [event.target.name]: event.target.value });

  return (
    <>
      <PageHeader title="ข้อมูลส่วนตัว" />
      <section className="panel panel--form">
        <div className="profile-card">
          {account.account_type === 'student' ? <StudentAvatar /> : <TeacherPhoto />}
          <div>
            <h2>{account.display_name}</h2>
            <p className="muted">
              {ROLE_NAME[account.account_type]} ชื่อผู้ใช้ {account.username}
            </p>
          </div>
        </div>
        <form className="form" onSubmit={saveName}>
          <Field
            label="ชื่อที่แสดง"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={150}
            required
          />
          <div>
            <Button type="submit" busy={busy} disabled={!name.trim() || name.trim() === account.display_name}>
              บันทึกชื่อ
            </Button>
          </div>
        </form>
      </section>
      <section className="panel panel--form">
        <header>
          <h2>เปลี่ยนรหัสผ่าน</h2>
        </header>
        <form className="form" onSubmit={savePassword}>
          <input
            type="text"
            name="username"
            value={account.username}
            autoComplete="username"
            readOnly
            hidden
          />
          <PasswordField
            label="รหัสผ่านปัจจุบัน"
            name="current"
            value={password.current}
            onChange={typePassword}
            autoComplete="current-password"
            required
          />
          <PasswordField
            label="รหัสผ่านใหม่"
            hint="อย่างน้อย 8 ตัวอักษร"
            name="next"
            value={password.next}
            onChange={typePassword}
            minLength={8}
            autoComplete="new-password"
            required
          />
          <PasswordField
            label="ยืนยันรหัสผ่านใหม่"
            name="again"
            value={password.again}
            onChange={typePassword}
            minLength={8}
            autoComplete="new-password"
            required
          />
          <div>
            <Button type="submit" busy={busy}>
              เปลี่ยนรหัสผ่าน
            </Button>
          </div>
        </form>
      </section>
    </>
  );
}

// นักเรียนเปลี่ยนรูปไม่ได้ ไปแต่งอวตารแทน
function StudentAvatar() {
  const { data } = useLoad(getWardrobe);
  return (
    <div className="profile-card__photo">
      <AvatarFigure look={data?.look} worn={data?.worn} size={96} portrait />
      <Button variant="secondary" icon={Shirt} to="/student/avatar">
        แต่งอวตาร
      </Button>
    </div>
  );
}

// ครูเปลี่ยนรูปหรือลบรูปปัจจุบันได้
function TeacherPhoto() {
  const { account, refresh } = useAuth();
  const { busy, act } = useAction();
  const [confirm, setConfirm] = useState(false);
  const fileInput = useRef(null);

  // บันทึกรูปใหม่ (null = ไม่มีรูป) แล้วลบไฟล์เดิม
  const savePhoto = async (path) => {
    await updateAccount(account.id, { cover_ref: path });
    if (account.cover_ref) await removeFile('profile-covers', account.cover_ref);
    await refresh();
  };
  const change = (event) => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    act(async () => {
      if (file.size > 2 * 1024 * 1024) throw new Error('รูปใหญ่เกิน 2 MB');
      await savePhoto(await uploadFile('profile-covers', account.id, file));
    }, 'เปลี่ยนรูปแล้ว');
  };
  const remove = async () => {
    await act(() => savePhoto(null), 'ลบรูปแล้ว');
    setConfirm(false);
  };

  return (
    <div className="profile-card__photo">
      <UserPhoto name={account.display_name} path={account.cover_ref} size={96} />
      <div className="inline">
        <Button variant="secondary" icon={Camera} busy={busy} onClick={() => fileInput.current.click()}>
          {account.cover_ref ? 'เปลี่ยนรูป' : 'เพิ่มรูป'}
        </Button>
        {account.cover_ref && (
          <Button variant="secondary" icon={Trash2} busy={busy} onClick={() => setConfirm(true)}>
            ลบรูป
          </Button>
        )}
      </div>
      <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={change} />
      {confirm && (
        <ConfirmModal
          title="ลบรูปโปรไฟล์"
          text="รูปปัจจุบันจะถูกลบ และแสดงตัวอักษรแรกของชื่อแทน"
          confirmLabel="ลบรูป"
          danger
          busy={busy}
          onConfirm={remove}
          onClose={() => setConfirm(false)}
        />
      )}
    </div>
  );
}

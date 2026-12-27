// จัดการบัญชี: ค้นหา เพิ่ม แก้ไข ระงับ ใช้ทั้ง Admin (ครู) และครู (นักเรียน)
import { useState } from 'react';
import { Plus, Users } from 'lucide-react';
import { useAuth } from '@/app/AuthProvider';
import PageHeader from '@/components/layout/PageHeader';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import Field from '@/components/ui/Field';
import Modal, { ConfirmModal } from '@/components/ui/Modal';
import PasswordField from '@/components/ui/PasswordField';
import { Empty, Load } from '@/components/ui/States';
import { useAction } from '@/hooks/useAction';
import { useLoad } from '@/hooks/useLoad';
import {
  createAccount,
  getEmail,
  listAccounts,
  setAccountStatus,
  setEmail,
  updateAccount,
} from '@/services/accounts';

export default function AccountManager({ type, title, noun }) {
  const { account: me } = useAuth();
  const [query, setQuery] = useState('');
  const [dialog, setDialog] = useState(null);
  const { busy, act } = useAction();
  const state = useLoad(() => listAccounts(type), [type]);
  const close = () => setDialog(null);
  const saved = () => {
    close();
    state.reload();
  };
  const toggleStatus = async (account) => {
    const next = account.status === 'active' ? 'suspended' : 'active';
    const done = await act(
      () => setAccountStatus(account.id, next),
      next === 'active' ? 'เปิดบัญชีแล้ว' : 'ระงับบัญชีแล้ว',
    );
    close();
    if (done) state.reload();
  };
  // ครูแก้ได้เฉพาะนักเรียนที่ตนสร้าง Admin แก้ครูได้ทุกคน
  const canManage = (account) => me.account_type === 'admin' || account.created_by === me.id;

  return (
    <>
      <PageHeader
        title={title}
        actions={
          <Button icon={Plus} onClick={() => setDialog({ type: 'create' })}>
            เพิ่ม{noun}
          </Button>
        }
      />
      <Load state={state}>
        {(accounts) => {
          const text = query.trim().toLowerCase();
          const shown = accounts.filter(
            (a) => a.display_name.toLowerCase().includes(text) || a.username.includes(text),
          );
          return (
            <>
              <input
                type="search"
                className="search-input"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="ค้นหาชื่อหรือชื่อผู้ใช้"
                aria-label={`ค้นหา${noun}`}
              />
              {shown.length ? (
                <ul className="rows">
                  {shown.map((account) => (
                    <li key={account.id}>
                      <div className="rows__main">
                        <strong>{account.display_name}</strong>
                        <small>{account.username}</small>
                      </div>
                      <Badge tone={account.status === 'active' ? 'good' : 'bad'}>
                        {account.status === 'active' ? 'ใช้งานได้' : 'ถูกระงับ'}
                      </Badge>
                      {canManage(account) ? (
                        <span className="inline inline--tight">
                          <Button variant="quiet" onClick={() => setDialog({ type: 'edit', account })}>
                            แก้ไข
                          </Button>
                          <Button
                            variant="quiet"
                            busy={busy}
                            onClick={() =>
                              account.status === 'active'
                                ? setDialog({ type: 'suspend', account })
                                : toggleStatus(account)
                            }
                          >
                            {account.status === 'active' ? 'ระงับ' : 'เปิดบัญชี'}
                          </Button>
                        </span>
                      ) : (
                        <small className="muted">ครูคนอื่นเป็นผู้สร้าง</small>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty icon={Users} title={text ? `ไม่พบ${noun}ที่ค้นหา` : `ยังไม่มี${noun}`} />
              )}
            </>
          );
        }}
      </Load>
      {dialog?.type === 'create' && <CreateForm noun={noun} onClose={close} onSaved={saved} />}
      {dialog?.type === 'edit' && <EditForm account={dialog.account} onClose={close} onSaved={saved} />}
      {dialog?.type === 'suspend' && (
        <ConfirmModal
          title="ระงับบัญชี"
          text={`${dialog.account.display_name} จะเข้าใช้งานไม่ได้จนกว่าจะเปิดบัญชีอีกครั้ง`}
          confirmLabel="ระงับบัญชี"
          danger
          busy={busy}
          onConfirm={() => toggleStatus(dialog.account)}
          onClose={close}
        />
      )}
    </>
  );
}

function CreateForm({ noun, onClose, onSaved }) {
  const [form, setForm] = useState({ display_name: '', username: '', email: '', password: '' });
  const { busy, act } = useAction();
  const change = (event) => setForm({ ...form, [event.target.name]: event.target.value });
  const submit = async (event) => {
    event.preventDefault();
    if (await act(() => createAccount(form), `เพิ่ม${noun}แล้ว`)) onSaved();
  };
  return (
    <Modal title={`เพิ่ม${noun}`} onClose={onClose}>
      <form className="form" onSubmit={submit} autoComplete="off">
        <Field
          label="ชื่อและนามสกุล"
          name="display_name"
          value={form.display_name}
          onChange={change}
          maxLength={150}
          required
          autoFocus
        />
        <Field
          label="ชื่อผู้ใช้"
          hint="ใช้ a-z, 0-9, จุด ขีด หรือขีดล่าง 3 ถึง 50 ตัว"
          name="username"
          value={form.username}
          onChange={(e) => setForm({ ...form, username: e.target.value.toLowerCase() })}
          pattern="[a-z0-9][a-z0-9._\-]{2,49}"
          autoCapitalize="none"
          autoComplete="off"
          required
        />
        <Field
          label="อีเมล"
          hint="ใช้รับลิงก์ตั้งรหัสผ่านใหม่ ต้องไม่ซ้ำกับบัญชีอื่น"
          type="email"
          name="email"
          value={form.email}
          onChange={change}
          autoComplete="off"
          required
        />
        <PasswordField
          label="รหัสผ่านเริ่มต้น"
          hint="อย่างน้อย 8 ตัวอักษร เจ้าของบัญชีเปลี่ยนเองได้ภายหลัง"
          name="password"
          value={form.password}
          onChange={change}
          minLength={8}
          autoComplete="new-password"
          required
        />
        <footer className="modal__footer">
          <Button variant="secondary" onClick={onClose}>
            ยกเลิก
          </Button>
          <Button type="submit" busy={busy}>
            เพิ่ม{noun}
          </Button>
        </footer>
      </form>
    </Modal>
  );
}

function EditForm({ account, onClose, onSaved }) {
  const email = useLoad(async () => (await getEmail(account.id)).email, [account.id]);
  return (
    <Modal title={`แก้ไข ${account.username}`} onClose={onClose}>
      <Load state={email}>
        {(current) => (
          <EditFields account={account} currentEmail={current} onClose={onClose} onSaved={onSaved} />
        )}
      </Load>
    </Modal>
  );
}

function EditFields({ account, currentEmail, onClose, onSaved }) {
  const [name, setName] = useState(account.display_name);
  const [email, setEmailText] = useState(currentEmail);
  const { busy, act } = useAction();
  const submit = async (event) => {
    event.preventDefault();
    const done = await act(async () => {
      if (email.trim() !== currentEmail) await setEmail(account.id, email.trim());
      if (name.trim() !== account.display_name)
        await updateAccount(account.id, { display_name: name.trim() });
    }, 'บันทึกบัญชีแล้ว');
    if (done) onSaved();
  };
  return (
    <form className="form" onSubmit={submit}>
      <Field
        label="ชื่อและนามสกุล"
        value={name}
        onChange={(e) => setName(e.target.value)}
        maxLength={150}
        required
      />
      <Field
        label="อีเมล"
        type="email"
        value={email}
        onChange={(e) => setEmailText(e.target.value)}
        required
      />
      <footer className="modal__footer">
        <Button variant="secondary" onClick={onClose}>
          ยกเลิก
        </Button>
        <Button type="submit" busy={busy}>
          บันทึก
        </Button>
      </footer>
    </form>
  );
}

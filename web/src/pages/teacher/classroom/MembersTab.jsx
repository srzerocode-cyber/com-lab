// นักเรียนในห้อง: ค้นหา เพิ่มเข้า และนำออก
import { useState } from 'react';
import { Search, UserMinus, Users } from 'lucide-react';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import { ConfirmModal } from '@/components/ui/Modal';
import { Empty, Load } from '@/components/ui/States';
import { useAction } from '@/hooks/useAction';
import { useLoad } from '@/hooks/useLoad';
import { formatDate } from '@/lib/format';
import { addStudent, listMembers, removeStudent, searchStudents } from '@/services/classrooms';

export default function MembersTab({ room, archived }) {
  const [query, setQuery] = useState('');
  const [found, setFound] = useState(null);
  const [removing, setRemoving] = useState(null);
  const { busy, act } = useAction();
  const state = useLoad(() => listMembers(room.id), [room.id]);

  const search = async (event) => {
    event?.preventDefault();
    await act(async () => setFound(await searchStudents(room.id, query)));
  };
  const add = async (student) => {
    if (await act(() => addStudent(room.id, student.username), `เพิ่ม ${student.display_name} แล้ว`)) {
      setFound((old) => old.map((s) => (s.username === student.username ? { ...s, in_classroom: true } : s)));
      state.reload();
    }
  };
  const remove = async () => {
    const done = await act(() => removeStudent(removing.id), 'นำออกจากห้องแล้ว');
    setRemoving(null);
    if (done) state.reload();
  };

  return (
    <>
      {!archived && (
        <section className="panel stack">
          <form className="search" onSubmit={search}>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              minLength={3}
              placeholder="ชื่อหรือชื่อผู้ใช้ อย่างน้อย 3 ตัวอักษร"
              aria-label="ค้นหานักเรียนเพื่อเพิ่มเข้าห้อง"
              required
            />
            <Button type="submit" icon={Search} busy={busy}>
              ค้นหา
            </Button>
          </form>
          {found &&
            (found.length ? (
              <ul className="rows rows--plain">
                {found.map((student) => (
                  <li key={student.username}>
                    <div className="rows__main">
                      <strong>{student.display_name}</strong>
                      <small>{student.username}</small>
                    </div>
                    {student.in_classroom ? (
                      <Badge tone="good">อยู่ในห้องแล้ว</Badge>
                    ) : (
                      <Button variant="secondary" busy={busy} onClick={() => add(student)}>
                        เพิ่มเข้าห้อง
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">ไม่พบนักเรียน ถ้ายังไม่มีบัญชีให้สร้างที่เมนูนักเรียนก่อน</p>
            ))}
        </section>
      )}
      <Load state={state}>
        {(members) => {
          const current = members.filter((m) => !m.left_at);
          const left = members.filter((m) => m.left_at);
          return (
            <>
              {current.length ? (
                <ul className="rows">
                  {current.map((member) => (
                    <li key={member.id}>
                      <div className="rows__main">
                        <strong>{member.student?.display_name}</strong>
                        <small>
                          {member.student?.username} เข้าห้อง {formatDate(member.joined_at)}
                        </small>
                      </div>
                      {member.student?.status === 'suspended' && <Badge tone="bad">ถูกระงับ</Badge>}
                      {!archived && (
                        <Button variant="quiet" icon={UserMinus} onClick={() => setRemoving(member)}>
                          นำออก
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty icon={Users} title="ยังไม่มีนักเรียนในห้อง" text="ค้นหาชื่อนักเรียนด้านบนเพื่อเพิ่มเข้าห้อง" />
              )}
              {left.length > 0 && (
                <p className="muted">ออกจากห้องแล้ว: {left.map((m) => m.student?.display_name).join(', ')}</p>
              )}
            </>
          );
        }}
      </Load>
      {removing && (
        <ConfirmModal
          title="นำนักเรียนออกจากห้อง"
          text={`${removing.student?.display_name} จะไม่เห็นห้องนี้ ผลเรียนเดิมยังอยู่ และเพิ่มกลับเข้ามาเรียนต่อได้`}
          confirmLabel="นำออก"
          danger
          busy={busy}
          onConfirm={remove}
          onClose={() => setRemoving(null)}
        />
      )}
    </>
  );
}

// หน้าหลักครู: สิ่งที่ต้องทำ และห้องเรียนที่เปิดอยู่
import { Link } from 'react-router';
import { ClipboardList, FileCheck, Plus, School, TriangleAlert, Users } from 'lucide-react';
import { useAuth } from '@/app/AuthProvider';
import RoomCard from '@/components/RoomCard';
import { teacherRoomLinks } from '@/lib/roomLinks';
import Welcome from '@/components/layout/Welcome';
import Metrics from '@/components/ui/Metrics';
import Button from '@/components/ui/Button';
import { Empty, Load } from '@/components/ui/States';
import { useLoad } from '@/hooks/useLoad';
import { run, supabase } from '@/lib/supabase';
import { listPostTestTodo, listWaitingAttempts } from '@/services/assessments';
import { listAssignments, listWorkToReview } from '@/services/assignments';
import { listClassrooms } from '@/services/classrooms';

const countBy = (rows, key) =>
  rows.reduce((map, row) => map.set(row[key], (map.get(row[key]) ?? 0) + 1), new Map());

export default function Dashboard() {
  const { account } = useAuth();
  const state = useLoad(async () => {
    const [rooms, work, assignments, attempts, tests, drafts, members] = await Promise.all([
      listClassrooms(),
      listWorkToReview(),
      listAssignments(),
      listWaitingAttempts(),
      run(supabase.from('assessment').select('id, title')),
      listPostTestTodo(),
      run(supabase.from('enrollment').select('classroom_id').is('left_at', null)),
    ]);
    const open = rooms.filter((room) => room.state === 'active');
    return {
      open,
      work: countBy(work, 'assignment_id'),
      assignments,
      attempts: countBy(attempts, 'assessment_id'),
      tests,
      drafts,
      members: countBy(members, 'classroom_id'),
    };
  });

  return (
    <>
      <Welcome
        name={account.display_name}
        note="ครู ภาพรวมห้องเรียนของคุณ"
        actions={
          <Button icon={Plus} variant="secondary" to="/teacher/classrooms?new=1">
            สร้างห้องเรียน
          </Button>
        }
      />
      <Load state={state}>
        {({ open, work, assignments, attempts, tests, drafts, members }) => {
          const todo = [
            ...[...work].map(([id, count]) => ({
              key: `w${id}`,
              icon: ClipboardList,
              to: `/teacher/assignments/${id}`,
              title: `ตรวจงาน ${assignments.find((a) => a.id === id)?.title ?? ''}`,
              note: `รอตรวจ ${count} คน`,
            })),
            ...[...attempts].map(([id, count]) => ({
              key: `t${id}`,
              icon: FileCheck,
              to: `/teacher/assessments/${id}?tab=results`,
              title: `ให้คะแนน ${tests.find((t) => t.id === id)?.title ?? ''}`,
              note: `รอตรวจ ${count} คน`,
            })),
            // บทถัดไปจะไม่เปิดจนกว่าครูจะเปิดหรือไม่ใช้ชุดหลังเรียน
            ...drafts
              .filter((d) => d.students_waiting > 0 && open.some((room) => room.id === d.classroom_id))
              .map((d) => ({
                key: `d${d.assessment_id}`,
                icon: TriangleAlert,
                to: `/teacher/assessments/${d.assessment_id}`,
                title: `เปิดแบบทดสอบหลังเรียน ${d.lesson_title}`,
                note: `นักเรียน ${d.students_waiting} คนอ่านจบแล้วและรอบทถัดไป`,
              })),
          ];
          return (
            <>
              <Metrics
                items={[
                  { to: '/teacher/classrooms', icon: School, label: 'ห้องที่เปิด', value: open.length },
                  {
                    to: '/teacher/students',
                    icon: Users,
                    label: 'นักเรียนในห้องที่เปิด',
                    value: open.reduce((sum, room) => sum + (members.get(room.id) ?? 0), 0),
                  },
                  {
                    to: '/teacher/tracking',
                    icon: FileCheck,
                    label: 'งานและข้อสอบรอตรวจ',
                    value: [...work.values(), ...attempts.values()].reduce((sum, count) => sum + count, 0),
                  },
                ]}
              />
              <section className="section">
                <header>
                  <h2>สิ่งที่ต้องทำ</h2>
                </header>
                {todo.length ? (
                  <ul className="rows">
                    {todo.map(({ key, icon: Icon, to, title, note }) => (
                      <li key={key}>
                        <Icon size={20} className="muted" aria-hidden />
                        <div className="rows__main">
                          <Link to={to}>{title}</Link>
                          <small>{note}</small>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="muted">ไม่มีงานรอตรวจ</p>
                )}
              </section>
              <section className="section">
                <header>
                  <h2>ห้องเรียนที่เปิดอยู่</h2>
                </header>
                {open.length ? (
                  <ul className="room-grid">
                    {open.map((room) => (
                      <RoomCard
                        key={room.id}
                        room={room}
                        to={`/teacher/classrooms/${room.id}`}
                        shortcuts={teacherRoomLinks(room.id)}
                        note={`นักเรียน ${members.get(room.id) ?? 0} คน`}
                      />
                    ))}
                  </ul>
                ) : (
                  <Empty
                    icon={School}
                    title="ยังไม่มีห้องเรียน"
                    text="สร้างห้องแล้วเพิ่มบทเรียนและนักเรียนเข้าห้อง"
                    action={
                      <Button icon={Plus} to="/teacher/classrooms?new=1">
                        สร้างห้องเรียน
                      </Button>
                    }
                  />
                )}
              </section>
            </>
          );
        }}
      </Load>
    </>
  );
}

// หน้าหลักนักเรียน: เรียนต่อ ทางลัด งานที่ต้องส่ง และความก้าวหน้า
import { Link } from 'react-router';
import { ArrowRight, BookOpen, ChartPie, ChevronRight, ClipboardList, School } from 'lucide-react';
import { useAuth } from '@/app/AuthProvider';
import AssignmentRows from '@/components/AssignmentRows';
import ClassroomPicker, { useClassroom } from '@/components/ClassroomPicker';
import { isLessonDone } from '@/components/learning/LessonPath';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import Sprite from '@/components/ui/Sprite';
import { Empty, Load } from '@/components/ui/States';
import Welcome from '@/components/layout/Welcome';
import { useLoad } from '@/hooks/useLoad';
import { listMyAssignments, listRoomsWithLessons } from '@/services/studentHome';

const SHORTCUTS = [
  { to: '/student/lessons', sprite: 'book', title: 'บทเรียน', text: 'เนื้อหาในห้องเรียน' },
  { to: '/student/tests', sprite: 'chip', title: 'แบบทดสอบ', text: 'ก่อนเรียนและหลังเรียน' },
  { to: '/student/games', sprite: 'gamepad', title: 'เกมการเรียนรู้', text: 'ภารกิจช่างคอมจิ๋ว' },
];

export default function Dashboard() {
  const { account } = useAuth();
  const state = useLoad(async () => {
    const [rooms, assignments] = await Promise.all([listRoomsWithLessons(), listMyAssignments()]);
    return { rooms: rooms.filter((r) => r.state === 'active'), assignments };
  });
  const [room, setRoom] = useClassroom(state.data?.rooms, 'classroom_id');

  return (
    <>
      <Welcome name={account.display_name} note="พร้อมเรียนรู้และทำภารกิจวันนี้หรือยัง" />
      <Load state={state}>
        {({ rooms, assignments }) =>
          room ? (
            <>
              {rooms.length > 1 && (
                <ClassroomPicker
                  rooms={rooms}
                  idKey="classroom_id"
                  value={room.classroom_id}
                  onChange={setRoom}
                />
              )}
              <Continue room={room} />
              <nav className="shortcuts" aria-label="ทางลัด">
                {SHORTCUTS.map(({ to, sprite, title, text }) => (
                  <Link key={to} to={to}>
                    <Sprite name={sprite} />
                    <span>
                      <strong>{title}</strong>
                      <small>{text}</small>
                    </span>
                    <ChevronRight size={18} aria-hidden />
                  </Link>
                ))}
              </nav>
              <div className="two-columns">
                <Todo rooms={rooms} assignments={assignments} />
                <Overview lessons={room.lessons} />
              </div>
            </>
          ) : (
            <Empty icon={School} title="ยังไม่มีห้องเรียน" text="ครูจะเป็นผู้เพิ่มคุณเข้าห้อง เมื่อเข้าแล้วห้องจะแสดงที่นี่" />
          )
        }
      </Load>
    </>
  );
}

// บทที่กำลังเรียนอยู่ของห้อง
function Continue({ room }) {
  const next = room.lessons.find((l) => l.is_unlocked && !isLessonDone(l));
  const number = room.lessons.indexOf(next) + 1;
  return (
    <section className="hero">
      <div>
        <span className="hero__label">
          <BookOpen size={16} aria-hidden /> {room.title}
        </span>
        <h2>
          {next
            ? `บทที่ ${number} ${next.title}`
            : room.lessons.length
              ? 'เรียนครบทุกบทที่เปิดแล้ว'
              : 'ครูยังไม่เพิ่มบทเรียนในห้องนี้'}
        </h2>
        {next ? (
          <Button
            icon={ArrowRight}
            to={`/student/classrooms/${room.classroom_id}/lessons/${next.lesson_release_id}`}
          >
            {next.completed_at ? 'ทำต่อ' : 'เข้าเรียน'}
          </Button>
        ) : (
          <Button to={`/student/classrooms/${room.classroom_id}`}>เปิดห้องเรียน</Button>
        )}
      </div>
    </section>
  );
}

function Todo({ rooms, assignments }) {
  const active = new Set(rooms.map((r) => r.classroom_id));
  const todo = assignments
    .filter((a) => a.status.id === 'todo' && active.has(a.classroom_id))
    .sort((a, b) => a.due_at.localeCompare(b.due_at));
  return (
    <section className="panel">
      <header>
        <h2>
          <ClipboardList size={20} aria-hidden /> งานที่ต้องส่ง <Badge>{todo.length}</Badge>
        </h2>
        <Link to="/student/assignments">ดูทั้งหมด</Link>
      </header>
      {todo.length ? <AssignmentRows items={todo.slice(0, 4)} /> : <p className="muted">ไม่มีงานค้าง</p>}
    </section>
  );
}

// วงแหวนความก้าวหน้า นับจากบทที่ครูเพิ่มในห้อง
function Overview({ lessons }) {
  const done = lessons.filter(isLessonDone).length;
  const learning = lessons.filter((l) => l.is_unlocked && !isLessonDone(l)).length;
  const degrees = (count) => `${(360 * count) / Math.max(1, lessons.length)}deg`;
  return (
    <section className="panel">
      <header>
        <h2>
          <ChartPie size={20} aria-hidden /> ความก้าวหน้า
        </h2>
        <Link to="/student/results">ดูผลการเรียน</Link>
      </header>
      <div className="overview">
        <div className="ring" style={{ '--done': degrees(done), '--learning': degrees(done + learning) }}>
          <strong>{lessons.length ? Math.round((100 * done) / lessons.length) : 0}%</strong>
        </div>
        <dl>
          <dt className="is-done">ผ่านแล้ว</dt>
          <dd>{done} บท</dd>
          <dt className="is-learning">กำลังเรียน</dt>
          <dd>{learning} บท</dd>
          <dt>ยังไม่เปิด</dt>
          <dd>{lessons.length - done - learning} บท</dd>
        </dl>
      </div>
    </section>
  );
}

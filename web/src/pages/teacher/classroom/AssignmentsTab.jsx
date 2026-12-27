// งานในห้องและจำนวนที่ส่ง
import { useState } from 'react';
import { Link } from 'react-router';
import { ClipboardList, Plus } from 'lucide-react';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import { Empty, Load } from '@/components/ui/States';
import { useLoad } from '@/hooks/useLoad';
import { formatDateTime } from '@/lib/format';
import AssignmentForm from '@/pages/teacher/classroom/AssignmentForm';
import { listAssignments, listWorkOf } from '@/services/assignments';

export default function AssignmentsTab({ room, archived }) {
  const [adding, setAdding] = useState(false);
  const state = useLoad(async () => {
    const items = await listAssignments(room.id);
    const work = await listWorkOf(items.map((item) => item.id));
    return items.map((item) => {
      const mine = work.filter((w) => w.assignment_id === item.id);
      return { ...item, submitted: mine.length, waiting: mine.filter((w) => w.state === 'submitted').length };
    });
  }, [room.id]);
  const button = !archived && (
    <Button icon={Plus} onClick={() => setAdding(true)}>
      มอบหมายงาน
    </Button>
  );
  return (
    <Load state={state}>
      {(items) => (
        <section className="section">
          <header>
            <h2>งานที่มอบหมาย</h2>
            {button}
          </header>
          {items.length ? (
            <ul className="rows rows--link">
              {items.map((item) => (
                <li key={item.id}>
                  <div className="rows__main">
                    <Link to={`/teacher/assignments/${item.id}`}>{item.title}</Link>
                    <small>
                      กำหนดส่ง {formatDateTime(item.due_at)} ส่งแล้ว {item.submitted} คน
                    </small>
                  </div>
                  {item.waiting > 0 && <Badge tone="wait">รอตรวจ {item.waiting}</Badge>}
                  {item.state === 'open' && item.allow_late === false && <Badge>ไม่รับส่งช้า</Badge>}
                  {item.state === 'cancelled' && <Badge>ยกเลิกแล้ว</Badge>}
                  {item.state === 'closed' && <Badge>ปิดรับแล้ว</Badge>}
                  <Button
                    variant={item.waiting ? 'primary' : 'secondary'}
                    to={`/teacher/assignments/${item.id}`}
                    aria-label={`${item.waiting ? 'ตรวจงาน' : 'ดูงาน'} ${item.title}`}
                  >
                    {item.waiting ? 'ตรวจงาน' : 'ดูงาน'}
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <Empty icon={ClipboardList} title="ยังไม่มีงานในห้องนี้" />
          )}
          {adding && (
            <AssignmentForm
              classroomId={room.id}
              onClose={() => setAdding(false)}
              onSaved={() => {
                setAdding(false);
                state.reload();
              }}
            />
          )}
        </section>
      )}
    </Load>
  );
}

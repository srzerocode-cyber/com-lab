// รายการแบบทดสอบทุกห้อง
import { ClipboardCheck } from 'lucide-react';
import PageHeader from '@/components/layout/PageHeader';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import { Empty, Load } from '@/components/ui/States';
import { useLoad } from '@/hooks/useLoad';
import { formatPercent } from '@/lib/format';
import { listMyAttempts } from '@/services/assessments';
import { listProgress } from '@/services/reports';
import { listRoomsWithLessons } from '@/services/studentHome';

// แปลงบทเรียนเป็นรายการแบบทดสอบที่เปิดหรือเคยทำ
function toTests(rooms, attempts, progress) {
  return rooms
    .flatMap((room) =>
      room.lessons.flatMap((lesson) => {
        const opened = progress.find(
          (p) => p.lesson_release_id === lesson.lesson_release_id,
        )?.last_accessed_at;
        return ['pre', 'post'].map((kind) => {
          const id = lesson[`${kind}_test_id`];
          const mine = attempts.filter((a) => a.assessment_id === id);
          const running = mine.some((a) => !a.submitted_at);
          const waiting = mine.some((a) => a.submitted_at && a.score === null);
          const open =
            lesson[`${kind}_test_state`] === 'open' && lesson.is_unlocked && room.state === 'active';
          const canStart =
            open && !waiting && (kind === 'pre' ? !mine.length && !opened : !lesson.post_passed);
          return {
            id,
            kind,
            room,
            lesson,
            mine,
            running: running && open,
            waiting,
            canStart,
            score: lesson[`${kind}_score`],
            passed: mine.some((a) => a.passed),
          };
        });
      }),
    )
    .filter((test) => test.mine.length || test.canStart);
}

export default function Tests() {
  const state = useLoad(async () => {
    const [rooms, attempts, progress] = await Promise.all([
      listRoomsWithLessons(),
      listMyAttempts(),
      listProgress(),
    ]);
    return toTests(rooms, attempts, progress);
  });
  return (
    <>
      <PageHeader title="แบบทดสอบ" />
      <Load state={state}>
        {(tests) =>
          tests.length ? (
            <ul className="rows">
              {tests.map((test) => (
                <li key={test.id}>
                  <div className="rows__main">
                    <strong>
                      {test.kind === 'pre' ? 'ก่อนเรียน' : 'หลังเรียน'}: {test.lesson.title}
                    </strong>
                    <small>
                      {test.room.title} {test.mine.length > 0 && `ทำแล้ว ${test.mine.length} ครั้ง`}
                    </small>
                  </div>
                  {test.score !== null && <strong>{formatPercent(test.score)}</strong>}
                  {test.waiting && <Badge tone="wait">รอครูตรวจ</Badge>}
                  {test.score !== null && (
                    <Badge tone={test.passed ? 'good' : 'bad'}>{test.passed ? 'ผ่าน' : 'ไม่ผ่าน'}</Badge>
                  )}
                  {(test.canStart || test.running) && (
                    <Button variant="secondary" to={`/student/tests/${test.id}`}>
                      {test.running ? 'ทำต่อ' : test.mine.length ? 'สอบอีกครั้ง' : 'เริ่มทำ'}
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <Empty
              icon={ClipboardCheck}
              title="ยังไม่มีแบบทดสอบ"
              text="แบบทดสอบจะแสดงเมื่อครูเปิดสอบในบทที่คุณเรียนอยู่"
            />
          )
        }
      </Load>
    </>
  );
}

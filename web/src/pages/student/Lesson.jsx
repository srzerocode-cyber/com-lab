// หน้าเรียนหนึ่งบท: ก่อนเรียน > เนื้อหา > ฝึก > หลังเรียน
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { Check, ChevronLeft, ClipboardCheck, Lock, Wrench } from 'lucide-react';
import PageHeader from '@/components/layout/PageHeader';
import LessonReader from '@/components/learning/LessonReader';
import ModelList from '@/components/learning/ModelList';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import { Empty, Load } from '@/components/ui/States';
import { useAction } from '@/hooks/useAction';
import { useLoad } from '@/hooks/useLoad';
import { formatPercent } from '@/lib/format';
import { listPracticeResults, listPractices } from '@/services/activities';
import { completeLesson, getLessonContent, openLesson } from '@/services/lessons';
import { getMyLesson } from '@/services/studentHome';

export default function Lesson() {
  const { classroomId, releaseId } = useParams();
  const state = useLoad(() => getMyLesson(Number(classroomId), Number(releaseId)), [classroomId, releaseId]);
  return <Load state={state}>{(data) => <LessonView data={data} reload={state.reload} />}</Load>;
}

function LessonView({ data, reload }) {
  const { room, lesson, attempts, progress, number, next } = data;
  const base = `/student/classrooms/${room.classroom_id}`;
  const archived = room.state === 'archived';
  const preAttempt = attempts.find((a) => a.assessment_id === lesson.pre_test_id);

  // แบบทดสอบก่อนเรียนทำได้ก่อนเปิดเนื้อหาเท่านั้น จึงต้องให้เลือกก่อน
  const preRunning = preAttempt && !preAttempt.submitted_at;
  const canDoPre = lesson.pre_test_state === 'open' && !preAttempt && !progress?.last_accessed_at;
  const [skipped, setSkipped] = useState(false);
  const mustChoose = !archived && (preRunning || (canDoPre && !skipped));

  const header = (
    <PageHeader title={lesson.title} note={`บทที่ ${number}`} back={{ to: base, label: room.title }} />
  );
  if (!lesson.is_unlocked) {
    return (
      <>
        {header}
        <Empty icon={Lock} title="บทนี้ยังไม่เปิด" text="เรียนบทก่อนหน้าให้จบก่อน แล้วบทนี้จะเปิดเอง" />
      </>
    );
  }
  if (mustChoose) {
    return (
      <>
        {header}
        <section className="panel panel--form stack">
          <h2>แบบทดสอบก่อนเรียน</h2>
          <p>
            ใช้ดูว่าคุณรู้เรื่องนี้แค่ไหนก่อนเริ่ม ทำได้ครั้งเดียว ไม่มีผลต่อการเปิดบทถัดไป
            {!preRunning && ' ถ้าเปิดเนื้อหาแล้วจะกลับมาทำไม่ได้'}
          </p>
          <div className="inline">
            <Button icon={ClipboardCheck} to={`/student/tests/${lesson.pre_test_id}`}>
              {preRunning ? 'ทำต่อ' : 'ทำแบบทดสอบก่อนเรียน'}
            </Button>
            {!preRunning && (
              <Button variant="secondary" onClick={() => setSkipped(true)}>
                ข้ามไปเรียนเลย
              </Button>
            )}
          </div>
        </section>
      </>
    );
  }
  return (
    <>
      <Link to={base} className="page-header__back">
        <ChevronLeft size={18} aria-hidden /> {room.title}
      </Link>
      <LessonBody {...{ lesson, number, preAttempt, archived, next, base, reload }} />
    </>
  );
}

function LessonBody({ lesson, number, preAttempt, archived, next, base, reload }) {
  const { busy, act } = useAction();
  const content = useLoad(async () => {
    if (!archived) await openLesson(lesson.lesson_release_id); // บันทึกว่าเข้าเรียนแล้ว
    const [body, practices, results] = await Promise.all([
      getLessonContent(lesson.lesson_id),
      listPractices(lesson.lesson_id),
      listPracticeResults(),
    ]);
    return {
      body,
      practices: practices.map((item) => ({
        ...item,
        best: results
          .filter((r) => r.practice_id === item.id && r.lesson_release_id === lesson.lesson_release_id)
          .sort((a, b) => b.score - a.score)[0],
      })),
    };
  }, [lesson.lesson_release_id, archived]);

  const finish = async () => {
    if (await act(() => completeLesson(lesson.lesson_release_id), 'บันทึกว่าอ่านครบแล้ว')) reload();
  };

  return (
    <Load state={content}>
      {({ body, practices }) => (
        <LessonReader
          content={body}
          number={number}
          student={
            archived
              ? null
              : {
                  storageKey: `comlab-read-${lesson.lesson_release_id}`,
                  completed: Boolean(lesson.completed_at),
                  onAllRead: finish,
                }
          }
        >
          {preAttempt?.score != null && (
            <p className="notice notice--info">ก่อนเรียนได้ {formatPercent(preAttempt.score)}</p>
          )}
          <ModelList models={body.models} />
          {practices.length > 0 && (
            <section className="section">
              <header>
                <h2>ฝึกปฏิบัติ</h2>
              </header>
              <ul className="rows">
                {practices.map((item) => (
                  <li key={item.id}>
                    <Wrench size={20} className="muted" aria-hidden />
                    <div className="rows__main">
                      <strong>{item.title}</strong>
                      <small>
                        {item.best
                          ? `ดีที่สุด ${formatPercent((100 * item.best.score) / item.best.max_score)}`
                          : 'ยังไม่เคยฝึก'}
                      </small>
                    </div>
                    {item.best?.result === 'passed' && <Badge tone="good">ผ่าน</Badge>}
                    {!archived && (
                      <Button
                        variant="secondary"
                        to={`${base}/lessons/${lesson.lesson_release_id}/practice/${item.id}`}
                      >
                        {item.best ? 'ฝึกอีกครั้ง' : 'เริ่มฝึก'}
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {!archived && (
            <section className="panel finish">
              <div>
                <h2>{lesson.completed_at ? 'อ่านบทนี้ครบแล้ว' : 'ขั้นต่อไป'}</h2>
                <PostTestNote lesson={lesson} next={next} />
              </div>
              <div className="inline">
                {!lesson.completed_at && !body.lesson.content && (
                  <Button
                    icon={Check}
                    variant={lesson.post_test_state === 'open' ? 'secondary' : 'primary'}
                    busy={busy}
                    onClick={finish}
                  >
                    อ่านครบแล้ว
                  </Button>
                )}
                {lesson.post_test_state === 'open' && !lesson.post_passed && !lesson.post_waiting_review && (
                  <Button icon={ClipboardCheck} to={`/student/tests/${lesson.post_test_id}`}>
                    {lesson.post_score === null ? 'ทำแบบทดสอบหลังเรียน' : 'สอบหลังเรียนอีกครั้ง'}
                  </Button>
                )}
                {next?.is_unlocked && (
                  <Button to={`${base}/lessons/${next.lesson_release_id}`}>เรียนบทถัดไป</Button>
                )}
              </div>
            </section>
          )}
        </LessonReader>
      )}
    </Load>
  );
}

// อธิบายว่าต้องทำอะไรบทถัดไปจึงเปิด
function PostTestNote({ lesson, next }) {
  let text = 'อ่านให้ครบทุกหัวข้อเพื่อบันทึกความก้าวหน้า';
  if (lesson.post_passed) text = `สอบหลังเรียนผ่านแล้ว ได้ ${formatPercent(lesson.post_score)}`;
  else if (lesson.post_waiting_review) text = 'ส่งแบบทดสอบหลังเรียนแล้ว รอครูตรวจ';
  else if (lesson.post_test_state === 'open') text = 'สอบหลังเรียนให้ผ่านเพื่อเปิดบทถัดไป สอบซ้ำได้จนกว่าจะผ่าน';
  else if (lesson.post_test_state === 'draft')
    text = 'ครูกำลังเตรียมแบบทดสอบหลังเรียน บทถัดไปจะเปิดเมื่อครูเปิดแบบทดสอบ';
  else if (lesson.completed_at && !next) text = 'จบบทที่มีในห้องแล้ว';
  return <p className="muted">{text}</p>;
}

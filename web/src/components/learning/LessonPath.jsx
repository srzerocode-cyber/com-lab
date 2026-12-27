// เส้นทางบทเรียนแบบลายวงจร เส้นสีเขียวคือบทที่เปิดแล้ว สีเทาคือยังล็อก
import { Link } from 'react-router';
import { Check, Lock } from 'lucide-react';
import Badge from '@/components/ui/Badge';
import { formatPercent } from '@/lib/format';

// บอกนักเรียนว่าบทนี้ต้องทำอะไรต่อ
export function lessonStatus(lesson) {
  if (!lesson.is_unlocked) return { tone: 'neutral', text: 'ยังไม่เปิด' };
  if (lesson.post_passed) return { tone: 'good', text: 'ผ่านแล้ว' };
  if (lesson.post_waiting_review) return { tone: 'wait', text: 'รอครูตรวจ' };
  if (lesson.completed_at && lesson.post_test_state === 'open')
    return { tone: 'wait', text: 'เหลือสอบหลังเรียน' };
  if (lesson.completed_at) return { tone: 'good', text: 'เรียนจบแล้ว' };
  return { tone: 'wait', text: 'กำลังเรียน' };
}
export const isLessonDone = (lesson) =>
  lesson.post_test_state === 'open' ? lesson.post_passed : Boolean(lesson.completed_at);

export default function LessonPath({ lessons, linkTo }) {
  return (
    <ol className="path">
      {lessons.map((lesson, index) => {
        const status = lessonStatus(lesson);
        const done = isLessonDone(lesson);
        const nextOpen = lessons[index + 1]?.is_unlocked;
        return (
          <li
            key={lesson.lesson_release_id}
            className={`path__item ${lesson.is_unlocked ? 'is-open' : ''} ${nextOpen ? 'is-linked' : ''}`}
          >
            <span className={`path__pad ${done ? 'is-done' : ''}`} aria-hidden>
              {done ? (
                <Check size={18} strokeWidth={3} />
              ) : lesson.is_unlocked ? (
                index + 1
              ) : (
                <Lock size={15} />
              )}
            </span>
            <div className="path__body">
              <div className="rows__main">
                {lesson.is_unlocked ? (
                  <Link to={linkTo(lesson)}>{lesson.title}</Link>
                ) : (
                  <strong className="muted">{lesson.title}</strong>
                )}
                <small>
                  {lesson.is_unlocked
                    ? lesson.post_score !== null
                      ? `สอบหลังเรียนได้ ${formatPercent(lesson.post_score)}`
                      : `บทที่ ${index + 1}`
                    : 'เปิดเมื่อจบบทก่อนหน้า'}
                </small>
              </div>
              <Badge tone={status.tone}>{status.text}</Badge>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

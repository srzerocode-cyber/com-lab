// คลังบทเรียนของระบบ ครูดูได้ แก้เนื้อหาไม่ได้
import { Link } from 'react-router';
import { BookOpen } from 'lucide-react';
import PageHeader from '@/components/layout/PageHeader';
import Badge from '@/components/ui/Badge';
import { Empty, Load } from '@/components/ui/States';
import { useLoad } from '@/hooks/useLoad';
import { listLessons } from '@/services/lessons';

export default function Lessons() {
  const state = useLoad(listLessons);
  return (
    <>
      <PageHeader title="บทเรียน" note="เนื้อหามากับระบบ เพิ่มบทเข้าห้องได้จากหน้าห้องเรียน" />
      <Load state={state}>
        {(lessons) =>
          lessons.length ? (
            <ol className="rows">
              {lessons.map((lesson) => (
                <li key={lesson.id}>
                  <span className="order-number">{lesson.sequence_no}</span>
                  <div className="rows__main">
                    <Link to={`/teacher/lessons/${lesson.id}`}>{lesson.title}</Link>
                  </div>
                  {!lesson.has_content && <Badge>ยังไม่มีเนื้อหา</Badge>}
                </li>
              ))}
            </ol>
          ) : (
            <Empty icon={BookOpen} title="ยังไม่มีบทเรียนในระบบ" text="ทีมพัฒนาต้องนำเข้าบทเรียนก่อน" />
          )
        }
      </Load>
    </>
  );
}

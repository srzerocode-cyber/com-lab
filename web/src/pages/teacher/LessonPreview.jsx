// ดูเนื้อหาบทเรียนแบบเดียวกับที่นักเรียนเห็น
import { Link, useParams } from 'react-router';
import { ChevronLeft } from 'lucide-react';
import LessonReader from '@/components/learning/LessonReader';
import ModelList from '@/components/learning/ModelList';
import { Load } from '@/components/ui/States';
import { useLoad } from '@/hooks/useLoad';
import { getLessonContent } from '@/services/lessons';

export default function LessonPreview() {
  const id = Number(useParams().lessonId);
  const state = useLoad(() => getLessonContent(id), [id]);
  return (
    <Load state={state}>
      {(content) => (
        <>
          <Link to="/teacher/lessons" className="page-header__back">
            <ChevronLeft size={18} aria-hidden /> บทเรียนทั้งหมด
          </Link>
          <LessonReader content={content} number={content.lesson.sequence_no} showPlaceholders>
            <ModelList models={content.models} />
          </LessonReader>
        </>
      )}
    </Load>
  );
}

// บทเรียนทั้งหมดของห้องที่เลือก
import { BookOpen } from 'lucide-react';
import ClassroomPicker, { useClassroom } from '@/components/ClassroomPicker';
import PageHeader from '@/components/layout/PageHeader';
import LessonPath from '@/components/learning/LessonPath';
import { Empty, Load } from '@/components/ui/States';
import { useLoad } from '@/hooks/useLoad';
import { listRoomsWithLessons } from '@/services/studentHome';

export default function Lessons() {
  const state = useLoad(async () => (await listRoomsWithLessons()).filter((room) => room.state === 'active'));
  const [room, setRoom] = useClassroom(state.data, 'classroom_id');
  return (
    <>
      <PageHeader
        title="บทเรียน"
        note={room?.title}
        actions={
          state.data?.length > 1 && (
            <ClassroomPicker
              rooms={state.data}
              idKey="classroom_id"
              value={room.classroom_id}
              onChange={setRoom}
            />
          )
        }
      />
      <Load state={state}>
        {() =>
          room?.lessons.length ? (
            <LessonPath
              lessons={room.lessons}
              linkTo={(l) => `/student/classrooms/${room.classroom_id}/lessons/${l.lesson_release_id}`}
            />
          ) : (
            <Empty icon={BookOpen} title="ยังไม่มีบทเรียน" text="บทเรียนจะแสดงที่นี่เมื่อครูเพิ่มเข้าห้อง" />
          )
        }
      </Load>
    </>
  );
}

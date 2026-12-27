// ห้องเรียนหนึ่งห้อง: บทเรียน งาน และข้อมูลห้อง
import { useParams } from 'react-router';
import { BookOpen, ClipboardList } from 'lucide-react';
import AssignmentRows from '@/components/AssignmentRows';
import PageHeader from '@/components/layout/PageHeader';
import LessonPath from '@/components/learning/LessonPath';
import { Empty, Load } from '@/components/ui/States';
import Tabs, { useTab } from '@/components/ui/Tabs';
import UserPhoto from '@/components/ui/UserPhoto';
import { useLoad } from '@/hooks/useLoad';
import { listMyClassrooms } from '@/services/classrooms';
import { listMyLessons } from '@/services/lessons';
import { listMyAssignments } from '@/services/studentHome';

export default function Classroom() {
  const classroomId = Number(useParams().classroomId);
  const [tab, setTab] = useTab('lessons');
  const state = useLoad(async () => {
    const [rooms, lessons, assignments] = await Promise.all([
      listMyClassrooms(),
      listMyLessons(classroomId),
      listMyAssignments(classroomId),
    ]);
    const room = rooms.find((item) => item.classroom_id === classroomId);
    if (!room) throw new Error('ไม่พบห้องนี้ หรือคุณไม่ได้เป็นสมาชิกของห้อง');
    return { room, lessons, assignments };
  }, [classroomId]);

  return (
    <Load state={state}>
      {({ room, lessons, assignments }) => (
        <>
          <PageHeader
            title={room.title}
            note={`ห้อง ${room.room_number} ภาคเรียน ${room.term}/${room.academic_year}`}
            back={{ to: '/student/classrooms', label: 'ห้องเรียน' }}
          />
          {room.state === 'archived' && (
            <p className="notice">ห้องนี้ปิดแล้ว ดูประวัติได้ แต่เรียน สอบ และส่งงานเพิ่มไม่ได้</p>
          )}
          <Tabs
            value={tab}
            onChange={setTab}
            items={[
              { id: 'lessons', label: 'บทเรียน' },
              {
                id: 'assignments',
                label: 'งาน',
                count: assignments.filter((a) => a.status.id === 'todo').length,
              },
              { id: 'about', label: 'ข้อมูลห้อง' },
            ]}
          />
          {tab === 'lessons' &&
            (lessons.length ? (
              <LessonPath
                lessons={lessons}
                linkTo={(l) => `/student/classrooms/${classroomId}/lessons/${l.lesson_release_id}`}
              />
            ) : (
              <Empty icon={BookOpen} title="ยังไม่มีบทเรียน" text="บทเรียนจะแสดงที่นี่เมื่อครูเพิ่มเข้าห้อง" />
            ))}
          {tab === 'assignments' &&
            (assignments.length ? (
              <AssignmentRows items={assignments} />
            ) : (
              <Empty icon={ClipboardList} title="ยังไม่มีงาน" />
            ))}
          {tab === 'about' && (
            <section className="panel panel--form">
              <div className="profile-card">
                <UserPhoto name={room.teacher_name} path={room.teacher_cover_ref} size={64} />
                <div>
                  <p className="muted">ครูผู้สอน</p>
                  <h2>{room.teacher_name}</h2>
                </div>
              </div>
            </section>
          )}
        </>
      )}
    </Load>
  );
}

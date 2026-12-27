// รวมข้อมูลหลายส่วนสำหรับหน้าของนักเรียน
import { run, supabase } from '@/lib/supabase';
import { assignmentStatus } from '@/lib/assignmentStatus';
import { listAssignments, listMyWork } from '@/services/assignments';
import { listMyClassrooms } from '@/services/classrooms';
import { listMyLessons } from '@/services/lessons';

// ห้องพร้อมรายการบทของแต่ละห้อง
export async function listRoomsWithLessons() {
  const rooms = await listMyClassrooms();
  const lessons = await Promise.all(rooms.map((room) => listMyLessons(room.classroom_id)));
  return rooms.map((room, i) => ({ ...room, lessons: lessons[i] }));
}

// งานทั้งหมดพร้อมงานที่ส่งและสถานะ
export async function listMyAssignments(classroomId) {
  const [assignments, work, rooms] = await Promise.all([
    listAssignments(classroomId),
    listMyWork(),
    listMyClassrooms(),
  ]);
  return assignments
    .map((assignment) => {
      const mine = work.find((item) => item.assignment_id === assignment.id);
      const room = rooms.find((item) => item.classroom_id === assignment.classroom_id);
      return { ...assignment, work: mine, room, status: assignmentStatus(assignment, mine) };
    })
    .filter((item) => item.work || item.state !== 'cancelled');
}

// หนึ่งบทของนักเรียน พร้อมเวลาเข้าเรียนและครั้งที่สอบ
export async function getMyLesson(classroomId, releaseId) {
  const [rooms, lessons, progress] = await Promise.all([
    listMyClassrooms(),
    listMyLessons(classroomId),
    run(supabase.from('lesson_progress').select('*').eq('lesson_release_id', releaseId)),
  ]);
  const room = rooms.find((item) => item.classroom_id === classroomId);
  const lesson = lessons.find((item) => item.lesson_release_id === releaseId);
  if (!room || !lesson) throw new Error('ไม่พบบทเรียนนี้ในห้องของคุณ');
  const attempts = await run(
    supabase
      .from('attempt')
      .select('*')
      .in('assessment_id', [lesson.pre_test_id, lesson.post_test_id])
      .order('id'),
  );
  const index = lessons.indexOf(lesson);
  return {
    room,
    lesson,
    attempts,
    progress: progress[0],
    number: index + 1,
    next: lessons[index + 1] ?? null,
  };
}

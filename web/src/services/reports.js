// รายงานผลการเรียน ฐานข้อมูลคำนวณให้และจำกัดตามสิทธิ์
import { readAll, supabase } from '@/lib/supabase';

const byClassroom = (view, classroomId) => () => {
  const query = supabase.from(view).select('*').order('enrollment_id');
  const ordered = view === 'lesson_report' ? query.order('sequence_no') : query;
  return classroomId ? ordered.eq('classroom_id', classroomId) : ordered;
};
export const getLessonReport = (classroomId) => readAll(byClassroom('lesson_report', classroomId));
export const getWorkReport = (classroomId) => readAll(byClassroom('work_report', classroomId));
export const listStudentPoints = () =>
  readAll(() => supabase.from('point_entry').select('student_id, amount').order('id'));
export const listProgress = () => readAll(() => supabase.from('lesson_progress').select('*').order('id'));

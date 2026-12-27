// งานที่มอบหมายและงานที่ส่ง
import { readAll, rpc, run, supabase } from '@/lib/supabase';
import { removeFile, uploadFile } from '@/services/storage';

// ชนิดไฟล์ที่ส่งได้ ตรงกับที่ตั้งไว้ในฐานข้อมูล
export const WORK_TYPES = '.pdf,.docx,.png,.jpg,.jpeg';
export const WORK_MAX_MB = 20;

export const listAssignments = (classroomId) => {
  const query = supabase.from('assignment').select('*').order('due_at', { ascending: false });
  return run(classroomId ? query.eq('classroom_id', classroomId) : query);
};
export const getAssignment = (id) => run(supabase.from('assignment').select('*').eq('id', id).single());

// ---------- นักเรียน ----------
export const listMyWork = () => run(supabase.from('student_work').select('*'));
// ส่งงานหรือส่งใหม่ oldPath คือไฟล์เดิมที่จะถูกแทน
export async function submitWork(assignmentId, enrollmentId, file, oldPath) {
  if (file.size > WORK_MAX_MB * 1024 * 1024) throw new Error(`ไฟล์ใหญ่เกิน ${WORK_MAX_MB} MB`);
  const path = await uploadFile('student-work', `${assignmentId}/${enrollmentId}`, file);
  await rpc('submit_work', { p_assignment_id: assignmentId, p_work_ref: path });
  if (oldPath) await removeFile('student-work', oldPath); // ลบไม่สำเร็จไม่กระทบงานที่ส่ง
}

// ---------- ครู ----------
export const createAssignment = (values) => run(supabase.from('assignment').insert(values));
export const updateAssignment = (id, values) => run(supabase.from('assignment').update(values).eq('id', id));
export const listWorkOf = (assignmentIds) =>
  assignmentIds.length
    ? readAll(() => supabase.from('student_work').select('*').in('assignment_id', assignmentIds).order('id'))
    : Promise.resolve([]);
export const listWorkToReview = () =>
  run(supabase.from('student_work').select('id, assignment_id').eq('state', 'submitted'));
export const reviewWork = (workId, score, feedback) =>
  rpc('review_work', { p_work_id: workId, p_score: score, p_feedback: feedback });

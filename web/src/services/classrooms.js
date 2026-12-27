// ห้องเรียนและสมาชิก
import { readAll, rpc, run, supabase } from '@/lib/supabase';

// ---------- นักเรียน ----------
export async function listMyClassrooms() {
  const [mine, rooms] = await Promise.all([
    rpc('my_classrooms'),
    run(supabase.from('classroom').select('id, state')),
  ]);
  const states = new Map(rooms.map((room) => [room.id, room.state]));
  return mine.map((room) => ({ ...room, state: states.get(room.classroom_id) ?? 'active' }));
}

// ---------- ครู ----------
export const listClassrooms = () =>
  run(
    supabase
      .from('classroom')
      .select('*')
      .order('state')
      .order('academic_year', { ascending: false })
      .order('room_number'),
  );
export const getClassroom = (id) => run(supabase.from('classroom').select('*').eq('id', id).single());
export const createClassroom = (values) => run(supabase.from('classroom').insert(values));
export const updateClassroom = (id, values) => run(supabase.from('classroom').update(values).eq('id', id));

export async function listMembers(classroomId) {
  const [members, accounts] = await Promise.all([
    run(supabase.from('enrollment').select('*').eq('classroom_id', classroomId)),
    readAll(() =>
      supabase
        .from('account')
        .select('id, username, display_name, status')
        .eq('account_type', 'student')
        .order('id'),
    ),
  ]);
  const byId = new Map(accounts.map((account) => [account.id, account]));
  return members
    .map((member) => ({ ...member, student: byId.get(member.student_id) }))
    .sort((a, b) => (a.student?.display_name ?? '').localeCompare(b.student?.display_name ?? '', 'th'));
}
export const searchStudents = (classroomId, query) =>
  rpc('search_students', { p_classroom_id: classroomId, p_query: query });
export const addStudent = (classroomId, username) =>
  rpc('add_student', { p_classroom_id: classroomId, p_username: username });
export const removeStudent = (enrollmentId) => rpc('remove_student', { p_enrollment_id: enrollmentId });

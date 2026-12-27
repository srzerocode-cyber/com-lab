// รวมผลรายคนของหนึ่งห้อง ใช้ในหน้าติดตามผลและรายงาน
import { average } from '@/lib/format';
import { listMembers } from '@/services/classrooms';
import { listLessons } from '@/services/lessons';
import { getLessonReport, getWorkReport, listStudentPoints } from '@/services/reports';

export async function getClassReport(classroomId) {
  const [members, lessons, work, points, titles] = await Promise.all([
    listMembers(classroomId),
    getLessonReport(classroomId),
    getWorkReport(classroomId),
    listStudentPoints(),
    listLessons(),
  ]);
  return members
    .filter((member) => !member.left_at)
    .map((member) => {
      const rows = lessons
        .filter((row) => row.enrollment_id === member.id)
        .map((row) => ({ ...row, title: titles.find((l) => l.id === row.lesson_id)?.title }));
      // ผลต่างใช้เฉพาะบทที่มีคะแนนทั้งก่อนและหลังเรียน
      const pairs = rows.filter((row) => row.score_change !== null);
      return {
        id: member.id,
        name: member.student?.display_name ?? '-',
        username: member.student?.username ?? '-',
        rows,
        progress: average(rows.map((r) => r.progress_percent)),
        pre: average(rows.map((r) => r.pre_score)),
        post: average(rows.map((r) => r.post_score)),
        change: average(pairs.map((r) => r.score_change)),
        practice: average(rows.map((r) => r.best_practice_percent)),
        game: average(rows.map((r) => r.best_game_percent)),
        work: work.find((w) => w.enrollment_id === member.id),
        points: points
          .filter((p) => p.student_id === member.student_id)
          .reduce((sum, p) => sum + p.amount, 0),
      };
    });
}

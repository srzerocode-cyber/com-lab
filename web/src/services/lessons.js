// บทเรียน สื่อ และโมเดลสามมิติ เนื้อหามากับระบบ หน้าเว็บอ่านได้อย่างเดียว
import { rpc, run, supabase } from '@/lib/supabase';

export const listLessons = async () => {
  const lessons = await run(supabase.from('lesson').select('*').order('sequence_no'));
  return lessons.map(({ content, ...lesson }) => ({ ...lesson, has_content: Boolean(content) }));
};

// เนื้อหาหนึ่งบท พร้อมสื่อ โมเดล และชิ้นส่วน
export async function getLessonContent(lessonId) {
  const [lesson, media, models] = await Promise.all([
    run(supabase.from('lesson').select('*').eq('id', lessonId).single()),
    run(supabase.from('lesson_media').select('*').eq('lesson_id', lessonId).order('sequence_no')),
    run(supabase.from('model_asset').select('*').eq('lesson_id', lessonId).order('id')),
  ]);
  const parts = models.length
    ? await run(
        supabase
          .from('model_part')
          .select('*')
          .in(
            'model_id',
            models.map((m) => m.id),
          )
          .order('id'),
      )
    : [];
  return {
    lesson,
    media,
    models: models.map((m) => ({ ...m, parts: parts.filter((p) => p.model_id === m.id) })),
  };
}

// ---------- นักเรียน ----------
export const listMyLessons = (classroomId) => rpc('my_lessons', { p_classroom_id: classroomId });
export const openLesson = (releaseId) => rpc('open_lesson', { p_release_id: releaseId });
export const completeLesson = (releaseId) => rpc('complete_lesson', { p_release_id: releaseId });

// ---------- ครู ----------
// บทในห้อง พร้อมชุดทดสอบก่อนและหลังเรียนที่ระบบสร้างให้
export async function listReleases(classroomId) {
  const [releases, lessons] = await Promise.all([
    run(supabase.from('lesson_release').select('*').eq('classroom_id', classroomId).order('sequence_no')),
    listLessons(),
  ]);
  const tests = releases.length
    ? await run(
        supabase
          .from('assessment')
          .select('*')
          .in(
            'lesson_release_id',
            releases.map((r) => r.id),
          ),
      )
    : [];
  return releases.map((release) => ({
    ...release,
    lesson: lessons.find((l) => l.id === release.lesson_id),
    pre: tests.find((t) => t.lesson_release_id === release.id && t.kind === 'pre'),
    post: tests.find((t) => t.lesson_release_id === release.id && t.kind === 'post'),
  }));
}
export const releaseLesson = (classroomId, lessonId, sequenceNo) =>
  run(
    supabase
      .from('lesson_release')
      .insert({ classroom_id: classroomId, lesson_id: lessonId, sequence_no: sequenceNo }),
  );
export const reorderLessons = (classroomId, releaseIds) =>
  rpc('reorder_lessons', { p_classroom_id: classroomId, p_release_ids: releaseIds });

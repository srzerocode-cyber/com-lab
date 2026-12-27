// แบบทดสอบก่อนและหลังเรียน ครูเป็นผู้ทำข้อสอบ
import { readAll, rpc, run, supabase } from '@/lib/supabase';

// ---------- นักเรียน ----------
export const listMyAttempts = () =>
  run(supabase.from('attempt').select('*').order('id', { ascending: false }));
export const getOpenAssessment = (id) => run(supabase.from('assessment').select('*').eq('id', id).single());
export const startAttempt = (assessmentId) => rpc('start_attempt', { p_assessment_id: assessmentId });
export const getPaper = (attemptId) => rpc('attempt_paper', { p_attempt_id: attemptId });
export const saveAnswer = (attemptId, questionId, { optionId = null, response = null }) =>
  rpc('save_answer', {
    p_attempt_id: attemptId,
    p_question_id: questionId,
    p_option_id: optionId,
    p_response: response,
  });
export const submitAttempt = async (attemptId) =>
  (await rpc('submit_attempt', { p_attempt_id: attemptId }))[0];

// ---------- ครู ----------
export async function getAssessmentForEdit(id) {
  const [assessment, questions, attempts] = await Promise.all([
    run(supabase.from('assessment').select('*').eq('id', id).single()),
    run(supabase.from('question').select('*').eq('assessment_id', id).order('sequence_no')),
    readAll(() =>
      supabase.from('attempt').select('*').eq('assessment_id', id).order('id', { ascending: false }),
    ),
  ]);
  const [options, release] = await Promise.all([
    questions.length
      ? run(
          supabase
            .from('question_option')
            .select('*')
            .in(
              'question_id',
              questions.map((q) => q.id),
            )
            .order('id'),
        )
      : [],
    run(supabase.from('lesson_release').select('*').eq('id', assessment.lesson_release_id).single()),
  ]);
  return {
    assessment,
    attempts,
    release,
    questions: questions.map((q) => ({ ...q, options: options.filter((o) => o.question_id === q.id) })),
  };
}
export const updateAssessment = (id, values) => run(supabase.from('assessment').update(values).eq('id', id));

// บันทึกหนึ่งข้อพร้อมตัวเลือก แก้ได้เฉพาะชุดที่ยังเป็นร่าง
export async function saveQuestion(assessmentId, question, answerType) {
  const values = {
    prompt: question.prompt.trim(),
    points: Number(question.points),
    sequence_no: question.sequence_no,
  };
  let id = question.id;
  if (id) {
    await run(supabase.from('question').update(values).eq('id', id));
    await run(supabase.from('question_option').delete().eq('question_id', id));
  } else {
    const row = await run(
      supabase
        .from('question')
        .insert({ ...values, assessment_id: assessmentId })
        .select('id')
        .single(),
    );
    id = row.id;
  }
  if (answerType === 'choice') {
    const options = question.options.map((o) => ({
      question_id: id,
      option_text: o.option_text.trim(),
      is_correct: o.is_correct,
    }));
    await run(supabase.from('question_option').insert(options));
  }
}
export const deleteQuestion = (id) => run(supabase.from('question').delete().eq('id', id));

export const listAnswers = (attemptId) =>
  run(supabase.from('answer').select('*').eq('attempt_id', attemptId));
export const gradeAttempt = (attemptId, score) =>
  rpc('grade_attempt', { p_attempt_id: attemptId, p_score: score });

// บทที่ยังไม่ได้เปิดหรือปิดใช้ชุดหลังเรียน
export const listPostTestTodo = () => run(supabase.from('post_test_todo').select('*'));
export const listWaitingAttempts = () =>
  run(supabase.from('attempt').select('id, assessment_id').not('submitted_at', 'is', null).is('score', null));

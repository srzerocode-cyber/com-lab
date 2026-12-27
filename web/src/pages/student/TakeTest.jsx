// ทำแบบทดสอบ คำตอบบันทึกอัตโนมัติ ปิดหน้าแล้วกลับมาทำต่อได้
import { useRef, useState } from 'react';
import { useParams } from 'react-router';
import PageHeader from '@/components/layout/PageHeader';
import Button from '@/components/ui/Button';
import { ConfirmModal } from '@/components/ui/Modal';
import { Load } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { useAction } from '@/hooks/useAction';
import { useLoad } from '@/hooks/useLoad';
import { errorText } from '@/lib/errors';
import { formatNumber, formatPercent } from '@/lib/format';
import { run, supabase } from '@/lib/supabase';
import { getOpenAssessment, getPaper, saveAnswer, startAttempt, submitAttempt } from '@/services/assessments';

export default function TakeTest() {
  const assessmentId = Number(useParams().assessmentId);
  const [paper, setPaper] = useState(null);
  const [result, setResult] = useState(null);
  const { busy, act } = useAction();
  const state = useLoad(async () => {
    const test = await getOpenAssessment(assessmentId);
    const release = await run(
      supabase.from('lesson_release').select('*').eq('id', test.lesson_release_id).single(),
    );
    return { test, release };
  }, [assessmentId]);

  const start = () =>
    act(async () => {
      const attemptId = await startAttempt(assessmentId);
      setPaper({ attemptId, questions: await getPaper(attemptId) });
      setResult(null);
    });

  return (
    <Load state={state}>
      {({ test, release }) => {
        const room = `/student/classrooms/${release.classroom_id}`;
        const lesson = `${room}/lessons/${release.id}`;
        return (
          <>
            <PageHeader
              title={test.title}
              back={paper && !result ? null : { to: lesson, label: 'กลับไปบทเรียน' }}
            />
            {result ? (
              <TestResult {...{ result, test, room, lesson }} busy={busy} onAgain={start} />
            ) : paper ? (
              <Paper key={paper.attemptId} paper={paper} answerType={test.answer_type} onDone={setResult} />
            ) : (
              <section className="panel panel--form stack">
                <ul className="facts">
                  <li>เกณฑ์ผ่าน {formatPercent(test.pass_mark)}</li>
                  <li>
                    {test.answer_type === 'choice' ? 'แบบเลือกตอบ รู้ผลทันทีหลังส่ง' : 'แบบพิมพ์ตอบ ครูเป็นผู้ให้คะแนน'}
                  </li>
                  <li>{test.kind === 'pre' ? 'ทำได้ครั้งเดียว ก่อนเปิดเนื้อหา' : 'สอบซ้ำได้จนกว่าจะผ่าน'}</li>
                </ul>
                <div>
                  <Button busy={busy} onClick={start}>
                    เริ่มทำ
                  </Button>
                </div>
              </section>
            )}
          </>
        );
      }}
    </Load>
  );
}

function Paper({ paper, answerType, onDone }) {
  const toast = useToast();
  const { busy, act } = useAction();
  const [confirm, setConfirm] = useState(false);
  const [answers, setAnswers] = useState(() =>
    Object.fromEntries(
      paper.questions.map((q) => [
        q.question_id,
        answerType === 'choice' ? q.selected_option_id : (q.response ?? ''),
      ]),
    ),
  );
  const saved = useRef({ ...answers }); // คำตอบล่าสุดที่บันทึกสำเร็จ
  const queue = useRef(Promise.resolve()); // บันทึกทีละข้อตามลำดับ

  const save = (questionId, value) => {
    const job = queue.current.then(async () => {
      if (saved.current[questionId] === value) return;
      await saveAnswer(
        paper.attemptId,
        questionId,
        answerType === 'choice' ? { optionId: value } : { response: value },
      );
      saved.current[questionId] = value;
    });
    queue.current = job.catch(() => {});
    return job;
  };
  const change = (questionId, value) => setAnswers((old) => ({ ...old, [questionId]: value }));
  const autoSave = (questionId, value) =>
    save(questionId, value).catch((error) => toast(`บันทึกคำตอบไม่ได้ ${errorText(error)}`, 'error'));

  const send = async () => {
    const sent = await act(async () => {
      // บันทึกข้อที่ยังค้างก่อนส่ง
      for (const [id, value] of Object.entries(answers)) await save(Number(id), value);
      onDone(await submitAttempt(paper.attemptId));
    });
    if (!sent) setConfirm(false);
  };

  const answered = paper.questions.filter((q) => String(answers[q.question_id] ?? '').trim()).length;
  const missing = paper.questions.length - answered;
  return (
    <div className="paper">
      {paper.questions.map((q, index) => (
        <fieldset key={q.question_id} className="panel question">
          <legend>
            ข้อ {index + 1} <span className="muted">({formatNumber(q.points)} คะแนน)</span>
          </legend>
          <p className="question__prompt">{q.prompt}</p>
          {answerType === 'choice' ? (
            q.options.map((option) => (
              <label key={option.id} className="choice">
                <input
                  type="radio"
                  name={`q${q.question_id}`}
                  checked={answers[q.question_id] === option.id}
                  onChange={() => {
                    change(q.question_id, option.id);
                    autoSave(q.question_id, option.id);
                  }}
                />
                {option.text}
              </label>
            ))
          ) : (
            <textarea
              aria-label={`คำตอบข้อ ${index + 1}`}
              value={answers[q.question_id]}
              maxLength={10000}
              onChange={(event) => change(q.question_id, event.target.value)}
              onBlur={(event) => autoSave(q.question_id, event.target.value)}
            />
          )}
        </fieldset>
      ))}
      <footer className="paper__bar">
        <span>
          ตอบแล้ว {answered} จาก {paper.questions.length} ข้อ
        </span>
        <Button onClick={() => setConfirm(true)}>ส่งคำตอบ</Button>
      </footer>
      {confirm && (
        <ConfirmModal
          title="ส่งคำตอบ"
          text={missing ? `ยังไม่ตอบ ${missing} ข้อ ส่งแล้วแก้ไขไม่ได้` : 'ตอบครบแล้ว ส่งแล้วแก้ไขไม่ได้'}
          confirmLabel="ส่งคำตอบ"
          busy={busy}
          onConfirm={send}
          onClose={() => setConfirm(false)}
        />
      )}
    </div>
  );
}

function TestResult({ result, test, room, lesson, busy, onAgain }) {
  const waiting = result.score === null;
  return (
    <section className="panel result" role="status">
      <p className="muted">
        {waiting ? 'ส่งคำตอบแล้ว' : result.passed ? 'ผ่านเกณฑ์' : `ยังไม่ถึงเกณฑ์ ${formatPercent(test.pass_mark)}`}
      </p>
      <strong className="result__score">{waiting ? 'รอครูตรวจ' : formatPercent(result.score)}</strong>
      {test.kind === 'post' && result.passed && <p className="result__points">ได้ 1 แต้ม</p>}
      <div className="inline">
        {test.kind === 'pre' && <Button to={lesson}>เริ่มเรียน</Button>}
        {test.kind === 'post' && !waiting && !result.passed && (
          <Button busy={busy} onClick={onAgain}>
            สอบอีกครั้ง
          </Button>
        )}
        {result.next_release_id && (
          <Button to={`${room}/lessons/${result.next_release_id}`}>เรียนบทถัดไป</Button>
        )}
        {test.kind === 'post' && (
          <Button variant="secondary" to={lesson}>
            กลับไปบทเรียน
          </Button>
        )}
      </div>
    </section>
  );
}

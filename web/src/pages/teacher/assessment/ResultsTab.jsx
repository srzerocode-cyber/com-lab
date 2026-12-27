// ผลสอบรายครั้ง และให้คะแนนชุดพิมพ์ตอบ
import { useState } from 'react';
import { FileCheck } from 'lucide-react';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import Field from '@/components/ui/Field';
import Modal from '@/components/ui/Modal';
import { Empty, Load } from '@/components/ui/States';
import Table from '@/components/ui/Table';
import { useAction } from '@/hooks/useAction';
import { useLoad } from '@/hooks/useLoad';
import { formatDateTime, formatPercent } from '@/lib/format';
import { gradeAttempt, listAnswers } from '@/services/assessments';

function Status({ attempt }) {
  if (!attempt.submitted_at) return <Badge>กำลังทำ</Badge>;
  if (attempt.score === null) return <Badge tone="wait">รอตรวจ</Badge>;
  return <Badge tone={attempt.passed ? 'good' : 'bad'}>{attempt.passed ? 'ผ่าน' : 'ไม่ผ่าน'}</Badge>;
}

export default function ResultsTab({ assessment, questions, attempts, members, reload }) {
  const [viewing, setViewing] = useState(null);
  if (!attempts.length) return <Empty icon={FileCheck} title="ยังไม่มีผลสอบ" />;
  const rows = attempts.map((a) => ({
    ...a,
    name: members.find((m) => m.id === a.enrollment_id)?.student?.display_name ?? '-',
  }));
  return (
    <>
      <Table
        caption="ผลสอบ"
        rows={rows}
        columns={[
          { key: 'name', label: 'นักเรียน' },
          { key: 'attempt_no', label: 'ครั้งที่', align: 'right' },
          { key: 'submitted_at', label: 'ส่งเมื่อ', render: (r) => formatDateTime(r.submitted_at) },
          { key: 'score', label: 'คะแนน', align: 'right', render: (r) => formatPercent(r.score) },
          { key: 'status', label: 'ผล', render: (r) => <Status attempt={r} /> },
          {
            key: 'action',
            label: 'คำตอบ',
            align: 'right',
            render: (r) =>
              r.submitted_at ? (
                <Button variant={r.score === null ? 'primary' : 'quiet'} onClick={() => setViewing(r)}>
                  {r.score === null ? 'ให้คะแนน' : 'ดูคำตอบ'}
                </Button>
              ) : (
                '-'
              ),
          },
        ]}
      />
      {viewing && (
        <AnswerSheet
          {...{ assessment, questions }}
          attempt={viewing}
          onClose={() => setViewing(null)}
          onSaved={() => {
            setViewing(null);
            reload();
          }}
        />
      )}
    </>
  );
}

function AnswerSheet({ assessment, questions, attempt, onClose, onSaved }) {
  const [score, setScore] = useState('');
  const { busy, act } = useAction();
  const answers = useLoad(() => listAnswers(attempt.id), [attempt.id]);
  const submit = async (event) => {
    event.preventDefault();
    if (await act(() => gradeAttempt(attempt.id, Number(score)), 'บันทึกคะแนนแล้ว')) onSaved();
  };
  return (
    <Modal title={`${attempt.name} ครั้งที่ ${attempt.attempt_no}`} onClose={onClose}>
      <Load state={answers}>
        {(list) => (
          <ol className="answer-sheet">
            {questions.map((q, index) => {
              const answer = list.find((a) => a.question_id === q.id);
              const option = q.options.find((o) => o.id === answer?.selected_option_id);
              return (
                <li key={q.id}>
                  <strong>
                    {index + 1}. {q.prompt}
                  </strong>
                  <p className="plain-text">
                    {answer ? (
                      (option?.option_text ?? answer.response)
                    ) : (
                      <span className="muted">ไม่ได้ตอบ</span>
                    )}
                  </p>
                  {assessment.answer_type === 'choice' && answer && (
                    <Badge tone={option?.is_correct ? 'good' : 'bad'}>
                      {option?.is_correct ? 'ถูก' : 'ผิด'}
                    </Badge>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </Load>
      {attempt.score === null && (
        <form className="form" onSubmit={submit}>
          <Field
            label="คะแนนรวม 0 ถึง 100"
            hint={`เกณฑ์ผ่าน ${formatPercent(assessment.pass_mark)} บันทึกแล้วแก้คะแนนไม่ได้`}
            type="number"
            min="0"
            max="100"
            step="any"
            value={score}
            onChange={(e) => setScore(e.target.value)}
            required
          />
          <footer className="modal__footer">
            <Button variant="secondary" onClick={onClose}>
              ยกเลิก
            </Button>
            <Button type="submit" busy={busy}>
              บันทึกคะแนน
            </Button>
          </footer>
        </form>
      )}
    </Modal>
  );
}

// รายการข้อสอบ เพิ่ม แก้ไข และลบได้เมื่อชุดยังเป็นร่าง
import { useState } from 'react';
import { ClipboardList, Pencil, Plus, Trash2 } from 'lucide-react';
import Button from '@/components/ui/Button';
import Field from '@/components/ui/Field';
import Modal, { ConfirmModal } from '@/components/ui/Modal';
import { Empty } from '@/components/ui/States';
import { useAction } from '@/hooks/useAction';
import { formatNumber } from '@/lib/format';
import { deleteQuestion, saveQuestion } from '@/services/assessments';

export default function QuestionList({ assessment, questions, editable, reload }) {
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const { busy, act } = useAction();
  const isChoice = assessment.answer_type === 'choice';
  const total = questions.reduce((sum, q) => sum + Number(q.points), 0);

  const addNew = () =>
    setEditing({
      prompt: '',
      points: 1,
      sequence_no: (questions.at(-1)?.sequence_no ?? 0) + 1,
      options: [
        { option_text: '', is_correct: true },
        { option_text: '', is_correct: false },
      ],
    });
  const remove = async () => {
    const done = await act(() => deleteQuestion(deleting.id), 'ลบข้อสอบแล้ว');
    setDeleting(null);
    if (done) reload();
  };

  return (
    <section className="section">
      <header>
        <h2>
          ข้อสอบ {questions.length} ข้อ รวม {formatNumber(total)} คะแนน
        </h2>
        {editable && (
          <Button icon={Plus} onClick={addNew}>
            เพิ่มข้อสอบ
          </Button>
        )}
      </header>
      {questions.length ? (
        <ol className="stack">
          {questions.map((q, index) => (
            <li key={q.id} className="panel question-card">
              <div>
                <p className="muted">
                  ข้อ {index + 1} ({formatNumber(q.points)} คะแนน)
                </p>
                <p className="question__prompt">{q.prompt}</p>
                {isChoice && (
                  <ul className="option-list">
                    {q.options.map((option) => (
                      <li key={option.id} className={option.is_correct ? 'is-correct' : ''}>
                        {option.option_text}
                        {option.is_correct && <span className="sr-only"> (คำตอบที่ถูก)</span>}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              {editable && (
                <div className="inline inline--tight">
                  <button
                    type="button"
                    className="icon-button"
                    onClick={() => setEditing(q)}
                    aria-label={`แก้ไขข้อ ${index + 1}`}
                  >
                    <Pencil size={18} />
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    onClick={() => setDeleting(q)}
                    aria-label={`ลบข้อ ${index + 1}`}
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              )}
            </li>
          ))}
        </ol>
      ) : (
        <Empty
          icon={ClipboardList}
          title="ยังไม่มีข้อสอบ"
          text={editable ? 'ครูเป็นผู้เขียนข้อสอบและกำหนดคะแนนเอง' : undefined}
        />
      )}
      {editing && (
        <QuestionForm
          assessment={assessment}
          question={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
        />
      )}
      {deleting && (
        <ConfirmModal
          title="ลบข้อสอบ"
          text={`ลบ “${deleting.prompt.slice(0, 80)}” ออกจากชุดนี้`}
          confirmLabel="ลบข้อสอบ"
          danger
          busy={busy}
          onConfirm={remove}
          onClose={() => setDeleting(null)}
        />
      )}
    </section>
  );
}

function QuestionForm({ assessment, question, onClose, onSaved }) {
  const [form, setForm] = useState(question);
  const { busy, act } = useAction();
  const isChoice = assessment.answer_type === 'choice';
  const setOption = (index, values) =>
    setForm({ ...form, options: form.options.map((o, i) => (i === index ? { ...o, ...values } : o)) });
  const setCorrect = (index) =>
    setForm({ ...form, options: form.options.map((o, i) => ({ ...o, is_correct: i === index })) });
  const removeOption = (index) => {
    const options = form.options.filter((_, i) => i !== index);
    if (!options.some((o) => o.is_correct)) options[0] = { ...options[0], is_correct: true };
    setForm({ ...form, options });
  };
  const submit = async (event) => {
    event.preventDefault();
    if (await act(() => saveQuestion(assessment.id, form, assessment.answer_type), 'บันทึกข้อสอบแล้ว')) onSaved();
  };
  return (
    <Modal title={question.id ? 'แก้ไขข้อสอบ' : 'เพิ่มข้อสอบ'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <Field
          label="โจทย์"
          as="textarea"
          value={form.prompt}
          onChange={(e) => setForm({ ...form, prompt: e.target.value })}
          required
          autoFocus
        />
        <Field
          label="คะแนน"
          type="number"
          min="0.01"
          step="any"
          value={form.points}
          onChange={(e) => setForm({ ...form, points: e.target.value })}
          required
        />
        {isChoice && (
          <fieldset className="field options-editor">
            <legend>ตัวเลือก เลือกวงกลมหน้าคำตอบที่ถูก</legend>
            {form.options.map((option, index) => (
              <div key={index}>
                <input
                  type="radio"
                  name="correct"
                  checked={option.is_correct}
                  onChange={() => setCorrect(index)}
                  aria-label={`ตัวเลือก ${index + 1} เป็นคำตอบที่ถูก`}
                />
                <input
                  type="text"
                  value={option.option_text}
                  onChange={(e) => setOption(index, { option_text: e.target.value })}
                  aria-label={`ตัวเลือก ${index + 1}`}
                  required
                />
                <button
                  type="button"
                  className="icon-button"
                  disabled={form.options.length <= 2}
                  onClick={() => removeOption(index)}
                  aria-label={`ลบตัวเลือก ${index + 1}`}
                >
                  <Trash2 size={18} />
                </button>
              </div>
            ))}
            <div>
              <Button
                variant="quiet"
                icon={Plus}
                onClick={() =>
                  setForm({ ...form, options: [...form.options, { option_text: '', is_correct: false }] })
                }
              >
                เพิ่มตัวเลือก
              </Button>
            </div>
          </fieldset>
        )}
        <footer className="modal__footer">
          <Button variant="secondary" onClick={onClose}>
            ยกเลิก
          </Button>
          <Button type="submit" busy={busy}>
            บันทึกข้อสอบ
          </Button>
        </footer>
      </form>
    </Modal>
  );
}

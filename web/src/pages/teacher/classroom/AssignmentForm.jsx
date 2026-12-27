// แบบฟอร์มมอบหมายและแก้ไขงาน
import { useState } from 'react';
import Button from '@/components/ui/Button';
import Field from '@/components/ui/Field';
import Modal from '@/components/ui/Modal';
import { useAction } from '@/hooks/useAction';
import { fromInputDateTime, toInputDateTime } from '@/lib/format';
import { createAssignment, updateAssignment } from '@/services/assignments';

const nextWeek = () => toInputDateTime(Date.now() + 7 * 86400e3).replace(/T.*/, 'T23:59');

// hasWork: มีคนส่งแล้วแก้กำหนดไม่ได้ hasReviewed: ตรวจแล้วแก้คะแนนเต็มไม่ได้
export default function AssignmentForm({ classroomId, assignment, hasWork, hasReviewed, onClose, onSaved }) {
  const [form, setForm] = useState({
    title: assignment?.title ?? '',
    detail: assignment?.detail ?? '',
    max_score: assignment?.max_score ?? 10,
    due_at: assignment ? toInputDateTime(assignment.due_at) : nextWeek(),
    allow_late: assignment?.allow_late ?? false,
  });
  const { busy, act } = useAction();
  const change = (event) => setForm({ ...form, [event.target.name]: event.target.value });
  const submit = async (event) => {
    event.preventDefault();
    const values = { title: form.title.trim(), detail: form.detail.trim(), allow_late: form.allow_late };
    if (!hasReviewed) values.max_score = Number(form.max_score);
    if (!hasWork) values.due_at = fromInputDateTime(form.due_at);
    const work = () =>
      assignment
        ? updateAssignment(assignment.id, values)
        : createAssignment({ ...values, classroom_id: classroomId });
    if (await act(work, assignment ? 'บันทึกงานแล้ว' : 'มอบหมายงานแล้ว')) onSaved();
  };
  return (
    <Modal title={assignment ? 'แก้ไขงาน' : 'มอบหมายงาน'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <Field
          label="ชื่องาน"
          name="title"
          value={form.title}
          onChange={change}
          maxLength={200}
          required
          autoFocus
        />
        <Field label="รายละเอียด" as="textarea" name="detail" value={form.detail} onChange={change} required />
        <div className="form__row">
          <Field
            label="กำหนดส่ง"
            hint={hasWork ? 'มีคนส่งแล้ว เปลี่ยนกำหนดไม่ได้' : 'เวลาไทย'}
            type="datetime-local"
            name="due_at"
            value={form.due_at}
            onChange={change}
            disabled={hasWork}
            required
          />
          <Field
            label="คะแนนเต็ม"
            hint={hasReviewed ? 'ตรวจแล้ว เปลี่ยนไม่ได้' : undefined}
            type="number"
            name="max_score"
            value={form.max_score}
            onChange={change}
            min="0.01"
            step="any"
            disabled={hasReviewed}
            required
          />
        </div>
        <label className="check">
          <input
            type="checkbox"
            checked={form.allow_late}
            onChange={(event) => setForm({ ...form, allow_late: event.target.checked })}
          />
          <span>
            รับงานส่งช้า
            <small>
              {form.allow_late
                ? 'ส่งหลังกำหนดได้ ระบบติดป้าย “ส่งช้า” ให้'
                : 'ปิดรับเมื่อครบกำหนด นักเรียนที่ยังไม่ส่งจะขึ้นว่า “ขาดส่ง”'}
            </small>
          </span>
        </label>
        <p className="muted">ก่อนครบกำหนด นักเรียนแก้ไขและส่งใหม่ได้เรื่อย ๆ จนกว่าครูจะตรวจ</p>
        <footer className="modal__footer">
          <Button variant="secondary" onClick={onClose}>
            ยกเลิก
          </Button>
          <Button type="submit" busy={busy}>
            {assignment ? 'บันทึก' : 'มอบหมายงาน'}
          </Button>
        </footer>
      </form>
    </Modal>
  );
}

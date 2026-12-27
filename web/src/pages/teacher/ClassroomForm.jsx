// แบบฟอร์มสร้างและแก้ไขห้องเรียน
import { useState } from 'react';
import Button from '@/components/ui/Button';
import Field from '@/components/ui/Field';
import Modal from '@/components/ui/Modal';
import { useAction } from '@/hooks/useAction';
import { currentThaiYear } from '@/lib/format';
import { createClassroom, updateClassroom } from '@/services/classrooms';

export default function ClassroomForm({ room, onClose, onSaved }) {
  const [form, setForm] = useState({
    title: room?.title ?? '',
    room_number: room?.room_number ?? '',
    term: room?.term ?? 1,
    academic_year: room?.academic_year ?? currentThaiYear(),
  });
  const { busy, act } = useAction();
  const change = (event) => setForm({ ...form, [event.target.name]: event.target.value });
  const submit = async (event) => {
    event.preventDefault();
    const values = {
      ...form,
      title: form.title.trim(),
      room_number: form.room_number.trim(),
      term: Number(form.term),
      academic_year: Number(form.academic_year),
    };
    if (
      await act(
        () => (room ? updateClassroom(room.id, values) : createClassroom(values)),
        room ? 'บันทึกห้องแล้ว' : 'สร้างห้องแล้ว',
      )
    )
      onSaved();
  };
  return (
    <Modal title={room ? 'แก้ไขห้องเรียน' : 'สร้างห้องเรียน'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <Field
          label="ชื่อห้องเรียน"
          name="title"
          value={form.title}
          onChange={change}
          maxLength={200}
          placeholder="เช่น ม.4/1 คอมพิวเตอร์"
          required
          autoFocus
        />
        <div className="form__row">
          <Field
            label="เลขห้อง"
            name="room_number"
            value={form.room_number}
            onChange={change}
            maxLength={50}
            required
          />
          <Field label="ภาคเรียน" as="select" name="term" value={form.term} onChange={change}>
            <option value="1">1</option>
            <option value="2">2</option>
            <option value="3">3 ฤดูร้อน</option>
          </Field>
          <Field
            label="ปีการศึกษา"
            type="number"
            name="academic_year"
            value={form.academic_year}
            onChange={change}
            min={2560}
            max={2700}
            required
          />
        </div>
        <footer className="modal__footer">
          <Button variant="secondary" onClick={onClose}>
            ยกเลิก
          </Button>
          <Button type="submit" busy={busy}>
            {room ? 'บันทึก' : 'สร้างห้อง'}
          </Button>
        </footer>
      </form>
    </Modal>
  );
}

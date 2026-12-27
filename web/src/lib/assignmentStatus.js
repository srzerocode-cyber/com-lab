export const isPastDue = (assignment) => new Date(assignment.due_at) < new Date();

// สถานะงานของนักเรียนหนึ่งคน ใช้ข้อความเดียวกันทุกหน้า
export function assignmentStatus(assignment, work) {
  const late = work && new Date(work.submitted_at) > new Date(assignment.due_at);
  if (work?.state === 'reviewed') return { id: 'reviewed', tone: 'good', text: 'ตรวจแล้ว', late };
  if (work) return { id: 'submitted', tone: 'wait', text: 'รอตรวจ', late };
  if (assignment.state === 'cancelled') return { id: 'closed', tone: 'neutral', text: 'ยกเลิกแล้ว' };
  if (assignment.state === 'closed') return { id: 'closed', tone: 'neutral', text: 'ปิดรับแล้ว' };
  if (isPastDue(assignment) && assignment.allow_late === false)
    return { id: 'closed', tone: 'bad', text: 'ขาดส่ง' };
  if (isPastDue(assignment)) return { id: 'todo', tone: 'bad', text: 'เลยกำหนด' };
  return { id: 'todo', tone: 'neutral', text: 'ยังไม่ส่ง' };
}

// นักเรียนทำอะไรกับงานนี้ได้: send = ส่งครั้งแรก, resend = ส่งใหม่แทนไฟล์เดิม, null = ดูได้อย่างเดียว
export function submitMode({ work, room, ...assignment }) {
  if (assignment.state !== 'open' || room?.state !== 'active') return null;
  if (!work) return isPastDue(assignment) && assignment.allow_late === false ? null : 'send';
  return work.state === 'submitted' && !isPastDue(assignment) ? 'resend' : null;
}

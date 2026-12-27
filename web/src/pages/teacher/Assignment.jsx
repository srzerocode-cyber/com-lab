// ตรวจงาน: ดูสถานะการส่ง ให้คะแนน และข้อเสนอแนะ
import { useState } from 'react';
import { useParams } from 'react-router';
import { Ban, Pencil } from 'lucide-react';
import PageHeader from '@/components/layout/PageHeader';
import WorkFile from '@/components/WorkFile';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import Field from '@/components/ui/Field';
import Modal, { ConfirmModal } from '@/components/ui/Modal';
import { Load } from '@/components/ui/States';
import Table from '@/components/ui/Table';
import { useAction } from '@/hooks/useAction';
import { useLoad } from '@/hooks/useLoad';
import { assignmentStatus } from '@/lib/assignmentStatus';
import { formatDateTime, formatNumber } from '@/lib/format';
import AssignmentForm from '@/pages/teacher/classroom/AssignmentForm';
import { getAssignment, listWorkOf, reviewWork, updateAssignment } from '@/services/assignments';
import { getClassroom, listMembers } from '@/services/classrooms';

export default function Assignment() {
  const id = Number(useParams().assignmentId);
  const [dialog, setDialog] = useState(null);
  const { busy, act } = useAction();
  const state = useLoad(async () => {
    const assignment = await getAssignment(id);
    const [room, members, work] = await Promise.all([
      getClassroom(assignment.classroom_id),
      listMembers(assignment.classroom_id),
      listWorkOf([id]),
    ]);
    const rows = members
      .map((member) => {
        const mine = work.find((w) => w.enrollment_id === member.id);
        return { ...member, work: mine, status: assignmentStatus(assignment, mine) };
      })
      .filter((row) => row.work || !row.left_at);
    return { assignment, room, rows, work };
  }, [id]);
  const close = () => setDialog(null);
  const saved = () => {
    close();
    state.reload();
  };
  const cancel = async () => {
    const done = await act(() => updateAssignment(id, { state: 'cancelled' }), 'ยกเลิกงานแล้ว');
    close();
    if (done) state.reload();
  };

  return (
    <Load state={state}>
      {({ assignment, room, rows, work }) => (
        <>
          <PageHeader
            title={assignment.title}
            note={`กำหนดส่ง ${formatDateTime(assignment.due_at)} คะแนนเต็ม ${formatNumber(assignment.max_score)} ${
              assignment.allow_late === false ? 'ไม่รับส่งช้า' : 'รับส่งช้า'
            }`}
            back={{ to: `/teacher/classrooms/${room.id}?tab=assignments`, label: room.title }}
            actions={
              assignment.state !== 'cancelled' && (
                <>
                  <Button variant="secondary" icon={Pencil} onClick={() => setDialog({ type: 'edit' })}>
                    แก้ไข
                  </Button>
                  <Button variant="secondary" icon={Ban} onClick={() => setDialog({ type: 'cancel' })}>
                    ยกเลิกงาน
                  </Button>
                </>
              )
            }
          />
          {assignment.state === 'cancelled' && (
            <p className="notice">งานนี้ยกเลิกแล้ว ไม่นับในคะแนนรวม ประวัติการส่งยังดูได้</p>
          )}
          <section className="panel">
            <p className="plain-text">{assignment.detail}</p>
          </section>
          <Table
            caption="การส่งงานของนักเรียน"
            rows={rows}
            columns={[
              { key: 'name', label: 'นักเรียน', render: (r) => r.student?.display_name },
              {
                key: 'status',
                label: 'สถานะ',
                render: (r) => (
                  <span className="inline inline--tight">
                    <Badge tone={r.status.tone}>{r.status.text}</Badge>
                    {r.status.late && <Badge tone="wait">ส่งช้า</Badge>}
                  </span>
                ),
              },
              { key: 'submitted', label: 'ส่งเมื่อ', render: (r) => formatDateTime(r.work?.submitted_at) },
              { key: 'score', label: 'คะแนน', align: 'right', render: (r) => formatNumber(r.work?.score) },
              {
                key: 'action',
                label: 'ตรวจ',
                align: 'right',
                render: (r) =>
                  r.work ? (
                    <Button
                      variant={r.work.state === 'submitted' ? 'primary' : 'quiet'}
                      onClick={() => setDialog({ type: 'review', row: r })}
                    >
                      {r.work.state === 'submitted' ? 'ตรวจงาน' : 'ดูและแก้คะแนน'}
                    </Button>
                  ) : (
                    '-'
                  ),
              },
            ]}
          />
          {dialog?.type === 'edit' && (
            <AssignmentForm
              assignment={assignment}
              hasWork={work.length > 0}
              hasReviewed={work.some((w) => w.score !== null)}
              onClose={close}
              onSaved={saved}
            />
          )}
          {dialog?.type === 'cancel' && (
            <ConfirmModal
              title="ยกเลิกงาน"
              text="นักเรียนจะส่งงานนี้ไม่ได้ และคะแนนของงานนี้ไม่นับในผลรวม"
              confirmLabel="ยกเลิกงานนี้"
              danger
              busy={busy}
              onConfirm={cancel}
              onClose={close}
            />
          )}
          {dialog?.type === 'review' && (
            <ReviewForm row={dialog.row} maxScore={assignment.max_score} onClose={close} onSaved={saved} />
          )}
        </>
      )}
    </Load>
  );
}

function ReviewForm({ row, maxScore, onClose, onSaved }) {
  const [score, setScore] = useState(row.work.score ?? '');
  const [feedback, setFeedback] = useState(row.work.feedback ?? '');
  const { busy, act } = useAction();
  const submit = async (event) => {
    event.preventDefault();
    if (await act(() => reviewWork(row.work.id, Number(score), feedback.trim() || null), 'บันทึกคะแนนแล้ว'))
      onSaved();
  };
  return (
    <Modal title={row.student?.display_name ?? 'ตรวจงาน'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <div className="inline">
          <WorkFile path={row.work.work_ref} />
          <span className="muted">ส่ง {formatDateTime(row.work.submitted_at)}</span>
        </div>
        <Field
          label={`คะแนน เต็ม ${formatNumber(maxScore)}`}
          type="number"
          min="0"
          max={maxScore}
          step="any"
          value={score}
          onChange={(e) => setScore(e.target.value)}
          required
        />
        <Field
          label="ข้อเสนอแนะ"
          as="textarea"
          value={feedback}
          onChange={(e) => setFeedback(e.target.value)}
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
    </Modal>
  );
}

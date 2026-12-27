// หน้างาน: อ่านโจทย์ แนบไฟล์ ส่งงาน แก้ไขแล้วส่งใหม่ และดูผลตรวจ
import { useRef, useState } from 'react';
import { useParams } from 'react-router';
import { CircleCheck, Paperclip, Upload, X } from 'lucide-react';
import PageHeader from '@/components/layout/PageHeader';
import WorkFile from '@/components/WorkFile';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import { ConfirmModal } from '@/components/ui/Modal';
import { Load } from '@/components/ui/States';
import { useAction } from '@/hooks/useAction';
import { useLoad } from '@/hooks/useLoad';
import { isPastDue, submitMode } from '@/lib/assignmentStatus';
import { formatDateTime, formatNumber } from '@/lib/format';
import { submitWork, WORK_MAX_MB, WORK_TYPES } from '@/services/assignments';
import { listMyAssignments } from '@/services/studentHome';

export default function Assignment() {
  const id = Number(useParams().assignmentId);
  const state = useLoad(async () => {
    const item = (await listMyAssignments()).find((a) => a.id === id);
    if (!item) throw new Error('ไม่พบงานนี้');
    return item;
  }, [id]);
  return <Load state={state}>{(item) => <Work item={item} reload={state.reload} />}</Load>;
}

function Work({ item, reload }) {
  const { work, status, room } = item;
  const [file, setFile] = useState(null);
  const [confirm, setConfirm] = useState(false);
  const fileInput = useRef(null);
  const { busy, act } = useAction();
  const mode = submitMode(item);
  const late = isPastDue(item);

  const send = async () => {
    const done = await act(
      () => submitWork(item.id, room.enrollment_id, file, work?.work_ref),
      mode === 'resend' ? 'ส่งงานใหม่แล้ว' : 'ส่งงานแล้ว',
    );
    setConfirm(false);
    if (!done) return;
    setFile(null);
    reload();
  };
  // ส่งช้าแล้วแก้ไขไม่ได้ จึงถามยืนยันก่อน
  const submit = () => (late ? setConfirm(true) : send());
  const sendLabel = mode === 'resend' ? 'ส่งใหม่' : late ? 'ส่งงานช้า' : 'ส่งงาน';

  return (
    <>
      <PageHeader
        title={item.title}
        note={`กำหนดส่ง ${formatDateTime(item.due_at)}`}
        back={{ to: '/student/assignments', label: 'งานที่ได้รับ' }}
        actions={
          <>
            <Badge tone={status.tone}>{status.text}</Badge>
            {status.late && <Badge tone="wait">ส่งช้า</Badge>}
            {mode && (
              // ยังไม่แนบไฟล์ กดแล้วเปิดช่องเลือกไฟล์
              <Button icon={Upload} busy={busy} onClick={file ? submit : () => fileInput.current.click()}>
                {sendLabel}
              </Button>
            )}
          </>
        }
      />
      <div className="two-columns">
        <div className="stack">
          <section className="panel">
            <h2>คำชี้แจง</h2>
            <p className="plain-text">{item.detail}</p>
          </section>
          <section className="panel stack">
            <h2>งานของฉัน</h2>
            {work && (
              <div className="sent-work">
                <CircleCheck size={22} aria-hidden />
                <div className="rows__main">
                  <strong>ส่งแล้ว</strong>
                  <small>{formatDateTime(work.submitted_at)}</small>
                </div>
                <WorkFile path={work.work_ref} />
              </div>
            )}
            {mode && (
              <>
                <label className="file-drop">
                  <Paperclip size={22} aria-hidden />
                  <span>{file ? file.name : work ? 'เลือกไฟล์ใหม่แทนไฟล์เดิม' : 'แนบไฟล์งาน'}</span>
                  <small>PDF, Word (.docx) หรือรูปภาพ ไม่เกิน {WORK_MAX_MB} MB</small>
                  <input
                    ref={fileInput}
                    type="file"
                    accept={WORK_TYPES}
                    onChange={(e) => setFile(e.target.files[0] ?? file)}
                  />
                </label>
                {file && (
                  <div className="inline">
                    <Button icon={Upload} busy={busy} onClick={submit}>
                      {sendLabel}
                    </Button>
                    <Button variant="secondary" icon={X} disabled={busy} onClick={() => setFile(null)}>
                      เอาไฟล์ออก
                    </Button>
                  </div>
                )}
              </>
            )}
            <p className="muted">{explain(item, mode, late)}</p>
          </section>
        </div>
        <aside className="panel stack">
          <dl className="facts">
            <dt>ห้องเรียน</dt>
            <dd>{room?.title ?? '-'}</dd>
            <dt>คะแนนเต็ม</dt>
            <dd>{formatNumber(item.max_score)}</dd>
            <dt>คะแนนที่ได้</dt>
            <dd>
              <strong>{work?.state === 'reviewed' ? formatNumber(work.score) : 'ยังไม่ตรวจ'}</strong>
            </dd>
          </dl>
          {work?.feedback && (
            <div>
              <h3>ข้อเสนอแนะจากครู</h3>
              <p className="plain-text">{work.feedback}</p>
            </div>
          )}
        </aside>
      </div>
      {confirm && (
        <ConfirmModal
          title="ส่งงานช้า"
          text={`ส่ง “${file.name}” เลยกำหนดแล้ว ส่งได้ครั้งเดียวและเปลี่ยนไฟล์ภายหลังไม่ได้`}
          confirmLabel="ส่งงานช้า"
          busy={busy}
          onConfirm={send}
          onClose={() => setConfirm(false)}
        />
      )}
    </>
  );
}

// บอกนักเรียนว่าตอนนี้ทำอะไรได้ และเพราะอะไร
function explain({ work, state, due_at: dueAt, room }, mode, late) {
  if (mode && !late) return `แก้ไขและส่งใหม่ได้เรื่อย ๆ จนถึง ${formatDateTime(dueAt)} หรือจนกว่าครูจะตรวจ`;
  if (mode) return 'เลยกำหนดแล้ว แต่ครูยังรับงานส่งช้า';
  if (work?.state === 'reviewed') return 'ครูตรวจแล้ว แก้ไขงานไม่ได้';
  if (room?.state !== 'active') return 'ห้องเรียนนี้ปิดแล้ว';
  if (state === 'cancelled') return 'ครูยกเลิกงานนี้แล้ว';
  if (state === 'closed') return 'ครูปิดรับงานนี้แล้ว';
  return work ? 'ครบกำหนดแล้ว แก้ไขงานไม่ได้' : 'ครบกำหนดแล้ว งานนี้ไม่รับส่งช้า';
}

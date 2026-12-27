// จัดการแบบทดสอบหนึ่งชุด: ตั้งค่า ข้อสอบ และผลสอบ
import { useState } from 'react';
import { useParams } from 'react-router';
import PageHeader from '@/components/layout/PageHeader';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import Field from '@/components/ui/Field';
import { ConfirmModal } from '@/components/ui/Modal';
import { Load } from '@/components/ui/States';
import Tabs, { useTab } from '@/components/ui/Tabs';
import { useAction } from '@/hooks/useAction';
import { useLoad } from '@/hooks/useLoad';
import { TEST_KIND, TEST_STATE } from '@/lib/testState';
import QuestionList from '@/pages/teacher/assessment/QuestionList';
import ResultsTab from '@/pages/teacher/assessment/ResultsTab';
import { getAssessmentForEdit, updateAssessment } from '@/services/assessments';
import { listMembers } from '@/services/classrooms';
import { listLessons } from '@/services/lessons';

export default function Assessment() {
  const id = Number(useParams().assessmentId);
  const [tab, setTab] = useTab('questions');
  const state = useLoad(async () => {
    const data = await getAssessmentForEdit(id);
    const [members, lessons] = await Promise.all([listMembers(data.release.classroom_id), listLessons()]);
    return { ...data, members, lesson: lessons.find((l) => l.id === data.release.lesson_id) };
  }, [id]);

  return (
    <Load state={state}>
      {({ assessment, questions, attempts, release, members, lesson }) => {
        const started = attempts.length > 0; // มีคนเริ่มสอบแล้ว ห้ามเปลี่ยนเงื่อนไข
        return (
          <>
            <PageHeader
              title={`แบบทดสอบ${TEST_KIND[assessment.kind]}`}
              note={lesson?.title}
              back={{ to: `/teacher/classrooms/${release.classroom_id}`, label: 'ห้องเรียน' }}
              actions={
                <Badge tone={TEST_STATE[assessment.state].tone}>{TEST_STATE[assessment.state].text}</Badge>
              }
            />
            <Tabs
              value={tab}
              onChange={setTab}
              items={[
                { id: 'questions', label: 'ข้อสอบ' },
                {
                  id: 'results',
                  label: 'ผลสอบ',
                  count: attempts.filter((a) => a.submitted_at && a.score === null).length,
                },
              ]}
            />
            {tab === 'questions' ? (
              <>
                {started && (
                  <p className="notice">
                    มีนักเรียนเริ่มสอบแล้ว แก้ข้อสอบ เกณฑ์ผ่าน และสถานะไม่ได้ เพื่อให้ทุกคนใช้เกณฑ์เดียวกัน
                  </p>
                )}
                <Settings
                  key={`${assessment.state}-${assessment.answer_type}-${assessment.pass_mark}`}
                  {...{ assessment, questions, started }}
                  reload={state.reload}
                />
                <QuestionList
                  assessment={assessment}
                  questions={questions}
                  editable={assessment.state === 'draft' && !started}
                  reload={state.reload}
                />
              </>
            ) : (
              <ResultsTab {...{ assessment, questions, attempts, members }} reload={state.reload} />
            )}
          </>
        );
      }}
    </Load>
  );
}

function Settings({ assessment, questions, started, reload }) {
  const [form, setForm] = useState({
    answer_type: assessment.answer_type,
    pass_mark: assessment.pass_mark ?? '',
  });
  const [confirmUnused, setConfirmUnused] = useState(false);
  const { busy, act } = useAction();
  const draft = assessment.state === 'draft';
  const passMark = form.pass_mark === '' ? null : Number(form.pass_mark);
  const changed =
    form.answer_type !== assessment.answer_type ||
    passMark !== (assessment.pass_mark === null ? null : Number(assessment.pass_mark));

  const save = async (values, text) => {
    const done = await act(() => updateAssessment(assessment.id, values), text);
    setConfirmUnused(false);
    if (done) reload();
  };
  const settings = { answer_type: form.answer_type, pass_mark: passMark };

  return (
    <section className="panel stack">
      <div className="form__row">
        <Field
          label="ชนิดคำตอบ"
          as="select"
          value={form.answer_type}
          disabled={!draft || started || questions.length > 0}
          hint={draft && questions.length > 0 ? 'ลบข้อสอบก่อนจึงเปลี่ยนชนิดได้' : undefined}
          onChange={(e) => setForm({ ...form, answer_type: e.target.value })}
        >
          <option value="choice">เลือกตอบ ระบบตรวจให้</option>
          <option value="text">พิมพ์ตอบ ครูให้คะแนน</option>
        </Field>
        <Field
          label="เกณฑ์ผ่าน (ร้อยละ)"
          type="number"
          min="0"
          max="100"
          step="any"
          value={form.pass_mark}
          disabled={!draft || started}
          onChange={(e) => setForm({ ...form, pass_mark: e.target.value })}
        />
      </div>
      {!started && (
        <div className="inline">
          {draft && (
            <>
              <Button
                busy={busy}
                disabled={passMark === null || !questions.length}
                onClick={() => save({ ...settings, state: 'open' }, 'เปิดสอบแล้ว')}
              >
                เปิดสอบ
              </Button>
              <Button
                variant="secondary"
                busy={busy}
                disabled={!changed}
                onClick={() => save(settings, 'บันทึกแล้ว')}
              >
                บันทึกการตั้งค่า
              </Button>
              <Button
                variant="quiet"
                busy={busy}
                onClick={() =>
                  assessment.kind === 'post'
                    ? setConfirmUnused(true)
                    : save({ state: 'unused' }, 'ตั้งเป็นไม่ใช้แล้ว')
                }
              >
                ไม่ใช้แบบทดสอบนี้
              </Button>
            </>
          )}
          {!draft && (
            <Button variant="secondary" busy={busy} onClick={() => save({ state: 'draft' }, 'กลับเป็นร่างแล้ว')}>
              {assessment.state === 'open' ? 'กลับไปแก้ข้อสอบ' : 'กลับมาใช้แบบทดสอบนี้'}
            </Button>
          )}
          {draft && (passMark === null || !questions.length) && (
            <small className="muted">ใส่เกณฑ์ผ่านและเพิ่มข้อสอบอย่างน้อย 1 ข้อจึงเปิดสอบได้</small>
          )}
        </div>
      )}
      {confirmUnused && (
        <ConfirmModal
          title="ไม่ใช้แบบทดสอบหลังเรียน"
          text="นักเรียนที่อ่านบทนี้ครบแล้วจะเปิดบทถัดไปได้ทันทีโดยไม่ต้องสอบ บทที่เปิดไปแล้วจะไม่ล็อกกลับ"
          confirmLabel="ไม่ใช้แบบทดสอบ"
          busy={busy}
          onConfirm={() => save({ state: 'unused' }, 'ตั้งเป็นไม่ใช้แล้ว')}
          onClose={() => setConfirmUnused(false)}
        />
      )}
    </section>
  );
}

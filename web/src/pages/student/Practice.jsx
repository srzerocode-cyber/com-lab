// ฝึกประกอบผ่านโมเดล: เลือกชิ้นส่วนตามลำดับที่ถูกต้อง
// ลำดับที่ถูกคือลำดับของชิ้นส่วนในตาราง model_part คะแนนคิดที่เซิร์ฟเวอร์
import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router';
import { Wrench } from 'lucide-react';
import PageHeader from '@/components/layout/PageHeader';
import ModelStage from '@/components/learning/ModelStage';
import ResultPanel from '@/components/learning/ResultPanel';
import Button from '@/components/ui/Button';
import Progress from '@/components/ui/Progress';
import { Empty, Load } from '@/components/ui/States';
import { useAction } from '@/hooks/useAction';
import { useLoad } from '@/hooks/useLoad';
import { listPractices, savePractice } from '@/services/activities';
import { getLessonContent } from '@/services/lessons';
import { getMyLesson } from '@/services/studentHome';

const shuffle = (list) =>
  list
    .map((item) => [Math.random(), item])
    .sort((a, b) => a[0] - b[0])
    .map(([, item]) => item);

export default function Practice() {
  const { classroomId, releaseId, practiceId } = useParams();
  const [round, setRound] = useState(0);
  const back = `/student/classrooms/${classroomId}/lessons/${releaseId}`;
  const state = useLoad(async () => {
    const { lesson } = await getMyLesson(Number(classroomId), Number(releaseId));
    const [practices, content] = await Promise.all([
      listPractices(lesson.lesson_id),
      getLessonContent(lesson.lesson_id),
    ]);
    const practice = practices.find((item) => item.id === Number(practiceId));
    if (!practice) throw new Error('ไม่พบกิจกรรมนี้ในบทเรียน');
    return { lesson, practice, model: content.models.find((m) => m.id === practice.model_id) };
  }, [classroomId, releaseId, practiceId]);

  return (
    <Load state={state}>
      {({ lesson, practice, model }) => (
        <>
          <PageHeader title={practice.title} back={{ to: back, label: lesson.title }} />
          {model?.parts.length ? (
            <Assemble
              key={round}
              practice={practice}
              model={model}
              releaseId={Number(releaseId)}
              back={back}
              onAgain={() => setRound(round + 1)}
            />
          ) : (
            <Empty icon={Wrench} title="กิจกรรมนี้ยังไม่มีโมเดลให้ฝึก" text="ทีมพัฒนาต้องเพิ่มโมเดลและชิ้นส่วนก่อน" />
          )}
        </>
      )}
    </Load>
  );
}

function Assemble({ practice, model, releaseId, back, onAgain }) {
  const requestId = useRef(crypto.randomUUID());
  const [scene, setScene] = useState(null);
  const [picks, setPicks] = useState([]); // ชิ้นแรกที่เลือกในแต่ละขั้น ใช้คิดคะแนน
  const [step, setStep] = useState(0);
  const [message, setMessage] = useState(null);
  const [result, setResult] = useState(null);
  const { busy, act } = useAction();
  const choices = useMemo(() => shuffle(model.parts), [model]);
  const installed = model.parts.slice(0, step).map((part) => part.id);
  const done = step === model.parts.length;

  useEffect(() => {
    scene?.setInstalled(model.parts.slice(0, step).map((part) => part.id));
  }, [scene, step, model]);

  const pick = (id) => {
    if (!id || done || installed.includes(id)) return;
    const expected = model.parts[step];
    if (picks.length === step) setPicks([...picks, id]);
    const right = id === expected.id;
    scene?.select(right ? null : id);
    setMessage(
      right
        ? { tone: 'good', text: `ประกอบ ${expected.title} แล้ว` }
        : { tone: 'bad', text: 'ยังไม่ใช่ชิ้นนี้ ดูคำแนะนำแล้วลองอีกครั้ง' },
    );
    if (right) setStep(step + 1);
  };

  const send = () =>
    act(async () => {
      setResult(
        await savePractice({ practiceId: practice.id, releaseId, requestId: requestId.current, picks }),
      );
    });

  if (result) return <ResultPanel result={result} back={back} onAgain={onAgain} />;
  return (
    <div className="model">
      <ModelStage model={model} onPick={pick} onScene={setScene} />
      <div className="model__side">
        <section>
          <h2>คำแนะนำ</h2>
          <p>{done ? 'ส่งผลการฝึกเพื่อบันทึกคะแนน' : model.parts[step].description || practice.guide}</p>
        </section>
        <section className="stack">
          <h2>{done ? 'ประกอบครบแล้ว' : `ชิ้นที่ ${step + 1} จาก ${model.parts.length}`}</h2>
          <Progress value={(100 * step) / model.parts.length} label="ความคืบหน้าการประกอบ" />
          <p className={`answer-note answer-note--${message?.tone ?? 'none'}`} aria-live="polite">
            {message?.text ?? 'เลือกชิ้นส่วนที่ตรงกับคำแนะนำ'}
          </p>
          <ul className="part-list">
            {choices.map((part) => (
              <li key={part.id}>
                <button type="button" disabled={installed.includes(part.id)} onClick={() => pick(part.id)}>
                  {part.title}
                </button>
              </li>
            ))}
          </ul>
          {done && (
            <Button busy={busy} onClick={send}>
              ส่งผลการฝึก
            </Button>
          )}
        </section>
      </div>
    </div>
  );
}

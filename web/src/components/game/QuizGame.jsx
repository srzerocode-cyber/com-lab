// เกมตอบคำถามแบบจับเวลา ใช้เมื่อไฟล์เกมมี "type": "quiz"
import { useEffect, useState } from 'react';
import AvatarFigure from '@/components/learning/avatar/AvatarFigure';
import Button from '@/components/ui/Button';

const DEFAULT_SECONDS = 20;

export default function QuizGame({ content, wardrobe, busy, onFinish }) {
  const { questions } = content;
  const [index, setIndex] = useState(-1); // -1 คือยังไม่เริ่ม
  const [answers, setAnswers] = useState([]);
  const [left, setLeft] = useState(0);

  const question = questions[index];
  const answered = answers.length > index;
  const playing = Boolean(question) && !answered;
  const choice = answers[index];

  // นับเวลา หมดเวลาถือว่าไม่ได้ตอบ
  useEffect(() => {
    if (!playing) return undefined;
    const end = Date.now() + (question.seconds ?? DEFAULT_SECONDS) * 1000;
    setLeft(question.seconds ?? DEFAULT_SECONDS);
    const timer = setInterval(() => {
      const seconds = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setLeft(seconds);
      if (!seconds) setAnswers((old) => (old.length > index ? old : [...old, null]));
    }, 200);
    return () => clearInterval(timer);
  }, [playing, question, index]);

  if (index < 0) {
    return (
      <section className="panel game-start">
        <AvatarFigure look={wardrobe.look} worn={wardrobe.worn} size={150} />
        <div className="stack">
          <p>{questions.length} คำถาม ตอบให้ทันเวลา</p>
          <div>
            <Button onClick={() => setIndex(0)}>เริ่มเล่น</Button>
          </div>
        </div>
      </section>
    );
  }
  const last = index === questions.length - 1;
  return (
    <section className="game">
      <header className="game__bar">
        <AvatarFigure look={wardrobe.look} worn={wardrobe.worn} size={52} />
        <span>
          ข้อ {index + 1} จาก {questions.length}
        </span>
        <strong className="game__time" aria-label={`เหลือ ${left} วินาที`}>
          {left}
        </strong>
      </header>
      <h2 className="game__question">{question.question}</h2>
      <div className="game__choices">
        {question.choices.map((text, i) => {
          const mark = !answered
            ? ''
            : i === question.answer
              ? 'is-right'
              : i === choice
                ? 'is-wrong'
                : 'is-off';
          return (
            <button
              key={i}
              type="button"
              className={mark}
              disabled={answered}
              onClick={() => setAnswers([...answers, i])}
            >
              {text}
            </button>
          );
        })}
      </div>
      {answered && (
        <footer className="inline" role="status">
          <strong>{choice === question.answer ? 'ถูกต้อง' : choice === null ? 'หมดเวลา' : 'ยังไม่ถูก'}</strong>
          <Button autoFocus busy={busy} onClick={last ? () => onFinish(answers) : () => setIndex(index + 1)}>
            {last ? 'ดูผล' : 'ข้อถัดไป'}
          </Button>
        </footer>
      )}
    </section>
  );
}

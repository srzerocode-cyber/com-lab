// หน้าอ่านบทเรียน: ภาพปก เนื้อหาทีละหัวข้อ และสารบัญ ใช้ทั้งนักเรียนและครู
// หัวข้อแบ่งจากบรรทัดที่ขึ้นต้นด้วย # ในเนื้อหา
import { useMemo, useRef, useState } from 'react';
import {
  AppWindow,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CircleCheck,
  CircuitBoard,
  Cpu,
  HardDrive,
  Keyboard,
  Laptop,
  List,
  ListChecks,
  MessageCircleQuestion,
  Monitor,
  Network,
  Target,
  Users,
} from 'lucide-react';
import LessonMedia from '@/components/learning/LessonMedia';
import ReadingText from '@/components/learning/ReadingText';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import Progress from '@/components/ui/Progress';
import { Empty } from '@/components/ui/States';
import { useReadTopics } from '@/hooks/useReadTopics';

// เลือกไอคอนจากคำในชื่อหัวข้อ ไม่ตรงคำใดใช้รูปหนังสือ
const ICONS = [
  ['เป้าหมาย', Target],
  ['ระบบคอมพิวเตอร์', Network],
  ['แผงวงจร', CircuitBoard],
  ['การรับข้อมูล', Keyboard],
  ['CPU', Cpu],
  ['หน่วยความจำ', HardDrive],
  ['แสดงผล', Monitor],
  ['ซอฟต์แวร์', AppWindow],
  ['บุคลากร', Users],
  ['ประเภท', Laptop],
  ['สรุป', ListChecks],
  ['คำถาม', MessageCircleQuestion],
];
const iconOf = (title) => ICONS.find(([word]) => title.includes(word))?.[1] ?? BookOpen;

function toTopics(text) {
  const parts = (text ?? '').replaceAll('\r', '').split(/^# /m);
  const topics = parts.slice(1).map((part) => {
    const [title, ...body] = part.split('\n');
    return { title: title.trim(), body: body.join('\n').trim() };
  });
  if (parts[0].trim()) topics.unshift({ title: 'เนื้อหา', body: parts[0].trim() });
  return topics;
}

// student = { storageKey, completed, onAllRead } ถ้าไม่ส่งมาคือเปิดดูอย่างเดียว (ครู หรือห้องที่ปิดแล้ว)
// children คือส่วนท้ายบท แสดงในหัวข้อสุดท้าย
export default function LessonReader({ content, number, student, showPlaceholders, children }) {
  const { lesson, media } = content;
  const topics = useMemo(() => toTopics(lesson.content), [lesson.content]);
  const { done, markRead } = useReadTopics(
    student?.storageKey ?? 'preview',
    topics.length,
    student?.completed,
  );
  const [current, setCurrent] = useState(() => {
    const unread = topics.findIndex((_, index) => !done.includes(index));
    return student && !student.completed ? Math.max(0, unread) : 0;
  });
  const top = useRef(null);
  const end = useRef(null);

  const open = (index) => {
    setCurrent(index);
    requestAnimationFrame(() => top.current?.scrollIntoView({ block: 'start' }));
  };
  const openEnd = () => {
    setCurrent(topics.length - 1);
    requestAnimationFrame(() => end.current?.scrollIntoView({ block: 'start' }));
  };
  // จบหัวข้อแล้วไปหัวข้อถัดไปที่ยังไม่อ่าน ครบทุกหัวข้อจึงบันทึกลงฐานข้อมูล
  const finishTopic = () => {
    const list = markRead(current);
    if (list.length === topics.length) {
      student.onAllRead();
      return;
    }
    const unread = topics.map((_, index) => index).filter((index) => !list.includes(index));
    open(unread.find((index) => index > current) ?? unread[0]);
  };

  const cover = (
    <header className="cover">
      <div>
        <strong>บทที่ {number}</strong>
        <h1>{lesson.title}</h1>
      </div>
    </header>
  );
  if (!topics.length) {
    return (
      <>
        {cover}
        {media.length ? (
          <MediaGrid media={media} />
        ) : (
          <Empty icon={BookOpen} title="บทนี้ยังไม่มีเนื้อหา" text="เนื้อหาจะแสดงที่นี่เมื่อทีมพัฒนาเพิ่มเข้าระบบ" />
        )}
        <div className="stack">{children}</div>
      </>
    );
  }

  const topic = topics[current];
  const Icon = iconOf(topic.title);
  const last = current === topics.length - 1;
  const wide = topic.body.includes('::hdd');
  return (
    <>
      {current === 0 && cover}
      <div ref={top} className={`reader ${wide ? 'reader--wide' : ''}`}>
        <div className="reader__main">
          <article className="panel reader__sheet">
            <p className="reader__topic">
              <Icon size={18} aria-hidden /> {topic.title}
              <small>
                {current + 1} / {topics.length}
              </small>
            </p>
            <ReadingText text={topic.body} showPlaceholders={showPlaceholders} />
            <footer className="reader__footer">
              {current > 0 && (
                <Button variant="secondary" icon={ArrowLeft} onClick={() => open(current - 1)}>
                  ก่อนหน้า
                </Button>
              )}
              {student && done.includes(current) && <Badge tone="good">อ่านแล้ว</Badge>}
              {student && !done.includes(current) ? (
                <Button icon={Check} onClick={finishTopic}>
                  {last ? 'อ่านจบส่วนนี้' : 'อ่านจบและไปต่อ'}
                </Button>
              ) : (
                !last && (
                  <Button icon={ArrowRight} onClick={() => open(current + 1)}>
                    ถัดไป
                  </Button>
                )
              )}
            </footer>
          </article>
          {last && (
            <div ref={end} className="stack">
              {media.length > 0 && <MediaGrid media={media} />}
              {children}
            </div>
          )}
        </div>

        <nav className="panel topics" aria-label="สารบัญบทเรียน">
          <h2>
            <List size={19} aria-hidden /> สารบัญบทที่ {number}
          </h2>
          {student && (
            <div className="topics__progress">
              <small className="muted">
                อ่านแล้ว {done.length} จาก {topics.length} ส่วน
              </small>
              <Progress value={(100 * done.length) / topics.length} label="อ่านแล้ว" />
            </div>
          )}
          <select
            className="topics__select"
            value={current}
            onChange={(event) => open(Number(event.target.value))}
            aria-label="เลือกหัวข้อ"
          >
            {topics.map(({ title }, index) => (
              <option key={index} value={index}>
                {done.includes(index) && student ? '✓ ' : ''}
                {title}
              </option>
            ))}
          </select>
          <ol>
            {topics.map(({ title }, index) => {
              const TopicIcon = iconOf(title);
              return (
                <li key={index}>
                  <button
                    type="button"
                    aria-current={index === current ? 'step' : undefined}
                    onClick={() => open(index)}
                  >
                    <TopicIcon size={17} aria-hidden />
                    <span>{title}</span>
                    {student && done.includes(index) && <CircleCheck size={16} aria-label="อ่านแล้ว" />}
                  </button>
                </li>
              );
            })}
          </ol>
          <Button variant="quiet" onClick={openEnd}>
            ไปท้ายบท
          </Button>
        </nav>
      </div>
    </>
  );
}

function MediaGrid({ media }) {
  return (
    <section className="media-grid" aria-label="สื่อประกอบ">
      {media.map((item) => (
        <LessonMedia key={item.id} item={item} />
      ))}
    </section>
  );
}

// บทเรียนในห้อง: เพิ่มบท จัดลำดับ และเข้าไปทำแบบทดสอบ
import { useState } from 'react';
import { Link } from 'react-router';
import { ArrowDown, ArrowUp, BookOpen, Plus } from 'lucide-react';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import { Empty, Load } from '@/components/ui/States';
import { useAction } from '@/hooks/useAction';
import { useLoad } from '@/hooks/useLoad';
import { TEST_KIND, TEST_STATE } from '@/lib/testState';
import { listLessons, listReleases, releaseLesson, reorderLessons } from '@/services/lessons';

export default function LessonsTab({ room, archived }) {
  const [adding, setAdding] = useState(false);
  const { busy, act } = useAction();
  const state = useLoad(async () => {
    const [releases, lessons] = await Promise.all([listReleases(room.id), listLessons()]);
    return { releases, available: lessons.filter((l) => !releases.some((r) => r.lesson_id === l.id)) };
  }, [room.id]);

  const move = async (releases, index, step) => {
    const ids = releases.map((r) => r.id);
    [ids[index], ids[index + step]] = [ids[index + step], ids[index]];
    if (await act(() => reorderLessons(room.id, ids), 'เปลี่ยนลำดับแล้ว')) state.reload();
  };
  const add = async (releases, lesson) => {
    const last = releases.at(-1)?.sequence_no ?? 0;
    if (await act(() => releaseLesson(room.id, lesson.id, last + 1), `เพิ่ม ${lesson.title} แล้ว`))
      state.reload();
  };

  return (
    <Load state={state}>
      {({ releases, available }) => (
        <section className="section">
          <header>
            <p className="muted">นักเรียนเรียนตามลำดับนี้ เมื่อเริ่มเรียนแล้วเพิ่มบทต่อท้ายได้อย่างเดียว</p>
            {!archived && (
              <Button icon={Plus} onClick={() => setAdding(true)}>
                เพิ่มบทเรียน
              </Button>
            )}
          </header>
          {releases.length ? (
            <ol className="rows">
              {releases.map((release, index) => (
                <li key={release.id}>
                  <span className="order-number">{index + 1}</span>
                  <div className="rows__main">
                    <Link to={`/teacher/lessons/${release.lesson_id}`}>{release.lesson?.title}</Link>
                  </div>
                  {[release.pre, release.post].map((test) => (
                    <Link key={test.id} to={`/teacher/assessments/${test.id}`} className="test-link">
                      {TEST_KIND[test.kind]}
                      <Badge tone={TEST_STATE[test.state].tone}>{TEST_STATE[test.state].text}</Badge>
                    </Link>
                  ))}
                  {!archived && (
                    <span className="inline inline--tight">
                      <button
                        type="button"
                        className="icon-button"
                        disabled={busy || index === 0}
                        onClick={() => move(releases, index, -1)}
                        aria-label={`เลื่อน ${release.lesson?.title} ขึ้น`}
                      >
                        <ArrowUp size={18} />
                      </button>
                      <button
                        type="button"
                        className="icon-button"
                        disabled={busy || index === releases.length - 1}
                        onClick={() => move(releases, index, 1)}
                        aria-label={`เลื่อน ${release.lesson?.title} ลง`}
                      >
                        <ArrowDown size={18} />
                      </button>
                    </span>
                  )}
                </li>
              ))}
            </ol>
          ) : (
            <Empty
              icon={BookOpen}
              title="ห้องนี้ยังไม่มีบทเรียน"
              text="เลือกบทจากคลังของระบบเข้าห้อง แต่ละบทจะได้แบบทดสอบก่อนและหลังเรียนว่างให้ครูทำเอง"
            />
          )}
          {adding && (
            <Modal title="เพิ่มบทเรียนเข้าห้อง" onClose={() => setAdding(false)}>
              {available.length ? (
                <ul className="rows rows--plain">
                  {available.map((lesson) => (
                    <li key={lesson.id}>
                      <div className="rows__main">
                        <strong>{lesson.title}</strong>
                        <small>บทที่ {lesson.sequence_no}</small>
                      </div>
                      {lesson.has_content ? (
                        <Button variant="secondary" busy={busy} onClick={() => add(releases, lesson)}>
                          เพิ่ม
                        </Button>
                      ) : (
                        <Badge>ยังไม่มีเนื้อหา</Badge>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted">ไม่มีบทเรียนอื่นในคลังให้เพิ่ม</p>
              )}
            </Modal>
          )}
        </section>
      )}
    </Load>
  );
}

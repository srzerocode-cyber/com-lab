// รายการเกมของแต่ละห้อง และผลการเล่น
import { Gamepad2 } from 'lucide-react';
import ClassroomPicker, { useClassroom } from '@/components/ClassroomPicker';
import PageHeader from '@/components/layout/PageHeader';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import { Empty, Load } from '@/components/ui/States';
import { useLoad } from '@/hooks/useLoad';
import { formatPercent } from '@/lib/format';
import { listGameResults, listGames } from '@/services/activities';
import { listRoomsWithLessons } from '@/services/studentHome';

export default function Games() {
  const state = useLoad(async () => {
    const [rooms, games, results] = await Promise.all([
      listRoomsWithLessons(),
      listGames(),
      listGameResults(),
    ]);
    return { rooms: rooms.filter((r) => r.state === 'active'), games, results };
  });
  const [room, setRoom] = useClassroom(state.data?.rooms, 'classroom_id');

  return (
    <>
      <PageHeader
        title="เกมการเรียนรู้"
        actions={
          room &&
          state.data.rooms.length > 1 && (
            <ClassroomPicker
              rooms={state.data.rooms}
              idKey="classroom_id"
              value={room.classroom_id}
              onChange={setRoom}
            />
          )
        }
      />
      <Load state={state}>
        {({ games, results }) => {
          // เกมที่ผูกบทเล่นได้เมื่อบทนั้นเปิด เกมทั่วไปบันทึกผลในบทแรกที่เปิด
          const unlocked = room?.lessons.filter((l) => l.is_unlocked) ?? [];
          const playable = games
            .map((game) => ({
              game,
              lesson: game.lesson_id ? unlocked.find((l) => l.lesson_id === game.lesson_id) : unlocked[0],
            }))
            .filter((item) => item.lesson);
          if (!playable.length)
            return <Empty icon={Gamepad2} title="ยังไม่มีเกมให้เล่น" text="เกมจะแสดงเมื่อบทเรียนที่มีเกมเปิดแล้ว" />;
          return (
            <>
              <section className="hero hero--short">
                <div>
                  <span className="hero__label">PIXEL QUEST</span>
                  <h2>ภารกิจช่างคอมจิ๋ว</h2>
                </div>
              </section>
              <ul className="game-grid">
                {playable.map(({ game, lesson }) => {
                  const mine = results.filter(
                    (r) => r.game_id === game.id && r.lesson_release_id === lesson.lesson_release_id,
                  );
                  const best = mine.length
                    ? Math.max(...mine.map((r) => (100 * r.score) / r.max_score))
                    : null;
                  return (
                    <li key={game.id} className="panel">
                      <header>
                        <h2>{game.title}</h2>
                        {mine.some((r) => r.result === 'passed') && <Badge tone="good">ผ่านแล้ว</Badge>}
                      </header>
                      <p className="muted">
                        {best === null
                          ? 'ยังไม่เคยเล่น'
                          : `ดีที่สุด ${formatPercent(best)} เล่นแล้ว ${mine.length} ครั้ง`}
                      </p>
                      <Button to={`/student/games/${game.id}/${lesson.lesson_release_id}`}>
                        {mine.length ? 'เล่นอีกครั้ง' : 'เริ่มเล่น'}
                      </Button>
                    </li>
                  );
                })}
              </ul>
            </>
          );
        }}
      </Load>
    </>
  );
}

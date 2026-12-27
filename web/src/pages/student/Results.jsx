// ผลการเรียน: คะแนนสอบ งาน และกิจกรรมรวมในหน้าเดียว พร้อมความก้าวหน้าและประวัติ
import { LineChart } from 'lucide-react';
import ClassroomPicker, { useClassroom } from '@/components/ClassroomPicker';
import PageHeader from '@/components/layout/PageHeader';
import Progress from '@/components/ui/Progress';
import ScoreChange from '@/components/ScoreChange';
import { Empty, Load } from '@/components/ui/States';
import Table from '@/components/ui/Table';
import Tabs, { useTab } from '@/components/ui/Tabs';
import { useLoad } from '@/hooks/useLoad';
import { average, formatDateTime, formatPercent } from '@/lib/format';
import { getLessonReport, getWorkReport, listProgress } from '@/services/reports';
import { listRoomsWithLessons } from '@/services/studentHome';

export default function Results() {
  const [tab, setTab] = useTab('scores');
  const state = useLoad(async () => {
    const [rooms, lessons, work, progress] = await Promise.all([
      listRoomsWithLessons(),
      getLessonReport(),
      getWorkReport(),
      listProgress(),
    ]);
    return { rooms, lessons, work, progress };
  });
  const [room, setRoom] = useClassroom(state.data?.rooms, 'classroom_id');

  return (
    <>
      <PageHeader
        title="ผลการเรียน"
        actions={
          room && (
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
        {({ lessons, work, progress }) => {
          if (!room) return <Empty icon={LineChart} title="ยังไม่มีผลการเรียน" />;
          const rows = lessons
            .filter((r) => r.classroom_id === room.classroom_id)
            .map((r) => ({
              ...r,
              title: room.lessons.find((l) => l.lesson_release_id === r.lesson_release_id)?.title,
              seen: progress.find((p) => p.lesson_release_id === r.lesson_release_id)?.last_accessed_at,
            }));
          const mine = work.find((w) => w.classroom_id === room.classroom_id);
          const activity = average(rows.flatMap((r) => [r.best_practice_percent, r.best_game_percent]));
          return (
            <>
              <dl className="score-strip">
                <div>
                  <dt>สอบหลังเรียน</dt>
                  <dd>{formatPercent(average(rows.map((r) => r.post_score)))}</dd>
                </div>
                <div>
                  <dt>งาน</dt>
                  <dd>{formatPercent(mine?.work_percent)}</dd>
                </div>
                <div>
                  <dt>กิจกรรม</dt>
                  <dd>{formatPercent(activity)}</dd>
                </div>
                <div>
                  <dt>ส่งงานแล้ว</dt>
                  <dd>
                    {mine?.submitted ?? 0}/{mine?.assigned ?? 0}
                  </dd>
                </div>
              </dl>
              <Tabs
                value={tab}
                onChange={setTab}
                items={[
                  { id: 'scores', label: 'คะแนนรายบท' },
                  { id: 'progress', label: 'ความก้าวหน้าและประวัติ' },
                ]}
              />
              {tab === 'scores' ? (
                <Table
                  caption="คะแนนรายบท"
                  rowKey="lesson_release_id"
                  rows={rows}
                  columns={[
                    { key: 'title', label: 'บทเรียน' },
                    {
                      key: 'pre_score',
                      label: 'ก่อนเรียน',
                      align: 'right',
                      render: (r) => (r.pre_status === 'waiting' ? 'รอตรวจ' : formatPercent(r.pre_score)),
                    },
                    {
                      key: 'post_score',
                      label: 'หลังเรียน',
                      align: 'right',
                      render: (r) => (r.post_status === 'waiting' ? 'รอตรวจ' : formatPercent(r.post_score)),
                    },
                    {
                      key: 'score_change',
                      label: 'ผลต่าง',
                      align: 'right',
                      render: (r) => <ScoreChange value={r.score_change} />,
                    },
                    {
                      key: 'practice',
                      label: 'ฝึก',
                      align: 'right',
                      render: (r) => formatPercent(r.best_practice_percent),
                    },
                    {
                      key: 'game',
                      label: 'เกม',
                      align: 'right',
                      render: (r) => formatPercent(r.best_game_percent),
                    },
                  ]}
                />
              ) : (
                <Table
                  caption="ความก้าวหน้าและประวัติการเรียน"
                  rowKey="lesson_release_id"
                  rows={rows}
                  columns={[
                    { key: 'title', label: 'บทเรียน' },
                    {
                      key: 'progress',
                      label: 'ความก้าวหน้า',
                      render: (r) => (
                        <span className="mini-progress">
                          <Progress value={r.progress_percent} label="ความก้าวหน้า" />{' '}
                          {formatPercent(r.progress_percent)}
                        </span>
                      ),
                    },
                    { key: 'seen', label: 'เข้าเรียนล่าสุด', render: (r) => formatDateTime(r.seen) },
                    {
                      key: 'completed_at',
                      label: 'อ่านครบเมื่อ',
                      render: (r) => formatDateTime(r.completed_at),
                    },
                  ]}
                />
              )}
            </>
          );
        }}
      </Load>
    </>
  );
}

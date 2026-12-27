// ติดตามผลการเรียนรายคน: คะแนนสอบ งาน ฝึก เกม แต้ม และความก้าวหน้า
import { useState } from 'react';
import { GraduationCap } from 'lucide-react';
import ClassroomPicker, { useClassroom } from '@/components/ClassroomPicker';
import ScoreChange from '@/components/ScoreChange';
import PageHeader from '@/components/layout/PageHeader';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import Progress from '@/components/ui/Progress';
import { Empty, Load } from '@/components/ui/States';
import Table from '@/components/ui/Table';
import { useLoad } from '@/hooks/useLoad';
import { formatNumber, formatPercent } from '@/lib/format';
import { getClassReport } from '@/services/classReport';
import { listClassrooms } from '@/services/classrooms';

export default function Tracking() {
  const rooms = useLoad(listClassrooms);
  const [room, setRoom] = useClassroom(rooms.data);
  return (
    <>
      <PageHeader
        title="ติดตามผลการเรียน"
        actions={room && <ClassroomPicker rooms={rooms.data} value={room.id} onChange={setRoom} />}
      />
      <Load state={rooms}>
        {() =>
          room ? (
            <RoomResults key={room.id} roomId={room.id} />
          ) : (
            <Empty icon={GraduationCap} title="ยังไม่มีห้องเรียน" />
          )
        }
      </Load>
    </>
  );
}

function RoomResults({ roomId }) {
  const [student, setStudent] = useState(null);
  const state = useLoad(() => getClassReport(roomId), [roomId]);
  return (
    <Load state={state}>
      {(rows) =>
        rows.length ? (
          <>
            <Table
              caption="ผลการเรียนรายคน"
              rows={rows}
              columns={[
                { key: 'name', label: 'นักเรียน' },
                {
                  key: 'progress',
                  label: 'ความก้าวหน้า',
                  render: (r) => (
                    <span className="mini-progress">
                      <Progress value={r.progress ?? 0} label="ความก้าวหน้า" /> {formatPercent(r.progress)}
                    </span>
                  ),
                },
                { key: 'post', label: 'สอบ', align: 'right', render: (r) => formatPercent(r.post) },
                {
                  key: 'work',
                  label: 'งาน',
                  align: 'right',
                  render: (r) => formatPercent(r.work?.work_percent),
                },
                { key: 'practice', label: 'ฝึก', align: 'right', render: (r) => formatPercent(r.practice) },
                { key: 'game', label: 'เกม', align: 'right', render: (r) => formatPercent(r.game) },
                { key: 'points', label: 'แต้ม', align: 'right', render: (r) => formatNumber(r.points) },
                {
                  key: 'action',
                  label: 'รายบท',
                  align: 'right',
                  render: (r) => (
                    <Button variant="quiet" onClick={() => setStudent(r)}>
                      ดูรายบท
                    </Button>
                  ),
                },
              ]}
            />
            {student && (
              <Modal title={student.name} onClose={() => setStudent(null)}>
                <Table
                  caption="ผลรายบท"
                  rowKey="lesson_release_id"
                  rows={student.rows}
                  columns={[
                    { key: 'title', label: 'บทเรียน' },
                    {
                      key: 'pre',
                      label: 'ก่อน',
                      align: 'right',
                      render: (r) => (r.pre_status === 'waiting' ? 'รอตรวจ' : formatPercent(r.pre_score)),
                    },
                    {
                      key: 'post',
                      label: 'หลัง',
                      align: 'right',
                      render: (r) => (r.post_status === 'waiting' ? 'รอตรวจ' : formatPercent(r.post_score)),
                    },
                    {
                      key: 'change',
                      label: 'ผลต่าง',
                      align: 'right',
                      render: (r) => <ScoreChange value={r.score_change} />,
                    },
                  ]}
                />
              </Modal>
            )}
          </>
        ) : (
          <Empty icon={GraduationCap} title="ห้องนี้ยังไม่มีนักเรียน" />
        )
      }
    </Load>
  );
}

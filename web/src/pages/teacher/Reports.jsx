// รายงานและสถิติ: ผลรายบุคคล เทียบก่อนกับหลังเรียน และส่งออกไฟล์
import { BarChart3, Download, Printer } from 'lucide-react';
import ClassroomPicker, { roomName, useClassroom } from '@/components/ClassroomPicker';
import ScoreChange from '@/components/ScoreChange';
import PageHeader from '@/components/layout/PageHeader';
import Button from '@/components/ui/Button';
import { Empty, Load } from '@/components/ui/States';
import Table from '@/components/ui/Table';
import { useLoad } from '@/hooks/useLoad';
import { downloadCsv } from '@/lib/csv';
import { average, formatPercent } from '@/lib/format';
import { getClassReport } from '@/services/classReport';
import { listClassrooms } from '@/services/classrooms';

const round = (value) => (value === null || value === undefined ? '' : Math.round(Number(value) * 100) / 100);

export default function Reports() {
  const rooms = useLoad(listClassrooms);
  const [room, setRoom] = useClassroom(rooms.data);
  return (
    <>
      <PageHeader
        title="รายงานและสถิติ"
        note={room ? roomName(room) : undefined}
        actions={room && <ClassroomPicker rooms={rooms.data} value={room.id} onChange={setRoom} />}
      />
      <Load state={rooms}>
        {() =>
          room ? <Report key={room.id} room={room} /> : <Empty icon={BarChart3} title="ยังไม่มีห้องเรียน" />
        }
      </Load>
    </>
  );
}

function Report({ room }) {
  const state = useLoad(() => getClassReport(room.id), [room.id]);
  // ไฟล์ใช้ตัวเลขชุดเดียวกับหน้าจอ และไม่ส่งออกยอดแต้ม
  const exportFile = (rows) =>
    downloadCsv(
      `COMLAB_${room.room_number}_${room.term}-${room.academic_year}.csv`.replace(/[\\/:*?"<>|\s]/g, '_'),
      [
        'ชื่อ',
        'ชื่อผู้ใช้',
        'ความก้าวหน้า (%)',
        'ก่อนเรียน (%)',
        'หลังเรียน (%)',
        'ผลต่าง (จุดร้อยละ)',
        'งาน (%)',
        'ส่งงาน',
        'งานทั้งหมด',
        'ฝึก (%)',
        'เกม (%)',
      ],
      rows.map((r) => [
        r.name,
        r.username,
        round(r.progress),
        round(r.pre),
        round(r.post),
        round(r.change),
        round(r.work?.work_percent),
        r.work?.submitted ?? 0,
        r.work?.assigned ?? 0,
        round(r.practice),
        round(r.game),
      ]),
    );

  return (
    <Load state={state}>
      {(rows) => {
        if (!rows.length) return <Empty icon={BarChart3} title="ห้องนี้ยังไม่มีนักเรียน" />;
        const pre = average(rows.map((r) => r.pre));
        const post = average(rows.map((r) => r.post));
        return (
          <>
            <section className="panel compare">
              <h2>คะแนนเฉลี่ยก่อนเรียนกับหลังเรียน</h2>
              <Bar label="ก่อนเรียน" value={pre} />
              <Bar label="หลังเรียน" value={post} strong />
              <p className="muted">คะแนนหลังเรียนใช้ครั้งที่ดีที่สุดของแต่ละคน ผู้ที่ยังไม่สอบไม่ถูกนับเป็นศูนย์</p>
            </section>
            <section className="section">
              <header>
                <h2>ผลรายบุคคล</h2>
                <div className="inline no-print">
                  <Button variant="secondary" icon={Printer} onClick={() => window.print()}>
                    พิมพ์
                  </Button>
                  <Button icon={Download} onClick={() => exportFile(rows)}>
                    ส่งออกรายงาน
                  </Button>
                </div>
              </header>
              <Table
                caption="ผลรายบุคคล"
                rows={rows}
                columns={[
                  { key: 'name', label: 'นักเรียน' },
                  {
                    key: 'progress',
                    label: 'ความก้าวหน้า',
                    align: 'right',
                    render: (r) => formatPercent(r.progress),
                  },
                  { key: 'pre', label: 'ก่อนเรียน', align: 'right', render: (r) => formatPercent(r.pre) },
                  { key: 'post', label: 'หลังเรียน', align: 'right', render: (r) => formatPercent(r.post) },
                  {
                    key: 'change',
                    label: 'ผลต่าง',
                    align: 'right',
                    render: (r) => <ScoreChange value={r.change} />,
                  },
                  {
                    key: 'work',
                    label: 'งาน',
                    align: 'right',
                    render: (r) => formatPercent(r.work?.work_percent),
                  },
                  {
                    key: 'sent',
                    label: 'ส่งงาน',
                    align: 'right',
                    render: (r) => `${r.work?.submitted ?? 0}/${r.work?.assigned ?? 0}`,
                  },
                  { key: 'practice', label: 'ฝึก', align: 'right', render: (r) => formatPercent(r.practice) },
                  { key: 'game', label: 'เกม', align: 'right', render: (r) => formatPercent(r.game) },
                ]}
              />
            </section>
          </>
        );
      }}
    </Load>
  );
}

function Bar({ label, value, strong }) {
  return (
    <div className="compare__row">
      <span>{label}</span>
      <span className="compare__track">
        <span className={strong ? 'is-strong' : ''} style={{ width: `${value ?? 0}%` }} />
      </span>
      <strong>{formatPercent(value)}</strong>
    </div>
  );
}

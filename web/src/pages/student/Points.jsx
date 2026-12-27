// แต้มสะสมและประวัติการรับแต้ม
import { Award } from 'lucide-react';
import PageHeader from '@/components/layout/PageHeader';
import Button from '@/components/ui/Button';
import { Empty, Load } from '@/components/ui/States';
import { useLoad } from '@/hooks/useLoad';
import { formatDateTime, formatNumber } from '@/lib/format';
import { getPointBalance, listPointEntries } from '@/services/rewards';

const source = (entry) =>
  entry.practice_result_id ? 'ฝึกปฏิบัติผ่าน' : entry.game_result_id ? 'เล่นเกมผ่าน' : 'สอบหลังเรียนผ่าน';

export default function Points() {
  const state = useLoad(async () => {
    const [balance, entries] = await Promise.all([getPointBalance(), listPointEntries()]);
    return { balance, entries };
  });
  return (
    <>
      <PageHeader title="แต้มสะสม" note="ได้ครั้งละ 1 แต้มเมื่อฝึกผ่าน เล่นเกมผ่าน หรือสอบหลังเรียนผ่าน" />
      <Load state={state}>
        {({ balance, entries }) => (
          <>
            <section className="panel balance">
              <Award size={34} aria-hidden />
              <strong>{formatNumber(balance)}</strong>
              <span>แต้ม</span>
              <Button variant="secondary" to="/student/avatar">
                ใช้ปลดล็อกเสื้อผ้า
              </Button>
            </section>
            {entries.length ? (
              <ul className="rows">
                {entries.map((entry) => (
                  <li key={entry.id}>
                    <div className="rows__main">
                      <strong>{source(entry)}</strong>
                      <small>{formatDateTime(entry.occurred_at)}</small>
                    </div>
                    <strong className="gain">+{entry.amount}</strong>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty icon={Award} title="ยังไม่มีประวัติ" text="เริ่มจากฝึกปฏิบัติหรือเล่นเกมในบทที่เปิดแล้ว" />
            )}
          </>
        )}
      </Load>
    </>
  );
}

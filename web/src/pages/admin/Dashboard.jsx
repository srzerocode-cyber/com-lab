// หน้าหลักผู้ดูแลระบบ
import { Link } from 'react-router';
import { Users, UserX } from 'lucide-react';
import { useAuth } from '@/app/AuthProvider';
import Welcome from '@/components/layout/Welcome';
import Metrics from '@/components/ui/Metrics';
import Badge from '@/components/ui/Badge';
import { Load } from '@/components/ui/States';
import { useLoad } from '@/hooks/useLoad';
import { EVENT } from '@/lib/accessEvents';
import { formatDateTime } from '@/lib/format';
import { listAccessLog, listAccounts } from '@/services/accounts';

export default function Dashboard() {
  const { account } = useAuth();
  const state = useLoad(async () => {
    const [teachers, events] = await Promise.all([listAccounts('teacher'), listAccessLog({})]);
    return { teachers, events };
  });
  return (
    <>
      <Welcome name={account.display_name} note="ผู้ดูแลระบบ ภาพรวมระบบ COM-LAB" />
      <Load state={state}>
        {({ teachers, events }) => (
          <>
            <Metrics
              items={[
                {
                  to: '/admin/teachers',
                  icon: Users,
                  label: 'ครูที่ใช้งานได้',
                  value: teachers.filter((t) => t.status === 'active').length,
                },
                {
                  to: '/admin/teachers',
                  icon: UserX,
                  label: 'ครูที่ถูกระงับ',
                  value: teachers.filter((t) => t.status !== 'active').length,
                },
              ]}
            />
            <section className="section">
              <header>
                <h2>เข้าใช้ล่าสุด</h2>
                <Link to="/admin/access">ดูทั้งหมด</Link>
              </header>
              {events.length ? (
                <ul className="rows">
                  {events.slice(0, 8).map((event) => (
                    <li key={event.id}>
                      <div className="rows__main">
                        <strong>{event.display_name ?? 'ไม่ทราบบัญชี'}</strong>
                        <small>{formatDateTime(event.occurred_at)}</small>
                      </div>
                      <Badge tone={EVENT[event.event_type].tone}>{EVENT[event.event_type].text}</Badge>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted">ยังไม่มีประวัติ</p>
              )}
            </section>
          </>
        )}
      </Load>
    </>
  );
}

// ประวัติการเข้าใช้งาน กรองตามครูและวันที่
import { useState } from 'react';
import { History } from 'lucide-react';
import { ROLE_NAME } from '@/app/menu';
import PageHeader from '@/components/layout/PageHeader';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import Field from '@/components/ui/Field';
import { Empty, Load } from '@/components/ui/States';
import Table from '@/components/ui/Table';
import { useAction } from '@/hooks/useAction';
import { useLoad } from '@/hooks/useLoad';
import { EVENT } from '@/lib/accessEvents';
import { formatDateTime, fromInputDateTime } from '@/lib/format';
import { listAccessLog, listAccounts } from '@/services/accounts';

const PAGE = 50;

export default function AccessLog() {
  const [filter, setFilter] = useState({ accountId: '', from: '', to: '' });
  const [older, setOlder] = useState([]);
  const [ended, setEnded] = useState(false);
  const { busy, act } = useAction();
  const teachers = useLoad(() => listAccounts('teacher'));

  // วันสิ้นสุดนับรวมทั้งวัน
  const request = {
    accountId: filter.accountId ? Number(filter.accountId) : null,
    from: filter.from ? fromInputDateTime(`${filter.from}T00:00`) : null,
    to: filter.to
      ? new Date(new Date(fromInputDateTime(`${filter.to}T00:00`)).getTime() + 86400e3).toISOString()
      : null,
  };
  const state = useLoad(() => listAccessLog(request), [filter.accountId, filter.from, filter.to]);
  const change = (event) => {
    setOlder([]);
    setEnded(false);
    setFilter({ ...filter, [event.target.name]: event.target.value });
  };
  const more = (rows) =>
    act(async () => {
      const next = await listAccessLog({ ...request, beforeId: rows.at(-1).id });
      setOlder([...older, ...next]);
      if (next.length < PAGE) setEnded(true);
    });

  return (
    <>
      <PageHeader title="ประวัติเข้าใช้" />
      <div className="form__row filters">
        <Field label="ครู" as="select" name="accountId" value={filter.accountId} onChange={change}>
          <option value="">ทุกบัญชี</option>
          {teachers.data?.map((t) => (
            <option key={t.id} value={t.id}>
              {t.display_name}
            </option>
          ))}
        </Field>
        <Field
          label="ตั้งแต่วันที่"
          type="date"
          name="from"
          value={filter.from}
          onChange={change}
          max={filter.to || undefined}
        />
        <Field
          label="ถึงวันที่"
          type="date"
          name="to"
          value={filter.to}
          onChange={change}
          min={filter.from || undefined}
        />
      </div>
      <Load state={state}>
        {(first) => {
          const rows = [...first, ...older];
          if (!rows.length) return <Empty icon={History} title="ไม่มีประวัติในช่วงที่เลือก" />;
          return (
            <>
              <Table
                caption="ประวัติเข้าใช้"
                rows={rows}
                columns={[
                  { key: 'occurred_at', label: 'เวลา', render: (r) => formatDateTime(r.occurred_at) },
                  { key: 'display_name', label: 'ชื่อ', render: (r) => r.display_name ?? 'ไม่ทราบบัญชี' },
                  { key: 'account_type', label: 'บทบาท', render: (r) => ROLE_NAME[r.account_type] ?? '-' },
                  {
                    key: 'event_type',
                    label: 'เหตุการณ์',
                    render: (r) => <Badge tone={EVENT[r.event_type].tone}>{EVENT[r.event_type].text}</Badge>,
                  },
                ]}
              />
              {first.length === PAGE && !ended && (
                <Button variant="secondary" busy={busy} onClick={() => more(rows)}>
                  ดูเพิ่ม
                </Button>
              )}
            </>
          );
        }}
      </Load>
    </>
  );
}

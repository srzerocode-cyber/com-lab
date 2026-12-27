// งานทั้งหมดที่ได้รับมอบหมาย
import { ClipboardList } from 'lucide-react';
import AssignmentRows from '@/components/AssignmentRows';
import PageHeader from '@/components/layout/PageHeader';
import { Empty, Load } from '@/components/ui/States';
import Tabs, { useTab } from '@/components/ui/Tabs';
import { useLoad } from '@/hooks/useLoad';
import { listMyAssignments } from '@/services/studentHome';

const EMPTY = {
  todo: 'ไม่มีงานที่ต้องส่ง',
  submitted: 'ไม่มีงานที่รอตรวจ',
  reviewed: 'ยังไม่มีงานที่ตรวจแล้ว',
  closed: 'ไม่มีงานที่ปิดรับ',
};

export default function Assignments() {
  const [tab, setTab] = useTab('todo');
  const state = useLoad(() => listMyAssignments());
  return (
    <>
      <PageHeader title="งานที่ได้รับมอบหมาย" />
      <Load state={state}>
        {(all) => {
          const of = (id) => all.filter((item) => item.status.id === id);
          const items =
            tab === 'todo' ? of('todo').sort((a, b) => a.due_at.localeCompare(b.due_at)) : of(tab);
          return (
            <>
              <Tabs
                value={tab}
                onChange={setTab}
                items={[
                  { id: 'todo', label: 'ต้องส่ง', count: of('todo').length },
                  { id: 'submitted', label: 'รอตรวจ' },
                  { id: 'reviewed', label: 'ตรวจแล้ว' },
                  { id: 'closed', label: 'ปิดรับ' },
                ]}
              />
              {items.length ? (
                <AssignmentRows items={items} showRoom />
              ) : (
                <Empty icon={ClipboardList} title={EMPTY[tab]} />
              )}
            </>
          );
        }}
      </Load>
    </>
  );
}

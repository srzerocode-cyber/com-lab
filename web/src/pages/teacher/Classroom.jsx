// จัดการห้องเรียนหนึ่งห้อง: บทเรียน นักเรียน งาน
import { useState } from 'react';
import { useParams } from 'react-router';
import { Archive, ArchiveRestore, BarChart3, Pencil } from 'lucide-react';
import PageHeader from '@/components/layout/PageHeader';
import Button from '@/components/ui/Button';
import { ConfirmModal } from '@/components/ui/Modal';
import { Load } from '@/components/ui/States';
import Tabs, { useTab } from '@/components/ui/Tabs';
import { useAction } from '@/hooks/useAction';
import { useLoad } from '@/hooks/useLoad';
import ClassroomForm from '@/pages/teacher/ClassroomForm';
import AssignmentsTab from '@/pages/teacher/classroom/AssignmentsTab';
import LessonsTab from '@/pages/teacher/classroom/LessonsTab';
import MembersTab from '@/pages/teacher/classroom/MembersTab';
import { getClassroom, updateClassroom } from '@/services/classrooms';

export default function Classroom() {
  const id = Number(useParams().classroomId);
  const [tab, setTab] = useTab('lessons');
  const [dialog, setDialog] = useState(null);
  const { busy, act } = useAction();
  const state = useLoad(() => getClassroom(id), [id]);
  const close = () => setDialog(null);

  const setRoomState = async (next, text) => {
    const done = await act(() => updateClassroom(id, { state: next }), text);
    close();
    if (done) state.reload();
  };

  return (
    <Load state={state}>
      {(room) => {
        const archived = room.state === 'archived';
        return (
          <>
            <PageHeader
              title={room.title}
              note={`ห้อง ${room.room_number} ภาคเรียน ${room.term}/${room.academic_year}`}
              back={{ to: '/teacher/classrooms', label: 'ห้องเรียน' }}
              actions={
                <>
                  <Button variant="secondary" icon={BarChart3} to={`/teacher/reports?room=${id}`}>
                    รายงาน
                  </Button>
                  <Button variant="secondary" icon={Pencil} onClick={() => setDialog('edit')}>
                    แก้ไข
                  </Button>
                  {archived ? (
                    <Button
                      icon={ArchiveRestore}
                      busy={busy}
                      onClick={() => setRoomState('active', 'เปิดห้องแล้ว')}
                    >
                      เปิดห้องอีกครั้ง
                    </Button>
                  ) : (
                    <Button variant="secondary" icon={Archive} onClick={() => setDialog('archive')}>
                      ปิดห้อง
                    </Button>
                  )}
                </>
              }
            />
            {archived && <p className="notice">ห้องนี้ปิดแล้ว ดูประวัติและรายงานได้ แต่เพิ่มนักเรียน ส่งงาน หรือสอบไม่ได้</p>}
            <Tabs
              value={tab}
              onChange={setTab}
              items={[
                { id: 'lessons', label: 'บทเรียนและแบบทดสอบ' },
                { id: 'members', label: 'นักเรียน' },
                { id: 'assignments', label: 'งาน' },
              ]}
            />
            {tab === 'lessons' && <LessonsTab room={room} archived={archived} />}
            {tab === 'members' && <MembersTab room={room} archived={archived} />}
            {tab === 'assignments' && <AssignmentsTab room={room} archived={archived} />}

            {dialog === 'edit' && (
              <ClassroomForm
                room={room}
                onClose={close}
                onSaved={() => {
                  close();
                  state.reload();
                }}
              />
            )}
            {dialog === 'archive' && (
              <ConfirmModal
                title="ปิดห้องเรียน"
                text="นักเรียนจะเรียน สอบ และส่งงานในห้องนี้ไม่ได้ ข้อมูลเดิมยังอยู่ครบ และเปิดห้องอีกครั้งได้"
                confirmLabel="ปิดห้อง"
                danger
                busy={busy}
                onConfirm={() => setRoomState('archived', 'ปิดห้องแล้ว')}
                onClose={close}
              />
            )}
          </>
        );
      }}
    </Load>
  );
}

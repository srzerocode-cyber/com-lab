// รายการห้องเรียนของครู
import { useSearchParams } from 'react-router';
import { Plus, School } from 'lucide-react';
import RoomCard from '@/components/RoomCard';
import PageHeader from '@/components/layout/PageHeader';
import Button from '@/components/ui/Button';
import { Empty, Load } from '@/components/ui/States';
import { useLoad } from '@/hooks/useLoad';
import { teacherRoomLinks } from '@/lib/roomLinks';
import ClassroomForm from '@/pages/teacher/ClassroomForm';
import { listClassrooms } from '@/services/classrooms';

export default function Classrooms() {
  const state = useLoad(listClassrooms);
  const [params, setParams] = useSearchParams();
  const openForm = () => setParams({ new: 1 }, { replace: true });
  const closeForm = () => setParams({}, { replace: true });
  const group = (rooms) => (
    <ul className="room-grid">
      {rooms.map((room) => (
        <RoomCard
          key={room.id}
          room={room}
          to={`/teacher/classrooms/${room.id}`}
          shortcuts={teacherRoomLinks(room.id)}
        />
      ))}
    </ul>
  );
  return (
    <>
      <PageHeader
        title="ห้องเรียน"
        actions={
          <Button icon={Plus} onClick={openForm}>
            สร้างห้องเรียน
          </Button>
        }
      />
      <Load state={state}>
        {(rooms) => {
          const active = rooms.filter((room) => room.state === 'active');
          const archived = rooms.filter((room) => room.state === 'archived');
          return (
            <>
              {active.length ? (
                group(active)
              ) : (
                <Empty icon={School} title="ไม่มีห้องที่เปิดอยู่" text="สร้างห้องแล้วเพิ่มบทเรียนและนักเรียนเข้าห้อง" />
              )}
              {archived.length > 0 && (
                <section className="section">
                  <header>
                    <h2>ห้องที่ปิดแล้ว</h2>
                  </header>
                  {group(archived)}
                </section>
              )}
            </>
          );
        }}
      </Load>
      {params.get('new') && (
        <ClassroomForm
          onClose={closeForm}
          onSaved={() => {
            closeForm();
            state.reload();
          }}
        />
      )}
    </>
  );
}

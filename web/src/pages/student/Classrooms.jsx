// รายการห้องเรียนของนักเรียน
import { School } from 'lucide-react';
import RoomCard from '@/components/RoomCard';
import PageHeader from '@/components/layout/PageHeader';
import { Empty, Load } from '@/components/ui/States';
import { useLoad } from '@/hooks/useLoad';
import { studentRoomLinks } from '@/lib/roomLinks';
import { listMyClassrooms } from '@/services/classrooms';

export default function Classrooms() {
  const state = useLoad(listMyClassrooms);
  return (
    <>
      <PageHeader title="ห้องเรียน" />
      <Load state={state}>
        {(rooms) =>
          rooms.length ? (
            <ul className="room-grid">
              {rooms.map((room) => (
                <RoomCard
                  key={room.classroom_id}
                  room={room}
                  to={`/student/classrooms/${room.classroom_id}`}
                  shortcuts={studentRoomLinks(room.classroom_id)}
                  note={`ครู ${room.teacher_name}`}
                />
              ))}
            </ul>
          ) : (
            <Empty icon={School} title="ยังไม่มีห้องเรียน" text="ครูจะเป็นผู้เพิ่มคุณเข้าห้อง" />
          )
        }
      </Load>
    </>
  );
}

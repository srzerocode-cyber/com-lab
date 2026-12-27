// ตัวเลือกห้องเรียน จำห้องที่เลือกไว้ในที่อยู่เว็บ (?room=...)
import { useSearchParams } from 'react-router';

export function useClassroom(rooms, idKey = 'id') {
  const [params, setParams] = useSearchParams();
  const wanted = Number(params.get('room'));
  const room = rooms?.find((item) => item[idKey] === wanted) ?? rooms?.[0] ?? null;
  const setRoom = (id) =>
    setParams(
      (old) => {
        old.set('room', id);
        return old;
      },
      { replace: true },
    );
  return [room, setRoom];
}

export const roomName = (room) => `${room.title} (${room.room_number})`;

export default function ClassroomPicker({ rooms, value, onChange, idKey = 'id' }) {
  return (
    <label className="picker">
      <span>ห้องเรียน</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {rooms.map((room) => (
          <option key={room[idKey]} value={room[idKey]}>
            {roomName(room)}
            {room.state === 'archived' ? ' ปิดแล้ว' : ''}
          </option>
        ))}
      </select>
    </label>
  );
}

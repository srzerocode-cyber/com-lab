// การ์ดห้องเรียนแบบ Microsoft Teams: ช่องสีพร้อมเลขห้อง ชื่อห้อง และทางลัดด้านล่าง
import { Link } from 'react-router';
import Badge from '@/components/ui/Badge';

const COLORS = 6; // จำนวนสีใน .room-card--0 ถึง 5 (styles/pages.css)

// shortcuts = [{ to, label, icon }]
export default function RoomCard({ room, to, note, shortcuts }) {
  const archived = room.state === 'archived';
  const color = (room.id ?? room.classroom_id) % COLORS;
  return (
    <li className={`room-card room-card--${archived ? 'off' : color}`}>
      <div className="room-card__top">
        <span className={`room-card__tile ${room.room_number.length > 5 ? 'is-long' : ''}`} aria-hidden>
          {room.room_number}
        </span>
        <div>
          <Link to={to}>{room.title}</Link>
          <small>
            ห้อง {room.room_number} ภาคเรียน {room.term}/{room.academic_year}
          </small>
          {note && <small>{note}</small>}
          {archived && <Badge>ปิดแล้ว ดูประวัติได้</Badge>}
        </div>
      </div>
      <nav aria-label={`ทางลัด ${room.title}`}>
        {shortcuts.map(({ to: target, label, icon: Icon }) => (
          <Link key={label} to={target}>
            <Icon size={18} aria-hidden /> {label}
          </Link>
        ))}
      </nav>
    </li>
  );
}

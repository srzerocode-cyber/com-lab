// คำทักทายและวันที่ บนสุดของหน้าหลักทุกบทบาท
import { CalendarDays } from 'lucide-react';

const today = () =>
  new Date().toLocaleDateString('th-TH', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

export default function Welcome({ name, note, actions }) {
  return (
    <header className="page-header">
      <div>
        <h1>สวัสดี, {name}! 👋</h1>
        <p>{note}</p>
      </div>
      <div className="page-header__actions">
        <span className="today">
          <CalendarDays size={17} aria-hidden /> {today()}
        </span>
        {actions}
      </div>
    </header>
  );
}

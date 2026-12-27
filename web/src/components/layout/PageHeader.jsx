// หัวหน้าเพจ: ปุ่มย้อนกลับ ชื่อหน้า คำอธิบาย และปุ่มคำสั่ง
import { Link } from 'react-router';
import { ChevronLeft } from 'lucide-react';

export default function PageHeader({ title, note, back, actions }) {
  return (
    <header className="page-header">
      <div>
        {back && (
          <Link to={back.to} className="page-header__back">
            <ChevronLeft size={18} aria-hidden /> {back.label}
          </Link>
        )}
        <h1>{title}</h1>
        {note && <p>{note}</p>}
      </div>
      {actions && <div className="page-header__actions">{actions}</div>}
    </header>
  );
}

// รายการงานของนักเรียน กดได้ทั้งแถว และมีปุ่มส่งงานท้ายแถว
import { Link } from 'react-router';
import { ChevronRight, Pencil, Upload } from 'lucide-react';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import { submitMode } from '@/lib/assignmentStatus';
import { formatDateTime, formatNumber } from '@/lib/format';

const ACTIONS = {
  send: { label: 'ส่งงาน', icon: Upload, variant: 'primary' },
  resend: { label: 'แก้ไขงาน', icon: Pencil, variant: 'secondary' },
  view: { label: 'ดูงาน', icon: ChevronRight, variant: 'secondary' },
};

export default function AssignmentRows({ items, showRoom }) {
  return (
    <ul className="rows rows--link">
      {items.map((item) => (
        <li key={item.id}>
          <div className="rows__main">
            <Link to={`/student/assignments/${item.id}`}>{item.title}</Link>
            <small>
              {showRoom && item.room ? `${item.room.title} ` : ''}กำหนดส่ง {formatDateTime(item.due_at)}
            </small>
          </div>
          {item.status.late && <Badge tone="wait">ส่งช้า</Badge>}
          {item.work?.state === 'reviewed' && (
            <strong>
              {formatNumber(item.work.score)}/{formatNumber(item.max_score)}
            </strong>
          )}
          <Badge tone={item.status.tone}>{item.status.text}</Badge>
          <Action item={item} />
        </li>
      ))}
    </ul>
  );
}

function Action({ item }) {
  const { label, icon, variant } = ACTIONS[submitMode(item) ?? 'view'];
  return (
    <Button
      variant={variant}
      icon={icon}
      to={`/student/assignments/${item.id}`}
      aria-label={`${label} ${item.title}`}
    >
      {label}
    </Button>
  );
}

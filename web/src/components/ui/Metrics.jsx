// การ์ดตัวเลขสรุป items = [{ to, icon, label, value }]
import { Link } from 'react-router';
import { formatNumber } from '@/lib/format';

export default function Metrics({ items }) {
  return (
    <div className="metrics">
      {items.map(({ to, icon: Icon, label, value }) => (
        <Link key={label} to={to}>
          <span>
            <Icon size={20} aria-hidden /> {label}
          </span>
          <strong>{formatNumber(value)}</strong>
        </Link>
      ))}
    </div>
  );
}

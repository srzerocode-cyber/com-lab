// ผลต่างก่อนเรียนกับหลังเรียน หน่วยเป็นจุดร้อยละ
import { formatNumber } from '@/lib/format';

export default function ScoreChange({ value }) {
  if (value === null || value === undefined) return '-';
  const number = Number(value);
  return (
    <span className={number > 0 ? 'gain' : number < 0 ? 'loss' : ''}>
      {number > 0 && '+'}
      {formatNumber(number)}
    </span>
  );
}

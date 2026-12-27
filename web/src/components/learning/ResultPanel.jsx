// ผลหลังฝึกหรือเล่นเกมจบ
import { Award } from 'lucide-react';
import Button from '@/components/ui/Button';
import { formatPercent } from '@/lib/format';

export default function ResultPanel({ result, back, onAgain }) {
  return (
    <section className="panel result" role="status">
      <p className="muted">{result.passed ? 'ผ่านเกณฑ์' : 'ยังไม่ผ่านเกณฑ์'}</p>
      <strong className="result__score">{formatPercent((100 * result.score) / result.max_score)}</strong>
      {result.points_awarded > 0 && (
        <p className="result__points">
          <Award size={20} aria-hidden /> ได้ {result.points_awarded} แต้ม
        </p>
      )}
      <div className="inline">
        <Button onClick={onAgain}>ทำอีกครั้ง</Button>
        <Button variant="secondary" to={back}>
          กลับ
        </Button>
      </div>
    </section>
  );
}

// แถบความก้าวหน้าเป็นร้อยละ
export default function Progress({ value = 0, label }) {
  const percent = Math.round(Number(value) || 0);
  return (
    <div
      className="progress"
      role="progressbar"
      aria-valuenow={percent}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
    >
      <span style={{ width: `${percent}%` }} />
    </div>
  );
}

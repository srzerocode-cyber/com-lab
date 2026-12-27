// ปุ่มมาตรฐาน variant: primary, secondary, quiet, danger
import { Link } from 'react-router';

export default function Button({
  variant = 'primary',
  icon: Icon,
  busy,
  to,
  children,
  className = '',
  ...rest
}) {
  const classes = `button button--${variant} ${className}`;
  const inside = (
    <>
      {Icon && <Icon size={18} aria-hidden />}
      {children}
    </>
  );
  if (to) {
    return (
      <Link to={to} className={classes} {...rest}>
        {inside}
      </Link>
    );
  }
  return (
    <button
      type="button"
      className={classes}
      {...rest}
      disabled={busy || rest.disabled}
      aria-busy={busy || undefined}
    >
      {inside}
    </button>
  );
}

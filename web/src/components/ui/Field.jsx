// ช่องกรอกพร้อมป้ายชื่อและคำอธิบาย
import { useId } from 'react';

export default function Field({ label, hint, as: Tag = 'input', children, ...rest }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <Tag id={id} aria-describedby={hint ? `${id}-hint` : undefined} {...rest}>
        {children}
      </Tag>
      {hint && <small id={`${id}-hint`}>{hint}</small>}
    </div>
  );
}

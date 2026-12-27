// ตราสัญลักษณ์ COM-LAB
import logo from '@/assets/logo.svg';

export default function Logo() {
  return (
    <span className="logo">
      <img src={logo} alt="" width="38" height="38" />
      <span>
        COM<b>-LAB</b>
      </span>
    </span>
  );
}

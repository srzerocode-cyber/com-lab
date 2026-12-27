// ภาพไอคอนพิกเซล: book, chip, gamepad
export default function Sprite({ name }) {
  return <span className={`sprite sprite--${name}`} aria-hidden />;
}

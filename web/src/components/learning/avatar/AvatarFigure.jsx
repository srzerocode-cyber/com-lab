// ภาพอวตารของนักเรียน portrait = แสดงเฉพาะศีรษะ
import { useMemo } from 'react';
import { drawAvatar, drawPortrait } from './drawAvatar';

export default function AvatarFigure({ look, worn = [], size = 216, portrait = false }) {
  const wornKey = worn.join();
  const src = useMemo(() => {
    const items = wornKey.split(',');
    return (portrait ? drawPortrait(look, items) : drawAvatar(look, items)).toDataURL();
  }, [look, wornKey, portrait]);
  return (
    <img
      src={src}
      className={portrait ? 'avatar-portrait' : 'avatar'}
      width={size}
      height={portrait ? size : Math.round((size * 42) / 36)}
      alt="อวตารของคุณ"
    />
  );
}

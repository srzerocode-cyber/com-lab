// รูปผู้ใช้ ถ้าไม่มีรูปแสดงตัวอักษรแรกของชื่อ
import { useEffect, useState } from 'react';
import { fileUrl } from '@/services/storage';
import { initials } from '@/lib/format';

export default function UserPhoto({ name, path, size = 36 }) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    let active = true;
    setUrl(null);
    if (path)
      fileUrl('profile-covers', path)
        .then((link) => active && setUrl(link))
        .catch(() => {});
    return () => {
      active = false;
    };
  }, [path]);
  return (
    <span className="user-photo" style={{ width: size, height: size, fontSize: size * 0.42 }} aria-hidden>
      {url ? <img src={url} alt="" /> : initials(name)}
    </span>
  );
}

// สื่อประกอบบทเรียน: รูป วิดีโอ เสียง และเอกสาร
import { FileText } from 'lucide-react';
import { useLoad } from '@/hooks/useLoad';
import { fileUrl } from '@/services/storage';

export default function LessonMedia({ item }) {
  const { data: url, error } = useLoad(() => fileUrl('lesson-media', item.media_ref), [item.media_ref]);
  if (error) return <p className="muted">เปิดสื่อ “{item.title}” ไม่ได้</p>;
  if (!url) return <p className="muted">กำลังโหลด {item.title}</p>;
  if (item.media_type === 'document') {
    return (
      <a className="media-file" href={url} target="_blank" rel="noreferrer">
        <FileText size={22} aria-hidden /> {item.title}
      </a>
    );
  }
  return (
    <figure className="media">
      {item.media_type === 'image' && <img src={url} alt={item.title} loading="lazy" />}
      {item.media_type === 'video' && <video src={url} controls preload="metadata" />}
      {item.media_type === 'audio' && <audio src={url} controls preload="metadata" />}
      <figcaption>{item.title}</figcaption>
    </figure>
  );
}

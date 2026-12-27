// ทางลัดบนการ์ดห้องเรียน แยกตามบทบาท
import { BookOpen, ClipboardList, Info, Users } from 'lucide-react';

export const teacherRoomLinks = (id) => [
  { to: `/teacher/classrooms/${id}?tab=lessons`, label: 'บทเรียน', icon: BookOpen },
  { to: `/teacher/classrooms/${id}?tab=members`, label: 'นักเรียน', icon: Users },
  { to: `/teacher/classrooms/${id}?tab=assignments`, label: 'งาน', icon: ClipboardList },
];
export const studentRoomLinks = (id) => [
  { to: `/student/classrooms/${id}?tab=lessons`, label: 'บทเรียน', icon: BookOpen },
  { to: `/student/classrooms/${id}?tab=assignments`, label: 'งาน', icon: ClipboardList },
  { to: `/student/classrooms/${id}?tab=about`, label: 'ข้อมูลห้อง', icon: Info },
];

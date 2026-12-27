// เมนูด้านซ้ายของแต่ละบทบาท แบ่งเป็นกลุ่ม เพิ่มหรือสลับลำดับเมนูได้ที่ไฟล์นี้
import {
  BookOpen,
  ChartColumn,
  ChartNoAxesCombined,
  ClipboardList,
  Coins,
  FileCheck2,
  Gamepad2,
  History,
  LayoutDashboard,
  School,
  Settings,
  Shirt,
  TrendingUp,
  Users,
} from 'lucide-react';

export const MENU = {
  student: [
    {
      group: 'เมนูหลัก',
      items: [
        { to: '/student', label: 'หน้าหลัก', icon: LayoutDashboard, end: true },
        { to: '/student/classrooms', label: 'ห้องเรียนของฉัน', icon: School },
        { to: '/student/lessons', label: 'บทเรียน', icon: BookOpen },
        { to: '/student/games', label: 'เกมการเรียนรู้', icon: Gamepad2 },
      ],
    },
    {
      group: 'การประเมินผล',
      items: [
        { to: '/student/assignments', label: 'งานที่ได้รับ', icon: ClipboardList },
        { to: '/student/tests', label: 'แบบทดสอบ', icon: FileCheck2 },
        { to: '/student/results', label: 'ผลการเรียน', icon: ChartNoAxesCombined },
      ],
    },
    {
      group: 'ส่วนตัว',
      items: [
        { to: '/student/avatar', label: 'อวตารของฉัน', icon: Shirt },
        { to: '/student/points', label: 'แต้มสะสม', icon: Coins },
        { to: '/student/profile', label: 'ตั้งค่าบัญชี', icon: Settings },
      ],
    },
  ],
  teacher: [
    {
      group: 'เมนูหลัก',
      items: [
        { to: '/teacher', label: 'หน้าหลัก', icon: LayoutDashboard, end: true },
        { to: '/teacher/classrooms', label: 'จัดการห้องเรียน', icon: School },
        { to: '/teacher/students', label: 'นักเรียน', icon: Users },
        { to: '/teacher/lessons', label: 'บทเรียน', icon: BookOpen },
      ],
    },
    {
      group: 'การประเมินผล',
      items: [
        { to: '/teacher/tracking', label: 'ติดตามผล', icon: TrendingUp },
        { to: '/teacher/reports', label: 'รายงานผลการเรียน', icon: ChartColumn },
      ],
    },
    { group: 'ส่วนตัว', items: [{ to: '/teacher/profile', label: 'ตั้งค่าบัญชี', icon: Settings }] },
  ],
  admin: [
    {
      group: 'เมนูหลัก',
      items: [
        { to: '/admin', label: 'หน้าหลัก', icon: LayoutDashboard, end: true },
        { to: '/admin/teachers', label: 'บัญชีครู', icon: Users },
        { to: '/admin/access', label: 'ประวัติการเข้าใช้', icon: History },
      ],
    },
  ],
};

export const ROLE_NAME = { admin: 'ผู้ดูแลระบบ', teacher: 'ครู', student: 'นักเรียน' };

// ประกอบส่วนหลักของเว็บ: ข้อความแจ้งเตือน ผู้ใช้ และเส้นทางหน้า
import { RouterProvider } from 'react-router';
import { AuthProvider } from '@/app/AuthProvider';
import { router } from '@/app/routes';
import { ToastProvider } from '@/components/ui/Toast';

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </ToastProvider>
  );
}

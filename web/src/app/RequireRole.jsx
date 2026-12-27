// กันหน้าเว็บตามบทบาท สิทธิ์จริงฐานข้อมูลเป็นผู้ตรวจอีกชั้น
import { Navigate, useLocation } from 'react-router';
import { useAuth } from '@/app/AuthProvider';
import AppShell from '@/components/layout/AppShell';
import { PageLoading } from '@/components/ui/States';

export default function RequireRole({ role }) {
  const { account, ready } = useAuth();
  const location = useLocation();
  if (!ready) return <PageLoading />;
  if (!account) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (role && account.account_type !== role) return <Navigate to={`/${account.account_type}`} replace />;
  return <AppShell />;
}

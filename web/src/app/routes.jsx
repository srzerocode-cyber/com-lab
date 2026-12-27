// เส้นทางของทุกหน้า โหลดไฟล์ของหน้าเมื่อเปิดหน้านั้น
// ที่อยู่หน้าอยู่หลังเครื่องหมาย # จึงเปิดด้วย Live Server และโหลดหน้าใหม่ได้
import { createHashRouter, Navigate } from 'react-router';
import RequireRole from '@/app/RequireRole';
import { useAuth } from '@/app/AuthProvider';
import { PageLoading } from '@/components/ui/States';
import RouteError from '@/pages/shared/RouteError';

const page = (load) => async () => ({ Component: (await load()).default });

// หน้าแรกพาไปตามบทบาท
function Start() {
  const { account, ready } = useAuth();
  if (!ready) return <PageLoading />;
  return <Navigate to={account ? `/${account.account_type}` : '/login'} replace />;
}

export const router = createHashRouter([
  {
    errorElement: <RouteError />,
    HydrateFallback: PageLoading,
    children: [
      { path: '/', Component: Start },

      // ---------- เข้าสู่ระบบ ----------
      { path: '/login', lazy: page(() => import('@/pages/auth/Login')) },
      { path: '/forgot-password', lazy: page(() => import('@/pages/auth/ForgotPassword')) },
      { path: '/reset-password', lazy: page(() => import('@/pages/auth/ResetPassword')) },

      // ---------- นักเรียน ----------
      {
        path: '/student',
        element: <RequireRole role="student" />,
        children: [
          { index: true, lazy: page(() => import('@/pages/student/Dashboard')) },
          { path: 'classrooms', lazy: page(() => import('@/pages/student/Classrooms')) },
          { path: 'classrooms/:classroomId', lazy: page(() => import('@/pages/student/Classroom')) },
          { path: 'lessons', lazy: page(() => import('@/pages/student/Lessons')) },
          {
            path: 'classrooms/:classroomId/lessons/:releaseId',
            lazy: page(() => import('@/pages/student/Lesson')),
          },
          {
            path: 'classrooms/:classroomId/lessons/:releaseId/practice/:practiceId',
            lazy: page(() => import('@/pages/student/Practice')),
          },
          { path: 'tests', lazy: page(() => import('@/pages/student/Tests')) },
          { path: 'tests/:assessmentId', lazy: page(() => import('@/pages/student/TakeTest')) },
          { path: 'assignments', lazy: page(() => import('@/pages/student/Assignments')) },
          { path: 'assignments/:assignmentId', lazy: page(() => import('@/pages/student/Assignment')) },
          { path: 'games', lazy: page(() => import('@/pages/student/Games')) },
          { path: 'games/:gameId/:releaseId', lazy: page(() => import('@/pages/student/PlayGame')) },
          { path: 'results', lazy: page(() => import('@/pages/student/Results')) },
          { path: 'points', lazy: page(() => import('@/pages/student/Points')) },
          { path: 'avatar', lazy: page(() => import('@/pages/student/AvatarPage')) },
          { path: 'profile', lazy: page(() => import('@/pages/shared/Profile')) },
        ],
      },

      // ---------- ครู ----------
      {
        path: '/teacher',
        element: <RequireRole role="teacher" />,
        children: [
          { index: true, lazy: page(() => import('@/pages/teacher/Dashboard')) },
          { path: 'classrooms', lazy: page(() => import('@/pages/teacher/Classrooms')) },
          { path: 'classrooms/:classroomId', lazy: page(() => import('@/pages/teacher/Classroom')) },
          { path: 'assessments/:assessmentId', lazy: page(() => import('@/pages/teacher/Assessment')) },
          { path: 'assignments/:assignmentId', lazy: page(() => import('@/pages/teacher/Assignment')) },
          { path: 'students', lazy: page(() => import('@/pages/teacher/Students')) },
          { path: 'lessons', lazy: page(() => import('@/pages/teacher/Lessons')) },
          { path: 'lessons/:lessonId', lazy: page(() => import('@/pages/teacher/LessonPreview')) },
          { path: 'tracking', lazy: page(() => import('@/pages/teacher/Tracking')) },
          { path: 'reports', lazy: page(() => import('@/pages/teacher/Reports')) },
          { path: 'profile', lazy: page(() => import('@/pages/shared/Profile')) },
        ],
      },

      // ---------- ผู้ดูแลระบบ ----------
      {
        path: '/admin',
        element: <RequireRole role="admin" />,
        children: [
          { index: true, lazy: page(() => import('@/pages/admin/Dashboard')) },
          { path: 'teachers', lazy: page(() => import('@/pages/admin/Teachers')) },
          { path: 'access', lazy: page(() => import('@/pages/admin/AccessLog')) },
        ],
      },
      { path: '*', lazy: page(() => import('@/pages/shared/NotFound')) },
    ],
  },
]);

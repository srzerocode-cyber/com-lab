// แสดงเมื่อยังไม่ได้ตั้งค่าเชื่อมฐานข้อมูล
import AuthLayout from '@/pages/auth/AuthLayout';

export default function SetupNeeded() {
  return (
    <AuthLayout title="ยังไม่ได้เชื่อมฐานข้อมูล">
      <ol className="setup-steps">
        <li>
          เปิดไฟล์ <code>config.js</code> ในโฟลเดอร์ <code>web</code>
        </li>
        <li>ใส่ Project URL และ Publishable key จาก Supabase</li>
        <li>บันทึกไฟล์ แล้วโหลดหน้านี้ใหม่</li>
      </ol>
    </AuthLayout>
  );
}

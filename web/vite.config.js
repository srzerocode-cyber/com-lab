// ตั้งค่าการสร้างเว็บ ผลลัพธ์อยู่ในโฟลเดอร์ live เปิดด้วย Live Server
import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: './',
  // ใช้ @ แทนโฟลเดอร์ src เช่น import Button from '@/components/ui/Button'
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: {
    outDir: 'live',
    chunkSizeWarningLimit: 900,
    // ชื่อไฟล์คงที่ สร้างใหม่กี่ครั้งก็ทับไฟล์เดิม
    rollupOptions: {
      output: {
        entryFileNames: 'assets/[name].js',
        chunkFileNames: 'assets/[name].js',
        assetFileNames: 'assets/[name][extname]',
        // รวมส่วนที่ทุกหน้าใช้ร่วมกันเป็นไฟล์เดียว แยก three.js ไว้โหลดเฉพาะหน้าที่มีโมเดล
        codeSplitting: {
          groups: [
            { name: 'three', test: /node_modules[\\/]three[\\/]/ },
            {
              name: 'shared',
              test: /node_modules[\\/]|src[\\/](components[\\/](ui|layout)|services|lib|hooks|app[\\/]AuthProvider)/,
            },
          ],
        },
      },
    },
  },
});

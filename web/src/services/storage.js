// ไฟล์ทั้งหมดเป็นส่วนตัว ต้องขอลิงก์ชั่วคราวก่อนแสดง
import { supabase } from '@/lib/supabase';

export async function fileUrl(bucket, path) {
  if (!path) return null;
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, 3600);
  if (error) throw error;
  return data.signedUrl;
}

const extension = (file) =>
  file.name
    .split('.')
    .pop()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

export async function uploadFile(bucket, folder, file) {
  const path = `${folder}/${crypto.randomUUID()}.${extension(file)}`;
  const { error } = await supabase.storage.from(bucket).upload(path, file, { contentType: file.type });
  if (error) throw error;
  return path;
}

export const removeFile = (bucket, path) => supabase.storage.from(bucket).remove([path]);

// ส่วนกลางของ Edge Function: ตัวเชื่อมฐานข้อมูล ตรวจผู้ใช้ และรูปแบบคำตอบ
import { createClient } from 'npm:@supabase/supabase-js@2';

const url = Deno.env.get('SUPABASE_URL')!;
// Supabase ใส่คีย์ให้เอง ใช้คีย์แบบใหม่ก่อน ถ้าไม่มีจึงใช้แบบเดิม ห้ามส่ง secretKey ไปหน้าเว็บ
const defaultKey = (name: string) => JSON.parse(Deno.env.get(name) ?? '{}').default as string | undefined;
const publicKey = (defaultKey('SUPABASE_PUBLISHABLE_KEYS') ?? Deno.env.get('SUPABASE_ANON_KEY'))!;
const secretKey = (defaultKey('SUPABASE_SECRET_KEYS') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'))!;
const options = {
  db: { schema: 'api' as const },
  auth: { persistSession: false, autoRefreshToken: false },
};

// สิทธิ์เซิร์ฟเวอร์ ใช้เฉพาะคำสั่งที่จำเป็น
export const server = createClient(url, secretKey, options);
// สิทธิ์ผู้เยี่ยมชม ใช้ตอนเข้าสู่ระบบ
export const visitor = () => createClient(url, publicKey, options);

// ข้อผิดพลาดที่แสดงให้ผู้ใช้เห็นได้
export class UserError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

// ครอบทุก function: รับ JSON ส่งกลับ JSON และไม่เผยรายละเอียดภายใน
export function serve(work: (body: Record<string, unknown>, request: Request) => Promise<unknown>) {
  Deno.serve(async (request) => {
    if (request.method === 'OPTIONS') return new Response('ok', { headers });
    try {
      const body = await request.json().catch(() => null);
      if (request.method !== 'POST' || !body || typeof body !== 'object') throw new UserError('คำขอไม่ถูกต้อง');
      return Response.json((await work(body, request)) ?? {}, { headers });
    } catch (error) {
      if (error instanceof UserError)
        return Response.json({ message: error.message }, { status: error.status, headers });
      console.error(error);
      return Response.json({ message: 'เซิร์ฟเวอร์ทำรายการไม่สำเร็จ ลองใหม่อีกครั้ง' }, { status: 500, headers });
    }
  });
}

// ตรวจผู้ใช้จาก token แล้วคืนตัวเชื่อมที่ใช้สิทธิ์ของผู้ใช้คนนั้น (RLS ทำงานตามปกติ)
export async function requireUser(request: Request) {
  const token = request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  const { data, error } = await server.auth.getUser(token);
  if (error || !data.user) throw new UserError('เข้าสู่ระบบใหม่อีกครั้ง', 401);
  const asUser = createClient(url, publicKey, {
    ...options,
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  return { id: data.user.id, asUser };
}

// ข้อความภาษาไทยมาจากกติกาในฐานข้อมูล แสดงได้ นอกนั้นเก็บเป็นข้อผิดพลาดภายใน
export function check<T>({ data, error }: { data: T; error: { message: string } | null }): T {
  if (error) throw /[ก-๙]/.test(error.message) ? new UserError(error.message) : error;
  return data;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function readIds(body: Record<string, unknown>, ...names: string[]): number[] {
  return names.map((name) => {
    const value = body[name];
    if (!Number.isSafeInteger(value) || (value as number) < 1) throw new UserError('คำขอไม่ถูกต้อง');
    return value as number;
  });
}
export function readRequestId(body: Record<string, unknown>): string {
  if (typeof body.request_id !== 'string' || !UUID.test(body.request_id)) throw new UserError('คำขอไม่ถูกต้อง');
  return body.request_id;
}
export const readText = (value: unknown, max = 200) =>
  typeof value === 'string' ? value.trim().slice(0, max) : '';

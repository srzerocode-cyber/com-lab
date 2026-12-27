// บัญชีผู้ใช้: Admin จัดการครู ครูจัดการนักเรียน
import { callFunction, readAll, rpc, run, supabase } from '@/lib/supabase';

export const listAccounts = (type) =>
  readAll(() =>
    supabase.from('account').select('*').eq('account_type', type).order('display_name').order('id'),
  );

export const createAccount = (form) => callFunction('accounts', { action: 'create', ...form });
export const getEmail = (accountId) =>
  callFunction('accounts', { action: 'get-email', account_id: accountId });
export const setEmail = (accountId, email) =>
  callFunction('accounts', { action: 'set-email', account_id: accountId, email });

export const updateAccount = (id, values) => run(supabase.from('account').update(values).eq('id', id));
export const setAccountStatus = (id, status) =>
  rpc('set_account_status', { p_account_id: id, p_status: status });

// ประวัติเข้าใช้ เฉพาะ Admin ครั้งละ 50 รายการ
export const listAccessLog = ({ accountId = null, from = null, to = null, beforeId = null }) =>
  rpc('access_log', { p_account_id: accountId, p_from: from, p_to: to, p_limit: 50, p_before_id: beforeId });

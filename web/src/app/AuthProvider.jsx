// เก็บสถานะผู้ที่เข้าสู่ระบบ ให้ทุกหน้าใช้ผ่าน useAuth()
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import * as auth from '@/services/auth';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [account, setAccount] = useState(null);
  const [ready, setReady] = useState(false);

  // อ่านบัญชีจากฐานข้อมูล บัญชีที่ถูกระงับจะอ่านไม่ได้
  const refresh = useCallback(async () => {
    const mine = await auth.getMyAccount();
    setAccount(mine);
    return mine;
  }, []);

  useEffect(() => {
    supabase.auth
      .getSession()
      .then(({ data }) => (data.session ? refresh() : null))
      .catch(() => setAccount(null))
      .finally(() => setReady(true));
    // ออกจากระบบในแท็บอื่น หรือหมดอายุ ให้ออกในแท็บนี้ด้วย
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') setAccount(null);
    });
    return () => data.subscription.unsubscribe();
  }, [refresh]);

  const signIn = useCallback(
    async (username, password) => {
      await auth.signIn(username, password);
      const mine = await refresh();
      if (!mine) {
        await supabase.auth.signOut({ scope: 'local' });
        throw new Error('บัญชีนี้ถูกระงับ ติดต่อผู้ดูแลบัญชีของคุณ');
      }
    },
    [refresh],
  );

  const signOut = useCallback(async () => {
    await auth.signOut();
    setAccount(null);
  }, []);

  const value = useMemo(
    () => ({ account, ready, signIn, signOut, refresh }),
    [account, ready, signIn, signOut, refresh],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

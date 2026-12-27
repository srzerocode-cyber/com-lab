// แต้มสะสม อวตาร และเสื้อผ้า
import { readAll, rpc, run, supabase } from '@/lib/supabase';

export const getPointBalance = () => rpc('point_balance');
export const listPointEntries = () =>
  readAll(() => supabase.from('point_entry').select('*').order('id', { ascending: false }));

// อวตารพร้อมของที่มีและแต้ม worn คือชื่อไอเทมที่สวมอยู่ ใช้วาดตัวละคร
export async function getWardrobe() {
  const [avatar, clothing, owned, points] = await Promise.all([
    run(supabase.from('avatar').select('*').single()),
    run(supabase.from('clothing').select('*').order('required_points').order('id')),
    run(supabase.from('avatar_clothing').select('*')),
    getPointBalance(),
  ]);
  const items = clothing
    .map((item) => ({ ...item, own: owned.find((o) => o.clothing_id === item.id) }))
    .filter((item) => item.state === 'active' || item.own);
  return {
    avatarId: avatar.id,
    look: JSON.parse(avatar.appearance || '{}'),
    items,
    worn: items.filter((item) => item.own?.is_equipped).map((item) => item.asset_ref),
    points,
  };
}
export const saveLook = (avatarId, look) =>
  run(
    supabase
      .from('avatar')
      .update({ appearance: JSON.stringify(look) })
      .eq('id', avatarId),
  );
export const unlockClothing = (id) => rpc('unlock_clothing', { p_clothing_id: id });
export const equipClothing = (id, equip) => rpc('equip_clothing', { p_clothing_id: id, p_equip: equip });

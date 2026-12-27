// ฝึกปฏิบัติและเกม คะแนนคิดที่เซิร์ฟเวอร์เท่านั้น
import { callFunction, run, supabase } from '@/lib/supabase';

export const listPractices = (lessonId) =>
  run(supabase.from('practice').select('*').eq('lesson_id', lessonId).eq('state', 'active').order('id'));
export const listPracticeResults = () =>
  run(supabase.from('practice_result').select('*').order('id', { ascending: false }).limit(200));
// requestId ใหม่ต่อการทำหนึ่งครั้ง ส่งซ้ำด้วยรหัสเดิมจะไม่เกิดผลหรือแต้มซ้ำ
export const savePractice = ({ practiceId, releaseId, requestId, picks }) =>
  callFunction('record-practice', {
    practice_id: practiceId,
    release_id: releaseId,
    request_id: requestId,
    picks,
  });

export const listGames = () =>
  run(supabase.from('learning_game').select('*').eq('state', 'active').order('id'));
export const listGameResults = () =>
  run(supabase.from('game_result').select('*').order('id', { ascending: false }).limit(200));
export const saveGame = ({ gameId, releaseId, requestId, answers }) =>
  callFunction('record-game', { game_id: gameId, release_id: releaseId, request_id: requestId, answers });

// เนื้อหาเกมเป็นไฟล์ JSON ช่อง type บอกว่าใช้เกมแบบใด
export async function getGameContent(path) {
  const { data, error } = await supabase.storage.from('game-content').download(path);
  if (error) throw new Error('เปิดเนื้อหาเกมไม่ได้');
  return JSON.parse(await data.text());
}

// บันทึกผลฝึกประกอบ คิดคะแนนที่เซิร์ฟเวอร์จากชิ้นแรกที่เลือกในแต่ละขั้น
import { check, readIds, readRequestId, requireUser, serve, server, UserError } from '../_shared/server.ts';

serve(async (body, request) => {
  const { id: actor, asUser } = await requireUser(request);
  const [practiceId, releaseId] = readIds(body, 'practice_id', 'release_id');
  const requestId = readRequestId(body);
  const picks = body.picks;

  // อ่านด้วยสิทธิ์ของนักเรียน จึงเห็นเฉพาะกิจกรรมของบทที่เปิดแล้ว
  const practice = check(
    await asUser.from('practice').select('model_id, max_score').eq('id', practiceId).maybeSingle(),
  );
  if (!practice?.model_id) throw new UserError('ไม่พบกิจกรรมนี้');
  const parts =
    check(await asUser.from('model_part').select('id').eq('model_id', practice.model_id).order('id')) ?? [];
  if (!parts.length || !Array.isArray(picks) || picks.length !== parts.length)
    throw new UserError('ผลฝึกไม่ครบทุกขั้น');

  const right = parts.filter((part, index) => part.id === picks[index]).length;
  const score = Math.round((100 * Number(practice.max_score) * right) / parts.length) / 100;
  const rows = check(
    await server.rpc('record_practice_result', {
      p_actor: actor,
      p_request_id: requestId,
      p_practice_id: practiceId,
      p_release_id: releaseId,
      p_score: score,
    }),
  );
  return {
    passed: rows[0].passed,
    points_awarded: rows[0].points_awarded,
    score,
    max_score: Number(practice.max_score),
  };
});

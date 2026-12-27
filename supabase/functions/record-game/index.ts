// บันทึกผลเกม คิดคะแนนที่เซิร์ฟเวอร์จากสิ่งที่นักเรียนทำเทียบกับไฟล์เกม
import { check, readIds, readRequestId, requireUser, serve, server, UserError } from '../_shared/server.ts';

// คืนสัดส่วนคะแนน 0 ถึง 1 ตามชนิดของเกม
// deno-lint-ignore no-explicit-any
function grade(content: any, answers: unknown[]): number {
  const matched = (right: unknown[]) => {
    if (!right.length || answers.length !== right.length) throw new UserError('เล่นยังไม่จบ');
    return right.filter((item, index) => item === answers[index]).length / right.length;
  };
  // ถามตอบ: ถูกกี่ข้อ
  if (content.type === 'quiz') return matched(content.questions.map((q: { answer: number }) => q.answer));
  // ร้านช่าง: ตัวเลือกแรกตอนซื้อ แล้วตามด้วยตัวเลือกแรกตอนติดตั้ง
  if (content.type === 'workshop') {
    const names = content.parts.map((part: { name: string }) => part.name);
    return matched([...names, ...names]);
  }
  // ภารกิจ: อะไหล่ทุกชิ้นที่ลอง ชิ้นสุดท้ายต้องถูก ลองผิดหักครั้งละ 20 ต่ำสุด 60
  if (content.type === 'quest') {
    const known = answers.every((item) => content.boxes.includes(item));
    const finished = answers.length > 0 && answers.indexOf(content.answer) === answers.length - 1;
    if (!known || !finished) throw new UserError('เล่นยังไม่จบ');
    return Math.max(60, 100 - 20 * (answers.length - 1)) / 100;
  }
  throw new UserError('ไฟล์เกมนี้ไม่ถูกต้อง');
}

serve(async (body, request) => {
  const { id: actor, asUser } = await requireUser(request);
  const [gameId, releaseId] = readIds(body, 'game_id', 'release_id');
  const requestId = readRequestId(body);
  const answers = body.answers;

  const game = check(
    await asUser.from('learning_game').select('content_ref, max_score').eq('id', gameId).maybeSingle(),
  );
  if (!game) throw new UserError('ไม่พบเกมนี้');
  const { data: file, error } = await asUser.storage.from('game-content').download(game.content_ref);
  if (error) throw new UserError('เปิดเนื้อหาเกมไม่ได้');
  if (!Array.isArray(answers) || answers.length > 200) throw new UserError('คำขอไม่ถูกต้อง');
  const share = grade(JSON.parse(await file.text()), answers);
  const score = Math.round(100 * Number(game.max_score) * share) / 100;
  const rows = check(
    await server.rpc('record_game_result', {
      p_actor: actor,
      p_request_id: requestId,
      p_game_id: gameId,
      p_release_id: releaseId,
      p_score: score,
    }),
  );
  return {
    passed: rows[0].passed,
    points_awarded: rows[0].points_awarded,
    score,
    max_score: Number(game.max_score),
  };
});

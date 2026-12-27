// เปิดเกมตามชนิดในไฟล์เกม แล้วส่งผลให้เซิร์ฟเวอร์คิดคะแนนและให้แต้ม
import { useRef, useState } from 'react';
import { useParams } from 'react-router';
import { useAuth } from '@/app/AuthProvider';
import QuestGame from '@/components/game/QuestGame';
import QuizGame from '@/components/game/QuizGame';
import WorkshopGame from '@/components/game/WorkshopGame';
import ResultPanel from '@/components/learning/ResultPanel';
import PageHeader from '@/components/layout/PageHeader';
import { Load } from '@/components/ui/States';
import { useAction } from '@/hooks/useAction';
import { useLoad } from '@/hooks/useLoad';
import { getGameContent, listGames, saveGame } from '@/services/activities';
import { getWardrobe } from '@/services/rewards';

const GAMES = { quest: QuestGame, workshop: WorkshopGame, quiz: QuizGame };

export default function PlayGame() {
  const { gameId, releaseId } = useParams();
  const [round, setRound] = useState(0);
  const state = useLoad(async () => {
    const game = (await listGames()).find((item) => item.id === Number(gameId));
    if (!game) throw new Error('ไม่พบเกมนี้');
    const [content, wardrobe] = await Promise.all([getGameContent(game.content_ref), getWardrobe()]);
    if (!GAMES[content.type]) throw new Error('ไฟล์เกมนี้ไม่ถูกต้อง');
    return { game, content, wardrobe };
  }, [gameId]);
  return (
    <Load state={state}>
      {(data) => (
        <>
          <PageHeader title={data.game.title} back={{ to: '/student/games', label: 'เกมการเรียนรู้' }} />
          <Round key={round} {...data} releaseId={Number(releaseId)} onAgain={() => setRound(round + 1)} />
        </>
      )}
    </Load>
  );
}

// เล่นหนึ่งรอบ รหัสคำขอเดียวกันกันไม่ให้ได้แต้มซ้ำ
function Round({ game, content, wardrobe, releaseId, onAgain }) {
  const { account } = useAuth();
  const requestId = useRef(crypto.randomUUID());
  const [result, setResult] = useState(null);
  const { busy, act } = useAction();
  const Game = GAMES[content.type];

  const finish = (answers) =>
    act(async () => {
      setResult(await saveGame({ gameId: game.id, releaseId, requestId: requestId.current, answers }));
    });
  if (result) return <ResultPanel result={result} back="/student/games" onAgain={onAgain} />;
  return (
    <Game
      {...{ content, wardrobe, busy }}
      saveKey={`comlab-game-${account.id}-${game.id}`}
      onFinish={finish}
    />
  );
}

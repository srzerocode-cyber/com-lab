// แผนที่เกมภารกิจช่างคอม: เดิน คุยกับช่าง เปิดกล่อง และซ่อมเครื่อง
// ไฟล์นี้ดูแลเฉพาะการเดินและการวาด กติกาอยู่ใน QuestGame.jsx
const TILE = 32;
const COLS = 9;
const ROWS = 7;
const STEP = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
// ของในแผนที่ [แถวนอน, แถวตั้ง, ชนิด, หมายเลขกล่อง]
const OBJECTS = [
  [2, 2, 'npc'],
  [4, 1, 'box', 1],
  [6, 2, 'box', 2],
  [6, 5, 'box', 3],
  [1, 5, 'pc'],
];
const TREES = [
  [1, 1],
  [3, 3],
  [4, 3],
  [5, 1],
  [7, 4],
  [3, 5],
  [7, 1],
  [1, 3],
];
for (let col = 0; col < COLS; col++)
  for (let row = 0; row < ROWS; row++)
    if (!col || !row || col === COLS - 1 || row === ROWS - 1) TREES.push([col, row]);

export const QUEST_SIZE = { width: COLS * TILE, height: ROWS * TILE };

export function createQuestMap(canvas, hero) {
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const player = { x: 2, y: 4 };
  let repaired = false;
  const rect = (x, y, w, h, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };

  function drawTree(x, y) {
    rect(x + 5, y + 22, 23, 7, '#41834b');
    rect(x + 12, y + 17, 8, 12, '#634045');
    const leaves = [
      [3, 9, 26, 13, '#175557'],
      [7, 4, 19, 20, '#175557'],
      [9, 1, 14, 23, '#175557'],
      [5, 9, 22, 10, '#13805b'],
      [9, 5, 14, 15, '#22aa5e'],
      [11, 3, 10, 11, '#55cd61'],
      [8, 8, 8, 7, '#55cd61'],
      [10, 7, 5, 4, '#a9eb60'],
    ];
    for (const [dx, dy, w, h, color] of leaves) rect(x + dx, y + dy, w, h, color);
  }
  function drawBox(x, y, number) {
    rect(x + 3, y + 6, 26, 21, '#5e3548');
    rect(x + 5, y + 8, 22, 17, '#be592a');
    rect(x + 6, y + 8, 20, 6, '#ffb333');
    rect(x + 4, y + 15, 24, 3, '#7a3a30');
    rect(x + 13, y + 14, 6, 7, '#ffe366');
    ctx.fillStyle = '#4b234c';
    ctx.font = 'bold 9px monospace';
    ctx.fillText(number, x + 13, y + 14);
  }
  function drawNpc(x, y) {
    rect(x + 7, y + 9, 18, 15, '#28214a');
    rect(x + 9, y + 10, 14, 10, '#ffd696');
    rect(x + 5, y + 6, 22, 6, '#923c54');
    rect(x + 9, y + 2, 14, 5, '#e84f51');
    for (const dx of [11, 19]) rect(x + dx, y + 13, 2, 4, '#382039');
    rect(x + 9, y + 21, 14, 7, '#f35b49');
    rect(x + 15, y - 8, 3, 6, '#fff');
    rect(x + 15, y - 1, 3, 2, '#fff');
  }
  function drawComputer(x, y) {
    rect(x + 2, y + 5, 28, 20, '#373359');
    rect(x + 4, y + 7, 24, 15, '#edfaff');
    rect(x + 7, y + 9, 18, 11, repaired ? '#24de9f' : '#16324c');
    rect(x + 7, y + 26, 19, 3, '#eeeefe');
  }
  function draw() {
    for (let row = 0; row < ROWS; row++)
      for (let col = 0; col < COLS; col++) {
        const x = col * TILE;
        const y = row * TILE;
        const road = row === 4 || col === 2 || (col === 6 && row > 1) || (row === 2 && col >= 4);
        rect(x, y, TILE, TILE, road ? '#f9cf80' : '#8dd963');
        for (let k = 0; k < 8; k++)
          rect(
            x + ((col * 31 + row * 7 + k * 13) % 29),
            y + ((row * 23 + k * 17) % 28),
            3,
            2,
            road ? '#eeb873' : k === 0 ? '#fff494' : '#67bb62',
          );
      }
    for (const [col, row] of TREES) drawTree(col * TILE, row * TILE);
    for (const [col, row, kind, number] of OBJECTS) {
      const x = col * TILE;
      const y = row * TILE;
      rect(x + 3, y + 23, 27, 6, '#98785a');
      if (kind === 'box') drawBox(x, y, number);
      else if (kind === 'npc') drawNpc(x, y);
      else drawComputer(x, y);
    }
    const x = player.x * TILE;
    const y = player.y * TILE;
    rect(x + 6, y + 26, 21, 5, '#927455');
    ctx.drawImage(hero, x + 3, y + 1, 26, 30);
  }

  draw();
  return {
    move(direction) {
      const [dx, dy] = STEP[direction];
      const x = player.x + dx;
      const y = player.y + dy;
      if ([...TREES, ...OBJECTS].some(([col, row]) => col === x && row === y)) return;
      Object.assign(player, { x, y });
      draw();
    },
    // ของที่อยู่ช่องติดกัน คืนค่า { kind, number } หรือ null
    nearby() {
      const found = OBJECTS.find(([col, row]) => Math.abs(col - player.x) + Math.abs(row - player.y) === 1);
      return found ? { kind: found[2], number: found[3] } : null;
    },
    repair() {
      repaired = true;
      draw();
    },
  };
}

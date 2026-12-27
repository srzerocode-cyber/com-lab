// ดันเจี้ยนคลังอะไหล่ 3 ห้อง: การเดิน การต่อสู้ และการวาด
// แจ้งสถานะกลับไปที่หน้าเว็บผ่าน onStatus และ onSay
const TILE = 32;
const COLS = 10;
const ROWS = 7;
export const DUNGEON_SIZE = { width: COLS * TILE, height: ROWS * TILE };

export const DUNGEON_ROOMS = [
  {
    name: 'ทางเข้าคลัง',
    enemy: 'สไลม์ฝุ่น',
    hp: 3,
    reach: 1,
    pace: 620,
    windup: 650,
    recovery: 900,
    color: '#78dd9a',
  },
  {
    name: 'ห้องควบคุมประตู',
    enemy: 'หุ่นเฝ้าคลัง',
    hp: 4,
    reach: 3,
    pace: 490,
    windup: 700,
    recovery: 1050,
    color: '#81c9ff',
  },
  {
    name: 'ห้องจ่ายไฟ',
    enemy: 'หุ่นขนอะไหล่',
    hp: 7,
    reach: 2,
    pace: 390,
    windup: 780,
    recovery: 1200,
    color: '#ee8e79',
  },
];
const CONTROL_ROOM = 1; // ห้องที่ต้องกู้ใบส่งของก่อนเปิดประตู
const BOSS_ROOM = 2;
const DIRECTIONS = { up: [0, -1], left: [-1, 0], down: [0, 1], right: [1, 0] };
const DOOR = { x: 8, y: 3 };
const COMPUTER = { x: 6, y: 2 };
const distance = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

// progress = { cleared: [เลขห้องที่ผ่าน], doorUnlocked }
export function createDungeon(canvas, { hero, progress, onStatus, onSay, onClear, onTerminal, onExit }) {
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const cleared = new Set(progress.cleared);
  let doorUnlocked = progress.doorUnlocked;
  let room = 0;
  let player;
  let monster;
  let phase; // chase = เดินเข้าหา, strike = กำลังจะโจมตี, recover = พัก
  let threat; // ช่องแดงที่กำลังจะโดนโจมตี
  let facing;
  let nextEnemy;
  let nextAttack = 0;
  let nextDash = 0;
  let bossTurn = 0;
  let flashUntil = 0;
  let swingUntil = 0;

  function enter(index) {
    room = index;
    player = { x: 1, y: 3, hp: 5 };
    monster = { x: 5, y: 3, hp: cleared.has(room) ? 0 : DUNGEON_ROOMS[room].hp };
    phase = 'chase';
    threat = [];
    facing = 'right';
    nextEnemy = performance.now() + 1100;
    nextAttack = nextDash = bossTurn = flashUntil = swingUntil = 0;
    onTerminal(false);
    if (monster.hp) onSay('เดินเข้าหามอนสเตอร์แล้วฟาดประแจจากช่องติดกัน');
    else if (room === CONTROL_ROOM && !doorUnlocked) onSay('ตรวจเครื่องควบคุมก่อนเปิดประตู');
    else onSay('เดินไปที่ประตูด้านขวา');
    report();
    draw();
  }
  function report() {
    onStatus({ room, hp: player.hp, enemyHp: monster.hp, phase, cleared: cleared.size });
  }

  // ---------- วาด ----------
  function tile(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }
  function drawFloor() {
    for (let row = 0; row < ROWS; row++)
      for (let col = 0; col < COLS; col++) {
        const x = col * TILE;
        const y = row * TILE;
        const wall = !row || row === ROWS - 1 || !col || col === COLS - 1;
        tile(x, y, TILE, TILE, wall ? '#19263b' : (row + col) % 2 ? '#35465f' : '#304159');
        if (wall) {
          tile(x + 1, y + 2, 30, 12, '#465b78');
          tile(x + 2, y + 16, 14, 12, '#314460');
          tile(x + 18, y + 16, 12, 12, '#314460');
        } else tile(x + 5, y + 24, 11, 2, '#26364c');
      }
  }
  function drawDoor() {
    const open = !monster.hp && (room !== CONTROL_ROOM || doorUnlocked);
    const x = DOOR.x * TILE;
    const y = DOOR.y * TILE;
    tile(x + 5, y + 3, 22, 26, '#122037');
    tile(x + 8, y + 5, 16, 23, open ? '#62d5a7' : '#7e8ba3');
    tile(x + 19, y + 17, 3, 3, '#f8d28c');
  }
  function drawComputer() {
    const x = COMPUTER.x * TILE;
    const y = COMPUTER.y * TILE;
    tile(x + 3, y + 6, 26, 20, '#121c30');
    tile(x + 6, y + 8, 20, 12, doorUnlocked ? '#62d5a7' : '#ffcb76');
    tile(x + 13, y + 25, 6, 3, '#91a9c9');
  }
  function drawMonster(now) {
    const foe = DUNGEON_ROOMS[room];
    const x = monster.x * TILE;
    const y = monster.y * TILE;
    const boss = room === BOSS_ROOM;
    tile(x + 3, y + 24, 26, 5, '#172439');
    const body = now < flashUntil ? '#fff5cd' : phase === 'recover' ? '#8897af' : foe.color;
    tile(x + (boss ? 4 : 7), y + 8, boss ? 24 : 18, 17, body);
    tile(x + 10, y + 4, 12, 6, foe.color);
    tile(x + 10, y + 13, 3, 4, '#162039');
    tile(x + 19, y + 13, 3, 4, '#162039');
    tile(x + 5, y + 28, 22, 2, '#1b2538');
    tile(x + 5, y + 28, (22 * monster.hp) / foe.hp, 2, '#ffca75');
  }
  function draw() {
    const now = performance.now();
    drawFloor();
    for (const cell of threat) {
      tile(cell.x * TILE + 1, cell.y * TILE + 1, 30, 30, '#ab4b53');
      tile(cell.x * TILE + 3, cell.y * TILE + 3, 26, 2, '#ff9192');
    }
    drawDoor();
    if (room === CONTROL_ROOM) drawComputer();
    if (monster.hp) drawMonster(now);
    tile(player.x * TILE + 6, player.y * TILE + 25, 20, 4, '#162338');
    ctx.drawImage(hero, player.x * TILE + 3, player.y * TILE + 1, 26, 30);
    if (now < swingUntil) {
      const [dx, dy] = DIRECTIONS[facing];
      const x = player.x * TILE + 16 + dx * 19;
      const y = player.y * TILE + 16 + dy * 19;
      tile(x - 7, y - 5, 14, 10, '#fff1a4');
      tile(x - 4, y - 7, 8, 14, '#fffad4');
    }
  }

  // ---------- มอนสเตอร์ ----------
  const isOpen = (cell) =>
    cell.x > 0 &&
    cell.x < COLS - 1 &&
    cell.y > 0 &&
    cell.y < ROWS - 1 &&
    distance(cell, DOOR) > 0 &&
    (room !== CONTROL_ROOM || distance(cell, COMPUTER) > 0);

  function strike(now, foe) {
    if (threat.some((cell) => distance(player, cell) === 0)) {
      player.hp -= room === BOSS_ROOM ? 2 : 1;
      if (player.hp <= 0) {
        enter(room);
        onSay('คุณถอยกลับมาหน้าห้อง ลองหลบช่องแดงก่อนกลับเข้าไปตี');
        return;
      }
      onSay('โดนโจมตี มอนสเตอร์กำลังพัก');
    } else onSay('หลบสำเร็จ มอนสเตอร์กำลังพัก');
    threat = [];
    phase = 'recover';
    nextEnemy = now + foe.recovery;
  }
  function aim(now, foe) {
    const horizontal = Math.abs(player.x - monster.x) >= Math.abs(player.y - monster.y);
    const wave = room === BOSS_ROOM && bossTurn++ % 2 === 1;
    for (let y = 1; y < ROWS - 1; y++)
      for (let x = 1; x < COLS - 1; x++) {
        const cell = { x, y };
        const range = distance(cell, monster);
        const line = horizontal ? y === monster.y : x === monster.x;
        const covered =
          room === CONTROL_ROOM ? line : room === 0 || wave || x === monster.x || y === monster.y;
        if (range > 0 && range <= foe.reach && covered && isOpen(cell)) threat.push(cell);
      }
    phase = 'strike';
    nextEnemy = now + foe.windup;
    if (room === CONTROL_ROOM) onSay('หุ่นกำลังยิงเป็นแนว หลบออกด้านข้าง');
    else if (wave) onSay('บอสกำลังทุบพื้นรอบตัว พุ่งออกจากพื้นที่แดง');
    else onSay('ระวังช่องแดง');
  }
  function enemyTurn(now) {
    const foe = DUNGEON_ROOMS[room];
    if (phase === 'strike') strike(now, foe);
    else if (phase === 'recover') {
      phase = 'chase';
      nextEnemy = now + 100;
    } else if (distance(player, monster) <= foe.reach) aim(now, foe);
    else {
      const next = Object.values(DIRECTIONS)
        .map(([dx, dy]) => ({ x: monster.x + dx, y: monster.y + dy }))
        .find((cell) => isOpen(cell) && distance(player, cell) < distance(player, monster));
      if (next) Object.assign(monster, next);
      nextEnemy = now + foe.pace;
    }
    report();
  }

  // ---------- คำสั่งของผู้เล่น ----------
  function move(direction) {
    facing = direction;
    const [dx, dy] = DIRECTIONS[direction];
    const next = { x: player.x + dx, y: player.y + dy };
    if (!isOpen(next) || (monster.hp && distance(next, monster) === 0)) return;
    Object.assign(player, next);
    onTerminal(false);
    draw();
  }
  function dash() {
    const now = performance.now();
    if (now < nextDash) return;
    const before = { x: player.x, y: player.y };
    move(facing);
    move(facing);
    if (distance(before, player) > 0) nextDash = now + 750;
  }
  function attack() {
    const now = performance.now();
    if (!monster.hp || now < nextAttack) return;
    nextAttack = now + 320;
    swingUntil = now + 140;
    if (distance(player, monster) !== 1) {
      onSay('ฟาดไม่ถึง ต้องอยู่ช่องติดกับมอนสเตอร์');
      draw();
      return;
    }
    facing = Object.keys(DIRECTIONS).find(
      (name) => player.x + DIRECTIONS[name][0] === monster.x && player.y + DIRECTIONS[name][1] === monster.y,
    );
    // ตอนพักโดนแรงสองเท่า บอสเปิดเกราะเฉพาะตอนพัก
    const damage = phase === 'recover' ? 2 : room === BOSS_ROOM ? 0 : 1;
    monster.hp = Math.max(0, monster.hp - damage);
    if (damage) flashUntil = now + 160;
    onSay(damage ? `ฟาดโดน ลด ${damage} HP` : 'เกราะบอสยังปิดอยู่ รอจังหวะพักแล้วสวน');
    if (!monster.hp) {
      threat = [];
      cleared.add(room);
      onClear(room);
      onSay(
        room === CONTROL_ROOM && !doorUnlocked
          ? 'เคลียร์ห้องแล้ว ไปที่เครื่องควบคุมประตู'
          : 'เคลียร์ห้องแล้ว ไปที่ประตูด้านขวา',
      );
    }
    report();
    draw();
  }
  function interact() {
    if (room === CONTROL_ROOM && !monster.hp && distance(player, COMPUTER) === 1) return onTerminal(true);
    if (distance(player, DOOR) !== 1) return onSay('เดินไปช่องติดประตูหรือเครื่องควบคุมก่อน');
    if (monster.hp) return onSay('ปราบมอนสเตอร์ก่อนเปิดประตู');
    if (room === CONTROL_ROOM && !doorUnlocked) return onSay('เปิดใบส่งของที่เครื่องควบคุมก่อน');
    if (room === BOSS_ROOM) return onExit();
    return enter(room + 1);
  }

  const first = DUNGEON_ROOMS.findIndex(
    (_, index) => !cleared.has(index) || (index === CONTROL_ROOM && !doorUnlocked),
  );
  enter(first < 0 ? BOSS_ROOM : first);
  const timer = setInterval(() => {
    if (document.hidden) return;
    const now = performance.now();
    if (monster.hp && now >= nextEnemy) enemyTurn(now);
    if (monster.hp || now < swingUntil + 70) draw();
  }, 50);

  return {
    move,
    dash,
    attack,
    interact,
    unlockDoor() {
      doorUnlocked = true;
      draw();
    },
    dispose: () => clearInterval(timer),
  };
}

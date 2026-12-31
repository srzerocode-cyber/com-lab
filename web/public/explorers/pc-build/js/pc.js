// กฎของเครื่องตัวอย่าง: ลำดับการประกอบ และเครื่องจะแสดงอาการอะไรเมื่อบางจุดผิด
// ไฟล์นี้ไม่ยุ่งกับหน้าจอหรือโมเดล จึงทดสอบแยกได้

// สถานะของชิ้นส่วน: out = ยังไม่ใส่, loose = ใส่แล้วแต่ไม่แน่น, in = ใส่แน่นแล้ว
export const empty = () => ({
  lever: false, // ก้านล็อกซ็อกเก็ต true คือยกขึ้น
  cpu: 'out',
  hooks: false, // ง้างสลักสล็อต RAM รอไว้ก่อนใส่แผง
  ramA: 'out',
  ramB: 'out',
  ssd: 'out',
  paste: false,
  film: false, // ฟิล์มใต้ฐานชุดระบายความร้อนยังไม่ลอก
  cooler: 'out',
  cpuFan: 'out', // สายพัดลม CPU ที่ขั้ว CPU_FAN
  posts: false,
  board: 'bench', // bench = บนโต๊ะ, case = ในเคส
  glass: 'on',
  panel: 'on',
  psu: 'out',
  hdd: 'out',
  atx: 'out',
  eps: 'out',
  sataPower: 'out',
  sataData: 'out',
  powerSw: 'out',
  frontPorts: 'out',
  slots: 'on', // แผ่นปิดช่องหลังเคส
  card: 'out',
  cardPower: 'out',
  ties: false,
  desk: false, // คีย์บอร์ด เมาส์ ไมโครโฟน และชุดหูฟัง
  video: null, // สายจอเสียบที่ card หรือ board
  cord: false,
  power: false,
});

// ลำดับตามบทที่ 2 ปิดท้ายด้วยอุปกรณ์บนโต๊ะ แต่ละรายการคือ [วินาที, สิ่งที่เปลี่ยน, ข้อความบรรทัดที่เท่าไร, มุมกล้องใหม่ถ้ามี]
export const build = [
  {
    id: 'cpu',
    view: 'socket',
    do: [
      [0.3, { lever: true }, 0],
      [1.5, { cpu: 'in' }, 1],
      [3.6, { lever: false }, 2],
    ],
  },
  {
    id: 'ram',
    view: 'ram',
    do: [
      [0.4, { hooks: true }, 0],
      [1.6, { ramA: 'loose' }, 1],
      [3.3, { ramA: 'in' }, 2],
      [4.6, { ramB: 'loose' }, 3],
      [6.3, { ramB: 'in', hooks: false }, 3],
    ],
  },
  {
    id: 'ssd',
    view: 'ssd',
    do: [
      [0.4, { ssd: 'loose' }, 0],
      [2.4, { ssd: 'in' }, 1],
    ],
  },
  {
    id: 'cooler',
    view: 'bench',
    do: [
      [0.3, { paste: true }, 0],
      [1.6, { cooler: 'in' }, 1],
      [4, { cpuFan: 'in' }, 2, 'benchFan'],
    ],
  },
  {
    id: 'board',
    view: 'move',
    do: [
      [0.3, { glass: 'off', panel: 'off' }, 0],
      [1.9, { posts: true }, 1],
      [3.2, { board: 'case' }, 2],
    ],
  },
  {
    id: 'psu',
    view: 'back',
    do: [
      [0.8, { psu: 'in' }, 0],
      [3, { hdd: 'in' }, 1],
    ],
  },
  {
    id: 'cables',
    view: 'back',
    do: [
      [1.2, { atx: 'in' }, 0],
      [2.6, null, 0, 'atx'],
      [5, { eps: 'in' }, 1, 'eps'],
      [8, { sataPower: 'in', sataData: 'in' }, 2, 'drive'],
      [11, { powerSw: 'in' }, 3, 'powerSw'],
      [14, { frontPorts: 'in' }, 3],
    ],
  },
  {
    id: 'card',
    view: 'card',
    do: [
      [0.5, { slots: 'off' }, 0],
      [1.8, { card: 'in' }, 1],
      [4, { cardPower: 'in' }, 2],
    ],
  },
  {
    id: 'finish',
    view: 'back',
    do: [
      [0.8, { ties: true }, 0],
      [2.2, { panel: 'on' }, 1],
    ],
  },
  {
    id: 'desk',
    view: 'rear',
    do: [
      [0.8, { video: 'card' }, 0],
      [3.6, { desk: true }, 1, 'monitor'],
      [6, null, 2],
    ],
  },
];

// เครื่องหลังทำครบ n ขั้น
export function after(n) {
  const state = empty();
  for (const step of build.slice(0, n)) for (const [, change] of step.do) Object.assign(state, change);
  return state;
}
export const complete = () => after(build.length);

const tight = (...parts) => parts.every((part) => part === 'in');

// เปิดเครื่องแล้วเกิดอะไรขึ้น
export function outcome(s) {
  // ต้องมีไฟบ้าน สาย 24 พิน และสายปุ่มเปิดเครื่อง เครื่องจึงเริ่มทำงาน
  const running = s.power && s.cord && tight(s.psu, s.atx, s.powerSw) && s.board === 'case';
  const cpuReady = running && tight(s.cpu, s.eps);
  const ram = cpuReady ? [s.ramA, s.ramB].filter((part) => part === 'in').length : 0;
  const started = cpuReady && ram > 0;
  // เครื่องนี้ตั้งให้ส่งภาพจากการ์ดจอเท่านั้น
  const picture = started && s.video === 'card' && tight(s.card, s.cardPower);
  const fanTurns = running && s.cpuFan === 'in';
  return {
    running,
    fanTurns,
    ram,
    picture,
    ssd: started && s.ssd === 'in',
    hdd: started && tight(s.hdd, s.sataPower, s.sataData),
    // ความร้อนออกไม่ได้ เครื่องจะดับเองหลังเปิดไปสักพัก
    overheats: started && (!fanTurns || s.film || s.cooler !== 'in' || !s.paste),
    light: !running ? null : !cpuReady ? 'CPU' : !ram ? 'DRAM' : null,
  };
}

// จุดที่ตรวจได้ part = ชิ้นที่ให้กล้องไปดู
export const checks = {
  mains: { view: 'rearPower' },
  atx: { view: 'atx' },
  powerSw: { view: 'powerSw' },
  eps: { view: 'eps' },
  ram: { view: 'ramIn' },
  ramSlots: { view: 'ramIn' },
  video: { view: 'rear' },
  ssd: { view: 'ssdIn', aside: true }, // การ์ดจอบังแผง ต้องถอดออกก่อน
  ssdType: { view: 'ssdIn', aside: true },
  film: { view: 'base', lift: true }, // ต้องยกชุดระบายความร้อนออกมาดูใต้ฐาน
  cpuFan: { view: 'cpuFan' },
  mount: { view: 'coolerIn' },
};

// สาเหตุที่ซ่อนไว้ break = ทำให้ผิด, at = จุดตรวจที่จะเจอ
export const faults = {
  atx: { at: 'atx', break: { atx: 'loose' } },
  powerSw: { at: 'powerSw', break: { powerSw: 'loose' } },
  eps: { at: 'eps', break: { eps: 'loose' } },
  ramBoth: { at: 'ram', break: { ramA: 'loose', ramB: 'loose' } },
  video: { at: 'video', break: { video: 'board' } },
  ramA: { at: 'ram', break: { ramA: 'loose' } },
  ramB: { at: 'ram', break: { ramB: 'loose' } },
  ssd: { at: 'ssd', break: { ssd: 'loose' } },
  film: { at: 'film', break: { film: true } },
  cpuFan: { at: 'cpuFan', break: { cpuFan: 'loose' } },
};

// ห้าอาการจากตารางท้ายบท จุดตรวจเรียงจากที่ดูง่ายไปยาก
export const symptoms = [
  { id: 'silent', checks: ['mains', 'atx', 'powerSw'], faults: ['atx', 'powerSw'] },
  { id: 'dark', checks: ['eps', 'ram', 'video'], faults: ['eps', 'ramBoth', 'video'] },
  { id: 'halfRam', checks: ['ramSlots', 'ram'], faults: ['ramB', 'ramA'] },
  { id: 'noSsd', checks: ['ssdType', 'ssd'], faults: ['ssd'] },
  { id: 'shutdown', checks: ['mount', 'cpuFan', 'film'], faults: ['film', 'cpuFan'] },
];

// ค่าที่ถูกต้องของทุกจุดที่สาเหตุนี้ทำให้ผิด
export function repair(fault) {
  const good = complete();
  return Object.fromEntries(Object.keys(faults[fault].break).map((key) => [key, good[key]]));
}

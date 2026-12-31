// หน้าจอพาดูแรมทีละขั้นของ COM-LAB ใช้หน้าตาและลำดับเดียวกับหน้าเมาส์ (explorers/viper-mouse)
// ไฟล์นี้ดูแลปุ่ม คำอธิบาย และภาพเคลื่อนไหวในขั้นที่ 3 ส่วนการแสดงโมเดลอยู่ในโฟลเดอร์ js
import * as THREE from 'three';
import { CAM, Explorer } from './js/Explorer.js';
import { KIT, SLOTS, TARGETS, clockMHz, readout, seated, seatedSlots, where } from './js/ram.js';
import { mainParts, presses, questions, steps } from './guide-text.js';
import { drawFlows } from '../shared/flow.js';

const byId = (id) => document.getElementById(id);
const panel = byId('g-panel');

// สถานะของหน้าจอ: mode คือ home, explore, press หรือ work
const ui = {
  mode: 'home',
  press: null,
  search: '',
  open: {},
  look: 'solid', // การแสดงผลที่เลือกในหน้าตั้งค่า
  light: 'clean_engineering',
  labels: false,
  speed: 1,
  playing: true,
  story: null, // เรื่องที่กำลังเล่นในขั้นที่ 3
  todo: [], // สิ่งที่จะเกิดต่อในขั้นที่ 2 ตามเวลา
  time: 0,
  step: 0,
  busy: null, // กำลังเปลี่ยนฉาก เวลาจะหยุดรอ
  flows: null, // ฟังก์ชันที่คืนเส้นที่กำลังวิ่งบนโมเดล
};
let app; // ระบบ 3D
let text; // ชื่อและคำอธิบายชิ้นส่วนภาษาไทย
let english;

start();

async function start() {
  byId('g-back').onclick = goBack;
  byId('g-full').hidden = !document.fullscreenEnabled;
  byId('g-full').onclick = () =>
    document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
  byId('k-retry').onclick = () => location.reload();
  try {
    app = new Explorer(byId('k-view'), { assetBase: 'models', metadataBase: 'metadata' });
    app.addEventListener('progress', (event) => {
      byId('k-bar').style.transform = `scaleX(${event.detail})`;
    });
    const packs = await app.loader.metadata(['localization_th', 'localization_en']);
    text = packs.localization_th;
    english = packs.localization_en;
    app.name = (id) => (id === 'data_bank' ? bankLabel() : (text.ui[id] ?? partName(id))); // ชื่อบนป้ายข้างโมเดล
    app.targetName = (id) => text.ui[`t_${id}`]; // ชื่อช่องขณะกำลังใส่ชิ้นส่วน
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    app.setReduced(calm.matches);
    calm.addEventListener('change', () => app.setReduced(calm.matches));
    app.onResize = fitView;
    await app.init();
  } catch (error) {
    console.error(error);
    byId('k-loading').textContent = 'เปิดโมเดลไม่สำเร็จ ตรวจสอบอินเทอร์เน็ตแล้วลองอีกครั้ง';
    byId('k-retry').hidden = false;
    panel.replaceChildren();
    return;
  }
  setLight('clean_engineering');
  app.onStep = tick;
  app.onFrame = drawOverlay;
  app.onPick = pickPart;
  app.addEventListener('select', onSelect);
  app.addEventListener('change', () => (syncSplit(), render()));
  app.addEventListener('motion', syncSplit);
  app.addEventListener('level', () => partRecords.clear());
  buildTools();
  buildSettings();
  buildKeyboardControl();
  byId('k-cover').hidden = true;
  render();
  window.explorer = app;
}

// อยู่ในบทเรียน: บอกหน้าเว็บให้ปิด เปิดเดี่ยว ๆ: กลับหน้าเว็บ
function goBack() {
  if (window.parent !== window) window.parent.postMessage('comlab:close-explorer', location.origin);
  else location.href = '../../index.html';
}
/* ---------- เปลี่ยนขั้นและสั่งโมเดล ---------- */

function go(mode) {
  stopShow();
  if (app.materials.isolated) app.isolate(false);
  Object.assign(ui, { mode, press: null, open: {}, playing: true });
  if (app.selected) app.select(null);
  app.camera.controls.autoRotate = false;
  app.explodeTo(mode === 'explore' ? 1 : 0);
  applyLook();
  render();
  panel.scrollTop = 0;
}

// ฉากพิเศษคือฉากใส่แรม ภาพเทียบรอยบาก และชิปขยาย ฉากเหล่านี้กำหนดการแสดงผลเอง
const inScene = () => !!app.lesson || !!app.key || app.section;

const insideNow = () =>
  ui.mode === 'explore' && /^dimm_0[12]_(?!spreader|print|label)/.test(app.selected ?? '');

function applyLook() {
  if (inScene()) return;
  const look = ui.story || ui.press ? 'solid' : ui.look;
  // ชิ้นที่อยู่ข้างในถูกแผงด้านนอกบัง จึงซ่อนแผงไว้ขณะดูชิ้นนั้น
  app.look(look === 'cutaway' ? 'solid' : look === 'solid' && insideNow() ? 'bare' : look);
  app.cut(look === 'cutaway' && app.explosion.target < 0.3); // ผ่าครึ่งได้เฉพาะตอนประกอบอยู่
}

// ชิ้นนี้ต้องดูในฉากไหน ไม่มีฉากคือดูที่ตัวแรม
function sceneOf(id) {
  if (app.registry.inSection(id)) return 'layers';
  return app.registry.inContext(id) ? (app.registry.get(id).used_in ?? 'install') : null;
}
// ฉาก key คือภาพเทียบรอยบากของแรมสองชนิด
const sceneNow = () => (app.section ? 'layers' : app.key ? 'key' : app.lesson);
const loadScene = (name) => (name === 'key' ? app.setKey('dimm') : app.setLesson(name));

/* คำสั่งใส่แรม ทุกคำสั่งผ่านการตรวจใน js/ram.js แรมที่ใส่ไม่ได้จะถูกยกกลับเอง */
const insert = (part, target) => {
  app.pickUp(part);
  app.place(target);
};
const latches = (slot, open) => app.setLatch(slot, null, open);
const pushDown = (slot) => ['left', 'right'].forEach((end) => app.press(slot, end));
// ทำให้เสร็จทันที ใช้เตรียมฉากก่อนเริ่ม
const atOnce = (...actions) => {
  actions.forEach((action) => action());
  app.build.finish();
};
// เส้นของช่องสัญญาณ B จะปรากฏเมื่อมีแรมในช่องนั้นเท่านั้น
const reveal = {
  context_channel_b: () => atOnce(...addSecond),
};

// เปิดฉาก คืนค่า false ถ้าเปิดไม่ได้ หรือผู้ใช้เปลี่ยนไปเรื่องอื่นระหว่างรอโหลด
async function openScene(name) {
  const mine = (ui.busy = Symbol(name));
  try {
    await loadScene(name);
  } catch (error) {
    console.error(error);
    if (ui.busy !== mine) return false;
    ui.busy = null;
    byId('g-hint').textContent = 'เปิดภาพนี้ไม่สำเร็จ ลองอีกครั้ง';
    return false;
  }
  if (ui.busy !== mine) return false;
  ui.busy = null;
  return true;
}

async function showPart(id) {
  const scene = sceneOf(id);
  ui.busy = null;
  if (scene) {
    if (sceneNow() !== scene && !(await openScene(scene))) return;
    reveal[id]?.();
  } else if (inScene()) app.explodeTo(1);
  app.select(id);
  if (!scene) lookAt(id);
}

// ทิศที่กล้องมองแต่ละชิ้น ไม่ใส่คือมองจากด้านหน้า
const FRONT = [-0.35, 0.3, 1];
const BACK = [0.35, 0.3, -1];
const viewOf = (id) => (/_back$/.test(id) ? BACK : FRONT);
const lookAt = (id) => app.focus(id, viewOf(id), 1.25);

// แตะที่โมเดล แตะที่ว่างในฉากพิเศษคือกลับไปที่ตัวแรม
function pickPart(id) {
  ui.busy = null;
  if (!id && inScene()) app.explodeTo(1);
  app.select(id);
}

function onSelect({ detail: id }) {
  if (id && ui.mode !== 'explore') {
    stopShow();
    ui.mode = 'explore';
  }
  ui.open = {};
  applyLook();
  panel.scrollTop = 0;
  render();
}

function resetAll() {
  byId('g-settings').hidePopover();
  stopShow();
  Object.assign(ui, { look: 'solid', light: 'clean_engineering', labels: false, speed: 1 });
  app.reset();
  lightReady = false; // app.reset คืนแสงเอง จึงต้องใส่สีพื้นหลังใหม่
  setLight(ui.light);
  go('home');
}

let lightReady = false;
function setLight(name) {
  if (app.lighting.name === name && lightReady) return;
  lightReady = true;
  app.lighting.set(name);
  const dark = name === 'premium_dark';
  if (!dark) app.scene.background.set('#dbe7fb');
  document.querySelector('.explorer').dataset.dark = dark;
  app.dirty = true;
}

// แถบแสดงการทำงานทับด้านล่างของโมเดลบนจอกว้าง จึงเลื่อนภาพขึ้นไม่ให้บังกัน
function fitView(w = app.canvas.clientWidth, h = app.canvas.clientHeight) {
  const { camera } = app.camera;
  const covered = !byId('g-demo').hidden && innerWidth > 900;
  if (covered) camera.setViewOffset(w, h, 0, app.lesson === 'compare' ? -24 : 56, w, h);
  else camera.clearViewOffset();
  app.dirty = true;
}
/* ---------- ขั้นที่ 2: ลองใส่แรม ---------- */

// scene คือฉากที่เปิด before คือสิ่งที่ทำไว้ก่อนเริ่ม do คือสิ่งที่เกิดตามเวลา (วินาที) status คือสิ่งที่แสดงในแถบล่าง
const off = () => app.setPower(false);
const turn = () => app.rotatePart();
// แรมในฉากใส่แรมหันกลับด้านอยู่บนโต๊ะ จึงต้องหมุนก่อนใส่
const straighten = [() => app.pickUp('dimm_01'), turn];
const seatFirst = [
  off,
  () => latches('dimma1', true),
  ...straighten,
  () => app.place('dimma1'),
  () => pushDown('dimma1'),
];
// เปิดเครื่องแล้วให้เครื่องตัวอย่างตรวจหาแรม
const powerUp = () => app.setPower(true);
const addSecond = [off, () => insert('dimm_02', 'dimmb1'), powerUp, () => app.detect()];
const pressActions = {
  first: {
    scene: 'install',
    status: 'first',
    do: [
      [1.4, off],
      [2.4, () => latches('dimma1', true)],
      [3.6, () => app.pickUp('dimm_01')],
      [4.4, turn],
      [5.4, () => app.place('dimma1')],
      [7.2, () => app.press('dimma1', 'left')],
      [8.2, () => app.press('dimma1', 'right')],
    ],
  },
  second: {
    scene: 'second',
    status: 'both',
    do: [
      [1.4, off],
      [2.4, () => app.pickUp('dimm_02')],
      [3.4, () => app.place('dimmb1')],
      [5.6, powerUp],
      [6.8, () => app.detect()],
    ],
  },
  flip: {
    scene: 'install',
    status: 'first',
    before: [off, () => latches('dimma1', true)],
    do: [[1.4, () => insert('dimm_01', 'dimma1')]],
  },
  ddr5: {
    scene: 'compare',
    status: 'ddr5',
    before: [...straighten, () => app.release()],
    do: [[1.4, () => insert('dimm_01', 'cmp_ddr5')]],
  },
  latch: {
    scene: 'install',
    status: 'first',
    before: [off, ...straighten, () => app.release()],
    do: [[1.4, () => insert('dimm_01', 'dimma1')]],
  },
  powered: {
    scene: 'install',
    status: 'first',
    before: [...straighten, () => app.release()],
    do: [[1.4, () => insert('dimm_01', 'dimma1')]],
  },
  loose: {
    scene: 'install',
    status: 'screen',
    before: seatFirst.slice(0, -1),
    do: [
      [1.4, () => app.press('dimma1', 'left')],
      [3, powerUp],
      [4.2, () => app.detect()],
    ],
  },
  missing: {
    scene: 'trouble',
    status: 'both',
    do: [
      [2.4, off],
      [3.8, () => app.press('dimmb1', 'right')],
      [5.4, powerUp],
      [6.6, () => app.detect()],
    ],
  },
  remove: {
    scene: 'install',
    status: 'first',
    before: [...seatFirst, powerUp],
    do: [
      [1.4, off],
      [2.8, () => latches('dimma1', true)],
      [4.2, () => app.removePart('dimm_01')],
    ],
  },
};

async function press(item) {
  const action = pressActions[item.id];
  stopShow();
  if (app.selected) app.select(null);
  Object.assign(ui, { press: item, time: 0, todo: [] });
  app.lockPick = true;
  applyLook();
  render();
  if (!(await openScene(action.scene))) return;
  if (action.before) atOnce(...action.before);
  Object.assign(ui, { time: 0, todo: [...action.do] });
}

/* ---------- ขั้นที่ 3: ภาพเคลื่อนไหวพร้อมคำอธิบาย ---------- */

// steps ต้องตรงกับ captions ใน guide-text.js
// scene = ฉาก ไม่ใส่คือตัวแรม, look = การแสดงผล, near = เลื่อนกล้องเข้าใกล้ชิ้นนี้, layer = ชั้นที่เน้นในชิปขยาย
// run = สิ่งที่ทำเมื่อเริ่มขั้น, flows = เส้นที่วิ่ง, status = สิ่งที่แสดงในแถบล่าง
const pathsOf = (names) => () =>
  names.map((name) => [0, -1].map((end) => app.anchors.pathPoints(name).at(end)));
const middle = (id) => app.box(id).getCenter(new THREE.Vector3());
// จากซีพียูไปยังแรมทุกแถวที่ใส่อยู่
const cpuToRam = () => {
  if (!app.lesson) return [];
  const used = SLOTS.filter((slot) => state().installed[slot]);
  // ใส่สองแถว: แยกเส้นออกซ้ายขวา จะได้เห็นว่าเป็นคนละช่องสัญญาณ
  return used.map((slot, i) => {
    const side = used.length > 1 ? (i ? 1 : -1) : 0;
    const from = middle('context_cpu');
    const to = middle(TARGETS[slot]);
    from.x += side * 7;
    to.x = from.x + side * 26;
    return [from, to];
  });
};
// เริ่มฉากใหม่ทุกครั้ง ดูซ้ำกี่รอบก็ได้ผลเหมือนเดิม
const again =
  (...actions) =>
  () =>
    atOnce(() => app.restart(), ...actions);
const speedAt = (host) => () => app.setHost(host);
const stories = {
  full: {
    status: 'data',
    steps: [
      {
        seconds: 9,
        scene: 'data',
        run: () => {
          again()();
          app.playData();
        },
      },
      {
        seconds: 9,
        scene: 'data',
        run: () => {
          app.setOp('read');
          app.playData();
        },
      },
      { seconds: 7, scene: 'data', run: () => app.refreshCells() },
      { seconds: 7, scene: 'data', run: off },
    ],
  },
  chips: {
    flowName: 'ความร้อน',
    steps: [
      { seconds: 7, look: 'bare', near: 'dimm_01_dram_group' },
      { seconds: 7, look: 'bare', near: 'dimm_01_spd_eeprom' },
      { seconds: 7, look: 'transparent', near: 'dimm_01_pcb', flows: pathsOf(['heat_01']) },
    ],
  },
  keys: {
    status: 'keys',
    steps: [
      { seconds: 8, scene: 'key' },
      {
        seconds: 7,
        scene: 'compare',
        run: again(...straighten),
        later: [1, () => app.place('cmp_ddr5')],
      },
      {
        seconds: 7,
        scene: 'compare',
        run: again(...straighten),
        later: [1, () => app.place('cmp_ddr4')],
      },
    ],
  },
  channels: {
    status: 'channels',
    steps: [
      { seconds: 7, scene: 'second', run: again(), flows: cpuToRam },
      { seconds: 8, scene: 'second', run: again(...addSecond), flows: cpuToRam },
    ],
  },
  speed: {
    status: 'speed',
    steps: [
      { seconds: 8, scene: 'speed', run: speedAt('h3200') },
      { seconds: 8, scene: 'speed', run: speedAt('h3200') },
      { seconds: 8, scene: 'speed', run: speedAt('h2666') },
    ],
  },
  layers: {
    status: 'layers',
    steps: ['edu_die', 'edu_banks', 'edu_balls', 'edu_mould'].map((layer) => ({
      seconds: 7,
      scene: 'layers',
      layer,
    })),
  },
};

function watch(id) {
  stopShow();
  const story = questions.find((item) => item.id === id);
  Object.assign(ui, { mode: 'work', open: {}, press: null, playing: true });
  if (app.selected) app.select(null);
  app.lockPick = true;
  Object.assign(ui, { story, time: 0, step: 0, near: null });
  enterStep(0);
  panel.scrollTop = 0;
}

// หยุดภาพเคลื่อนไหวทั้งหมด แล้วคืนค่าที่ภาพเปลี่ยนไว้ ฉากจะปิดเมื่อเปิดฉากใหม่หรือเรียก explodeTo
function stopShow() {
  Object.assign(ui, {
    story: null,
    press: null,
    flows: null,
    todo: [],
    step: 0,
    near: null,
    busy: null,
  });
  app.paused = false;
  app.want = null; // ยกเลิกฉากที่ยังโหลดไม่เสร็จ
  app.lockPick = false;
  app.cap?.select(null);
}

async function enterStep(index) {
  const { story } = ui;
  const step = stories[story.id].steps[index];
  Object.assign(ui, { step: index, time: 0, flows: null, todo: [] });
  app.paused = false;
  render();
  const scene = step.scene ?? null;
  if (sceneNow() !== scene) {
    if (!(await openScene(scene))) return;
    ui.near = null;
  }
  if (!scene) app.look(step.look ?? 'solid');
  step.run?.();
  // กล้องขยับเฉพาะเมื่อขั้นนี้ดูคนละที่กับขั้นก่อน
  if (step.near !== ui.near) {
    ui.near = step.near;
    resetCamera();
  }
  app.cap?.select(step.layer ?? null);
  Object.assign(ui, { time: 0, flows: step.flows ?? null, todo: step.later ? [step.later] : [] });
  app.paused = !ui.playing;
  render();
}

// เรียกก่อนวาดทุกภาพ
function tick(dt) {
  if (ui.busy) return;
  if (ui.press) {
    ui.time += dt;
    runDue();
    return;
  }
  if (!ui.story || !ui.playing) return;
  const { steps: list } = stories[ui.story.id];
  ui.time += dt * ui.speed;
  runDue();
  if (ui.time >= list[ui.step].seconds) enterStep((ui.step + 1) % list.length);
}

// ทำสิ่งที่ถึงเวลาแล้ว
function runDue() {
  while (ui.todo.length && ui.time >= ui.todo[0][0]) ui.todo.shift()[1]();
  drawStatus();
}

/* ---------- วาดหน้าจอ ---------- */

function render() {
  const focused = panel.contains(document.activeElement) && document.activeElement.dataset.key;
  const screens = { home: homeScreen, explore: exploreScreen, press: pressScreen, work: workScreen };
  panel.replaceChildren(...screens[ui.mode]().filter(Boolean));
  if (focused) panel.querySelector(`[data-key="${CSS.escape(focused)}"]`)?.focus();

  byId('g-hint').hidden = byId('g-view').hidden = false;
  if (byId('g-hint').textContent !== hint()) byId('g-hint').textContent = hint();
  byId('g-split').hidden = ui.mode !== 'explore' || inScene();
  byId('g-steps').hidden = ui.mode === 'home';
  byId('g-steps').replaceChildren(
    ...steps.map((step, i) =>
      el(
        'button',
        { type: 'button', 'aria-current': ui.mode === step.id && 'step', onclick: () => go(step.id) },
        `${i + 1}  ${step.name}`,
      ),
    ),
  );
  drawDemo();
  drawSpots();
  drawLabels();
  app.dirty = true;
}
// ป้ายบอกทางมุมซ้ายบน
function hint() {
  if (ui.mode === 'home') return 'นี่คือแรมที่เราจะสำรวจกัน';
  if (ui.mode === 'explore')
    return app.selected ? `กำลังดู: ${partName(app.selected)}` : 'แตะวงกลมบนชิ้นที่อยากรู้จัก';
  const side = innerWidth > 900 ? 'ทางขวา' : 'ข้างล่าง';
  if (ui.mode === 'press') return ui.press ? `กำลังดู: ${ui.press.name}` : `กดปุ่ม${side} แล้วดูตรงนี้`;
  if (!ui.story) return `เลือกเรื่องที่อยากรู้${side}`;
  if (app.section) return 'ชิปตัวอย่างแบบขยาย';
  return ui.flows ? 'ดูเส้นที่วิ่งบนโมเดล' : 'ดูที่โมเดล';
}

// กล่อง "ทำอะไรต่อ" มีปุ่มหลักปุ่มเดียว
const nextBox = (say, label, onclick) =>
  el(
    'div',
    { class: 'g-next' },
    el('p', {}, el('strong', {}, 'ทำอะไรต่อ'), say),
    el('button', { type: 'button', 'data-key': 'next', onclick }, label),
  );

const intro = (title, about) => el('div', { class: 'g-intro' }, el('h2', {}, title), el('p', {}, about));
function homeScreen() {
  return [
    intro(
      'มาดูว่าแรมทำหน้าที่อะไร',
      'แรมพักข้อมูลของโปรแกรมที่กำลังเปิดอยู่ ชุดนี้มีสองแถว แถวละ 16 GB รวมเป็น 32 GB หน้านี้จะพาดูทีละขั้น ใช้แค่การกดปุ่ม ไม่มีอะไรเสียหาย',
    ),
    nextBox('กดปุ่มนี้ แล้วแรมจะแยกออกเป็นชั้น ๆ', 'เริ่มขั้นที่ 1: แยกดูข้างใน', () => go('explore')),
    el('h3', {}, 'มีทั้งหมด 3 ขั้น กดข้ามไปขั้นไหนก็ได้'),
    el(
      'div',
      { class: 'g-list' },
      ...steps.map((step, i) => choice(step.name, step.about, () => go(step.id), { number: i + 1 })),
    ),
  ];
}

function exploreScreen() {
  const { selected } = app;
  const place = mainParts.findIndex((part) => part.id === selected);
  const following = mainParts[place + 1];
  let next;
  if (!selected) next = nextBox('เริ่มจากชิ้นที่อยู่นอกสุดก่อน', 'ดูแผงระบายความร้อน', () => showPart(mainParts[0].id));
  else if (following)
    next = nextBox(
      place < 0 ? 'กลับไปดูชิ้นหลักกันต่อ' : `ดูไปแล้ว ${place + 1} จาก ${mainParts.length} ชิ้นหลัก`,
      `ชิ้นต่อไป: ${partName(following.id)}`,
      () => showPart(following.id),
    );
  else next = nextBox('ดูครบทุกชิ้นหลักแล้ว ต่อไปลองใส่แรมลงสล็อต', 'ไปขั้นที่ 2: ลองใส่แรม', () => go('press'));

  return [
    selected
      ? partCard(selected)
      : intro('แรมแยกออกเป็นชั้นแล้ว', 'ข้างนอกคือแผงโลหะ ข้างในคือแผ่นวงจรที่มีชิปติดอยู่ แตะชิ้นไหนก็ได้เพื่ออ่านว่าชิ้นนั้นทำอะไร'),
    next,
    selected && partDetails(selected),
    el('h3', {}, 'หรือเลือกชิ้นเอง'),
    el(
      'div',
      { class: 'g-list' },
      ...mainParts
        .filter((part) => part.id !== selected)
        .map((part) => choice(partName(part.id), selected ? '' : part.easy, () => showPart(part.id))),
    ),
    partList(selected),
  ];
}

// ชิ้นที่มีภาพเคลื่อนไหวเกี่ยวข้อง: ชื่อในขั้นที่ 2 หรือเรื่องในขั้นที่ 3
const WORKING_PART = {
  spreader_front: 'chips',
  spreader_back: 'chips',
  tim_front: 'chips',
  tim_back: 'chips',
  label: 'speed',
  pcb: 'full',
  contacts_front: 'full',
  contacts_back: 'full',
  key_notch: 'keys',
  dram_group: 'full',
  spd_eeprom: 'chips',
};
const workingOf = (id) => {
  if (id === 'ram_root') return 'second';
  if (id === 'context_cpu' || id.startsWith('context_channel')) return 'channels';
  if (id.startsWith('context_compare') || id.startsWith('context_ddr5')) return 'ddr5';
  if (id.startsWith('context_dimm')) return 'first';
  if (/^dimm_0\d$/.test(id)) return 'first';
  return WORKING_PART[id.replace(/^dimm_0\d_/, '')];
};

// คำอธิบายชิ้นที่เลือก
function partCard(id) {
  const part = text.components[id];
  const main = mainParts.find((item) => item.id === id);
  const isolated = !!app.materials.isolated;
  const working = workingOf(id);
  return el(
    'div',
    { class: 'g-explain' },
    el('h2', {}, part.name),
    el('p', { class: 'g-alt', lang: 'en' }, english.components[id].name),
    el('p', {}, part.description),
    main && el('p', { class: 'g-soft' }, main.example),
    el(
      'div',
      { class: 'g-row' },
      app.registry.get(id).isolatable &&
        !inScene() &&
        button(isolated ? 'แสดงทุกชิ้น' : 'ดูชิ้นนี้ชิ้นเดียว', () => app.isolate(!isolated), isolated),
      working && button('ดูตอนทำงาน', () => showWorking(working)),
    ),
  );
}

// ไปดูภาพเคลื่อนไหวที่เกี่ยวกับชิ้นนั้น
function showWorking(id) {
  const item = presses.find((entry) => entry.id === id);
  go(item ? 'press' : 'work');
  if (item) press(item);
  else watch(id);
}

function partDetails(id) {
  const part = text.components[id];
  const rows = [
    ['หลักการทำงาน', part.principle],
    ['ที่มาของรูปร่าง', part.notice],
  ];
  return more('details', 'อ่านเพิ่มเติม', () =>
    rows.filter(([, body]) => body).flatMap(([title, body]) => [el('h4', {}, title), el('p', {}, body)]),
  );
}

// รายชื่อทุกชิ้น พร้อมช่องค้นหา
function partList(selected) {
  return more('list', `ดูรายชื่อทั้งหมด ${allParts().length} รายการ`, () => {
    const results = el('div', { class: 'g-list' });
    const fill = () => {
      const word = ui.search.trim().toLowerCase();
      const items = [];
      for (const [group, title] of Object.entries(text.groups)) {
        const found = allParts().filter(
          ({ component_group: own, component_id: id }) =>
            own === group && `${partName(id)} ${english.components[id].name}`.toLowerCase().includes(word),
        );
        if (!found.length) continue;
        items.push(el('h4', {}, title));
        for (const { component_id: id } of found)
          items.push(choice(partName(id), '', () => showPart(id), { current: id === selected }));
      }
      results.replaceChildren(...(items.length ? items : [el('p', {}, 'ไม่พบชิ้นส่วนที่ค้นหา')]));
    };
    const search = el('input', {
      class: 'g-search',
      type: 'search',
      placeholder: 'ค้นหาชิ้นส่วน',
      'aria-label': 'ค้นหาชิ้นส่วน',
      oninput: () => {
        ui.search = search.value;
        fill();
      },
    });
    search.value = ui.search;
    fill();
    return [search, results];
  });
}
function pressScreen() {
  return [
    ui.press
      ? el('div', { class: 'g-explain' }, el('h2', {}, ui.press.name), el('p', {}, ui.press.text))
      : intro('ลองใส่แรมดู', 'กดปุ่มข้างล่างนี้ แล้วมองที่โมเดล บางปุ่มตั้งใจใส่ผิดเพื่อให้เห็นว่าทำไมใส่ไม่ลง'),
    el('h3', {}, ui.press ? 'กดซ้ำหรือลองปุ่มอื่นได้' : 'กดปุ่มไหนก็ได้'),
    el(
      'div',
      { class: 'g-grid' },
      ...presses.map((item) => button(item.name, () => press(item), ui.press === item)),
    ),
    ui.press
      ? nextBox('ลองจนพอใจแล้ว ไปดูว่าแรมทำงานยังไง', 'ไปขั้นที่ 3: ดูวิธีทำงาน', () => go('work'))
      : nextBox('เริ่มจากการใส่ให้ถูกก่อน', 'ใส่แรมแถวแรก', () => press(presses[0])),
    el(
      'a',
      {
        class: 'g-link',
        href: '#',
        onclick: (event) => {
          event.preventDefault();
          watch('keys');
        },
      },
      'ดูว่าทำไม DDR4 กับ DDR5 ใช้แทนกันไม่ได้',
    ),
  ];
}

function workScreen() {
  const { story } = ui;
  if (!story)
    return [
      intro('อยากรู้เรื่องไหน', 'เลือกหนึ่งข้อ จะมีภาพเคลื่อนไหวพร้อมคำอธิบายทีละขั้น'),
      nextBox('ถ้าไม่รู้จะเลือกอะไร เริ่มจากภาพรวมก่อน', questions[0].ask, () => watch(questions[0].id)),
      el('h3', {}, 'หรือเลือกคำถามเอง'),
      el(
        'div',
        { class: 'g-list' },
        ...questions.slice(1).map((item) => choice(item.ask, item.title, () => watch(item.id))),
      ),
    ];

  const following = questions[questions.indexOf(story) + 1];
  const current = Math.max(0, ui.step);
  const speed = el(
    'select',
    { onchange: () => (ui.speed = Number(speed.value)) },
    ...[
      [0.25, 'ช้ามาก'],
      [0.5, 'ช้า'],
      [1, 'ปกติ'],
      [1.5, 'เร็ว'],
      [2, 'เร็วมาก'],
    ].map(([value, name]) => el('option', { value }, name)),
  );
  speed.value = ui.speed;
  speed.dataset.key = 'speed';
  return [
    el(
      'div',
      { class: 'g-explain' },
      el('h2', {}, story.ask),
      el('p', { class: 'g-alt' }, `ขั้นที่ ${current + 1} จาก ${story.captions.length}`),
      el(
        'ol',
        { class: 'g-captions' },
        ...story.captions.map((line, i) => el('li', { 'aria-current': i === current && 'step' }, line)),
      ),
    ),
    el(
      'div',
      { class: 'g-row' },
      button(ui.playing ? 'หยุดภาพ' : 'เล่นต่อ', togglePlay),
      button('ดูใหม่อีกรอบ', () => {
        ui.playing = true;
        enterStep(0);
      }),
    ),
    following
      ? nextBox('ดูจนเข้าใจแล้ว ไปเรื่องต่อไปได้เลย', `ต่อไป: ${following.ask}`, () => watch(following.id))
      : nextBox('ดูครบทุกเรื่องแล้ว', 'กลับบทเรียน', goBack),
    el(
      'div',
      { class: 'g-row' },
      button('เลือกเรื่องอื่น', () => go('work')),
    ),
    el('label', { class: 'g-speed' }, 'ความเร็ว', speed),
  ];
}

function togglePlay() {
  ui.playing = !ui.playing;
  app.paused = !ui.playing;
  render();
  // ปุ่มเปลี่ยนชื่อหลังกด จึงต้องคืนโฟกัสเอง
  panel.querySelector('.g-row .g-btn')?.focus();
}
/* ---------- แถบแสดงการทำงาน: ความหมายของเส้น และสถานะของแรม ---------- */

const FLOW_COLOR = '#2460ed';

// แต่ละแบบคืนแถว [ชื่อ, ค่า, เน้นหรือไม่] อ่านจากโมเดลทุกครั้งที่ภาพขยับ
const state = () => app.build.state;
const bankLabel = () => [text.ui.data_bank, state().data.value].filter(Boolean).join(' · ');
// ผลของแรมที่กำลังใส่: ยังไม่ได้ใส่ กำลังใส่ ยังกดไม่สุด เข้าที่แล้ว หรือใส่ไม่ได้
function seat(name, part) {
  const { msg, held, n } = app.build;
  const slot = where(state(), part);
  if (n[part].queue.length) return [name, 'กำลังขยับ'];
  if (msg?.part === part && msg.ok === false) return [name, 'ใส่ไม่ได้'];
  if (held === part) return [name, 'กำลังใส่'];
  if (!slot) return [name, 'ไม่ได้ใส่'];
  return seated(state(), slot) ? [name, 'เข้าที่แล้ว', true] : [name, 'ยังกดไม่สุด'];
}
const latchRow = (slot, name) => {
  const { left, right } = state().latches[slot];
  return [name, left && right ? 'เปิดอยู่' : left || right ? 'ปิดข้างเดียว' : 'ปิดอยู่'];
};
const powerRow = () => ['เครื่อง', state().power ? 'เปิดอยู่' : 'ปิดอยู่'];
// ยังไม่ได้ตรวจหาแรม เครื่องจึงยังไม่รู้ว่ามีเท่าไร
const seenRow = () => {
  const { detected_gb: seen, installed_gb: installed } = readout(state());
  const wait = state().power ? 'กำลังเปิดเครื่อง' : 'ปิดเครื่องอยู่';
  return ['เครื่องมองเห็น', seen === null ? wait : `${seen} GB`, seen === installed];
};
const DATA_NOW = { write: 'เขียนข้อมูล', read: 'อ่านข้อมูล' };
const readings = {
  first: () => [powerRow(), latchRow('dimma1', 'สลัก'), seat('แรม', 'dimm_01')],
  both: () => [powerRow(), seat('แรมแถวที่ 2', 'dimm_02'), seenRow()],
  ddr5: () => [['สล็อต', 'DDR5'], seat('แรม DDR4', 'dimm_01')],
  screen: () => [powerRow(), seat('แรม', 'dimm_01'), seenRow()],
  data: () => {
    if (!app.build)
      return [
        ['กำลังทำ', ''],
        ['ค่าในแรม', ''],
      ];
    const { op, value, refresh } = state().data;
    const now = refresh ? 'เติมประจุ' : DATA_NOW[op];
    return [
      ['กำลังทำ', state().power ? now : 'ปิดเครื่องแล้ว'],
      ['ค่าในแรม', value ?? 'ว่าง', !!value],
    ];
  },
  keys: () => {
    if (app.key || !app.lesson)
      return [
        ['รอยบากห่างกัน', 'ราว 4 มม.', true],
        ['สล็อต', 'คนละแบบ'],
      ];
    return [seat('แรม DDR4', 'dimm_01'), ['สล็อต', ui.step === 1 ? 'DDR5' : 'DDR4']];
  },
  channels: () => {
    const { installed_gb: size, channels } = readout(state());
    const used = seatedSlots(state()).map((slot) => slot.toUpperCase());
    return [
      ['ใส่ในสล็อต', used.join(' และ ')],
      ['ความจุ', `${size} GB`],
      ['ช่องสัญญาณที่ใช้', channels ? `${channels} ช่อง` : '', channels === 2],
    ];
  },
  speed: () => {
    const { rate } = readout(state());
    return [
      ['แรมระบุ', `${KIT.rated} MT/s`],
      ['ระบบตัวอย่างได้', rate ? `${rate} MT/s` : '', rate === KIT.rated],
      ['สัญญาณนาฬิกา', rate ? `${clockMHz(rate)} MHz` : ''],
    ];
  },
  layers: () => [
    ['ส่วนที่เน้น', app.cap && ui.story ? partName(stories.layers.steps[ui.step].layer) : '', true],
    ['ตัวอย่าง', 'ชิปหน่วยความจำทั่วไป'],
  ],
};

let status;
function drawDemo() {
  const box = byId('g-demo');
  const now = ui.story ? stories[ui.story.id] : ui.press && pressActions[ui.press.id];
  const show = !!now;
  box.hidden = !show;
  fitView();
  const name = now && (now.status ?? 'flows');
  if (!show || box.dataset.name === name) return drawStatus();
  box.dataset.name = name;
  status = null;
  // ฉากประกอบยังโหลดไม่เสร็จ
  if (now.status && !app.build && !['keys', 'layers'].includes(name)) {
    box.dataset.name = '';
    return;
  }
  if (now.status) {
    const rows = readings[name]().map(([label]) => [el('span', {}, label), el('b', {})]);
    status = { name, cells: rows };
    box.replaceChildren(
      el('div', { class: 'k-gauge' }, ...rows.map(([label, cell]) => el('div', {}, label, cell))),
    );
  } else
    box.replaceChildren(
      el(
        'div',
        { class: 'g-demo__key' },
        el('strong', {}, 'การทำงานข้างใน'),
        el('ul', { class: 'flows' }, el('li', { style: `--c:${FLOW_COLOR}` }, now.flowName)),
        el('p', {}, 'เส้นทางไม่ใช่วงจรจริง และเวลาถูกทำให้ช้าลงเพื่อให้ดูทัน'),
      ),
    );
  drawStatus();
}

function drawStatus() {
  if (!status || byId('g-demo').hidden) return;
  readings[status.name]().forEach(([label, value, hit], i) => {
    const [name, cell] = status.cells[i];
    if (name.textContent !== label) name.textContent = label;
    if (cell.textContent !== value) cell.textContent = value;
    cell.dataset.hit = !!hit;
  });
}

/* ---------- เครื่องมือรอบโมเดล ---------- */

let slider;
function resetCamera() {
  if (app.section) app.frameSection();
  else if (ui.near) app.focus(ui.near, FRONT, 1.25);
  else if (app.key) app.camera.goTo('key_view');
  else if (app.lesson) app.camera.goTo(CAM[app.lesson]);
  else app.camera.goTo(app.explosion.target > 0.3 ? app.exView : 'hero');
}

function buildTools() {
  byId('g-view').append(
    button('หมุนกลับที่เดิม', resetCamera),
    button('ย้ายมาตรงกลาง', () => (app.selected && !inScene() ? lookAt(app.selected) : resetCamera())),
  );
  slider = el('input', {
    type: 'range',
    min: 0,
    max: 100,
    'aria-label': 'ระยะแยกชิ้นส่วน',
    oninput: () => {
      app.scrub(slider.valueAsNumber / 100);
      applyLook();
    },
  });
  byId('g-split').append(
    button('ประกอบกลับ', () => split(0)),
    slider,
    button('แยกออก', () => split(1)),
  );
  syncSplit();
}

function split(amount) {
  app.explodeTo(amount);
  applyLook();
}

function syncSplit() {
  if (!slider.matches(':active')) slider.value = Math.round(app.explosion.value * 100);
  slider.style.setProperty('--fill', `${slider.value}%`);
}

// ใช้คีย์บอร์ดหมุนและซูมโมเดล
function buildKeyboardControl() {
  app.canvas.addEventListener('keydown', (event) => {
    const { camera, controls } = app.camera;
    const view = camera.position.clone().sub(controls.target);
    const turn = { ArrowLeft: -0.14, ArrowRight: 0.14 }[event.key];
    const tilt = { ArrowUp: 0.1, ArrowDown: -0.1 }[event.key];
    const zoom = { '+': 0.88, '=': 0.88, '-': 1.14 }[event.key];
    if (turn) view.applyAxisAngle(camera.up, turn);
    else if (tilt) view.y += view.length() * tilt;
    else if (zoom) view.multiplyScalar(zoom);
    else return;
    event.preventDefault();
    Object.assign(app.camera, { move: null, userMoved: true, current: null });
    camera.position.copy(controls.target).add(view);
    app.dirty = true;
  });
}

function buildSettings() {
  const select = (label, options, value, change) => {
    const node = el(
      'select',
      { onchange: () => change(node.value) },
      ...options.map(([id, name]) => el('option', { value: id }, name)),
    );
    node.value = value;
    return el('label', {}, label, node);
  };
  const check = (label, value, change) => {
    const node = el('input', { type: 'checkbox', onchange: () => change(node.checked) });
    node.checked = value;
    return el('label', {}, label, node);
  };
  const views = [
    ['hero', 'มุมเฉียง'],
    ['front', 'ด้านหน้า'],
    ['rear', 'ด้านหลัง'],
    ['left', 'ด้านซ้าย'],
    ['right', 'ด้านขวา'],
    ['top', 'ด้านบน'],
    ['bottom', 'ด้านล่าง'],
  ];
  const modes = [
    ['solid', 'ปกติ'],
    ['transparent', 'ชิ้นส่วนใส'],
    ['xray', 'เอกซเรย์'],
    ['cutaway', 'ผ่าครึ่ง'],
  ];
  const floats = [
    ['off', 'ปิด'],
    ['subtle', 'เบา'],
    ['normal', 'ปกติ'],
    ['cinematic', 'มาก'],
  ];
  const lights = [
    ['clean_engineering', 'สตูดิโอ'],
    ['premium_dark', 'เข้ม'],
    ['macro_component', 'ส่องตรวจ'],
  ];
  const qualities = [
    ['high', 'สูง'],
    ['balanced', 'สมดุล'],
    ['low', 'ประหยัด'],
  ];
  const fill = () =>
    byId('g-settings').replaceChildren(
      select('มุมมอง', views, app.camera.current, (id) => {
        if (inScene()) go(ui.mode);
        app.camera.goTo(id);
      }),
      select('การแสดงผล', modes, ui.look, (id) => {
        ui.look = id;
        if (id === 'cutaway') {
          if (inScene() || app.explosion.target > 0) app.explodeTo(0, { camera: false });
          app.camera.goTo('cut_view');
        }
        applyLook();
      }),
      select('การลอย', floats, app.floating.level, (id) => app.floating.setLevel(id)),
      select('แสง', lights, ui.light, (id) => {
        ui.light = id;
        setLight(id);
      }),
      select('คุณภาพภาพ', qualities, app.level, (id) =>
        app.setLevel(id).catch((error) => {
          console.error(error);
          byId('g-hint').textContent = 'เปลี่ยนคุณภาพภาพไม่สำเร็จ';
        }),
      ),
      check('หมุนอัตโนมัติ', app.camera.controls.autoRotate, (on) => {
        app.camera.controls.autoRotate = on;
        app.dirty = true;
      }),
      check('แสดงชื่อชิ้นส่วน', ui.labels, (on) => {
        ui.labels = on;
        render();
      }),
      check('ลดการเคลื่อนไหว', !!app.reduced, (on) => {
        app.setReduced(on);
        if (!on) app.floating.setLevel('subtle');
        fill();
      }),
      button('เริ่มใหม่ทั้งหมด', resetAll),
    );
  fill();
  byId('g-settings').addEventListener('beforetoggle', (event) => event.newState === 'open' && fill());
}
/* ---------- สิ่งที่วางทับโมเดล: วงกลม ป้ายชื่อ และเส้นข้อมูล ---------- */

// กล่องล้อมชิ้นส่วน หน่วยมิลลิเมตร จำรายการชิ้นไว้เพราะเรียกทุกภาพ
const partRecords = new Map();
function boxOf(id) {
  if (app.registry.inSection(id) || app.registry.inContext(id)) return app.box(id);
  if (!partRecords.has(id)) {
    const own = app.batches.records.filter((record) => app.materials.belongs(record, id, app.registry));
    partRecords.set(id, new Set(own));
  }
  const own = partRecords.get(id);
  return app.batches.bounds((record) => own.has(record)) ?? new THREE.Box3();
}

// ตำแหน่งบนจอของจุดในโมเดล
function onScreen(point) {
  const p = point.clone().project(app.camera.camera);
  return {
    x: ((p.x + 1) / 2) * app.canvas.clientWidth,
    y: ((1 - p.y) / 2) * app.canvas.clientHeight,
    seen: Math.abs(p.x) < 1 && Math.abs(p.y) < 1 && p.z < 1,
  };
}
// ตำแหน่งวงกลมบนชิ้น (0 ถึง 1 ตามแกน x y z) ไม่ใส่คือกลางชิ้น
const SPOT_AT = {};
function spotPoint(id) {
  const { min, max } = boxOf(id);
  const at = SPOT_AT[id] ?? [0.5, 0.5, 0.5];
  return new THREE.Vector3(
    min.x + (max.x - min.x) * at[0],
    min.y + (max.y - min.y) * at[1],
    min.z + (max.z - min.z) * at[2],
  );
}
let spots = [];
function drawSpots() {
  const { selected } = app;
  spots = [];
  if (ui.mode === 'explore' && !app.materials.isolated && !inScene())
    for (const { id } of mainParts)
      if (id !== selected && !(insideNow() && id.includes('spreader')))
        spots.push({
          id,
          node: el('button', {
            type: 'button',
            title: partName(id),
            'aria-label': `ดู${partName(id)}`,
            onclick: () => showPart(id),
          }),
        });
  // ฉากพิเศษมีป้ายชื่อข้างโมเดลอยู่แล้ว
  if (selected && !inScene())
    spots.push({ id: selected, tag: true, node: el('p', {}, el('span', {}, partName(selected))) });
  byId('g-spots').replaceChildren(...spots.map((spot) => spot.node));
}

// ชื่อที่แสดงเมื่อเปิด "แสดงชื่อชิ้นส่วน" ในหน้าตั้งค่า
const NAMED = ['spreader_front', 'print_front', 'pcb', 'contacts_front', 'key_notch'].map(
  (part) => `dimm_01_${part}`,
);
let labels = [];
function drawLabels() {
  // ตอนดูชิ้นใกล้ ๆ ซ่อนป้ายของภาพขยายที่อยู่นอกจอ
  byId('labels').classList.toggle('off', !!app.selected && !inScene());
  labels = (ui.labels && !inScene() ? NAMED : [])
    .filter((id) => id !== app.selected)
    .map((id) => ({ id, line: el('i', {}), name: el('span', {}, partName(id)) }));
  byId('k-labels').replaceChildren(...labels.flatMap(({ line, name }) => [line, name]));
}

function drawOverlay() {
  const apart = app.explosion.value;
  for (const { id, tag, node } of spots) {
    const { x, y, seen } = onScreen(spotPoint(id));
    node.hidden = (!tag && apart < 0.6) || !seen;
    node.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  }

  // ป้ายวางเหนือชิ้น มีเส้นลากลงมา ถ้าชนป้ายก่อนหน้าให้ขยับขึ้นอีกชั้น
  const width = app.canvas.clientWidth;
  const placed = [];
  for (const { id, line, name } of labels) {
    const { x, y, seen } = onScreen(spotPoint(id));
    line.hidden = name.hidden = !seen;
    if (!seen) continue;
    const w = name.offsetWidth;
    const left = Math.min(Math.max(8, x - w / 2), width - w - 8);
    let top = Math.max(62, y - 86);
    while (placed.some((p) => left < p.left + p.w + 6 && left + w + 6 > p.left && Math.abs(top - p.top) < 34))
      top -= 36;
    placed.push({ left, top, w });
    const [dx, dy] = [x - (left + w / 2), y - (top + 30)];
    name.style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px)`;
    line.style.width = `${Math.hypot(dx, dy).toFixed(1)}px`;
    line.style.transform = `translate(${(left + w / 2).toFixed(1)}px, ${(top + 30).toFixed(1)}px) rotate(${Math.atan2(dy, dx)}rad)`;
  }

  const lines = [
    ...(ui.flows?.() ?? []).map((points) => [FLOW_COLOR, flowLine(points)]),
    ...(app.build?.path.lines() ?? []).map(({ color, points }) => [color, flowLine(points)]),
  ];
  drawFlows(byId('k-flow'), lines, !ui.playing || !!app.reduced);
}
// เส้นลากผ่านจุดยึดในโมเดล ไม่ใช่ลายวงจรจริง
function flowLine(points) {
  return points.map(onScreen);
}

/* ---------- ตัวช่วย ---------- */

const partName = (id) => text.components[id].name;

const allParts = () => app.registry.list;

const button = (label, onclick, pressed) =>
  el(
    'button',
    {
      type: 'button',
      class: 'g-btn',
      'data-key': label,
      'aria-pressed': pressed === undefined ? null : String(!!pressed),
      onclick,
    },
    label,
  );

const choice = (title, about, onclick, { number, current } = {}) =>
  el(
    'button',
    { type: 'button', class: 'g-choice', 'data-key': title, 'aria-current': current && 'true', onclick },
    number && el('i', {}, String(number)),
    el('span', {}, el('b', {}, title), about && el('small', {}, about)),
  );

// กล่องพับ จำไว้ว่าเปิดอยู่หรือไม่ เนื้อหาสร้างเมื่อเปิด
function more(key, title, content) {
  const body = el('div', {});
  const node = el(
    'details',
    { class: 'g-more', open: !!ui.open[key] },
    el('summary', { 'data-key': key }, title),
    body,
  );
  const fill = () => body.replaceChildren(...content());
  if (ui.open[key]) fill();
  node.ontoggle = () => {
    if (!node.isConnected || node.open === !!ui.open[key]) return; // กล่องเก่าที่ถูกแทนแล้วไม่นับ
    ui.open[key] = node.open;
    if (node.open) fill();
  };
  return node;
}

// สร้างแท็ก HTML: el('p', { class: 'x' }, 'ข้อความ')
function el(tag, props, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (typeof value === 'function') node[key] = value;
    else if (value !== false && value !== null && value !== undefined)
      node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.filter((child) => child || child === 0));
  return node;
}

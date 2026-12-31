// หน้าจอพาดูเคสทีละขั้นของ COM-LAB ใช้หน้าตาและลำดับเดียวกับหน้าเมาส์ (explorers/viper-mouse)
// ไฟล์นี้ดูแลปุ่ม คำอธิบาย และภาพเคลื่อนไหวในขั้นที่ 3 ส่วนการแสดงโมเดลอยู่ในโฟลเดอร์ js
import * as THREE from 'three';
import { Explorer } from './js/Explorer.js';
import { LEADS, PARTS, ROOF, UNITS, margin, postCheck, stack, unitState } from './js/case.js';
import { mainParts, presses, questions, safety, steps } from './guide-text.js';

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
  aim: null, // ชิ้นที่รอเล็งกล้อง
  still: 0, // จำนวนเฟรมที่นิ่งแล้ว
  busy: null, // กำลังเปลี่ยนฉาก เวลาจะหยุดรอ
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
    app.name = labelName;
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
  if (mode === 'explore') takeApart();
  else closeCase();
  applyLook();
  render();
  panel.scrollTop = 0;
}

// ฉากพิเศษคือฉากประกอบ ฉากพัดลมและลม และตอนถอดแผงออก ฉากเหล่านี้กำหนดการแสดงผลเอง
const inScene = () => !!app.lesson || app.kit !== 'product';

function applyLook() {
  if (inScene()) return;
  const look = ui.story || ui.press ? 'solid' : ui.look;
  app.look(look === 'cutaway' ? 'solid' : look);
  app.cut(look === 'cutaway' && app.explosion.target < 0.3); // ผ่าครึ่งได้เฉพาะตอนประกอบอยู่
}

// ประกอบกลับเป็นเคสปิดฝาครบ
function closeCase(options) {
  app.kit = 'product';
  app.explodeTo(0, options);
}

// แยกชิ้นส่วน ถ้าอยู่ในฉากให้ปิดฉากก่อน พัดลมจะได้หยุดหมุน
function takeApart() {
  if (inScene()) closeCase({ camera: false });
  app.explodeTo(1);
}

// ชื่อบนป้ายข้างโมเดล
const labelName = (id) => {
  if (id === 'at_limit') return `เคสรับได้ ${PARTS[state().part].limit} มม.`;
  return text.ui[id.startsWith('at_') ? id : `at_${id}`] ?? partName(id);
};

// ชิ้นนี้ต้องดูในฉากไหน ไม่มีฉากคือดูที่ตัวเคส
function sceneOf(id) {
  if (id === 'edu_airflow') return 'air';
  return app.registry.inContext(id) ? app.registry.get(id).used_in : null;
}
// ชื่อฉากที่มีเครื่องหมาย : คือฉากหาสาเหตุ ตามด้วยชื่ออาการ
const sceneNow = () => {
  if (!app.lesson) return app.kit === 'open' ? 'open' : null;
  return app.lesson === 'review' ? `review:${app.build.scenario}` : app.lesson;
};
function loadScene(name) {
  if (name === 'open') return app.setKit('open');
  const [lesson, scenario] = (name ?? '').split(':');
  return app.setLesson(lesson || null, scenario ? { scenario } : {});
}

// ทำให้เสร็จทันที ใช้เตรียมฉากก่อนเริ่ม
const atOnce = (...actions) => {
  actions.forEach((action) => action());
  app.build.finish();
};
const again = () => app.restart();
// บางชิ้นไม่ได้แสดงตั้งแต่เปิดฉาก จึงทำขั้นตอนที่จดไว้ใน components.json (ช่อง show) ให้เห็นชิ้นที่เลือกดู
function reveal(id) {
  if (id === 'edu_airflow') return app.runFans(true);
  const shown = id === 'context_route_usb_c' ? 'context_route_usb_a' : id; // สาย USB สองแบบเดินมาด้วยกัน
  atOnce(again, ...(app.registry.get(shown).show ?? []).map(([name, ...values]) => act(name, ...values)));
}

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
  const left = !scene && inScene(); // ออกจากฉากมาดูตัวเคส
  ui.busy = null;
  ui.still = 0;
  if (scene) {
    if (sceneNow() !== scene && !(await openScene(scene))) return;
    reveal(id);
  } else if (left) takeApart();
  app.select(id);
  ui.aim = null;
  if (scene) return;
  lookAt(id);
  if (left || app.explosion.moving) ui.aim = id; // ชิ้นยังไม่ถึงที่ เล็งกล้องใหม่ตอนถึงแล้ว
}

// ทิศที่กล้องมองแต่ละชิ้น [ซ้ายขวา บนล่าง หน้าหลัง] ไม่ใส่คือมองจากด้านกระจกเฉียง ๆ
const SIDE = [-1, 0.3, 0.55];
const viewOf = (id) => {
  if (/^(front_io|power_button|usb_|headset|front_cover|glass_front)/.test(id)) return [-0.35, 0.2, 1];
  if (/^(rear_|chassis_rear|expansion|slot_shield|psu_mount)/.test(id)) return [-0.5, 0.25, -1];
  if (/^(panel_right|lead_|bay_)/.test(id)) return [1, 0.25, 0.45];
  if (id === 'filter_bottom') return [-0.5, 0.75, 1];
  if (/^(feet|chassis_floor)/.test(id)) return [-0.6, -0.5, 1];
  if (/^(filter_top|chassis_roof)/.test(id)) return [-0.5, 0.9, 0.8];
  if (/^edu_plug/.test(id)) return [-0.2, 0.25, 1];
  if (/^(side_|tray|standoffs)/.test(id)) return [-1, 0.12, 0.2];
  if (/^(bottom_|angled|shroud)/.test(id)) return [-1, 0.7, 0.5];
  return SIDE;
};
// ชิ้นเล็กถอยกล้องให้เห็นของรอบ ๆ ด้วย
const WIDE = { standoffs: 1.2, front_io: 1.2 };
const lookAt = (id) => app.focus(id, viewOf(id), WIDE[id] ?? 1.1);

// แตะที่โมเดล แตะที่ว่างในฉากพิเศษคือกลับไปที่ตัวเคส
function pickPart(id) {
  ui.busy = null;
  if (!id && inScene()) takeApart();
  app.select(id);
}

function onSelect({ detail: id }) {
  if (app.lockPick) return; // ภาพเคลื่อนไหวเน้นชิ้นส่วนเอง ผู้เรียนไม่ได้เลือก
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

// แถบแสดงการทำงานทับมุมซ้ายล่างของโมเดลบนจอกว้าง จึงเลื่อนภาพไม่ให้บังกัน
function fitView(w = app.canvas.clientWidth, h = app.canvas.clientHeight) {
  const { camera } = app.camera;
  const covered = !byId('g-demo').hidden && innerWidth > 900;
  // เคสสูงเต็มจอ จึงถอยออกและเลื่อนไปทางขวาให้พ้นแถบ
  const { status } = (ui.story ? stories[ui.story.id] : pressActions[ui.press?.id]) ?? {};
  const drawn = PICTURES[status]; // มีภาพวาดด้วย แถบจึงใหญ่กว่า
  camera.zoom = covered ? (drawn ? 0.74 : 0.86) : inScene() ? 0.94 : 1;
  if (covered) camera.setViewOffset(w, h, -w * (drawn ? 0.13 : 0.1), drawn ? 40 : 12, w, h);
  else camera.clearViewOffset();
  camera.updateProjectionMatrix();
  app.dirty = true;
}
/* ---------- ขั้นที่ 2: ลองประกอบ ---------- */

// scene คือฉากที่เปิด before คือสิ่งที่ทำไว้ก่อนเริ่ม do คือสิ่งที่เกิดตามเวลา (วินาที) status คือสิ่งที่แสดงในแถบล่าง
// ทุกคำสั่งผ่านการตรวจใน js/case.js ถ้าใส่ไม่ได้ ชิ้นนั้นจะถอยกลับเอง
const act =
  (name, ...values) =>
  () =>
    app.act(name, ...values);
const setBoard = (name) => act('setBoard', name);
const post = (id) => act('setPost', id); // กดซ้ำคือถอดออก
const place = act('place');
const setPart = (name) => act('setPart', name);
const size = (name) => act('setSize', name);
const openSlots = act('openSlots');
const fitIn = act('fitIn');
const power = (on) => act('setPower', on);
const tie = act('tie');
const closePanel = act('closePanel');
const radiator = (mm) => act('setRad', mm);
const mountRoof = act('mountRoof');
const all =
  (...actions) =>
  () =>
    actions.forEach((action) => action());
// สายเส้นนี้สอดผ่านช่องไหน from ใช้เมื่อต้องเลือกว่าต้นสายมาจากไหน
const lay = (cable, via, from) =>
  all(act('setCable', cable), ...(from ? [act('setFrom', from)] : []), act('setVia', via), act('lay'));
// เลือกพัดลม สาย และขั้วที่จะเสียบ
const choose = (unit, lead, port = lead) =>
  all(act('setUnit', unit), act('setLead', lead), act('setPort', port));
const connect = act('connect');
const plugIn = (unit, lead) => all(choose(unit, lead), connect);
const pressActions = {
  open: { scene: 'open', status: 'open', do: [] },
  board: {
    scene: 'board',
    status: 'posts',
    before: [setBoard('matx')],
    do: [
      [1.4, post('M1')],
      [3, post('M3')],
      [5, place],
    ],
  },
  gpu: {
    scene: 'fit',
    status: 'room',
    do: [
      [1.6, openSlots],
      [3.4, fitIn],
    ],
  },
  route: {
    scene: 'route',
    status: 'route',
    do: [
      [1.4, lay('atx', 'middle')],
      [2.6, lay('cpu', 'top')],
      [3.8, lay('gpu', 'middle')],
      [5, lay('sata_power', 'under', 'psu')],
      [6.2, lay('sata_data', 'bottom', 'board')],
      [7.4, lay('f_panel', 'bottom')],
      [8.6, lay('usb_a', 'bottom')],
      [9.8, lay('audio', 'bottom')],
      [11.6, tie],
      [13.4, closePanel],
    ],
  },
  fans: {
    scene: 'review:light',
    status: 'fans',
    before: [
      power(false),
      act('disconnect'),
      choose('bottom', 'pwm'),
      act('disconnect'),
      plugIn('side', 'argb'),
      choose('bottom', 'pwm'),
    ],
    do: [
      [2, connect],
      [4.4, plugIn('bottom', 'argb')],
      [7, power(true)],
    ],
  },
  post: {
    scene: 'review:post',
    status: 'posts',
    do: [
      [1.6, place],
      [5, post('M2')],
      [6.6, post('M3')],
      [8.4, place],
    ],
  },
  long: {
    scene: 'fit',
    status: 'room',
    before: [openSlots, size('over')],
    do: [
      [1.6, fitIn],
      [5.4, size('own')],
      [7, fitIn],
    ],
  },
  volt: {
    scene: 'review:light',
    status: 'volt',
    before: [power(false), choose('bottom', 'argb', 'rgb12')],
    do: [
      [2, connect],
      [5.4, plugIn('bottom', 'argb')],
      [7.6, power(true)],
    ],
  },
  bulge: {
    scene: 'review:panel',
    status: 'route',
    do: [
      [1.8, closePanel],
      [5.4, tie],
      [7.4, closePanel],
    ],
  },
  thick: {
    scene: 'review:roof',
    status: 'roof',
    do: [
      [1.8, mountRoof],
      [5.4, radiator(27)],
      [7.2, mountRoof],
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
// scene = ฉาก, run = สิ่งที่ทำเมื่อเริ่มขั้น, status = สิ่งที่แสดงในแถบล่าง
const step = (scene, seconds, run) => ({ scene, seconds, run });
const withAir = (...blocked) =>
  step('air', 11, () => {
    atOnce(again, ...blocked.map((side) => act('setBlock', side)));
    app.runFans(true);
  });
const spin = (seconds, rpm, slow = false) =>
  step('air', seconds, () => {
    app.setRpm(rpm);
    app.setSlow(slow);
    app.runFans(true);
  });
const board = (seconds, name, ...actions) =>
  step('board', seconds, () => atOnce(again, setBoard(name), ...actions));
const measure = (name) => step('fit', 10, () => (atOnce(again, openSlots, setPart(name)), fitIn()));
const sides = ['side', 'rear', 'bottom'];
// ต่อสายเฉพาะแบบที่ระบุให้พัดลมทุกชุด แล้วเปิดเครื่อง
const wired = (seconds, ...leads) =>
  step('fans', seconds, () => {
    atOnce(again, power(false));
    for (const unit of sides)
      for (const lead of ['pwm', 'argb']) {
        if (state()[lead][unit] === leads.includes(lead)) continue;
        atOnce(choose(unit, lead), act(leads.includes(lead) ? 'connect' : 'disconnect'));
      }
    atOnce(choose('side', leads.at(-1)), power(true));
  });
const stories = {
  air: { status: 'air', steps: [withAir(), withAir('side'), withAir('bottom')] },
  posts: {
    status: 'posts',
    steps: [
      board(11, 'matx'),
      board(9, 'matx', post('M1'), post('M3')),
      board(12, 'matx', post('M1'), post('M2'), post('M3')),
    ],
  },
  sizes: {
    status: 'posts',
    steps: [
      board(9, 'atx', place),
      board(9, 'matx', post('M1'), post('M3'), place),
      board(9, 'itx', place),
      step('board', 11, () => (atOnce(again, setBoard('back')), place())),
    ],
  },
  room: { status: 'room', steps: ['gpu', 'cooler', 'psu'].map(measure) },
  plugs: {
    status: 'plugs',
    steps: [
      wired(10, 'pwm'),
      wired(9, 'pwm', 'argb'),
      wired(11, 'argb'),
      step('fans', 12, () => {
        atOnce(again, power(false), choose('side', 'argb', 'rgb12'));
        connect();
      }),
    ],
  },
  spin: { status: 'spin', steps: [spin(10, 1300), spin(9, 1700), spin(11, 1500, true)] },
  roof: {
    status: 'roof',
    steps: [
      step('roof', 10, () => (atOnce(again, radiator(30), act('setRam', 48)), mountRoof())),
      step('roof', 9, () => (atOnce(again, radiator(27), act('setRam', 48)), mountRoof())),
      step('roof', 10, () => (atOnce(again, radiator(27), act('setRam', 52)), mountRoof())),
    ],
  },
};

function watch(id) {
  stopShow();
  const story = questions.find((item) => item.id === id);
  Object.assign(ui, { mode: 'work', open: {}, press: null, playing: true });
  if (app.selected) app.select(null);
  app.lockPick = true;
  Object.assign(ui, { story, time: 0, step: 0, view: null });
  enterStep(0);
  panel.scrollTop = 0;
}

// หยุดภาพเคลื่อนไหวทั้งหมด แล้วคืนค่าที่ภาพเปลี่ยนไว้ ฉากจะปิดเมื่อเปิดฉากใหม่หรือเรียก explodeTo
function stopShow() {
  Object.assign(ui, {
    story: null,
    press: null,
    todo: [],
    step: 0,
    view: null,
    busy: null,
  });
  app.paused = false;
  app.want = null; // ยกเลิกฉากที่ยังโหลดไม่เสร็จ
  app.lockPick = false;
}

async function enterStep(index) {
  const { story } = ui;
  const step = stories[story.id].steps[index];
  Object.assign(ui, { step: index, time: 0, todo: [] });
  app.paused = false;
  render();
  const scene = step.scene ?? null;
  if (sceneNow() !== scene) {
    if (!(await openScene(scene))) return;
    ui.view = null;
  }
  if (!scene) app.look(step.look ?? 'solid');
  step.run?.();
  // กล้องขยับเฉพาะเมื่อขั้นนี้ดูคนละที่กับขั้นก่อน
  if ((step.view ?? null) !== ui.view) {
    ui.view = step.view ?? null;
    resetCamera();
  }
  ui.time = 0;
  app.paused = !ui.playing;
  render();
}

// เรียกก่อนวาดทุกภาพ
function tick(dt) {
  app.simRate = ui.story ? ui.speed : 1; // พัดลมหมุนตามความเร็วที่เลือก
  // รอให้ภาพนิ่งครบสองเฟรมก่อน ตำแหน่งชิ้นส่วนจะได้เป็นของใหม่
  if (ui.aim) app.dirty = true;
  if (ui.aim && !app.explosion.moving && ++ui.still > 2) {
    if (app.selected === ui.aim && !inScene()) lookAt(ui.aim);
    ui.aim = null;
  }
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
  if (ui.mode === 'home') return 'นี่คือเคสที่เราจะสำรวจกัน';
  if (ui.mode === 'explore')
    return app.selected ? `กำลังดู: ${partName(app.selected)}` : 'แตะวงกลมบนชิ้นที่อยากรู้จัก';
  const side = innerWidth > 900 ? 'ทางขวา' : 'ข้างล่าง';
  if (ui.mode === 'press') return ui.press ? `กำลังดู: ${ui.press.name}` : `กดปุ่ม${side} แล้วดูตรงนี้`;
  if (!ui.story) return `เลือกเรื่องที่อยากรู้${side}`;
  return 'ดูที่โมเดล';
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
      'มาดูว่าเคสทำหน้าที่อะไร',
      'เคสยึดอุปกรณ์ทุกชิ้นให้อยู่กับที่ ป้องกันการกระแทก และพาลมผ่านอุปกรณ์ที่ร้อน หน้านี้จะพาดูทีละขั้น ใช้แค่การกดปุ่ม ไม่มีอะไรเสียหาย',
    ),
    nextBox('กดปุ่มนี้ แล้วชิ้นส่วนจะแยกออกจากกัน', 'เริ่มขั้นที่ 1: แยกชิ้นส่วน', () => go('explore')),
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
  if (!selected) next = nextBox('เริ่มจากชิ้นที่ต้องเปิดก่อน', 'ดูกระจกข้าง', () => showPart(mainParts[0].id));
  else if (following)
    next = nextBox(
      place < 0 ? 'กลับไปดูชิ้นหลักกันต่อ' : `ดูไปแล้ว ${place + 1} จาก ${mainParts.length} ชิ้นหลัก`,
      `ชิ้นต่อไป: ${partName(following.id)}`,
      () => showPart(following.id),
    );
  else next = nextBox('ดูครบทุกชิ้นหลักแล้ว ต่อไปลองประกอบเครื่อง', 'ไปขั้นที่ 2: ลองประกอบ', () => go('press'));

  return [
    selected
      ? partCard(selected)
      : intro(
          'ชิ้นส่วนแยกออกจากกันแล้ว',
          'ตรงกลางคือโครงเคสกับพัดลม รอบ ๆ คือกระจก แผงเหล็ก และแผ่นกรอง แตะชิ้นไหนก็ได้เพื่ออ่านว่าชิ้นนั้นทำอะไร',
        ),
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
function workingOf(id) {
  if (/rotor/.test(id)) return 'spin';
  if (/^context_board_(atx|itx|back)|^context_marks/.test(id)) return 'sizes';
  if (/^context_board|^context_(cpu|ram)$/.test(id)) return 'board';
  if (/standoff|^tray$/.test(id)) return 'posts';
  if (/^(lead_(side|bottom|rear)|context_route_(pwm|argb)|edu_plug)/.test(id)) return 'plugs';
  if (/^(lead_|bay_|panel_right|context_(cable|route|bundle|ties|hdd))/.test(id)) return 'route';
  if (/^(side_|bottom_|rear_|angled|filter_|glass_front|edu_airflow|context_block)/.test(id)) return 'air';
  if (/^glass_left/.test(id)) return 'open';
  if (/^(expansion|slot_shield|context_gpu)/.test(id)) return 'gpu';
  if (/^(psu_mount|context_(cooler|psu|limit_(gpu|cooler|psu)))/.test(id)) return 'room';
  if (/^(chassis_roof|context_(ram_|rad|fans|pump|free|limit_roof))/.test(id)) return 'roof';
  return null;
}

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
      : intro('ลองประกอบดู', 'กดปุ่มข้างล่างนี้ แล้วมองที่โมเดล บางปุ่มตั้งใจทำผิดเพื่อให้เห็นว่าจะเกิดอะไรขึ้น'),
    el('h3', {}, ui.press ? 'กดซ้ำหรือลองปุ่มอื่นได้' : 'กดปุ่มไหนก็ได้'),
    el(
      'div',
      { class: 'g-grid' },
      ...presses.map((item) => button(item.name, () => press(item), ui.press === item)),
    ),
    ui.press
      ? nextBox('ลองจนพอใจแล้ว ไปดูว่าลมผ่านเคสยังไง', 'ไปขั้นที่ 3: ดูวิธีทำงาน', () => go('work'))
      : nextBox('เริ่มจากการเปิดเคสก่อน', 'ถอดกระจกและแผง', () => press(presses[0])),
    el(
      'a',
      {
        class: 'g-link',
        href: '#',
        onclick: (event) => {
          event.preventDefault();
          watch('room');
        },
      },
      'ดูว่าต้องวัดอะไรก่อนซื้อเคส',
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
/* ---------- แถบแสดงการทำงาน: สถานะของเคสและเครื่องตัวอย่าง ---------- */

// แต่ละแบบคืนแถว [ชื่อ, ค่า, เน้นหรือไม่] อ่านจากโมเดลทุกครั้งที่ภาพขยับ
const state = () => app.build.state;
const reason = () => app.build.msg?.reason;
const yes = (test, a, b) => (test ? a : b);
const BOARD = { matx: 'micro-ATX', atx: 'ATX', itx: 'Mini-ITX', back: 'ขั้วต่อด้านหลัง' };
const BLOCKED_BOARD = ['post_stray', 'post_missing', 'back_no'];
const PART = { gpu: 'ความยาวการ์ดจอ', cooler: 'ความสูงชุดระบาย', psu: 'ความลึก PSU' };
const FAN = { side: 'ชุดข้าง', bottom: 'ตัวล่าง', rear: 'ตัวหลัง' };
const PORT = { pwm: 'พัดลม PWM', argb: 'ARGB 5 V', rgb12: 'RGB 12 V' };
const fanRow = (unit) => {
  const { turning, lit } = unitState(state(), unit);
  return [FAN[unit], `${yes(turning, 'หมุน', 'ไม่หมุน')} ${yes(lit, 'มีไฟ', 'ไม่มีไฟ')}`, turning && lit];
};
const powerRow = () => ['เครื่อง', yes(state().power, 'เปิดอยู่', 'ปิดอยู่')];
const off = (id) => [
  partName(id),
  yes(app.panels.open(id) > 0.98, 'ถอดแล้ว', 'ยังไม่ถอด'),
  app.panels.open(id) > 0.98,
];
const readings = {
  open: () => ['glass_left', 'panel_right', 'glass_front'].map(off),
  posts: () => {
    const { board: name, posts, placed } = state();
    if (!name || name === 'back')
      return [
        ['เมนบอร์ด', BOARD[name] ?? '-'],
        ['ช่องบนถาด', 'ไม่มีให้ขั้วต่อ'],
        ['วางบอร์ด', 'ใช้กับเคสนี้ไม่ได้'],
      ];
    const { missing, stray } = postCheck(name, posts);
    return [
      ['เมนบอร์ด', BOARD[name]],
      ['เสาที่ขาด', missing.join(' ') || 'ไม่มี', !missing.length],
      ['เสาที่เกิน', stray.join(' ') || 'ไม่มี', !stray.length],
      ['วางบอร์ด', placed ? 'วางแล้ว' : yes(BLOCKED_BOARD.includes(reason()), 'วางไม่ได้', 'ยังไม่วาง'), placed],
    ];
  },
  room: () => {
    const { part, size: chosen, in: inside } = state();
    const { size_mm: own, limit_mm: limit, margin_mm: left } = margin(part, chosen);
    return [
      [PART[part], `${own} มม.`],
      ['เคสรับได้', `${limit} มม.`],
      ['ผล', left < 0 ? `เกินไป ${-left} มม.` : `เหลือ ${left} มม.`, left >= 0],
      ['ใส่ในเคส', inside[part] ? 'ใส่แล้ว' : yes(left < 0, 'ใส่ไม่ได้', 'ยังไม่ใส่'), inside[part]],
    ];
  },
  route: () => {
    const { laid, tied, shut } = state();
    return [
      [
        'สายที่เดินแล้ว',
        `${LEADS.filter((id) => laid[id]).length} จาก ${LEADS.length}`,
        LEADS.every((id) => laid[id]),
      ],
      ['รัดสาย', yes(tied, 'รัดแล้ว', 'ยังไม่รัด'), tied],
      ['แผงขวา', shut ? 'ปิดแล้ว' : yes(reason() === 'panel_blocked', 'ติดสาย ปิดไม่ลง', 'ยังเปิดอยู่'), shut],
    ];
  },
  fans: () => [...UNITS.map(fanRow), powerRow()],
  volt: () => [
    ['ขั้วที่ลอง', PORT[state().port]],
    [
      'สายไฟตัวล่าง',
      state().argb.bottom ? 'เสียบแล้ว' : yes(reason() === 'rgb12_no', 'ห้ามต่อ แรงดันผิด', 'ยังไม่เสียบ'),
      state().argb.bottom,
    ],
    powerRow(),
  ],
  plugs: () => [
    fanRow('side'),
    ['ขั้วที่ดู', PORT[state().port]],
    ['ใช้กับสายไฟสี', { pwm: 'ไม่ได้ เป็นขั้วมอเตอร์', argb: 'ได้', rgb12: 'ห้ามต่อ' }[state().port]],
  ],
  air: () => [
    ['ลมเข้าด้านข้าง', yes(state().block.side, 'ถูกบัง', 'เข้าได้'), !state().block.side],
    ['ลมเข้าใต้เคส', yes(state().block.bottom, 'ถูกบัง', 'เข้าได้'), !state().block.bottom],
    ['ลมผ่านกระจกหน้า', 'ผ่านไม่ได้'],
    ['ลมออก', 'ด้านหลัง'],
  ],
  spin: () => [
    ['รอบที่เลือก', `${app.fans.rpm.toLocaleString('en')} รอบต่อนาที`, true],
    ['ความเร็วภาพ', `ช้ากว่าจริง ${Math.round(1 / app.fans.rate)} เท่า`],
    ['ชิ้นที่หมุน', 'ใบพัด'],
  ],
  roof: () => {
    const { rad, ram, roof: fitted } = state();
    const { total_mm: total, margin_mm: left } = stack(rad);
    return [
      ['หม้อน้ำรวมพัดลม', `${rad} + ${ROOF.fan_t} = ${total} มม.`, left >= 0],
      ['ใต้หลังคารับได้', `${ROOF.max_stack} มม.`],
      ['แรมสูง', `${ram} มม.`, ram < ROOF.ram_below],
      [
        'ผล',
        fitted ? 'ใส่แล้ว' : left < 0 ? 'หนาเกินไป' : yes(ram >= ROOF.ram_below, 'แรมสูงเกินไป', 'ยังไม่ใส่'),
        !!fitted,
      ],
    ];
  },
};

// ภาพวาดประกอบในแถบล่าง ชื่อตรงกับ drawPicture ใน js/Explorer.js
const PICTURES = { posts: 'posts', room: 'room', plugs: 'plugs', volt: 'plugs', roof: 'stack' };
let picture;

let status;
function drawDemo() {
  const box = byId('g-demo');
  const now = ui.story ? stories[ui.story.id] : ui.press && pressActions[ui.press.id];
  const show = !!now;
  box.hidden = !show;
  fitView();
  const name = now?.status;
  if (!show) return;
  // ฉากยังโหลดไม่เสร็จ หรือยังเป็นฉากของเรื่องก่อน
  const scene = ui.story ? now.steps[ui.step].scene : now.scene;
  if (sceneNow() !== scene) {
    status = null;
    box.dataset.name = '';
    box.replaceChildren();
    return;
  }
  const count = readings[name]().length; // จำนวนแถวเปลี่ยนได้ตามบอร์ด
  if (box.dataset.name === name && status?.cells.length === count) return drawStatus();
  box.dataset.name = name;
  const rows = readings[name]().map(([label]) => [el('span', {}, label), el('b', {})]);
  status = { name, cells: rows };
  picture = PICTURES[name] && el('canvas', { width: 528, height: 330, 'aria-hidden': 'true' });
  box.replaceChildren(
    ...(picture ? [picture] : []),
    el('div', { class: 'k-gauge' }, ...rows.map(([label, cell]) => el('div', {}, label, cell))),
  );
  drawStatus();
}

function drawStatus() {
  if (!status || byId('g-demo').hidden) return;
  if (picture) {
    const { width, height } = picture;
    app.drawPicture(PICTURES[status.name], picture.getContext('2d'), width, height, (key) => text.ui[key]);
  }
  const values = readings[status.name]();
  if (values.length !== status.cells.length) return drawDemo();
  values.forEach(([label, value, hit], i) => {
    const [name, cell] = status.cells[i];
    if (name.textContent !== label) name.textContent = label;
    if (cell.textContent !== value) cell.textContent = value;
    cell.dataset.hit = !!hit;
  });
}

/* ---------- เครื่องมือรอบโมเดล ---------- */

let slider;
function resetCamera() {
  if (ui.view) app.camera.goTo(ui.view);
  else if (app.lesson) app.camera.goTo(app.lessonView);
  else app.camera.goTo(app.explosion.target > 0.3 ? 'exploded' : app.homeView);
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
  const glows = [
    ['off', 'ปิด'],
    ['static', 'สีเดียว'],
    ['gradient', 'ไล่สี'],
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
          if (inScene() || app.explosion.target > 0) closeCase({ camera: false });
          app.camera.goTo('cut_view');
        }
        applyLook();
      }),
      select('การลอย', floats, app.floating.level, (id) => app.floating.setLevel(id)),
      select('แสง', lights, ui.light, (id) => {
        ui.light = id;
        setLight(id);
      }),
      select('ไฟพัดลม', glows, app.light, (id) => app.setLight(id)),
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
/* ---------- สิ่งที่วางทับโมเดล: วงกลมและป้ายชื่อ ---------- */

// กล่องล้อมชิ้นส่วน หน่วยมิลลิเมตร จำรายการชิ้นไว้เพราะเรียกทุกภาพ
const partRecords = new Map();
function boxOf(id) {
  if (id === 'case_root' || app.registry.inContext(id)) return app.box(id);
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
const SPOT_AT = {
  glass_left: [0, 0.3, 0.75],
  panel_right: [0, 0.8, 0.2],
  tray: [0, 0.8, 0.5],
  standoffs: [0, 0.45, 0.6],
  side_frame_360: [0, 0.83, 0.5],
  bottom_angle_frame: [0.3, 0.9, 0.5],
  rear_frame: [0.3, 0.5, 1],
  filter_bottom: [0.4, 1, 0.8],
  front_io: [0.3, 0.5, 1],
};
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
      if (id !== selected)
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
const NAMED = ['glass_left', 'panel_right', 'side_frame_360', 'rear_frame', 'front_io', 'filter_top'];
let labels = [];
function drawLabels() {
  // ตอนดูชิ้นใกล้ ๆ ซ่อนป้ายของภาพขยายที่อยู่นอกจอ
  byId('labels').classList.toggle('off', !!ui.view || (!!app.selected && !inScene()));
  labels = (ui.labels && !inScene() ? NAMED : [])
    .filter((id) => id !== app.selected)
    .map((id) => ({ id, line: el('i', {}), name: el('span', {}, partName(id)) }));
  byId('k-labels').replaceChildren(...labels.flatMap(({ line, name }) => [line, name]));
}

// ข้อความบอกว่าส่วนไหนเป็นภาพจำลอง ขึ้นเองทุกครั้งที่เห็นส่วนนั้น
function drawSafety() {
  const { isolated } = app.materials;
  const enlarged = isolated
    ? /^edu_plug/.test(isolated)
    : app.explosion.value > 0.85 && /^edu_plug|^$/.test(app.selected ?? '');
  const note = app.lesson ? (app.lesson === 'air' ? 'air' : 'parts') : enlarged ? 'plugs' : null;
  byId('g-safe').hidden = !note;
  if (note && byId('g-safe').textContent !== safety[note]) byId('g-safe').textContent = safety[note];
}

function drawOverlay() {
  drawSafety();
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

// หน้าจอพาดูจอภาพทีละขั้นของ COM-LAB ใช้หน้าตาและลำดับเดียวกับหน้าเมาส์ (explorers/viper-mouse)
// ไฟล์นี้ดูแลปุ่ม คำอธิบาย และภาพเคลื่อนไหวในขั้นที่ 3 ส่วนการแสดงโมเดลอยู่ในโฟลเดอร์ js
import * as THREE from 'three';
import { Explorer, VIEW } from './js/Explorer.js';
import { INNER } from './js/MaterialOverrideController.js';
import { mainParts, presses, questions, steps } from './guide-text.js';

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
  flows: [], // เส้นที่กำลังวิ่งบนโมเดล
  tags: [], // ป้ายชื่อที่แสดงคู่กับเส้น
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
    app.text = (key) => text.ui[key] ?? key; // ข้อความที่ขึ้นบนจอจำลอง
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
  app.addEventListener('select', onSelect);
  app.addEventListener('change', () => (syncSplit(), render()));
  app.addEventListener('motion', syncSplit);
  app.addEventListener('level', () => partRecords.clear());
  app.addEventListener('screen', drawStatus);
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
  if (mode === 'explore') app.explodeTo(1);
  else if (app.explosion.value > 0 || app.explosion.target > 0) app.explodeTo(0);
  else app.camera.goTo('hero');
  applyLook();
  render();
  panel.scrollTop = 0;
}

// ชิ้นที่อยู่หลังฝา ต้องทำฝาให้ใสก่อนจึงจะเห็น
const isInside = (id) => INNER.test(id) && viewOf(id) === VIEW.rear;
const isLayer = (id) => app.registry.inCutaway(id); // ชั้นของแผงจอ ดูได้จากภาพผ่าชั้นจอ
const viewOf = (id) => VIEW[app.registry.get(id).view_hint];

function applyLook() {
  const step = ui.story && stories[ui.story.id].steps[ui.step];
  const inside = app.selected && isInside(app.selected);
  const look = ui.story ? (step?.look ?? 'solid') : ui.press ? 'solid' : inside ? 'transparent' : ui.look;
  app.look(look === 'cutaway' ? 'solid' : look);
  app.cut(look === 'cutaway');
}

async function showPart(id) {
  if (isLayer(id)) {
    if (!(await openLayers(() => ui.mode === 'explore'))) return;
  } else app.closeMacro();
  app.select(id);
  if (!isLayer(id)) frame(id);
}

// เปิดภาพผ่าชั้นจอ คืนค่า false ถ้าเปิดไม่ได้ หรือผู้ใช้เปลี่ยนไปเรื่องอื่นระหว่างรอโหลด
async function openLayers(stillWanted) {
  try {
    await app.openMacro();
  } catch (error) {
    console.error(error);
    if (stillWanted()) byId('g-hint').textContent = 'เปิดภาพชั้นจอไม่สำเร็จ ลองอีกครั้ง';
    return false;
  }
  if (!stillWanted()) app.closeMacro();
  else if (app.macroOn) showLayers();
  return app.macroOn;
}

// จอแคบต้องถอยกล้องออก ไม่ให้ชั้นริมสุดถูกตัด
function showLayers() {
  const { width, height } = app.renderer.domElement.getBoundingClientRect();
  app.camera.focus(app.macro.box(), 0.6, width / height < 1.2 ? 1.05 : 0.78, VIEW.ips);
}

// เลื่อนกล้องไปที่ชิ้นส่วน เผื่อรอบ ๆ ไว้ให้ดูออกว่าอยู่ตรงไหนของจอ
function frame(id, around = 34) {
  app.camera.focus(boxOf(id).expandByScalar(around), 0.95, 1.05, viewOf(id));
}

function onSelect({ detail: id }) {
  if (id && ui.mode !== 'explore') {
    stopShow();
    ui.mode = 'explore';
    ui.press = null;
  }
  if (!id && ui.mode === 'explore') app.closeMacro();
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
  if (covered) camera.setViewOffset(w, h, 0, 56, w, h);
  else camera.clearViewOffset();
  app.dirty = true;
}

/* ---------- ขั้นที่ 2: ลองใช้งาน ---------- */

// from คือสภาพจอตอนเริ่ม view คือมุมกล้อง do คือสิ่งที่เกิดตามเวลา (วินาที)
const pressActions = {
  turn_on: {
    from: { cable: ['hdmi', 'hdmi_1'] },
    view: 'front',
    do: [[1.2, () => app.setPower(true)]],
  },
  wrong_source: {
    from: { power: true },
    view: 'io_macro',
    do: [
      [1.2, () => app.insert('hdmi', 'hdmi_2')],
      [3.4, () => look('front')],
    ],
  },
  right_source: {
    from: { power: true, cable: ['hdmi', 'hdmi_2'] },
    view: 'front',
    do: [[1.6, () => app.setSource('hdmi_2')]],
  },
  dp: {
    from: { power: true, source: 'dp_1' },
    view: 'io_macro',
    do: [
      [1.2, () => app.insert('dp', 'dp_1')],
      [3.4, () => look('front')],
    ],
  },
  wrong_plug: {
    from: {},
    view: 'io_macro',
    do: [[1.2, () => app.insert('hdmi', 'dp_1')]],
  },
  tilt: {
    from: {},
    view: 'left',
    tilt: true,
    do: [
      [1, () => app.setTilt(20)],
      [3.4, () => app.setTilt(-5)],
      [5.8, () => app.setTilt(0)],
    ],
  },
  vesa: {
    from: {},
    view: 'rear_three_quarter',
    plain: true,
    do: [
      [1, () => app.setStand(false)],
      [2.8, () => app.setVesa(true)],
    ],
  },
  pixels: {
    from: { power: true, cable: ['hdmi', 'hdmi_1'] },
    view: 'front',
    plain: true,
    do: [[1.4, () => app.enterPixels()]],
  },
};

const look = (view) => app.camera.goTo(view, 1.4);

// ตั้งสภาพจอทันที: เปิดหรือปิด เสียบสายช่องไหน และเลือกช่องไหน
function setScene({ power = false, cable, source = 'hdmi_1' }) {
  const { mech } = app;
  if (app.explosion.value > 0 || app.explosion.target > 0) app.scrub(0);
  mech.snapRest();
  app.vesa.group.visible = false;
  Object.assign(app, { power, source, menu: false, pattern: 'bars', touch: true });
  if (power) mech.ac.snap(1);
  if (cable) {
    mech.insert(...cable);
    mech.plugs[cable[0]].f.snap(1);
  }
}

function press(item) {
  const action = pressActions[item.id];
  stopShow();
  if (app.selected) app.select(null);
  Object.assign(ui, { press: item, time: 0, todo: [...action.do] });
  setScene(action.from);
  applyLook();
  render();
  look(action.view);
}

/* ---------- ขั้นที่ 3: ภาพเคลื่อนไหวพร้อมคำอธิบาย ---------- */

// steps ต้องตรงกับ captions ใน guide-text.js
// view = มุมกล้อง, look = การแสดงผล, flows = เส้นที่วิ่ง, tags = ป้ายชื่อ, layer = ชั้นจอที่เน้น, pixel = จุดบนจอที่ซูมเข้าไป
const ON = { power: true, cable: ['hdmi', 'hdmi_1'] };
const stories = {
  full: {
    from: ON,
    steps: [
      { seconds: 4.5, view: 'pcb_macro', look: 'transparent', flows: ['hdmi_1_in'], tags: ['hdmi_1'] },
      {
        seconds: 4.5,
        view: 'pcb_macro',
        look: 'transparent',
        flows: ['select_to_scaler'],
        tags: ['edu_scaler'],
      },
      {
        seconds: 5,
        view: 'rear_three_quarter',
        look: 'xray',
        flows: ['scaler_to_link', 'link_to_timing', 'timing_to_driver'],
        tags: ['edu_scaler', 'edu_timing'],
      },
      { seconds: 5, view: 'hero' },
    ],
  },
  layers: {
    macro: true,
    from: {},
    steps: [
      'edu_backlight_source',
      'edu_polarizer_rear',
      'edu_lc_cell',
      'edu_pixel_rgb',
      'edu_polarizer_front',
    ].map((layer) => ({ seconds: 5, layer, tags: [layer] })),
  },
  colour: {
    from: ON,
    steps: [
      { seconds: 4, view: 'front' },
      { seconds: 6, pixel: [137.5, 380.5] },
      { seconds: 6, pixel: [411.5, 380.5] },
      { seconds: 6, pixel: [1782.5, 380.5] },
    ],
  },
  power: {
    from: { power: true },
    steps: [
      {
        seconds: 4.5,
        view: 'rear_three_quarter',
        look: 'xray',
        flows: ['ac_to_psu'],
        tags: ['ac_inlet', 'power_board'],
      },
      {
        seconds: 4.5,
        view: 'rear_three_quarter',
        look: 'xray',
        flows: ['psu_to_logic'],
        tags: ['power_board', 'main_board'],
      },
      {
        seconds: 5,
        view: 'rear_three_quarter',
        look: 'xray',
        flows: ['psu_to_backlight', 'backlight_feed'],
        tags: ['edu_backlight', 'lcd_module'],
      },
    ],
  },
};

async function watch(id) {
  stopShow();
  const story = questions.find((item) => item.id === id);
  Object.assign(ui, { mode: 'work', open: {}, press: null, playing: true });
  if (app.selected) app.select(null);
  setScene(stories[id].from);
  Object.assign(ui, { story, time: 0, step: -1, view: null });
  applyLook();
  if (stories[id].macro && !(await openLayers(() => !!ui.story && !!stories[ui.story.id].macro))) {
    if (ui.story === story) go('work');
    return;
  }
  if (ui.story !== story) return;
  app.lockPick = !!stories[id].macro;
  enterStep(0);
  panel.scrollTop = 0;
}

// หยุดภาพเคลื่อนไหวทั้งหมด แล้วคืนค่าที่ภาพเปลี่ยนไว้
function stopShow() {
  Object.assign(ui, { story: null, press: null, flows: [], tags: [], todo: [], step: 0, view: null });
  app.lockPick = false;
  app.closeMacro();
  app.macro?.select(null);
  app.leavePixels();
  app.mech.removeAll();
  app.mech.setTilt(0);
  app.mech.setStand(true);
  app.vesa.group.visible = false;
  Object.assign(app, { power: false, source: 'hdmi_1', touch: true });
}

function enterStep(index) {
  const step = stories[ui.story.id].steps[index];
  Object.assign(ui, { step: index, time: 0, flows: step.flows ?? [], tags: step.tags ?? [] });
  if (step.layer) app.macro.select(step.layer);
  if (step.pixel) app.enterPixels(...step.pixel);
  else if (app.zoomed) app.leavePixels();
  if (step.view && step.view !== ui.view) look(step.view);
  ui.view = step.view;
  applyLook();
  render();
}

// เรียกก่อนวาดทุกภาพ
function tick(dt) {
  if (ui.press) {
    ui.time += dt;
    while (ui.todo.length && ui.time >= ui.todo[0][0]) ui.todo.shift()[1]();
    drawStatus();
    return;
  }
  if (!ui.story || ui.step < 0 || !ui.playing) return;
  const { steps: list } = stories[ui.story.id];
  ui.time += dt * ui.speed;
  if (ui.time >= list[ui.step].seconds) enterStep((ui.step + 1) % list.length);
}

/* ---------- วาดหน้าจอ ---------- */

function render() {
  const focused = panel.contains(document.activeElement) && document.activeElement.dataset.key;
  const screens = { home: homeScreen, explore: exploreScreen, press: pressScreen, work: workScreen };
  panel.replaceChildren(...screens[ui.mode]().filter(Boolean));
  if (focused) panel.querySelector(`[data-key="${CSS.escape(focused)}"]`)?.focus();

  byId('g-hint').hidden = byId('g-view').hidden = false;
  if (byId('g-hint').textContent !== hint()) byId('g-hint').textContent = hint();
  byId('g-split').hidden = ui.mode !== 'explore';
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
  if (ui.mode === 'home') return 'นี่คือจอภาพที่เราจะแยกดูกัน';
  if (ui.mode === 'explore')
    return app.selected ? `กำลังดู: ${partName(app.selected)}` : 'แตะวงกลมบนชิ้นที่อยากรู้จัก';
  const side = innerWidth > 900 ? 'ทางขวา' : 'ข้างล่าง';
  if (ui.mode === 'press') return ui.press ? `กำลังดู: ${ui.press.name}` : `กดปุ่ม${side} แล้วดูตรงนี้`;
  if (!ui.story) return `เลือกเรื่องที่อยากรู้${side}`;
  if (stories[ui.story.id].macro) return 'ชั้นข้างในแผงจอ';
  return ui.flows.length ? 'ดูเส้นที่วิ่งในจอ' : 'ดูภาพบนจอ';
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
      'มาดูว่าจอภาพทำงานได้ยังไง',
      `จอเครื่องนี้มีชิ้นส่วน ${allParts().length} รายการที่ทำงานร่วมกัน หน้านี้จะพาดูทีละขั้น ใช้แค่การกดปุ่ม ไม่ต้องรู้อะไรมาก่อน`,
    ),
    nextBox('กดปุ่มนี้ แล้วจอจะแยกออกให้เห็นข้างใน', 'เริ่มขั้นที่ 1: ดูข้างใน', () => go('explore')),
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
  if (!selected)
    next = nextBox('เริ่มจากชิ้นที่สำคัญที่สุด คือสมองของจอ', 'ดูสมองของจอ', () => showPart(mainParts[0].id));
  else if (following)
    next = nextBox(
      place < 0 ? 'กลับไปดูชิ้นหลักกันต่อ' : `ดูไปแล้ว ${place + 1} จาก ${mainParts.length} ชิ้นหลัก`,
      `ชิ้นต่อไป: ${partName(following.id)}`,
      () => showPart(following.id),
    );
  else next = nextBox('ดูครบทุกชิ้นหลักแล้ว ต่อไปลองใช้งานดูว่าเกิดอะไรขึ้น', 'ไปขั้นที่ 2: ลองใช้งาน', () => go('press'));

  return [
    selected
      ? partCard(selected)
      : intro(
          'จอแยกออกมาแล้ว',
          'ฝั่งหนึ่งคือฝาหลัง ตรงกลางคือแผงวงจร อีกฝั่งคือแผงจอกับกรอบหน้า แตะชิ้นไหนก็ได้เพื่ออ่านว่าชิ้นนั้นทำอะไร',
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
const WORKING = {
  edu_scaler: 'full',
  main_board: 'full',
  edu_timing: 'full',
  harness_video: 'full',
  lcd_module: 'layers',
  edu_backlight_source: 'layers',
  edu_polarizer_rear: 'layers',
  edu_lc_cell: 'layers',
  edu_pixel_rgb: 'layers',
  edu_polarizer_front: 'layers',
  screen_active: 'colour',
  power_board: 'power',
  ac_inlet: 'power',
  edu_backlight: 'power',
  hdmi_1: 'turn_on',
  hdmi_2: 'right_source',
  dp_1: 'dp',
  tilt_hinge: 'tilt',
  hinge_bracket: 'tilt',
  stand_neck: 'tilt',
  vesa_mount: 'vesa',
  osd_control: 'right_source',
  status_led: 'wrong_source',
};

// คำอธิบายชิ้นที่เลือก
function partCard(id) {
  const part = text.components[id];
  const main = mainParts.find((item) => item.id === id);
  const isolated = !!app.materials.isolated;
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
      !app.macroOn && button(isolated ? 'แสดงทุกชิ้น' : 'ดูชิ้นนี้ชิ้นเดียว', () => app.isolate(!isolated), isolated),
      WORKING[id] && button('ดูตอนทำงาน', () => showWorking(WORKING[id])),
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
      : intro('ลองใช้จอดู', 'กดปุ่มข้างล่างนี้ แล้วมองที่ตัวจอ จะเห็นว่าจอเปลี่ยนไปยังไง'),
    el('h3', {}, ui.press ? 'กดซ้ำหรือลองปุ่มอื่นได้' : 'กดปุ่มไหนก็ได้'),
    el(
      'div',
      { class: 'g-grid' },
      ...presses.map((item) => {
        const node = button(item.name, () => press(item), ui.press === item);
        node.classList.toggle('g-wide', !!item.wide);
        return node;
      }),
    ),
    ui.press
      ? nextBox('ลองจนพอใจแล้ว ไปดูว่าภาพมาขึ้นบนจอได้ยังไง', 'ไปขั้นที่ 3: ดูวิธีทำงาน', () => go('work'))
      : nextBox('เริ่มจากการเปิดจอก่อน', 'ลองเปิดจอ', () => press(presses[0])),
    el(
      'a',
      {
        class: 'g-link',
        href: '#',
        onclick: (event) => {
          event.preventDefault();
          watch('layers');
        },
      },
      'ดูชั้นข้างในแผงจอ',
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
  render();
  // ปุ่มเปลี่ยนชื่อหลังกด จึงต้องคืนโฟกัสเอง
  panel.querySelector('.g-row .g-btn')?.focus();
}

/* ---------- แถบแสดงการทำงาน: ความหมายของสีเส้น และสถานะของจอ ---------- */

const FLOW = {
  data: { name: 'ข้อมูลภาพ', color: '#2460ed' },
  power: { name: 'ไฟฟ้า', color: '#b45309' },
};
const flowKind = (id) => (/psu|backlight/.test(id) ? 'power' : 'data');
const PORT = { hdmi_1: 'HDMI 1', hdmi_2: 'HDMI 2', dp_1: 'DisplayPort' };
const SCREEN = { off: 'ปิดอยู่', no_signal: 'ไม่มีสัญญาณ', image: 'แสดงภาพ' };

let status;
function drawDemo() {
  const box = byId('g-demo');
  const story = ui.story && stories[ui.story.id];
  const action = ui.press && pressActions[ui.press.id];
  const flows = story ? story.steps.flatMap((step) => step.flows ?? []) : [];
  const show = !!(flows.length || (action && !action.plain));
  const resized = box.hidden === show;
  box.hidden = !show;
  if (resized) fitView();
  const name = ui.story?.id ?? ui.press?.id;
  if (!show || box.dataset.name === name) return;
  box.dataset.name = name;
  status = null;
  box.replaceChildren(
    flows.length
      ? el(
          'div',
          { class: 'g-demo__key' },
          el('strong', {}, 'การทำงานข้างใน'),
          el(
            'ul',
            { class: 'flows' },
            ...[...new Set(flows.map(flowKind))].map((kind) =>
              el('li', { style: `--c:${FLOW[kind].color}` }, FLOW[kind].name),
            ),
          ),
          el('p', {}, 'เส้นทางไม่ใช่วงจรจริง และเวลาถูกทำให้ช้าลงเพื่อให้ดูทัน'),
        )
      : buildStatus(action.tilt),
  );
  drawStatus();
}

function buildStatus(tilt) {
  const row = (label, node) => el('div', {}, label, node);
  if (tilt) {
    status = { tilt: el('b', {}) };
    return el(
      'div',
      { class: 'k-gauge' },
      row('มุมของจอ', status.tilt),
      row('ช่วงที่ปรับได้', el('b', {}, '-5° ถึง +20°')),
    );
  }
  status = { screen: el('b', { role: 'status' }), source: el('b', {}), cable: el('b', {}) };
  return el(
    'div',
    { class: 'k-gauge' },
    row('หน้าจอ', status.screen),
    row('จอเลือกช่อง', status.source),
    row('สายเสียบอยู่ที่', status.cable),
  );
}

function drawStatus() {
  if (!status || byId('g-demo').hidden) return;
  const write = (node, value) => {
    if (node.textContent !== value) node.textContent = value;
  };
  if (status.tilt) {
    const deg = Math.round(app.mech.tilt.value) || 0;
    write(status.tilt, `${deg > 0 ? '+' : ''}${deg}°`);
    return;
  }
  write(status.screen, SCREEN[app.screenState]);
  status.screen.dataset.hit = app.screenState === 'image';
  write(status.source, PORT[app.source]);
  write(
    status.cable,
    app.mech
      .connected()
      .map((id) => PORT[id])
      .join(', ') || 'ยังไม่ได้เสียบ',
  );
}

/* ---------- เครื่องมือรอบโมเดล ---------- */

let slider;
function resetCamera() {
  if (app.macroOn) showLayers();
  else if (app.zoomed) app.enterPixels(...(stories[ui.story?.id]?.steps[ui.step]?.pixel ?? []));
  else if (ui.press || ui.story)
    look(app.camera.current ?? ui.view ?? pressActions[ui.press?.id]?.view ?? 'hero');
  else app.camera.goTo(app.explosion.target > 0.3 ? 'exploded' : 'hero');
}

function buildTools() {
  byId('g-view').append(
    button('หมุนกลับที่เดิม', resetCamera),
    button('ย้ายมาตรงกลาง', () => (app.selected && !app.macroOn ? frame(app.selected) : resetCamera())),
  );
  slider = el('input', {
    type: 'range',
    min: 0,
    max: 100,
    'aria-label': 'ระยะแยกชิ้นส่วน',
    oninput: () => app.scrub(slider.valueAsNumber / 100),
  });
  byId('g-split').append(
    button('ประกอบกลับ', () => app.explodeTo(0)),
    slider,
    button('แยกออก', () => app.explodeTo(1)),
  );
  syncSplit();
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
    ['transparent', 'ฝาใส'],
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
    ['macro_electronics', 'ส่องตรวจ'],
  ];
  const qualities = [
    ['high', 'สูง'],
    ['balanced', 'สมดุล'],
    ['low', 'ประหยัด'],
  ];
  const fill = () =>
    byId('g-settings').replaceChildren(
      select('มุมมอง', views, app.camera.current, (id) => {
        if (app.macroOn || app.zoomed) go(ui.mode);
        app.camera.goTo(id);
      }),
      select('การแสดงผล', modes, ui.look, (id) => {
        ui.look = id;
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

/* ---------- สิ่งที่วางทับโมเดล: วงกลม ป้ายชื่อ และเส้นสัญญาณ ---------- */

// กล่องล้อมชิ้นส่วน หน่วยมิลลิเมตร จำรายการชิ้นไว้เพราะเรียกทุกภาพ
const partRecords = new Map();
function boxOf(id) {
  if (isLayer(id)) {
    const box = new THREE.Box3();
    app.macro?.meshes
      .filter((mesh) => mesh.userData.component === id)
      .forEach((mesh) => box.expandByObject(mesh));
    return box;
  }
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
const SPOT_AT = { lcd_module: [0.25, 0.45, 0], main_board: [0.5, 0.4, 0] };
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
  if (ui.mode === 'explore' && !app.materials.isolated && !app.macroOn)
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
  if (selected)
    spots.push({ id: selected, tag: true, node: el('p', {}, el('span', {}, partName(selected))) });
  byId('g-spots').replaceChildren(...spots.map((spot) => spot.node));
}

// ชื่อที่แสดงเมื่อเปิด "แสดงชื่อชิ้นส่วน" ในหน้าตั้งค่า
const NAMED = ['shell_rear', 'chassis_plate', 'lcd_module', 'main_board', 'power_board', 'stand_neck'];
let labels = [];
function drawLabels() {
  const ids = ui.tags.length ? ui.tags : ui.labels && !app.macroOn && !app.zoomed ? NAMED : [];
  labels = ids
    .filter((id) => id !== app.selected)
    .map((id) => ({ id, line: el('i', {}), name: el('span', {}, partName(id)) }));
  byId('k-labels').replaceChildren(...labels.flatMap(({ line, name }) => [line, name]));
}

let drawn = '';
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

  const svg = byId('k-flow');
  const lines = app.macroOn ? [] : ui.flows.map((id) => [FLOW[flowKind(id)].color, flowLine(id)]);
  const now = lines.map(([color]) => color).join();
  if (now !== drawn || svg.childElementCount !== lines.length * 2) {
    drawn = now;
    svg.innerHTML = lines.map(([color]) => `<path class="k-under"/><path style="--c:${color}"/>`).join('');
  }
  lines.forEach(([, d], i) => {
    svg.children[i * 2].setAttribute('d', d);
    svg.children[i * 2 + 1].setAttribute('d', d);
  });
  svg.toggleAttribute('data-still', !ui.playing || !!app.reduced);
}

// เส้นสัญญาณหักมุมตามแนวแผงวงจร ไม่ใช่ลายวงจรจริง
function flowLine(id) {
  const points = app.anchors.pathPoints(id)?.filter(Boolean) ?? [];
  const all = [];
  points.forEach((point, i) => {
    const before = points[i - 1];
    if (before && before.distanceTo(point) > 20)
      all.push(new THREE.Vector3(before.x, point.y, (before.z + point.z) / 2));
    all.push(point);
  });
  return all
    .map(onScreen)
    .map(({ x, y }, i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`)
    .join('');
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

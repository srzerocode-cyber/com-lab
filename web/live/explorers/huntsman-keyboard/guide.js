// หน้าจอพาดูคีย์บอร์ดทีละขั้นของ COM-LAB ใช้หน้าตาและลำดับเดียวกับหน้าเมาส์ (explorers/viper-mouse)
// ไฟล์นี้ดูแลปุ่ม คำอธิบาย และภาพเคลื่อนไหวในขั้นที่ 3 ส่วนการแสดงโมเดลอยู่ในโฟลเดอร์ js
import * as THREE from 'three';
import { Explorer } from './js/Explorer.js';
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
  rgb: false,
  labels: false,
  speed: 1,
  playing: true,
  story: null, // เรื่องที่กำลังเล่นในขั้นที่ 3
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

// ชิ้นที่อยู่ใต้เพลต ต้องทำชั้นบนให้ใสก่อนจึงจะเห็น
const INSIDE = new Set(['pcb', 'optical', 'power', 'usb']);
const OUTSIDE = new Set(['usb_c_cable', 'status_panel']);
const isInside = (id) => INSIDE.has(app.registry.get(id)?.component_group) && !OUTSIDE.has(id);

function applyLook() {
  // ตอนลองกด คีย์แคปทึบเพื่อให้เห็นว่าขยับ ตอนดูวิธีทำงานใสทั้งตัว
  const inside = ui.story || (app.selected && isInside(app.selected));
  const lit = ui.story && stories[ui.story.id].steps[ui.step]?.light;
  const look = ui.press || lit ? 'transparent' : inside ? 'xray' : ui.look;
  app.look(look === 'cutaway' ? 'solid' : look);
  app.cut(look === 'cutaway', 7);
}

function showPart(id) {
  app.select(id);
  frame(id);
}

// เลื่อนกล้องไปที่ชิ้นส่วน เผื่อรอบ ๆ ไว้ให้ดูออกว่าอยู่ตรงไหนของคีย์บอร์ด
const FROM = new THREE.Vector3(-0.35, 0.85, 0.8);
function frame(id, around = 26) {
  app.camera.focus(boxOf(id).expandByScalar(around), 0.95, 1.05, FROM);
}

function onSelect({ detail: id }) {
  if (id && ui.mode !== 'explore') {
    stopShow();
    ui.mode = 'explore';
    ui.press = null;
  }
  ui.open = {};
  applyLook();
  panel.scrollTop = 0;
  render();
}

function resetAll() {
  byId('g-settings').hidePopover();
  stopShow();
  Object.assign(ui, { look: 'solid', light: 'clean_engineering', rgb: false, labels: false, speed: 1 });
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

/* ---------- ขั้นที่ 2: ลองกดปุ่ม ---------- */

// run สั่งให้ขยับ near คือชิ้นที่กล้องเข้าไปดู flows คือเส้นที่วิ่งตอนกด
const pressActions = {
  w: { near: 'key_w', gauge: 'w', flows: ['sample_w', 'usb_report'], run: (m) => m.tap('w', 0.9) },
  w_half: {
    near: 'key_w',
    gauge: 'w',
    flows: [],
    run: (m) => {
      m.setDepth('w', 1.4);
      m.after(1.6, () => m.release('w'));
    },
  },
  pair: { near: 'key_s', flows: ['sample_a', 'sample_d', 'usb_report'], run: (m) => m.pair() },
  space: { near: 'key_space', flows: ['sample_space', 'usb_report'], run: (m) => m.space(false) },
  space_edge: { near: 'key_space', flows: ['sample_space', 'usb_report'], run: (m) => m.space(true) },
  dial_right: { near: 'dial_main', flows: ['dial_input', 'usb_report'], run: (m) => m.turnDial(-3) },
  dial_left: { near: 'dial_main', flows: ['dial_input', 'usb_report'], run: (m) => m.turnDial(3) },
  media: { near: 'button_media', flows: ['media_input', 'usb_report'], run: (m) => m.tapMedia() },
};

function press(item) {
  const again = ui.press === item;
  const action = pressActions[item.id];
  stopShow();
  if (app.explosion.value > 0) app.scrub(0);
  Object.assign(ui, { press: item, time: 0, flows: action.flows, tags: [] });
  applyLook();
  app.mech.sid = action.gauge ?? 'w';
  app.mech.threshold = 1.5;
  app.key(action.run);
  render();
  if (!again) frame(action.near, 34);
}

/* ---------- ขั้นที่ 3: ภาพเคลื่อนไหวพร้อมคำอธิบาย ---------- */

// ความลึกของปุ่มตามเวลา k (0 ถึง 1) ของแต่ละขั้น
const ease = (k) => k * k * (3 - 2 * k);
const move =
  (from, to, end = 0.7) =>
  (k) =>
    from + (to - from) * ease(Math.min(1, k / end));

// แต่ละเรื่อง: near = ภาพใกล้ของสวิตช์ผ่าครึ่ง, steps = ขั้นที่ตรงกับ captions ใน guide-text.js
const stories = {
  full: {
    gauge: true,
    steps: [
      { seconds: 3, depth: move(0, 2.8), flows: [], tags: ['key_w'] },
      { seconds: 4, depth: () => 2.8, flows: ['sample_w'], tags: ['key_w', 'mcu_main'] },
      { seconds: 3.5, depth: () => 2.8, flows: [], tags: ['mcu_main'] },
      { seconds: 4.5, depth: () => 2.8, flows: ['usb_report'], tags: ['mcu_main', 'usb_c_port'] },
    ],
  },
  optical: {
    macro: true,
    gauge: true,
    steps: [
      { seconds: 3.5, depth: () => 0 },
      { seconds: 4, depth: move(0, 1.4, 0.95) },
      { seconds: 4, depth: move(1.4, 2.8) },
      { seconds: 4, depth: move(2.8, 0) },
    ],
  },
  threshold: {
    macro: true,
    gauge: true,
    steps: [
      { seconds: 3.5, depth: () => 0, threshold: () => 0.5 },
      { seconds: 4, depth: move(0, 1, 0.4), threshold: () => 0.5 },
      { seconds: 3.5, depth: move(1, 0, 0.3), threshold: move(0.5, 2) },
      { seconds: 4, depth: move(0, 1, 0.4), threshold: () => 2 },
      { seconds: 4, depth: move(1, 2.8, 0.5), threshold: () => 2 },
    ],
  },
  usb: {
    steps: [
      { seconds: 4, depth: move(0, 2.8, 0.3), flows: ['sample_w'], tags: ['key_w', 'mcu_main'] },
      { seconds: 4, depth: () => 2.8, flows: [], tags: ['mcu_main'] },
      { seconds: 5, depth: () => 2.8, flows: ['usb_report'], tags: ['mcu_main', 'usb_c_port'] },
    ],
  },
  power: {
    steps: [
      { seconds: 4.5, flows: ['usb_power_in'], tags: ['usb_c_port'] },
      { seconds: 4.5, flows: ['usb_power_in', 'mcu_power'], tags: ['ic_power', 'mcu_main'] },
      { seconds: 5, flows: ['usb_power_in', 'rgb_power'], tags: ['ic_led_driver_1'], light: true },
    ],
  },
};

async function watch(id) {
  stopShow();
  const story = questions.find((item) => item.id === id);
  Object.assign(ui, { mode: 'work', open: {}, press: null, playing: true });
  if (app.selected) app.select(null);
  if (app.explosion.value > 0) app.scrub(0);
  Object.assign(ui, { story, time: 0, step: -1 });
  applyLook();
  if (stories[id].macro) {
    try {
      await app.openMacro();
    } catch (error) {
      console.error(error);
      if (ui.story === story) go('work');
      byId('g-hint').textContent = 'เปิดภาพสวิตช์ไม่สำเร็จ ลองอีกครั้ง';
      return;
    }
    // ผู้ใช้เปลี่ยนไปเรื่องอื่นระหว่างรอโหลด
    if (ui.story !== story) {
      if (!ui.story || !stories[ui.story.id].macro) app.closeMacro();
      return;
    }
  } else app.camera.goTo('hero', 0.9);
  enterStep(0);
  panel.scrollTop = 0;
}

// หยุดภาพเคลื่อนไหวทั้งหมด แล้วคืนค่าที่ภาพเปลี่ยนไว้
function stopShow() {
  Object.assign(ui, { story: null, press: null, flows: [], tags: [], step: 0 });
  app.closeMacro();
  app.mech.releaseAll();
  app.mech.threshold = 1.5;
  app.touch = true;
  if (app.rgb || ui.rgb) app.setRgb(ui.rgb);
  showGlow(false);
  setLight(ui.light);
}

// แสงเรืองใต้ทุกปุ่ม ให้เห็นชัดจากมุมไกล เป็นภาพประกอบ ไม่ใช่ความสว่างจริง
let glow;
function showGlow(on) {
  if (on && !glow) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const pen = canvas.getContext('2d');
    const fade = pen.createRadialGradient(32, 32, 0, 32, 32, 32);
    fade.addColorStop(0, '#fff');
    fade.addColorStop(1, '#000');
    pen.fillStyle = fade;
    pen.fillRect(0, 0, 64, 64);
    const place = [];
    const paint = [];
    for (const { key_id: id } of app.registry.keys) {
      const { min, max } = boxOf(id);
      const width = max.x - min.x;
      const count = Math.max(1, Math.round(width / 19));
      for (let i = 0; i < count; i++) {
        const x = min.x + ((i + 0.5) / count) * width;
        place.push(x, min.y + (max.y - min.y) * 0.3, (min.z + max.z) / 2);
        paint.push(...new THREE.Color().setHSL(((x + 181) / 362) * 0.8, 1, 0.5).toArray());
      }
    }
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position', new THREE.Float32BufferAttribute(place, 3));
    shape.setAttribute('color', new THREE.Float32BufferAttribute(paint, 3));
    glow = new THREE.Points(
      shape,
      new THREE.PointsMaterial({
        size: 125, // ราว 29 มม. เมื่อมองผ่านกล้องมุมแคบของหน้านี้
        map: new THREE.CanvasTexture(canvas),
        vertexColors: true,
        opacity: 0.5,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        transparent: true,
      }),
    );
    glow.renderOrder = 5;
    app.scene.add(glow);
  }
  if (glow) glow.visible = on;
}

function enterStep(index) {
  const step = stories[ui.story.id].steps[index];
  Object.assign(ui, { step: index, time: 0, flows: step.flows ?? [], tags: step.tags ?? [] });
  if (!!step.light !== !!app.rgb && !ui.rgb) app.setRgb(!!step.light);
  // หรี่ฉากเฉพาะขั้นที่ให้ดูไฟใต้ปุ่ม
  setLight(step.light ? 'premium_dark' : ui.light);
  showGlow(!!step.light);
  applyLook();
  render();
}

// เรียกก่อนวาดทุกภาพ
function tick(dt) {
  if (ui.press) {
    ui.time += dt;
    if (ui.flows.length && ui.time > 3.2) {
      ui.flows = [];
      app.dirty = true;
    }
    drawGauge();
    return;
  }
  if (!ui.story || ui.step < 0) return;
  const { steps: list } = stories[ui.story.id];
  if (ui.playing) {
    ui.time += dt * ui.speed;
    if (ui.time >= list[ui.step].seconds) enterStep((ui.step + 1) % list.length);
  }
  const step = list[ui.step];
  const k = Math.min(1, ui.time / step.seconds);
  app.mech.setDepth('w', step.depth?.(k) ?? 0, true);
  app.mech.threshold = step.threshold?.(k) ?? 1.5;
  app.touch = true;
  drawGauge();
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
  if (ui.mode === 'home') return 'นี่คือคีย์บอร์ดที่เราจะแยกดูกัน';
  if (ui.mode === 'explore')
    return app.selected ? `กำลังดู: ${partName(app.selected)}` : 'แตะวงกลมบนชิ้นที่อยากรู้จัก';
  const side = innerWidth > 900 ? 'ทางขวา' : 'ข้างล่าง';
  if (ui.mode === 'press') return ui.press ? `กำลังดู: ${ui.press.name}` : `กดปุ่ม${side} แล้วดูตรงนี้`;
  if (!ui.story) return `เลือกเรื่องที่อยากรู้${side}`;
  return stories[ui.story.id].macro ? 'สวิตช์ปุ่ม W แบบผ่าครึ่ง' : 'ดูเส้นที่วิ่งบนคีย์บอร์ด';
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
  const keys = app.registry.keys.length;
  return [
    intro(
      'มาดูว่าคีย์บอร์ดทำงานได้ยังไง',
      `คีย์บอร์ดตัวนี้มี ${keys} ปุ่ม และมีชิ้นส่วนอื่นอีก ${allParts().length - keys} รายการที่ทำงานร่วมกัน หน้านี้จะพาดูทีละขั้น ใช้แค่การกดปุ่ม ไม่ต้องรู้อะไรมาก่อน`,
    ),
    nextBox('กดปุ่มนี้ แล้วคีย์บอร์ดจะแยกออกให้เห็นข้างใน', 'เริ่มขั้นที่ 1: ดูข้างใน', () => go('explore')),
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
    next = nextBox('เริ่มจากชิ้นที่สำคัญที่สุด คือสมองของคีย์บอร์ด', 'ดูสมองของคีย์บอร์ด', () => showPart(mainParts[0].id));
  else if (following)
    next = nextBox(
      place < 0 ? 'กลับไปดูชิ้นหลักกันต่อ' : `ดูไปแล้ว ${place + 1} จาก ${mainParts.length} ชิ้นหลัก`,
      `ชิ้นต่อไป: ${partName(following.id)}`,
      () => showPart(following.id),
    );
  else next = nextBox('ดูครบทุกชิ้นหลักแล้ว ต่อไปลองกดดูว่าเกิดอะไรขึ้น', 'ไปขั้นที่ 2: ลองกดปุ่ม', () => go('press'));

  return [
    selected
      ? partCard(selected)
      : intro(
          'คีย์บอร์ดแยกออกมาแล้ว',
          'ข้างบนคือปุ่มและสวิตช์ ตรงกลางคือเพลตกับแผงวงจร ข้างล่างคือฝาล่าง แตะชิ้นไหนก็ได้เพื่ออ่านว่าชิ้นนั้นทำอะไร',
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
  mcu_main: 'full',
  pcb_main: 'full',
  switch_array: 'optical',
  sense_w: 'optical',
  stem_w: 'optical',
  housing_w: 'optical',
  usb_c_port: 'usb',
  usb_c_cable: 'usb',
  usb_board: 'usb',
  ic_power: 'power',
  ic_led_driver_1: 'power',
  rgb_w: 'power',
  key_w: 'w',
  key_a: 'pair',
  key_d: 'pair',
  key_space: 'space',
  stab_space: 'space_edge',
  dial_main: 'dial_right',
  dial_board: 'dial_right',
  button_media: 'media',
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
      button(isolated ? 'แสดงทุกชิ้น' : 'ดูชิ้นนี้ชิ้นเดียว', () => app.isolate(!isolated), isolated),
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
    ['ทำงานร่วมกับ', part.relation],
    ['ที่มาของรูปร่าง', part.notice],
  ];
  return more('details', 'อ่านเพิ่มเติม', () =>
    rows.filter(([, body]) => body).flatMap(([title, body]) => [el('h4', {}, title), el('p', {}, body)]),
  );
}

// รายชื่อทุกชิ้น พร้อมช่องค้นหา
const KEY_NAMES = {
  space: 'Space',
  win: 'Win',
  menu: 'Menu',
  backspace: 'Backspace',
  shift_left: 'Shift ซ้าย',
  shift_right: 'Shift ขวา',
  ctrl_left: 'Ctrl ซ้าย',
  ctrl_right: 'Ctrl ขวา',
  alt_left: 'Alt ซ้าย',
  alt_right: 'Alt ขวา',
  up: '↑',
  down: '↓',
  left: '←',
  right: '→',
};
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
        const keys = found.filter(({ component_id: id }) => app.registry.keyById.has(id));
        for (const { component_id: id } of found)
          if (!app.registry.keyById.has(id))
            items.push(choice(partName(id), '', () => showPart(id), { current: id === selected }));
        if (keys.length)
          items.push(
            el(
              'div',
              { class: 'k-keys' },
              ...keys.map(({ component_id: id }) => {
                const { sid, legend } = app.registry.keyById.get(id);
                const node = button(
                  KEY_NAMES[sid] ?? legend.main ?? sid,
                  () => showPart(id),
                  id === selected,
                );
                node.setAttribute('aria-label', partName(id));
                return node;
              }),
            ),
          );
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
      : intro('ลองกดคีย์บอร์ดดู', 'กดปุ่มข้างล่างนี้ แล้วมองที่ตัวคีย์บอร์ด จะเห็นส่วนที่ขยับและสัญญาณที่วิ่งข้างใน'),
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
      ? nextBox('ลองกดจนพอใจแล้ว ไปดูว่าข้อมูลวิ่งไปหาคอมพิวเตอร์ยังไง', 'ไปขั้นที่ 3: ดูวิธีทำงาน', () => go('work'))
      : nextBox('เริ่มจากปุ่มที่ใช้บ่อยในเกม', 'ลองกดปุ่ม W', () => press(presses[0])),
    el(
      'a',
      {
        class: 'g-link',
        href: '#',
        onclick: (event) => {
          event.preventDefault();
          watch('optical');
        },
      },
      'ดูสวิตช์แบบใกล้มาก (Macro)',
    ),
  ];
}

function workScreen() {
  const { story } = ui;
  if (!story)
    return [
      intro('อยากรู้เรื่องไหน', 'เลือกหนึ่งข้อ คีย์บอร์ดจะใสให้เห็นข้างใน พร้อมคำอธิบายทีละขั้น'),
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

/* ---------- แถบแสดงการทำงาน: ความหมายของสีเส้น และมาตรวัดระยะกด ---------- */

const FLOW = {
  data: { name: 'ข้อมูล', color: '#2460ed' },
  power: { name: 'ไฟฟ้า', color: '#b45309' },
};
const flowKind = (id) => (/power/.test(id) ? 'power' : 'data');

let gauge;
function drawDemo() {
  const box = byId('g-demo');
  const story = ui.story && stories[ui.story.id];
  const action = ui.press && pressActions[ui.press.id];
  const show = !!(story || action);
  const resized = box.hidden === show;
  box.hidden = !show;
  if (resized) fitView();
  if (!show) return;

  const name = ui.story?.id ?? ui.press.id;
  if (box.dataset.name === name) return;
  box.dataset.name = name;
  const kinds = story?.macro
    ? []
    : [...new Set((story ? story.steps.flatMap((step) => step.flows ?? []) : action.flows).map(flowKind))];
  const withGauge = story?.gauge || action?.gauge;
  box.replaceChildren(
    el(
      'div',
      { class: 'g-demo__key' },
      el('strong', {}, 'การทำงานข้างใน'),
      el(
        'ul',
        { class: 'flows' },
        ...kinds.map((kind) => el('li', { style: `--c:${FLOW[kind].color}` }, FLOW[kind].name)),
      ),
      el(
        'p',
        {},
        story?.macro
          ? 'ตำแหน่งตัวส่งและตัวรับแสงเป็นแบบจำลอง ยังไม่มีข้อมูลยืนยันจากเครื่องจริง'
          : 'เส้นทางไม่ใช่วงจรจริง และเวลาถูกทำให้ช้าลงเพื่อให้ดูทัน',
      ),
    ),
    ...(withGauge ? [buildGauge()] : []),
  );
  drawGauge();
}

function buildGauge() {
  gauge = {
    depth: el('b', {}),
    light: el('i', {}),
    bar: el('i', {}),
    mark: el('u', {}),
    state: el('b', { role: 'status' }),
    point: el('small', {}),
  };
  return el(
    'div',
    { class: 'k-gauge' },
    el('div', {}, 'กดลึก', gauge.depth),
    el('span', { class: 'k-meter' }, gauge.bar, gauge.mark),
    el('div', {}, gauge.point, gauge.state),
    el('div', {}, 'แสงที่ผ่านได้'),
    el('span', { class: 'k-meter' }, gauge.light),
  );
}

function drawGauge() {
  if (!gauge?.bar.isConnected) return;
  const depth = app.mech.depth('w');
  const { threshold } = app.mech;
  const hit = depth > 0 && depth >= threshold - 1e-6;
  gauge.depth.textContent = `${depth.toFixed(1)} มม.`;
  gauge.bar.style.width = `${(depth / 2.8) * 100}%`;
  gauge.light.style.width = `${(1 - depth / 2.8) * 100}%`;
  gauge.mark.style.left = `${(threshold / 2.8) * 100}%`;
  gauge.point.textContent = `จุดสั่งงาน ${threshold.toFixed(1)} มม.`;
  if (gauge.state.dataset.hit === String(hit)) return;
  gauge.state.dataset.hit = hit;
  gauge.state.textContent = hit ? 'นับว่ากดแล้ว' : 'ยังไม่นับว่ากด';
}

/* ---------- เครื่องมือรอบโมเดล ---------- */

let slider;
function resetCamera() {
  if (app.macroOn) app.camera.focus(app.macro.box(), 0.6, 1.02, new THREE.Vector3(7, 9, 48));
  else if (ui.press) frame(pressActions[ui.press.id].near, 34);
  else app.camera.goTo(app.explosion.target > 0.3 ? 'exploded' : 'hero');
}

function buildTools() {
  byId('g-view').append(
    button('หมุนกลับที่เดิม', resetCamera),
    button('ย้ายมากลางจอ', () => (app.selected ? frame(app.selected) : resetCamera())),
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
        if (app.macroOn) go('work');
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
      check('ไฟ RGB ใต้ปุ่ม', !!app.rgb, (on) => {
        ui.rgb = on;
        app.setRgb(on);
      }),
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
const SPOT_AT = { pcb_main: [0.72, 1, 0.8] };
function spotPoint(id) {
  // ชิปขับไฟมีหลายตัว ให้ชี้ตัวที่เส้นไฟวิ่งไปถึง
  if (id === 'ic_led_driver_1') return app.anchors.worldPosition('anchor_rgb_power');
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
  if (ui.mode === 'explore' && !app.materials.isolated)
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
const NAMED = ['key_g', 'dial_main', 'plate_top', 'pcb_main', 'case_lower', 'usb_c_cable'];
let labels = [];
function drawLabels() {
  const ids = app.macroOn ? [] : ui.tags.length ? ui.tags : ui.labels ? NAMED : [];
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
      all.push(new THREE.Vector3(before.x, (before.y + point.y) / 2, point.z));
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

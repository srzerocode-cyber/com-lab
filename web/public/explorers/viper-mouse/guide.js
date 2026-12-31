// หน้าจอพาดูเมาส์ทีละขั้นของ COM-LAB
// ไฟล์นี้ดูแลเฉพาะปุ่มและคำอธิบาย ส่วนการแสดงโมเดลใช้ระบบ 3D เดิมผ่าน window.explorer (ตัวแปร app)
import { mainParts, presses, questions, steps } from './guide-text.js';
import { drawFlows } from '../shared/flow.js';

const byId = (id) => document.getElementById(id);
const panel = byId('g-panel');

// สถานะของหน้าจอ: mode คือ home, explore, press หรือ work
const ui = { mode: 'home', press: null, search: '', open: {} };
let app; // ระบบ 3D
let text; // ชื่อและคำอธิบายชิ้นส่วนภาษาไทย

if (document.documentElement.classList.contains('guide')) start();

async function start() {
  byId('g-back').onclick = goBack;
  byId('g-full').hidden = !document.fullscreenEnabled;
  byId('g-full').onclick = () =>
    document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();

  app = await waitForExplorer();
  text = app.assets.texts.th;
  // เว้นที่ด้านบนให้ป้ายบอกทาง ด้านล่างให้แถบแสดงการทำงาน โมเดลจะอยู่กลางพื้นที่ที่เหลือ
  app.freeArea = () => {
    const { clientWidth: w, clientHeight: h } = app.canvas;
    const top = 58;
    const bottom = hasDemo(app.store.state.sim) && innerWidth > 900 ? DEMO_SPACE : 8;
    return { left: 0, top, width: w, height: Math.max(80, h - top - bottom), fullWidth: w, fullHeight: h };
  };
  enlargeModel();
  app.canvas.after(byId('k-flow')); // เส้นอยู่ใต้ป้ายชื่อ
  const drawLabels = app.onFrame;
  app.onFrame = () => {
    drawLabels();
    placeSpots();
    drawLines();
  };
  app.store.on(onChange);
  buildTools();
  buildSettings();
  if (app.store.state.phase === 'READY') render();
}

// ระบบเดิมเผื่อขอบไว้มาก จึงเลื่อนกล้องเข้าใกล้ให้เมาส์เด่น
// CLOSER ยิ่งน้อยเมาส์ยิ่งใหญ่ NEAREST คือระยะใกล้สุดตอนเล่นภาพ (เมตร) ไม่ให้ซูมจนดูไม่ออกว่าเป็นเมาส์
const CLOSER = 0.68;
const NEAREST = 0.27;
// ความสูงที่เว้นไว้ให้แถบแสดงการทำงานมุมซ้ายล่าง (พิกเซล)
const DEMO_SPACE = 190;
function enlargeModel() {
  const wrap = (name, nearest) => {
    const original = app[name].bind(app);
    app[name] = (...args) => {
      original(...args);
      const { move, camera, controls } = app.rig;
      const eye = move ? move.p1 : camera.position;
      const target = move ? move.t1 : controls.target;
      const offset = eye.clone().sub(target);
      offset.setLength(Math.max(nearest, offset.length() * (app.canvas.clientWidth < 600 ? 0.88 : CLOSER)));
      eye.copy(target).add(offset);
    };
  };
  wrap('overview', 0);
  wrap('startSim', NEAREST);
}

// ระบบ 3D เปิดตัวเองหลังโหลดไฟล์ข้อมูลเสร็จ จึงต้องรอ
function waitForExplorer() {
  return new Promise((resolve) => {
    const timer = setInterval(() => {
      if (!window.explorer) return;
      clearInterval(timer);
      resolve(window.explorer);
    }, 50);
  });
}

// อยู่ในบทเรียน: บอกหน้าเว็บให้ปิด เปิดเดี่ยว ๆ: กลับหน้าเว็บ
function goBack() {
  if (window.parent !== window) window.parent.postMessage('comlab:close-explorer', location.origin);
  else location.href = '../../index.html';
}

/* ---------- เปลี่ยนขั้นและสั่งโมเดล ---------- */

function go(mode) {
  app.stopSim();
  app.select(null);
  app.store.set({ playing: true, autoRotate: false });
  Object.assign(ui, { mode, press: null, open: {} });
  if (mode === 'explore') app.explode();
  else app.assemble();
  app.view('hero');
  render();
  panel.scrollTop = 0;
}

function showPart(id) {
  app.select(id);
  // ชิ้นหลักมองจากมุมเฉียงด้านบนเสมอ จะได้เห็นว่าอยู่ตรงไหนของเมาส์
  if (!mainParts.some((part) => part.id === id) || app.store.state.progress < 0.6) return;
  const box = app.model.boxOf(app.part(id), app.store.state.progress, true);
  const from = app.rig.direction.set(0.75, 0.6, 0.85);
  app.rig.frame(box, from, 0.45, app.cameraSeconds, 0.2);
}

// เล่นภาพตอนเมาส์ประกอบอยู่ ฝาจะใสให้เห็นข้างใน
function play(id) {
  if (app.store.state.progress > 0) app.seek(0, true);
  app.startSim(id);
}

function press(item) {
  ui.press = item;
  app.stopSim();
  play(item.id);
  render();
}

function watch(id) {
  ui.open = {};
  play(id);
  panel.scrollTop = 0;
}

function resetAll() {
  byId('g-settings').hidePopover();
  app.resetAll();
  go('home');
}

// โมเดลแจ้งว่ามีอะไรเปลี่ยน เช่น ผู้ใช้แตะชิ้นส่วนบนโมเดล
function onChange(state, changed) {
  if (state.phase !== 'READY') return;
  if (changed.has('progress') || changed.has('target')) syncSplit(state);
  if (changed.has('selected') && state.selected && ui.mode !== 'explore') {
    app.stopSim();
    ui.mode = 'explore';
  }
  if (changed.has('selected')) {
    ui.open = {};
    panel.scrollTop = 0;
  }
  if (['phase', 'selected', 'isolated', 'sim', 'caption', 'playing'].some((key) => changed.has(key)))
    render();
}

/* ---------- วาดหน้าจอ ---------- */

function render() {
  const state = app.store.state;
  const focused = panel.contains(document.activeElement) && document.activeElement.dataset.key;
  const screens = { home: homeScreen, explore: exploreScreen, press: pressScreen, work: workScreen };
  panel.replaceChildren(...screens[ui.mode](state).filter(Boolean));
  if (focused) panel.querySelector(`[data-key="${CSS.escape(focused)}"]`)?.focus();

  byId('g-hint').hidden = byId('g-view').hidden = false;
  byId('g-hint').textContent = hint(state);
  byId('g-split').hidden = ui.mode !== 'explore';
  byId('g-steps').hidden = ui.mode === 'home';
  byId('g-steps').replaceChildren(
    ...steps.map((step, i) =>
      el(
        'button',
        {
          type: 'button',
          'aria-current': ui.mode === step.id && 'step',
          onclick: () => go(step.id),
        },
        `${i + 1}  ${step.name}`,
      ),
    ),
  );
  drawDemo(state);
  drawSpots(state);
}

// ป้ายบอกทางมุมซ้ายบน
function hint(state) {
  if (ui.mode === 'home') return 'นี่คือเมาส์ที่เราจะแยกดูกัน';
  if (ui.mode === 'explore')
    return state.selected ? `กำลังดู: ${partName(state.selected)}` : 'แตะวงกลมบนชิ้นที่อยากรู้จัก';
  if (ui.mode === 'press') return ui.press ? `กำลังดู: ${ui.press.name}` : 'กดปุ่มทางขวา แล้วดูตรงนี้';
  return state.sim ? 'ดูเส้นที่วิ่งบนตัวเมาส์' : 'เลือกเรื่องที่อยากรู้ทางขวา';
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
      'มาดูว่าเมาส์ทำงานได้ยังไง',
      `ข้างในเมาส์มีชิ้นส่วน ${allParts().length} ชิ้นที่ทำงานร่วมกัน หน้านี้จะพาดูทีละขั้น ใช้แค่การกดปุ่ม ไม่ต้องรู้อะไรมาก่อน`,
    ),
    nextBox('กดปุ่มนี้ แล้วเมาส์จะแยกออกให้เห็นข้างใน', 'เริ่มขั้นที่ 1: ดูข้างใน', () => go('explore')),
    el('h3', {}, 'มีทั้งหมด 3 ขั้น กดข้ามไปขั้นไหนก็ได้'),
    el(
      'div',
      { class: 'g-list' },
      ...steps.map((step, i) => choice(step.name, step.about, () => go(step.id), { number: i + 1 })),
    ),
  ];
}

function exploreScreen(state) {
  const { selected } = state;
  const place = mainParts.findIndex((part) => part.id === selected);
  const following = mainParts[place + 1];
  let next;
  if (!selected)
    next = nextBox('เริ่มจากชิ้นที่สำคัญที่สุด คือสมองของเมาส์', 'ดูสมองของเมาส์', () => showPart(mainParts[0].id));
  else if (following)
    next = nextBox(
      place < 0 ? 'กลับไปดูชิ้นหลักกันต่อ' : `ดูไปแล้ว ${place + 1} จาก ${mainParts.length} ชิ้นหลัก`,
      `ชิ้นต่อไป: ${partName(following.id)}`,
      () => showPart(following.id),
    );
  else next = nextBox('ดูครบทุกชิ้นหลักแล้ว ต่อไปลองกดดูว่าเกิดอะไรขึ้น', 'ไปขั้นที่ 2: ลองกดปุ่ม', () => go('press'));

  return [
    selected
      ? partCard(state)
      : intro('เมาส์แยกออกมาแล้ว', 'ข้างบนคือฝาครอบ ตรงกลางคือแผงวงจร ข้างล่างคือฐาน แตะชิ้นไหนก็ได้เพื่ออ่านว่าชิ้นนั้นทำอะไร'),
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

// คำอธิบายชิ้นที่เลือก
function partCard({ selected, isolated }) {
  const part = text.components[selected];
  const main = mainParts.find((item) => item.id === selected);
  const sim = app.simulationOf(selected);
  return el(
    'div',
    { class: 'g-explain' },
    el('h2', {}, part.name),
    el('p', { class: 'g-alt', lang: 'en' }, app.assets.texts.en.components[selected].name),
    el('p', {}, part.function),
    main && el('p', { class: 'g-soft' }, main.example),
    el(
      'div',
      { class: 'g-row' },
      button(isolated ? 'แสดงทุกชิ้น' : 'ดูชิ้นนี้ชิ้นเดียว', () => app.isolate(), isolated),
      sim && button('ดูตอนทำงาน', () => showWorking(sim)),
    ),
  );
}

// ไปดูภาพเคลื่อนไหวที่เกี่ยวกับชิ้นนั้น
function showWorking(sim) {
  const item = presses.find((entry) => entry.id === sim);
  go(item ? 'press' : 'work');
  if (item) press(item);
  else watch(sim);
}

function partDetails(id) {
  const part = text.components[id];
  const { material_type: material, reference_status: status } = app.metas.get(id);
  const rows = [
    ['หลักการทำงาน', part.principle],
    ['ทำงานร่วมกับ', part.relation],
    ['วัสดุ', text.materials[material]],
    ['น่ารู้', part.note],
    ['ที่มาของรูปร่าง', status === 'VERIFIED' ? 'ยืนยันจากภาพจริง' : 'บางส่วนเป็นค่าประมาณเพื่อการเรียนรู้'],
  ];
  return more('details', 'อ่านเพิ่มเติม', () =>
    rows.filter(([, body]) => body).flatMap(([title, body]) => [el('h4', {}, title), el('p', {}, body)]),
  );
}

// รายชื่อทุกชิ้น พร้อมช่องค้นหา
function partList(selected) {
  return more('list', `ดูรายชื่อทั้งหมด ${allParts().length} ชิ้น`, () => {
    const results = el('div', { class: 'g-list' });
    const fill = () => {
      const word = ui.search.trim().toLowerCase();
      const items = [];
      for (const [group, title] of Object.entries(text.groups)) {
        const parts = allParts().filter(
          ({ component_group: own, component_id: id }) =>
            own === group &&
            `${partName(id)} ${app.assets.texts.en.components[id].name}`.toLowerCase().includes(word),
        );
        if (!parts.length) continue;
        items.push(el('h4', {}, title));
        for (const { component_id: id } of parts)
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
      : intro('ลองกดเมาส์ดู', 'กดปุ่มข้างล่างนี้ แล้วมองที่ตัวเมาส์ จะเห็นส่วนที่ขยับและสัญญาณที่วิ่งข้างใน'),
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
      : nextBox('เริ่มจากปุ่มที่ใช้บ่อยที่สุด', 'ลองคลิกซ้าย', () => press(presses[0])),
    el('a', { class: 'g-link', href: '?macro=sensor_left' }, 'ดูชิ้นส่วนแบบใกล้มาก (Macro)'),
  ];
}

function workScreen(state) {
  if (!state.sim)
    return [
      intro('อยากรู้เรื่องไหน', 'เลือกหนึ่งข้อ ฝาเมาส์จะใสให้เห็นข้างใน พร้อมคำอธิบายทีละขั้น'),
      nextBox('ถ้าไม่รู้จะเลือกอะไร เริ่มจากภาพรวมก่อน', questions[0].ask, () => watch(questions[0].id)),
      el('h3', {}, 'หรือเลือกคำถามเอง'),
      el(
        'div',
        { class: 'g-list' },
        ...questions.slice(1).map((item) => choice(item.ask, app.title(item.id), () => watch(item.id))),
      ),
    ];

  const place = questions.findIndex((item) => item.id === state.sim);
  const following = questions[place + 1];
  const captions = text.sequences[state.sim]?.captions ?? [];
  const speed = el(
    'select',
    { onchange: () => app.store.set({ speed: Number(speed.value) }) },
    ...[
      [0.25, 'ช้ามาก'],
      [0.5, 'ช้า'],
      [1, 'ปกติ'],
      [1.5, 'เร็ว'],
      [2, 'เร็วมาก'],
    ].map(([value, name]) => el('option', { value }, name)),
  );
  speed.value = state.speed;
  return [
    el(
      'div',
      { class: 'g-explain' },
      el('h2', {}, questions[place]?.ask ?? app.title(state.sim)),
      el('p', { class: 'g-alt' }, `ขั้นที่ ${state.caption + 1} จาก ${captions.length}`),
      el(
        'ol',
        { class: 'g-captions' },
        ...captions.map((line, i) => el('li', { 'aria-current': i === state.caption && 'step' }, line)),
      ),
    ),
    el(
      'div',
      { class: 'g-row' },
      button(state.playing ? 'หยุดภาพ' : 'เล่นต่อ', () => app.togglePlay()),
      button('ดูใหม่อีกรอบ', () => app.replay()),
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

// ภาพที่ชื่อขึ้นต้นด้วย clip: มีแค่การขยับ ไม่มีเส้นหรือตัวเลขให้แสดง
const hasDemo = (sim) => !!sim?.startsWith('sim_');

// แถบแสดงการทำงานมุมซ้ายล่างของโมเดล: ความหมายของสีเส้น ภาพ และตัวเลขที่คำนวณได้
function drawDemo({ sim }) {
  const box = byId('g-demo');
  box.hidden = !hasDemo(sim);
  if (box.hidden || box.childElementCount) return;
  box.append(
    el(
      'div',
      { class: 'g-demo__key' },
      el('strong', {}, 'การทำงานข้างใน'),
      oldPiece('.flows'),
      el('p', {}, 'เส้นทางไม่ใช่วงจรจริง และเวลาถูกทำให้ช้าลงเพื่อให้ดูทัน'),
    ),
    oldPiece('.holder'),
  );
}

// ยกชิ้นส่วนหน้าจอเดิมมาใช้ ระบบเดิมยังอัปเดตค่าให้เอง
const pieces = {};
function oldPiece(selector) {
  pieces[selector] ??= document.querySelector(`.simcard ${selector}`);
  return pieces[selector];
}

/* ---------- เครื่องมือรอบโมเดล ---------- */

let slider;
function buildTools() {
  byId('g-view').append(
    button('หมุนกลับที่เดิม', () => app.resetCamera()),
    button('ย้ายมากลางจอ', () =>
      app.store.state.selected ? app.focus() : app.overview(app.store.state.target),
    ),
  );
  slider = el('input', {
    type: 'range',
    min: 0,
    max: 100,
    'aria-label': 'ระยะแยกชิ้นส่วน',
    oninput: () => app.seek(slider.valueAsNumber / 100, false),
    onchange: () => app.seek(slider.valueAsNumber / 100, true),
  });
  byId('g-split').append(
    button('ประกอบกลับ', () => app.assemble()),
    slider,
    button('แยกออก', () => app.explode()),
  );
  syncSplit(app.store.state);
}

function syncSplit({ progress }) {
  if (!slider.matches(':active')) slider.value = Math.round(progress * 100);
  slider.style.setProperty('--fill', `${slider.value}%`);
}

function buildSettings() {
  const { store } = app;
  const select = (label, options, value, change) => {
    const node = el(
      'select',
      { onchange: () => change(node.value) },
      ...options.map(([id, name]) => el('option', { value: id }, name)),
    );
    node.value = value;
    return el('label', {}, label, node);
  };
  const check = (label, key) => {
    const node = el('input', { type: 'checkbox', onchange: () => store.set({ [key]: node.checked }) });
    store.on((state) => (node.checked = state[key]));
    node.checked = store.state[key];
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
    ['0', 'สตูดิโอ'],
    ['1', 'นุ่ม'],
    ['2', 'เข้ม'],
    ['3', 'ส่องตรวจ'],
  ];
  const qualities = [
    ['high', 'สูง'],
    ['balanced', 'สมดุล'],
    ['low', 'ประหยัด'],
  ];
  const fill = () => {
    const { viewMode, floatLevel, light, quality } = store.state;
    byId('g-settings').replaceChildren(
      select('มุมมอง', views, 'hero', (id) => app.view(id)),
      select('การแสดงผล', modes, viewMode, (id) => store.set({ viewMode: id })),
      select('การลอย', floats, floatLevel, (id) => store.set({ floatLevel: id })),
      select('แสง', lights, String(light), (id) => store.set({ light: Number(id) })),
      select('คุณภาพภาพ', qualities, quality, (id) => store.set({ quality: id })),
      check('หมุนอัตโนมัติ', 'autoRotate'),
      check('แสดงชื่อชิ้นส่วน', 'labels'),
      check('ลดการเคลื่อนไหว', 'reducedMotion'),
      button('เริ่มใหม่ทั้งหมด', resetAll),
    );
  };
  fill();
  byId('g-settings').addEventListener('beforetoggle', (event) => event.newState === 'open' && fill());
}

/* ---------- วงกลมบนชิ้นหลัก และป้ายชื่อชิ้นที่เลือก ---------- */

// ตำแหน่งวงกลมบนชิ้น (0 ถึง 1 ตามแกน x y z) ไม่ใส่คือกลางชิ้น แผงวงจรขยับออกไม่ให้ทับชิปตรงกลาง
const SPOT_AT = { pcb_main: [0.3, 1, 0.12] };

let spots = [];
function drawSpots(state) {
  const { selected } = state;
  spots = [];
  if (ui.mode === 'explore' && !state.isolated)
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
  placeSpots();
}

// ย้ายตามชิ้นส่วนทุกครั้งที่ภาพเปลี่ยน ซ่อนวงกลมตอนประกอบอยู่เพราะชิ้นอยู่ใต้ฝา
function placeSpots() {
  const { model, stage, canvas } = app;
  const { progress } = app.store.state;
  if (!model) return;
  for (const { id, tag, node } of spots) {
    const { min, max } = model.boxOf(app.part(id), progress);
    const [x, y, z] = SPOT_AT[id] ?? [0.5, 0.5, 0.5];
    const point = stage.camera.position.clone();
    point.set(min.x + (max.x - min.x) * x, min.y + (max.y - min.y) * y, min.z + (max.z - min.z) * z);
    point.project(stage.camera);
    node.hidden = (!tag && progress < 0.6) || Math.abs(point.x) > 1 || Math.abs(point.y) > 1;
    const left = ((point.x + 1) / 2) * canvas.clientWidth;
    const top = ((1 - point.y) / 2) * canvas.clientHeight;
    node.style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px)`;
  }
}

// เส้นของระบบ 3D เดิมเป็นเส้นประและลูกศรเล็ก จึงซ่อนแล้ววาดแบบเดียวกับหน้าอื่นแทน
// สีตรงกับคำอธิบายสีในแถบล่าง
const FLOW_COLORS = { power: '#b45309', signal: '#0e7490', light: '#be123c', radio: '#6d28d9' };
function drawLines() {
  const { stage, canvas, simulation, store } = app;
  const lines = [];
  for (const { flow } of simulation?.flows ?? []) {
    flow.line.visible = flow.markers.visible = false;
    if (!flow.group.visible) continue;
    const points = flow.samples
      .filter((_, i) => i % 4 === 0)
      .map((sample) => {
        const { x, y } = sample.clone().project(stage.camera);
        return { x: ((x + 1) / 2) * canvas.clientWidth, y: ((1 - y) / 2) * canvas.clientHeight };
      });
    lines.push([FLOW_COLORS[flow.path.category], points]);
  }
  const { playing, reducedMotion } = store.state;
  drawFlows(byId('k-flow'), lines, !playing || reducedMotion);
}

/* ---------- ตัวช่วย ---------- */

const partName = (id) => text.components[id].name;
const allParts = () => app.assets.metas.filter((part) => part.selectable);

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
    if (node.open === !!ui.open[key]) return;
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

// หน้าประกอบคอมพิวเตอร์ทั้งเครื่องของ COM-LAB หน้าตาเหมือนหน้าสำรวจอื่นในบทเรียน
// ไฟล์นี้ดูแลปุ่มและคำอธิบาย กฎของเครื่องอยู่ใน js/pc.js ภาพ 3D อยู่ใน js/world.js
import { World } from './js/world.js';
import { build, after, checks, complete, faults, outcome, repair, symptoms } from './js/pc.js';
import * as text from './guide-text.js';

const byId = (id) => document.getElementById(id);
const panel = byId('g-panel');

// mode คือ home, build, start หรือ fix
const ui = {
  mode: 'home',
  open: {},
  done: 0, // ประกอบไปแล้วกี่ขั้น
  seen: 0, // จำนวนขั้นที่แสดงบทสรุปอยู่
  play: null, // ภาพที่กำลังเล่น { todo, time, line, end }
  playing: true,
  note: null, // คำตอบเมื่อกดก่อนถึงลำดับ
  tag: null, // ชิ้นที่ป้ายชี้
  checked: new Set(), // จุดที่ตรวจแล้วในส่วนเปิดเครื่อง
  check: null, // จุดที่กำลังดู
  line: 0,
  fix: null, // อาการที่กำลังแก้ { symptom, fault, phase, looked, look }
  turn: {}, // อาการนี้เล่นไปแล้วกี่รอบ จะได้เปลี่ยนสาเหตุ
};
let world;
let state = after(0);

start();

async function start() {
  byId('g-back').onclick = goBack;
  byId('g-full').hidden = !document.fullscreenEnabled;
  byId('g-full').onclick = () =>
    document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
  byId('k-retry').onclick = () => location.reload();
  try {
    world = new World(byId('k-view'));
    world.addEventListener('progress', (event) => {
      byId('k-bar').style.transform = `scaleX(${event.detail})`;
    });
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    world.reduced = calm.matches;
    calm.addEventListener('change', () => (world.reduced = calm.matches));
    world.onResize = fitView;
    await world.init();
  } catch (error) {
    console.error(error);
    byId('k-loading').textContent = 'เปิดโมเดลไม่สำเร็จ ตรวจสอบอินเทอร์เน็ตแล้วลองอีกครั้ง';
    byId('k-retry').hidden = false;
    panel.replaceChildren();
    return;
  }
  world.onStep = tick;
  world.onFrame = drawTag;
  byId('g-view').append(button('หมุนกลับที่เดิม', () => world.goTo(world.view)));
  buildSettings();
  buildKeyboardControl();
  go('home');
  world.goTo('home', 0);
  byId('k-cover').hidden = true;
  window.explorer = { world, ui, state: () => state };
}

// อยู่ในบทเรียน: บอกหน้าเว็บให้ปิด เปิดเดี่ยว ๆ: กลับหน้าเว็บ
function goBack() {
  if (window.parent !== window) window.parent.postMessage('comlab:close-explorer', location.origin);
  else location.href = '../../index.html';
}

/* ---------- เปลี่ยนส่วนและสั่งโมเดล ---------- */

function go(mode) {
  stop();
  Object.assign(ui, { mode, note: null, tag: null, check: null, fix: null, open: {} });
  if (mode === 'start') ui.checked.clear();
  if (mode === 'home' || mode === 'start' || mode === 'fix') set(complete(), true);
  else {
    ui.seen = 0;
    set(after(ui.done), true);
  }
  const place = ui.done <= 4 ? 'bench' : 'all';
  world.goTo({ home: 'home', build: place, start: 'monitor', fix: 'monitor' }[mode]);
  render();
  panel.scrollTop = 0;
}

function set(next, now = false) {
  state = next;
  world.show(state, outcome(state), now);
}
const change = (part) => set({ ...state, ...part });

// เล่นรายการ [วินาที, สิ่งที่เปลี่ยน, บรรทัด, มุมกล้อง] แล้วเรียก end เมื่อทุกชิ้นนิ่ง
function play(todo, end) {
  Object.assign(ui, { play: { todo: [...todo], time: 0, end }, playing: true, line: 0, note: null });
  world.paused = false;
}
function stop() {
  ui.play = null;
  ui.playing = true;
  world.paused = false;
  world.lift = world.aside = false;
}

function tick(dt) {
  if (!ui.play || !ui.playing) return;
  const { play: now } = ui;
  now.time += dt;
  let drawn = false;
  while (now.todo.length && now.time >= now.todo[0][0]) {
    apply(now.todo.shift());
    drawn = true;
  }
  if (!now.todo.length && !world.moving && now.time > (now.until ?? 0)) return finish();
  if (drawn) render();
}
function apply([time, part, line, view]) {
  ui.line = line;
  ui.play.until = time + 1.2;
  if (view) world.goTo(view);
  if (part) {
    const [key] = Object.keys(part);
    ui.tag = text.labels[key] ? key : null;
    change(part);
  }
}
function finish() {
  const { end } = ui.play;
  ui.play = null;
  end();
  render();
}
// ข้ามภาพไปที่ผลลัพธ์
function skip() {
  ui.playing = true;
  world.paused = false;
  while (ui.play.todo.length) apply(ui.play.todo.shift());
  world.finish();
  finish();
}
function togglePlay() {
  ui.playing = !ui.playing;
  world.paused = !ui.playing;
  render();
}

/* ---------- ส่วนที่ 1: ประกอบ ---------- */

function buildStep(i) {
  if (i > ui.done) {
    const { name, early } = text.build[build[i].id];
    const first = text.build[build[ui.done].id].name;
    ui.note = { title: `ยังไม่ถึงขั้น "${name}"`, say: `${early} ตอนนี้ทำขั้น "${first}" ก่อน` };
    render();
    panel.scrollTop = 0;
    return;
  }
  stop();
  const step = build[i];
  set(after(i), true);
  world.goTo(step.view);
  play(step.do, () => {
    ui.done = Math.max(ui.done, i + 1);
    ui.seen = i + 1;
    ui.tag = null;
  });
  ui.play.step = i;
  render();
  panel.scrollTop = 0;
}

function buildScreen() {
  const { done, seen, play: now } = ui;
  const total = build.length;
  if (now) return [showing(now.step), clash(now.step), playButtons(), stepList(now.step)];

  let next;
  if (done === total)
    next = nextBox('ประกอบครบแล้ว ก่อนเสียบปลั๊กต้องตรวจก่อน', 'ไปส่วนที่ 2: เปิดเครื่อง', () => go('start'));
  else {
    const { name } = text.build[build[done].id];
    const say = done ? `ทำไปแล้ว ${done} จาก ${total} ขั้น` : 'เริ่มบนโต๊ะก่อน เมนบอร์ดยังอยู่นอกเคส';
    next = nextBox(say, `ขั้นที่ ${done + 1}: ${name}`, () => buildStep(done));
  }
  return [
    seen
      ? el(
          'div',
          { class: 'g-explain' },
          el('h2', {}, `เสร็จแล้ว: ${text.build[build[seen - 1].id].name}`),
          el('p', { class: 'g-care' }, el('b', {}, 'กับของจริง '), text.build[build[seen - 1].id].care),
        )
      : intro('ประกอบทีละขั้น', 'กดปุ่มด้านล่างแล้วดูที่โมเดล ถ้ากดข้ามลำดับ หน้านี้จะบอกว่าทำไมต้องรอ'),
    note(),
    seen > 0 && clash(seen - 1),
    next,
    stepList(null),
    kitList(),
    done > 0 && button('เริ่มประกอบใหม่', restart),
  ];
}
// รายชื่ออุปกรณ์ และคำเตือนเมื่อรุ่นในภาพใช้ด้วยกันจริงไม่ได้
const kitList = () =>
  more('kit', 'เครื่องนี้ใช้อะไรบ้าง', () => [
    el(
      'dl',
      { class: 'g-kit' },
      ...text.kit.flatMap(([name, about]) => [el('dt', {}, name), el('dd', {}, about)]),
    ),
  ]);
const clash = (i) => {
  const say = text.build[build[i].id].clash;
  return say && el('p', { class: 'g-note' }, el('b', {}, 'รุ่นในภาพไม่เข้าคู่กัน'), say);
};
function restart() {
  ui.done = 0;
  go('build');
}

const showing = (i) => {
  const { name, captions } = text.build[build[i].id];
  return el(
    'div',
    { class: 'g-explain' },
    el('h2', {}, name),
    el('p', { class: 'g-alt' }, `ขั้นที่ ${i + 1} จาก ${build.length}`),
    captionList(captions),
  );
};
const captionList = (lines) =>
  el(
    'ol',
    { class: 'g-captions' },
    ...lines.map((line, i) => el('li', { 'aria-current': i === ui.line && 'step' }, line)),
  );
const playButtons = () =>
  el('div', { class: 'g-row' }, button(ui.playing ? 'หยุดภาพ' : 'เล่นต่อ', togglePlay), button('ข้ามภาพ', skip));
const stepList = (current) =>
  group(
    'ลำดับทั้งหมด',
    build.map(({ id }, i) =>
      choice(
        text.build[id].name,
        i < ui.done && i !== current ? 'ทำแล้ว กดเพื่อดูอีกครั้ง' : '',
        () => buildStep(i),
        {
          number: i < ui.done ? '✓' : i + 1,
          done: i < ui.done,
          current: i === current,
        },
      ),
    ),
  );

/* ---------- ส่วนที่ 2: ตรวจและเปิดเครื่อง ---------- */

function lookBefore(item) {
  if (state.cord) {
    // เปิดเครื่องอยู่ ต้องเริ่มตรวจใหม่จากตอนปิด
    stop();
    set(complete(), true);
  }
  Object.assign(ui, { check: item.id, tag: item.at, note: null });
  ui.checked.add(item.id);
  world.goTo(item.view);
  render();
  panel.scrollTop = 0;
}

function firstStart() {
  const left = text.beforePower.filter(({ id }) => !ui.checked.has(id));
  if (left.length) {
    ui.note = { title: 'ยังเปิดไม่ได้', say: `ตรวจให้ครบก่อน เหลืออีก ${left.length} ข้อ เริ่มที่ "${left[0].name}"` };
    render();
    panel.scrollTop = 0;
    return;
  }
  stop();
  set(complete(), true);
  Object.assign(ui, { check: null, tag: null });
  world.goTo('monitor');
  play(
    [
      [0.2, { glass: 'on' }, 0],
      [2.2, { cord: true }, 0],
      [3.4, { power: true }, 0],
      [5.4, null, 1],
      [8.6, null, 2],
      [12, null, 3],
      [15, null, 3],
    ],
    () => (ui.tag = null),
  );
  render();
  panel.scrollTop = 0;
}

function startScreen() {
  const items = text.beforePower;
  const item = items.find(({ id }) => id === ui.check);
  const following = items.find(({ id }) => !ui.checked.has(id));
  const list = group('ตรวจก่อนเสียบปลั๊ก', [
    ...items.map((one, i) =>
      choice(one.name, '', () => lookBefore(one), {
        number: ui.checked.has(one.id) ? '✓' : i + 1,
        done: ui.checked.has(one.id),
        current: one.id === ui.check,
      }),
    ),
    !ui.play && choice('เปิดเครื่อง', 'ทำได้เมื่อตรวจครบ', firstStart, { number: items.length + 1 }),
  ]);
  if (ui.play)
    return [
      el(
        'div',
        { class: 'g-explain' },
        el('h2', {}, 'เปิดเครื่องครั้งแรก'),
        captionList(text.firstStart.captions),
      ),
      playButtons(),
    ];
  if (state.power)
    return [
      intro(
        'เครื่องทำงานปกติ',
        'ภาพนี้จำลองว่าทุกชิ้นเข้ากันได้ จอมีภาพ เห็น RAM สองแผง เห็น SSD และพัดลม CPU หมุน ขั้นต่อไปของเครื่องจริงคือติดตั้งระบบปฏิบัติการ',
      ),
      nextBox('ถ้าเปิดแล้วไม่เป็นแบบนี้ล่ะ ลองหาสาเหตุเอง', 'ไปส่วนที่ 3: หาสาเหตุ', () => go('fix')),
      button('ดูตอนเปิดเครื่องอีกครั้ง', firstStart),
      list,
    ];
  return [
    item
      ? el('div', { class: 'g-explain' }, el('h2', {}, item.name), el('p', {}, item.text))
      : intro('ตรวจก่อนเสียบปลั๊ก', 'เครื่องนี้ประกอบครบแล้วแต่ยังไม่ได้เสียบปลั๊ก ตรวจหกข้อให้ครบก่อนเปิด'),
    note(),
    following
      ? nextBox(
          ui.checked.size ? `ตรวจแล้ว ${ui.checked.size} จาก ${items.length} ข้อ` : 'กล้องจะพาไปดูทีละจุด',
          `ตรวจ: ${following.name}`,
          () => lookBefore(following),
        )
      : nextBox('ครบแล้ว กับเครื่องจริงให้ครูตรวจอีกครั้งก่อนเสียบปลั๊ก', 'เสียบปลั๊กและเปิดเครื่อง', firstStart),
    list,
  ];
}

/* ---------- ส่วนที่ 3: หาสาเหตุ ---------- */

// phase: seen = เห็นอาการ, open = ปิดไฟและเปิดฝาแล้ว, fixed = แก้แล้วรอลอง, works = หายแล้ว
function openSymptom(id) {
  stop();
  const symptom = symptoms.find((one) => one.id === id);
  const round = ui.turn[id] ?? 0;
  const fault = symptom.faults[round % symptom.faults.length];
  ui.turn[id] = round + 1;
  ui.fix = { symptom, fault, phase: 'seen', looked: new Set(), look: null };
  Object.assign(ui, { note: null, tag: null });
  world.goTo('monitor');
  set({ ...complete(), ...faults[fault].break, glass: 'on', cord: true }, true);
  switchOn('seen');
}

// กดปุ่มเปิดเครื่อง ถ้าร้อนเกินไปเครื่องจะดับเอง
function switchOn(phase) {
  ui.fix.phase = phase;
  const hot = outcome({ ...state, cord: true, power: true }).overheats;
  const todo = [[0.6, { power: true }, 0]];
  if (hot) todo.push([6.5, { power: false }, 0]);
  play(todo, () => {
    ui.fix.died = hot;
    ui.tag = null;
  });
  render();
  panel.scrollTop = 0;
}

function unplug() {
  stop();
  change({ power: false, cord: false, glass: 'off' });
  Object.assign(ui, { note: null, tag: null });
  ui.fix.phase = 'open';
  world.goTo('all');
  render();
  panel.scrollTop = 0;
}

function lookAt(id) {
  const { fix } = ui;
  if (state.cord) {
    ui.note = {
      title: 'ยังตรวจข้างในไม่ได้',
      say: 'ปิดเครื่อง ปิดสวิตช์หลัง PSU และถอดปลั๊กก่อน แล้วค่อยเปิดฝา',
    };
  } else {
    ui.note = null;
    fix.look = id;
    fix.looked.add(id);
    ui.tag = id === 'ramSlots' ? 'ram' : id === 'ssdType' ? 'ssd' : id === 'mount' ? 'cooler' : id;
    world.lift = !!checks[id].lift;
    world.aside = !!checks[id].aside;
    change({});
    world.goTo(checks[id].view);
  }
  render();
  panel.scrollTop = 0;
}

function mend() {
  const { fix } = ui;
  fix.phase = 'fixed';
  change(repair(fix.fault));
  render();
  panel.scrollTop = 0;
}

function tryAgain() {
  world.lift = world.aside = false;
  ui.tag = null;
  ui.fix.look = null;
  world.goTo('monitor');
  change({ glass: 'on', cord: true });
  switchOn('works');
}

function fixScreen() {
  const { fix } = ui;
  const pick = (current) =>
    group(
      current ? 'อาการอื่น' : 'เลือกอาการ',
      symptoms
        .filter(({ id }) => id !== current)
        .map(({ id }) =>
          choice(text.symptoms[id].name, current ? '' : text.symptoms[id].story, () => openSymptom(id)),
        ),
    );
  if (!fix)
    return [
      intro('เครื่องเปิดไม่ปกติ ต้องดูตรงไหน', 'เลือกอาการแล้วลองหาสาเหตุเอง อาการเดียวกันอาจมาจากคนละจุด'),
      nextBox('ถ้าไม่รู้จะเริ่มตรงไหน เริ่มจากข้อนี้', text.symptoms.silent.name, () => openSymptom('silent')),
      pick(null),
    ];

  const { symptom, fault, phase, looked, look } = fix;
  const { name, story } = text.symptoms[symptom.id];
  const { found, fix: action, why } = text.faults[fault];
  const { at } = faults[fault];
  const hit = look === at;

  if (phase === 'works') {
    const more = symptom.faults.length > ui.turn[symptom.id];
    const following = symptoms[symptoms.indexOf(symptom) + 1];
    return [
      ui.play
        ? intro('ลองเปิดเครื่องอีกครั้ง', 'ดูที่จอและแถบสถานะ')
        : el(
            'div',
            { class: 'g-explain' },
            el('h2', {}, 'หายแล้ว'),
            el('p', {}, `สาเหตุคือ${found}`),
            el('p', {}, why),
          ),
      ui.play
        ? null
        : more
          ? nextBox('อาการเดียวกันนี้ยังเกิดจากจุดอื่นได้อีก', 'ลองอาการเดิม สาเหตุใหม่', () => openSymptom(symptom.id))
          : following
            ? nextBox('ไปอาการต่อไปได้เลย', text.symptoms[following.id].name, () => openSymptom(following.id))
            : nextBox('ลองครบทุกอาการแล้ว', 'กลับบทเรียน', goBack),
      pick(symptom.id),
    ];
  }

  const rest = symptom.checks.find((id) => !looked.has(id));
  let next = null;
  if (phase === 'fixed') next = nextBox('แก้แล้ว ปิดฝาแล้วลองดูว่าหายไหม', 'เสียบปลั๊กและเปิดเครื่อง', tryAgain);
  else if (phase === 'open' && hit) next = nextBox('เจอแล้ว แก้ตรงนี้ได้เลย', action, mend);
  else if (phase === 'open' && rest)
    next = nextBox(look ? 'จุดนี้ปกติ ไปดูจุดต่อไป' : 'เริ่มจากจุดที่ดูง่ายก่อน', `ตรวจ: ${text.checks[rest].name}`, () =>
      lookAt(rest),
    );
  else if (phase === 'open')
    next = nextBox('กลับไปที่จุดที่เจอปัญหา', `ตรวจ: ${text.checks[at].name}`, () => lookAt(at));
  else if (!ui.play) next = nextBox('ก่อนเปิดฝาทุกครั้ง ต้องตัดไฟก่อน', 'ปิดเครื่องและถอดปลั๊ก', unplug);

  const good = look && !hit;
  return [
    intro(name, story),
    note(),
    look &&
      phase === 'open' &&
      el(
        'p',
        { class: 'g-note', 'data-good': good, 'data-bad': hit },
        el('b', {}, text.checks[look].name),
        [text.checks[look].prep, hit ? found : text.checks[look].good].filter(Boolean).join(' '),
      ),
    next,
    phase !== 'fixed' &&
      group(
        'จุดที่ควรตรวจ',
        symptom.checks.map((id, i) =>
          choice(text.checks[id].name, '', () => lookAt(id), {
            number: !looked.has(id) ? i + 1 : id === at ? '!' : '✓',
            done: looked.has(id) && id !== at,
            bad: looked.has(id) && id === at,
            current: id === look,
          }),
        ),
      ),
    phase === 'seen' && !ui.play && button('กดเปิดเครื่องดูอีกครั้ง', () => replay()),
    button('เลือกอาการอื่น', () => go('fix')),
  ];
}
function replay() {
  change({ power: false });
  switchOn('seen');
}

/* ---------- วาดหน้าจอ ---------- */

function render() {
  const focused = panel.contains(document.activeElement) && document.activeElement.dataset.key;
  const screens = { home: homeScreen, build: buildScreen, start: startScreen, fix: fixScreen };
  panel.replaceChildren(...screens[ui.mode]().filter(Boolean));
  if (focused) panel.querySelector(`[data-key="${CSS.escape(focused)}"]`)?.focus();

  byId('g-hint').hidden = byId('g-view').hidden = false;
  if (byId('g-hint').textContent !== hint()) byId('g-hint').textContent = hint();
  byId('g-steps').hidden = ui.mode === 'home';
  byId('g-steps').replaceChildren(
    ...text.steps.map((step, i) =>
      el(
        'button',
        { type: 'button', 'aria-current': ui.mode === step.id && 'step', onclick: () => go(step.id) },
        `${i + 1}  ${step.name}`,
      ),
    ),
  );
  drawSafety();
  drawStatus();
  byId('g-spots').replaceChildren(...(ui.tag ? [el('p', {}, el('span', {}, text.labels[ui.tag]))] : []));
  world.highlight(ui.tag);
}

function hint() {
  const { mode, play: now, fix } = ui;
  if (mode === 'home') return 'นี่คือเครื่องที่เราจะประกอบ';
  if (mode === 'build') {
    if (now) return `กำลังดู: ${text.build[build[now.step].id].name}`;
    return ui.done === build.length ? 'ประกอบครบแล้ว' : `ประกอบแล้ว ${ui.done} จาก ${build.length} ขั้น`;
  }
  if (mode === 'start') {
    if (state.power) return 'เครื่องเปิดอยู่';
    const item = text.beforePower.find(({ id }) => id === ui.check);
    return item ? `กำลังตรวจ: ${item.name}` : now ? 'กำลังเปิดเครื่อง' : 'ยังไม่ได้เสียบปลั๊ก';
  }
  if (!fix) return innerWidth > 900 ? 'เลือกอาการทางขวา' : 'เลือกอาการข้างล่าง';
  if (fix.look && !state.cord) return `กำลังตรวจ: ${text.checks[fix.look].name}`;
  return fix.phase === 'works' && !now ? 'เครื่องกลับมาปกติ' : text.symptoms[fix.symptom.id].name;
}

function drawSafety() {
  const box = byId('g-safe');
  box.hidden = ui.mode === 'home' || (ui.mode === 'fix' && !ui.fix);
  box.textContent = state.cord ? text.safety.on : ui.mode === 'fix' ? text.safety.off : text.safety.build;
}

// แถบสถานะของเครื่อง: [ชื่อ, ค่า, ปกติหรือไม่]
function readings() {
  const o = outcome(state);
  const died = ui.fix?.died && !state.power && ui.fix.phase === 'seen';
  const machine = o.running ? 'เปิดอยู่' : died ? 'ดับเอง' : state.power ? 'กดแล้วเงียบ' : 'ปิดอยู่';
  const known = (value, good) => (o.picture ? [value, good] : ['ยังไม่รู้', null]);
  return [
    ['เครื่อง', machine, o.running ? true : died || state.power ? false : null],
    ['จอภาพ', o.picture ? 'มีภาพ' : 'ไม่มีภาพ', o.picture ? true : state.power ? false : null],
    ['RAM ที่เห็น', ...known(`${o.ram} จาก 2`, o.ram === 2)],
    ['SSD M.2', ...known(o.ssd ? 'พบ' : 'ไม่พบ', o.ssd)],
    ['พัดลม CPU', o.running ? (o.fanTurns ? 'หมุน' : 'ไม่หมุน') : 'หยุด', o.running ? o.fanTurns : null],
    ['ไฟเตือนบนบอร์ด', o.light ? `ติดที่ ${o.light}` : 'ไม่ติด', o.light ? false : null],
  ];
}
function drawStatus() {
  const box = byId('g-demo');
  const show = (ui.mode === 'start' && state.cord) || (ui.mode === 'fix' && ui.fix && state.cord);
  const flip = box.hidden === !!show;
  box.hidden = !show;
  if (show)
    box.replaceChildren(
      el(
        'div',
        { class: 'k-gauge' },
        ...readings().map(([name, value, good]) =>
          el(
            'div',
            {},
            el('span', {}, name),
            el('b', { 'data-hit': String(good === true), 'data-bad': String(good === false) }, value),
          ),
        ),
      ),
    );
  if (flip) fitView();
}

function homeScreen() {
  return [
    intro(
      'ประกอบคอมพิวเตอร์ทั้งเครื่อง',
      'นำทุกชิ้นในบทนี้มาใส่ตามลำดับ เปิดเครื่องครั้งแรก แล้วลองหาสาเหตุเมื่อเครื่องไม่ปกติ ใช้แค่การกดปุ่ม ไม่มีอะไรเสียหาย',
    ),
    nextBox('เริ่มจากเมนบอร์ดบนโต๊ะ', 'เริ่มส่วนที่ 1: ประกอบ', () => go('build')),
    el('p', { class: 'g-note' }, el('b', {}, text.kitNote.title), text.kitNote.say),
    el('h3', {}, 'มีทั้งหมด 3 ส่วน กดข้ามไปส่วนไหนก็ได้'),
    el(
      'div',
      { class: 'g-list' },
      ...text.steps.map((step, i) => choice(step.name, step.about, () => go(step.id), { number: i + 1 })),
    ),
    kitList(),
  ];
}

/* ---------- เครื่องมือรอบโมเดล ---------- */

// แถบสถานะทับมุมซ้ายล่างบนจอกว้าง จึงเลื่อนภาพไม่ให้บังกัน
function fitView(w = world.canvas.clientWidth, h = world.canvas.clientHeight) {
  const { camera } = world.camera;
  const covered = !byId('g-demo').hidden && innerWidth > 900;
  camera.zoom = covered ? 0.86 : 1;
  if (covered) camera.setViewOffset(w, h, -w * 0.09, 10, w, h);
  else camera.clearViewOffset();
  camera.updateProjectionMatrix();
  world.dirty = true;
}

// ป้ายชี้ชิ้นที่กำลังพูดถึง
function drawTag() {
  const node = byId('g-spots').firstChild;
  if (!node) return;
  const p = world.point(ui.tag).project(world.camera.camera);
  const x = ((p.x + 1) / 2) * world.canvas.clientWidth;
  const y = ((1 - p.y) / 2) * world.canvas.clientHeight;
  node.hidden = Math.abs(p.x) > 1 || Math.abs(p.y) > 1 || p.z > 1;
  node.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
}

// ใช้คีย์บอร์ดหมุนและซูมโมเดล
function buildKeyboardControl() {
  world.canvas.addEventListener('keydown', (event) => {
    const { camera, controls } = world.camera;
    const view = camera.position.clone().sub(controls.target);
    const turn = { ArrowLeft: -0.14, ArrowRight: 0.14 }[event.key];
    const tilt = { ArrowUp: 0.1, ArrowDown: -0.1 }[event.key];
    const zoom = { '+': 0.88, '=': 0.88, '-': 1.14 }[event.key];
    if (turn) view.applyAxisAngle(camera.up, turn);
    else if (tilt) view.y += view.length() * tilt;
    else if (zoom) view.multiplyScalar(zoom);
    else return;
    event.preventDefault();
    Object.assign(world.camera, { move: null, userMoved: true });
    camera.position.copy(controls.target).add(view);
    world.dirty = true;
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
  const views = [
    ['', 'ตามขั้นตอน'],
    ['home', 'ทั้งโต๊ะ'],
    ['all', 'ด้านกระจก'],
    ['back', 'ด้านหลังถาด'],
    ['rear', 'หลังเคส'],
  ];
  const speeds = [
    [0.5, 'ช้า'],
    [1, 'ปกติ'],
    [2, 'เร็ว'],
  ];
  const fill = () => {
    const calm = el('input', { type: 'checkbox', onchange: () => (world.reduced = calm.checked) });
    calm.checked = world.reduced;
    byId('g-settings').replaceChildren(
      select('มุมมอง', views, '', (id) => id && world.goTo(id)),
      select('ความเร็วภาพ', speeds, world.speed, (value) => (world.speed = Number(value))),
      el('label', {}, 'ลดการเคลื่อนไหว', calm),
      button('เริ่มใหม่ทั้งหมด', () => {
        byId('g-settings').hidePopover();
        Object.assign(ui, { done: 0, turn: {} });
        world.speed = 1;
        go('home');
      }),
    );
  };
  fill();
  byId('g-settings').addEventListener('beforetoggle', (event) => event.newState === 'open' && fill());
}

/* ---------- ตัวช่วย ---------- */

// กล่อง "ทำอะไรต่อ" มีปุ่มหลักปุ่มเดียว
const nextBox = (say, label, onclick) =>
  el(
    'div',
    { class: 'g-next' },
    el('p', {}, el('strong', {}, 'ทำอะไรต่อ'), say),
    el('button', { type: 'button', 'data-key': 'next', onclick }, label),
  );
const intro = (title, about) => el('div', { class: 'g-intro' }, el('h2', {}, title), el('p', {}, about));
const note = () =>
  ui.note && el('p', { class: 'g-note', role: 'status' }, el('b', {}, ui.note.title), ui.note.say);
const group = (title, items) =>
  el('section', { class: 'g-list', 'aria-label': title }, el('h3', {}, title), ...items);

const button = (label, onclick) =>
  el('button', { type: 'button', class: 'g-btn', 'data-key': label, onclick }, label);

const choice = (title, about, onclick, { number, current, done, bad } = {}) =>
  el(
    'button',
    {
      type: 'button',
      class: 'g-choice',
      'data-key': title,
      'aria-current': current && 'true',
      'data-done': done,
      'data-bad': bad,
      onclick,
    },
    number && el('i', {}, String(number)),
    el('span', {}, el('b', {}, title), about && el('small', {}, about)),
  );

// กล่องพับ จำไว้ว่าเปิดอยู่หรือไม่
function more(key, title, content) {
  const node = el(
    'details',
    { class: 'g-more', open: !!ui.open[key] },
    el('summary', { 'data-key': key }, title),
    el('div', {}, ...content()),
  );
  node.ontoggle = () => {
    if (node.isConnected) ui.open[key] = node.open;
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

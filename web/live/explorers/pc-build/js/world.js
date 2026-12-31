// ฉากสามมิติของการประกอบทั้งเครื่อง รับสถานะจาก pc.js แล้วเลื่อนชิ้นส่วนไปให้ตรง
// หน่วยเป็นมิลลิเมตร แกน x คือซ้ายขวา y คือสูง z คือไปทางหน้าเคส
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { AssetLoader } from '../../nzxt-case/js/AssetLoader.js';
import { CameraController } from '../../nzxt-case/js/CameraController.js';
import { LightingController } from '../../nzxt-case/js/LightingController.js';
import { moveOf } from '../../nzxt-case/js/Panels.js';
import { PerformanceManager } from '../../nzxt-case/js/PerformanceManager.js';
import { quintic } from '../../nzxt-case/js/motion.js';
import { drawScreen } from './screen.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// โมเดลเมนบอร์ดนอนราบ มุมหลังอยู่ที่จุดศูนย์ เมื่ออยู่ในเคสจะตั้งขึ้นและหันหน้าไปทางกระจกซ้าย
const IN_CASE = {
  at: V(72.4, 192.5, -207),
  turn: new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(V(0, 0, 1), V(-1, 0, 0), V(0, -1, 0)),
  ),
};
const ON_DESK = { at: V(-520, 22, 200), turn: new THREE.Quaternion() };
const inCase = (x, y, z) => V(72.4 - y, 192.5 - z, x - 207);

// ชิ้นที่ใส่แบบเลื่อนตรง: nodes = ชื่อในโมเดล, way = มาจากทางไหน, time = วินาที
const PARTS = {
  cpu: { nodes: ['cpu'], way: V(0, 90, 0), time: 1.5 },
  ramA: { nodes: ['ram_a'], way: V(0, 80, 0), time: 1.1 },
  ramB: { nodes: ['ram_b'], way: V(0, 80, 0), time: 1.1 },
  ssd: { nodes: ['ssd'], way: V(-70, 45, 0), time: 1.3 },
  cooler: { nodes: ['cooler_frame'], way: V(0, 150, 0), time: 2 },
  psu: { nodes: ['psu'], way: V(300, 0, 0), time: 1.9 },
  hdd: { nodes: ['hdd'], way: V(300, 0, 0), time: 1.7 },
  card: { nodes: ['gpu'], way: V(-300, 0, 0), time: 1.9 },
};
// สาย: tip = ปลายที่เสียบ, pull = ดึงออกไปทางไหน
const CABLES = {
  atx: { nodes: ['context_cable_atx'], tip: inCase(191.9, 14, -127), pull: V(-30, 0, 0) },
  eps: { nodes: ['context_cable_cpu'], tip: inCase(47.9, 14, -224), pull: V(-30, 0, 0) },
  sataPower: { nodes: ['context_cable_sata_power'], tip: V(76, 20, 117), pull: V(26, 0, 0) },
  sataData: { nodes: ['context_cable_sata_data'], tip: inCase(132, 12, -7), pull: V(-24, 0, 0) },
  powerSw: { nodes: ['context_route_f_panel'], tip: inCase(185, 10, -6.6), pull: V(-26, 0, 0) },
  frontPorts: {
    nodes: ['context_route_usb_a', 'context_route_usb_c', 'context_route_audio'],
    tip: inCase(109, 12, -6),
    pull: V(-24, 0, 0),
  },
};
// สายหน้าเคสที่ม้วนเก็บอยู่ ซ่อนเมื่อเดินสายแล้ว
const SPARE = { powerSw: ['lead_f_panel'], frontPorts: ['lead_usb_a', 'lead_usb_c', 'lead_audio'] };
const CASE_ROTORS = ['side_rotor_01', 'side_rotor_02', 'side_rotor_03', 'bottom_rotor', 'rear_rotor'];
const COOLER_ROTORS = ['fan_in_rotor', 'fan_out_rotor'];
const CARD_ROTORS = ['gpu_fan_01_rotor', 'gpu_fan_02_rotor', 'gpu_fan_03_rotor'];
const SLOTS = ['expansion_slot_01', 'expansion_slot_02']; // การ์ดกว้างสองช่อง

// มุมกล้อง: at = จุดที่มอง, r = รัศมีของสิ่งที่ต้องเห็น, from = มองมาจากทิศไหน
const FAR = ['home', 'monitor', 'back', 'rear', 'rearPower'];
const VIEWS = {
  home: { at: [-345, 205, 20], r: 475, from: [-0.12, 0.42, 1] },
  bench: { at: [-420, 85, 80], r: 175, from: [-0.45, 0.75, 1] },
  socket: { at: [-408, 40, 40], r: 95, from: [-0.35, 0.9, 1] },
  benchFan: { at: [-385, 80, 0], r: 150, from: [0.75, 0.75, -1] },
  drive: { at: [60, 90, 20], r: 170, from: [1, 0.45, 0.5] },
  ram: { at: [-349, 52, 48], r: 100, from: [1, 0.5, 0.3] },
  ssd: { at: [-440, 35, 108], r: 85, from: [-0.3, 0.8, 1] },
  move: { at: [-190, 220, 40], r: 400, from: [-0.9, 0.42, 1] },
  back: { at: [60, 230, -10], r: 320, from: [1, 0.28, 0.42] },
  card: { at: [-60, 250, -50], r: 250, from: [-1, 0.25, 0.45] },
  monitor: { at: [-345, 205, 20], r: 475, from: [-0.12, 0.42, 1] },
  all: { at: [-40, 235, 0], r: 300, from: [-1, 0.25, 0.75] },
  inside: { at: [-10, 290, -60], r: 215, from: [-1, 0.12, 0.35] },
  atx: { at: [50, 305, -15], r: 85, from: [-1, 0.15, 0.5] },
  eps: { at: [45, 405, -150], r: 80, from: [-1, 0.2, 0.35] },
  powerSw: { at: [55, 205, -30], r: 70, from: [-1, 0.45, 0.4] },
  ramIn: { at: [40, 350, -35], r: 105, from: [-0.75, 0.2, 1] },
  ssdIn: { at: [60, 283, -130], r: 85, from: [-1, -0.12, 0.4] },
  coolerIn: { at: [-60, 355, -95], r: 170, from: [-0.55, 0.15, 1] },
  base: { at: [-130, 345, -90], r: 135, from: [-0.3, 0.15, 1] },
  cpuFan: { at: [40, 415, -50], r: 62, from: [-0.9, -0.02, 0.9] },
  rear: { at: [0, 320, -215], r: 190, from: [-0.5, 0.2, -1] },
  rearPower: { at: [0, 75, -215], r: 130, from: [-0.45, 0.3, -1] },
  floor: { at: [0, 130, 20], r: 170, from: [-1, 0.6, 0.35] },
};

// สลักที่ปลายสล็อต RAM ของแต่ละแผง เลขหลังชื่อคือทิศที่ง้างออก
const HOOKS = {
  ramA: [
    ['dimma1_latch_top__pivot', -1],
    ['dimma1_latch_bottom__pivot', 1],
  ],
  ramB: [
    ['dimmb1_latch_top__pivot', -1],
    ['dimmb1_latch_bottom__pivot', 1],
  ],
};
const HOOK_OPEN = (26 * Math.PI) / 180;

// ค่าที่เลื่อนจากเลขหนึ่งไปอีกเลขด้วยความเร็วคงที่ แล้วทำให้นุ่มตอนใช้
class Slide {
  constructor(value, time) {
    Object.assign(this, { value, target: value, time });
  }
  get done() {
    return this.value === this.target;
  }
  step(dt) {
    if (this.done) return false;
    const reach = dt / this.time;
    const left = this.target - this.value;
    this.value = Math.abs(left) <= reach ? this.target : this.value + Math.sign(left) * reach;
    return true;
  }
  get eased() {
    return quintic(this.value);
  }
}

export class World extends EventTarget {
  constructor(canvas) {
    super();
    this.canvas = canvas;
    this.loader = new AssetLoader({
      assetBase: '..',
      metadataBase: '.',
      dracoPath: '../nzxt-case/vendor/three/addons/libs/draco/gltf/',
    });
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.scene = new THREE.Scene();
    this.lighting = new LightingController(this.renderer, this.scene);
    this.lighting.set('clean_engineering');
    this.scene.background.set('#dbe7fb');
    this.perf = new PerformanceManager(this.renderer);
    this.camera = new CameraController(canvas, { presets: {} });
    this.camera.controls.addEventListener('change', () => (this.dirty = true));
    this.nodes = new Map();
    this.rest = new Map();
    this.spin = 0; // 0 ถึง 1 ความเร็วพัดลมที่เห็นในภาพ
    this.angle = 0;
    this.dirty = true;
    this.paused = false;
    this.reduced = false;
    this.lift = false; // ยกชุดระบายความร้อนออกมาดูใต้ฐาน
    this.aside = false; // ถอดการ์ดจอออกมาก่อน เพราะบังแผง SSD
    this.speed = 1;
  }

  async init() {
    const small = PerformanceManager.initialLevel() === 'low';
    const level = small ? 'low' : 'balanced';
    const files = [
      `nzxt-case/models/case_web_${level}.glb`,
      `msi-motherboard/models/board_web_${level}.glb`,
      'pc-build/models/parts.glb',
      'pc-build/models/devices.glb',
      'pc-build/models/desk.glb',
    ];
    const loaded = files.map(() => 0);
    const models = await Promise.all(
      files.map((file, i) =>
        this.loader.model(file, (share) => {
          loaded[i] = share;
          const total = loaded.reduce((sum, value) => sum + value, 0) / files.length;
          this.dispatchEvent(new CustomEvent('progress', { detail: total }));
        }),
      ),
    );
    this.#arrange(models);
    this.#merge();
    this.#buildExtras();
    this.scene.updateMatrixWorld(true);
    this.#prepareCables();
    this.#prepareGlow();
    this.#makeSlides();
    new ResizeObserver(() => this.resize()).observe(this.canvas.parentElement);
    this.resize();
    this.goTo('home', 0);
    await this.renderer.compileAsync(this.scene, this.camera.camera);
    this.last = performance.now();
    this.renderer.setAnimationLoop((now) => this.#tick(now));
  }

  /* ---------- จัดฉาก ---------- */

  #arrange(models) {
    const [caseModel, boardModel] = models;
    for (const model of models)
      for (const [name, node] of model.byName) if (!this.nodes.has(name)) this.nodes.set(name, node);
    // ภาพขยายที่มากับสองโมเดลนี้ไม่ใช้ในหน้านี้
    for (const [name, node] of this.nodes)
      if (/^(edu_|lead_(side|bottom|rear))/.test(name)) node.removeFromParent();

    this.case = new THREE.Group();
    this.board = new THREE.Group();
    caseModel.scene.scale.setScalar(1000);
    boardModel.scene.scale.setScalar(1000);
    this.case.add(caseModel.scene, this.node('case_frame'));
    // แกนของชุดระบายความร้อนอยู่กลาง CPU
    const cooler = this.node('cooler_frame');
    cooler.rotation.y = Math.PI / 2;
    cooler.position.set(111.7, 9.6, -160.8);
    this.board.add(boardModel.scene, cooler);

    // โมเดลจากหน้าอื่น วางในกลุ่มใหม่ที่มีจุดหมุนตรงปลายที่เสียบ
    const place = (name, parent, at, inner, shift = V(0, 0, 0)) => {
      const group = new THREE.Group();
      group.position.copy(at);
      inner.position.copy(shift);
      parent.add(group.add(inner));
      this.nodes.set(name, group);
      return group;
    };
    // หมุน CPU ให้มุมสามเหลี่ยมสีทองตรงกับมุมที่มีเครื่องหมายบนซ็อกเก็ตของบอร์ดนี้
    this.node('cpu_frame').rotation.y = -Math.PI / 2;
    place('cpu', this.board, V(111.7, 5.2, -160.8), this.node('cpu_frame'));
    const stick = this.node('ram_frame');
    const pair = stick.clone();
    for (const [name, x, inner] of [
      ['ram_a', 166.4, stick],
      ['ram_b', 175.6, pair],
    ]) {
      inner.rotation.y = Math.PI / 2;
      place(name, this.board, V(x, 1.9, -152.3), inner, V(-13, 0, -9));
    }
    place('ssd', this.board, V(116.9, 3.3, -91.6), this.node('ssd_frame')).rotation.y = Math.PI;
    place('gpu', this.case, inCase(0, 5, -72.65), this.node('gpu_frame')).quaternion.copy(IN_CASE.turn);
    place('psu', this.case, V(0, 61, -209.5), this.node('psu_frame')).rotation.x = Math.PI;
    place('hdd', this.case, V(-4, 16.4, 91), this.node('hdd_frame'));

    // จอภาพและอุปกรณ์บนโต๊ะ
    this.monitor = new THREE.Group().add(this.node('monitor_frame'));
    this.monitor.position.set(-480, 0, -30);
    this.monitor.rotation.y = 0.16;
    this.desk = new THREE.Group();
    for (const [name, x, y, z, turn] of [
      ['keyboard_frame', -480, 0, 200, 0],
      ['mouse_frame', -225, 0, 200, Math.PI],
      ['mic_frame', -810, 0, 40, 0.4],
      ['headset_frame', -800, 48, 230, 0.5],
    ]) {
      const node = this.node(name);
      node.position.set(x, y, z);
      node.rotation.set(name === 'headset_frame' ? -Math.PI / 2 : 0, 0, 0);
      node.rotateOnWorldAxis(V(0, 1, 0), turn);
      this.desk.add(node);
    }
    this.scene.add(this.monitor, this.desk);
    this.scene.add(this.case, this.board);

    for (const [name, node] of this.nodes)
      this.rest.set(name, { at: node.position.clone(), turn: node.quaternion.clone() });
    this.scene.traverse((node) => {
      if (!node.isMesh) return;
      const { material } = node;
      const clear = material.transparent || material.transmission > 0;
      if (material.transmission > 0) {
        material.transmission = 0;
        material.transparent = true;
        material.opacity = Math.min(material.opacity, 0.16);
      }
      if (clear) material.depthWrite = false;
      node.castShadow = !clear;
      node.receiveShadow = !clear;
    });
  }

  // รวมชิ้นที่ขยับไปด้วยกันและใช้สีเดียวกันเป็นก้อนเดียว เครื่องช้าจะได้วาดทัน
  #merge() {
    const roots = [this.case, this.board, this.monitor, this.desk];
    const movers = new Set(roots);
    const add = (...names) => names.forEach((name) => movers.add(this.node(name)));
    for (const { nodes } of [...Object.values(PARTS), ...Object.values(CABLES)]) add(...nodes);
    add(...Object.values(SPARE).flat(), 'socket_lever__pivot', 'm2_screw', 'mount_splitter');
    add(...Object.values(HOOKS).flatMap((pair) => pair.map(([name]) => name)));
    add('context_standoff_M1', 'context_standoff_M3', 'context_ties', ...SLOTS);
    add('glass_left__pivot', 'panel_right__pivot');
    add(...[...CASE_ROTORS, ...COOLER_ROTORS, ...CARD_ROTORS].map((name) => `${name}__pivot`));

    this.scene.updateMatrixWorld(true);
    const led = new THREE.Box3().setFromObject(this.node('ez_debug_led'));
    this.ledAt = this.board.worldToLocal(led.getCenter(V(0, 0, 0))).add(V(0, 0.8, 0));
    const groups = new Map();
    for (const root of roots)
      root.traverse((mesh) => {
        if (!mesh.isMesh) return;
        let mover = mesh.parent;
        while (!movers.has(mover)) mover = mover.parent;
        const at = mover.matrixWorld.clone().invert().multiply(mesh.matrixWorld);
        if (at.determinant() < 0) return; // ชิ้นที่กลับด้านรวมแล้วผิวจะพลิก
        const { attributes, index } = mesh.geometry;
        const kind = Object.keys(attributes)
          .sort()
          .map((name) => {
            const { itemSize, normalized, array } = attributes[name];
            return [name, itemSize, normalized, array.constructor.name].join();
          });
        const key = [mover.uuid, mesh.material.uuid, !!index, ...kind].join('|');
        if (!groups.has(key)) groups.set(key, { mover, like: mesh, items: [] });
        groups.get(key).items.push([mesh, at]);
      });
    for (const { mover, like, items } of groups.values()) {
      if (items.length < 2) continue;
      const geometry = mergeGeometries(items.map(([mesh, at]) => mesh.geometry.clone().applyMatrix4(at)));
      const whole = new THREE.Mesh(geometry, like.material);
      whole.castShadow = like.castShadow;
      whole.receiveShadow = like.receiveShadow;
      mover.add(whole);
      for (const [mesh] of items) {
        if (mesh.children.length) mesh.geometry = NOTHING;
        else mesh.removeFromParent();
      }
    }
  }

  #buildExtras() {
    const mesh = (geometry, color, more = {}) => {
      const node = new THREE.Mesh(
        geometry,
        new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...more }),
      );
      node.castShadow = node.receiveShadow = true;
      return node;
    };
    const box = (w, h, d, color, more) => mesh(new THREE.BoxGeometry(w, h, d), color, more);
    const tube = (points, radius, color = 0x17191b) =>
      mesh(
        new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3(points, false, 'centripetal'),
          points.length * 14,
          radius,
          8,
        ),
        color,
      );

    // แผ่นรองบอร์ดบนโต๊ะ
    this.mat = box(250, 14, 290, 0xc9b38c);
    this.mat.position.copy(ON_DESK.at).add(V(100, -13, -118));
    this.scene.add(this.mat);

    // ซิลิโคนกลาง CPU และฟิล์มใต้ฐานชุดระบายความร้อน
    this.paste = mesh(new THREE.SphereGeometry(3.4, 20, 10).scale(1, 0.35, 1), 0xb9bec2);
    this.paste.position.set(111.7, 9.7, -160.8);
    this.film = box(36, 0.5, 36, 0x3f8cff, { transparent: true, opacity: 0.75, side: THREE.DoubleSide });
    this.film.position.set(0, -0.4, 0);
    this.film.add(box(12, 0.5, 9, 0xd43a2f));
    this.film.children[0].position.set(0, -0.2, 21);
    this.board.add(this.paste);
    this.node('cooler_frame').add(this.film);

    // ไฟเตือนบนเมนบอร์ด และแสงแดงบอกว่าร้อน
    this.warning = mesh(new THREE.BoxGeometry(2, 1.2, 9), 0xff3b1f, {
      emissive: 0xff2a10,
      emissiveIntensity: 3,
    });
    this.warning.position.copy(this.ledAt);
    this.board.add(this.warning);
    this.hot = new THREE.PointLight(0xff3010, 0, 260, 1);
    this.hot.position.set(111, 60, -100);
    this.board.add(this.hot);

    // สายไฟการ์ดจอ: ออกจาก PSU ขึ้นหลังถาด แล้วลอดช่องกลางมาที่การ์ด
    this.cardPower = new THREE.Group();
    for (let i = 0; i < 6; i++) {
      const [a, b] = [(i % 3) * 3.1 - 3.1, Math.floor(i / 3) * 3.1];
      const path = [
        V(48 + a, 62 + b, -70),
        V(60 + a, 62 + b, -45),
        V(92, 80 + a, -28 + b),
        V(94, 180, 10 + a),
        V(92, 285 + b, 40 + a),
        V(60, 298 + b, 40 + a),
        V(0, 298 + b, 30 + a),
        V(-52, 294 + b, 10 + a),
        V(-84 - b, 280, -5 + a * 1.6),
        V(-66, 262 + b, -5 + a * 1.6),
      ];
      this.cardPower.add(tube(path, 1.35));
    }
    const plug = box(16, 10, 20, 0x101214);
    plug.position.set(-60, 263.5, -5.3);
    this.cardPower.add(plug);
    this.case.add(this.cardPower);

    // ภาพบนจอ สายจอ และสายไฟบ้าน
    this.screen = Object.assign(document.createElement('canvas'), { width: 920, height: 512 });
    this.picture = new THREE.CanvasTexture(this.screen);
    this.picture.colorSpace = THREE.SRGBColorSpace;
    this.picture.anisotropy = 8;
    const image = new THREE.Mesh(
      new THREE.PlaneGeometry(543.8, 302.6),
      new THREE.MeshBasicMaterial({ map: this.picture, toneMapped: false }),
    );
    image.position.set(0, 260.9, -0.8);
    this.monitor.add(image);
    this.monitor.updateMatrixWorld(true);
    const socket = this.monitor.localToWorld(V(-75, 172, -42)); // ช่อง HDMI ด้านหลังจอ

    const video = (x, y, wide, high) => {
      const group = new THREE.Group();
      const head = box(wide, high, 34, 0x101214);
      head.position.set(x, y, -232);
      const path = [
        V(x, y, -245),
        V(x, y - 8, -290),
        V(x - 90, y - 130, -330),
        V(-260, 60, -250),
        V(socket.x + 60, 50, socket.z - 50),
        V(socket.x, socket.y - 60, socket.z - 4),
        V(socket.x, socket.y, socket.z),
      ];
      group.add(head, tube(path, 3.2));
      this.scene.add(group);
      return group;
    };
    const port = inCase(-2, 3.4, -223);
    this.video = { card: video(41.4, 262.6, 20, 10), board: video(port.x, port.y, 10, 20) };
    this.cord = new THREE.Group();
    const head = box(28, 22, 44, 0x101214);
    head.position.set(51, 60, -236);
    this.cord.add(head, tube([V(51, 60, -255), V(49, 40, -310), V(20, 6, -390), V(-300, 6, -520)], 4));
    this.scene.add(this.cord);
  }

  // จำตำแหน่งจุดของสายไว้ จะได้ดึงเฉพาะปลายออกจากขั้ว
  #prepareCables() {
    this.bends = {};
    for (const [key, { nodes, tip }] of Object.entries(CABLES)) {
      this.bends[key] = [];
      for (const name of nodes)
        this.node(name).traverse((mesh) => {
          if (!mesh.isMesh) return;
          const attribute = mesh.geometry.attributes.position.clone();
          mesh.geometry = mesh.geometry.clone().setAttribute('position', attribute);
          mesh.frustumCulled = false;
          const base = Float32Array.from({ length: attribute.count * 3 }, (_, i) =>
            attribute.getComponent(Math.floor(i / 3), i % 3),
          );
          const local = mesh.worldToLocal(tip.clone());
          const weight = Float32Array.from({ length: attribute.count }, (_, i) => {
            const far = V(base[i * 3], base[i * 3 + 1], base[i * 3 + 2]).distanceTo(local);
            return 1 - quintic((far - 24) / 60);
          });
          this.bends[key].push({ attribute, base, weight, last: 0 });
        });
    }
  }

  // แยกสีของสายแต่ละเส้นออกจากกัน จะได้เน้นทีละเส้นได้
  #prepareGlow() {
    const own = (nodes) => {
      const materials = [];
      for (const node of nodes)
        node.traverse((mesh) => {
          if (!mesh.isMesh) return;
          mesh.material = mesh.material.clone();
          mesh.material.emissive.set('#2460ed');
          mesh.material.emissiveIntensity = 0;
          materials.push(mesh.material);
        });
      return materials;
    };
    this.glow = {
      cardPower: own([this.cardPower]),
      video: own([this.video.card, this.video.board]),
      cord: own([this.cord]),
      ties: own([this.node('context_ties')]),
      cpuFan: own([this.node('mount_splitter')]),
    };
    for (const [key, { nodes }] of Object.entries(CABLES))
      this.glow[key] = own(nodes.map((name) => this.node(name)));
    for (const [key, pair] of Object.entries(HOOKS))
      this.glow[key] = own(pair.map(([name]) => this.node(name)));
    // สาย SATA สองเส้นพูดถึงพร้อมกัน
    this.glow.sataPower.push(...this.glow.sataData);
    delete this.glow.sataData;
  }

  #makeSlides() {
    this.slides = {
      lever: new Slide(0, 0.8),
      latch: new Slide(1, 0.6), // SSD: 1 = เอียงอยู่ 0 = กดลงและยึดแล้ว
      board: new Slide(0, 3),
      posts: new Slide(1, 0.8),
      glass: new Slide(0, 1.5),
      panel: new Slide(0, 1.5),
      slots: new Slide(0, 0.9),
      cardPower: new Slide(1, 1),
      lift: new Slide(0, 2),
      heat: new Slide(0, 4),
    };
    for (const [key, { time }] of Object.entries(PARTS)) this.slides[key] = new Slide(1, time);
    for (const key of Object.keys(CABLES)) {
      this.slides[key] = new Slide(1, 1.5);
      this.slides[`${key}Tip`] = new Slide(0, 0.6);
    }
    for (const key of Object.keys(HOOKS)) {
      this.slides[`${key}Tip`] = new Slide(0, 0.6);
      this.slides[`${key}Hook`] = new Slide(0, 0.5);
    }
    this.slides.fanTip = new Slide(1, 0.8);
  }

  /* ---------- สถานะของเครื่อง ---------- */

  // now = true คือให้ถึงที่ทันที
  show(state, result, now = false) {
    const { slides } = this;
    this.state = state;
    this.result = result;
    const to = (key, value) => (slides[key].target = value);
    to('lever', state.lever ? 1 : 0);
    for (const key of Object.keys(PARTS)) to(key, state[key] === 'out' ? 1 : 0);
    to('latch', state.ssd === 'in' ? 0 : 1);
    for (const key of Object.keys(HOOKS)) {
      to(`${key}Tip`, state[key] === 'in' ? 0 : 1);
      this.#aimHook(key);
    }
    for (const key of Object.keys(CABLES)) {
      to(key, state[key] === 'out' ? 1 : 0);
      // สายใหม่มาถึงขั้วก่อน แล้วค่อยเสียบเข้าไป
      to(`${key}Tip`, state[key] === 'in' && slides[key].value < 0.05 ? 0 : 1);
    }
    to('board', state.board === 'case' ? 1 : 0);
    to('posts', state.posts ? 0 : 1);
    to('glass', state.glass === 'off' ? 1 : 0);
    to('panel', state.panel === 'off' ? 1 : 0);
    to('slots', state.slots === 'off' ? 1 : 0);
    to('card', state.card === 'out' || this.aside ? 1 : 0);
    to('cardPower', state.cardPower === 'out' || this.aside ? 1 : 0);
    to('fanTip', state.cpuFan === 'in' ? 0 : 1);
    to('lift', this.lift ? 1 : 0);
    to('heat', result.overheats ? 1 : 0);
    if (now || this.reduced) this.finish();
    drawScreen(this.screen, state, result);
    this.picture.needsUpdate = true;
    this.dirty = this.moved = true;
  }

  // สายและสลักที่กำลังพูดถึงเรืองสีฟ้า จะได้มองเห็นบนพื้นสีดำ
  highlight(key) {
    for (const [name, materials] of Object.entries(this.glow))
      for (const material of materials)
        material.emissiveIntensity = name === key || (key === 'hooks' && HOOKS[name]) ? 0.85 : 0;
    this.dirty = true;
  }

  // สลักง้างรอตอนยังไม่แน่น และพับปิดเมื่อแผงเกือบลงสุด
  #aimHook(key) {
    const { state, slides } = this;
    const open =
      state[key] === 'in' ? slides[`${key}Tip`].value > 0.4 : state[key] === 'loose' || state.hooks;
    slides[`${key}Hook`].target = open ? 1 : 0;
  }

  finish() {
    for (const slide of Object.values(this.slides)) slide.value = slide.target;
    for (const key of Object.keys(HOOKS)) {
      this.#aimHook(key);
      this.slides[`${key}Hook`].value = this.slides[`${key}Hook`].target;
    }
    for (const key of Object.keys(CABLES))
      this.slides[`${key}Tip`].value = this.slides[`${key}Tip`].target = this.state[key] === 'in' ? 0 : 1;
    this.dirty = this.moved = true;
  }

  get moving() {
    return Object.entries(this.slides).some(([key, slide]) => key !== 'heat' && !slide.done);
  }

  node(name) {
    const node = this.nodes.get(name);
    if (!node) throw new Error(`ไม่มีชิ้น ${name} ในโมเดล`);
    return node;
  }

  #shift(name, x, y, z) {
    const { at } = this.rest.get(name);
    this.node(name).position.set(at.x + x, at.y + y, at.z + z);
  }

  #turn(name, x, y, z) {
    this.node(name)
      .quaternion.copy(this.rest.get(name).turn)
      .multiply(TURN.setFromEuler(EULER.set(x, y, z)));
  }

  #pose() {
    const { slides, state } = this;
    // เมนบอร์ด: ยกขึ้น ตั้งขึ้น แล้วเลื่อนเข้าเคสจากด้านกระจก
    const first = quintic(slides.board.value / 0.62);
    const second = quintic((slides.board.value - 0.62) / 0.38);
    const waiting = V(-250, 0, 0).add(IN_CASE.at);
    this.board.position.lerpVectors(ON_DESK.at, waiting, first).lerp(IN_CASE.at, second);
    this.board.position.y += 70 * Math.sin(Math.PI * first);
    this.board.quaternion.slerpQuaternions(ON_DESK.turn, IN_CASE.turn, first);
    this.mat.visible = slides.board.value < 1;

    this.#turn('socket_lever__pivot', 0, 0, (-92 * Math.PI * slides.lever.eased) / 180);
    for (const [key, { nodes, way }] of Object.entries(PARTS)) {
      const out = slides[key].eased;
      for (const name of nodes) {
        const lift = key === 'cooler' ? 230 * quintic(slides.lift.value * 1.6) : 0;
        if (this.rest.has(name)) this.#shift(name, way.x * out, way.y * out + lift, way.z * out);
        this.node(name).visible = slides[key].value < 1;
      }
    }
    // ยกออกมาแล้วหันฐานมาทางผู้ดู
    const cooler = this.node('cooler_frame');
    cooler.quaternion.setFromAxisAngle(OUT, (Math.PI / 2) * quintic((slides.lift.value - 0.5) * 2));
    cooler.quaternion.multiply(this.rest.get('cooler_frame').turn);
    // RAM ที่ไม่แน่นยกขึ้นข้างเดียว
    for (const [key, name] of [
      ['ramA', 'ram_a'],
      ['ramB', 'ram_b'],
    ]) {
      const loose = slides[`${key}Tip`].eased;
      this.#turn(name, 0.075 * loose, 0, 0);
      this.node(name).position.y += 6 * loose;
    }
    for (const [key, pair] of Object.entries(HOOKS))
      for (const [name, side] of pair) this.#turn(name, side * HOOK_OPEN * slides[`${key}Hook`].eased, 0, 0);
    this.#turn('ssd', 0, 0, 0.32 * slides.latch.eased);
    const screw = slides.latch.eased;
    this.#shift('m2_screw', 0, 18 * screw, 0);
    this.node('m2_screw').visible = screw < 0.98;

    this.paste.visible = state.paste && slides.cooler.value > 0.02;
    this.film.visible = state.film;
    const fan = slides.fanTip.eased;
    this.#shift('mount_splitter', 0, 16 * fan, 0);

    for (const name of ['context_standoff_M1', 'context_standoff_M3']) {
      this.#shift(name, -60 * slides.posts.eased, 0, 0);
      this.node(name).visible = slides.posts.value < 1;
    }
    for (const [key, name] of [
      ['glass', 'glass_left'],
      ['panel', 'panel_right'],
    ]) {
      const share = slides[key].value;
      const { at, tip } = moveOf(name, share);
      this.#shift(`${name}__pivot`, ...at);
      this.#turn(`${name}__pivot`, 0, 0, ((name === 'glass_left' ? 1 : -1) * tip * Math.PI) / 180);
      this.node(name).visible = share < 1;
    }
    for (const name of SLOTS) {
      this.#shift(name, 0, 0, -70 * slides.slots.eased);
      this.node(name).visible = slides.slots.value < 1;
    }

    for (const [key, { nodes, pull }] of Object.entries(CABLES)) {
      const out = slides[key];
      const tip = slides[`${key}Tip`].eased;
      for (const name of nodes) {
        this.#shift(name, 46 * out.eased, 0, 0);
        this.node(name).visible = out.value < 1;
      }
      for (const name of SPARE[key] ?? []) this.node(name).visible = out.value === 1;
      if (out.value < 1) this.bends[key].forEach((bend) => bendCable(bend, pull, tip));
    }
    this.cardPower.position.x = 40 * slides.cardPower.eased;
    this.cardPower.visible = slides.cardPower.value < 1;
    this.node('context_ties').visible = state.ties;
    this.monitor.visible = state.video !== null && FAR.includes(this.view);
    this.desk.visible = state.desk && FAR.includes(this.view);
    const far = FAR.includes(this.view);
    this.video.card.visible = far && state.video === 'card';
    this.video.board.visible = far && state.video === 'board';
    this.cord.visible = far && state.cord;
    this.warning.visible = !!this.result.light;
    this.hot.intensity = 900 * slides.heat.value;
  }

  /* ---------- กล้อง ---------- */

  goTo(name, time = 1.2) {
    const { at, r, from } = VIEWS[name];
    this.view = name;
    this.moved = true; // จอภาพซ่อนเมื่อดูใกล้ เพราะบังเคส
    // จอแนวตั้งต้องถอยออกอีก ไม่งั้นไมโครโฟนกับเคสหลุดขอบ
    const wide = name === 'home' || name === 'monitor' ? 1.27 : 1;
    const side = (2 * r * (this.camera.camera.aspect < 1.1 ? wide : 1)) / Math.sqrt(3);
    const box = new THREE.Box3().setFromCenterAndSize(V(...at), V(side, side, side));
    this.camera.focus(box, this.reduced ? 0 : time, 1, from);
    this.camera.userMoved = false;
    this.dirty = true;
  }

  // จุดกลางของชิ้น ใช้วางป้ายชื่อ
  point(key) {
    if (key === 'board') return this.board.localToWorld(V(100, 8, -30));
    if (key === 'video') return this.video[this.state.video ?? 'card'].children[0].position.clone();
    if (key === 'cord') return this.cord.children[0].position.clone();
    if (key === 'monitor') return this.monitor.localToWorld(V(0, 420, 0));
    if (key === 'cardPower') return V(-62, 268, -5.3);
    if (key === 'cpuFan') return this.board.localToWorld(V(150.6, 14, -227.6));
    if (key === 'hooks') return this.node('dimmb1_latch_bottom__pivot').getWorldPosition(V(0, 0, 0));
    if (key === 'lever') return this.board.localToWorld(V(100, 4, -138));
    if (key === 'paste') return this.board.localToWorld(V(111.7, 9.7, -160.8));
    if (key === 'film') return this.node('cooler_frame').localToWorld(V(0, 0, 18));
    if (key === 'posts') return this.node('context_standoff_M3').getWorldPosition(V(0, 0, 0));
    if (key === 'slots') return V(-20, 252, -212);
    if (key === 'glass') return V(-105, 380, 100);
    if (key === 'panel') return V(105, 330, 60);
    if (key === 'ties') return V(96, 235, 10);
    if (key === 'floor') return V(0, 112, 0);
    if (key === 'mains') return V(51, 62, -216);
    if (key === 'desk') return V(-480, 30, 200);
    if (CABLES[key]) return CABLES[key].tip.clone();
    const names = key === 'ram' ? ['ram_a', 'ram_b'] : PARTS[key].nodes;
    const box = new THREE.Box3();
    for (const name of names) box.expandByObject(this.node(name));
    return box.getCenter(V(0, 0, 0));
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas.parentElement;
    if (!w || !h) return;
    this.renderer.setPixelRatio(this.perf.pixelRatio());
    this.renderer.setSize(w, h, false);
    this.camera.resize(w, h);
    this.onResize?.(w, h);
    if (this.view && !this.camera.userMoved) this.goTo(this.view, 0);
    this.dirty = true;
  }

  /* ---------- วาดภาพ ---------- */

  #tick(now) {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.onStep?.(dt * this.speed);
    if (!this.paused) this.#advance(dt * this.speed);
    if (this.camera.update(dt)) this.dirty = true;
    if (!this.dirty) return;
    if (this.moved) {
      this.#pose();
      this.scene.updateMatrixWorld(true);
      this.renderer.shadowMap.needsUpdate = true;
      this.moved = false;
    }
    this.lighting.update(0, false);
    this.renderer.render(this.scene, this.camera.camera);
    this.dirty = false;
    this.onFrame?.();
  }

  #advance(dt) {
    let moved = false;
    for (const slide of Object.values(this.slides)) moved = slide.step(dt) || moved;
    // สายถึงขั้วแล้วจึงดันหัวเข้าไป
    for (const key of Object.keys(CABLES))
      if (this.state?.[key] === 'in' && this.slides[key].value < 0.05) this.slides[`${key}Tip`].target = 0;
    if (this.state) for (const key of Object.keys(HOOKS)) this.#aimHook(key);
    if (moved) this.dirty = this.moved = true;

    const goal = this.result?.running ? 1 : 0;
    if (this.spin !== goal) {
      const step = dt / 1.5;
      this.spin = Math.abs(goal - this.spin) < step ? goal : this.spin + Math.sign(goal - this.spin) * step;
    }
    if (!this.spin || this.reduced) return;
    this.angle += dt * 4.5 * this.spin;
    for (const name of CASE_ROTORS)
      this.#turn(`${name}__pivot`, 0, (name === 'rear_rotor' ? -1 : 1) * this.angle, 0);
    if (this.result.picture) for (const name of CARD_ROTORS) this.#turn(`${name}__pivot`, 0, 0, this.angle);
    if (this.state.cpuFan === 'in')
      for (const name of COOLER_ROTORS) this.#turn(`${name}__pivot`, 0, 0, this.angle);
    this.dirty = true;
  }
}

const OUT = V(0, 0, 1);
const NOTHING = new THREE.BufferGeometry();
const TURN = new THREE.Quaternion();
const EULER = new THREE.Euler();

// ดึงปลายสายออกจากขั้ว ส่วนที่อยู่ไกลปลายไม่ขยับ
function bendCable(bend, pull, amount) {
  if (bend.last === amount) return;
  bend.last = amount;
  const { attribute, base, weight } = bend;
  for (let i = 0; i < attribute.count; i++) {
    const k = weight[i] * amount;
    attribute.setXYZ(i, base[i * 3] + pull.x * k, base[i * 3 + 1] + pull.y * k, base[i * 3 + 2] + pull.z * k);
  }
  attribute.needsUpdate = true;
}

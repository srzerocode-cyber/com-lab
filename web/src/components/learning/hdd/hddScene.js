// ฉากสามมิติของฮาร์ดดิสก์ สร้างรูปทรงด้วยโค้ดเพื่อให้ขยับตามขั้นอ่านและเขียนได้
import * as THREE from 'three';
import { HDD_STEPS } from './hddText';

// ขนาด ตำแหน่ง และจุดชี้ของแต่ละชิ้น เรียงตาม HDD_PARTS
const ANCHORS = [
  [0, 0.11, -0.4],
  [-1.75, 0.175, 1],
  [-0.83, 0.05, -0.32],
  [0, 0.19, 0],
  [0, 0.12, 0],
  [0, 0.028, 0],
  [-0.4, 0.16, -0.14],
];

export function createHddScene(stage, { onPick, onMarker }) {
  const scene = new THREE.Scene();
  const root = new THREE.Group();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
  scene.add(root, new THREE.HemisphereLight(0xffffff, 0x8097b7, 2.3));
  const light = new THREE.DirectionalLight(0xffffff, 2.4);
  light.position.set(-4, 8, 6);
  scene.add(light);
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const canvas = renderer.domElement;
  stage.append(canvas);

  // ---------- สร้างชิ้นส่วน ----------
  const [lid, base, platter, motor, actuator, head, board] = Array.from({ length: 7 }, (_, index) => {
    const group = new THREE.Group();
    group.userData.part = index;
    root.add(group);
    return group;
  });
  const groups = [lid, base, platter, motor, actuator, head, board];
  const steel = 0xaabbd1,
    graphite = 0x273646,
    copper = 0xd69440;
  const cyan = 0x06a9cd,
    amber = 0xffad36;
  function mesh(parent, geometry, color, x, y, z, metalness = 0.24) {
    const item = new THREE.Mesh(
      geometry,
      new THREE.MeshStandardMaterial({ color, metalness, roughness: 0.48 }),
    );
    item.position.set(x, y, z);
    parent.add(item);
    return item;
  }
  function box(parent, color, x, y, z, w, h, d) {
    return mesh(parent, new THREE.BoxGeometry(w, h, d), color, x, y, z);
  }
  function cylinder(parent, color, x, y, z, r, h) {
    return mesh(parent, new THREE.CylinderGeometry(r, r, h, 48), color, x, y, z);
  }
  function ring(parent, color, r, width, y, angle = 0, arc = Math.PI * 2) {
    const item = mesh(
      parent,
      new THREE.RingGeometry(r - width / 2, r + width / 2, 64, 1, angle, arc),
      color,
      0,
      y,
      0,
    );
    item.rotation.x = -Math.PI / 2;
    return item;
  }

  box(base, graphite, 0, -0.2, 0, 3.65, 0.25, 5);
  for (const side of [-1, 1]) {
    box(base, graphite, side * 1.75, 0.025, 0, 0.15, 0.3, 5);
    box(base, graphite, 0, 0.025, side * 2.42, 3.4, 0.3, 0.15);
    for (const z of [-2.18, 2.18]) {
      cylinder(base, steel, side * 1.52, -0.035, z, 0.095, 0.09);
      cylinder(lid, graphite, side * 1.52, 0.09, z, 0.074, 0.026);
    }
  }
  box(lid, steel, 0, 0, 0, 3.65, 0.16, 5);
  box(lid, 0xe8edf4, 0, 0.092, -0.43, 2.82, 0.024, 2.44);
  for (let line = 0; line < 5; line++)
    box(lid, 0x94a5bc, -0.43, 0.108, -1.22 + line * 0.21, 1.46, 0.007, 0.032);
  for (let bar = 0; bar < 21; bar++)
    box(lid, graphite, -1.14 + bar * 0.055, 0.11, 0.3, bar % 3 === 0 ? 0.038 : 0.019, 0.008, 0.3);

  const diskX = -0.13,
    diskZ = -0.65,
    armX = 1.2,
    armZ = 1.26;
  const spinning = new THREE.Group();
  platter.add(spinning);
  cylinder(spinning, 0xbed1e5, 0, 0, 0, 1.53, 0.093);
  for (const radius of [0.6, 0.89, 1.17, 1.44]) ring(spinning, 0x8da7c3, radius, 0.014, 0.05);
  const track = ring(platter, cyan, 1.17, 0.035, 0.058);
  const sector = ring(spinning, amber, 1.17, 0.19, 0.062, -0.21, 0.42);
  const magneticCells = Array.from({ length: 5 }, (_, index) => {
    const angle = -0.15 + index * 0.075;
    return box(
      spinning,
      0x84511c,
      1.17 * Math.cos(angle),
      0.066,
      -1.17 * Math.sin(angle),
      0.065,
      0.017,
      0.044,
    );
  });
  cylinder(motor, graphite, 0, -0.16, 0, 0.49, 0.16);
  cylinder(motor, steel, 0, 0.034, 0, 0.35, 0.26);
  cylinder(motor, graphite, 0, 0.17, 0, 0.2, 0.033);
  for (let index = 0; index < 5; index++) {
    const angle = (index * Math.PI * 2) / 5;
    cylinder(motor, graphite, Math.cos(angle) * 0.265, 0.167, Math.sin(angle) * 0.265, 0.028, 0.022);
  }

  cylinder(actuator, graphite, 0, -0.12, 0, 0.41, 0.2);
  cylinder(actuator, steel, 0, 0.002, 0, 0.255, 0.23);
  const arm = new THREE.Group();
  actuator.add(arm);
  box(arm, steel, 0, 0.035, -0.65, 0.2, 0.075, 1.3);
  box(arm, graphite, 0, 0.032, 0.32, 0.33, 0.12, 0.48);
  box(arm, copper, 0, 0.1, 0.39, 0.42, 0.043, 0.27);
  box(arm, steel, 0, -0.008, -1.26, 0.108, 0.035, 0.25);
  box(head, 0xc54438, 0, 0, 0, 0.128, 0.055, 0.145);

  box(board, 0x07766c, 0, 0, 0, 3.3, 0.1, 1.56);
  box(board, graphite, -0.4, 0.1, -0.14, 0.62, 0.11, 0.58);
  box(board, graphite, 0.65, 0.082, 0.25, 0.4, 0.08, 0.29);
  for (let n = 0; n < 10; n++) {
    box(board, copper, -1.38 + n * 0.28, 0.057, -0.57, 0.12, 0.018, 0.15);
    box(board, steel, -1.44 + n * 0.132, 0.064, 0.48, 0.058, 0.025, 0.12);
  }
  for (const [x, width] of [
    [-0.83, 1.1],
    [0.42, 0.72],
  ]) {
    box(board, graphite, x, 0.004, 0.77, width, 0.2, 0.3);
    for (let i = 0; i < 6; i++)
      box(board, copper, x - width * 0.39 + i * width * 0.155, 0.023, 0.926, 0.037, 0.028, 0.027);
  }

  const signal = cylinder(root, cyan, 0, 0, 0, 0.072, 0.07);
  const targetArmAngle = 0.91;
  const armLength = 1.355;
  const headX = armX - Math.sin(targetArmAngle) * armLength;
  const headZ = armZ - Math.cos(targetArmAngle) * armLength;
  const sectorAngle = Math.atan2(diskZ - headZ, headX - diskX);
  // คำนวณวงแทร็กที่เน้นสีจากตำแหน่งหัวอ่าน
  const radius = Math.hypot(headX - diskX, headZ - diskZ);
  track.scale.set(radius / 1.17, radius / 1.17, 1);
  sector.scale.copy(track.scale);
  for (const cell of magneticCells) {
    cell.position.x *= radius / 1.17;
    cell.position.z *= radius / 1.17;
  }

  // ---------- สถานะที่กำลังแสดง ----------
  let view = { mode: 'explore', step: 0, selected: 2, expanded: false };
  let zoom = 1;
  let frame = 0;
  let drag = null;
  let platterAngle = 0;
  let armAngle = 0.12;
  let hitPoint = null; // จุดที่ผู้ใช้คลิกบนชิ้นส่วน
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function draw() {
    const { expanded } = view;
    arm.rotation.y = armAngle;
    spinning.rotation.y = platterAngle;
    head.position.set(
      actuator.position.x - Math.sin(armAngle) * armLength + (expanded ? -0.25 : 0),
      actuator.position.y + (expanded ? 0.76 : -0.028),
      actuator.position.z - Math.cos(armAngle) * armLength,
    );
    camera.position.set(
      0,
      0,
      (expanded ? 14.1 : 10.8) / Math.min(1, expanded ? camera.aspect / 1.3 : camera.aspect) / zoom,
    );
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    marker();
  }
  // บอกตำแหน่งชิ้นที่เลือกบนจอ เพื่อให้หน้าเว็บลากเส้นชี้
  function marker() {
    if (view.mode !== 'explore' || !stage.clientWidth) return onMarker(null);
    const point = hitPoint?.clone() ?? new THREE.Vector3(...ANCHORS[view.selected]);
    groups[view.selected].localToWorld(point).project(camera);
    if (Math.max(Math.abs(point.x), Math.abs(point.y), Math.abs(point.z)) > 1) return onMarker(null);
    return onMarker({
      x: ((point.x + 1) * stage.clientWidth) / 2,
      y: ((1 - point.y) * stage.clientHeight) / 2,
    });
  }

  // จัดตำแหน่งชิ้นส่วนตามโหมด แล้วเคลื่อนแขนและจานไปยังขั้นนั้น
  function show(next, animate = false) {
    cancelAnimationFrame(frame);
    if (next.selected !== view.selected && !next.fromModel) hitPoint = null;
    const modeChanged = next.mode !== view.mode || next.expanded !== view.expanded;
    view = next;
    if (modeChanged) resetAngle();
    const { mode, step, selected, expanded } = view;
    const exploring = mode === 'explore';
    const active = exploring ? [selected] : HDD_STEPS[mode][step].active;
    const showBoard = exploring ? selected === 6 : step === 0 || step === 4;

    lid.visible = exploring && (expanded || selected === 0);
    lid.position.set(expanded ? -2.9 : 0, expanded ? 1.45 : 0.37, expanded ? -0.9 : 0);
    base.position.y = expanded ? -0.72 : 0;
    platter.position.set(expanded ? 0.22 : diskX, expanded ? 1.21 : 0.105, diskZ);
    motor.position.set(expanded ? -0.68 : diskX, expanded ? 0.25 : 0.105, expanded ? 0.19 : diskZ);
    actuator.position.set(expanded ? 1.88 : armX, expanded ? 0.43 : 0.203, expanded ? 1.66 : armZ);
    board.position.set(
      0,
      expanded ? -0.98 : showBoard ? 0.06 : -0.38,
      expanded ? 2.46 : showBoard ? 2.69 : 1.5,
    );
    track.visible = !exploring;
    sector.visible = !exploring;
    for (const cell of magneticCells) cell.visible = !exploring && step >= 3;
    signal.visible = !exploring && showBoard;
    signal.position.set(-0.38, 0.24, board.position.z + 0.24);
    groups.forEach((group, index) =>
      group.traverse((child) => {
        const lit = (exploring || index !== 2) && active.includes(index);
        if (child.isMesh) child.material.emissive.set(lit ? 0x124a63 : 0);
      }),
    );

    const finalArm = !exploring && step >= 2 ? targetArmAngle : 0.12;
    const finalDisk = exploring || step === 0 ? 0 : step < 3 ? 0.7 : sectorAngle;
    const startArm = armAngle;
    const startDisk = platterAngle;
    const spin = !exploring && step === 1 ? Math.PI * 2 : 0;
    const pose = (progress) => {
      const eased = 1 - (1 - progress) ** 3;
      armAngle = THREE.MathUtils.lerp(startArm, finalArm, eased);
      platterAngle = progress === 1 ? finalDisk : THREE.MathUtils.lerp(startDisk, finalDisk + spin, eased);
      if (signal.visible)
        signal.position.z = board.position.z + (step === 0 ? 0.9 - 0.92 * eased : -0.02 + 0.92 * eased);
      // ลายแม่เหล็กเปลี่ยนเมื่อเขียนข้อมูลเสร็จ
      const written = mode === 'write' && step >= 3 && progress >= 0.8;
      const pattern = written ? [1, 0, 1, 1, 0] : [0, 1, 0, 0, 1];
      magneticCells.forEach((cell, index) => cell.material.color.set(pattern[index] ? 0xffeead : 0x84511c));
      draw();
    };
    if (!animate || reducedMotion.matches) return pose(1);
    const start = performance.now();
    const tick = (now) => {
      const progress = Math.min(1, Math.max(0, (now - start) / 850));
      pose(progress);
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return undefined;
  }

  // ---------- มุมมอง ----------
  function resetAngle() {
    root.rotation.set(0.81, -0.31, 0, 'YXZ');
    zoom = 1;
  }
  function magnify(factor) {
    zoom = THREE.MathUtils.clamp(zoom * factor, 0.72, 2.5);
    draw();
  }

  // ---------- ลากเพื่อหมุน คลิกเพื่อเลือกชิ้น ----------
  canvas.onpointerdown = (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    drag = {
      x: event.clientX,
      y: event.clientY,
      pitch: root.rotation.x,
      yaw: root.rotation.y,
      moved: false,
    };
    canvas.setPointerCapture(event.pointerId);
  };
  canvas.onpointermove = (event) => {
    if (!drag || !event.isPrimary) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (Math.hypot(dx, dy) > 4) drag.moved = true;
    if (!drag.moved) return;
    root.rotation.set(drag.pitch + dy * 0.011, drag.yaw + dx * 0.011, 0, 'YXZ');
    draw();
  };
  canvas.onpointerup = (event) => {
    if (!drag || !event.isPrimary) return;
    const clicked = !drag.moved && view.mode === 'explore';
    drag = null;
    if (!clicked) return;
    const area = canvas.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(
      new THREE.Vector2(
        (2 * (event.clientX - area.left)) / area.width - 1,
        1 - (2 * (event.clientY - area.top)) / area.height,
      ),
      camera,
    );
    const hit = ray
      .intersectObjects(
        groups.filter((group) => group.visible),
        true,
      )
      .find((item) => item.object.visible);
    let object = hit?.object;
    while (object && object.userData.part === undefined) object = object.parent;
    if (!object) return;
    const index = object.userData.part;
    hitPoint = groups[index].worldToLocal(hit.point.clone());
    onPick(index);
  };
  canvas.onpointercancel = () => {
    drag = null;
  };
  canvas.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      magnify(event.deltaY < 0 ? 1.1 : 1 / 1.1);
    },
    { passive: false },
  );
  const observer = new ResizeObserver(() => {
    const { clientWidth: w, clientHeight: h } = stage;
    if (!w || !h) return;
    camera.aspect = w / h;
    renderer.setSize(w, h);
    draw();
  });
  observer.observe(stage);
  resetAngle();

  return {
    show,
    magnify,
    resetView() {
      resetAngle();
      draw();
    },
    dispose() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      root.traverse((child) => {
        child.geometry?.dispose();
        child.material?.dispose();
      });
      renderer.dispose();
      canvas.remove();
    },
  };
}

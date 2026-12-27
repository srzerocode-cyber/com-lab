// ฉากสามมิติ ใช้ร่วมกันทั้งหน้าสำรวจและหน้าฝึกประกอบ
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// ชื่อชิ้นส่วนใน .glb ต้องตรงกับ part_ref ในฐานข้อมูล
const cleanName = (name) => THREE.PropertyBinding.sanitizeNodeName(name);

export function createModelScene(host, { url, parts, onPick, onReady, onError }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  host.append(renderer.domElement);

  const scene = new THREE.Scene();
  const environment = new THREE.PMREMGenerator(renderer);
  scene.environment = environment.fromScene(new RoomEnvironment(), 0.04).texture;
  const camera = new THREE.PerspectiveCamera(40, 1, 0.01, 100);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.enablePan = false;

  const pieces = new Map(); // รหัสชิ้นส่วน -> { node, home, away, center2d }
  let root = null;
  let spread = 0; // 0 = รวมชิ้นส่วน, 1 = แยกเต็มที่
  let installed = null; // ใช้ในหน้าฝึก: ชุดรหัสที่ประกอบแล้ว
  let selected = null;
  let alive = true;
  let frame = 0;

  // ---------- โหลดโมเดล ----------
  new GLTFLoader().load(
    url,
    (gltf) => {
      if (!alive) return;
      root = gltf.scene;
      const box = new THREE.Box3().setFromObject(root);
      const size = box.getSize(new THREE.Vector3()).length() || 1;
      const center = box.getCenter(new THREE.Vector3());
      // ย่อหรือขยายให้พอดีกล้อง ไม่ว่าต้นฉบับใช้หน่วยใด
      root.scale.multiplyScalar(2 / size);
      root.position.sub(center).multiplyScalar(2 / size);
      const holder = new THREE.Group();
      holder.add(root);
      scene.add(holder);
      holder.updateMatrixWorld(true);

      for (const part of parts) {
        let node = null;
        root.traverse((child) => {
          if (!node && (child.name === cleanName(part.part_ref) || child.userData.name === part.part_ref))
            node = child;
        });
        if (!node) continue;
        const outward = new THREE.Box3().setFromObject(node).getCenter(new THREE.Vector3());
        if (outward.lengthSq() < 1e-6) outward.set(0, 1, 0);
        // ชิ้นที่อยู่ไกลหรือสูงกว่าถูกดันออกไปไกลกว่า จะได้ไม่บังกัน
        const center2d = outward.clone().setY(0);
        const below = [...pieces.values()].filter(
          (other) => other.center2d.distanceTo(center2d) < 0.15,
        ).length;
        const distance = outward.length();
        outward.y = Math.max(outward.y, 0.25) * 2.5; // แยกขึ้นด้านบนเสมอ ไม่จมใต้แผงวงจร
        const worldAway = outward.normalize().multiplyScalar(0.3 + distance * 1.2);
        worldAway.y += below * 0.45; // ชิ้นที่ซ้อนตำแหน่งเดียวกันแยกขึ้นเป็นชั้น
        const from = node.parent.worldToLocal(new THREE.Vector3());
        const away = node.parent.worldToLocal(worldAway.clone()).sub(from);
        node.traverse((child) => {
          child.userData.partId = part.id;
          // แยกวัสดุของแต่ละชิ้น เพื่อเน้นสีได้โดยไม่กระทบชิ้นอื่น
          if (child.isMesh) child.material = [child.material].flat().map((m) => m.clone());
          if (child.isMesh && child.material.length === 1) child.material = child.material[0];
        });
        pieces.set(part.id, { node, home: node.position.clone(), away, center2d });
      }
      resetView();
      onReady([...pieces.keys()]);
    },
    undefined,
    () => alive && onError(),
  );

  // ---------- กล้อง ----------
  function resetView() {
    // จอแคบถอยกล้องออก ให้เห็นชิ้นส่วนที่แยกออกด้านข้างครบ
    camera.position.set(2.1, 1.5, 2.6).multiplyScalar(Math.max(1, 1.3 / camera.aspect));
    controls.target.set(0, 0, 0);
    controls.minDistance = 0.8;
    controls.maxDistance = 9;
  }
  function zoom(factor) {
    const distance = camera.position.distanceTo(controls.target);
    const next = THREE.MathUtils.clamp(distance * factor, controls.minDistance, controls.maxDistance);
    camera.position.sub(controls.target).setLength(next).add(controls.target);
  }
  function rotate(angle) {
    camera.position
      .sub(controls.target)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), angle)
      .add(controls.target);
  }

  // ---------- เลือกชิ้นส่วนด้วยการคลิก (ลากเพื่อหมุนไม่นับเป็นคลิก) ----------
  const start = new THREE.Vector2();
  const pointer = new THREE.Vector2();
  const ray = new THREE.Raycaster();
  const down = (event) => start.set(event.clientX, event.clientY);
  const up = (event) => {
    if (!root || start.distanceTo(new THREE.Vector2(event.clientX, event.clientY)) > 6) return;
    const area = renderer.domElement.getBoundingClientRect();
    pointer.set(
      ((event.clientX - area.left) / area.width) * 2 - 1,
      -((event.clientY - area.top) / area.height) * 2 + 1,
    );
    ray.setFromCamera(pointer, camera);
    const hit = ray.intersectObject(root, true).find((item) => item.object.userData.partId);
    onPick?.(hit?.object.userData.partId ?? null);
  };
  renderer.domElement.addEventListener('pointerdown', down);
  renderer.domElement.addEventListener('pointerup', up);

  // ---------- วาดภาพต่อเนื่อง ----------
  const goal = new THREE.Vector3();
  function draw() {
    frame = requestAnimationFrame(draw);
    for (const [id, piece] of pieces) {
      const amount = installed ? (installed.has(id) ? 0 : 1) : spread;
      goal.copy(piece.home).addScaledVector(piece.away, amount);
      piece.node.position.lerp(goal, 0.14);
    }
    controls.update();
    renderer.render(scene, camera);
  }
  draw();

  const resize = new ResizeObserver(() => {
    const { clientWidth: w, clientHeight: h } = host;
    if (!w || !h) return;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  });
  resize.observe(host);

  // ---------- คำสั่งที่หน้าเว็บเรียก ----------
  return {
    zoom,
    rotate,
    resetView,
    setSpread(value) {
      spread = value;
    },
    setInstalled(ids) {
      installed = new Set(ids);
    },
    select(id) {
      selected = id;
      for (const [partId, { node }] of pieces) {
        node.traverse((child) => {
          if (!child.isMesh) return;
          for (const material of [child.material].flat()) {
            if (material.emissive) material.emissive.set(partId === selected ? '#124a63' : '#000000');
          }
        });
      }
    },
    dispose() {
      alive = false;
      cancelAnimationFrame(frame);
      resize.disconnect();
      controls.dispose();
      environment.dispose();
      scene.traverse((child) => {
        child.geometry?.dispose();
        [child.material].flat().forEach((material) => material?.dispose());
      });
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}

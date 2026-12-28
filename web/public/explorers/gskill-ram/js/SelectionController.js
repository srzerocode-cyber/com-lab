// Pointer picking with a click/drag distinction, for mouse and touch.
import * as THREE from 'three';
export class SelectionController {
  constructor(dom, camera, { pick, onSelect, onHover, grab, drag, drop }) {
    this.ray = new THREE.Raycaster(); this.dom = dom; this.camera = camera; let down = null;
    const at = e => { const r = dom.getBoundingClientRect(); this.ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), camera); return pick(this.ray); };
    // A bench part can be dragged. The capture listener runs before the orbit controls, so the camera stays still.
    let held = false, moved = false; const cast = e => { const r = dom.getBoundingClientRect(); this.ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), camera); return this.ray; };
    dom.parentElement.addEventListener('pointerdown', e => { if (e.target !== dom || !e.isPrimary || e.button) return; held = !!grab?.(cast(e)); moved = false; if (held) dom.setPointerCapture?.(e.pointerId); }, true);   // capture: a release outside the canvas must still end the drag
    dom.addEventListener('pointermove', e => { if (!held || !down || !e.isPrimary) return; if (!moved && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < (e.pointerType === 'touch' ? 12 : 5)) return; moved = true; drag(cast(e)); });
    const end = (e, ok) => { if (!held || !e.isPrimary) return; held = false; if (moved) { down = null; } drop(ok && moved ? cast(e) : null, moved, e); }; dom.addEventListener('pointerup', e => end(e, true)); dom.addEventListener('pointercancel', e => end(e, false));
    dom.addEventListener('pointerdown', e => { down = e.isPrimary ? [e.clientX, e.clientY, performance.now()] : null; });
    dom.addEventListener('pointerup', e => { if (!down || !e.isPrimary || e.button) return; const d = Math.hypot(e.clientX - down[0], e.clientY - down[1]); if (d < (e.pointerType === 'touch' ? 12 : 5)) onSelect(at(e)); down = null; });
    let raf = 0; dom.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' || e.buttons || raf) return; raf = requestAnimationFrame(() => { raf = 0; onHover(at(e), e); }); });
    dom.addEventListener('pointerleave', () => onHover(null));
  }
}

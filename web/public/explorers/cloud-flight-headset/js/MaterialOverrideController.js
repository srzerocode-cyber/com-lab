// Combines view mode, lesson, isolation, hiding and selection into one visibility state per mesh, and drives the light materials.
import * as THREE from 'three';
export const INNER = /^(driver_[lr]$|edu_(?!pickup|driver_axis))/, ACCESSORY = /^(wireless_dongle|usb_adapter|charge_cable|edu_dongle_board)$/;
const SHELL = /^(cup|plate|rgb_panel|cushion|baffle)_[lr]$/, any = (r, f) => r.path.some(f), KEEP = { wireless: /^(wireless_dongle|usb_adapter)$/, battery: /^$/ };
const BOARD = /^edu_(electronics|radio|codec|amp_[lr]|capture|charge_ctrl|distribution|lighting)$/;
export class MaterialOverrideController {
  constructor() { this.look = 'solid'; this.lesson = null; this.isolated = null; this.hidden = new Set(); this.selected = null; this.cut = false; this.plane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0); this.cutAt = 0; this.see = false; this.pattern = true; this.axes = { l: false, r: false }; this.pickup = null; this.boards = false; this.boomGone = false; this.rgb = true; this.led = 'off'; this.linked = false; }
  attach(batches) { this.batches = batches; this.apply(); this.setCut(this.cut); this.setLights(this); }
  belongs(rec, id, registry) { const c = registry.get(id); return !!c && (c.kind === 'assembly' || id === 'edu_electronics' ? rec.path.includes(id) && !(id === 'headset_root' && ACCESSORY.test(rec.component)) : rec.component === id); }
  overlay(id) { return id.startsWith('edu_pickup_') ? this.lesson === 'mic' && this.pattern && this.pickup === id.slice(11) : id.startsWith('edu_driver_axis_') ? this.lesson === 'lr' && this.axes[id.at(-1)] : null; }
  apply() {
    const reg = this.batches.registry, iso = this.isolated, sel = this.selected, L = this.lesson;
    this.batches.applyState(r => {
      const id = r.component ?? '', ov = this.overlay(id), inner = INNER.test(id), board = BOARD.test(id) || id === 'edu_battery' || id === 'edu_dongle_board';
      const gone = ov === false || ov === null && /^edu_(pickup|driver_axis)/.test(id) || this.boomGone && (id === 'boom_mic' || id === 'boom_led' || id === 'edu_pickup_boom') || L && ACCESSORY.test(id) && !KEEP[L]?.test(id)
        || board && !(this.boards || this.look === 'xray' || L === 'wireless' && this.linked && BOARD.test(id) || INNER.test(sel ?? '') && (sel === id || BOARD.test(sel) && BOARD.test(id)));
      let ghost = this.look === 'xray' ? !inner : this.look === 'transparent' ? SHELL.test(id) : this.see ? SHELL.test(id) || /^boom_(mic|led)$/.test(id) : false, visible = !gone && ![...this.hidden].some(h => this.belongs(r, h, reg));
      if (iso) { visible = this.belongs(r, iso, reg) && ov !== false; ghost = false; }
      return { visible, ghost: ghost && ov == null, selected: !!sel && !iso && sel !== 'headset_root' && this.belongs(r, sel, reg) };
    });
  }
  /** Panels, headset status light and boom light are three separate things. Boom colours are examples. */
  setLights({ rgb = this.rgb, led = this.led, linked = this.linked }) {
    Object.assign(this, { rgb, led, linked }); const M = n => this.batches?.batches.find(b => b.name === 'batch_' + n)?.material, k = (n, c, i) => { const m = M(n); if (!m) return; m.userData.i0 ??= m.emissiveIntensity; if (c) m.emissive.setRGB(...c); m.emissiveIntensity = i ?? m.userData.i0; };
    k('rgb_panel', null, rgb ? undefined : 0); k('hx_light', null, rgb ? undefined : 0); k('status_led', linked ? [.1, .5, 1] : [0, 0, 0], linked ? 2.4 : 0); k('boom_led', { active: [.1, .85, .2], muted: [1, .05, .03] }[led] ?? [0, 0, 0], ['active', 'muted'].includes(led) ? 2.2 : 0);
  }
  setCut(on) { this.cut = on; this.batches.setClipping(on ? [this.plane] : null); this.setCutAt(this.cutAt); }
  /** Front-to-back section plane in mm from the cup centres. Positive is nearer the face. */
  setCutAt(mm) { this.cutAt = mm; this.plane.constant = mm; }
}

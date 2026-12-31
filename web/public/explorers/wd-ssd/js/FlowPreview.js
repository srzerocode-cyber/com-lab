// Data between the host and the flash, and heat towards the air. The page draws the lines (shared/flow.js); this only says where they go and when. Direction only: no amount, speed or temperature is implied.
import * as THREE from 'three';
const DATA = ['anchor_pcie_host', 'anchor_m2_slot', 'anchor_edge', 'anchor_controller', 'anchor_nand_group'], HEAT = ['anchor_controller_heat', 'anchor_interface', 'anchor_heatsink', 'anchor_air'];
export class FlowPreview {
  constructor(where) { this.where = where; this.group = new THREE.Group(); this.work = 'idle'; this.heat = false; }
  set(work, heat) { this.work = work; this.heat = heat; }
  lines() { const at = ids => ids.map(a => this.where(a).clone()), out = []; if (this.work !== 'idle') out.push({ color: this.work === 'write' ? '#2563eb' : '#0a7872', points: at(this.work === 'write' ? DATA : [...DATA].reverse()) }); if (this.heat) out.push({ color: '#c2410c', points: at(HEAT) }); return out; }
}

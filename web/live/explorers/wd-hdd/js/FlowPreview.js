// Data between the head and the computer while a sample passes. The page draws the lines (shared/flow.js); this only says where they go and when. Direction only: no amount and no speed is implied.
import * as THREE from 'three';
const WAY = ['anchor_head', 'anchor_preamp', 'anchor_controller', 'anchor_buffer', 'anchor_drive_data'];
export class FlowPreview {
  constructor(where) { this.where = where; this.group = new THREE.Group(); this.work = null; }
  set(work) { this.work = work; }
  lines() { return this.work ? [{ color: this.work === 'write' ? '#7a3fb5' : '#0a7872', points: (this.work === 'write' ? [...WAY].reverse() : WAY).map(a => this.where(a).clone()) }] : []; }
}

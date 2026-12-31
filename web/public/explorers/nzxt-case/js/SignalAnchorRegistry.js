// Hand-off point for the later electrical simulation. Positions are read live, so they follow explosion, floating and drive movement.
import * as THREE from 'three';
export class SignalAnchorRegistry {
  constructor(anchors, paths, model) { this.models = [model]; this.anchors = new Map(anchors.anchors.map(a => [a.anchor_id, a])); this.paths = new Map(paths.paths.map(p => [p.path_id, p])); }
  /** The drive and the teaching host are separate files. */
  add(model) { if (!this.models.includes(model)) this.models.push(model); }
  node(id) { for (const m of this.models) { const o = m.byName.get(id); if (o) return o; } return null; }
  worldPosition(id, out = new THREE.Vector3()) { const o = this.node(id); return o ? o.getWorldPosition(out) : null; }
  /** Live polyline for one functional path (world millimetres). */
  pathPoints(pathId) { const p = this.paths.get(pathId); if (!p) return null; const src = this.node(p.source_anchor); return [this.worldPosition(p.source_anchor), ...p.control_points.map(c => src.localToWorld(new THREE.Vector3(c[0], c[2], -c[1]))), this.worldPosition(p.destination_anchor)]; }
  missing() { return [...this.anchors.keys()].filter(a => !this.node(a)); }
}

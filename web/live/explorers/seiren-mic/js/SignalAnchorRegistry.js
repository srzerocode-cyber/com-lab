// Hand-off point for the later electrical simulation. Positions are read live, so they follow explosion, floating and key travel.
import * as THREE from 'three';
export class SignalAnchorRegistry {
  constructor(anchors, paths, model) { this.model = model; this.anchors = new Map(anchors.anchors.map(a => [a.anchor_id, a])); this.paths = new Map(paths.paths.map(p => [p.path_id, p])); }
  worldPosition(id, out = new THREE.Vector3()) { const o = this.model.byName.get(id); return o ? o.getWorldPosition(out) : null; }
  /** Live polyline for one functional path (world millimetres). */
  pathPoints(pathId) { const p = this.paths.get(pathId); if (!p) return null; const src = this.model.byName.get(p.source_anchor); return [this.worldPosition(p.source_anchor), ...p.control_points.map(c => src.localToWorld(new THREE.Vector3(c[0], c[2], -c[1]))), this.worldPosition(p.destination_anchor)]; }
  missing() { return [...this.anchors.keys()].filter(a => !this.model.byName.has(a)); }
}

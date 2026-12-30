// Picks a model level, limits pixel density and records measured frame times (never estimates).
export class PerformanceManager {
  constructor(renderer) { this.renderer = renderer; this.samples = []; this.cap = matchMedia('(pointer: coarse)').matches ? 1.5 : 2; }
  static initialLevel() { const w = Math.min(innerWidth, screen.width), mem = navigator.deviceMemory ?? 8; return w < 720 || mem <= 3 ? 'low' : w < 1100 || mem <= 4 ? 'balanced' : 'high'; }
  pixelRatio() { return Math.min(devicePixelRatio, this.cap); }
  frame(ms) { this.samples.push(ms); if (this.samples.length > 600) this.samples.shift(); }
  reset() { this.samples.length = 0; }
  report() { const s = [...this.samples].sort((a, b) => a - b), q = p => s[Math.min(s.length - 1, Math.floor(s.length * p))]; const i = this.renderer.info; return { frames: s.length, median_ms: q(.5), p95_ms: q(.95), calls: i.render.calls, triangles: i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures, programs: i.programs?.length }; }
}

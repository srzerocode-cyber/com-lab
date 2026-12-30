// High-level presentation state. Motion channels (explosion, floating, mechanics, camera) stay independent.
const NEXT = {
  LOADING: ['ASSEMBLED_IDLE', 'ERROR'], ERROR: ['LOADING'],
  ASSEMBLED_IDLE: ['EXPLODED_IDLE', 'EXPLODING', 'COMPONENT_FOCUS', 'MECHANICAL_SIMULATION', 'PAUSED', 'RESETTING', 'LOADING'],
  EXPLODING: ['MECHANICAL_SIMULATION', 'EXPLODED_IDLE', 'REASSEMBLING', 'PAUSED', 'RESETTING', 'COMPONENT_FOCUS', 'LOADING'],
  EXPLODED_IDLE: ['ASSEMBLED_IDLE', 'REASSEMBLING', 'EXPLODING', 'COMPONENT_FOCUS', 'PAUSED', 'RESETTING', 'MECHANICAL_SIMULATION', 'LOADING'],
  REASSEMBLING: ['MECHANICAL_SIMULATION', 'ASSEMBLED_IDLE', 'EXPLODING', 'PAUSED', 'RESETTING', 'COMPONENT_FOCUS', 'EXPLODED_IDLE', 'LOADING'],
  COMPONENT_FOCUS: ['ASSEMBLED_IDLE', 'EXPLODING', 'EXPLODED_IDLE', 'REASSEMBLING', 'MECHANICAL_SIMULATION', 'PAUSED', 'RESETTING', 'LOADING'],
  MECHANICAL_SIMULATION: ['REASSEMBLING', 'ASSEMBLED_IDLE', 'EXPLODING', 'EXPLODED_IDLE', 'COMPONENT_FOCUS', 'PAUSED', 'RESETTING', 'LOADING'],
  PAUSED: ['ASSEMBLED_IDLE', 'EXPLODING', 'EXPLODED_IDLE', 'REASSEMBLING', 'COMPONENT_FOCUS', 'MECHANICAL_SIMULATION', 'RESETTING', 'LOADING'],
  RESETTING: ['ASSEMBLED_IDLE', 'LOADING'],
};
export class AnimationStateMachine {
  constructor() { this.state = 'LOADING'; this.listeners = new Set(); this.rejected = []; }
  can(s) { return NEXT[this.state]?.includes(s); }
  to(s) {
    if (s === this.state) return true;
    if (!this.can(s)) { this.rejected.push(`${this.state}>${s}`); return false; }
    const from = this.state; this.state = s; for (const f of this.listeners) f(s, from); return true;
  }
  on(f) { this.listeners.add(f); }
}

// Single source for component data and for resolving any scene node to exactly one component ID.
export class ComponentRegistry {
  constructor(components, keyLayout, instanceMap) {
    this.groups = components.groups; this.list = components.components;
    this.byId = new Map(this.list.map(c => [c.component_id, c]));
    this.keys = keyLayout.keys; this.keyById = new Map(this.keys.map(k => [k.key_id, k])); this.keyBySid = new Map(this.keys.map(k => [k.sid, k]));
    this.instanceMap = instanceMap.keys;
    this.nodeToComponent = new Map();
    for (const c of this.list) if (c.component_id.startsWith('key_')) for (const n of c.nodes) this.nodeToComponent.set(n, c.component_id);
    for (const [id, m] of Object.entries(this.instanceMap)) for (const [part, n] of Object.entries(m)) if (n && part !== 'stabilizer') this.nodeToComponent.set(n, id);
    for (const c of this.list) if (!c.component_id.startsWith('key_')) for (const n of c.nodes) if (!n.startsWith('cap_')) this.nodeToComponent.set(n, c.component_id);
  }
  get(id) { return this.byId.get(id); }
  /** Walks up the ancestry; the nearest registered node wins. */
  resolve(nodeNames) { for (const n of nodeNames) { const c = this.nodeToComponent.get(n); if (c) return c; } return null; }
  inGroup(g) { return this.list.filter(c => c.component_group === g); }
}

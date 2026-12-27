// Single source for component data and for resolving any scene node to exactly one component ID.
export class ComponentRegistry {
  constructor(components) {
    this.groups = components.groups; this.list = components.components; this.byId = new Map(this.list.map(c => [c.component_id, c]));
    this.nodeToComponent = new Map(); for (const c of this.list) for (const n of c.nodes) this.nodeToComponent.set(n, c.component_id);
  }
  get(id) { return this.byId.get(id); }
  /** Walks up the ancestry; the nearest registered node wins. */
  resolve(nodeNames) { for (const n of nodeNames) { const c = this.nodeToComponent.get(n); if (c) return c; } return null; }
  inGroup(g) { return this.list.filter(c => c.component_group === g); }
  inSection(id) { return this.byId.get(id)?.asset === 'cache_section.glb'; }
  inContext(id) { return this.byId.get(id)?.asset === 'context_am5.glb'; }
  isLogical(id) { return this.byId.get(id)?.kind === 'logical'; }
}

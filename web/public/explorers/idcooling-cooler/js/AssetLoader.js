// Loads metadata, localisation and GLB files. Knows nothing about the UI.
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

export class AssetLoader {
  constructor({ assetBase, metadataBase, dracoPath }) {
    this.assetBase = assetBase; this.metadataBase = metadataBase;
    this.draco = new DRACOLoader().setDecoderPath(dracoPath);
    this.gltf = new GLTFLoader().setDRACOLoader(this.draco);
  }
  async json(name) {
    const r = await fetch(`${this.metadataBase}/${name}.json`);
    if (!r.ok) throw new Error(`${name}.json: HTTP ${r.status}`);
    return r.json();
  }
  async metadata(names) { return Object.fromEntries(await Promise.all(names.map(async n => [n, await this.json(n)]))); }
  async model(file, onProgress = () => {}) {
    const g = await this.gltf.loadAsync(`${this.assetBase}/${file}`, e => e.total && onProgress(e.loaded / e.total));
    // Resolve glTF node names from the file itself; three.js renames split primitives.
    const names = new Map(), nodes = g.parser.json.nodes;
    g.scene.traverse(o => { const a = g.parser.associations.get(o); if (a?.nodes !== undefined) names.set(o, nodes[a.nodes].name); });
    const byName = new Map([...names].map(([o, n]) => [n, o]));
    return { scene: g.scene, names, byName, animations: g.animations };
  }
  dispose() { this.draco.dispose(); }
}

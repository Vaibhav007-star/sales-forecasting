import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const CAT_COLORS = {
  Furniture: 0xf59e0b,
  'Office Supplies': 0x22d3ee,
  Technology: 0x34d399,
};

export class DemandSurface3D {
  constructor(container, onHover) {
    this.container = container;
    this.onHover = onHover;
    this.pickables = [];
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();

    try {
      this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch (e) {
      container.innerHTML = '<div style="display:grid;place-items:center;height:100%;color:var(--text-muted)">WebGL unavailable.</div>';
      return;
    }

    const w = container.clientWidth || 480;
    const h = container.clientHeight || 340;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(45, w / h, 0.1, 200);
    this.camera.position.set(5.5, 4.2, 5.5);
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    container.prepend(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.scene.add(new THREE.AmbientLight(0xffffff, 0.85));
    const dir = new THREE.DirectionalLight(0xffffff, 0.7);
    dir.position.set(5, 10, 6);
    this.scene.add(dir);

    const grid = new THREE.GridHelper(7, 14, 0x334155, 0x1e293b);
    this.scene.add(grid);

    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.renderer.domElement.addEventListener('pointermove', (e) => {
      const rect = this.renderer.domElement.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObjects(this.pickables, false);
      if (hits.length > 0) this.onHover(hits[0].object.userData.label);
    });

    this.animate();
  }

  renderBars(items, activeCat = 'All') {
    if (!this.renderer) return;
    while (this.group.children.length > 0) {
      const o = this.group.children.pop();
      o.geometry?.dispose();
      o.material?.dispose();
    }
    this.pickables = [];

    const maxSales = Math.max(...items.map((x) => x.sales), 1);
    items.forEach((d) => {
      if (activeCat !== 'All' && d.category !== activeCat) return;
      const h = Math.max(0.08, (d.sales / maxSales) * 2.8);
      const catOffset = d.category === 'Furniture' ? -0.25 : d.category === 'Technology' ? 0.25 : 0;
      const x = (d.month - 6.5) * 0.48;
      const z = (d.year - 2016.5) * 1.1 + catOffset;

      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, h, 0.18),
        new THREE.MeshStandardMaterial({ color: CAT_COLORS[d.category] || 0x34d399, roughness: 0.35 })
      );
      mesh.position.set(x, h / 2, z);
      mesh.userData = { label: `${d.year}-${String(d.month).padStart(2, '0')} · ${d.category} · $${d.sales.toLocaleString()}` };
      this.group.add(mesh);
      this.pickables.push(mesh);
    });
  }

  animate() {
    if (!this.renderer) return;
    requestAnimationFrame(() => this.animate());
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }
}

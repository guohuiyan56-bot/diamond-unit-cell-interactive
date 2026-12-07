// Live 3D preview on the library home page: a single WebGL context, switching models by id.
// Same rendering rules as viewer.js: render polyhedra first when the model has polyhedron data, otherwise fall back to ball-and-stick;
// Non-cubic lattices are supported too (e.g. the hexagonal prism of hematite).
(function () {
  const host = document.getElementById('previewCanvas');

  function webglSupported() {
    try {
      const probe = document.createElement('canvas');
      return !!(probe.getContext('webgl2') || probe.getContext('webgl') || probe.getContext('experimental-webgl'));
    } catch (e) { return false; }
  }
  const supported = webglSupported();
  window.CrystalPreview = { supported: supported, load: function () {}, resize: function () {} };

  const fb = document.getElementById('previewFallback');
  if (!supported) { if (fb) fb.classList.add('show'); return; }

  const edge = 4;
  const stickRadius = 0.14;
  const stickMaterial = new THREE.MeshStandardMaterial({ color: '#9aa7ad', roughness: 0.68, metalness: 0.01 });

  // ---- Lattice mapping (cubic / arbitrary parallelepiped / hexagonal, same logic as viewer.js) ----
  let latticeCols = [[edge, 0, 0], [0, edge, 0], [0, 0, edge]];
  let cellCenter = [0.5, 0.5, 0.5];
  function latVec(v) {
    const v1 = latticeCols[0], v2 = latticeCols[1], v3 = latticeCols[2];
    return [v1[0] * v[0] + v2[0] * v[1] + v3[0] * v[2],
            v1[1] * v[0] + v2[1] * v[1] + v3[1] * v[2],
            v1[2] * v[0] + v2[2] * v[1] + v3[2] * v[2]];
  }
  function point(frac) {
    const w = latVec([frac[0] - cellCenter[0], frac[1] - cellCenter[1], frac[2] - cellCenter[2]]);
    return new THREE.Vector3(w[0], w[1], w[2]);
  }
  function corners() {
    const out = [];
    for (let x = 0; x <= 1; x++) for (let y = 0; y <= 1; y++) for (let z = 0; z <= 1; z++) out.push([x, y, z]);
    return out;
  }
  function cellCornersFracFor(shape) {
    if (shape === 'none') return [];   // No cell (e.g. a single C60 molecule): no cell edges drawn
    if (shape === 'hex') {
      const hexXZ = [[1, 0], [1, 1], [0, 1], [-1, 0], [-1, -1], [0, -1]];
      const out = [];
      for (const z of [0, 1]) for (const [x, y] of hexXZ) out.push([x, y, z]);
      return out;
    }
    return corners();
  }
  function cellEdgesFor(shape, ints) {
    if (shape === 'hex') {
      const e = [];
      for (let i = 0; i < 6; i++) e.push([i, (i + 1) % 6]);
      for (let i = 0; i < 6; i++) e.push([6 + i, 6 + ((i + 1) % 6)]);
      for (let i = 0; i < 6; i++) e.push([i, 6 + i]);
      return e;
    }
    const e = [];
    for (let i = 0; i < ints.length; i++) for (let j = i + 1; j < ints.length; j++) {
      const a = ints[i], b = ints[j];
      const d = Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
      if (d === 1) e.push([i, j]);
    }
    return e;
  }
  function cylinderBetween(a, b, radius, material) {
    const dir = new THREE.Vector3().subVectors(b, a);
    const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, dir.length(), 24), material);
    mesh.position.copy(mid);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    return mesh;
  }
  // Convex-hull triangulation (few vertices: enumerate triples to find the outer surface)
  function convexFaces(pts) {
    const n = pts.length, faces = [];
    for (let i = 0; i < n - 2; i++) for (let j = i + 1; j < n - 1; j++) for (let k = j + 1; k < n; k++) {
      const nor = new THREE.Vector3().crossVectors(
        new THREE.Vector3().subVectors(pts[j], pts[i]),
        new THREE.Vector3().subVectors(pts[k], pts[i]));
      if (nor.lengthSq() < 1e-12) continue;
      nor.normalize();
      const di = nor.dot(pts[i]);
      let pos = false, neg = false;
      for (let m = 0; m < n; m++) {
        if (m === i || m === j || m === k) continue;
        const s = nor.dot(pts[m]) - di;
        if (s > 1e-6) pos = true; else if (s < -1e-6) neg = true;
        if (pos && neg) break;
      }
      if (pos && neg) continue;
      if (!pos && !neg) continue;
      faces.push([i, j, k]);
    }
    return faces;
  }

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-4, 4, 4, -4, 0.1, 100);
  camera.position.set(8, -8, 8);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, window.innerWidth < 900 ? 1.75 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  host.appendChild(renderer.domElement);

  const controls = new THREE.OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minZoom = 0.7;
  controls.maxZoom = 2.6;
  controls.target.set(0, 0, 0);
  controls.autoRotate = true;
  controls.autoRotateSpeed = 1.1;
  controls.touches.ONE = THREE.TOUCH.ROTATE;
  controls.touches.TWO = THREE.TOUCH.DOLLY_ROTATE;

  scene.add(new THREE.HemisphereLight(0xffffff, 0x9a8a74, 0.62));
  const key = new THREE.DirectionalLight(0xffffff, 0.9);
  key.position.set(5, -7, 8);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xd7f5ff, 0.28);
  fill.position.set(-5, 4, 2);
  scene.add(fill);

  const root = new THREE.Group();
  scene.add(root);
  let currentViewSize = 8.0;

  function clearGroup(g) {
    while (g.children.length) {
      const c = g.children.pop();
      c.geometry && c.geometry.dispose();
      if (c.material && c.material !== stickMaterial) c.material.dispose();
    }
  }

  function load(id) {
    const m = window.CRYSTAL_MODELS[id];
    if (!m) return;
    clearGroup(root);
    const shape = m.cellShape || 'cubic';
    latticeCols = (m.lattice && m.lattice.v1) ? [m.lattice.v1, m.lattice.v2, m.lattice.v3] : [[edge, 0, 0], [0, edge, 0], [0, 0, edge]];
    cellCenter = (shape === 'hex') ? [0, 0, 0.5] : (shape === 'none') ? [0, 0, 0] : [0.5, 0.5, 0.5];
    currentViewSize = m.viewSize || 8.0;
    resize();

    const atoms = m.atoms.map(it => ({ ...it }));
    const hasPoly = !!(m.polyhedra && m.polyhedra.length);
    const bondGroup = new THREE.Group();
    const frameGroup = new THREE.Group();
    root.add(bondGroup);
    root.add(frameGroup);

    atoms.forEach(it => {
      const g = m.groups[it.group];
      if (hasPoly && g.polyVertexOnly) return; // polyhedron vertices are not drawn as separate spheres
      const mat = new THREE.MeshStandardMaterial({ color: g.color, roughness: 0.62, metalness: 0.02 });
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(g.radius, 32, 20), mat);
      mesh.position.copy(point(it.frac));
      it.mesh = mesh;
      root.add(mesh);
    });

    if (hasPoly) {
      // Accumulated per group of the central ion, using that group's color, matching the legend
      const perGroup = new Map();
      m.polyhedra.forEach(p => {
        const v = p.verts.map(point);
        const faces = convexFaces(v);
        const bucket = perGroup.get(p.group) || { facePos: [], edgePos: [] };
        faces.forEach(f => { for (let i = 0; i < 3; i++) bucket.facePos.push(v[f[i]]); });
        const seen = new Set();
        faces.forEach(f => {
          for (let a2 = 0; a2 < 3; a2++) {
            const i0 = f[a2], i1 = f[(a2 + 1) % 3];
            const k2 = Math.min(i0, i1) + '-' + Math.max(i0, i1);
            if (seen.has(k2)) continue;
            seen.add(k2);
            bucket.edgePos.push(v[i0].clone(), v[i1].clone());
          }
        });
        perGroup.set(p.group, bucket);
      });
      perGroup.forEach((bucket, gid) => {
        if (!bucket.facePos.length) return;
        const base = new THREE.Color((m.groups[gid] && m.groups[gid].color) || '#8fb3c7');
        const fg = new THREE.BufferGeometry();
        const fa = new Float32Array(bucket.facePos.length * 3);
        bucket.facePos.forEach((p, i) => { fa[i * 3] = p.x; fa[i * 3 + 1] = p.y; fa[i * 3 + 2] = p.z; });
        fg.setAttribute('position', new THREE.Float32BufferAttribute(fa, 3));
        fg.computeVertexNormals();
        const fm = new THREE.MeshStandardMaterial({ color: base, roughness: 0.5, metalness: 0.05, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false });
        const fmesh = new THREE.Mesh(fg, fm);
        fmesh.renderOrder = 1;
        root.add(fmesh);
        if (bucket.edgePos.length) {
          const eg = new THREE.BufferGeometry();
          const ea = new Float32Array(bucket.edgePos.length * 3);
          bucket.edgePos.forEach((p, i) => { ea[i * 3] = p.x; ea[i * 3 + 1] = p.y; ea[i * 3 + 2] = p.z; });
          eg.setAttribute('position', new THREE.Float32BufferAttribute(ea, 3));
          root.add(new THREE.LineSegments(eg, new THREE.LineBasicMaterial({ color: base.clone().multiplyScalar(0.3), transparent: true, opacity: 0.95 })));
        }
      });
    } else {
      for (let i = 0; i < atoms.length; i++) {
        for (let j = i + 1; j < atoms.length; j++) {
          if (atoms[i].mesh && atoms[j].mesh && m.bondTest(atoms[i], atoms[j])) {
            bondGroup.add(cylinderBetween(atoms[i].mesh.position, atoms[j].mesh.position, stickRadius, stickMaterial));
          }
        }
      }
    }

    const ints = cellCornersFracFor(shape);
    const cp = ints.map(point);
    cellEdgesFor(shape, ints).forEach(([i, j]) => frameGroup.add(cylinderBetween(cp[i], cp[j], stickRadius, stickMaterial)));
  }

  function resize() {
    const r = host.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return;
    renderer.setSize(r.width, r.height, false);
    const aspect = r.width / r.height;
    const viewSize = currentViewSize;
    camera.left = -viewSize * aspect / 2;
    camera.right = viewSize * aspect / 2;
    camera.top = viewSize / 2;
    camera.bottom = -viewSize / 2;
    camera.updateProjectionMatrix();
  }

  window.addEventListener('resize', resize);
  window.CrystalPreview.load = load;
  window.CrystalPreview.resize = resize;

  function animate() {
    requestAnimationFrame(animate);
    controls.update();
    renderer.render(scene, camera);
  }

  resize();
  animate();
})();

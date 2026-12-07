// Unit-cell 3D viewer page: opens the model from the URL ?id=, no tab switching.
const viewer = document.getElementById('viewer');
const fallbackEl = document.getElementById('fallback');
const selectedEl = document.getElementById('selected');

function supportsWebGL() {
  try {
    const probe = document.createElement('canvas');
    return !!(probe.getContext('webgl2') || probe.getContext('webgl') || probe.getContext('experimental-webgl'));
  } catch (error) { return false; }
}

const webglOk = supportsWebGL();
if (!webglOk) fallbackEl.classList.add('show');

const customColor = document.getElementById('customColor');
const groupButtons = document.getElementById('groupButtons');
const legend = document.getElementById('legend');
const modelTitle = document.getElementById('modelTitle');
const modelDescription = document.getElementById('modelDescription');

const params = new URLSearchParams(location.search);
const reqId = params.get('id');
const models = window.CRYSTAL_MODELS;
const startId = (reqId && models[reqId]) ? reqId : window.CRYSTAL_ORDER[0];

if (webglOk) {
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-4, 4, 4, -4, 0.1, 100);
  camera.position.set(8, -8, 8);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, window.innerWidth < 900 ? 1.75 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  viewer.appendChild(renderer.domElement);
  renderer.localClippingEnabled = true;
  const mainClipPlane = new THREE.Plane(new THREE.Vector3(1, 0, 0), 0);

  const controls = new THREE.OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.minZoom = 0.72;
  controls.maxZoom = 2.4;
  controls.target.set(0, 0, 0);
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
  window.root = root; // exposed for scripted capture (rotation control)
  const capGroup = new THREE.Group();
  scene.add(capGroup);
  let cutFaceMesh = null;
  let cutFaceGeometry = null;
  let cutEdgeLine = null;
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const edge = 4;
  let cutBoxHalf = edge / 2;
  // Each model may define a 3x3 lattice matrix (column vectors, world units); default is cubic edge*I, backward-compatible with cubic models.
  let latticeCols = [[edge, 0, 0], [0, edge, 0], [0, 0, edge]];
  let cellCorners = [];   // root-local coordinates (centered) of the current cell's 8 (cubic) / 12 (hexagonal) corners
  let cellEdgesArr = [];  // [i,j] corner-index pairs of the cell edges
  function latVec(v) {
    const v1 = latticeCols[0], v2 = latticeCols[1], v3 = latticeCols[2];
    return [v1[0] * v[0] + v2[0] * v[1] + v3[0] * v[2],
            v1[1] * v[0] + v2[1] * v[1] + v3[1] * v[2],
            v1[2] * v[0] + v2[2] * v[1] + v3[2] * v[2]];
  }
  function latLen(v) { const w = latVec(v); return Math.hypot(w[0], w[1], w[2]); }
  // "Fractional coordinates" of the cell corners (relative to each crystal system's basis vectors), mapped to real corners by point().
  // Cube / parallelepiped: 8 corners of the unit cube. Hexagonal (trigonal) conventional cell: 6 vertices of the bottom regular hexagon (z=0) + 6 of the top (z=1).
  function cellCornersFracFor(shape) {
    if (shape === 'none') return [];   // No cell (e.g. a single C60 molecule): no cell edges drawn
    if (shape === 'hex') {
      // With hexagonal basis vectors a1=(a,0), a2=(-a/2,a√3/2) (120°), the regular hexagon vertices are (1,0)(1,1)(0,1)(-1,0)(-1,-1)(0,-1).
      const hexXZ = [[1, 0], [1, 1], [0, 1], [-1, 0], [-1, -1], [0, -1]];
      const out = [];
      for (const z of [0, 1]) for (const [x, y] of hexXZ) out.push([x, y, z]);
      return out;
    }
    return corners(); // 8 corners of the unit cube
  }
  // [i,j] corner-index pairs of the cell edges. Cube = 12 edges; hexagonal prism = 18 (bottom 6 + top 6 + vertical 6).
  function cellEdgesFor(shape, cornerInts) {
    if (shape === 'hex') {
      const e = [];
      for (let i = 0; i < 6; i++) e.push([i, (i + 1) % 6]);
      for (let i = 0; i < 6; i++) e.push([6 + i, 6 + ((i + 1) % 6)]);
      for (let i = 0; i < 6; i++) e.push([i, 6 + i]);
      return e;
    }
    const e = [];
    for (let i = 0; i < cornerInts.length; i++) {
      for (let j = i + 1; j < cornerInts.length; j++) {
        const a = cornerInts[i], b = cornerInts[j];
        const d = Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
        if (d === 1) e.push([i, j]);
      }
    }
    return e;
  }
  // Maximum projected half-extent of the cell along a local direction (unrotated), used for the section slider range. Local and world projections are equal because rotation preserves length.
  function cellHalfExtentLocal(dirArr) {
    const v = new THREE.Vector3(dirArr[0], dirArr[1], dirArr[2]);
    let m = 0;
    for (const c of cellCorners) {
      const d = Math.abs(v.x * c.x + v.y * c.y + v.z * c.z);
      if (d > m) m = d;
    }
    return m || edge;
  }
  function recomputeCutBox() {
    const maxR = atoms.length ? Math.max.apply(null, atoms.map(a => a.renderRadius)) : 0;
    cutBoxHalf = latLen([0.5, 0.5, 0.5]) + maxR + 0.05;
  }
  let cellCenter = [0.5, 0.5, 0.5]; // geometric center of each model's cell (fractional coordinates); hexagonal prism center is (0,0,0.5)
  const stickRadius = 0.14;
  const stickMaterial = new THREE.MeshStandardMaterial({ color: '#9aa7ad', roughness: 0.68, metalness: 0.01, clippingPlanes: [] });

  const swatchColors = ['#2f8da2', '#e4a13a', '#6a8f3d', '#c8553d', '#7b5bb7', '#2d3337', '#ffffff', '#f2cf63', '#78b7c5', '#f08a5d'];

  let activeModel = null;
  let atomMeshes = [];
  let atoms = [];
  let selectedAtom = null;
  let bondGroup = new THREE.Group();
  let frameGroup = new THREE.Group();
  let polyGroup = new THREE.Group();
  let representation = 'poly';
  let userRep = 'poly'; // representation chosen by the user (kept across models)
  let clipMode = 'none';
  let sliderAxis = 0;
  let sectionDirIndex = 0;
  let diagonalT = 0.5;
  let faceDiagDirIndex = 0;
  let faceDiagT = 0.5;
  let sectionDirs = [];
  let faceDiagDirs = [];

  function corners() {
    const out = [];
    for (let x = 0; x <= 1; x++) for (let y = 0; y <= 1; y++) for (let z = 0; z <= 1; z++) out.push([x, y, z]);
    return out;
  }
  function faces() {
    return [[0, .5, .5], [1, .5, .5], [.5, 0, .5], [.5, 1, .5], [.5, .5, 0], [.5, .5, 1]];
  }
  function tetraSites() {
    const out = [];
    for (const x of [0.25, 0.75]) for (const y of [0.25, 0.75]) for (const z of [0.25, 0.75]) out.push([x, y, z]);
    return out;
  }
  function atom(frac, group, index) { return { frac, group, index }; }
  function point(frac) {
    const fx = frac[0] - cellCenter[0], fy = frac[1] - cellCenter[1], fz = frac[2] - cellCenter[2];
    const v1 = latticeCols[0], v2 = latticeCols[1], v3 = latticeCols[2];
    return new THREE.Vector3(
      v1[0] * fx + v2[0] * fy + v3[0] * fz,
      v1[1] * fx + v2[1] * fy + v3[1] * fz,
      v1[2] * fx + v2[2] * fy + v3[2] * fz
    );
  }
  function distance(a, b) {
    const w = latVec([a[0] - b[0], a[1] - b[1], a[2] - b[2]]);
    return Math.hypot(w[0], w[1], w[2]);
  }
  function cylinderBetween(a, b, radius, material) {
    const dir = new THREE.Vector3().subVectors(b, a);
    const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, dir.length(), 28), material);
    mesh.position.copy(mid);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    return mesh;
  }
  function clearGroup(group) {
    while (group.children.length) {
      const child = group.children.pop();
      child.geometry && child.geometry.dispose();
      if (child.material && child.material !== stickMaterial) child.material.dispose();
    }
  }
  function resetSelectionText() {
    selectedEl.innerHTML = '<strong>No atom selected</strong><br><span class="muted">Click any sphere to recolor it individually.</span>';
  }
  function clearHighlight() {
    if (!selectedAtom) return;
    selectedAtom.mesh.scale.setScalar(selectedAtom.baseScale);
    selectedAtom.mesh.material.emissive.set('#000000');
    selectedAtom.mesh.material.emissiveIntensity = 0;
  }
  function selectAtom(atomData) {
    clearHighlight();
    selectedAtom = atomData;
    if (!atomData) { resetSelectionText(); return; }
    const group = activeModel.groups[atomData.group];
    atomData.mesh.scale.setScalar(atomData.baseScale * 1.14);
    atomData.mesh.material.emissive.copy(atomData.mesh.material.color);
    atomData.mesh.material.emissiveIntensity = 0.18;
    customColor.value = atomData.color;
    selectedEl.innerHTML = '<strong>' + group.symbol + ' ' + String(atomData.index).padStart(2, '0') + ' · ' + group.label + '</strong><br><span class="muted">Fractional coordinates (' + atomData.frac.map(v => v.toFixed(2)).join(', ') + ')</span>';
  }
  function setAtomColor(atomData, color) {
    atomData.color = color;
    atomData.mesh.material.color.set(color);
    if (atomData.cap) atomData.cap.material.color.set(color).multiplyScalar(0.82);
    if (selectedAtom === atomData) customColor.value = color;
  }
  // Coordination polyhedra: the international mineralogy convention.
  // First triangulate the convex hull of the vertices to get faces, then collect edges from the faces; cubic and hexagonal cells both go through point(), so this is generic.
  function convexFaces(pts) {
    const n = pts.length;
    const faces = [];
    for (let i = 0; i < n - 2; i++) {
      for (let j = i + 1; j < n - 1; j++) {
        for (let k = j + 1; k < n; k++) {
          const nor = new THREE.Vector3().crossVectors(
            new THREE.Vector3().subVectors(pts[j], pts[i]),
            new THREE.Vector3().subVectors(pts[k], pts[i])
          );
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
          if (pos && neg) continue;          // points on both sides → not an outer face
          if (!pos && !neg) continue;        // degenerate
          if (neg) nor.negate();             // keep the normal pointing outward
          faces.push([i, j, k]);
        }
      }
    }
    return faces;
  }
  function buildPolyhedra() {
    const list = activeModel.polyhedra;
    if (!list || !list.length) return;
    const facePositions = [];
    const edgePositions = [];
    // Accumulated per group of the central ion: polyhedron faces and edges use that group's color, matching the legend on the right exactly.
    const perGroup = new Map();
    list.forEach(p => {
      const c = point(p.center);
      const v = p.verts.map(point);
      const faces = convexFaces(v);
      const bucket = perGroup.get(p.group) || { facePos: [], edgePos: [] };
      faces.forEach(f => {
        for (let i = 0; i < 3; i++) bucket.facePos.push(v[f[i]]);
      });
      const seen = new Set();
      faces.forEach(f => {
        for (let a = 0; a < 3; a++) {
          const i0 = f[a], i1 = f[(a + 1) % 3];
          const key = Math.min(i0, i1) + '-' + Math.max(i0, i1);
          if (seen.has(key)) continue;
          seen.add(key);
          bucket.edgePos.push(v[i0].clone(), v[i1].clone());
        }
      });
      perGroup.set(p.group, bucket);
    });
    perGroup.forEach((bucket, gid) => {
      const base = new THREE.Color((activeModel.groups[gid] && activeModel.groups[gid].color) || '#8fb3c7');
      if (!bucket.facePos.length) return;
      // Faces: translucent + double-sided + no depth write, so inner polyhedra are not hidden
      const faceGeo = new THREE.BufferGeometry();
      const arr = new Float32Array(bucket.facePos.length * 3);
      bucket.facePos.forEach((p, i) => { arr[i * 3] = p.x; arr[i * 3 + 1] = p.y; arr[i * 3 + 2] = p.z; });
      faceGeo.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
      faceGeo.computeVertexNormals();
      const faceMat = new THREE.MeshStandardMaterial({
        color: base, roughness: 0.5, metalness: 0.05,
        transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false, clippingPlanes: []
      });
      const faceMesh = new THREE.Mesh(faceGeo, faceMat);
      faceMesh.renderOrder = 1;
      polyGroup.add(faceMesh);
      // Edges: darkened same-family color, one draw call
      if (bucket.edgePos.length) {
        const edgeGeo = new THREE.BufferGeometry();
        const earr = new Float32Array(bucket.edgePos.length * 3);
        bucket.edgePos.forEach((p, i) => { earr[i * 3] = p.x; earr[i * 3 + 1] = p.y; earr[i * 3 + 2] = p.z; });
        edgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(earr, 3));
        const edgeMat = new THREE.LineBasicMaterial({ color: base.clone().multiplyScalar(0.3), transparent: true, opacity: 0.95, clippingPlanes: [] });
        polyGroup.add(new THREE.LineSegments(edgeGeo, edgeMat));
      }
    });
  }
  function loadModel(id) {
    activeModel = models[id];
    const L0 = activeModel.lattice;
    const shape = activeModel.cellShape || 'cubic';
    if (L0 && L0.v1 && L0.v2 && L0.v3) {
      latticeCols = [L0.v1, L0.v2, L0.v3];
    } else {
      latticeCols = [[edge, 0, 0], [0, edge, 0], [0, 0, edge]];
    }
    // Cube / parallelepiped cell center is at (0.5,0.5,0.5); the bottom regular hexagon of a hexagonal prism is centered at (0,0),
    // so the whole prism is centered at (0,0,0.5). cellCenter replaces the fixed center, so hexagonal cells are centered too.
    cellCenter = (shape === 'hex') ? [0, 0, 0.5] : (shape === 'none') ? [0, 0, 0] : [0.5, 0.5, 0.5];
    clearHighlight();
    selectedAtom = null;
    resetSelectionText();
    clearGroup(root);
    while (capGroup.children.length) {
      const c = capGroup.children.pop();
      c.geometry.dispose();
      c.material.dispose();
    }
    if (cutFaceMesh) {
      scene.remove(cutFaceMesh);
      cutFaceMesh.geometry.dispose();
      cutFaceMesh.material.dispose();
    }
    cutFaceGeometry = new THREE.BufferGeometry();
    cutFaceGeometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(18), 3));
    // setIndex must receive a plain array: a native Uint16Array is not wrapped into a BufferAttribute,
    // and index.count being undefined silently prevents the face from rendering (historic bug: the fog board never drew).
    cutFaceGeometry.setIndex([0,1,2, 0,2,3, 0,3,4, 0,4,5]);
    cutFaceGeometry.setDrawRange(0, 0);
    const cutFaceMaterial = new THREE.MeshBasicMaterial({
      color: 0x4d8fa3,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.5,
      depthWrite: false
    });
    cutFaceMesh = new THREE.Mesh(cutFaceGeometry, cutFaceMaterial);
    cutFaceMesh.renderOrder = 2;
    scene.add(cutFaceMesh);
    if (cutEdgeLine) {
      cutEdgeLine.geometry.dispose();
      cutEdgeLine.material.dispose();
      cutEdgeLine = null;
    }
    const cutEdgeGeometry = new THREE.BufferGeometry();
    cutEdgeGeometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(24), 3));
    cutEdgeGeometry.setDrawRange(0, 0);
    cutEdgeLine = new THREE.LineLoop(cutEdgeGeometry, new THREE.LineBasicMaterial({ color: 0x176a7a, transparent: true, opacity: 0.7 }));
    cutEdgeLine.renderOrder = 3;
    cutFaceMesh.add(cutEdgeLine);
    atomMeshes = [];
    atoms = activeModel.atoms.map(item => ({ ...item }));
    let bondLength = Infinity;
    for (let i = 0; i < atoms.length; i++) {
      for (let j = i + 1; j < atoms.length; j++) {
        if (activeModel.bondTest(atoms[i], atoms[j])) {
          const d = distance(atoms[i].frac, atoms[j].frac);
          if (d < bondLength) bondLength = d;
        }
      }
    }
    if (!isFinite(bondLength)) bondLength = edge / 2;
    bondGroup = new THREE.Group();
    frameGroup = new THREE.Group();
    polyGroup = new THREE.Group();
    root.add(bondGroup);
    root.add(frameGroup);
    root.add(polyGroup);
    buildPolyhedra();

    modelTitle.textContent = activeModel.title;
    modelDescription.textContent = activeModel.description;
    document.title = activeModel.title;
    camera.position.set(...activeModel.camera);
    camera.lookAt(0, 0, 0);

    atoms.forEach(item => {
      const group = activeModel.groups[item.group];
      item.fillRadius = group.fillRadius !== undefined ? group.fillRadius : bondLength / 2;
      item.renderRadius = representation === 'fill' ? item.fillRadius : group.radius;
      const material = new THREE.MeshStandardMaterial({
        color: group.color,
        emissive: '#000000',
        emissiveIntensity: 0,
        roughness: 0.62,
        metalness: 0.02,
        side: THREE.FrontSide,
        clippingPlanes: []
      });
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(group.radius, 48, 28), material);
      mesh.position.copy(point(item.frac));
      item.baseScale = item.renderRadius / group.radius;
      mesh.scale.setScalar(item.baseScale);
      mesh.userData.atom = item;
      item.mesh = mesh;
      item.color = group.color;
      atomMeshes.push(mesh);
      root.add(mesh);
      // The filled disc closing a section cut: placed in capGroup (world coordinates), repositioned and reoriented every frame from the section plane.
      const capMaterial = new THREE.MeshStandardMaterial({
        color: new THREE.Color(group.color).multiplyScalar(0.82),
        roughness: 0.5,
        metalness: 0.02,
        side: THREE.DoubleSide
      });
      item.cap = new THREE.Mesh(new THREE.CircleGeometry(1, 48), capMaterial);
      item.cap.visible = false;
      capGroup.add(item.cap);
    });
    recomputeCutBox();

    for (let i = 0; i < atoms.length; i++) {
      for (let j = i + 1; j < atoms.length; j++) {
        if (activeModel.bondTest(atoms[i], atoms[j])) {
          bondGroup.add(cylinderBetween(atoms[i].mesh.position, atoms[j].mesh.position, stickRadius, stickMaterial));
        }
      }
    }

    const cellCornersFracArr = cellCornersFracFor(shape);
    cellEdgesArr = cellEdgesFor(shape, cellCornersFracArr);
    cellCorners = cellCornersFracArr.map(point);
    for (const [i, j] of cellEdgesArr) {
      frameGroup.add(cylinderBetween(cellCorners[i], cellCorners[j], stickRadius, stickMaterial));
    }

    // Diagonal-section directions: symmetric cells have 1 direction, asymmetric cells have one per corner.
    sectionDirs = activeModel.sectionMode === 'asymmetric'
      ? corners().map(c => [c[0] - 0.5, c[1] - 0.5, c[2] - 0.5])
      : [[1, 1, 1]];
    // Face-diagonal directions: the 6 face diagonals through the center (two in each coordinate plane).
    faceDiagDirs = activeModel.sectionMode === 'asymmetric'
      ? [[1, 1, 0], [1, -1, 0], [1, 0, 1], [1, 0, -1], [0, 1, 1], [0, 1, -1]]
      : [[1, 1, 0]];
    renderSectionButtons();
    renderFaceDiagButtons();

    // Models without coordination-polyhedron data (e.g. diamond, dry ice) fall back to ball-and-stick
    const hasPoly = !!(activeModel.polyhedra && activeModel.polyhedra.length);
    repButtons.querySelectorAll('button[data-rep="poly"]').forEach(b => {
      b.disabled = !hasPoly;
      b.style.opacity = hasPoly ? '' : '0.45';
    });
    representation = (userRep === 'poly' && !hasPoly) ? 'ballstick' : userRep;
    setRepresentation(representation);
    renderGroupButtons();
    renderLegend();
    renderFacts();
    window.__vcDebug = {
      get state() { return { representation, clipMode, sectionDirIndex, diagonalT, faceDiagDirIndex, faceDiagT, sliderAxis, sliderT }; },
      get atomCount() { return atoms.length; },
      get bondVisible() { return bondGroup.visible; },
      get bondCount() { return bondGroup.children.length; },
      get sectionDirCount() { return sectionDirs.length; },
      get faceDiagDirCount() { return faceDiagDirs.length; },
      get capsVisible() { return capGroup.children.filter(c => c.visible).length; },
      get fillRadius() { return atoms[0] ? atoms[0].fillRadius : null; },
      get cutFaceVisible() { return cutFaceMesh ? cutFaceMesh.visible : false; },
      get cutMeshObj() { return cutFaceMesh; },
      get cutDebug() {
        return {
          visible: cutFaceMesh ? cutFaceMesh.visible : null,
          inScene: cutFaceMesh ? scene.children.includes(cutFaceMesh) : null,
          drawCount: cutFaceGeometry ? cutFaceGeometry.drawRange.count : null,
          boundR: cutFaceGeometry && cutFaceGeometry.boundingSphere ? +cutFaceGeometry.boundingSphere.radius.toFixed(2) : null,
          lineCount: cutEdgeLine ? cutEdgeLine.geometry.drawRange.count : null,
          pos0: cutFaceGeometry ? Array.from(cutFaceGeometry.attributes.position.array.slice(0, 9)).map(v => +v.toFixed(2)) : null
        };
      },
      get selectedScale() { return selectedAtom ? selectedAtom.mesh.scale.x : null; },
      get selectedBaseScale() { return selectedAtom ? selectedAtom.baseScale : null; },
      selectByIndex(i) { selectAtom(atoms[i]); },
      get atomFrac() { return atoms.map(a => a.frac); }
    };
    resize();
    applyClip();
  }
  function renderGroupButtons() {
    groupButtons.innerHTML = '';
    Object.entries(activeModel.groups).forEach(([groupId, group]) => {
      const button = document.createElement('button');
      button.className = 'btn';
      button.type = 'button';
      button.textContent = group.label.replace(/ .*/, '');
      button.addEventListener('click', () => atoms.filter(item => item.group === groupId).forEach(item => setAtomColor(item, group.color)));
      groupButtons.appendChild(button);
    });
    const reset = document.createElement('button');
    reset.className = 'btn primary';
    reset.type = 'button';
    reset.textContent = 'Reset to default';
    reset.addEventListener('click', () => atoms.forEach(item => setAtomColor(item, activeModel.groups[item.group].color)));
    groupButtons.appendChild(reset);
  }
  function renderLegend() {
    legend.innerHTML = activeModel.legend.map(([color, label, count]) =>
      '<div class="legend-row"><span class="dot" style="background:' + color + '"></span><span>' + label + '</span><span class="muted">' + count + '</span></div>'
    ).join('');
  }
  function renderFacts() {
    const factsEl = document.getElementById('facts');
    if (!factsEl) return;
    factsEl.innerHTML = (activeModel.facts || []).map(pair => {
      const label = pair[0];
      const value = pair[1];
      const hl = label === 'Bond length' ? ' hl' : '';
      return '<div class="fact' + hl + '"><dt>' + label + '</dt><dd>' + value + '</dd></div>';
    }).join('');
  }
  function handlePick(event) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObjects(atomMeshes, false)[0];
    selectAtom(hit ? hit.object.userData.atom : null);
  }

  renderer.domElement.addEventListener('pointerdown', event => {
    renderer.domElement.dataset.downX = event.clientX;
    renderer.domElement.dataset.downY = event.clientY;
  });
  renderer.domElement.addEventListener('pointerup', event => {
    const dx = Math.abs(event.clientX - Number(renderer.domElement.dataset.downX || 0));
    const dy = Math.abs(event.clientY - Number(renderer.domElement.dataset.downY || 0));
    if (dx < 5 && dy < 5) handlePick(event);
  });

  swatchColors.forEach(color => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'swatch';
    button.style.background = color;
    button.setAttribute('aria-label', 'Use color ' + color);
    button.addEventListener('click', () => selectedAtom && setAtomColor(selectedAtom, color));
    document.getElementById('swatches').appendChild(button);
  });

  const colorInputWorks = (() => {
    const probe = document.createElement('input');
    probe.type = 'color';
    probe.value = '!';
    return probe.type === 'color' && probe.value !== '!';
  })();

  if (!colorInputWorks) {
    document.querySelectorAll('.custom-color').forEach(row => { row.style.display = 'none'; });
  }

  customColor.addEventListener('input', () => selectedAtom && setAtomColor(selectedAtom, customColor.value));
  document.getElementById('showFrame').addEventListener('change', refreshVisibility);
  document.getElementById('showBonds').addEventListener('change', refreshVisibility);
  document.getElementById('stickColor').addEventListener('input', event => stickMaterial.color.set(event.target.value));

  const repButtons = document.getElementById('repButtons');
  const clipEnable = document.getElementById('clipEnable');
  const clipSlider = document.getElementById('clipSlider');
  const clipAxisRow = document.getElementById('clipAxisRow');
  const clipRow = document.getElementById('clipRow');
  const sectionDirsEl = document.getElementById('sectionDirs');
  const diagonalSlider = document.getElementById('diagonalSlider');
  const faceDiagDirsEl = document.getElementById('faceDiagDirs');
  const faceDiagSlider = document.getElementById('faceDiagSlider');

  const _capTmp = new THREE.Vector3();
  const _zAxis = new THREE.Vector3(0, 0, 1);
  let sliderT = 0.5;

  function diagonalNormal(index) {
    const d = sectionDirs[index];
    return new THREE.Vector3(d[0], d[1], d[2]).normalize();
  }

  function faceDiagNormal(index) {
    const d = faceDiagDirs[index];
    return new THREE.Vector3(d[0], d[1], d[2]).normalize();
  }

  function applyClip() {
    const active = clipMode !== 'none';
    atoms.forEach(item => {
      item.mesh.material.clippingPlanes = active ? [mainClipPlane] : [];
      item.mesh.material.side = active ? THREE.DoubleSide : THREE.FrontSide;
      item.mesh.material.needsUpdate = true;
    });
    stickMaterial.clippingPlanes = active ? [mainClipPlane] : [];
    stickMaterial.needsUpdate = true;
    // Polyhedron faces and edges are sectioned too, so the look stays consistent when switching representations.
    polyGroup.children.forEach(c => {
      c.material.clippingPlanes = active ? [mainClipPlane] : [];
      c.material.needsUpdate = true;
    });
    capGroup.visible = active; // when cut open, show each atom's capping disc so the section looks solid
    if (cutFaceMesh) cutFaceMesh.visible = active;
  }

  function updateCaps(normalWorld, pointWorld) {
    atoms.forEach(item => {
      const cap = item.cap;
      const c = item.mesh.getWorldPosition(_capTmp);
      const d = normalWorld.dot(_capTmp.copy(c).sub(pointWorld));
      const r = item.renderRadius;
      if (Math.abs(d) >= r - 0.001) { cap.visible = false; return; }
      cap.visible = true;
      cap.scale.setScalar(Math.sqrt(Math.max(r * r - d * d, 0.0001)));
      cap.position.copy(c).addScaledVector(normalWorld, -d);
      cap.quaternion.setFromUnitVectors(_zAxis, normalWorld);
    });
  }

  const _cutCenter = new THREE.Vector3();
  const _cutU = new THREE.Vector3();
  const _cutV = new THREE.Vector3();
  const _cutCornersWorld = [];
  for (let i = 0; i < 12; i++) _cutCornersWorld.push(new THREE.Vector3());
  const _cutEdgeD = new Float32Array(12);
  function updateCutFace(normalWorld, pointWorld) {
    if (!cutFaceGeometry) return;
    const pos = cutFaceGeometry.attributes.position.array;
    // Use the real cell corners (cellCorners, root-local coordinates) transformed to world coordinates via root.matrixWorld, then find the plane intersections.
    // Works for cubes (8 corners) and hexagonal prisms (12 corners).
    for (let i = 0; i < cellCorners.length; i++) {
      _cutCornersWorld[i].copy(cellCorners[i]).applyMatrix4(root.matrixWorld);
      _cutEdgeD[i] = normalWorld.dot(_cutCornersWorld[i].clone().sub(pointWorld));
    }
    const pts = [];
    for (const [a, b] of cellEdgesArr) {
      const da = _cutEdgeD[a], db = _cutEdgeD[b];
      if (da * db < -1e-6) {
        const t = da / (da - db);
        pts.push(new THREE.Vector3().lerpVectors(_cutCornersWorld[a], _cutCornersWorld[b], t));
      }
    }

    if (pts.length < 3) {
      cutFaceGeometry.setDrawRange(0, 0);
      if (cutEdgeLine) cutEdgeLine.geometry.setDrawRange(0, 0);
      return;
    }
    _cutCenter.set(0,0,0);
    for (const p of pts) _cutCenter.add(p);
    _cutCenter.multiplyScalar(1 / pts.length);
    _cutU.crossVectors(normalWorld, new THREE.Vector3(0,1,0)).normalize();
    if (_cutU.lengthSq() < 1e-4) _cutU.crossVectors(normalWorld, new THREE.Vector3(1,0,0)).normalize();
    _cutV.crossVectors(normalWorld, _cutU);
    pts.sort((a, b) => {
      const aa = Math.atan2(a.clone().sub(_cutCenter).dot(_cutV), a.clone().sub(_cutCenter).dot(_cutU));
      const ab = Math.atan2(b.clone().sub(_cutCenter).dot(_cutV), b.clone().sub(_cutCenter).dot(_cutU));
      return aa - ab;
    });
    for (let i = 0; i < 6; i++) {
      const p = i < pts.length ? pts[i] : pts[0];
      pos[i*3] = p.x; pos[i*3+1] = p.y; pos[i*3+2] = p.z;
    }
    cutFaceGeometry.setDrawRange(0, (pts.length - 2) * 3);
    cutFaceGeometry.attributes.position.needsUpdate = true;
    cutFaceGeometry.computeBoundingSphere();
    if (cutEdgeLine) {
      const lp = cutEdgeLine.geometry.attributes.position.array;
      const n = Math.min(pts.length, 8);
      for (let i = 0; i < n; i++) {
        lp[i * 3] = pts[i].x; lp[i * 3 + 1] = pts[i].y; lp[i * 3 + 2] = pts[i].z;
      }
      cutEdgeLine.geometry.setDrawRange(0, n);
      cutEdgeLine.geometry.attributes.position.needsUpdate = true;
    }
    // Pull the section slightly back along the cut normal toward the removed side, to avoid z-fighting with the kept half's cut opening.
    cutFaceMesh.position.copy(normalWorld).multiplyScalar(-0.012);
  }

  const clipNormalWorld = new THREE.Vector3();
  const clipPointWorld = new THREE.Vector3();
  function syncClipPlanes() {
    if (clipMode === 'none') return;
    root.updateMatrixWorld();
    if (clipMode === 'slider') {
      const ai = sliderAxis;
      const maxR = Math.max.apply(null, atoms.map(i => i.renderRadius));
      let ext = 0;
      for (const a of atoms) {
        const p = a.mesh.position; // root-local coordinates
        const comp = ai === 0 ? p.x : ai === 1 ? p.y : p.z;
        if (Math.abs(comp) > ext) ext = Math.abs(comp);
      }
      const extent = ext + maxR + 0.1;
      const cutPos = -extent + sliderT * 2 * extent;
      clipNormalWorld.set(ai === 0 ? 1 : 0, ai === 1 ? 1 : 0, ai === 2 ? 1 : 0).applyQuaternion(root.quaternion).normalize();
      clipPointWorld.set(0, 0, 0).setComponent(ai, cutPos).applyMatrix4(root.matrixWorld);
    } else if (clipMode === 'diagonal') {
      clipNormalWorld.copy(diagonalNormal(sectionDirIndex)).applyQuaternion(root.quaternion).normalize();
      const halfDiag = cellHalfExtentLocal(sectionDirs[sectionDirIndex]);
      const offset = (diagonalT - 0.5) * 2 * halfDiag;
      clipPointWorld.copy(clipNormalWorld).multiplyScalar(offset);
    } else if (clipMode === 'facediag') {
      clipNormalWorld.copy(faceDiagNormal(faceDiagDirIndex)).applyQuaternion(root.quaternion).normalize();
      const halfFaceDiag = cellHalfExtentLocal(faceDiagDirs[faceDiagDirIndex]);
      const offset = (faceDiagT - 0.5) * 2 * halfFaceDiag;
      clipPointWorld.copy(clipNormalWorld).multiplyScalar(offset);
    }
    mainClipPlane.setFromNormalAndCoplanarPoint(clipNormalWorld, clipPointWorld);
    updateCaps(clipNormalWorld, clipPointWorld);
    updateCutFace(clipNormalWorld, clipPointWorld);
  }

  function setClipAxis(axis) {
    sliderAxis = axis === 'x' ? 0 : axis === 'y' ? 1 : 2;
    syncClipPlanes();
  }

  function setRepresentation(mode) {
    representation = mode;
    const poly = mode === 'poly';
    const hasPoly = !!(activeModel.polyhedra && activeModel.polyhedra.length);
    atoms.forEach(item => {
      const g = activeModel.groups[item.group];
      item.renderRadius = mode === 'fill' ? item.fillRadius : g.radius;
      item.baseScale = item.renderRadius / g.radius;
      item.mesh.scale.setScalar(item.baseScale);
      // In coordination-polyhedron mode, hide anion spheres that are only polyhedron vertices, for a cleaner view
      item.mesh.visible = !(poly && g.polyVertexOnly);
    });
    if (selectedAtom) selectedAtom.mesh.scale.setScalar(selectedAtom.baseScale * 1.14);
    recomputeCutBox();
    const fill = mode === 'fill';
    document.getElementById('showBonds').disabled = fill || poly;
    document.getElementById('showFrame').disabled = fill;
    const note = document.getElementById('fillNote');
    if (fill) {
      note.textContent = 'Space-filling model (CPK): atoms are drawn at true relative size, touching each other, with no bonds shown.';
      note.style.display = 'block';
    } else if (poly && hasPoly) {
      note.textContent = 'Coordination polyhedra: following the international mineralogy convention, translucent polyhedra show the coordination environment of cations (e.g. FeO₄ tetrahedra, FeO₆ octahedra); polyhedron vertices are the anion positions.';
      note.style.display = 'block';
    } else {
      note.style.display = 'none';
    }
    refreshVisibility();
    repButtons.querySelectorAll('button').forEach(b => b.classList.toggle('primary', b.dataset.rep === mode));
    applyClip();
  }

  function refreshVisibility() {
    const stick = representation === 'ballstick';
    const poly = representation === 'poly';
    bondGroup.visible = stick && document.getElementById('showBonds').checked;
    frameGroup.visible = (stick || poly) && document.getElementById('showFrame').checked;
    polyGroup.visible = poly;
  }

  repButtons.querySelectorAll('button').forEach(b => b.addEventListener('click', () => { userRep = b.dataset.rep; setRepresentation(b.dataset.rep); }));

  function renderSectionButtons() {
    if (!sectionDirsEl) return;
    sectionDirsEl.innerHTML = '';
    sectionDirs.forEach((dir, i) => {
      const button = document.createElement('button');
      button.className = 'btn';
      button.type = 'button';
      button.dataset.dir = String(i);
      button.textContent = activeModel.sectionMode === 'asymmetric'
        ? 'Corner ' + dir.map(v => v > 0 ? '1' : '0').join('')
        : 'Diagonal section';
      button.addEventListener('click', () => selectDiagonal(i));
      sectionDirsEl.appendChild(button);
    });
    updateSectionActive();
  }
  function updateSectionActive() {
    if (!sectionDirsEl) return;
    sectionDirsEl.querySelectorAll('button').forEach(b => {
      b.classList.toggle('active', clipMode === 'diagonal' && Number(b.dataset.dir) === sectionDirIndex);
    });
  }
  function selectDiagonal(i) {
    if (clipMode === 'diagonal' && sectionDirIndex === i) {
      clipMode = 'none';
      applyClip();
      updateClipControls();
      updateSectionActive();
      updateFaceDiagActive();
      return;
    }
    clipMode = 'diagonal';
    sectionDirIndex = i;
    if (clipEnable) clipEnable.checked = false;
    applyClip();
    updateClipControls();
    updateSectionActive();
    updateFaceDiagActive();
  }

  function renderFaceDiagButtons() {
    if (!faceDiagDirsEl) return;
    faceDiagDirsEl.innerHTML = '';
    faceDiagDirs.forEach((dir, i) => {
      const button = document.createElement('button');
      button.className = 'btn';
      button.type = 'button';
      button.dataset.dir = String(i);
      button.textContent = activeModel.sectionMode === 'asymmetric'
        ? 'Face ' + dir.map(v => v > 0 ? '1' : (v < 0 ? '-1' : '0')).join('')
        : 'Face diagonal';
      button.addEventListener('click', () => selectFaceDiag(i));
      faceDiagDirsEl.appendChild(button);
    });
    updateFaceDiagActive();
  }
  function updateFaceDiagActive() {
    if (!faceDiagDirsEl) return;
    faceDiagDirsEl.querySelectorAll('button').forEach(b => {
      b.classList.toggle('active', clipMode === 'facediag' && Number(b.dataset.dir) === faceDiagDirIndex);
    });
  }
  function selectFaceDiag(i) {
    if (clipMode === 'facediag' && faceDiagDirIndex === i) {
      clipMode = 'none';
      applyClip();
      updateClipControls();
      updateFaceDiagActive();
      return;
    }
    clipMode = 'facediag';
    faceDiagDirIndex = i;
    if (clipEnable) clipEnable.checked = false;
    applyClip();
    updateClipControls();
    updateFaceDiagActive();
  }

  function updateClipControls() {
    clipAxisRow.style.display = clipMode === 'slider' ? 'flex' : 'none';
    clipRow.style.display = clipMode === 'slider' ? 'block' : 'none';
    // Diagonal-section direction buttons and slider stay visible
    if (sectionDirsEl) sectionDirsEl.style.display = 'grid';
    if (faceDiagDirsEl) faceDiagDirsEl.style.display = 'grid';
  }

  clipEnable.addEventListener('change', e => {
    if (e.target.checked) {
      clipMode = 'slider';
    } else {
      clipMode = 'none';
    }
    applyClip();
    updateClipControls();
    updateSectionActive();
    updateFaceDiagActive();
  });
  clipSlider.addEventListener('input', e => { sliderT = Number(e.target.value) / 100; syncClipPlanes(); });
  if (diagonalSlider) diagonalSlider.addEventListener('input', e => {
    diagonalT = Number(e.target.value) / 100;
    if (clipMode !== 'diagonal') {
      clipMode = 'diagonal';
      if (clipEnable) clipEnable.checked = false;
      if (faceDiagDirsEl) faceDiagDirsEl.querySelectorAll('button').forEach(x => x.classList.remove('active'));
      updateSectionActive();
      updateFaceDiagActive();
    }
    syncClipPlanes();
  });
  if (faceDiagSlider) faceDiagSlider.addEventListener('input', e => {
    faceDiagT = Number(e.target.value) / 100;
    if (clipMode !== 'facediag') {
      clipMode = 'facediag';
      if (clipEnable) clipEnable.checked = false;
      updateSectionActive();
      updateFaceDiagActive();
    }
    syncClipPlanes();
  });
  clipAxisRow.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
    setClipAxis(b.dataset.axis);
    clipAxisRow.querySelectorAll('button').forEach(x => x.classList.toggle('active', x === b));
  }));

  updateClipControls();

  function resize() {
    const rect = document.querySelector('.stage').getBoundingClientRect();
    renderer.setSize(rect.width, rect.height, false);
    const aspect = rect.width / rect.height;
    const viewSize = activeModel ? activeModel.viewSize : 8.9;
    camera.left = -viewSize * aspect / 2;
    camera.right = viewSize * aspect / 2;
    camera.top = viewSize / 2;
    camera.bottom = -viewSize / 2;
    camera.updateProjectionMatrix();
  }

  window.addEventListener('resize', resize);
  loadModel(startId);

  function animate() {
    requestAnimationFrame(animate);
    if (document.getElementById('autoRotate').checked) root.rotation.z += 0.006;
    controls.update();
    syncClipPlanes();
    renderer.render(scene, camera);
  }

  animate();
}

// Single data source for the crystal models: the gallery, viewer page and home palette table all read from here.
// To add a crystal later, just add one entry to CRYSTAL_MODELS and put its id in CRYSTAL_ORDER.
// Element colors must always reference PALETTE; never hard-code a color in a model, or the same element may end up with two colors.
(function () {
  const edge = 4;
  const center = [0.5, 0.5, 0.5];

  // Standard element / ion colors: follow the CPK / Jmol international convention, with small tweaks to everyday intuition (Fe is silvery-white, not orange).
  const PALETTE = {
    H: { name: 'Hydrogen', color: '#efefef' },
    C: { name: 'Carbon', color: '#3a4043' },
    N: { name: 'Nitrogen', color: '#3b5bdb' },
    O: { name: 'Oxygen', color: '#e8493a' },
    F: { name: 'Fluorine', color: '#86c232' },
    Na: { name: 'Sodium', color: '#a259e0' },
    Mg: { name: 'Magnesium', color: '#6fbf2a' },
    Al: { name: 'Aluminum', color: '#bfa6a0' },
    Si: { name: 'Silicon', color: '#d9b48a' },
    P: { name: 'Phosphorus', color: '#f28c28' },
    S: { name: 'Sulfur', color: '#e8c33a' },
    Cl: { name: 'Chlorine', color: '#2fa84f' },
    Cs: { name: 'Cesium', color: '#d9b46a' },
    K: { name: 'Potassium', color: '#8f40d4' },
    Ca: { name: 'Calcium', color: '#3ddb4a' },
    Fe: { name: 'Iron', color: '#b8bfc5' },
    Cu: { name: 'Copper', color: '#c87533' },
    Zn: { name: 'Zinc', color: '#7d80b0' },
    Br: { name: 'Bromine', color: '#a62929' },
    I: { name: 'Iodine', color: '#8a4a8a' },
    Ag: { name: 'Silver', color: '#c0c0c0' }
  };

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
  // Octahedral sites: 12 edge centers + 1 body center.
  function octaSites() {
    return [
      [.5, 0, 0], [.5, 0, 1], [.5, 1, 0], [.5, 1, 1],
      [0, .5, 0], [0, .5, 1], [1, .5, 0], [1, .5, 1],
      [0, 0, .5], [0, 1, .5], [1, 0, .5], [1, 1, .5],
      [.5, .5, .5]
    ];
  }
  // Dry ice: a = 5.62 Å, C–O bond length 1.16 Å, converted to model units (edge corresponds to a).
  const co2Bond = edge * (1.16 / 5.62);
  const co2Step = co2Bond / Math.sqrt(3) / edge;
  // CO2 molecular axes lie along body diagonals: corner sites take [111], the others take the other three by integer dimension (maximizing intermolecular O···O, about 3.17 Å).
  function dryIceAtoms() {
    const dirOf = f => {
      const ints = f.map(v => v === 0 || v === 1);
      if (ints.filter(Boolean).length === 3) return [1, 1, 1];
      return [[1, 1, -1], [-1, 1, 1], [1, -1, 1]][ints.indexOf(true)];
    };
    const out = [];
    let ci = 1;
    let oi = 1;
    [...corners(), ...faces()].forEach(site => {
      const d = dirOf(site);
      out.push(atom(site, 'carbon', ci++));
      out.push(atom(site.map((v, k) => v + co2Step * d[k]), 'oxygen', oi++));
      out.push(atom(site.map((v, k) => v - co2Step * d[k]), 'oxygen', oi++));
    });
    return out;
  }
  function atom(frac, group, index) { return { frac, group, index }; }
  function distance(a, b) {
    return Math.hypot(edge * (a[0] - b[0]), edge * (a[1] - b[1]), edge * (a[2] - b[2]));
  }
  // Nearest-neighbor (minimum-image) distance in a cubic lattice: each difference component is wrapped to [-0.5, 0.5], so bonds across cell boundaries are still found.
  function minImgCubic(a, b) {
    const dx = a[0] - b[0], dy = a[1] - b[1], dz = a[2] - b[2];
    return Math.hypot((dx - Math.round(dx)) * edge, (dy - Math.round(dy)) * edge, (dz - Math.round(dz)) * edge);
  }
  // Nearest-neighbor distance in the hexagonal conventional cell: only ±1 lattice translations along a1, a2, c are tried, taking the shortest real-space distance.
  // Do NOT also add the trigonal centering translation (1/3,2/3,2/3): the 30 atoms in the cell already include the centered copies;
  // reducing again would count non-neighboring atoms as nearest neighbors (this once caused a 216-bond bug).
  const _hx = [4, 0, 0], _hy = [-2, 3.4641016151377544, 0], _hz = [0, 0, 10.934497816593886];
  function minImgHex(a, b) {
    const dx0 = a[0] - b[0], dy0 = a[1] - b[1], dz0 = a[2] - b[2];
    let best = Infinity;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
      const dx = dx0 + i, dy = dy0 + j, dz = dz0 + k;
      const x = _hx[0] * dx + _hy[0] * dy + _hz[0] * dz;
      const y = _hx[1] * dx + _hy[1] * dy + _hz[1] * dz;
      const z = _hx[2] * dx + _hy[2] * dy + _hz[2] * dz;
      const dd = Math.hypot(x, y, z);
      if (dd < best) best = dd;
    }
    return best;
  }

  // Graphite: hexagonal, P63/mmc, AB-stacked layered structure.
  // Real in-plane lattice a = 2.461 Å (C–C = a/√3 = 1.42 Å), c = 6.708 Å (layer spacing c/2 = 3.354 Å).
  // A 2×2 supercell is rendered to show the hexagonal honeycomb clearly (honeycomb sheets fill the inscribed circle of the hexagonal prism).
  const GRAPH_A = 2.461, GRAPH_C = 6.708;
  const GA2 = GRAPH_A * 2;
  const _gt1 = [GRAPH_A, 0, 0];                                       // Graphene primitive-cell basis vector t1
  const _gt2 = [GRAPH_A / 2, GRAPH_A * Math.sqrt(3) / 2, 0];         // Graphene primitive-cell basis vector t2 (120°)
  const _gdAB = [GRAPH_A / 2, GRAPH_A * Math.sqrt(3) / 6, 0];        // A→B second-nearest-neighbor offset (in-plane C–C = 1.42 Å)
  const gv1 = [GA2, 0, 0], gv2 = [-GA2 / 2, GA2 * Math.sqrt(3) / 2, 0], gv3 = [0, 0, GRAPH_C];
  const gApothem = GA2 * Math.sqrt(3) / 2;                           // Inradius of the supercell hexagonal prism
  const gKeep = gApothem * 0.97;
  function gLatVec(f) {
    return [gv1[0] * f[0] + gv2[0] * f[1] + gv3[0] * f[2],
            gv1[1] * f[0] + gv2[1] * f[1] + gv3[1] * f[2],
            gv1[2] * f[0] + gv2[2] * f[1] + gv3[2] * f[2]];
  }
  function gHexDist(a, b) {
    const w = gLatVec([a[0] - b[0], a[1] - b[1], a[2] - b[2]]);
    return Math.hypot(w[0], w[1], w[2]);
  }
  function gR2F(px, py) {
    const det = gv1[0] * gv2[1] - gv2[0] * gv1[1];
    return [(gv2[1] * px - gv2[0] * py) / det, (-gv1[1] * px + gv1[0] * py) / det];
  }
  function graphiteAtoms() {
    const out = [];
    let idx = 1;
    // Two layers: bottom z=0; top z=1, AB stacking (relative shift (1/3,2/3) of the triangular lattice vectors).
    const layers = [
      { z: 0, shift: [0, 0, 0] },
      { z: 1, shift: [(1 / 3) * _gt1[0] + (2 / 3) * _gt2[0], (1 / 3) * _gt1[1] + (2 / 3) * _gt2[1], 0] }
    ];
    for (const L of layers) {
      for (let i = -3; i <= 3; i++) {
        for (let j = -3; j <= 3; j++) {
          const a0x = i * _gt1[0] + j * _gt2[0] + L.shift[0];
          const a0y = i * _gt1[1] + j * _gt2[1] + L.shift[1];
          for (const pt of [[a0x, a0y], [a0x + _gdAB[0], a0y + _gdAB[1]]]) {
            if (Math.hypot(pt[0], pt[1]) > gKeep) continue;
            const [fx, fy] = gR2F(pt[0], pt[1]);
            out.push(atom([fx, fy, L.z], 'carbon', idx++));
          }
        }
      }
    }
    return out;
  }

  // Hexagonal close packing (HCP, Mg-type): a = 4 (model units), ideal axial ratio c/a = √(8/3) ≈ 1.633.
  const HCP_A = 4;
  const HCP_C = HCP_A * Math.sqrt(8 / 3);
  function hcpHexDist(a, b) {
    const dx = a[0] - b[0], dy = a[1] - b[1], dz = a[2] - b[2];
    return Math.hypot(HCP_A * dx - HCP_A / 2 * dy, HCP_A * Math.sqrt(3) / 2 * dy, HCP_C * dz);
  }
  // Hexagonal-prism conventional cell: 12 corners + top/bottom face centers + 3 B-site atoms in the middle layer, 17 visible positions in total (Z = 6).
  function hcpAtoms() {
    const out = [];
    let idx = 1;
    const hexXY = [[1, 0], [1, 1], [0, 1], [-1, 0], [-1, -1], [0, -1]];
    for (const z of [0, 1]) for (const [x, y] of hexXY) out.push(atom([x, y, z], 'metal', idx++));
    out.push(atom([0, 0, 0], 'metal', idx++));
    out.push(atom([0, 0, 1], 'metal', idx++));
    for (const [x, y] of [[1 / 3, 2 / 3], [1 / 3, -1 / 3], [-2 / 3, -1 / 3]]) out.push(atom([x, y, 0.5], 'metal', idx++));
    return out;
  }

  // C60 buckminsterfullerene: truncated icosahedron with 60 vertices (standard-coordinate radius √(9φ²+1) ≈ 4.956), scaled so C–C bonds are ≈ 1.44.
  // The molecule has no cell edges (cellShape 'none'); fractional coordinates = Cartesian coordinates / 10 (matching lattice 10·I).
  function c60Atoms() {
    const phi = (1 + Math.sqrt(5)) / 2;
    const s = 0.72;
    const seen = {};
    const out = [];
    let idx = 1;
    const bases = [[0, 1, 3 * phi], [1, 2 + phi, 2 * phi], [phi, 2, 2 * phi + 1]];
    const perms = [[0, 1, 2], [1, 2, 0], [2, 0, 1]];
    bases.forEach(v => {
      perms.forEach(p => {
        const w = [v[p[0]] * s, v[p[1]] * s, v[p[2]] * s];
        for (const sx of [1, -1]) for (const sy of [1, -1]) for (const sz of [1, -1]) {
          const q = [w[0] * sx, w[1] * sy, w[2] * sz];
          const key = q.map(t => t.toFixed(4)).join(',');
          if (seen[key]) continue;
          seen[key] = 1;
          out.push(atom([q[0] / 10, q[1] / 10, q[2] / 10], 'carbon', idx++));
        }
      });
    });
    return out;
  }
  function c60Dist(a, b) {
    return 10 * Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  }

  const MODELS = {
    diamond: {
      id: 'diamond',
      name: 'Diamond',
      formula: 'C',
      keywords: 'diamond carbon gemstone hardest element',
      tags: ['Element', 'Covalent crystal', 'Diamond-type', 'Cubic'],
      system: 'Cubic (isometric)',
      type: 'Diamond-type structure',
      sectionMode: 'symmetric',
      blurb: 'Each carbon atom is sp³ hybridized, forming tetrahedral covalent bonds to 4 other carbon atoms — the hardest known natural material.',
      facts: [
        ['Crystal system', 'Cubic (isometric)'],
        ['Space group', 'Fd-3m'],
        ['Lattice parameter a', '3.567 Å'],
        ['Coordination number', '4 (sp³ tetrahedral)'],
        ['Particles per unit cell', '8 C atoms (Z = 8)'],
        ['Bond length', 'C–C = 1.54 Å'],
        ['Bond type', 'Covalent bond']
      ],
      title: 'Diamond — Interactive Unit Cell Model',
      description: 'Drag to rotate, scroll to zoom, click any carbon atom to recolor it. Carbon atoms form a tetrahedral covalent network.',
      camera: [8, -8, 8],
      viewSize: 8.9,
      groups: {
        corner: { label: 'Corner carbon atoms', symbol: 'C', color: PALETTE.C.color, radius: 0.52 },
        face: { label: 'Face-centered carbon atoms', symbol: 'C', color: PALETTE.C.color, radius: 0.52 },
        internal: { label: 'Internal carbon atoms', symbol: 'C', color: PALETTE.C.color, radius: 0.52 }
      },
      legend: [
        [PALETTE.C.color, 'C: corner, face-center and interior atoms', '18 visible'],
        ['#9aa7ad', 'Covalent bonds and cell edges', 'Same color and width']
      ],
      atoms: [
        ...corners().map((frac, i) => atom(frac, 'corner', i + 1)),
        ...faces().map((frac, i) => atom(frac, 'face', i + 9)),
        ...[[.25, .25, .25], [.25, .75, .75], [.75, .25, .75], [.75, .75, .25]].map((frac, i) => atom(frac, 'internal', i + 15))
      ],
      bondTest: (a, b) => Math.abs(distance(a.frac, b.frac) - Math.sqrt(3)) < 0.0001
    },
    fluorite: {
      id: 'fluorite',
      name: 'Calcium fluoride',
      formula: 'CaF₂',
      keywords: 'fluorite calcium fluoride CaF2',
      tags: ['Compound', 'Ionic crystal', 'Fluorite-type', 'Cubic'],
      system: 'Cubic (isometric)',
      type: 'Fluorite (calcium fluoride) type structure',
      sectionMode: 'asymmetric',
      blurb: 'Ca²⁺ forms a face-centered cubic lattice, F⁻ fills all 8 tetrahedral sites, and the Ca:F coordination ratio is 1:2.',
      facts: [
        ['Crystal system', 'Cubic (isometric)'],
        ['Space group', 'Fm-3m'],
        ['Lattice parameter a', '5.463 Å'],
        ['Coordination number', 'Ca = 8, F = 4'],
        ['Particles per unit cell', '4 Ca²⁺ + 8 F⁻ (Z = 12)'],
        ['Bond length', 'Ca–F = 2.37 Å'],
        ['Bond type', 'Ionic bond']
      ],
      title: 'Calcium fluoride — Interactive Unit Cell Model',
      description: 'Drag to rotate, scroll to zoom, click any ion to recolor it. Ca²⁺ forms a face-centered cubic lattice, F⁻ sits in the 8 tetrahedral sites.',
      camera: [8, -8, 8],
      viewSize: 8.9,
      groups: {
        calcium: { label: 'Ca²⁺ calcium ions', symbol: 'Ca', color: PALETTE.Ca.color, radius: 0.46, fillRadius: 0.743 },
        fluorine: { label: 'F⁻ fluoride ions', symbol: 'F', color: PALETTE.F.color, radius: 0.32, fillRadius: 0.989 }
      },
      legend: [
        [PALETTE.Ca.color, 'Ca²⁺: face-centered cubic lattice', '14 visible'],
        [PALETTE.F.color, 'F⁻: tetrahedral sites', '8'],
        ['#9aa7ad', 'Ca–F bonds and cell edges', 'Same color and width']
      ],
      atoms: [
        ...corners().map((frac, i) => atom(frac, 'calcium', i + 1)),
        ...faces().map((frac, i) => atom(frac, 'calcium', i + 9)),
        ...tetraSites().map((frac, i) => atom(frac, 'fluorine', i + 1))
      ],
      bondTest: (a, b) => a.group !== b.group && Math.abs(distance(a.frac, b.frac) - Math.sqrt(3)) < 0.0001
    },
    copper: {
      id: 'copper',
      name: 'Copper',
      formula: 'Cu',
      keywords: 'copper Cu FCC face-centered cubic metal conductive',
      tags: ['Element', 'Metallic crystal', 'Cubic'],
      system: 'Cubic (isometric)',
      type: 'Face-centered cubic close packing (FCC)',
      sectionMode: 'symmetric',
      blurb: 'Copper metal uses face-centered cubic close packing with coordination number 12, and is an excellent conductor of heat and electricity with good ductility.',
      facts: [
        ['Crystal system', 'Cubic (isometric)'],
        ['Space group', 'Fm-3m'],
        ['Lattice parameter a', '3.615 Å'],
        ['Coordination number', '12 (face-centered cubic close packing)'],
        ['Particles per unit cell', '4 Cu atoms (Z = 4)'],
        ['Bond length', 'Cu–Cu = 2.56 Å'],
        ['Bond type', 'Metallic bond']
      ],
      title: 'Copper — Interactive Unit Cell Model',
      description: 'Drag to rotate, scroll to zoom, click any copper atom to recolor it. Copper is face-centered cubic close packed (FCC), coordination number 12.',
      camera: [8, -8, 8],
      viewSize: 8.9,
      groups: {
        copper: { label: 'Cu copper atoms', symbol: 'Cu', color: PALETTE.Cu.color, radius: 0.85 }
      },
      legend: [
        [PALETTE.Cu.color, 'Cu: face-centered cubic close packing', '14 visible'],
        ['#9aa7ad', 'Metallic bonds and cell edges', 'Same color and width']
      ],
      atoms: [
        ...corners().map((frac, i) => atom(frac, 'copper', i + 1)),
        ...faces().map((frac, i) => atom(frac, 'copper', i + 9))
      ],
      bondTest: (a, b) => Math.abs(distance(a.frac, b.frac) - edge / Math.SQRT2) < 0.0001
    },
    nacl: {
      id: 'nacl',
      name: 'Sodium chloride',
      formula: 'NaCl',
      keywords: 'halite rock salt sodium chloride NaCl table salt',
      tags: ['Compound', 'Ionic crystal', 'NaCl-type', 'Cubic'],
      system: 'Cubic (isometric)',
      type: 'NaCl (rock salt) type structure',
      sectionMode: 'symmetric',
      blurb: 'Cl⁻ forms a face-centered cubic close packing, Na⁺ fills all octahedral sites, and both Na⁺ and Cl⁻ have coordination number 6.',
      facts: [
        ['Crystal system', 'Cubic (isometric)'],
        ['Space group', 'Fm-3m'],
        ['Lattice parameter a', '5.640 Å'],
        ['Coordination number', 'Na = 6, Cl = 6'],
        ['Particles per unit cell', '4 Na⁺ + 4 Cl⁻ (Z = 8)'],
        ['Bond length', 'Na–Cl = 2.82 Å'],
        ['Bond type', 'Ionic bond']
      ],
      title: 'Sodium chloride — Interactive Unit Cell Model',
      description: 'Drag to rotate, scroll to zoom, click any ion to recolor it. Cl⁻ is face-centered cubic packed, Na⁺ sits at the 12 edge centers and the body center; coordination 6:6.',
      camera: [8, -8, 8],
      viewSize: 8.9,
      groups: {
        sodium: { label: 'Na⁺ sodium ions', symbol: 'Na', color: PALETTE.Na.color, radius: 0.34, fillRadius: 0.722 },
        chlorine: { label: 'Cl⁻ chloride ions', symbol: 'Cl', color: PALETTE.Cl.color, radius: 0.62, fillRadius: 1.279 }
      },
      legend: [
        [PALETTE.Cl.color, 'Cl⁻: face-centered cubic close packing', '14 visible'],
        [PALETTE.Na.color, 'Na⁺: octahedral sites (edge and body centers)', '13 visible'],
        ['#9aa7ad', 'Ionic bonds and cell edges', 'Same color and width']
      ],
      atoms: [
        ...corners().map((frac, i) => atom(frac, 'chlorine', i + 1)),
        ...faces().map((frac, i) => atom(frac, 'chlorine', i + 9)),
        ...octaSites().map((frac, i) => atom(frac, 'sodium', i + 1))
      ],
      bondTest: (a, b) => a.group !== b.group && Math.abs(distance(a.frac, b.frac) - edge / 2) < 0.0001
    },
    co2: {
      id: 'co2',
      name: 'Dry ice (solid carbon dioxide)',
      formula: 'CO₂',
      keywords: 'dry ice carbon dioxide CO2 molecular crystal',
      tags: ['Compound', 'Molecular crystal', 'Cubic'],
      system: 'Cubic (isometric)',
      type: 'Molecular crystal (dry ice type)',
      sectionMode: 'symmetric',
      blurb: 'CO₂ molecules sit on the corners and face centers of a face-centered cubic lattice, with molecular axes aligned along the body diagonals; covalent bonds within each molecule, only van der Waals forces between molecules.',
      facts: [
        ['Crystal system', 'Cubic (isometric)'],
        ['Space group', 'Pa-3'],
        ['Lattice parameter a', '5.62 Å (−56 °C)'],
        ['Coordination number', '— (molecular crystal)'],
        ['Particles per unit cell', '4 CO₂ molecules (12 atoms)'],
        ['Bond length', 'C–O within molecule = 1.16 Å'],
        ['Bond type', 'Covalent within molecules, van der Waals between molecules']
      ],
      title: 'Dry ice — Interactive Unit Cell Model',
      description: 'Drag to rotate, scroll to zoom, click any atom to recolor it. CO₂ molecules sit on face-centered cubic lattice points, axes aligned along the four body diagonals; molecules are held by van der Waals forces (no bonds drawn).',
      camera: [8, -8, 8],
      viewSize: 10.0,
      groups: {
        carbon: { label: 'C carbon atoms', symbol: 'C', color: PALETTE.C.color, radius: 0.32, fillRadius: 0.86 },
        oxygen: { label: 'O oxygen atoms', symbol: 'O', color: PALETTE.O.color, radius: 0.36, fillRadius: 1.05 }
      },
      legend: [
        [PALETTE.O.color, 'O: oxygen atoms', '28 visible'],
        [PALETTE.C.color, 'C: carbon atoms', '14 visible'],
        ['#9aa7ad', 'Covalent bonds within molecules and cell edges', 'No bonds between molecules (van der Waals)']
      ],
      atoms: dryIceAtoms(),
      bondTest: (a, b) => a.group !== b.group && Math.abs(distance(a.frac, b.frac) - co2Bond) < 0.0001
    },
    magnetite: {
      id: 'magnetite',
      name: 'Magnetite',
      formula: 'Fe₃O₄',
      keywords: 'magnetite Fe3O4 magnetic spinel iron ore',
      tags: ['Compound', 'Mineral oxide', 'Ionic crystal', 'Spinel-type', 'Cubic'],
      system: 'Cubic (isometric)',
      type: 'Inverse spinel structure',
      sectionMode: 'symmetric',
      blurb: 'Fe₃O₄ has the inverse spinel structure: Fe³⁺ occupies tetrahedral sites (8a), while Fe²⁺ and the other half of the Fe³⁺ share octahedral sites (16d). It is strongly magnetic and one of the most important iron ores.',
      facts: [
        ['Crystal system', 'Cubic (isometric)'],
        ['Space group', 'Fd-3m'],
        ['Lattice parameter a', '8.396 Å'],
        ['Coordination number', 'Fe(8a) = 4 (tetrahedral), Fe(16d) = 6 (octahedral)'],
        ['Particles per unit cell', '24 Fe + 32 O (Z = 8): 8a = 8 Fe³⁺, 16d = 8 Fe²⁺ + 8 Fe³⁺ mixed'],
        ['Bond length', 'Fe(8a)–O = 1.89 Å; Fe(16d)–O = 2.06 Å (mixed-valence average)'],
        ['Bond type', 'Ionic bond (with metallic character)']
      ],
      title: 'Magnetite — Interactive Unit Cell Model',
      description: 'Drag to rotate, scroll to zoom, click any sphere to recolor it. Inverse spinel structure: the smaller tetrahedra are Fe³⁺ (8a sites), the larger octahedra are shared by Fe²⁺ and Fe³⁺ (16d sites), and both share oxygen vertices to form the framework.',
      camera: [8, -8, 8],
      viewSize: 9.6,
      polyhedra: [
        { group: 'fe3', center: [0.25, 0.25, 0.25], verts: [
            [0.12, 0.38, 0.12],
            [0.38, 0.38, 0.38],
            [0.12, 0.12, 0.38],
            [0.38, 0.12, 0.12]
          ] },
        { group: 'fe3', center: [0, 0.5, 0.5], verts: [
            [-0.13, 0.63, 0.63],
            [0.13, 0.37, 0.63],
            [0.13, 0.63, 0.37],
            [-0.13, 0.37, 0.37]
          ] },
        { group: 'fe3', center: [0.75, 0.75, 0.25], verts: [
            [0.62, 0.62, 0.38],
            [0.62, 0.88, 0.12],
            [0.88, 0.88, 0.38],
            [0.88, 0.62, 0.12]
          ] },
        { group: 'fe3', center: [0.5, 0.5, 0], verts: [
            [0.63, 0.37, 0.13],
            [0.37, 0.63, 0.13],
            [0.63, 0.63, -0.13],
            [0.37, 0.37, -0.13]
          ] },
        { group: 'fe3', center: [0.75, 0.25, 0.75], verts: [
            [0.88, 0.38, 0.88],
            [0.62, 0.12, 0.88],
            [0.62, 0.38, 0.62],
            [0.88, 0.12, 0.62]
          ] },
        { group: 'fe3', center: [0, 0, 0], verts: [
            [-0.13, -0.13, -0.13],
            [0.13, -0.13, 0.13],
            [0.13, 0.13, -0.13],
            [-0.13, 0.13, 0.13]
          ] },
        { group: 'fe3', center: [0.25, 0.75, 0.75], verts: [
            [0.38, 0.62, 0.62],
            [0.12, 0.62, 0.88],
            [0.38, 0.88, 0.88],
            [0.12, 0.88, 0.62]
          ] },
        { group: 'fe3', center: [0.5, 0, 0.5], verts: [
            [0.37, -0.13, 0.37],
            [0.37, 0.13, 0.63],
            [0.63, -0.13, 0.63],
            [0.63, 0.13, 0.37]
          ] },
        { group: 'fe2', center: [0.875, 0.625, 0.875], verts: [
            [0.87, 0.63, 0.63],
            [0.88, 0.38, 0.88],
            [0.87, 0.87, 0.87],
            [0.63, 0.63, 0.87],
            [1.12, 0.62, 0.88],
            [0.88, 0.62, 1.12]
          ] },
        { group: 'fe2', center: [0.625, 0.875, 0.875], verts: [
            [0.87, 0.87, 0.87],
            [0.63, 0.63, 0.87],
            [0.38, 0.88, 0.88],
            [0.63, 0.87, 0.63],
            [0.62, 1.12, 0.88],
            [0.62, 0.88, 1.12]
          ] },
        { group: 'fe2', center: [0.375, 0.375, 0.625], verts: [
            [0.38, 0.62, 0.62],
            [0.38, 0.38, 0.38],
            [0.62, 0.38, 0.62],
            [0.13, 0.37, 0.63],
            [0.37, 0.13, 0.63],
            [0.37, 0.37, 0.87]
          ] },
        { group: 'fe2', center: [0.875, 0.125, 0.375], verts: [
            [0.88, -0.12, 0.38],
            [0.87, 0.13, 0.13],
            [0.63, 0.13, 0.37],
            [0.88, 0.12, 0.62],
            [0.87, 0.37, 0.37],
            [1.12, 0.12, 0.38]
          ] },
        { group: 'fe2', center: [0.125, 0.625, 0.125], verts: [
            [0.12, 0.38, 0.12],
            [0.37, 0.63, 0.13],
            [0.13, 0.87, 0.13],
            [0.12, 0.62, -0.12],
            [0.13, 0.63, 0.37],
            [-0.12, 0.62, 0.12]
          ] },
        { group: 'fe2', center: [0.625, 0.625, 0.625], verts: [
            [0.87, 0.63, 0.63],
            [0.62, 0.62, 0.38],
            [0.38, 0.62, 0.62],
            [0.63, 0.63, 0.87],
            [0.62, 0.38, 0.62],
            [0.63, 0.87, 0.63]
          ] },
        { group: 'fe2', center: [0.125, 0.875, 0.375], verts: [
            [0.13, 0.87, 0.13],
            [-0.12, 0.88, 0.38],
            [0.37, 0.87, 0.37],
            [0.13, 0.63, 0.37],
            [0.12, 0.88, 0.62],
            [0.12, 1.12, 0.38]
          ] },
        { group: 'fe2', center: [0.375, 0.875, 0.125], verts: [
            [0.37, 0.63, 0.13],
            [0.13, 0.87, 0.13],
            [0.62, 0.88, 0.12],
            [0.37, 0.87, 0.37],
            [0.38, 0.88, -0.12],
            [0.38, 1.12, 0.12]
          ] },
        { group: 'fe2', center: [0.375, 0.625, 0.375], verts: [
            [0.62, 0.62, 0.38],
            [0.37, 0.63, 0.13],
            [0.38, 0.62, 0.62],
            [0.38, 0.38, 0.38],
            [0.37, 0.87, 0.37],
            [0.13, 0.63, 0.37]
          ] },
        { group: 'fe2', center: [0.625, 0.375, 0.375], verts: [
            [0.62, 0.62, 0.38],
            [0.63, 0.37, 0.13],
            [0.38, 0.38, 0.38],
            [0.62, 0.38, 0.62],
            [0.63, 0.13, 0.37],
            [0.87, 0.37, 0.37]
          ] },
        { group: 'fe2', center: [0.875, 0.875, 0.625], verts: [
            [0.87, 0.63, 0.63],
            [0.87, 0.87, 0.87],
            [0.88, 0.88, 0.38],
            [0.63, 0.87, 0.63],
            [0.88, 1.12, 0.62],
            [1.12, 0.88, 0.62]
          ] },
        { group: 'fe2', center: [0.375, 0.125, 0.875], verts: [
            [0.62, 0.12, 0.88],
            [0.13, 0.13, 0.87],
            [0.37, 0.13, 0.63],
            [0.38, -0.12, 0.88],
            [0.37, 0.37, 0.87],
            [0.38, 0.12, 1.12]
          ] },
        { group: 'fe2', center: [0.125, 0.125, 0.625], verts: [
            [0.13, 0.13, 0.87],
            [0.13, 0.37, 0.63],
            [0.12, 0.12, 0.38],
            [0.37, 0.13, 0.63],
            [-0.12, 0.12, 0.62],
            [0.12, -0.12, 0.62]
          ] },
        { group: 'fe2', center: [0.875, 0.375, 0.125], verts: [
            [0.63, 0.37, 0.13],
            [0.88, 0.38, -0.12],
            [0.87, 0.13, 0.13],
            [0.87, 0.37, 0.37],
            [0.88, 0.62, 0.12],
            [1.12, 0.38, 0.12]
          ] },
        { group: 'fe2', center: [0.125, 0.375, 0.875], verts: [
            [-0.12, 0.38, 0.88],
            [0.13, 0.13, 0.87],
            [0.12, 0.62, 0.88],
            [0.13, 0.37, 0.63],
            [0.37, 0.37, 0.87],
            [0.12, 0.38, 1.12]
          ] },
        { group: 'fe2', center: [0.625, 0.125, 0.125], verts: [
            [0.63, 0.37, 0.13],
            [0.62, 0.12, -0.12],
            [0.62, -0.12, 0.12],
            [0.87, 0.13, 0.13],
            [0.63, 0.13, 0.37],
            [0.38, 0.12, 0.12]
          ] }
      ],
      groups: {
        fe3: { label: 'Fe³⁺ tetrahedral (8a)', symbol: 'Fe', color: PALETTE.Fe.color, radius: 0.42, fillRadius: 0.60 },
        fe2: { label: 'Fe²⁺/Fe³⁺ octahedral (16d, mixed occupancy)', symbol: 'Fe', color: PALETTE.Fe.color, radius: 0.48, fillRadius: 0.62 },
        O: { label: 'O²⁻ oxide ions', symbol: 'O', color: PALETTE.O.color, radius: 0.40, fillRadius: 0.66, polyVertexOnly: true }
      },
      legend: [
        [PALETTE.Fe.color, 'Fe: FeO₄ tetrahedra (8a) + FeO₆ octahedra (16d)', '8 + 16'],
        [PALETTE.O.color, 'O: shared polyhedron vertices', '32']
      ],
      atoms: [
        { frac: [0.25, 0.25, 0.25], group: 'fe3', index: 1 },
        { frac: [0, 0.5, 0.5], group: 'fe3', index: 2 },
        { frac: [0.75, 0.75, 0.25], group: 'fe3', index: 3 },
        { frac: [0.5, 0.5, 0], group: 'fe3', index: 4 },
        { frac: [0.75, 0.25, 0.75], group: 'fe3', index: 5 },
        { frac: [0, 0, 0], group: 'fe3', index: 6 },
        { frac: [0.25, 0.75, 0.75], group: 'fe3', index: 7 },
        { frac: [0.5, 0, 0.5], group: 'fe3', index: 8 },
        { frac: [0.875, 0.625, 0.875], group: 'fe2', index: 1 },
        { frac: [0.625, 0.875, 0.875], group: 'fe2', index: 2 },
        { frac: [0.375, 0.375, 0.625], group: 'fe2', index: 3 },
        { frac: [0.875, 0.125, 0.375], group: 'fe2', index: 4 },
        { frac: [0.125, 0.625, 0.125], group: 'fe2', index: 5 },
        { frac: [0.625, 0.625, 0.625], group: 'fe2', index: 6 },
        { frac: [0.125, 0.875, 0.375], group: 'fe2', index: 7 },
        { frac: [0.375, 0.875, 0.125], group: 'fe2', index: 8 },
        { frac: [0.375, 0.625, 0.375], group: 'fe2', index: 9 },
        { frac: [0.625, 0.375, 0.375], group: 'fe2', index: 10 },
        { frac: [0.875, 0.875, 0.625], group: 'fe2', index: 11 },
        { frac: [0.375, 0.125, 0.875], group: 'fe2', index: 12 },
        { frac: [0.125, 0.125, 0.625], group: 'fe2', index: 13 },
        { frac: [0.875, 0.375, 0.125], group: 'fe2', index: 14 },
        { frac: [0.125, 0.375, 0.875], group: 'fe2', index: 15 },
        { frac: [0.625, 0.125, 0.125], group: 'fe2', index: 16 },
        { frac: [0.12, 0.38, 0.12], group: 'O', index: 1 },
        { frac: [0.87, 0.63, 0.63], group: 'O', index: 2 },
        { frac: [0.62, 0.62, 0.38], group: 'O', index: 3 },
        { frac: [0.63, 0.37, 0.13], group: 'O', index: 4 },
        { frac: [0.88, 0.38, 0.88], group: 'O', index: 5 },
        { frac: [0.87, 0.87, 0.87], group: 'O', index: 6 },
        { frac: [0.37, 0.63, 0.13], group: 'O', index: 7 },
        { frac: [0.62, 0.12, 0.88], group: 'O', index: 8 },
        { frac: [0.13, 0.87, 0.13], group: 'O', index: 9 },
        { frac: [0.38, 0.62, 0.62], group: 'O', index: 10 },
        { frac: [0.38, 0.38, 0.38], group: 'O', index: 11 },
        { frac: [0.63, 0.63, 0.87], group: 'O', index: 12 },
        { frac: [0.62, 0.88, 0.12], group: 'O', index: 13 },
        { frac: [0.88, 0.88, 0.38], group: 'O', index: 14 },
        { frac: [0.13, 0.13, 0.87], group: 'O', index: 15 },
        { frac: [0.62, 0.38, 0.62], group: 'O', index: 16 },
        { frac: [0.12, 0.62, 0.88], group: 'O', index: 17 },
        { frac: [0.13, 0.37, 0.63], group: 'O', index: 18 },
        { frac: [0.37, 0.87, 0.37], group: 'O', index: 19 },
        { frac: [0.12, 0.12, 0.38], group: 'O', index: 20 },
        { frac: [0.13, 0.63, 0.37], group: 'O', index: 21 },
        { frac: [0.37, 0.13, 0.63], group: 'O', index: 22 },
        { frac: [0.38, 0.88, 0.88], group: 'O', index: 23 },
        { frac: [0.37, 0.37, 0.87], group: 'O', index: 24 },
        { frac: [0.87, 0.13, 0.13], group: 'O', index: 25 },
        { frac: [0.63, 0.87, 0.63], group: 'O', index: 26 },
        { frac: [0.63, 0.13, 0.37], group: 'O', index: 27 },
        { frac: [0.38, 0.12, 0.12], group: 'O', index: 28 },
        { frac: [0.88, 0.12, 0.62], group: 'O', index: 29 },
        { frac: [0.87, 0.37, 0.37], group: 'O', index: 30 },
        { frac: [0.12, 0.88, 0.62], group: 'O', index: 31 },
        { frac: [0.88, 0.62, 0.12], group: 'O', index: 32 }
      ],
      bondTest: (a, b) => {
        const g1 = a.group, g2 = b.group;
        const isFeO = ((g1 === 'fe3' || g1 === 'fe2') && g2 === 'O') || ((g2 === 'fe3' || g2 === 'fe2') && g1 === 'O');
        if (!isFeO) return false;
        const d = minImgCubic(a.frac, b.frac);
        // Tetrahedral Fe³⁺–O ≈ 0.90, octahedral Fe²⁺–O ≈ 0.98 (model units); a single threshold covers both shells without catching the next one (≈ 1.6).
        return Math.abs(d - 0.94) < 0.22;
      }
    },

    sphalerite: {
      id: 'sphalerite',
      name: 'Sphalerite (zinc blende)',
      formula: 'ZnS',
      keywords: 'sphalerite ZnS zinc sulfide tetrahedral semiconductor',
      tags: ['Compound', 'Covalent crystal', 'Diamond-type', 'Cubic'],
      system: 'Cubic (isometric)',
      type: 'Sphalerite (cubic ZnS) type structure',
      sectionMode: 'symmetric',
      blurb: 'Zn²⁺ and S²⁻ both form face-centered cubic lattices, offset by 1/4 along the body diagonal; each ion is tetrahedrally coordinated to 4 ions of the opposite charge — a classic covalent semiconductor mineral.',
      facts: [
        ['Crystal system', 'Cubic (isometric)'],
        ['Space group', 'F-43m'],
        ['Lattice parameter a', '5.41 Å'],
        ['Coordination number', '4 (tetrahedral)'],
        ['Particles per unit cell', '4 Zn²⁺ + 4 S²⁻ (Z = 4)'],
        ['Bond length', 'Zn–S = 2.343 Å'],
        ['Bond type', 'Covalent bond (with ionic character)']
      ],
      title: 'Sphalerite — Interactive Unit Cell Model',
      description: 'Drag to rotate, scroll to zoom, click any sphere to recolor it. ZnS₄ tetrahedra share vertices to form a 3D framework (diamond-type topology); every Zn and S is tetrahedrally coordinated.',
      camera: [8, -8, 8],
      viewSize: 9.0,
      polyhedra: [
        { group: 'Zn', center: [0, 0, 0], verts: [
            [0.25, 0.25, 0.25],
            [0.25, -0.25, -0.25],
            [-0.25, 0.25, -0.25],
            [-0.25, -0.25, 0.25]
          ] },
        { group: 'Zn', center: [0, 0.5, 0.5], verts: [
            [0.25, 0.25, 0.25],
            [0.25, 0.75, 0.75],
            [-0.25, 0.25, 0.75],
            [-0.25, 0.75, 0.25]
          ] },
        { group: 'Zn', center: [0.5, 0, 0.5], verts: [
            [0.25, 0.25, 0.25],
            [0.25, -0.25, 0.75],
            [0.75, 0.25, 0.75],
            [0.75, -0.25, 0.25]
          ] },
        { group: 'Zn', center: [0.5, 0.5, 0], verts: [
            [0.25, 0.25, 0.25],
            [0.25, 0.75, -0.25],
            [0.75, 0.25, -0.25],
            [0.75, 0.75, 0.25]
          ] }
      ],
      groups: {
        Zn: { label: 'Zn²⁺ zinc ions', symbol: 'Zn', color: PALETTE.Zn.color, radius: 0.55, fillRadius: 0.72 },
        S: { label: 'S²⁻ sulfide ions', symbol: 'S', color: PALETTE.S.color, radius: 0.50, fillRadius: 0.95, polyVertexOnly: true }
      },
      legend: [
        [PALETTE.Zn.color, 'Zn: ZnS₄ tetrahedra', '4'],
        [PALETTE.S.color, 'S: shared tetrahedron vertices', '4']
      ],
      atoms: [
        { frac: [0, 0, 0], group: 'Zn', index: 1 },
        { frac: [0, 0.5, 0.5], group: 'Zn', index: 2 },
        { frac: [0.5, 0, 0.5], group: 'Zn', index: 3 },
        { frac: [0.5, 0.5, 0], group: 'Zn', index: 4 },
        { frac: [0.25, 0.25, 0.25], group: 'S', index: 1 },
        { frac: [0.25, 0.75, 0.75], group: 'S', index: 2 },
        { frac: [0.75, 0.25, 0.75], group: 'S', index: 3 },
        { frac: [0.75, 0.75, 0.25], group: 'S', index: 4 }
      ],
      bondTest: (a, b) => (a.group === 'Zn' && b.group === 'S') || (a.group === 'S' && b.group === 'Zn')
        ? Math.abs(minImgCubic(a.frac, b.frac) - 1.732) < 0.30
        : false
    },

    hematite: {
      id: 'hematite',
      name: 'Hematite',
      formula: 'Fe₂O₃',
      keywords: 'hematite Fe2O3 trigonal iron ore',
      tags: ['Compound', 'Mineral oxide', 'Ionic crystal', 'Corundum-type', 'Trigonal'],
      system: 'Trigonal (R-3c, hexagonal setting)',
      type: 'Corundum-type structure',
      cellShape: 'hex',
      lattice: { v1: [4, 0, 0], v2: [-2, 3.4641016151377544, 0], v3: [0, 0, 10.934497816593886] },
      sectionMode: 'symmetric',
      blurb: 'Fe₂O₃ is isostructural with corundum (Al₂O₃): O²⁻ is approximately hexagonally close packed and Fe³⁺ occupies 2/3 of the octahedral sites. It is trigonal, shown here as a hexagonal prism (the conventional hexagonal cell), and is the most important iron ore.',
      facts: [
        ['Crystal system', 'Trigonal (R-3c, hexagonal setting; hexagonal prism cell shown)'],
        ['Space group', 'R-3c'],
        ['Lattice parameters', 'a = 5.038 Å, c = 13.772 Å'],
        ['Coordination number', 'Fe = 6 (distorted octahedron)'],
        ['Particles per unit cell', '12 Fe³⁺ + 18 O²⁻ (Z = 6)'],
        ['Bond length', 'Fe–O = 1.946 Å ×3 + 2.116 Å ×3'],
        ['Bond type', 'Ionic bond']
      ],
      title: 'Hematite — Interactive Unit Cell Model',
      description: 'Drag to rotate, scroll to zoom, click any sphere to recolor it. Corundum-type structure: distorted FeO₆ octahedra share faces and edges to form chains along the c axis; the hexagonal prism is the conventional cell.',
      camera: [8, -8, 11],
      viewSize: 13.0,
      polyhedra: [
        { group: 'Fe', center: [0, 0, 0.3553], verts: [
            [0.0274, -0.3333, 0.4167],
            [0.3333, 0.3608, 0.4167],
            [-0.3608, -0.0274, 0.4167],
            [0.3059, 0, 0.25],
            [0, 0.3059, 0.25],
            [-0.3059, -0.3059, 0.25]
          ] },
        { group: 'Fe', center: [0, 0, 0.6447], verts: [
            [-0.0274, 0.3333, 0.5833],
            [-0.3333, -0.3608, 0.5833],
            [0.3608, 0.0274, 0.5833],
            [0, -0.3059, 0.75],
            [-0.3059, 0, 0.75],
            [0.3059, 0.3059, 0.75]
          ] },
        { group: 'Fe', center: [0, 0, 0.8553], verts: [
            [0.3333, -0.0274, 0.9167],
            [-0.3608, -0.3333, 0.9167],
            [0.0274, 0.3608, 0.9167],
            [0, -0.3059, 0.75],
            [-0.3059, 0, 0.75],
            [0.3059, 0.3059, 0.75]
          ] },
        { group: 'Fe', center: [0, 0, 0.1447], verts: [
            [-0.3333, 0.0274, 0.0833],
            [0.3608, 0.3333, 0.0833],
            [-0.0274, -0.3608, 0.0833],
            [0.3059, 0, 0.25],
            [0, 0.3059, 0.25],
            [-0.3059, -0.3059, 0.25]
          ] },
        { group: 'Fe', center: [0.6667, 0.3333, 0.6886], verts: [
            [0.6941, 0, 0.75],
            [1, 0.6941, 0.75],
            [0.3059, 0.3059, 0.75],
            [0.3608, 0.0274, 0.5833],
            [0.6667, 0.6392, 0.5833],
            [0.9726, 0.3333, 0.5833]
          ] },
        { group: 'Fe', center: [0.6667, 0.3333, 0.978], verts: [
            [1.0274, 0.3608, 0.9167],
            [0.3333, -0.0274, 0.9167],
            [0.6392, 0.6667, 0.9167],
            [0.6667, 0.0274, 1.0833],
            [0.3608, 0.3333, 1.0833],
            [0.9726, 0.6392, 1.0833]
          ] },
        { group: 'Fe', center: [0.6667, 0.3333, 0.1886], verts: [
            [1, 0.3059, 0.25],
            [0.3059, 0, 0.25],
            [0.6941, 0.6941, 0.25],
            [0.6667, 0.0274, 0.0833],
            [0.3608, 0.3333, 0.0833],
            [0.9726, 0.6392, 0.0833]
          ] },
        { group: 'Fe', center: [0.6667, 0.3333, 0.478], verts: [
            [0.6392, -0.0274, 0.4167],
            [1.0274, 0.6667, 0.4167],
            [0.3333, 0.3608, 0.4167],
            [0.6667, 0.6392, 0.5833],
            [0.3608, 0.0274, 0.5833],
            [0.9726, 0.3333, 0.5833]
          ] },
        { group: 'Fe', center: [0.3333, 0.6667, 0.022], verts: [
            [-0.0274, 0.6392, 0.0833],
            [0.6667, 1.0274, 0.0833],
            [0.3608, 0.3333, 0.0833],
            [0.0274, 0.3608, -0.0833],
            [0.6392, 0.6667, -0.0833],
            [0.3333, 0.9726, -0.0833]
          ] },
        { group: 'Fe', center: [0.3333, 0.6667, 0.3114], verts: [
            [0.3059, 1, 0.25],
            [0, 0.3059, 0.25],
            [0.6941, 0.6941, 0.25],
            [0.3333, 0.3608, 0.4167],
            [0.0274, 0.6667, 0.4167],
            [0.6392, 0.9726, 0.4167]
          ] },
        { group: 'Fe', center: [0.3333, 0.6667, 0.522], verts: [
            [0.3608, 1.0274, 0.5833],
            [-0.0274, 0.3333, 0.5833],
            [0.6667, 0.6392, 0.5833],
            [0.3333, 0.3608, 0.4167],
            [0.0274, 0.6667, 0.4167],
            [0.6392, 0.9726, 0.4167]
          ] },
        { group: 'Fe', center: [0.3333, 0.6667, 0.8114], verts: [
            [0, 0.6941, 0.75],
            [0.6941, 1, 0.75],
            [0.3059, 0.3059, 0.75],
            [0.0274, 0.3608, 0.9167],
            [0.6392, 0.6667, 0.9167],
            [0.3333, 0.9726, 0.9167]
          ] }
      ],
      groups: {
        Fe: { label: 'Fe³⁺ octahedral', symbol: 'Fe', color: PALETTE.Fe.color, radius: 0.45, fillRadius: 0.62 },
        O: { label: 'O²⁻ oxide ions', symbol: 'O', color: PALETTE.O.color, radius: 0.42, fillRadius: 0.70, polyVertexOnly: true }
      },
      legend: [
        [PALETTE.Fe.color, 'Fe: FeO₆ octahedra (distorted)', '12'],
        [PALETTE.O.color, 'O: shared octahedron vertices', '18']
      ],
      atoms: [
        { frac: [0, 0, 0.3553], group: 'Fe', index: 1 },
        { frac: [0, 0, 0.6447], group: 'Fe', index: 2 },
        { frac: [0, 0, 0.8553], group: 'Fe', index: 3 },
        { frac: [0, 0, 0.1447], group: 'Fe', index: 4 },
        { frac: [0.6667, 0.3333, 0.6886], group: 'Fe', index: 5 },
        { frac: [0.6667, 0.3333, 0.978], group: 'Fe', index: 6 },
        { frac: [0.6667, 0.3333, 0.1886], group: 'Fe', index: 7 },
        { frac: [0.6667, 0.3333, 0.478], group: 'Fe', index: 8 },
        { frac: [0.3333, 0.6667, 0.022], group: 'Fe', index: 9 },
        { frac: [0.3333, 0.6667, 0.3114], group: 'Fe', index: 10 },
        { frac: [0.3333, 0.6667, 0.522], group: 'Fe', index: 11 },
        { frac: [0.3333, 0.6667, 0.8114], group: 'Fe', index: 12 },
        { frac: [0.3059, 0, 0.25], group: 'O', index: 1 },
        { frac: [0, 0.3059, 0.25], group: 'O', index: 2 },
        { frac: [0.6941, 0.6941, 0.25], group: 'O', index: 3 },
        { frac: [0, 0.6941, 0.75], group: 'O', index: 4 },
        { frac: [0.6941, 0, 0.75], group: 'O', index: 5 },
        { frac: [0.3059, 0.3059, 0.75], group: 'O', index: 6 },
        { frac: [0.9726, 0.3333, 0.5833], group: 'O', index: 7 },
        { frac: [0.6667, 0.6392, 0.5833], group: 'O', index: 8 },
        { frac: [0.3608, 0.0274, 0.5833], group: 'O', index: 9 },
        { frac: [0.6667, 0.0274, 0.0833], group: 'O', index: 10 },
        { frac: [0.3608, 0.3333, 0.0833], group: 'O', index: 11 },
        { frac: [0.9726, 0.6392, 0.0833], group: 'O', index: 12 },
        { frac: [0.6392, 0.6667, 0.9167], group: 'O', index: 13 },
        { frac: [0.3333, 0.9726, 0.9167], group: 'O', index: 14 },
        { frac: [0.0274, 0.3608, 0.9167], group: 'O', index: 15 },
        { frac: [0.3333, 0.3608, 0.4167], group: 'O', index: 16 },
        { frac: [0.0274, 0.6667, 0.4167], group: 'O', index: 17 },
        { frac: [0.6392, 0.9726, 0.4167], group: 'O', index: 18 }
      ],
      bondTest: (a, b) => {
        const g1 = a.group, g2 = b.group;
        if (!((g1 === 'Fe' && g2 === 'O') || (g1 === 'O' && g2 === 'Fe'))) return false;
        return minImgHex(a.frac, b.frac) < 1.80;
      }
    },

    graphite: {
      id: 'graphite',
      name: 'Graphite',
      formula: 'C',
      keywords: 'graphite carbon graphene layered lubricant element',
      tags: ['Element', 'Covalent crystal', 'Layered crystal', 'Graphite layers', 'Hexagonal'],
      system: 'Hexagonal',
      type: 'Graphite-type structure (AB-stacked layers)',
      cellShape: 'hex',
      lattice: { v1: gv1, v2: gv2, v3: gv3 },
      sectionMode: 'symmetric',
      blurb: 'Carbon atoms are sp² hybridized into hexagonal honeycomb layers with strong covalent bonds within each layer (C–C = 1.42 Å); layers are held together only by van der Waals forces (spacing 3.35 Å), so graphite is soft, flakes easily, and conducts electricity. A 2×2 supercell is rendered to show the honeycomb clearly.',
      facts: [
        ['Crystal system', 'Hexagonal'],
        ['Space group', 'P63/mmc'],
        ['Lattice parameters', 'a = 2.461 Å, c = 6.708 Å'],
        ['Coordination number', '3 within layers (sp² trigonal)'],
        ['Particles per unit cell', '4 C atoms (Z = 4)'],
        ['Bond length', 'C–C within layers = 1.42 Å; between layers 3.35 Å'],
        ['Bond type', 'Covalent bonds within layers, van der Waals forces between layers']
      ],
      title: 'Graphite — Interactive Unit Cell Model',
      description: 'Drag to rotate, scroll to zoom, click any carbon atom to recolor it. Hexagonal honeycomb layers (sp²) stack AB along the c axis, held together by van der Waals forces and able to slide.',
      camera: [8, -8, 11],
      viewSize: 9.2,
      groups: {
        carbon: { label: 'C carbon atoms', symbol: 'C', color: PALETTE.C.color, radius: 0.5, fillRadius: 1.15 }
      },
      legend: [
        [PALETTE.C.color, 'C: sp² honeycomb layers (AB stacking)', 'Two layers visible'],
        ['#9aa7ad', 'Covalent bonds within layers and cell edges', 'No bonds between layers']
      ],
      atoms: graphiteAtoms(),
      bondTest: (a, b) => Math.abs(a.frac[2] - b.frac[2]) < 1e-6 && Math.abs(gHexDist(a.frac, b.frac) - GRAPH_A / Math.sqrt(3)) < 0.35
    },

    hcp: {
      id: 'hcp',
      name: 'Hexagonal close packing',
      formula: 'Mg',
      keywords: 'hcp hexagonal close packed HCP magnesium zinc titanium metal ABA stacking',
      tags: ['Element', 'Metallic crystal', 'Hexagonal'],
      system: 'Hexagonal',
      type: 'Hexagonal close packing (HCP, ABA stacking)',
      cellShape: 'hex',
      lattice: { v1: [4, 0, 0], v2: [-2, 3.4641016151377544, 0], v3: [0, 0, 6.5319726] },
      sectionMode: 'symmetric',
      blurb: 'Metal atoms pack in hexagonal close packing (ABAB…), coordination number 12, packing efficiency 74%. More than 30 metals — including magnesium, zinc and titanium — use this packing; the cell is a hexagonal prism.',
      facts: [
        ['Crystal system', 'Hexagonal'],
        ['Space group', 'P6₃/mmc'],
        ['Lattice parameters', 'a = 3.21 Å, c = 5.21 Å (Mg, c/a ≈ 1.62)'],
        ['Coordination number', '12 (hexagonal close packing)'],
        ['Particles per unit cell', '6 atoms (Z = 6): 12 corners + 2 face centers + 3 interior'],
        ['Bond length', 'Mg–Mg = 3.20 Å'],
        ['Bond type', 'Metallic bond']
      ],
      title: 'Hexagonal close packing — Interactive Unit Cell Model',
      description: 'Drag to rotate, scroll to zoom, click any atom to recolor it. ABAB stacking: the top and bottom close-packed layers (corners + face centers) are offset by two-sixths from the 3 atoms of the middle layer; middle-layer atoms bond to each other and to both outer layers.',
      camera: [8, -8, 6],
      viewSize: 12.5,
      groups: {
        metal: { label: 'Mg metal atoms', symbol: 'Mg', color: PALETTE.Mg.color, radius: 0.85, fillRadius: 2.0 }
      },
      legend: [
        [PALETTE.Mg.color, 'Mg: hexagonal close packing (ABA)', '17 visible'],
        ['#9aa7ad', 'Metallic bonds and cell edges', 'Same color and width']
      ],
      atoms: hcpAtoms(),
      bondTest: (a, b) => Math.abs(hcpHexDist(a.frac, b.frac) - HCP_A) < 0.0001
    },

    c60: {
      id: 'c60',
      name: 'Buckminsterfullerene (C60)',
      formula: 'C₆₀',
      keywords: 'c60 c-60 buckyball buckminsterfullerene fullerene truncated icosahedron',
      tags: ['Element', 'Molecular crystal'],
      system: 'Molecular structure (truncated icosahedron, Ih symmetry)',
      type: 'C60 fullerene molecule',
      cellShape: 'none',
      lattice: { v1: [10, 0, 0], v2: [0, 10, 0], v3: [0, 0, 10] },
      sectionMode: 'symmetric',
      blurb: '60 carbon atoms form a truncated icosahedron: 12 regular pentagons + 20 regular hexagons, each carbon bonded to 3 others. Shaped like a soccer ball, it is the most famous member of the fullerene family.',
      facts: [
        ['Crystal system', 'Molecular symmetry Ih (truncated icosahedron)'],
        ['Structure', '12 pentagons + 20 hexagons, 90 C–C bonds'],
        ['Molecular diameter', 'approx. 7.1 Å (0.71 nm)'],
        ['Coordination number', 'Each C bonded to 3 C atoms (sp²)'],
        ['Particles per unit cell', '60 C atoms (single molecule)'],
        ['Bond length', 'C–C = 1.40 Å (6:6), 1.46 Å (5:6)'],
        ['Bond type', 'Covalent bonds within the molecule']
      ],
      title: 'Buckminsterfullerene (C60) — Interactive Model',
      description: 'Drag to rotate, scroll to zoom, click any carbon atom to recolor it. The truncated icosahedron is made of 12 regular pentagons and 20 regular hexagons, with 90 C–C bonds in total and no cell edges.',
      camera: [8, -8, 8],
      viewSize: 11,
      groups: {
        carbon: { label: 'C carbon atoms', symbol: 'C', color: PALETTE.C.color, radius: 0.42, fillRadius: 1.6 }
      },
      legend: [
        [PALETTE.C.color, 'C: truncated icosahedron vertices', '60'],
        ['#9aa7ad', 'C–C covalent bonds', '90 bonds, no cell edges']
      ],
      atoms: c60Atoms(),
      bondTest: (a, b) => c60Dist(a.frac, b.frac) < 1.6
    },

    cscl: {
      id: 'cscl',
      name: 'Cesium chloride',
      formula: 'CsCl',
      keywords: 'cesium chloride CsCl simple cubic ionic',
      tags: ['Compound', 'Ionic crystal', 'CsCl-type', 'Cubic'],
      system: 'Cubic (isometric)',
      type: 'CsCl-type structure',
      sectionMode: 'symmetric',
      blurb: 'Cs⁺ sits at the body center of the cube and Cl⁻ occupies the 8 corners (or vice versa); each ion is 8-coordinated to the other. The lattice is simple cubic, with 1 CsCl formula unit per unit cell.',
      facts: [
        ['Crystal system', 'Cubic (isometric)'],
        ['Space group', 'Pm-3m'],
        ['Lattice parameter a', '4.123 Å'],
        ['Coordination number', 'Cs = 8, Cl = 8'],
        ['Particles per unit cell', '1 CsCl (Z = 1)'],
        ['Bond length', 'Cs–Cl = 3.57 Å'],
        ['Bond type', 'Ionic bond']
      ],
      title: 'Cesium chloride — Interactive Unit Cell Model',
      description: 'Drag to rotate, scroll to zoom, click any ion to recolor it. Cs⁺ sits at the body center and Cl⁻ occupies the 8 corners; the body-center ion is equidistant from all 8 corner ions (a CsCl₈ cube).',
      camera: [8, -8, 8],
      viewSize: 8.9,
      groups: {
        cesium: { label: 'Cs⁺ cesium ions', symbol: 'Cs', color: PALETTE.Cs.color, radius: 0.62, fillRadius: 1.55 },
        chlorine: { label: 'Cl⁻ chloride ions', symbol: 'Cl', color: PALETTE.Cl.color, radius: 0.5, fillRadius: 1.91 }
      },
      legend: [
        [PALETTE.Cl.color, 'Cl⁻: cube corners (8)', '8 visible'],
        [PALETTE.Cs.color, 'Cs⁺: body center', '1'],
        ['#9aa7ad', 'Cs–Cl bonds and cell edges', 'Body center to 8 corners']
      ],
      atoms: [
        ...corners().map((frac, i) => atom(frac, 'chlorine', i + 1)),
        atom([0.5, 0.5, 0.5], 'cesium', 9)
      ],
      bondTest: (a, b) => a.group !== b.group && Math.abs(distance(a.frac, b.frac) - edge * Math.sqrt(3) / 2) < 0.2
    },

    sio2: {
      id: 'sio2',
      name: 'Silicon dioxide',
      formula: 'SiO₂',
      keywords: 'silicon dioxide silica quartz cristobalite SiO2',
      tags: ['Compound', 'Covalent crystal', 'Diamond-type', 'Cubic'],
      system: 'Cubic (isometric)',
      type: 'β-cristobalite type structure',
      sectionMode: 'symmetric',
      blurb: 'The most common form of silica is α-quartz (trigonal), whose structure is too complex for counting atoms; the high-temperature form β-cristobalite (cubic, Fd-3m) is used here for teaching: Si occupies the diamond-type 8a sites, O sits at the midpoint of each nearest-neighbor Si–Si bond (16c sites), and each Si forms an SiO₄ tetrahedron with 4 O atoms. The tetrahedra share corners to build a 3D framework, Si:O = 1:2. Note: this model is β-cristobalite, not α-quartz.',
      facts: [
        ['Crystal system', 'Cubic (isometric)'],
        ['Space group', 'Fd-3m (β-cristobalite)'],
        ['Lattice parameter a', '7.16 Å'],
        ['Coordination number', 'Si = 4 (SiO₄ tetrahedra), O = 2 (bridging oxygen)'],
        ['Particles per unit cell', '8 Si + 16 O (Z = 8)'],
        ['Bond length', 'Si–O = 1.61 Å (ideal β-cristobalite model uses 1.55 Å at a 180° bond angle)'],
        ['Bond type', 'Covalent bond']
      ],
      title: 'Silicon dioxide — Interactive Unit Cell Model',
      description: 'Drag to rotate, scroll to zoom, click any sphere to recolor it. SiO₄ tetrahedra share corners to form a 3D framework (diamond-type topology); each Si is tetrahedrally coordinated and each O bridges 2 Si atoms.',
      camera: [8, -8, 8],
      viewSize: 8.9,
      polyhedra: [
        { group: 'silicon', center: [0, 0, 0], verts: [
            [-0.125, -0.125, 0.125],
            [-0.125, 0.125, -0.125],
            [0.125, -0.125, -0.125],
            [0.125, 0.125, 0.125]
          ] },
        { group: 'silicon', center: [0, 0.5, 0.5], verts: [
            [-0.125, 0.375, 0.625],
            [-0.125, 0.625, 0.375],
            [0.125, 0.375, 0.375],
            [0.125, 0.625, 0.625]
          ] },
        { group: 'silicon', center: [0.5, 0, 0.5], verts: [
            [0.375, -0.125, 0.625],
            [0.625, -0.125, 0.375],
            [0.375, 0.125, 0.375],
            [0.625, 0.125, 0.625]
          ] },
        { group: 'silicon', center: [0.5, 0.5, 0], verts: [
            [0.375, 0.625, -0.125],
            [0.625, 0.375, -0.125],
            [0.375, 0.375, 0.125],
            [0.625, 0.625, 0.125]
          ] },
        { group: 'silicon', center: [0.25, 0.25, 0.25], verts: [
            [0.125, 0.125, 0.125],
            [0.125, 0.375, 0.375],
            [0.375, 0.125, 0.375],
            [0.375, 0.375, 0.125]
          ] },
        { group: 'silicon', center: [0.25, 0.75, 0.75], verts: [
            [0.125, 0.875, 0.875],
            [0.125, 0.625, 0.625],
            [0.375, 0.875, 0.625],
            [0.375, 0.625, 0.875]
          ] },
        { group: 'silicon', center: [0.75, 0.25, 0.75], verts: [
            [0.875, 0.125, 0.875],
            [0.875, 0.375, 0.625],
            [0.625, 0.125, 0.625],
            [0.625, 0.375, 0.875]
          ] },
        { group: 'silicon', center: [0.75, 0.75, 0.25], verts: [
            [0.875, 0.875, 0.125],
            [0.875, 0.625, 0.375],
            [0.625, 0.875, 0.375],
            [0.625, 0.625, 0.125]
          ] }
      ],
      groups: {
        silicon: { label: 'Si silicon atoms', symbol: 'Si', color: PALETTE.Si.color, radius: 0.55, fillRadius: 0.543 },
        oxygen: { label: 'O oxygen atoms', symbol: 'O', color: PALETTE.O.color, radius: 0.38, fillRadius: 0.323, polyVertexOnly: true }
      },
      legend: [
        [PALETTE.Si.color, 'Si: SiO₄ tetrahedron centers', '18 visible'],
        [PALETTE.O.color, 'O: Si–Si bond midpoints (bridging oxygen)', '16'],
        ['#9aa7ad', 'Si–O bonds and cell edges', '32 bonds']
      ],
      atoms: [
        ...corners().map((frac, i) => atom(frac, 'silicon', i + 1)),
        ...faces().map((frac, i) => atom(frac, 'silicon', i + 9)),
        ...[[.25, .25, .25], [.25, .75, .75], [.75, .25, .75], [.75, .75, .25]].map((frac, i) => atom(frac, 'silicon', i + 15)),
        { frac: [0.125, 0.125, 0.125], group: 'oxygen', index: 1 },
        { frac: [0.125, 0.875, 0.875], group: 'oxygen', index: 2 },
        { frac: [0.875, 0.125, 0.875], group: 'oxygen', index: 3 },
        { frac: [0.875, 0.875, 0.125], group: 'oxygen', index: 4 },
        { frac: [0.125, 0.375, 0.375], group: 'oxygen', index: 5 },
        { frac: [0.125, 0.625, 0.625], group: 'oxygen', index: 6 },
        { frac: [0.875, 0.375, 0.625], group: 'oxygen', index: 7 },
        { frac: [0.875, 0.625, 0.375], group: 'oxygen', index: 8 },
        { frac: [0.375, 0.125, 0.375], group: 'oxygen', index: 9 },
        { frac: [0.375, 0.875, 0.625], group: 'oxygen', index: 10 },
        { frac: [0.625, 0.125, 0.625], group: 'oxygen', index: 11 },
        { frac: [0.625, 0.875, 0.375], group: 'oxygen', index: 12 },
        { frac: [0.375, 0.375, 0.125], group: 'oxygen', index: 13 },
        { frac: [0.375, 0.625, 0.875], group: 'oxygen', index: 14 },
        { frac: [0.625, 0.375, 0.875], group: 'oxygen', index: 15 },
        { frac: [0.625, 0.625, 0.125], group: 'oxygen', index: 16 }
      ],
      bondTest: (a, b) => a.group !== b.group && Math.abs(distance(a.frac, b.frac) - Math.sqrt(3) / 2) < 0.0001
    }
  };

  window.CRYSTAL_MODELS = MODELS;
  window.CRYSTAL_PALETTE = PALETTE;
  window.CRYSTAL_ORDER = ['diamond', 'fluorite', 'copper', 'hcp', 'nacl', 'co2', 'c60', 'magnetite', 'sphalerite', 'hematite', 'graphite', 'cscl', 'sio2'];
})();

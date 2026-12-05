// 晶胞模型单一数据源：画廊、查看页与首页配色表都从这里读取。
// 以后新增晶胞，只需在 CRYSTAL_MODELS 里加一条，并把 id 放进 CRYSTAL_ORDER。
// 元素颜色一律引用 PALETTE，禁止在模型里写死色值，避免同种元素出现两套颜色。
(function () {
  const edge = 4;
  const center = [0.5, 0.5, 0.5];

  // 元素／离子标准配色：遵循 CPK / Jmol 国际惯例，并按中文日常认知微调（Fe 取银白而非橙）。
  const PALETTE = {
    H: { name: '氢', color: '#efefef' },
    C: { name: '碳', color: '#3a4043' },
    N: { name: '氮', color: '#3b5bdb' },
    O: { name: '氧', color: '#e8493a' },
    F: { name: '氟', color: '#86c232' },
    Na: { name: '钠', color: '#a259e0' },
    Mg: { name: '镁', color: '#6fbf2a' },
    Al: { name: '铝', color: '#bfa6a0' },
    Si: { name: '硅', color: '#d9b48a' },
    P: { name: '磷', color: '#f28c28' },
    S: { name: '硫', color: '#e8c33a' },
    Cl: { name: '氯', color: '#2fa84f' },
    Cs: { name: '铯', color: '#d9b46a' },
    K: { name: '钾', color: '#8f40d4' },
    Ca: { name: '钙', color: '#3ddb4a' },
    Fe: { name: '铁', color: '#b8bfc5' },
    Cu: { name: '铜', color: '#c87533' },
    Zn: { name: '锌', color: '#7d80b0' },
    Br: { name: '溴', color: '#a62929' },
    I: { name: '碘', color: '#8a4a8a' },
    Ag: { name: '银', color: '#c0c0c0' }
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
  // 八面体空隙：12 个棱心 + 1 个体心。
  function octaSites() {
    return [
      [.5, 0, 0], [.5, 0, 1], [.5, 1, 0], [.5, 1, 1],
      [0, .5, 0], [0, .5, 1], [1, .5, 0], [1, .5, 1],
      [0, 0, .5], [0, 1, .5], [1, 0, .5], [1, 1, .5],
      [.5, .5, .5]
    ];
  }
  // 干冰：a = 5.62 Å、C-O 键长 1.16 Å，换算到模型单位（edge 对应 a）。
  const co2Bond = edge * (1.16 / 5.62);
  const co2Step = co2Bond / Math.sqrt(3) / edge;
  // CO2 分子轴沿体对角线：顶点类取 [111]，其余按整数维取另三条（使分子间 O···O 最大，约 3.17 Å）。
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
  // 立方晶格最近邻（最小像）距离：把差值各分量归一到 [-0.5,0.5]，保证跨晶胞边界的键也能识别。
  function minImgCubic(a, b) {
    const dx = a[0] - b[0], dy = a[1] - b[1], dz = a[2] - b[2];
    return Math.hypot((dx - Math.round(dx)) * edge, (dy - Math.round(dy)) * edge, (dz - Math.round(dz)) * edge);
  }
  // 六方惯用晶胞最近邻距离：只在 a1,a2,c 基矢下取 ±1 格矢平移，取最短实空间距离。
  // 注意不可再叠加三方带心平移 (1/3,2/3,2/3)：晶胞内 30 个原子已包含带心副本，
  // 重复约化会把本不相邻的原子算成最近邻（曾导致 216 条键的 bug）。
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

  // 石墨：六方晶系 P63/mmc，AB 堆垛层状结构。
  // 真实层内晶格 a = 2.461 Å（C–C = a/√3 = 1.42 Å），c = 6.708 Å（层间距 c/2 = 3.354 Å）。
  // 为清晰展示六边形蜂窝网，渲染采用 2×2 扩胞（六方棱柱内切圆内铺满蜂窝片）。
  const GRAPH_A = 2.461, GRAPH_C = 6.708;
  const GA2 = GRAPH_A * 2;
  const _gt1 = [GRAPH_A, 0, 0];                                       // 石墨烯原胞基矢 t1
  const _gt2 = [GRAPH_A / 2, GRAPH_A * Math.sqrt(3) / 2, 0];         // 石墨烯原胞基矢 t2（120°）
  const _gdAB = [GRAPH_A / 2, GRAPH_A * Math.sqrt(3) / 6, 0];        // A→B 次近邻偏移（层内 C–C = 1.42 Å）
  const gv1 = [GA2, 0, 0], gv2 = [-GA2 / 2, GA2 * Math.sqrt(3) / 2, 0], gv3 = [0, 0, GRAPH_C];
  const gApothem = GA2 * Math.sqrt(3) / 2;                           // 扩胞六方棱柱内切圆半径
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
    // 两层：底层 z=0；顶层 z=1，AB 堆垛（相对平移 (1/3,2/3) 三角格矢）。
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

  // 六方最密堆积（HCP，镁型）：a = 4（模型单位），理想轴比 c/a = √(8/3) ≈ 1.633。
  const HCP_A = 4;
  const HCP_C = HCP_A * Math.sqrt(8 / 3);
  function hcpHexDist(a, b) {
    const dx = a[0] - b[0], dy = a[1] - b[1], dz = a[2] - b[2];
    return Math.hypot(HCP_A * dx - HCP_A / 2 * dy, HCP_A * Math.sqrt(3) / 2 * dy, HCP_C * dz);
  }
  // 六方棱柱惯用晶胞：12 顶点 + 上下底面心 + 中间层 3 个 B 位原子，共 17 个可见位置（Z = 6）。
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

  // C60 足球烯：截角二十面体 60 个顶点（标准坐标半径 √(9φ²+1) ≈ 4.956），缩放使 C–C 键 ≈ 1.44。
  // 分子无晶胞棱（cellShape 'none'），分数坐标 = 直角坐标 / 10（配套 lattice 10·I）。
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
      name: '金刚石',
      formula: 'C',
      keywords: 'diamond carbon 碳 金刚石 钻石 金钢石 单质 宝石 最硬 jingangshi',
      tags: ['单质', '共价晶体', '金刚石型', '立方晶系'],
      system: '等轴晶系（立方）',
      type: '金刚石型结构',
      sectionMode: 'symmetric',
      blurb: '每个碳原子以 sp³ 杂化与 4 个碳原子形成四面体共价键，是自然界已知最硬的天然物质。',
      facts: [
        ['晶系', '等轴晶系（立方）'],
        ['空间群', 'Fd-3m'],
        ['晶格常数 a', '3.567 Å'],
        ['配位数', '4（sp³ 四面体）'],
        ['晶胞粒子数', '8 个 C 原子（Z = 8）'],
        ['键长', 'C–C = 1.54 Å'],
        ['键型', '共价键']
      ],
      title: '金刚石晶胞互动模型',
      description: '拖动旋转，滚轮缩放，点击任意碳原子换色。碳原子形成四面体共价键网络。',
      camera: [8, -8, 8],
      viewSize: 8.9,
      groups: {
        corner: { label: '顶点碳原子', symbol: 'C', color: PALETTE.C.color, radius: 0.52 },
        face: { label: '面心碳原子', symbol: 'C', color: PALETTE.C.color, radius: 0.52 },
        internal: { label: '内部碳原子', symbol: 'C', color: PALETTE.C.color, radius: 0.52 }
      },
      legend: [
        [PALETTE.C.color, 'C：顶点、面心、内部原子', '18 个可见'],
        ['#9aa7ad', '共价键和晶胞棱', '同色同粗']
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
      name: '氟化钙',
      formula: 'CaF₂',
      keywords: 'fluorite calcium fluoride CaF2 萤石 氟石 氟钙石 氟化钙',
      tags: ['化合物', '离子晶体', '萤石型', '立方晶系'],
      system: '等轴晶系（立方）',
      type: '萤石（氟化钙）型结构',
      sectionMode: 'asymmetric',
      blurb: 'Ca²⁺ 构成面心立方点阵，F⁻ 占据全部 8 个四面体空隙，Ca 与 F 配位比为 1:2。',
      facts: [
        ['晶系', '等轴晶系（立方）'],
        ['空间群', 'Fm-3m'],
        ['晶格常数 a', '5.463 Å'],
        ['配位数', 'Ca = 8，F = 4'],
        ['晶胞粒子数', '4 个 Ca²⁺ + 8 个 F⁻（Z = 12）'],
        ['键长', 'Ca–F = 2.37 Å'],
        ['键型', '离子键']
      ],
      title: '氟化钙晶胞互动模型',
      description: '拖动旋转，滚轮缩放，点击任意离子换色。Ca2+ 构成面心立方点阵，F- 位于 8 个四面体空隙。',
      camera: [8, -8, 8],
      viewSize: 8.9,
      groups: {
        calcium: { label: 'Ca2+ 钙离子', symbol: 'Ca', color: PALETTE.Ca.color, radius: 0.46, fillRadius: 0.743 },
        fluorine: { label: 'F- 氟离子', symbol: 'F', color: PALETTE.F.color, radius: 0.32, fillRadius: 0.989 }
      },
      legend: [
        [PALETTE.Ca.color, 'Ca2+：面心立方点阵', '14 个可见'],
        [PALETTE.F.color, 'F-：四面体空隙', '8 个'],
        ['#9aa7ad', 'Ca-F 键和晶胞棱', '同色同粗']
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
      name: '铜',
      formula: 'Cu',
      keywords: 'copper Cu FCC 铜 紫铜 赤铜 红铜 面心立方金属 导电',
      tags: ['单质', '金属晶体', '立方晶系'],
      system: '等轴晶系（立方）',
      type: '面心立方最密堆积（FCC）',
      sectionMode: 'symmetric',
      blurb: '金属铜采用面心立方最密堆积，配位数为 12，具有良好的导电、导热与延展性。',
      facts: [
        ['晶系', '等轴晶系（立方）'],
        ['空间群', 'Fm-3m'],
        ['晶格常数 a', '3.615 Å'],
        ['配位数', '12（面心立方最密堆积）'],
        ['晶胞粒子数', '4 个 Cu 原子（Z = 4）'],
        ['键长', 'Cu–Cu = 2.56 Å'],
        ['键型', '金属键']
      ],
      title: '铜晶胞互动模型',
      description: '拖动旋转，滚轮缩放，点击任意铜原子换色。铜属于面心立方最密堆积（FCC），配位数为 12。',
      camera: [8, -8, 8],
      viewSize: 8.9,
      groups: {
        copper: { label: 'Cu 铜原子', symbol: 'Cu', color: PALETTE.Cu.color, radius: 0.85 }
      },
      legend: [
        [PALETTE.Cu.color, 'Cu：面心立方最密堆积', '14 个可见'],
        ['#9aa7ad', '金属键连线和晶胞棱', '同色同粗']
      ],
      atoms: [
        ...corners().map((frac, i) => atom(frac, 'copper', i + 1)),
        ...faces().map((frac, i) => atom(frac, 'copper', i + 9))
      ],
      bondTest: (a, b) => Math.abs(distance(a.frac, b.frac) - edge / Math.SQRT2) < 0.0001
    },
    nacl: {
      id: 'nacl',
      name: '氯化钠',
      formula: 'NaCl',
      keywords: 'halite rock salt sodium chloride NaCl 氯化钠 岩盐 食盐 盐 餐桌盐 精盐',
      tags: ['化合物', '离子晶体', 'NaCl型', '立方晶系'],
      system: '等轴晶系（立方）',
      type: 'NaCl（岩盐）型结构',
      sectionMode: 'symmetric',
      blurb: 'Cl⁻ 作面心立方最密堆积，Na⁺ 占据全部八面体空隙，Na⁺ 与 Cl⁻ 的配位数均为 6。',
      facts: [
        ['晶系', '等轴晶系（立方）'],
        ['空间群', 'Fm-3m'],
        ['晶格常数 a', '5.640 Å'],
        ['配位数', 'Na = 6，Cl = 6'],
        ['晶胞粒子数', '4 个 Na⁺ + 4 个 Cl⁻（Z = 8）'],
        ['键长', 'Na–Cl = 2.82 Å'],
        ['键型', '离子键']
      ],
      title: '氯化钠晶胞互动模型',
      description: '拖动旋转，滚轮缩放，点击任意离子换色。Cl⁻ 呈面心立方堆积，Na⁺ 位于 12 个棱心与体心，配位数 6:6。',
      camera: [8, -8, 8],
      viewSize: 8.9,
      groups: {
        sodium: { label: 'Na+ 钠离子', symbol: 'Na', color: PALETTE.Na.color, radius: 0.34, fillRadius: 0.722 },
        chlorine: { label: 'Cl- 氯离子', symbol: 'Cl', color: PALETTE.Cl.color, radius: 0.62, fillRadius: 1.279 }
      },
      legend: [
        [PALETTE.Cl.color, 'Cl-：面心立方最密堆积', '14 个可见'],
        [PALETTE.Na.color, 'Na+：八面体空隙（棱心与体心）', '13 个可见'],
        ['#9aa7ad', '离子键连线和晶胞棱', '同色同粗']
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
      name: '干冰（二氧化碳）',
      formula: 'CO₂',
      keywords: 'dry ice carbon dioxide CO2 干冰 二氧化碳 固态二氧化碳 碳酸气 分子晶体 降温',
      tags: ['化合物', '分子晶体', '立方晶系'],
      system: '等轴晶系（立方）',
      type: '分子晶体（干冰型结构）',
      sectionMode: 'symmetric',
      blurb: 'CO₂ 分子占据面心立方点阵的顶点与面心，分子轴沿体对角线定向排列；分子内是共价键，分子间只靠范德华力结合。',
      facts: [
        ['晶系', '等轴晶系（立方）'],
        ['空间群', 'Pa-3'],
        ['晶格常数 a', '5.62 Å（−56 ℃）'],
        ['配位数', '—（分子晶体）'],
        ['晶胞粒子数', '4 个 CO₂ 分子（12 个原子）'],
        ['键长', '分子内 C–O = 1.16 Å'],
        ['键型', '分子内共价，分子间范德华力']
      ],
      title: '干冰晶胞互动模型',
      description: '拖动旋转，滚轮缩放，点击任意原子换色。CO₂ 分子位于面心立方点阵位置，分子轴沿四条体对角线定向排列，分子间以范德华力结合（不画键）。',
      camera: [8, -8, 8],
      viewSize: 10.0,
      groups: {
        carbon: { label: 'C 碳原子', symbol: 'C', color: PALETTE.C.color, radius: 0.32, fillRadius: 0.86 },
        oxygen: { label: 'O 氧原子', symbol: 'O', color: PALETTE.O.color, radius: 0.36, fillRadius: 1.05 }
      },
      legend: [
        [PALETTE.O.color, 'O：氧原子', '28 个可见'],
        [PALETTE.C.color, 'C：碳原子', '14 个可见'],
        ['#9aa7ad', '分子内共价键与晶胞棱', '分子间无键（范德华力）']
      ],
      atoms: dryIceAtoms(),
      bondTest: (a, b) => a.group !== b.group && Math.abs(distance(a.frac, b.frac) - co2Bond) < 0.0001
    },
    magnetite: {
      id: 'magnetite',
      name: '磁铁矿',
      formula: 'Fe₃O₄',
      keywords: 'magnetite Fe3O4 磁铁矿 四氧化三铁 铁黑 磁性 尖晶石型 铁矿 黑色',
      tags: ['化合物', '矿物氧化物', '离子晶体', '尖晶石型', '立方晶系'],
      system: '等轴晶系（立方）',
      type: '反尖晶石型结构',
      sectionMode: 'symmetric',
      blurb: 'Fe₃O₄ 属反尖晶石结构：Fe³⁺ 占四面体空隙（8a），Fe²⁺ 与另一半 Fe³⁺ 共占八面体空隙（16d）；具强磁性，是最重要的铁矿石之一。',
      facts: [
        ['晶系', '等轴晶系（立方）'],
        ['空间群', 'Fd-3m'],
        ['晶格常数 a', '8.396 Å'],
        ['配位数', 'Fe(8a) = 4（四面体），Fe(16d) = 6（八面体）'],
        ['晶胞粒子数', '24 Fe + 32 O（Z = 8）：8a 为 8 个 Fe³⁺，16d 为 8 个 Fe²⁺ + 8 个 Fe³⁺ 混合'],
        ['键长', 'Fe(8a)–O = 1.89 Å；Fe(16d)–O = 2.06 Å（混合价态平均）'],
        ['键型', '离子键（具金属性）']
      ],
      title: '磁铁矿晶胞互动模型',
      description: '拖动旋转，滚轮缩放，点击任意球换色。反尖晶石结构：较小的四面体为 Fe³⁺（8a 位），较大的八面体由 Fe²⁺ 与 Fe³⁺ 混合占据（16d 位），两者共用氧顶点构成框架。',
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
        fe3: { label: 'Fe³⁺ 四面体配位 (8a)', symbol: 'Fe', color: PALETTE.Fe.color, radius: 0.42, fillRadius: 0.60 },
        fe2: { label: 'Fe²⁺/Fe³⁺ 八面体配位 (16d，混合占据)', symbol: 'Fe', color: PALETTE.Fe.color, radius: 0.48, fillRadius: 0.62 },
        O: { label: 'O²⁻ 氧离子', symbol: 'O', color: PALETTE.O.color, radius: 0.40, fillRadius: 0.66, polyVertexOnly: true }
      },
      legend: [
        [PALETTE.Fe.color, 'Fe：FeO₄ 四面体 (8a) + FeO₆ 八面体 (16d)', '8 + 16 个'],
        [PALETTE.O.color, 'O：多面体共用顶点', '32 个']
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
        // 四面体 Fe³⁺–O ≈0.90、八面体 Fe²⁺–O ≈0.98（模型单位）；单阈值覆盖两壳层且不误捕下一壳层（≈1.6）。
        return Math.abs(d - 0.94) < 0.22;
      }
    },

    sphalerite: {
      id: 'sphalerite',
      name: '闪锌矿',
      formula: 'ZnS',
      keywords: 'sphalerite ZnS 闪锌矿 方铅矿 锌矿 硫化锌 四面体 宝石 黄铁矿伴生',
      tags: ['化合物', '共价晶体', '金刚石型', '立方晶系'],
      system: '等轴晶系（立方）',
      type: '闪锌矿（立方 ZnS）型结构',
      sectionMode: 'symmetric',
      blurb: 'Zn²⁺ 与 S²⁻ 均呈面心立方排列，彼此沿体对角线错开 1/4；每个离子与 4 个异号离子形成四面体配位，是典型共价半导体矿物。',
      facts: [
        ['晶系', '等轴晶系（立方）'],
        ['空间群', 'F-43m'],
        ['晶格常数 a', '5.41 Å'],
        ['配位数', '4（四面体）'],
        ['晶胞粒子数', '4 Zn²⁺ + 4 S²⁻（Z = 4）'],
        ['键长', 'Zn–S = 2.343 Å'],
        ['键型', '共价键（带离子性）']
      ],
      title: '闪锌矿晶胞互动模型',
      description: '拖动旋转，滚轮缩放，点击任意球换色。ZnS₄ 四面体共顶点连成三维框架（金刚石型拓扑），每个 Zn 与 S 均为四面体配位。',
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
        Zn: { label: 'Zn²⁺ 锌离子', symbol: 'Zn', color: PALETTE.Zn.color, radius: 0.55, fillRadius: 0.72 },
        S: { label: 'S²⁻ 硫离子', symbol: 'S', color: PALETTE.S.color, radius: 0.50, fillRadius: 0.95, polyVertexOnly: true }
      },
      legend: [
        [PALETTE.Zn.color, 'Zn：ZnS₄ 四面体', '4 个'],
        [PALETTE.S.color, 'S：四面体共用顶点', '4 个']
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
      name: '赤铁矿',
      formula: 'Fe₂O₃',
      keywords: 'hematite Fe2O3 赤铁矿 镜铁矿 铁赭石 红铁矿 三方晶系 铁矿 钢灰',
      tags: ['化合物', '矿物氧化物', '离子晶体', '刚玉型', '三方晶系'],
      system: '三方晶系（R-3c，惯用六方晶胞）',
      type: '刚玉（Corundum）型结构',
      cellShape: 'hex',
      lattice: { v1: [4, 0, 0], v2: [-2, 3.4641016151377544, 0], v3: [0, 0, 10.934497816593886] },
      sectionMode: 'symmetric',
      blurb: 'Fe₂O₃ 与刚玉（Al₂O₃）同构：O²⁻ 近似六方最密堆积，Fe³⁺ 占据 2/3 的八面体空隙；三方晶系，惯用六方晶胞呈六方棱柱，是最重要的铁矿石。',
      facts: [
        ['晶系', '三方晶系（R-3c，惯用六方设置；图中为六方棱柱晶胞）'],
        ['空间群', 'R-3c'],
        ['晶格常数', 'a = 5.038 Å，c = 13.772 Å'],
        ['配位数', 'Fe = 6（畸变八面体）'],
        ['晶胞粒子数', '12 Fe³⁺ + 18 O²⁻（Z = 6）'],
        ['键长', 'Fe–O = 1.946 Å ×3 + 2.116 Å ×3'],
        ['键型', '离子键']
      ],
      title: '赤铁矿晶胞互动模型',
      description: '拖动旋转，滚轮缩放，点击任意球换色。刚玉型结构：FeO₆ 畸变八面体共面、共棱连成沿 c 轴的链，六方棱柱为惯用晶胞。',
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
        Fe: { label: 'Fe³⁺ 八面体配位', symbol: 'Fe', color: PALETTE.Fe.color, radius: 0.45, fillRadius: 0.62 },
        O: { label: 'O²⁻ 氧离子', symbol: 'O', color: PALETTE.O.color, radius: 0.42, fillRadius: 0.70, polyVertexOnly: true }
      },
      legend: [
        [PALETTE.Fe.color, 'Fe：FeO₆ 八面体（畸变）', '12 个'],
        [PALETTE.O.color, 'O：八面体共用顶点', '18 个']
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
      name: '石墨',
      formula: 'C',
      keywords: 'graphite carbon 石墨 黑铅 笔铅 石墨粉 石墨烯 graphene 层状 鳞片状 碳 单质 润滑',
      tags: ['单质', '共价晶体', '层状晶体', '石墨层状', '六方晶系'],
      system: '六方晶系',
      type: '石墨型结构（AB 堆垛层状）',
      cellShape: 'hex',
      lattice: { v1: gv1, v2: gv2, v3: gv3 },
      sectionMode: 'symmetric',
      blurb: '碳原子以 sp² 杂化连成六边形蜂窝层，层内为强共价键（C–C = 1.42 Å）；层与层之间仅靠范德华力结合（层间距 3.35 Å），故石墨质软、易分层、可导电。为清晰展示蜂窝结构，渲染采用了 2×2 扩胞。',
      facts: [
        ['晶系', '六方晶系'],
        ['空间群', 'P63/mmc'],
        ['晶格常数', 'a = 2.461 Å，c = 6.708 Å'],
        ['配位数', '层内 3（sp² 三角形）'],
        ['晶胞粒子数', '4 个 C 原子（Z = 4）'],
        ['键长', '层内 C–C = 1.42 Å；层间 3.35 Å'],
        ['键型', '层内共价键，层间范德华力']
      ],
      title: '石墨晶胞互动模型',
      description: '拖动旋转，滚轮缩放，点击任意碳原子换色。六边形蜂窝层（sp²）沿 c 轴 AB 堆垛，层间以范德华力结合、可滑动。',
      camera: [8, -8, 11],
      viewSize: 9.2,
      groups: {
        carbon: { label: 'C 碳原子', symbol: 'C', color: PALETTE.C.color, radius: 0.5, fillRadius: 1.15 }
      },
      legend: [
        [PALETTE.C.color, 'C：sp² 蜂窝层（AB 堆垛）', '双层可见'],
        ['#9aa7ad', '层内共价键与晶胞棱', '层间不画键']
      ],
      atoms: graphiteAtoms(),
      bondTest: (a, b) => Math.abs(a.frac[2] - b.frac[2]) < 1e-6 && Math.abs(gHexDist(a.frac, b.frac) - GRAPH_A / Math.sqrt(3)) < 0.35
    },

    hcp: {
      id: 'hcp',
      name: '六方最密堆积',
      formula: 'Mg',
      keywords: 'hcp hexagonal close packed HCP 六方最密堆积 六方密堆积 密堆积 镁 镁型 锌 钛 金属晶体 ABA 堆积 密置层 六棱柱',
      tags: ['单质', '金属晶体', '六方晶系'],
      system: '六方晶系',
      type: '六方最密堆积（HCP，ABA 堆积）',
      cellShape: 'hex',
      lattice: { v1: [4, 0, 0], v2: [-2, 3.4641016151377544, 0], v3: [0, 0, 6.5319726] },
      sectionMode: 'symmetric',
      blurb: '金属原子按 ABAB… 方式作六方最密堆积，配位数 12，空间占有率 74%；镁、锌、钛等 30 余种金属采取这种堆积方式，晶胞为六方棱柱。',
      facts: [
        ['晶系', '六方晶系'],
        ['空间群', 'P6₃/mmc'],
        ['晶格常数', 'a = 3.21 Å，c = 5.21 Å（Mg，c/a ≈ 1.62）'],
        ['配位数', '12（六方最密堆积）'],
        ['晶胞粒子数', '6 个原子（Z = 6）：12 顶点 + 2 面心 + 3 体内'],
        ['键长', 'Mg–Mg = 3.20 Å'],
        ['键型', '金属键']
      ],
      title: '六方最密堆积晶胞互动模型',
      description: '拖动旋转，滚轮缩放，点击任意原子换色。ABAB 堆积：上下密置层（顶点 + 面心）与中间层 3 个原子错开六分之二；中间层原子彼此成键并与上下两层相连。',
      camera: [8, -8, 6],
      viewSize: 12.5,
      groups: {
        metal: { label: 'Mg 金属原子', symbol: 'Mg', color: PALETTE.Mg.color, radius: 0.85, fillRadius: 2.0 }
      },
      legend: [
        [PALETTE.Mg.color, 'Mg：六方最密堆积（ABA）', '17 个可见'],
        ['#9aa7ad', '金属键连线和晶胞棱', '同色同粗']
      ],
      atoms: hcpAtoms(),
      bondTest: (a, b) => Math.abs(hcpHexDist(a.frac, b.frac) - HCP_A) < 0.0001
    },

    c60: {
      id: 'c60',
      name: 'C60 足球烯',
      formula: 'C₆₀',
      keywords: 'c60 c-60 buckyball buckminsterfullerene fullerene 足球烯 富勒烯 巴基球 碳60 球烯 足球分子 截角二十面体',
      tags: ['单质', '分子晶体'],
      system: '分子结构（截角二十面体，Ih 对称）',
      type: 'C60 球烯分子结构',
      cellShape: 'none',
      lattice: { v1: [10, 0, 0], v2: [0, 10, 0], v3: [0, 0, 10] },
      sectionMode: 'symmetric',
      blurb: '60 个碳原子构成截角二十面体：12 个正五边形 + 20 个正六边形，每个碳与 3 个碳成键，形似足球，是富勒烯家族最著名的成员。',
      facts: [
        ['晶系', '分子对称性 Ih（截角二十面体）'],
        ['结构', '12 个五边形 + 20 个六边形，90 条 C–C 键'],
        ['分子直径', '约 7.1 Å（0.71 nm）'],
        ['配位数', '每个 C 与 3 个 C 相连（sp²）'],
        ['晶胞粒子数', '60 个 C 原子（单个分子）'],
        ['键长', 'C–C = 1.40 Å（6:6）、1.46 Å（5:6）'],
        ['键型', '分子内共价键']
      ],
      title: 'C60 足球烯互动模型',
      description: '拖动旋转，滚轮缩放，点击任意碳原子换色。截角二十面体由 12 个正五边形与 20 个正六边形围成，共 90 条 C–C 键，无晶胞棱。',
      camera: [8, -8, 8],
      viewSize: 11,
      groups: {
        carbon: { label: 'C 碳原子', symbol: 'C', color: PALETTE.C.color, radius: 0.42, fillRadius: 1.6 }
      },
      legend: [
        [PALETTE.C.color, 'C：截角二十面体顶点', '60 个'],
        ['#9aa7ad', 'C–C 共价键', '90 条，无晶胞棱']
      ],
      atoms: c60Atoms(),
      bondTest: (a, b) => c60Dist(a.frac, b.frac) < 1.6
    },

    cscl: {
      id: 'cscl',
      name: '氯化铯',
      formula: 'CsCl',
      keywords: 'cesium chloride CsCl 氯化铯 铯 盐 简单立方 一氯化铯 离子晶体',
      tags: ['化合物', '离子晶体', 'CsCl型', '立方晶系'],
      system: '等轴晶系（立方）',
      type: 'CsCl（氯化铯）型结构',
      sectionMode: 'symmetric',
      blurb: 'Cs⁺ 位于立方体体心，Cl⁻ 占据 8 个顶点（或反之），二者互为 8 配位；属于简单立方点阵，每个晶胞含 1 个 CsCl 化学式单元。',
      facts: [
        ['晶系', '等轴晶系（立方）'],
        ['空间群', 'Pm-3m'],
        ['晶格常数 a', '4.123 Å'],
        ['配位数', 'Cs = 8，Cl = 8'],
        ['晶胞粒子数', '1 个 CsCl（Z = 1）'],
        ['键长', 'Cs–Cl = 3.57 Å'],
        ['键型', '离子键']
      ],
      title: '氯化铯晶胞互动模型',
      description: '拖动旋转，滚轮缩放，点击任意离子换色。Cs⁺ 位于体心、Cl⁻ 占据 8 个顶点，体心离子与 8 个顶点离子等距配位（CsCl₈ 立方体）。',
      camera: [8, -8, 8],
      viewSize: 8.9,
      groups: {
        cesium: { label: 'Cs+ 铯离子', symbol: 'Cs', color: PALETTE.Cs.color, radius: 0.62, fillRadius: 1.55 },
        chlorine: { label: 'Cl- 氯离子', symbol: 'Cl', color: PALETTE.Cl.color, radius: 0.5, fillRadius: 1.91 }
      },
      legend: [
        [PALETTE.Cl.color, 'Cl-：立方顶点（8 个）', '8 个可见'],
        [PALETTE.Cs.color, 'Cs+：体心', '1 个'],
        ['#9aa7ad', 'Cs-Cl 键和晶胞棱', '体心连 8 顶点']
      ],
      atoms: [
        ...corners().map((frac, i) => atom(frac, 'chlorine', i + 1)),
        atom([0.5, 0.5, 0.5], 'cesium', 9)
      ],
      bondTest: (a, b) => a.group !== b.group && Math.abs(distance(a.frac, b.frac) - edge * Math.sqrt(3) / 2) < 0.2
    },

    sio2: {
      id: 'sio2',
      name: '二氧化硅',
      formula: 'SiO₂',
      keywords: 'silicon dioxide silica quartz cristobalite SiO2 二氧化硅 石英 水晶 硅石 方石英 氧化硅 硅土 石英砂',
      tags: ['化合物', '共价晶体', '金刚石型', '立方晶系'],
      system: '等轴晶系（立方）',
      type: 'β-方石英（β-cristobalite）型结构',
      sectionMode: 'symmetric',
      blurb: '二氧化硅最常见的晶型是 α-石英（三方晶系），结构复杂不便数原子；教学用高温相 β-方石英（立方，Fd-3m）作代表：Si 占金刚石型 8a 位，O 位于每对最近邻 Si–Si 键的中点（16c 位），每个 Si 与 4 个 O 构成 SiO₄ 四面体，四面体共顶点连成三维框架，Si:O = 1:2。注意：本模型是 β-方石英，不是 α-石英。',
      facts: [
        ['晶系', '等轴晶系（立方）'],
        ['空间群', 'Fd-3m（β-方石英）'],
        ['晶格常数 a', '7.16 Å'],
        ['配位数', 'Si = 4（SiO₄ 四面体），O = 2（桥氧）'],
        ['晶胞粒子数', '8 个 Si + 16 个 O（Z = 8）'],
        ['键长', 'Si–O = 1.61 Å（理想 β-方石英模型按 180° 键角取 1.55 Å）'],
        ['键型', '共价键']
      ],
      title: '二氧化硅晶胞互动模型',
      description: '拖动旋转，滚轮缩放，点击任意球换色。SiO₄ 四面体共顶点连成三维框架（金刚石型拓扑），每个 Si 为四面体配位，每个 O 桥连 2 个 Si。',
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
        silicon: { label: 'Si 硅原子', symbol: 'Si', color: PALETTE.Si.color, radius: 0.55, fillRadius: 0.543 },
        oxygen: { label: 'O 氧原子', symbol: 'O', color: PALETTE.O.color, radius: 0.38, fillRadius: 0.323, polyVertexOnly: true }
      },
      legend: [
        [PALETTE.Si.color, 'Si：SiO₄ 四面体中心', '18 个可见'],
        [PALETTE.O.color, 'O：Si–Si 键中点（桥氧）', '16 个'],
        ['#9aa7ad', 'Si–O 键和晶胞棱', '32 条']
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

(() => {
  const crystal = location.pathname.startsWith('/diamond-unit-cell-interactive/en/');
  const site = crystal ? 'c' : 't';
  const url = new URL(location.href);
  const params = url.searchParams;
  const key = crystal ? 'diamond_en_analytics_20261222_a810' : 'chemistry_3d_library_6a75fc41';
  function excluded() {
    try { return localStorage.getItem('chemistry-visible:exclude') === '1'; }
    catch { return false; }
  }
  if (excluded()) return;
  function hit(metric) {
    if (excluded()) return;
    const id = metric ? 'cv26_h9q_' + site + '_' + metric : key;
    fetch('https://countapi.mileshilliard.com/api/v1/hit/' + id, {
      cache:'no-store',keepalive:true,credentials:'omit',referrerPolicy:'no-referrer'
    }).catch(()=>{});
  }
  hit();
  const ref = document.referrer ? new URL(document.referrer) : null;
  const source = (params.get('utm_source') || '').toLowerCase();
  const video = params.get('utm_content') || '';
  const host = ref?.hostname || '';
  const internal = ref?.origin === location.origin && /^\/(diamond-unit-cell-interactive|chemistry-3d-library)\//.test(ref.pathname);
  if (internal) hit('internal');
  else {
    const yt = source === 'youtube' || /(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com)$/.test(host);
    const google = source === 'google' || /(^|\.)google\.(com?|[a-z]{2,3})(\.[a-z]{2})?$/.test(host);
    hit(yt ? 'youtube' : google ? 'google' : host || source ? 'other' : 'direct');
    if (yt && /^v(0[1-9]|1[0-9]|20)$/.test(video)) hit(video);
  }
  const file = url.pathname.split('/').pop();
  const id = params.get('id');
  const model = crystal ? (file === 'viewer.html' ? (window.CRYSTAL_ORDER?.includes(id) ? id : 'diamond') : null)
    : (['benzene.html','titration.html','titration-cn.html'].includes(file) ? file.slice(0,-5) : null);
  if (model) {
    hit('open_'+model);
    let used=false;
    function use(e) {
      if (used || !e.isTrusted || !e.target.closest?.('canvas,button,select,input,[data-v]')) return;
      used=true;
      hit('use_'+model);
    }
    for (const event of ['pointerdown','click','change','wheel']) document.addEventListener(event,use,{capture:true,passive:true});
  }
  const milestones=[10,30,60,180];
  let elapsed=0, start=document.hidden ? null : performance.now(), timer;
  function update(visible) {
    clearTimeout(timer);
    const now=performance.now();
    if(start!==null) elapsed+=now-start;
    start=visible ? now : null;
    while(milestones.length && elapsed>=milestones[0]*1000) hit('sec'+milestones.shift());
    if(visible && milestones.length) timer=setTimeout(()=>update(!document.hidden),milestones[0]*1000-elapsed+1);
  }
  document.addEventListener('visibilitychange',()=>update(!document.hidden));
  window.addEventListener('pagehide',()=>update(false));
  window.addEventListener('pageshow',()=>update(!document.hidden));
  update(!document.hidden);
})();

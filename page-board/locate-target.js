// Install on the controlled application page. Standalone visits use the normal page behavior.
(() => {
  'use strict';
  if (parent === window) return;
  const channel = 'extract-taste:locate';
  let active, highlighted, yieldedToUser=false;
  function clearHighlight() {
    highlighted?.removeAttribute('data-page-study-located');
    highlighted = null;
  }
  function mark(element, id) {
    if (highlighted === element) return;
    clearHighlight();
    if (!document.getElementById('page-study-locate-style')) {
      const style = document.createElement('style');
      style.id = 'page-study-locate-style';
      style.textContent = '[data-page-study-located]{outline:3px solid #161616!important;outline-offset:-3px!important;box-shadow:inset 0 0 0 5px #fff!important}';
      document.head.append(style);
    }
    element.setAttribute('data-page-study-located', id);
    highlighted = element;
  }
  function reply(job, status) {
    parent.postMessage({channel, request:job.request, status}, location.protocol === 'file:' ? '*' : job.origin);
  }
  function finish(job, status) {
    if (active !== job) return;
    clearTimeout(job.timer);
    active = null;
    if (status !== 'located') clearHighlight();
    reply(job, status);
  }
  function interrupt() {
    if (active) finish(active, 'interrupted');
  }
  function userInput() {
    yieldedToUser=true;
    interrupt();
  }
  for (const name of ['pointerdown','touchstart','wheel']) {
    addEventListener(name, userInput, {capture:true, passive:true});
  }
  addEventListener('keydown', event => {
    if (['Tab','Escape',' ','PageUp','PageDown','Home','End','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.key)) userInput();
  }, true);

  // Intersect the target with both the viewport and the clips of its own scrolling ancestors.
  function exposed(el, r) {
    let left = Math.max(0,r.left), top = Math.max(0,r.top);
    let right = Math.min(document.documentElement.clientWidth,r.right), bottom = Math.min(innerHeight,r.bottom);
    for (let ancestor=el.parentElement; ancestor && ancestor !== document.scrollingElement; ancestor=ancestor.parentElement) {
      const css=getComputedStyle(ancestor), bounds=ancestor.getBoundingClientRect();
      if (css.overflowX !== 'visible') {
        left=Math.max(left,bounds.left+ancestor.clientLeft);
        right=Math.min(right,bounds.left+ancestor.clientLeft+ancestor.clientWidth);
      }
      if (css.overflowY !== 'visible') {
        top=Math.max(top,bounds.top+ancestor.clientTop);
        bottom=Math.min(bottom,bounds.top+ancestor.clientTop+ancestor.clientHeight);
      }
    }
    if (right-left < Math.min(r.width,document.documentElement.clientWidth)*.85 ||
        bottom-top < Math.min(r.height,innerHeight)*.85) return false;
    if (el.matches('img') && !(el.complete && el.naturalWidth > 0)) return false;
    // A fixed overlay can cover a perfectly valid rectangle. Require an exposed center and a second point.
    const sees = (x,y) => {
      const hit=document.elementFromPoint(left+(right-left)*x,top+(bottom-top)*y);
      return hit && (el.contains(hit) || (getComputedStyle(el).pointerEvents === 'none' && hit.contains(el)));
    };
    return sees(.5,.5) && (sees(.25,.25) || sees(.75,.75));
  }
  function track(job) {
    if (active !== job) return;
    const now=performance.now();
    const root=job.anchor ? document.getElementById(job.anchor) : document;
    if (root && job.region !== root) {
      if (root !== document) root.scrollIntoView({behavior:'instant',block:'start',inline:'nearest'});
      job.region=root;
    }
    let matches;
    try {
      matches = root ? [...document.querySelectorAll(job.selector)].filter(el =>
        root.contains(el) && el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}) &&
        el.getBoundingClientRect().width>0 && el.getBoundingClientRect().height>0) : [];
    } catch { finish(job,'invalid'); return; }
    job.reason = matches.length>1 ? 'ambiguous' : 'missing';
    const el=matches.length===1 ? matches[0] : null;
    if (el) {
      const r=el.getBoundingClientRect(), coords=[r.left,r.top,r.width,r.height];
      const onScreen=exposed(el,r);
      const moved = el !== job.element || !job.coords || coords.some((n,i)=>Math.abs(n-job.coords[i])>1);
      if (!onScreen || moved || document.fonts?.status==='loading') {
        job.since=now;
        clearHighlight();
      }
      job.element=el;job.coords=coords;
      job.reason=onScreen ? 'unstable' : 'obscured';
      if (!onScreen && now-job.lastScroll>140) {
        el.scrollIntoView({behavior:'instant',block:'center',inline:'nearest'});
        job.lastScroll=now;
      }
      if (onScreen && now-job.since>=260) mark(el,job.elementId);
      // Read back the same unique, highlighted, visible node after layout has had time to settle.
      if (onScreen && highlighted===el && now-job.since>=2300) { finish(job,'located'); return; }
    } else {
      clearHighlight();
      job.element=null;job.coords=null;job.since=now;
    }
    if (now-job.started>=6500) { finish(job,job.reason); return; }
    job.timer=setTimeout(()=>track(job),80);
  }
  addEventListener('message', event => {
    const msg=event.data;
    if (event.source !== parent || !(event.origin === location.origin || (location.protocol === 'file:' && event.origin === 'null')) || msg?.channel !== channel ||
        msg.type !== 'locate' || typeof msg.selector !== 'string' || !msg.selector ||
        typeof msg.anchor !== 'string' || typeof msg.elementId !== 'string' || typeof msg.request !== 'string') return;
    if (active?.request === msg.request) { reply(active,'accepted');return; }
    interrupt();clearHighlight();
    const now=performance.now();
    const job={request:msg.request,selector:msg.selector,elementId:msg.elementId,anchor:msg.anchor,
      origin:event.origin,started:now,since:now,lastScroll:-Infinity};
    // The iframe is recreated for each explicit jump. Input can arrive before the first handshake.
    if (yieldedToUser) { reply(job,'interrupted');return; }
    active=job;
    reply(job,'accepted');
    track(job);
  });
})();

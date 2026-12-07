(() => {
  'use strict';
  const config = window.pageStudy || {};
  const scenes = (config.scenes?.length ? config.scenes : config.sections || []).filter(s => s?.id && s.title);
  const q = selector => document.querySelector(selector);
  const create = (tag, text, cls) => {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  };
  const chinese = /^zh/i.test(config.lang || 'en');
  const t = (en, zh) => chinese ? zh : en;
  const labels = {
    reference:t('Interactive reference','交互参考'), recording:t('Recording','对照录屏'),
    layout:t('Image measurements','原图标注'), canvas:t('Component canvas','组件画布'),
    application:t('Application','应用预览'), desktop:t('Desktop','电脑'), tablet:t('Tablet','平板'), mobile:t('Phone','手机')
  };
  document.documentElement.lang = chinese ? 'zh-CN' : 'en';
  document.title = q('h1').textContent = config.title || t('Page study','页面研究');
  const fixed = [
    ['#original',t('Original site ↗','原站 ↗')],['#interactive span',t('Reference','看参考')],['#layout span',t('Study','拆风格')],
    ['#apply span',t('Application','用到新页面')],['#outline-title',t('Page order','板块目录')],
    ['.mobile-index-label',t('Section','板块')],['.device-label span',t('Device','设备')],
    ['#reference',labels.reference],['#motion',labels.recording],['#markers',labels.layout],['#canvas',labels.canvas],
    ['#inspector label',t('Measured element','量测元素')],['#evidence summary',t('Measurements & evidence','量测与证据')],
    ['#live',t('Open application ↗','单独打开应用 ↗')]
  ];
  for (const [selector, value] of fixed) q(selector).textContent = value;
  const sourceLabel=config.sourceLabel || t('Reference','参考站'), targetLabel=config.targetLabel || t('Application','应用站');
  [t('Property','项目'),sourceLabel,targetLabel].forEach((s,i)=>q('#pair-table').tHead.rows[0].cells[i].textContent=s);
  q('#device').setAttribute('aria-label',t('Preview device','预览设备'));
  q('.steps').setAttribute('aria-label',t('Study steps','研究步骤'));
  q('.subviews').setAttribute('aria-label',t('Study views','研究视图'));
  if (!scenes.length) {
    q('#empty').textContent = t('Add observed sections to scenes.js to open the board.','在 scenes.js 中填写已观察的板块即可开始。');
    q('#empty').hidden = false;
    return;
  }
  q('.board').hidden = false;
  const media = q('#media'), inspector = q('#inspector'), picker = q('#scene-picker'), devicePicker = q('#device');
  const hasTablet = scenes.some(s => s.tablet || window.pageStudyMeasurements?.[s.id]?.tablet);
  const devices = hasTablet ? ['desktop','tablet','mobile'] : ['desktop','mobile'];
  const views = ['reference','recording','layout','canvas','application'];
  const known = new Map(scenes.map(scene => [scene.id,scene]));
  const memory = new Map();
  let state, fit, resizeObserver, currentMarkers = [], currentImage, imageGeometry;
  const unmeasured = t('Not measured','未测');
  const missing = msg => create('p',msg,'missing');
  const unit = (n) => Math.round(n*100)/100;
  const size = (a,n=2) => Array.isArray(a) && a.length === n && a.every(v => typeof v === 'number' && Number.isFinite(v));
  function link(el,url,label) {
    el.hidden = !url;
    if (url) el.href = url; else el.removeAttribute('href');
    if (label) el.textContent = label;
  }
  link(q('#original'),config.source);
  function localData(scene, device) {
    return { ...window.pageStudyMeasurements?.[scene.id]?.[device], ...scene[device] };
  }
  const defaultViewports = { desktop:[1440,900], tablet:[768,1024], mobile:[390,844] };
  function viewportFor(scene, device) {
    for (const candidate of [scene, ...scenes]) {
      const viewport = localData(candidate,device).viewport;
      if (size(viewport) && viewport.every(n=>n>0)) return viewport;
    }
    return defaultViewports[device];
  }
  function defaultDevice(scene) {
    if (!hasTablet) return matchMedia('(max-width:680px)').matches ? 'mobile' : 'desktop';
    let closest = devices[0], smallest = Infinity;
    for (const device of devices) {
      const gap = Math.abs(viewportFor(scene,device)[0] - innerWidth);
      if (gap < smallest) { closest=device;smallest=gap; }
    }
    return closest;
  }
  function anchored(base, id) {
    return base ? base.split('#')[0] + '#' + encodeURIComponent(id) : '';
  }
  function destination(side, scene, key, base, anchor) {
    if (Object.hasOwn(side,key)) return side[key];
    if (Object.hasOwn(scene,key)) return scene[key];
    return anchored(base,anchor || scene.id);
  }
  function readLocation() {
    const params = new URLSearchParams(location.search);
    let hash = location.hash.slice(1);
    try { hash = decodeURIComponent(hash); } catch {}
    const scene = known.get(hash) || scenes[0];
    const fallback = config.referencePage || scenes.some(s => s.reference || devices.some(d=>s[d]?.reference)) ? 'reference' : 'layout';
    return {id:scene.id,view:views.includes(params.get('view'))?params.get('view'):fallback,
      device:devices.includes(params.get('device'))?params.get('device'):defaultDevice(scene),
      element:params.get('element') || ''};
  }
  function writeLocation(replace=false) {
    const url = new URL(location.href);
    url.searchParams.set('view',state.view);
    url.searchParams.set('device',state.device);
    if (state.element) url.searchParams.set('element',state.element); else url.searchParams.delete('element');
    url.hash = encodeURIComponent(state.id);
    if (url.href !== location.href) history[replace?'replaceState':'pushState'](null,'',url.href);
  }
  function go(update) {
    const next = { ...state,...update };
    if (next.id !== state.id || next.device !== state.device) next.element = memory.get(next.id+'/'+next.device) || '';
    state = next;
    render();
    writeLocation();
  }
  function pick(id,commit,reveal=false) {
    state.element = id;
    memory.set(state.id+'/'+state.device,id);
    showPair();
    if(reveal) revealMarker();
    if (commit) writeLocation();
  }
  scenes.forEach((s,i) => {
    picker.add(new Option(s.title,s.id));
    const b = create('button'); b.type='button'; b.dataset.scene=s.id;
    const thumbnail=['desktop','mobile','tablet'].map(d=>localData(s,d).image).find(Boolean);
    if(thumbnail){
      const img=create('img');img.src=thumbnail;img.alt='';img.loading='lazy';img.onerror=()=>img.remove();b.append(img);
    }
    b.append(create('span',String(i+1).padStart(2,'0'),'ordinal'),create('span',s.title));
    b.onclick=()=>go({id:s.id}); q('.outline nav').append(b);
  });
  devices.forEach(d=>devicePicker.add(new Option(labels[d],d)));
  const previous=q('#scene-previous'),nextScene=q('#scene-next');
  if(previous && nextScene){
    previous.textContent=t('Previous','上一个');nextScene.textContent=t('Next','下一个');
    previous.onclick=()=>go({id:scenes[picker.selectedIndex-1].id});
    nextScene.onclick=()=>go({id:scenes[picker.selectedIndex+1].id});
  }
  picker.onchange=()=>go({id:picker.value});
  devicePicker.onchange=()=>go({device:devicePicker.value});
  for (const [selector,view] of Object.entries({'#interactive':'reference','#reference':'reference','#motion':'recording','#layout':'layout','#markers':'layout','#canvas':'canvas','#apply':'application'})) {
    q(selector).onclick=()=>go({view});
  }
  q('#marker-select').onchange=e=>pick(e.target.value,true,true);
  addEventListener('popstate',()=>{state=readLocation();render();});
  addEventListener('hashchange',()=>{const next=readLocation();if(next.id!==state.id){state=next;render();}});
  addEventListener('resize',()=>fit?.());
  // Enable this flow only in boards with the bundled markup. Existing custom inspectors own their controls.
  const locateButton=q('#pair-locate'), handoffStatus=q('#handoff-status');
  const channel='extract-taste:locate';
  let handoff, sequence=0;
  function say(text) {
    if (!handoffStatus) return;
    handoffStatus.hidden=!text;handoffStatus.textContent=text;
  }
  function endHandoff() {
    if(handoff){clearInterval(handoff.poll);clearTimeout(handoff.timeout);handoff=null;}
  }
  if(locateButton && handoffStatus) {
    locateButton.textContent=t('Locate this element in 03','在 03 中定位这个元素');
    const results={
      located:t('Highlighted in the application.','已在英文页中高亮对应元素。'),
      interrupted:t('Stopped locating after your input.','已根据你的操作停止自动定位。'),
      ambiguous:t('Several visible elements match. Check the selector for this state.','同一状态下有多个可见匹配项，请核对元素定位。'),
      missing:t('The measured target did not appear in this section and state.','这个板块和状态下未出现对应元素。'),
      invalid:t('The measured target selector is invalid.','配置的目标选择器无效。'),
      obscured:t('The target is clipped, covered or has unloaded media.','目标仍有裁切、遮挡或未加载的图片。'),
      unstable:t('The target moved during the layout check.','回读期间位置仍在变化。'),
      unavailable:t('The application did not confirm element location. Check its locator script and entry.','英文页未确认元素定位，请核对定位脚本与页面入口。')
    };
    locateButton.onclick=()=>{
      const mark=currentMarkers.find(m=>m.id===state.element);
      const selector=mark?.target?.selector;
      if(!selector)return;
      go({view:'application'});
      const frame=q('#application-frame');
      if(!frame)return;
      const url=new URL(frame.src);
      let anchor=url.hash.slice(1);
      try{anchor=decodeURIComponent(anchor);}catch{}
      const request=String(++sequence);
      const job={frame,request,origin:url.origin,localFile:url.protocol==='file:'};handoff=job;
      const send=()=>frame.contentWindow?.postMessage({channel,type:'locate',request,anchor,selector,elementId:mark.id},job.localFile?'*':url.origin);
      job.poll=setInterval(send,200);
      job.timeout=setTimeout(()=>{if(handoff===job){endHandoff();say(results.unavailable);}},10000);
      say(t('Locating the measured element…','正在定位实测元素…'));send();
    };
    addEventListener('message',event=>{
      const msg=event.data;
      if(!handoff || msg?.channel!==channel || msg.request!==handoff.request ||
          event.source!==handoff.frame.contentWindow || !(event.origin===handoff.origin || (handoff.localFile && event.origin==='null')))return;
      if(msg.status==='accepted'){clearInterval(handoff.poll);return;}
      if(Object.hasOwn(results,msg.status)){endHandoff();say(results[msg.status]);}
    });
  }
  function preview(url, viewport, id, title) {
    const stage = create('div',undefined,'reference-stage'), frame=create('iframe');
    frame.id=id; frame.title=title; frame.referrerPolicy='no-referrer'; frame.src=url;
    stage.append(frame); media.append(stage);
    const [w,h]=viewport;
    fit=()=>{
      if (!stage.clientWidth) return;
      const compact = config.previewFit==='contain' || w<800;
      const scale=Math.min(stage.clientWidth/w,compact?Math.max(200,innerHeight*.76)/h:1,1);
      frame.style.width=w+'px';frame.style.height=h+'px';frame.style.marginLeft=-(w*scale/2)+'px';
      frame.style.transform='scale('+scale+')';stage.style.height=Math.ceil(h*scale)+'px';
    };
    resizeObserver=new ResizeObserver(fit);resizeObserver.observe(stage);fit();
  }
  function recording(side,scene) {
    if (!side.video) {media.append(missing(t('No recording captured for this section and device.','这个板块与设备尚无对照录屏。')));return;}
    const container=create('div',undefined,'clip'), video=create('video');
    video.controls=true;video.muted=true;video.loop=true;video.playsInline=true;video.preload='metadata';
    video.setAttribute('aria-label',scene.title+' — '+labels.recording);video.src=side.video;
    video.addEventListener('error',()=>container.replaceChildren(missing(t('The recorded media could not be loaded.','无法加载录屏文件。'))));
    container.append(video);media.append(container);
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches)video.play().catch(()=>{});
  }
  function canvas(url, title) {
    if (!url) {media.append(missing(t('No component canvas is linked to this section.','这个板块尚未关联组件画布。')));return;}
    const host=create('div',undefined,'canvas-stage'),frame=create('iframe');
    frame.id='canvas-frame';frame.title=title+' — '+labels.canvas;frame.src=url;host.append(frame);media.append(host);
  }
  function render() {
    endHandoff();say('');
    const scene=known.get(state.id),side=localData(scene,state.device),view=state.view;
    const ref=destination(side,scene,'reference',config.referencePage,scene.referenceAnchor);
    const app=destination(side,scene,'live',config.applicationPage,scene.applicationAnchor);
    const board=Object.hasOwn(scene,'canvas')?scene.canvas:config.canvas;
    q('article').dataset.view=view;
    q('#scene-title').textContent=scene.title;picker.value=state.id;devicePicker.value=state.device;
    if(previous && nextScene){previous.disabled=picker.selectedIndex===0;nextScene.disabled=picker.selectedIndex===scenes.length-1;}
    for (const b of q('.outline nav').children) b.setAttribute('aria-current',String(b.dataset.scene===state.id));
    const isSource=view==='reference'||view==='recording',isStudy=view==='layout'||view==='canvas';
    for(const [selector,pressed] of [['#interactive',isSource],['#layout',isStudy],['#apply',view==='application']])q(selector).setAttribute('aria-pressed',String(pressed));
    for(const [selector,key,visible] of [['#reference','reference',isSource],['#motion','recording',isSource],['#markers','layout',isStudy],['#canvas','canvas',isStudy && (board || view==='canvas')]]){
      const b=q(selector);b.hidden=!visible;b.setAttribute('aria-pressed',String(view===key));
    }
    q('.subviews').hidden=view==='application';
    inspector.hidden=true;currentMarkers=[];currentImage=null;imageGeometry=null;
    resizeObserver?.disconnect();fit=null;
    media.querySelector('video')?.pause();media.replaceChildren();
    q('#observed').textContent=(view==='recording'&&side.trigger) || scene.observation || '';
    q('#application').textContent=scene.application || '';
    q('#evidence').hidden=!scene.evidence;q('#evidence p').textContent=scene.evidence || '';
    link(q('#live'),app);
    link(q('#standalone'),isSource?ref:view==='canvas'?board:'',view==='canvas'?t('Open canvas ↗','单独打开画布 ↗'):t('Open interactive reference ↗','单独打开交互参考 ↗'));
    if(view==='reference' || view==='application'){
      const source=view==='reference',url=source?ref:app;
      if(url)preview(url,viewportFor(scene,state.device),source?'reference-frame':'application-frame',scene.title+' — '+labels[view]);
      else media.append(missing(source?t('No interactive reference is linked for this section.','这个板块尚未关联交互参考。'):t('No application page is linked for this section.','这个板块尚未关联应用页面。')));
    }else if(view==='recording')recording(side,scene);
    else if(view==='canvas')canvas(board,scene.title);
    else imageMap(side,scene);
    window.pageStudyEvidence?.render({media,config,scene,device:state.device,view,side,viewport:viewportFor(scene,state.device)});
  }
  function imageMap(side, scene) {
    currentMarkers=Array.isArray(side.markers)?side.markers.filter(m=>m?.id && m.label):[];
    imageGeometry=size(side.imageSize)&&side.imageSize.every(n=>n>0)?side.imageSize:null;
    if(side.image){
      const scroll=create('div',undefined,'map-scroll'),figure=create('figure',undefined,'map-picture'),img=create('img');
      currentImage=figure;
      figure.classList.toggle('phone',state.device==='mobile');
      img.alt=side.alt || scene.title+' — '+labels[state.device];
      img.onload=()=>{
        if(currentImage!==figure)return;
        if(imageGeometry && Math.abs((img.naturalWidth/img.naturalHeight)/(imageGeometry[0]/imageGeometry[1])-1)>.02){
          figure.dataset.mismatch='true';showPair();
        }else drawMarkers();
      };
      img.onerror=()=>{
        if(currentImage!==figure)return;
        currentImage=null;scroll.replaceChildren(missing(t('The captured image could not be loaded.','无法加载原图。')));showPair();
      };
      figure.append(img);scroll.append(figure);media.append(scroll);img.src=side.image;
      const caption=create('div',undefined,'map-caption'),open=create('a',t('Open full image ↗','打开完整原图 ↗'));
      open.href=side.image;open.target='_blank';open.rel='noopener';
      caption.append(create('span',imageGeometry?imageGeometry.join(' × ')+' CSS px':labels[state.device]),open);media.append(caption);
      if(currentMarkers.length){
        const quick=create('button',undefined,'map-quick');quick.type='button';
        quick.onclick=()=>{const title=q('#pair-title');title.tabIndex=-1;title.focus();};
        media.append(quick);
      }
    }else media.append(missing(t('No screenshot captured for this section and device.','这个板块与设备尚无原图。')));
    if(!currentMarkers.length){media.append(missing(t('No element measurements supplied for this section and device.','这个板块与设备尚无元素量测。')));return;}
    inspector.hidden=false;
    const select=q('#marker-select');select.replaceChildren();
    currentMarkers.forEach((m,i)=>select.add(new Option((i+1)+' · '+m.label,m.id)));
    if(!currentMarkers.some(m=>m.id===state.element))state.element=currentMarkers[0].id;
    memory.set(state.id+'/'+state.device,state.element);
    showPair();
  }
  function drawMarkers() {
    const figure=currentImage;
    if(!figure || !imageGeometry || figure.dataset.mismatch) return;
    const [w,h]=imageGeometry, boxes=[];
    currentMarkers.forEach((m,i)=>{
      if(!size(m.rect,4)||m.rect[2]<=0||m.rect[3]<=0)return;
      const [x,y,bw,bh]=m.rect,left=Math.max(x,0),top=Math.max(y,0),right=Math.min(w,x+bw),bottom=Math.min(h,y+bh);
      if(right<=left || bottom<=top)return;
      const b=create('button',undefined,'hotspot');b.type='button';b.dataset.marker=m.id;
      b.title=(i+1)+' · '+m.label;b.setAttribute('aria-label',b.title);
      b.style.left=left/w*100+'%';b.style.top=top/h*100+'%';
      b.style.width=(right-left)/w*100+'%';b.style.height=(bottom-top)/h*100+'%';
      b.append(create('span',String(i+1)));b.onclick=()=>pick(m.id,true);
      boxes.push({b,area:bw*bh});
    });
    boxes.sort((a,b)=>b.area-a.area).forEach(entry=>figure.append(entry.b));
    const outline=create('div',undefined,'selection');outline.setAttribute('aria-hidden','true');figure.append(outline);
    showPair();
    revealMarker();
  }
  function revealMarker(){
    const marker=currentImage?.querySelector('.hotspot[aria-pressed=true]');
    if(!marker)return;
    const scroll=currentImage.parentElement,viewport=scroll.getBoundingClientRect(),box=marker.getBoundingClientRect();
    if(box.top<viewport.top || box.bottom>viewport.bottom){
      scroll.scrollTop+=box.top-viewport.top-Math.max(8,(scroll.clientHeight-box.height)/2);
    }
  }
  const standard=[
    ['font-family','Font family','字体'],['font-size','Font size','字号'],['font-weight','Font weight','字重'],
    ['line-height','Line height','行高'],['letter-spacing','Letter spacing','字距'],['display','Display','布局'],
    ['width','Width','宽度'],['height','Height','高度'],['margin','Margin','外边距'],['padding','Padding','内边距'],['gap','Gap','间隔']
  ];
  function measuredValue(node,property) {
    if(node===null)return t('No counterpart','无对应元素');
    const value=node?.values?.[property];
    return value===undefined || value===null || value==='' ? unmeasured : String(value);
  }
  function identity(node) {
    if(node===null)return t('No counterpart','无对应元素');
    if(!node)return unmeasured;
    return [node.label,node.selector,node.state].filter(Boolean).join(' · ') || unmeasured;
  }
  function showPair() {
    const m=currentMarkers.find(mark=>mark.id===state.element);
    if(!m)return;
    if(locateButton){
      const scene=known.get(state.id);
      const app=destination(localData(scene,state.device),scene,'live',config.applicationPage,scene.applicationAnchor);
      locateButton.hidden=!(app && m.target?.selector);
    }
    q('#marker-select').value=m.id;q('#pair-title').textContent=m.label;
    let hit;
    for(const b of currentImage?.querySelectorAll('.hotspot') || []){
      const selected=b.dataset.marker===m.id;b.setAttribute('aria-pressed',String(selected));if(selected)hit=b;
    }
    const outline=currentImage?.querySelector('.selection');
    if(outline){
      outline.hidden=!hit;
      if(hit)for(const p of ['left','top','width','height'])outline.style[p]=hit.style[p];
    }
    const messages=[];
    if(size(m.rect,4))messages.push(t('x, y, width, height','左、上、宽、高')+' · '+m.rect.map(unit).join(', ')+' px');
    else messages.push(t('Image bounds not measured.','原图位置未测。'));
    if(currentImage?.dataset.mismatch)messages.push(t('Image proportions differ from the coordinate space; overlay unavailable.','原图与量测坐标的比例不同，无法叠加。'));
    else if(currentImage&&!imageGeometry)messages.push(t('Image coordinate space not supplied.','未提供原图的量测坐标范围。'));
    else if(currentImage&&imageGeometry&&size(m.rect,4)){
      const [x,y,w,h]=m.rect,[iw,ih]=imageGeometry;
      if(x>=iw||y>=ih||x+w<=0||y+h<=0)messages.push(t('Outside the captured image.','位于截图外。'));
      else if(x<0||y<0||x+w>iw||y+h>ih)messages.push(t('Partly outside the captured image.','部分超出截图。'));
    }
    if(m.note)messages.push(m.note);
    q('#pair-status').textContent=messages.join(' · ');
    const body=q('#pair-table').tBodies[0];body.replaceChildren();
    function row(label,left,right){
      const tr=create('tr'),th=create('th',label);th.scope='row';tr.append(th,create('td',left),create('td',right));body.append(tr);
    }
    row(t('Element','元素'),identity(m.source),identity(m.target));
    const keys=new Set([...Object.keys(m.source?.values||{}),...Object.keys(m.target?.values||{})]);
    const quick=media.querySelector('.map-quick');
    if(quick){
      const property=standard.find(([key])=>key==='font-size'&&keys.has(key)) || standard.find(([key])=>key==='width'&&keys.has(key));
      quick.textContent=property
        ? m.label+' · '+t(property[1],property[2])+' · '+measuredValue(m.source,property[0])+' → '+measuredValue(m.target,property[0])+' ↓'
        : m.label+' · '+t('View measurements ↓','查看量测 ↓');
      quick.title=sourceLabel+' → '+targetLabel;
    }
    // Keep the basic typography and box metrics explicit, even with incomplete evidence.
    const basics=['font-family','font-size','line-height','width','margin','padding'];
    for(const [key,en,zh] of standard)if(basics.includes(key)||keys.has(key)){
      row(t(en,zh),measuredValue(m.source,key),measuredValue(m.target,key));keys.delete(key);
    }
    for(const key of keys)row(key,measuredValue(m.source,key),measuredValue(m.target,key));
  }
  state=readLocation();render();writeLocation(true);
})();

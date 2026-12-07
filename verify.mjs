// Compare rendered text and boxes; test a local reference interaction and its separate recording.
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {dirname,relative,resolve,sep} from 'node:path'
import {pathToFileURL} from 'node:url'
import {checkGallery,validateGalleries} from './gallery.mjs'

const typography = ['font-family','font-size','font-weight','font-style','font-stretch','font-variation-settings','line-height','letter-spacing','color','text-transform','text-align']
const box = ['display','box-sizing','width','height','min-width','max-width','min-height','max-height','margin-top','margin-right','margin-bottom','margin-left','padding-top','padding-right','padding-bottom','padding-left','row-gap','column-gap','align-items','justify-content','grid-template-columns','border-radius']
function address(input,folder) {
  return new URL(input,pathToFileURL(resolve(folder)+sep)).href
}
function inspectRole({selector,properties,kind,region,capture}) {
  const visible = el => {
    const r=el.getBoundingClientRect()
    return el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}) && r.width>0 && r.height>0
  }
  function rendered(query) {
    try {return [...document.querySelectorAll(query)].filter(visible)}
    catch {return []}
  }
  const matches=rendered(selector)
  if (matches.length!==1) return {error:'Expected one rendered element for '+selector+', found '+matches.length}
  const el=matches[0], css=getComputedStyle(el), r=el.getBoundingClientRect()
  const ownsText=Array.from(el.childNodes).some(n=>{
    if(n.nodeType!==3||!n.textContent.trim())return false
    const range=document.createRange();range.selectNodeContents(n)
    return [...range.getClientRects()].some(box=>box.width>0&&box.height>0)
  })
  if(kind==='text'&&!ownsText&&!el.matches('input,textarea,select')) return {error:'No direct rendered text. Select the leaf that paints the glyphs.'}
  const native=el.matches('input,textarea,select'),placeholder=el.matches('input:placeholder-shown,textarea:placeholder-shown')
  const sample=el.type==='password'?'':native?(placeholder?el.placeholder:el.selectedOptions?.[0]?.label||el.value):el.innerText
  if(kind==='text'&&native&&!sample?.trim())return {error:'This control displays no text; compare it as a box.'}
  const placeholderStyle=placeholder?getComputedStyle(el,'::placeholder'):null
  const paintKeys=/^(font-|text-|line-height$|letter-spacing$|color$)/
  const result={tag:el.localName,sample:(sample||'').trim().slice(0,80),css:Object.fromEntries(properties.map(k=>[k,(placeholderStyle&&paintKeys.test(k)?placeholderStyle:css).getPropertyValue(k)])),size:[r.width,r.height],contentWidth:document.documentElement.clientWidth}
  if(region) {
    const regions=rendered(region), parent=regions[0]
    if(regions.length!==1) result.geometryError='Expected a unique rendered sourceRegion, found '+regions.length
    else if(!parent.contains(el)||parent.getClientRects().length!==1) result.geometryError='sourceRegion must be the element or a single-box rendered ancestor.'
    else {
      const area=parent.getBoundingClientRect(),epsilon=.02
      if(r.left<area.left-epsilon||r.top<area.top-epsilon||r.right>area.right+epsilon||r.bottom>area.bottom+epsilon) result.geometryError='Measured element extends outside its sourceRegion.'
      else {
        result.regionSize=[area.width,area.height];result.rect=[r.left-area.left,r.top-area.top,r.width,r.height]
        if(capture){
          result.clip={x:area.left+scrollX,y:area.top+scrollY,width:area.width,height:area.height,scale:1}
          for(let n=parent;n&&n!==document.scrollingElement;n=n.parentElement){
            const css=getComputedStyle(n)
            if(['fixed','sticky'].includes(css.position) ||
               (['auto','scroll','overlay'].includes(css.overflowY)&&n.scrollHeight>n.clientHeight+1) ||
               (['auto','scroll','overlay'].includes(css.overflowX)&&n.scrollWidth>n.clientWidth+1)){
              result.captureError='Use a manual screenshot for a fixed/sticky region or nested scroll surface.';break
            }
          }
          if(area.width>16384||area.height>16384||area.width*area.height>32e6)
            result.captureError='Region exceeds the automatic capture size limit; supply a manual image.'
          if(result.clip.x<0||result.clip.y<0) result.captureError='Region extends above or left of the page capture surface.'
        }
      }
    }
  }
  return result
}
async function openPage(api,width,height,isMobile,url,job) {
  return api.withPage(async(send,events)=>{
    await api.viewport(send,width,height,isMobile)
    await api.go(send,events,url)
    await api.evaluate(send,'Promise.race([document.fonts.ready.then(()=>true),new Promise(r=>setTimeout(r,3500))])')
    await api.sleep(500)
    const nav=await api.evaluate(send,"({url:location.href,status:performance.getEntriesByType('navigation')[0]?.responseStatus||null,error:document.documentURI.startsWith('chrome-error:')})")
    if(nav.error||nav.status>=400)throw new Error('Could not load '+url+' (HTTP '+nav.status+')')
    return job(send)
  },{nativeScrollbars:true})
}
// Viewport captures preserve classic scrollbars. Chromium's beyond-viewport clip
// can temporarily re-layout a 753px content column to 768px, changing line wraps.
async function captureRegion(send,api,clip) {
  const original=await api.evaluate(send,'[scrollX,scrollY]'),tiles=[]
  const scroll=async y=>api.evaluate(send,`(async()=>{scrollTo({top:${y},behavior:'instant'});await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))})()`)
  let offset=0
  try{
    while(offset<clip.height-.001){
      const pos=await api.evaluate(send,'({x:scrollX,y:scrollY,w:innerWidth,h:innerHeight,cw:document.documentElement.clientWidth,ch:document.documentElement.clientHeight,docH:document.scrollingElement.scrollHeight})')
      let top=clip.y+offset-pos.y
      if(top<-.02||top>=pos.ch-.02 || (offset===0&&clip.height<=pos.ch&&top+clip.height>pos.ch)){
        await scroll(Math.floor(clip.y+offset))
        pos.y=await api.evaluate(send,'scrollY')
        top=clip.y+offset-pos.y
      }
      const left=clip.x-pos.x,remaining=clip.height-offset,amount=Math.min(remaining,pos.ch-top)
      // scrollHeight and clientHeight are integer CSS pixels; a fractional final
      // border box can end just past the last addressable pixel of the document.
      const atEnd=pos.y+pos.ch>=pos.docH-1
      const destination=atEnd&&remaining-amount<1?remaining:amount
      if(left<-.02||left+clip.width>pos.cw+.02||top<-.02||amount<=.02)
        throw new Error('Could not expose this region inside the main viewport; supply a manual screenshot.')
      const {data}=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})
      tiles.push({data,x:left,y:top,w:pos.w,h:pos.h,amount,destination,offset})
      offset+=destination
    }
  }finally{await scroll(original[1])}
  async function compose({tiles,clip}){
    const canvas=new OffscreenCanvas(Math.max(1,Math.round(clip.width)),Math.max(1,Math.round(clip.height))),ctx=canvas.getContext('2d')
    for(const t of tiles){
      const bytes=Uint8Array.from(atob(t.data),c=>c.charCodeAt(0))
      const frame=await createImageBitmap(new Blob([bytes],{type:'image/png'}))
      const sx=frame.width/t.w,sy=frame.height/t.h,dy=canvas.height/clip.height
      ctx.drawImage(frame,t.x*sx,t.y*sy,clip.width*sx,t.amount*sy,0,t.offset*dy,canvas.width,t.destination*dy)
      frame.close()
    }
    const blob=await canvas.convertToBlob({type:'image/png'})
    return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onerror=reject;reader.onload=()=>resolve(reader.result.split(',')[1]);reader.readAsDataURL(blob)})
  }
  const data=await api.evaluate(send,'('+compose.toString()+')('+JSON.stringify({tiles,clip})+')')
  return Buffer.from(data,'base64')
}
async function measureSide(side,config,width,height,mobile,api,folder,reportPath) {
  return openPage(api,width,height,mobile,address(config[side],folder),async send=>{
    const root=(await send('DOM.getDocument')).root.nodeId
    await send('DOM.enable');await send('CSS.enable')
    const result=[]
    for(const role of config.roles) {
      const properties=[...new Set([...typography,...box,...(role.compare||[])])]
      const selector=role[side]
      const args={selector,properties,kind:role.kind,region:side==='source'?role.sourceRegion:undefined,capture:side==='source'&&Boolean(config.captureRegions)}
      const value=await api.evaluate(send,'('+inspectRole.toString()+')('+JSON.stringify(args)+')')
      if(!value.error&&role.kind==='text') {
        const {nodeId}=await send('DOM.querySelector',{nodeId:root,selector})
        // If the selector also finds a hidden responsive twin, get the exact visible node.
        const all=await send('DOM.querySelectorAll',{nodeId:root,selector})
        let selected=nodeId
        if(all.nodeIds.length>1) {
          for(const id of all.nodeIds){
            const {object}=await send('DOM.resolveNode',{nodeId:id})
            const status=await send('Runtime.callFunctionOn',{objectId:object.objectId,functionDeclaration:'function(){return this.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})&&this.getBoundingClientRect().width>0&&this.getBoundingClientRect().height>0}',returnByValue:true})
            if(status.result.value){selected=id;break}
          }
        }
        let {fonts}=await send('CSS.getPlatformFontsForNode',{nodeId:selected})
        if(!fonts.length&&value.tag==='textarea'){
          const {node}=await send('DOM.describeNode',{nodeId:selected,depth:-1,pierce:true})
          const descendants=(node.shadowRoots||[]).flatMap(root=>root.children||[])
          for(let i=0;i<descendants.length&&!fonts.length;i++){
            const child=descendants[i]
            descendants.push(...(child.children||[]))
            if(child.nodeType!==1)continue
            const {nodeIds}=await send('DOM.pushNodesByBackendIdsToFrontend',{backendNodeIds:[child.backendNodeId]})
            if(nodeIds[0])({fonts}=await send('CSS.getPlatformFontsForNode',{nodeId:nodeIds[0]}))
          }
        }
        value.actualFonts=fonts.map(f=>({face:f.postScriptName,glyphs:f.glyphCount}))
      }
      result.push(value)
    }
    if(side==='source'&&config.captureRegions) {
      const dir=resolve(folder,config.captureRegions)
      mkdirSync(dir,{recursive:true})
      const scenes=[...new Set(config.roles.filter(role=>role.scene).map(role=>role.scene))]
      for(const [ordinal,scene] of scenes.entries()){
        const entries=config.roles.map((role,i)=>({role,value:result[i]})).filter(e=>e.role.scene===scene)
        const valid=entries.filter(e=>e.value.clip)
        if(!valid.length)continue
        const clip=valid[0].value.clip
        const changed=(a,b)=>!b||a.length!==b.length||a.some((v,i)=>Math.abs(v-b[i])>.02)
        const assess=async()=>{
          for(const {role,value} of valid){
            const args={selector:role.source,properties:[],kind:role.kind,region:role.sourceRegion,capture:true}
            const now=await api.evaluate(send,'('+inspectRole.toString()+')('+JSON.stringify(args)+')')
            if(now.captureError) return now.captureError
            if(!now.clip||changed([clip.x,clip.y,clip.width,clip.height],[now.clip.x,now.clip.y,now.clip.width,now.clip.height])||changed(value.rect,now.rect))
              return 'Geometry changed between measurement and screenshot. Capture a stable state or provide a manual image.'
          }
        }
        let reason=valid.find(e=>e.value.captureError)?.value.captureError||await assess()
        let capture
        if(!reason){
          try {
            const png=await captureRegion(send,api,clip)
            reason=await assess()
            if(!reason){
              const path=resolve(dir,'region-'+(ordinal+1)+'-'+width+'x'+height+'.png')
              writeFileSync(path,png)
              capture={src:relative(dirname(resolve(reportPath)),path).split(sep).join('/'),width:png.readUInt32BE(16),height:png.readUInt32BE(20)}
            }
          }catch(error){reason='Region screenshot failed: '+error.message}
        }
        for(const {value} of valid){if(reason)value.captureError=reason;else value.capture=capture;delete value.clip}
      }
    }
    return result
  })
}
// IntersectionObserver accounts for overflow clipping and composited visibility.
async function inspectPlayback(selector) {
  const deadline=performance.now()+7000
  const firstSamples=new WeakMap()
  let lastSource=null
  while(performance.now()<deadline) {
    const candidates=[...document.querySelectorAll(selector)]
    for(const [index,v] of candidates.entries()) {
      if(!(v instanceof HTMLVideoElement)||v.closest('[inert]')||!v.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})) continue
      const visible=await new Promise(resolve=>{
        const tracks='isVisible' in IntersectionObserverEntry.prototype
        const observer=new IntersectionObserver(([entry])=>{
          observer.disconnect()
          const r=entry.intersectionRect
          resolve({width:r.width,height:r.height,clear:tracks&&entry.isVisible})
        },tracks?{trackVisibility:true,delay:100}:{})
        observer.observe(v)
      })
      if(!visible.width||!visible.height||v.readyState<2||v.paused) continue
      const frames=v.getVideoPlaybackQuality().totalVideoFrames
      const first=firstSamples.get(v)
      lastSource=v.currentSrc
      if(!first||first.src!==v.currentSrc)firstSamples.set(v,{src:v.currentSrc,time:v.currentTime,frames})
      else if(v.currentTime!==first.time&&frames>first.frames)
        return {playing:true,src:v.currentSrc,decodedFrames:frames-first.frames,index,clear:visible.clear,videoWidth:v.videoWidth,videoHeight:v.videoHeight}
    }
    await new Promise(r=>setTimeout(r,120))
  }
  return {playing:false,src:lastSource,reason:'No video visible in the initial viewport advanced its clock and decoded frames before user input.'}
}

// A partially covered video can still be visible. In a fresh headless tab, change only
// the video's painted pixels. An opaque overlay stays the same in both screenshots.
async function checkPaint(send,api,selector,index,threshold=96) {
  const node='document.querySelectorAll('+JSON.stringify(selector)+')['+index+']'
  const original=await api.evaluate(send,'(e=>({inline:e.style.getPropertyValue("filter"),priority:e.style.getPropertyPriority("filter"),computed:getComputedStyle(e).filter}))('+node+')')
  const base=original.computed==='none'?'':original.computed+' '
  async function capture(filter) {
    await api.evaluate(send,'(async e=>{e.style.setProperty("filter",'+JSON.stringify(base+filter)+',"important");await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))})('+node+')')
    return (await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})).data
  }
  let dark,light
  try {
    dark=await capture('brightness(0)')
    light=await capture('brightness(0) invert(1)')
  } finally {
    await api.evaluate(send,'(e=>{if(e)e.style.setProperty("filter",'+JSON.stringify(original.inline)+','+JSON.stringify(original.priority)+')})('+node+')')
  }
  function comparePaint(element,images,threshold) {
    return (async()=>{
      const r=element.getBoundingClientRect()
      const left=Math.max(0,r.left),right=Math.min(innerWidth,r.right),top=Math.max(0,r.top),bottom=Math.min(innerHeight,r.bottom)
      if(right<=left||bottom<=top)return false
      const samples=[]
      for(const data of images){
        const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0))
        const frame=await createImageBitmap(new Blob([bytes],{type:'image/png'}))
        const canvas=new OffscreenCanvas(48,48),ctx=canvas.getContext('2d',{willReadFrequently:true})
        const sx=frame.width/innerWidth,sy=frame.height/innerHeight
        ctx.drawImage(frame,left*sx,top*sy,(right-left)*sx,(bottom-top)*sy,0,0,48,48)
        frame.close()
        samples.push(ctx.getImageData(0,0,48,48).data)
      }
      let changed=0
      for(let i=0;i<samples[0].length;i+=4) {
        if([0,1,2].every(c=>samples[1][i+c]-samples[0][i+c]>threshold)) changed++
      }
      return changed>=12
    })()
  }
  return api.evaluate(send,'('+comparePaint.toString()+')('+node+','+JSON.stringify([dark,light])+','+threshold+')')
}
async function checkEntry(entry,width,height,mobile,api,folder) {
  return openPage(api,width,height,mobile,address(entry.url,folder),async send=>{
    const result=await api.evaluate(send,'('+inspectPlayback.toString()+')('+JSON.stringify(entry.selector)+')')
    if(!result.playing)return result
    const {index,clear,videoWidth,videoHeight,...motion}=result
    if(!clear&&!await checkPaint(send,api,entry.selector,index))return {...motion,playing:false,reason:'The frame clock advanced, but the initial viewport did not show the video surface.'}
    if(entry.fullViewport===true){
      // Each encoded axis may be rounded by one pixel when a viewport is scaled.
      const aspectMatches=videoWidth>0 && videoHeight>0 && Math.abs(videoWidth*height-videoHeight*width)<=width+height
      motion.fullViewport={viewport:[width,height],video:[videoWidth,videoHeight],aspectMatches}
      if(!aspectMatches)motion.reason='The decoded recording aspect ratio differs from the configured capture viewport.'
    }
    return motion
  })
}
// Exercise a declared control on a local reference. The original site stays read-only.
async function checkInteraction(entry,width,height,mobile,api,folder) {
  const local=url=>{const u=new URL(url);return u.protocol==='file:'||(['http:','https:'].includes(u.protocol)&&['localhost','127.0.0.1','[::1]'].includes(u.hostname))}
  const url=address(entry.url,folder)
  if(!local(url)||!entry.control||!entry.attribute||entry.before===undefined||entry.after===undefined||entry.before===entry.after)return {passed:false,reason:'Specify a local entry, a control and two distinct attribute states.'}
  return openPage(api,width,height,mobile,url,async send=>{
    let context, frameBox=null,frameViewport
    if(entry.frame){
      const owner=await api.evaluate(send,`(sel=>{const e=document.querySelector(sel);if(!(e instanceof HTMLIFrameElement)||!e.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}))return null;const r=e.getBoundingClientRect();return {url:e.src,left:r.x,top:r.y,width:r.width,height:r.height,layoutWidth:e.offsetWidth,layoutHeight:e.offsetHeight}})(${JSON.stringify(entry.frame)})`)
      if(!owner||!local(owner.url)||!owner.width||!owner.height)return {passed:false,reason:'No visible local reference iframe at entry.'}
      await send('DOM.enable');const {root}=await send('DOM.getDocument',{depth:0});const {nodeId}=await send('DOM.querySelector',{nodeId:root.nodeId,selector:entry.frame});const {node}=await send('DOM.describeNode',{nodeId});
      if(!node.frameId)return {passed:false,reason:'The reference frame has no loaded document.'}
      const tree=(await send('Page.getFrameTree')).frameTree.childFrames?.find(f=>f.frame.id===node.frameId)
      if(!tree||!local(tree.frame.url))return {passed:false,reason:'The frame did not load a local source page.'}
      context=(await send('Page.createIsolatedWorld',{frameId:node.frameId,worldName:'local-reference-check'})).executionContextId;frameBox=owner
      const measured=await send('Runtime.evaluate',{contextId:context,expression:'({width:innerWidth,height:innerHeight,contentWidth:document.documentElement.clientWidth})',returnByValue:true})
      frameViewport={...measured.result.value,ownerWidth:owner.layoutWidth,ownerHeight:owner.layoutHeight}
      if(!frameViewport.width||Math.abs(frameViewport.width-width)>1)
        return {passed:false,reason:'The local reference iframe is not at the requested CSS viewport width.',expectedWidth:width,frameViewport}
    }
    const wait=ms=>new Promise(r=>setTimeout(r,ms))
    async function inspect(){
      const query=({control,attribute})=>{const matches=[...document.querySelectorAll(control)].filter(e=>e.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})&&e.getBoundingClientRect().width);if(matches.length!==1)return null;const el=matches[0];if(el.closest('a[href],form')||el.matches('[type=submit]'))return null;const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;return {state:el.getAttribute(attribute),x,y,hit:el.contains(document.elementFromPoint(x,y))}}
      const response=await send('Runtime.evaluate',{expression:'('+query+')('+JSON.stringify(entry)+')',returnByValue:true,...(context?{contextId:context}:{})});return response.result.value
    }
    const before=await inspect();if(!before?.hit||before.state!==entry.before)return {passed:false,reason:'Initial control is missing, covered, or in a different state.',before}
    let {x,y}=before
    if(frameBox){x=frameBox.left+x*frameBox.width/frameBox.layoutWidth;y=frameBox.top+y*frameBox.height/frameBox.layoutHeight;
      const visible=await api.evaluate(send,`document.elementFromPoint(${x},${y})===document.querySelector(${JSON.stringify(entry.frame)})`);if(!visible)return {passed:false,reason:'The board obstructs the reference control.'}}
    for(const type of ['mouseMoved','mousePressed','mouseReleased'])await send('Input.dispatchMouseEvent',{type,x,y,...(type==='mouseMoved'?{}:{button:'left',clickCount:1})})
    let after;for(let i=0;i<20;i++){after=await inspect();if(after?.state===entry.after)return {passed:true,before:before.state,after:after.state,...(frameViewport?{frameViewport}:{})};await wait(80)}
    return {passed:false,reason:'The declared input did not reach the expected state.',before:before.state,after:after?.state}
  })
}

function primaryFace(fonts=[]) {
  return fonts.reduce((largest,font)=>!largest||font.glyphs>largest.glyphs?font:largest,null)?.face
}
export async function verify(specPath,output,api) {
  const config=JSON.parse(readFileSync(specPath,'utf8')),folder=dirname(resolve(specPath))
  const text=value=>typeof value==='string'&&value.trim().length>0
  if(!text(config.source)||!text(config.target)||!Array.isArray(config.roles)||!config.roles.length)throw new Error('Specify source, target and at least one matched role.')
  const viewports=config.viewports??[[390,844],[768,1024],[1440,900]]
  if(!Array.isArray(viewports)||!viewports.length||viewports.some(v=>!Array.isArray(v)||v.length!==2||v.some(n=>!Number.isSafeInteger(n)||n<=0)))throw new Error('viewports must contain at least one positive integer [width,height] pair.')
  if(config.motionEntry?.fullViewport!==undefined && typeof config.motionEntry.fullViewport!=='boolean')throw new Error('motionEntry.fullViewport must be a boolean.')
  const galleries=validateGalleries(config.galleries,viewports)
  if(config.captureRegions!==undefined&&!text(config.captureRegions))throw new Error('captureRegions must name an output directory.')
  const exported=new Set(),regions=new Map()
  for(const role of config.roles){
    if(!role||!['box','text'].includes(role.kind)||!text(role.source)||!text(role.target))throw new Error('Each role needs a text or box kind and two CSS selectors.')
    if(role.compare!==undefined&&(!Array.isArray(role.compare)||!role.compare.length||!role.compare.every(text)))throw new Error('compare must be a non-empty list of CSS properties.')
    if(role.fontSubstitution!==undefined&&!text(role.fontSubstitution))throw new Error('fontSubstitution must describe the replacement.')
    if(role.viewports!==undefined && (!Array.isArray(role.viewports)||!role.viewports.length||role.viewports.some(v=>!Array.isArray(v)||v.length!==2||!viewports.some(([w,h])=>v[0]===w&&v[1]===h))))throw new Error('role.viewports must be a non-empty subset of the configured [width,height] pairs.')
    const exportKeys=['scene','id','sourceRegion']
    if(exportKeys.some(k=>Object.hasOwn(role,k))){
      if(!exportKeys.every(k=>text(role[k])))throw new Error('A mapped role needs scene, id and sourceRegion together.')
      const key=JSON.stringify([role.scene,role.id])
      if(exported.has(key))throw new Error('Duplicate mapped role '+key)
      exported.add(key)
      if(config.captureRegions&&regions.has(role.scene)&&regions.get(role.scene)!==role.sourceRegion)throw new Error('captureRegions requires one sourceRegion per scene: '+role.scene)
      regions.set(role.scene,role.sourceRegion)
    }
  }
  if(config.captureRegions&&!regions.size)throw new Error('captureRegions needs a mapped role with scene, id and sourceRegion.')
  const report={date:new Date().toISOString(),viewports:[],failures:0}
  for(const [width,height] of viewports) {
    const mobile=width<600
    const roles=config.roles.filter(role=>!role.viewports||role.viewports.some(([w,h])=>w===width&&h===height))
    if(!roles.length&&!config.interactionEntry&&!config.motionEntry&&!galleries.length)throw new Error('No configured role or entry check for '+width+'x'+height)
    const scoped={...config,roles}
    const source=roles.length?await measureSide('source',scoped,width,height,mobile,api,folder,output):[]
    const target=roles.length?await measureSide('target',scoped,width,height,mobile,api,folder):[]
    const rows=roles.map((role,i)=>{
      const a=source[i],b=target[i], differences=[]
      if(a.geometryError)differences.push({issue:a.geometryError})
      if(a.captureError)differences.push({issue:a.captureError})
      if(a.error||b.error)differences.push({issue:a.error||b.error})
      else {
        for(const key of role.compare||(role.kind==='text'?['font-size','font-weight','font-style','letter-spacing','line-height','color']:box)) {
          if(!a.css[key]||!b.css[key])differences.push({key,issue:'Requested CSS property did not yield a computed value on both pages.'})
          else if(a.css[key]!==b.css[key])differences.push({key,source:a.css[key],target:b.css[key]})
        }
        if(role.kind==='box'&&!role.compare && a.size.some((v,i)=>Math.abs(v-b.size[i])>.02))differences.push({key:'rendered-size',source:a.size,target:b.size})
        if(role.kind==='text' && a.css['font-family']!==b.css['font-family']&&!role.fontSubstitution)differences.push({issue:'Document the font substitution or match the family.'})
        if(role.kind==='text'){
          const from=primaryFace(a.actualFonts),to=primaryFace(b.actualFonts)
          if(!from||!to)differences.push({issue:'Could not verify the rendered primary typeface on both pages.'})
          else if(!role.fontSubstitution&&from!==to)differences.push({key:'rendered-primary-font',source:from,target:to})
        }
      }
      if(differences.length)report.failures++
      return {name:role.name,kind:role.kind,...(role.scene?{scene:role.scene,id:role.id,sourceSelector:role.source,targetSelector:role.target,sourceRegion:role.sourceRegion}:{}),source:a,target:b,differences,...(role.fontSubstitution?{fontSubstitution:role.fontSubstitution}:{})}
    })
    const result={width,height,rows}
    if(config.captureRegions){
      const captures=new Map()
      for(const row of rows)if(row.source.capture)captures.set(row.scene,{scene:row.scene,sourceRegion:row.sourceRegion,...row.source.capture,regionSize:row.source.regionSize})
      result.captures=[...captures.values()]
    }
    if(config.interactionEntry){
      result.interaction=await checkInteraction(config.interactionEntry,width,height,mobile,api,folder)
      if(!result.interaction.passed)report.failures++
    }
    if(config.motionEntry){
      result.motion=await checkEntry(config.motionEntry,width,height,mobile,api,folder)
      if(!result.motion.playing || result.motion.fullViewport?.aspectMatches===false)report.failures++
    }
    if(galleries.length){
      result.galleries=[]
      for(const gallery of galleries){
        for(const side of gallery.pages || ['source','target']){
          const url=address(config[side],folder)
          const open=job=>openPage(api,width,height,mobile,url,job)
          const check=await checkGallery(gallery,url,gallery.axis?.[width+'x'+height],mobile,open,api,checkPaint)
          result.galleries.push({name:gallery.name,page:side,...check})
          if(!check.passed)report.failures++
        }
      }
    }
    report.viewports.push(result)
  }
  writeFileSync(resolve(output),JSON.stringify(report,null,2))
  console.log(report.viewports.length+' viewports; '+report.failures+' role, interaction, gallery or recording checks need attention. '+resolve(output))
  if(report.failures)process.exitCode=2
}

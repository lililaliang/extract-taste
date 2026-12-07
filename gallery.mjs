// Run inside an isolated local browser tab. All selectors describe an observed gallery.
export function validateGalleries(entries, viewports) {
  if (entries === undefined) return []
  if (!Array.isArray(entries) || !entries.length) throw new Error('galleries must be a non-empty array when provided.')
  const sizes = viewports.map(([w,h])=>w+'x'+h)
  for (const entry of entries) {
    for (const key of ['name','root','first','next','selected','main']) {
      if (typeof entry?.[key] !== 'string' || !entry[key].trim()) throw new Error('Gallery requires '+key+'.')
    }
    if (entry.first===entry.next) throw new Error('Use distinct selectors for the initial and alternate thumbnails.')
    if (entry.pages!==undefined && (!Array.isArray(entry.pages) || !entry.pages.length ||
        entry.pages.some(side=>!['source','target'].includes(side)) || new Set(entry.pages).size!==entry.pages.length)) {
      throw new Error('Gallery pages must select source, target, or both.')
    }
    if (entry.axis!==undefined && (!entry.axis || typeof entry.axis!=='object' || Array.isArray(entry.axis) ||
        Object.entries(entry.axis).some(([size,axis])=>!sizes.includes(size) || !['horizontal','vertical'].includes(axis)))) {
      throw new Error('Gallery axis maps configured WIDTHxHEIGHT strings to horizontal or vertical.')
    }
  }
  return entries
}

// This function crosses the DevTools protocol boundary and must be self-contained.
function inspectGallery({entry,which,surface,scroll}) {
  const fail = message=>{throw new Error(message)}
  const unique = (parent,selector)=>{
    const matches=parent.querySelectorAll(selector)
    if (matches.length!==1) fail(selector+' matched '+matches.length+' elements. Scope the active variant.')
    return matches[0]
  }
  const local=location.protocol==='file:' || (['http:','https:'].includes(location.protocol) && ['localhost','127.0.0.1','[::1]'].includes(location.hostname))
  if (!local) fail('Gallery clicks require a local study page.')
  const root=unique(document,entry.root), first=unique(root,entry.first), next=unique(root,entry.next)
  const stage=unique(root,entry.main), thumb=which==='first'?first:next
  if(first===next) fail('Both thumbnail selectors identify the same control.')
  const el=surface==='main'?stage:thumb
  if(scroll) {
    el.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'})
    return
  }
  const painted=node=>node.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})
  const r=el.getBoundingClientRect(), size=[r.width,r.height]
  if(!painted(el) || !r.width || !r.height) fail(surface+' is hidden or transparent at '+size.join(' × ')+' CSS px.')
  const a=first.getBoundingClientRect(), b=next.getBoundingClientRect()
  const dx=Math.abs((a.left+a.right-b.left-b.right)/2), dy=Math.abs((a.top+a.bottom-b.top-b.bottom)/2)
  const axis=Math.max(dx,dy)<1 || Math.abs(dx-dy)<1?'undetermined':dx>dy?'horizontal':'vertical'
  // Intersect with viewport and overflow ancestors. Translated sibling slides can have
  // full dimensions while only the active image actually occupies the gallery window.
  function clipped(node) {
    let {left,right,top,bottom}=node.getBoundingClientRect()
    left=Math.max(left,0);top=Math.max(top,0)
    right=Math.min(right,document.documentElement.clientWidth);bottom=Math.min(bottom,innerHeight)
    for(let p=node.parentElement;p;p=p.parentElement){
      const css=getComputedStyle(p),box=p.getBoundingClientRect()
      if(css.overflowX!=='visible'){left=Math.max(left,box.left);right=Math.min(right,box.right)}
      if(css.overflowY!=='visible'){top=Math.max(top,box.top);bottom=Math.min(bottom,box.bottom)}
    }
    return {left,right,top,bottom,area:Math.max(0,right-left)*Math.max(0,bottom-top)}
  }
  const images=el instanceof HTMLImageElement?[el]:Array.from(el.querySelectorAll('img'))
  const candidates=images.filter(painted).map(image=>({image,clip:clipped(image)})).filter(item=>item.clip.area>0).sort((x,y)=>y.clip.area-x.clip.area)
  const candidate=candidates[0]
  if(!candidate || candidates[1]?.clip.area>=candidate.clip.area*.99)fail('Cannot identify one exposed '+surface+' image. Narrow the selector or wait for the transition.')
  const {image,clip}=candidate
  if(!image.complete || !image.naturalWidth || !image.naturalHeight || !image.currentSrc)fail(surface+' image has not loaded.')
  const result={asset:image.currentSrc,imageIndex:[...document.images].indexOf(image),size,axis,
    selected: first.matches(entry.selected) && !next.matches(entry.selected)?'first':
      next.matches(entry.selected) && !first.matches(entry.selected)?'next':'ambiguous'}
  if(surface==='main')return result
  const anchor=thumb.closest('a[href]')
  if(anchor){
    const destination=new URL(anchor.href,location.href)
    const sameDocument=destination.hash && destination.href.split('#')[0]===location.href.split('#')[0]
    const target=anchor.getAttribute('target') || document.querySelector('base[target]')?.target || '_self'
    if(!sameDocument || target.toLowerCase()!=='_self' || anchor.hasAttribute('download'))fail('Gallery links must activate a fragment in the current local tab.')
  }
  const control=thumb.closest('button,input')
  if(thumb.closest('[inert],:disabled,[aria-disabled="true"]') || (control?.form && ['submit','image'].includes(control.type)))
    fail('Gallery test needs an enabled local thumbnail control.')
  for(const [fx,fy] of [[.5,.5],[.25,.25],[.75,.25],[.25,.75],[.75,.75]]){
    const x=clip.left+(clip.right-clip.left)*fx, y=clip.top+(clip.bottom-clip.top)*fy
    if(thumb.contains(document.elementFromPoint(x,y)))return {...result,x,y}
  }
  fail('The exposed thumbnail image is covered or cannot receive pointer input.')
}

export async function checkGallery(entry,url,expectedAxis,mobile,open,api,checkPaint){
  const evidence=[]
  const parsed=new URL(url)
  const local=parsed.protocol==='file:'||(['http:','https:'].includes(parsed.protocol)&&['localhost','127.0.0.1','[::1]'].includes(parsed.hostname))
  if(!local)return {passed:false,evidence,reason:'Use a local reference or application for gallery input.'}
  try {
    await open(async send=>{
      const read=(which,surface,scroll=false)=>api.evaluate(send,'('+inspectGallery.toString()+')('+JSON.stringify({entry,which,surface,scroll})+')')
      async function inspect(which,surface,want,accept=()=>true){
        await read(which,surface,true)
        const until=Date.now()+4200
        let reason='Observed media or selection did not reach the expected state.'
        do {
          await api.sleep(100)
          try {
            const state=await read(which,surface)
            if(expectedAxis && state.axis!==expectedAxis)throw new Error('Expected '+expectedAxis+' thumbnails; measured '+state.axis+'.')
            if(want && state.selected!==want)throw new Error('Expected selection '+want+'; observed '+state.selected+'.')
            if(!accept(state))throw new Error(reason)
            if(!await checkPaint(send,api,'img',state.imageIndex,16))throw new Error(surface+' image loaded but its pixels were not visible.')
            // Read again because a lazy layout or carousel transition can move the click point.
            const final=await read(which,surface)
            if(final.asset===state.asset && final.imageIndex===state.imageIndex && final.selected===state.selected && (!expectedAxis || final.axis===expectedAxis)) return final
          }catch(error){reason=error.message.split('\n')[0]}
        }while(Date.now()<until)
        throw new Error(which+' '+surface+': '+reason)
      }
      async function tap(hit){
        if(mobile){
          await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:hit.x,y:hit.y}]})
          await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
        }else{
          for(const type of ['mouseMoved','mousePressed','mouseReleased'])
            await send('Input.dispatchMouseEvent',{type,x:hit.x,y:hit.y,...(type==='mouseMoved'?{}:{button:'left',clickCount:1})})
        }
      }
      const initial=await inspect('first','main','first'),firstThumb=await inspect('first','thumb','first')
      const record=(phase,thumb,main)=>evidence.push({phase,selected:main.selected,axis:thumb.axis,thumbnailSize:thumb.size,thumbnail:thumb.asset,main:main.asset})
      record('initial',firstThumb,initial)
      await tap(await inspect('next','thumb','first'))
      const nextMain=await inspect('next','main','next',state=>state.asset!==initial.asset)
      record('changed',await inspect('next','thumb','next'),nextMain)
      await tap(await inspect('first','thumb','next'))
      const restored=await inspect('first','main','first',state=>state.asset===initial.asset)
      record('restored',await inspect('first','thumb','first'),restored)
    })
    return {passed:true,evidence}
  }catch(error){return {passed:false,evidence,reason:error.message}}
}

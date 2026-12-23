import { makeView } from './sculpture.js'
import { boardPose, motionProgress, impact, duration } from './intro.js'
import { sectionFocus } from './section.js'
import { mountSet } from './set.js'
import { mountCollection } from './collection.js'

const el = selector => document.querySelector(selector)
const stage=el('.stage')
const black=el('.black'), hero=el('.wordmark'), hint=el('.scroll-hint')
const statement=el('.statement'), steel=el('.steel-copy')
const handleHeading=el('.handle-heading'), bladeHeading=el('.blade-heading')
const cutLabels=el('.cut-labels')
const guides=Array.from(cutLabels.children)
const brand=el('.brand'), ribbon=el('.ribbon'), study=el('.study'), title=el('.chef-type')
const captions=[el('.handle'),el('.blade')]
const product=el('.product'), poster=el('.poster'), mark=el('.mark')
const stills=[...document.querySelectorAll('.still')], editorial=el('.editorial')
const poem=el('.poem')
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const portrait=matchMedia('(max-aspect-ratio: 6/5)')
const clamp=t=>Math.max(0,Math.min(1,t))
const mix=(a,b,t)=>a+(b-a)*t
const unit=(a,b,v)=>clamp((v-a)/(b-a))
const ease=t=>t*t*(3-2*t)
const step=(a,b,v)=>ease(unit(a,b,v))
// The last shot ends just as the sticky stage leaves the viewport.
const spinEnd=1.42, introEnd=2.8
const spinDistance=2.65, exitDistance=2
const introDistance=spinDistance+exitDistance
const cutAt=4.86, cutDistance=2.85
const ribbonAt=6.15, studyAt=ribbonAt+1
const riseEnd=1.9, handleText=riseEnd+.54
const panStart=handleText+.81, panEnd=panStart+1.62
const tipV=.056
const studyOut=panEnd+.68, studyDistance=studyOut+1.46
const storyEnd=studyAt+studyDistance
const studyScroll=studyAt+introDistance-introEnd+cutDistance
el('.story').style.setProperty('--story-screens',studyScroll+studyDistance+1)
// Open the handle close-up just before its layers start to separate.
el('.story').style.setProperty('--handle-start',introDistance-introEnd+cutAt-.1)
el('.story').style.setProperty('--ribbon-start',studyScroll-studyAt+ribbonAt+.33)
el('.story').style.setProperty('--study-start',studyScroll+.24)
function storyTime(screens) {
  if(screens<spinDistance)return spinEnd*screens/spinDistance
  if(screens<introDistance)return mix(spinEnd,introEnd,(screens-spinDistance)/exitDistance)
  return introEnd+screens-introDistance
}

const fade=(node,value)=>{node.style.opacity=value}
const move=(node,x,y)=>{node.style.transform=`translate3d(${x}px,${y}px,0)`}

const products=[
  ['fish','Fish',16,'#93b3cc',74/700,'assets/fish.png'],
  ['vegetables','Vegetables',9,'#99b56c',118/694,'assets/vegetables.png'],
  ['bread','Bread',12,'#d9ad93',84/659,'assets/bread.png'],
  ['cheese','Cheese',20,'#dda639',119/698,'assets/cheese.png'],
  ['meat','Meat',18,'#620f22',148/640,'assets/meat.png'],
  ['chef','Chef',22,'#aaa9a5',260/1617,el('.surface').src]
].map(([id,name,cm,hex,aspect,src])=>({id,name,size:cm+' cm',hex,aspect,src}))

mountSet(el('#build'),products)
const collection=mountCollection(el('#collection'),products,reduced.matches)
const words=steel.textContent.split(' ')
if(!reduced.matches) {
  steel.setAttribute('aria-label',steel.textContent)
  steel.innerHTML=words.map(word=>'<span aria-hidden="true">'+word+'</span>').join(' ')
}
const spans=Array.from(steel.children)
let width,height,compact,photosTop,photosHeight,ribbonWidth,ribbonEnd
let statementAbove
let renderModel,mouseX=0,mouseY=0,pointerX=0,pointerY=0

const loader=el('.loader'), digits=loader.firstElementChild, wordmark=hero.firstElementChild
const replay=el('.replay')
let loadStart=null, revealStart=null, filmStart=null, artworkReady=false
let filmTime=duration
if(reduced.matches || window.scrollY>0 || (location.hash && location.hash!=='#top')) {
  loader.remove()
} else {
  Promise.allSettled([wordmark.decode(),document.fonts.ready]).then(()=>{artworkReady=true})
}

// Keep the site's counter, then start the close-up as the paper clears.
function openingTime(seconds,scrollY) {
  if(loader.isConnected){
    loadStart??=seconds
    const age=seconds-loadStart
    const ready=artworkReady && renderModel!==undefined
    if(age>=1.85 && (ready || age>=3.5))revealStart??=seconds
    const reveal=revealStart===null ? 0 : seconds-revealStart
    const progress=1-(1-unit(.09,1.85,age))**2
    const value=revealStart===null ? Math.min(ready?99:96,Math.floor(progress*100)) : 100
    if(digits.textContent!==String(value))digits.textContent=value
    const blur=step(.02,.36,reveal)
    digits.style.filter=`blur(${20*blur}px)`
    fade(digits,1-blur)
    fade(loader,1-step(.16,.54,reveal))
    if(scrollY===0 && reveal<.54)return 0
    loader.remove()
    if(scrollY===0 && renderModel)filmStart=seconds
  }
  // Direct links, restored positions and large jumps skip the whole film.
  if(!renderModel || scrollY>=height)filmStart=null
  if(filmStart===null)return duration
  const age=Math.max(0,Math.min(duration,seconds-filmStart))
  if(age===duration)filmStart=null
  return age
}

replay.addEventListener('click',()=>{
  window.scrollTo(0,0)
  scrollPos=velocity=mouseX=mouseY=pointerX=pointerY=0
  filmStart=performance.now()/1000
  filmTime=0
  request()
})

function layout() {
  width=stage.clientWidth
  height=reduced.matches?window.innerHeight:stage.clientHeight
  compact=portrait.matches
  statementAbove=-statement.offsetTop-statement.offsetHeight-2
  photosTop=editorial.offsetTop
  photosHeight=editorial.offsetHeight
  ribbonWidth=ribbon.offsetWidth
  ribbonEnd=Math.max(width,height)*6.8
  collection.layout(width,height,compact)
}

// The original lines reserve their full widths and stay readable to screen
// readers. Only the active line needs a temporary copy with a caret.
const lines=Array.from(statement.children,node=>({node,text:node.textContent}))
const totalChars=lines.reduce((sum,line)=>sum+line.text.length,0)
const typing=document.createElement('span')
typing.className='typing'
typing.setAttribute('aria-hidden','true')
let shown=-1

function drawStatement(t) {
  // Use the knife's scroll position in both directions. The last character
  // lands as the blade reaches its horizontal pose.
  const count=Math.round(unit(.59,spinEnd,t)*totalChars)
  const exit=step(1.835,2.49,t)
  move(statement,0,statementAbove*exit)
  fade(statement,count>0 && exit<1 ? 1 : 0)
  if(count===shown)return
  shown=count

  if(count===0 || count===totalChars) {
    typing.remove()
    lines.forEach(({node})=>node.classList.remove('pending'))
    return
  }
  let active=0, remaining=count
  while(remaining>lines[active].text.length) {
    remaining-=lines[active].text.length
    active++
  }
  const {node,text}=lines[active]
  if(typing.parentNode!==node) {
    lines.forEach((line,i)=>line.node.classList.toggle('pending',i>=active))
    node.append(typing)
  }
  typing.textContent=text.slice(0,remaining)
}

// The mask opens from the bottom while the handle rises in front of it.
function drawStudy(s) {
  const w=width,h=height
  const heading=motionProgress(unit(0,.72,s),.16,.32)
  const arrive=motionProgress(unit(0,riseEnd,s),.06,.59)
  // Let the butt enter first, then roll from just beyond edge-on to the stamp.
  const turn=motionProgress(unit(.4,riseEnd+.3,s),.28,.45)
  // Overlap the entry and exit turns so the steel keeps rolling even
  // while the camera holds on each caption.
  const carry=motionProgress(unit(riseEnd-.15,studyOut+.64,s),.13,.15)
  const travel=motionProgress(unit(panStart,panEnd,s),.37)
  const exit=motionProgress(unit(studyOut,studyDistance,s),.52,.19)
  // Hold the final lettering position through the entrance. On narrow
  // screens it only changes sides during the later pan to the blade.
  const x=compact ? w*mix(.44,.495,travel) : .5*w-h*.284
  const offset=`calc(${x}px - ${compact?100*travel:0}%)`
  title.style.transform=`translate3d(${offset},calc(-50% - ${exit*19}svh),0)`
  title.style.clipPath=heading===1?'none':`inset(${100*(1-heading)}% 0 0)`
  fade(title,1-exit)

  const handle=step(handleText,handleText+.4,s)*(1-step(panStart,panStart+.44,s))
  const blade=step(panEnd,panEnd+.36,s)*(1-step(studyOut,studyOut+.42,s))
  for(const [i,node] of captions.entries()) {
    const a=i?blade:handle
    fade(node,a)
    node.style.transform=`translate3d(0,calc(-50% + ${(1-a)*Math.min(h*.035,32)}px),0)`
  }

  const length=(compact ? Math.min(h*1.6,w*2.85) : h*1.765)*mix(.96,1,arrive)
  const sideBias=compact ? (w<650 ? .17 : .095) : 0
  // Leave room under the actual point of the blade, including on wide screens.
  const bladeY=Math.min(.5*h-.156*length,.89*h-(.5-tipV)*length)
  const framed=mix(.5*h+.164*length,bladeY,travel)
  const y=mix(mix(h+.423*length,framed,arrive),-.48*length,exit)
  return {
    length,y,
    x:w*(.5+sideBias*(1-2*travel)),
    angle:Math.PI-.068*(1-arrive)+.048*exit,
    pitch:.105*(1-turn)-.028*Math.sin(travel*Math.PI)-.08*exit,
    roll:mix(-1.92,-.16,turn)+.34*carry+.48*travel+.46*exit,
    opacity:s>0 && s<studyDistance ? 1 : 0,
    mark:1
  }
}

// Each chapter is tied to a distance along the document. No wheel events
// are consumed. Pinning, reversing direction and touch all use native scroll.
function drawStory(t,opening,section) {
  const w=width,h=height,pi=Math.PI
  const into=(a,b)=>step(a,b,t)
  const turn=into(0,spinEnd), leave=into(1.97,2.72), lift=into(1.71,2.63)
  const depart=motionProgress(unit(1.54,2.36,t),.27)
  const board=!!renderModel && t<3.6
  const out=into(.025,.88)
  hero.style.transform=`translate3d(0,calc(-50% - ${out*36}svh),0) scale(${1+.14*out})`
  const titleReveal=board ? step(impact+.365,impact+1.275,opening) : 1
  hero.style.clipPath=titleReveal===1?'none':`inset(${100*(1-titleReveal)}% 0 0)`
  fade(hero,1-into(.08,.635))
  const controls=(board ? step(impact+1.06,impact+1.44,opening) : 1)*(1-into(0,spinEnd*.095))
  fade(hint,controls)
  fade(replay,controls)
  replay.disabled=!board || controls===0
  drawStatement(t)

  fade(black,lift===0||t>=studyAt?0:1)
  move(black,0,h*(1-lift))
  const headingAt=4.05
  const steelLeave=into(3.55,headingAt)
  steel.style.transform=`translate3d(0,calc(-50% - ${steelLeave*56}svh),0)`
  fade(steel,1-steelLeave)
  const shine=unit(2.17,3.55,t)
  spans.forEach((s,i)=>{
    const light=Math.round(mix(92,255,step(i-.24,i+1.6,shine*(words.length+.6))))
    s.style.color=`rgb(${light},${light},${light})`
  })
  const close=into(3.65,4.84), scan=into(4.88,5.93), vanish=into(5.64,6.53)
  const frame=step(0,.26,section)*(1-step(.74,1,section))
  // The individual pieces ease their own motion inside this linear range.
  const spread=unit(.055,.445,Math.min(section,1-section))
  // Story time holds at cutAt until the handle is whole again.
  const handoff=cutAt+.16
  const handleIn=into(headingAt,headingAt+.28), handleOut=into(cutAt,handoff)
  const bladeIn=into(handoff,handoff+.2)
  move(handleHeading,0,h*.04*(1-handleIn-handleOut))
  fade(handleHeading,handleIn*(1-handleOut))
  move(bladeHeading,0,h*(.04*(1-bladeIn)-vanish*.22))
  fade(bladeHeading,bladeIn*(1-vanish))
  fade(cutLabels,step(.38,.57,spread))
  fade(guides[0],step(.49,.65,spread))
  fade(guides[1],step(.69,.86,spread))
  fade(guides[2],step(.84,.99,spread))

  // Use one continuous zoom from the small mark to a full black frame.
  const white=into(5.83,6.45)
  const zoom=motionProgress(unit(ribbonAt,studyAt,t),.16,.10)
  const start=Math.min(w,h)*.07
  const side=start*Math.pow(ribbonEnd/start,zoom)
  const shift=step(1,2.65,side/ribbonWidth)
  const inStudy=t>=studyAt
  // Keep the white wipe above the old model until the mark fills the stage.
  brand.style.zIndex=inStudy?'auto':'2'
  fade(brand,white>0 && !inStudy ? 1 : 0)
  brand.style.clipPath=white>=1?'none':`inset(${100*(1-white)}% 0 0)`
  fade(ribbon,into(ribbonAt,6.45))
  ribbon.style.transform=`translate(-50%,-50%) translate3d(${side*shift*.18}px,${side*shift*.05}px,0) scale(${side/ribbonWidth})`

  fade(study,inStudy ? 1 : 0)

  let p
  if(board) {
    // At the last typed character the model is horizontal. Continue the
    // existing exit in the same lens until it has left the frame.
    p=boardPose(opening,clamp(t/spinEnd),w,h,pointerX,pointerY)
    p.x+=w*.04*leave/p.zoom
    p.y-=h*(.068*depart+.91*leave)/p.zoom
    p.length*=1-.061*depart
    p.angle+=pi*(.037*depart+.068*leave)
    p.roll+=pi*depart
    p.pitch+=.19*depart+.11*leave
    p.opacity=1-into(2.44,2.66)
  } else if(t<3.6) {
    // The poster still follows the original scroll path without WebGL.
    const spin=motionProgress(unit(0,spinEnd,t))
    const arc=Math.sin(turn*pi)
    const heroLength=compact ? Math.min(h*1.35,w*2.15) : h*1.4972
    const framing=compact ? .115 : Math.min(.25,.055+Math.max(0,w/h-1.8)*.16)
    const length=mix(heroLength,w*(compact ? 1.024 : .8422),turn)*(1-framing*arc)
    const startY=compact ? .5+(.445*heroLength/h-.448)*.6 : .7153
    p={
      x:w*(.5+.035*arc+.04*leave),
      y:h*(mix(startY,.5185,turn)-(compact ? .022 : .082)*arc-.068*depart-.91*leave),
      angle:pi*(turn*.5+.037*depart+.068*leave),
      length:length*(1-.061*depart),
      roll:pi*(2*spin+depart),
      pitch:-.38*arc+.19*depart+.11*leave,
      opacity:1-into(2.44,2.66),mark:0
    }
  } else if(t<studyAt) {
    const len=Math.max(2.27*w,2.14*h)
    p={
      length:len*mix(1,1.072,scan)*mix(.79,1,close),
      x:w*.5+len*((compact ? .321 : .211)-(compact ? .511 : .332)*scan+.07*(1-close)),
      y:h*(.598+1.1*(1-close)-.08*scan-.25*vanish),
      angle:pi*(.5-.054*(1-close)+.022*vanish),
      pitch:-.095*(1-close),
      roll:1.89*(1-close)-1.04*scan+.038,
      opacity:into(3.69,4.22)*(1-vanish),mark:0
    }
    if(frame>0) {
      // Rotate around the handle's cross section, keeping its axis centred
      // as the camera draws back to make room for the nested parts.
      const length=Math.min(w*mix(1.86,2.29,step(1.2,.52,w/h)),h*4.25)
      const center=sectionFocus-.5
      const pitch=-.55-.085*step(.13,.87,section)
      const axis=h*(compact ? .48 : .50)
      p.length=mix(p.length,length,frame)
      p.pitch=mix(p.pitch,pitch,frame)
      p.roll=mix(p.roll,.14+.26*section,frame)
      p.x=mix(p.x,w*.5+center*length*Math.cos(pitch),frame)
      p.depth=center*length*Math.sin(pitch)*frame
      p.y=mix(p.y,axis+.032*length,frame)
      p.spread=spread
      p.guides=guides
      cutLabels.style.setProperty('--axis',axis+'px')
    }
  } else {
    p=drawStudy(t-studyAt)
  }
  // The pointer turns the model itself in the opening and macro shots.
  const rest=board ? 0 : 1-into(.02,.35)
  const hold=into(1.16,1.42)*(1-into(1.55,1.84))
  const response=t<3.6 ? rest+hold : t<studyAt ? 1-step(.08,.72,Math.abs(Math.sin(p.roll))) : 0
  p.roll+=response*.115*pointerX
  p.pitch+=response*.054*pointerY
  fade(product,p.opacity)
  if(p.opacity>.001) {
    if(renderModel) {
      try {renderModel(p,w,h)}
      catch {
        renderModel=null
        product.classList.remove('rendered')
      }
    }
    if(product.classList.contains('rendered'))return
    // A flat fallback has no side surface. Limit its tilt so it stays visible.
    const tilt=Math.asin(.94*Math.sin(p.roll))
    poster.style.height=p.length+'px'
    poster.style.width=(p.length*260/1617)+'px'
    poster.style.transform=`translate(-50%,-50%) translate3d(${p.x-w/2}px,${p.y-h*.7153}px,0) perspective(${h*4}px) rotate(${p.angle}rad) rotateX(${p.pitch}rad) rotateY(${tilt}rad)`
    fade(mark,p.mark)
  }
}

function drawEditorial(y) {
  const top=photosTop-y
  if(top>height+60 || top < -photosHeight-60)return
  const d=(top+photosHeight*.5-height*.5)/height
  const k=compact ? .36 : .7
  stills.forEach((fig,i)=>{
    const shift=[.125,-.07,.15][i]*height*k*d
    move(fig,0,shift)
    fig.firstElementChild.style.transform=`scale(${1+.085*clamp(Math.abs(d))})`
  })
  const appear=step(1.12,.62,(top+.37*photosHeight)/height)
  fade(poem,appear)
  move(poem,0,height*.09*(1-appear))
}

let raf=0, previous=0, scrollPos=window.scrollY, velocity=0, dirty=true
function request(){if(!raf)raf=requestAnimationFrame(paint)}
function paint(ms) {
  raf=0
  const dt=previous ? Math.min(.05,(ms-previous)*.001) : 1/60
  previous=ms
  if(dirty) {
    layout()
    scrollPos=window.scrollY
    velocity=0
    dirty=false
  }
  filmTime=openingTime(ms*.001,window.scrollY)
  // Keep short early gestures in native scroll. Release their motion
  // once the tip has landed, just as in the stand-alone film.
  const target=filmTime<impact+.25 && filmStart!==null ? 0 : window.scrollY
  // Carry velocity between wheel steps while the knife is on stage.
  // Long jumps (e.g. skip to collection) still land directly.
  const delta=target-scrollPos
  const from=Math.min(target,scrollPos)/height
  const opening=from<introDistance+.6
  const inStudy=Math.max(target,scrollPos)/height>studyScroll-.75 && from<studyScroll+studyDistance+.2
  const inGallery=collection.inView?.(scrollPos,target)
  if(reduced.matches || Math.abs(delta)>height*(opening ? 3.5 : inStudy || inGallery ? 2.5 : .96)
    || (Math.abs(delta)<.18 && Math.abs(velocity)<4)) {
    scrollPos=target
    velocity=0
  } else if(opening || inStudy || inGallery) {
    const rate=inStudy ? 10.5 : inGallery ? 16 : 14+10*step(introDistance-.45,introDistance+.6,scrollPos/height)
    const decay=Math.exp(-rate*dt)
    const c=velocity-rate*delta
    scrollPos=target+(c*dt-delta)*decay
    velocity=(velocity-rate*c*dt)*decay
  } else {
    scrollPos+=delta*(1-Math.exp(-dt*17))
    velocity=0
  }
  pointerX+=(mouseX-pointerX)*(1-Math.exp(-dt*6))
  pointerY+=(mouseY-pointerY)*(1-Math.exp(-dt*6))
  const clock=storyTime(scrollPos/height)
  // Hold the original macro pan on the grip. With just the fallback poster,
  // use the same distance for a slow pan instead of a static interlude.
  const canCut=renderModel!==null && (renderModel===undefined || product.classList.contains('rendered'))
  const section=canCut ? unit(cutAt,cutAt+cutDistance,clock) : 0
  const t=clock-cutDistance*(canCut?section:unit(4.2,5.9+cutDistance,clock))
  if (!reduced.matches) {
    if(t<storyEnd+1.1)drawStory(t,filmTime,section)
    drawEditorial(scrollPos)
  }
  collection.paint(scrollPos)
  const turning=t<studyAt && Math.max(Math.abs(mouseX-pointerX),Math.abs(mouseY-pointerY))>.0001
  if(!reduced.matches && !document.hidden &&
    (scrollPos!==target || velocity!==0 || loader.isConnected || filmStart!==null || turning))request()
  else previous=0
}
if(!reduced.matches) {
  makeView(product).then(render=>{
    renderModel=render
    request()
  }).catch(()=>{
    renderModel=null
    product.classList.remove('rendered')
    request()
  })
  function aim(x,y) {
    mouseX=x
    mouseY=y
    if(scrollPos<studyScroll*height)request()
  }
  window.addEventListener('pointermove',ev=>{
    if(ev.pointerType==='mouse' && filmTime>=impact && width && height)aim(ev.clientX/width*2-1,ev.clientY/height*2-1)
  },{passive:true})
  document.documentElement.addEventListener('pointerleave',()=>aim(0,0))
  window.addEventListener('blur',()=>aim(0,0))
}
function invalidate() {dirty=true; request()}
new ResizeObserver(invalidate).observe(document.body)
window.addEventListener('resize',invalidate)
window.addEventListener('pageshow',invalidate)
window.addEventListener('scroll',request,{passive:true})
document.addEventListener('visibilitychange',request)
document.fonts.ready.then(invalidate)
reduced.addEventListener('change',()=>location.reload())
request()

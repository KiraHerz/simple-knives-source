import { Vector3 } from 'three'
import { makeView } from '../../src/sculpture.js'
import { mountBoard } from './wood.js'
import { liftKnife, makeStatement, exitWordmark } from './transition.js'

const stage=document.querySelector('main')
const product=stage.querySelector('.product')
const type=stage.querySelector('h1')
const button=stage.querySelector('button')
const hint=stage.querySelector('.hint')
const drawStatement=makeStatement(stage.querySelector('.statement'))
const reduce=matchMedia('(prefers-reduced-motion: reduce)')
const pin=new Vector3()
const clamp=x=>Math.min(1,Math.max(0,x))
function smooth(t){
  const u=clamp(t)
  return u*u*(3-2*u)
}
// The same clock drives the camera, steel and type, including on Replay.
const closeUpExtra=.32, turnStart=1.06
const dropStart=1.28, pivotStart=1.35, strike=2.04
const impact=strike+closeUpExtra, duration=impact+1.54
const mix=(a,b,t)=>a+(b-a)*t
let render,frame=0,start=null,time=0
let position=0,velocity=0,previous=null
// A slight twist about the embedded tip. No autonomous animation or
// camera drift once the shot has settled. Touch stays scroll-only.
let aimX=0,aimY=0,lookX=0,lookY=0
function aim(event){
  if(event.pointerType!=='mouse'||reduce.matches||time<impact||position>=.23)return
  aimX=clamp(event.clientX/innerWidth)*2-1
  aimY=clamp(event.clientY/innerHeight)*2-1
  request()
}
function center(){
  if(aimX===0&&aimY===0)return
  aimX=aimY=0
  request()
}
function draw(elapsed,progress=0){
  time=elapsed
  // Only the close-up runs on stretched time. Join the original roll
  // before the drop without changing the speed of the knife at handoff.
  const u=clamp(elapsed/(turnStart+closeUpExtra))
  const t=elapsed-closeUpExtra*smooth(u)
  const w=stage.clientWidth, h=stage.clientHeight
  const aspect=w/h
  const wide=smooth((aspect-.5)/.83)
  const size=Math.min(mix(.803,.897,wide),aspect*1.72)
  const slant=mix(.25,.394,wide)
  const targetX=-Math.min(.135,aspect*.14)
  const landing=mix(.24,.262,wide)

  // Enter already travelling past the point. Unroll the steel into the
  // macro shot, matching the original path and velocity before the fall.
  const lead=(1-u)**3*(1+1.9*u)
  const pan=smooth((t+.36)/1.87)
  const along=mix(.146,.132,smooth((aspect-1.22)/.58))
  const track=mix(.262,.461,pan)-along*lead
  const retreat=smooth((t-.32)/1.46)
  const reframe=smooth((t-1.13)/.48)
  // Hold the wide framing through impact and the title reveal.
  const overview=.874
  const zoom=overview*Math.exp((1-retreat)*Math.log(mix(4.95,8.75,wide)))
  // Release the camera while the knife is still rolling, so tracking
  // never cancels out the plunge at the end of the pullback.
  const follow=1-smooth((t-strike+.65)/.65)
  const gazeX=targetX*(1-1/overview)+mix(.022,.019,wide)*follow
  const gazeY=landing*(1/overview-1)+mix(.134,.14,wide)*follow

  // Keep the handle in view as the spine turns towards the lens.
  // The point is already descending as the broad face rotates into view.
  const rollIn=smooth((t+.26)/1.53)
  const turn=smooth((t-turnStart)/.94)
  const arc=clamp((t-pivotStart)/(strike-pivotStart))
  const swingIn=arc*arc*(1.72-.72*arc)
  const high=mix(.49,.958,wide)+.097*(1-pan)
  const angle=mix(high,slant,swingIn)
  const fall=clamp((t-dropStart)/(strike-dropStart))
  const gap=mix(.27,.384,wide)*(1-fall*fall)
  const left=.36*size*(Math.sin(angle)-Math.sin(slant))
  pin.set(targetX-left+gap*.104,gap-landing,0)

  // Arrest the point inside the wood. The handle follows through
  // around the cut, with a much smaller return and no tip rebound.
  const after=Math.max(0,t-strike)
  const seat=clamp(after/.036)
  const bury=.026*seat*(2-seat)
  const shake=Math.exp(-6.7*after)*Math.sin(20*after)
  const torsion=Math.exp(-10*after)*Math.sin(24*after)
  const tilt=angle-.052*shake+mix(.046,.097,wide)*lead
  const roll=-3.27+.45*rollIn+2.702*turn+.033*torsion-.845*lead
  const pitch=.039+.103*(1-smooth((t-strike+.64)/.64))-.009*torsion+.16*lead
  const pose={length:size*h,angle:Math.PI+tilt,roll,pitch,mark:1,x:w/2,y:h/2,pin,bury,
    zoom,landing,gazeX,gazeY,reframe,track,release:0,boardExit:0}
  if(progress>0)liftKnife(pose,w,h,progress)
  const influence=smooth((after-.28)/.84)*(1-smooth(progress/.23))
  pose.roll+=.114*lookX*influence
  pose.pitch+=.035*lookY*influence
  render(pose,w,h)
  const title=smooth((after-.365)/.91)
  type.style.clipPath=title===1?'none':'inset('+(100-100*title)+'% 0 0)'
  const visible=exitWordmark(type,progress)
  type.style.opacity=title>0?visible:0
  drawStatement(progress)
  const controls=smooth((after-1.06)/.38)*(1-smooth(progress/.095))
  button.style.opacity=hint.style.opacity=controls
  button.disabled=controls===0
  return pose
}
function scrollFraction(){
  const span=document.scrollingElement.scrollHeight-document.documentElement.clientHeight
  const u=clamp(window.scrollY/Math.max(1,span))
  return reduce.matches ? Math.round(u) : u
}
function request(){
  if(!frame)frame=requestAnimationFrame(tick)
}
function tick(now){
  frame=0
  start??=now
  const elapsed=time===duration ? duration : Math.min(duration,(now-start)/1000)
  // Early input stays in the document. Let the tip land before lifting it.
  const goal=elapsed>=impact+.25 ? scrollFraction() : 0
  const dt=previous===null ? 1/60 : Math.min(.05,(now-previous)/1000)
  previous=now
  // Critically damped native scroll, matching the first chapter of the site.
  const delta=goal-position
  if(reduce.matches || (Math.abs(delta)<.00008&&Math.abs(velocity)<.0015)){
    position=goal
    velocity=0
  }else{
    const rate=14, decay=Math.exp(-rate*dt), c=velocity-rate*delta
    position=clamp(goal+(c*dt-delta)*decay)
    velocity=(velocity-rate*c*dt)*decay
  }
  if(position>=.23)aimX=aimY=0
  const follow=1-Math.exp(-7.5*dt)
  lookX=mix(lookX,aimX,follow)
  lookY=mix(lookY,aimY,follow)
  const moving=Math.abs(aimX-lookX)+Math.abs(aimY-lookY)>.0009
  if(!moving){lookX=aimX;lookY=aimY}
  draw(elapsed,position)
  if(time<duration || position!==goal || velocity!==0 || moving)request()
  else previous=null
}
function play(){
  cancelAnimationFrame(frame)
  aimX=aimY=lookX=lookY=0
  frame=time=velocity=position=0
  start=previous=null
  window.scrollTo(0,0)
  request()
}
function restore(){
  cancelAnimationFrame(frame)
  aimX=aimY=lookX=lookY=0
  frame=velocity=0
  start=previous=null
  position=scrollFraction()
  draw(duration,position)
}
async function setup(){
  const view=await makeView(product,mountBoard)
  if(!view) throw Error('WebGL 2 unavailable')
  render=view
  await Promise.all([type.querySelector('img').decode(),document.fonts.ready])
  draw(0) // Warm up both materials before the time-based drop.
  if(new URLSearchParams(location.search).has('frames')){
    window.sampleTiming={strike:impact,duration}
    window.seekSample=draw
    return
  }
  addEventListener('scroll',request,{passive:true})
  addEventListener('resize',request)
  addEventListener('pointermove',aim,{passive:true})
  document.documentElement.addEventListener('pointerleave',center)
  addEventListener('blur',center)
  button.addEventListener('click',play)
  reduce.addEventListener('change',restore)
  if(reduce.matches || window.scrollY>0)restore()
  else play()
}
setup().catch(e=>{
  console.error(e)
  stage.classList.add('still')
})

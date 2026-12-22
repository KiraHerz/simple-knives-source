import { Vector3 } from 'three'
import { makeView } from '../../src/sculpture.js'
import { mountBoard } from './wood.js'

const stage=document.querySelector('main')
const product=stage.querySelector('.product')
const type=stage.querySelector('h1')
const button=stage.querySelector('button')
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
function draw(elapsed){
  time=elapsed
  // Stretch the macro shot without a hold. Return to full speed by
  // the axial turn, so the drop and handle recoil keep their timing.
  const t=elapsed-closeUpExtra*smooth(elapsed/(turnStart+closeUpExtra))
  const w=stage.clientWidth, h=stage.clientHeight
  const aspect=w/h
  const wide=smooth((aspect-.5)/.83)
  const size=Math.min(mix(.803,.897,wide),aspect*1.72)
  const slant=mix(.25,.394,wide)
  const targetX=-Math.min(.135,aspect*.14)
  const landing=mix(.24,.262,wide)

  // Track along the hammered part first. Dolly distance changes
  // geometrically so the pullback doesn't race through the close-up.
  const pan=smooth((t+.36)/1.87)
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
  const tilt=angle-.052*shake
  const roll=-3.27+.45*rollIn+2.702*turn+.033*torsion
  const pitch=.039+.103*(1-smooth((t-strike+.64)/.64))-.009*torsion
  const pose={length:size*h,angle:Math.PI+tilt,roll,pitch,mark:1,x:w/2,y:h/2,pin,bury,
    zoom,landing,gazeX,gazeY,reframe,track:mix(.262,.461,pan)}
  render(pose,w,h)
  const title=smooth((after-.365)/.91)
  type.style.clipPath=title===1?'none':'inset('+(100-100*title)+'% 0 0)'
  type.style.opacity=title>0?'1':'0'
  button.style.opacity=smooth((after-1.06)/.38)
  button.disabled=after<1.06
  return pose
}
function tick(now){
  start??=now
  draw(Math.min(duration,(now-start)/1000))
  frame=time<duration ? requestAnimationFrame(tick) : 0
}
function play(){
  cancelAnimationFrame(frame)
  start=null
  frame=requestAnimationFrame(tick)
}
async function setup(){
  const view=await makeView(product,mountBoard)
  if(!view) throw Error('WebGL 2 unavailable')
  render=view
  await Promise.all([type.querySelector('img').decode(),document.fonts.ready])
  draw(0) // Warm up both materials before the time-based drop.
  addEventListener('resize',()=>draw(time))
  button.addEventListener('click',play)
  reduce.addEventListener('change',()=>{
    cancelAnimationFrame(frame)
    draw(duration)
  })
  if(new URLSearchParams(location.search).has('frames')){
    window.sampleTiming={strike:impact,duration}
    window.seekSample=draw
  }
  else if(reduce.matches)draw(duration)
  else play()
}
setup().catch(e=>{
  console.error(e)
  stage.classList.add('still')
})

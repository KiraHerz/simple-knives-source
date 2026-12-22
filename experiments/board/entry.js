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
const startDrop=.06, fall=1.06, strike=startDrop+fall
const duration=strike+1.50
let render,frame=0,start=null,time=0
function draw(t){
  time=t
  const w=stage.clientWidth, h=stage.clientHeight
  const aspect=w/h, narrow=aspect<.85
  const landing=narrow?.222:.25
  const size=narrow?Math.min(.769,aspect*1.55):.875
  const slant=narrow?.252:.393
  const targetX=narrow?-Math.min(aspect*.134,.105):-.132
  const u=clamp((t-startDrop)/fall)
  const after=Math.max(0,t-strike)
  // Gain speed through the fall. The last centimetre is the braking
  // distance in the timber. Never reverse the tip after contact.
  const gap=(.645+landing)*(1-u*(.36+.64*u))
  const seat=clamp(after/.035)
  const bury=.027*seat*(2-seat)
  pin.set(targetX+gap*(narrow?.215:.37),gap-landing,0)
  // Delay the roll until the tip is about to enter frame. The blade
  // passes edge-on on the way down and opens towards the viewer.
  const spin=clamp((u-.24)/.76)
  const turn=spin*spin*(2.5-1.5*spin)
  // Carry the last bit of axial velocity into a short torsional response.
  // The longer, slower rocking motion pivots around the cut in the wood.
  const twist=Math.exp(-9*after)*Math.sin(21*after)
  const swing=Math.exp(-4.8*after)*Math.sin(18*after)
  const tilt=slant+.21*(1-u*u)-.073*swing
  const roll=-.118-2.524*(1-turn)
    +.05*twist-.028*Math.exp(-9*after)*Math.cos(21*after)
  const pose={length:size*h,angle:Math.PI+tilt,roll,
    pitch:.036+.115*(1-u)-.023*twist,mark:1,x:w/2,y:h/2,pin,bury}
  render(pose,w,h)
  const title=smooth((after-.115)/.77)
  type.style.opacity=smooth((after-.11)/.46)
  type.style.clipPath=title===1?'none':'inset('+(100-100*title)+'% 0 0)'
  button.style.opacity=smooth((after-.86)/.45)
  button.disabled=after<.86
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
    window.sampleTiming={strike,duration}
    window.seekSample=draw
  }
  else if(reduce.matches)draw(duration)
  else play()
}
setup().catch(e=>{
  console.error(e)
  stage.classList.add('still')
})

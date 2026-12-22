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
const strike=.96
const duration=2.35
let render,frame=0,start=null,time=0
function draw(t){
  time=t
  const w=stage.clientWidth, h=stage.clientHeight
  const aspect=w/h, narrow=aspect<.85
  const landing=narrow?.222:.25
  const size=narrow?Math.min(.769,aspect*1.55):.875
  const slant=narrow?.252:.393
  const targetX=narrow?-Math.min(aspect*.134,.105):-.132
  const u=clamp((t-.085)/(strike-.085))
  const after=Math.max(0,t-strike)
  // Gain speed through the fall. The last centimetre is the braking
  // distance in the timber. Never reverse the tip after contact.
  const gap=(.645+landing)*(1-u*(.36+.64*u))
  const seat=clamp(after/.032)
  const bury=.027*seat*(2-seat)
  pin.set(targetX+gap*(narrow?.215:.37),gap-landing,0)
  const swing=Math.exp(-5.65*after)*Math.sin(20.8*after)
  const twist=Math.exp(-7.3*after)*Math.sin(31.3*after)
  const tilt=slant+.21*(1-u*u)-.050*swing
  const roll=-.185-1.09*(1-smooth(u*.89))+.087*twist+.067*smooth(after/.76)
  const pose={length:size*h,angle:Math.PI+tilt,roll,
    pitch:.036+.115*(1-u)-.023*twist,mark:1,x:w/2,y:h/2,pin,bury}
  render(pose,w,h)
  const title=smooth((t-strike-.115)/.77)
  type.style.opacity=smooth((t-strike-.11)/.46)
  type.style.clipPath=title===1?'none':'inset('+(100-100*title)+'% 0 0)'
  button.style.opacity=smooth((t-1.82)/.45)
  button.disabled=t<1.82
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
  if(new URLSearchParams(location.search).has('frames'))window.seekSample=draw
  else if(reduce.matches)draw(duration)
  else play()
}
setup().catch(e=>{
  console.error(e)
  stage.classList.add('still')
})

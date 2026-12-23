import { Vector3 } from 'three'

const pin=new Vector3()
const clamp=x=>Math.min(1,Math.max(0,x))
const unit=(a,b,x)=>clamp((x-a)/(b-a))
const step=(a,b,x)=>smooth(unit(a,b,x))
function smooth(t){
  const u=clamp(t)
  return u*u*(3-2*u)
}
// The same clock drives the camera, steel and type, including on Replay.
const closeUpExtra=.32, turnStart=1.06
const dropStart=1.28, pivotStart=1.35, strike=2.04
export const impact=strike+closeUpExtra, duration=impact+1.54
const mix=(a,b,t)=>a+(b-a)*t

// Integrate smoothstep velocity ramps. Separate acceleration and braking
// distances let the model settle gently without a pause at the frame edge.
export function motionProgress(u,ramp=.185,brake=ramp) {
  const slowing=u>1-brake
  const span=slowing ? brake : ramp
  const d=slowing ? 1-u : u
  const r=d/span
  const a=(d<span ? span*r*r*r*(1-.5*r) : d-span/2)/(1-(ramp+brake)/2)
  return slowing ? 1-a : a
}

export function boardPose(elapsed,progress,w,h,lookX,lookY){
  // Only the close-up runs on stretched time. Join the original roll
  // before the drop without changing the speed of the knife at handoff.
  const u=clamp(elapsed/(turnStart+closeUpExtra))
  const t=elapsed-closeUpExtra*smooth(u)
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
  return pose
}

function liftKnife(p,w,h,u){
  const pi=Math.PI, compact=w/h<=1.2
  // Signed local depth: crossing zero pulls the true mesh tip out.
  // Leave the board in place until the point is clear.
  p.bury-=.105*step(0,.24,u)
  p.release=step(.096,.37,u)
  p.boardExit=step(.11,.45,u)
  const turn=step(.105,1,u)
  const arc=Math.sin(pi*turn)
  const spin=motionProgress(unit(.08,1,u))
  p.angle=mix(p.angle,pi/2,turn)
  p.roll=mix(p.roll,2*pi,spin)
  p.pitch=mix(p.pitch,-.38*arc,p.release)
  p.mark=1-step(.28,.48,u)

  // Keep the camera locked. Convert the story's screen coordinates
  // to our wider lens, including the offset of the grip pivot.
  const length=w*(compact ? 1.024 : .8422)
  const framing=compact ? .115 : Math.min(.25,.055+Math.max(0,w/h-1.8)*.16)
  const scale=compact ? step(.2,.88,u) : step(.32,1,u)
  const extent=.91*Math.abs(Math.cos(p.angle))+.17*Math.abs(Math.sin(p.angle))
  const target=mix(p.length*p.zoom,length,scale)*(1-framing*arc)
  p.length=Math.min(target,h*(1-.15*arc)/extent)/p.zoom
  // Carry the lift past the pivot change. Interpolating directly to
  // the final centre would make the point dip towards the board again.
  const blend=step(.24,.66,u)
  const offsetX=mix(compact ? .051 : .02,.035*arc,blend)
  const offsetY=mix(compact ? -.11 : -.126,.0185-(compact ? .022 : .082)*arc,blend)
  p.x=w*.5+h*p.gazeX+w*offsetX/p.zoom
  p.y=h*(.5-p.gazeY+offsetY/p.zoom)
}

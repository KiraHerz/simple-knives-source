// The film ends point down, unlike the tip-up pose on the live site.
// Lift on the blade axis before switching from the tip to the free pivot.
const unit=(a,b,x)=>Math.min(1,Math.max(0,(x-a)/(b-a)))
const ease=t=>t*t*(3-2*t)
const step=(a,b,t)=>ease(unit(a,b,t))
const mix=(a,b,t)=>a+(b-a)*t

// Same integrated speed ramps as the opening spin in src/main.js.
function spinProgress(u){
  const ramp=.185
  const d=Math.min(u,1-u), r=d/ramp
  const a=(d<ramp ? ramp*r*r*r*(1-.5*r) : d-ramp/2)/(1-ramp)
  return u>.5 ? 1-a : a
}

export function liftKnife(p,w,h,u){
  const pi=Math.PI, compact=w/h<=1.2
  // Signed local depth: crossing zero pulls the true mesh tip out.
  // Leave the board in place until the point is clear.
  p.bury-=.105*step(0,.24,u)
  p.release=step(.096,.37,u)
  p.boardExit=step(.11,.45,u)
  const turn=step(.105,1,u)
  const arc=Math.sin(pi*turn)
  const spin=spinProgress(unit(.08,1,u))
  p.angle=mix(p.angle,pi/2,turn)
  p.roll=mix(p.roll,2*pi,spin)
  p.pitch=mix(p.pitch,-.38*arc,p.release)
  p.mark=1-step(.28,.48,u)

  // Keep the camera locked. Convert the live site's screen coordinates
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

// Keep complete lines in the layout. Only the active prefix is overlaid,
// so neither line breaks nor the right-aligned lines move on back-scroll.
export function makeStatement(root){
  const lines=Array.from(root.children,node=>({node,text:node.textContent}))
  const total=lines.reduce((n,line)=>n+line.text.length,0)
  const typing=document.createElement('span')
  typing.className='typing'
  typing.setAttribute('aria-hidden','true')
  let shown=-1
  return u=>{
    const count=Math.round(unit(.59/1.42,1,u)*total)
    if(count===shown)return
    shown=count
    root.style.opacity=count ? '1' : '0'
    typing.remove()
    let left=count
    for(const {node,text} of lines){
      node.classList.toggle('pending',left<text.length)
      if(left>0&&left<text.length){
        typing.textContent=text.slice(0,left)
        node.append(typing)
      }
      left-=text.length
    }
  }
}

export function exitWordmark(type,u){
  const out=step(.025/1.42,.88/1.42,u)
  type.style.transform='translate3d(0,calc(-50% - '+(36*out)+'svh),0) scale('+(1+.14*out)+')'
  return 1-step(.08/1.42,.635/1.42,u)
}

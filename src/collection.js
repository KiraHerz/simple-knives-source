const clamp=x=>Math.max(0,Math.min(x,1))
const ease=t=>t*t*(3-2*t)
const step=(a,b,t)=>ease(clamp((t-a)/(b-a)))

// All phases follow the scroll position, including on the way back.
function reveal(view,arrival,t) {
  // The divider belongs to the row, even when only a sliver of a cell shows.
  const line=step(0,.36,arrival)
  if(line!==view.line) {
    view.tile.style.setProperty('--line',line)
    view.line=line
  }
  const {knife,caption}=view
  if(t===view.last)return
  view.last=t
  const lift=1-step(.02,.62,t)
  knife.style.opacity=step(.03,.44,t)
  knife.style.transform=`translate3d(-50%,${-50+13*lift}%,0) rotate(${-6*lift}deg)`
  const label=step(.43,.58,t)
  caption.style.opacity=label
  caption.style.transform=`translate3d(0,${(1-label)*55}%,0)`
}

export function mountCollection(root,products,quiet) {
  const rail=root.querySelector('.rail')
  const heading=root.querySelector('h2 img')
  for(const p of products) {
    const tile=document.createElement('figure')
    tile.className='tile'
    tile.style.setProperty('--finish',p.hex)
    const knife=document.createElement('div')
    knife.className='tile-knife'
    knife.style.aspectRatio=p.aspect
    knife.style.height=p.id==='fish'?'109.5%':p.id==='vegetables'?'104.2%':'101.2%'
    if(p.id==='vegetables')knife.classList.add('reverse')
    const img=new Image()
    img.alt=''
    img.src=p.src
    knife.append(img)
    tile.append(knife)
    tile.insertAdjacentHTML('beforeend',`<figcaption>${p.name}, ${p.size}<span>Steel</span></figcaption>`)
    rail.append(tile)
  }

  // With reduced motion all six cards stay in a normal CSS grid.
  if(quiet)return {layout(){},paint(){}}

  // Keep the clipped neighbours of the first and last cards on wide screens.
  const cards=[...rail.children]
  const before=rail.lastElementChild.cloneNode(true)
  const after=rail.firstElementChild.cloneNode(true)
  for(const edge of [before,after]) {
    edge.setAttribute('aria-hidden','true')
    edge.classList.add('continuation')
    rail.append(edge)
  }

  // The two clipped neighbours borrow the timing of the nearest full card.
  const views=[...cards,before,after].map((tile,i)=>({
    tile,knife:tile.firstElementChild,caption:tile.lastElementChild,
    slot:i<cards.length?i:tile===before?0:cards.length-1
  }))
  let top,pan,start,travel,previous,height,lead,cardW
  function layout(w,h,compact) {
    height=h
    cardW=Math.min(w*(compact ? .705 : .236),h*(compact ? .406 : .42))
    const cardH=cardW*639/453
    const gap=w*(compact ? .036 : .0172)
    const track=products.length*cardW+(products.length-1)*gap
    const inset=compact ? .085*w : Math.min(.51*cardW+gap,Math.max(.025*w,w*.5-1.5*cardW-gap))
    start=track>w ? inset : (w-track)*.5
    travel=Math.max(0,track+2*start-w)
    pan=Math.min(h*(compact ? 2.9 : 2),travel*1.5)
    rail.style.setProperty('--card-width',cardW+'px')
    rail.style.top=(compact ? h*.54-cardH*.5 : h*.343)+'px'
    rail.style.setProperty('--gap',gap+'px')
    before.style.right=after.style.left=`calc(100% + ${gap}px)`
    before.hidden=after.hidden=compact || !pan
    rail.classList.toggle('has-edges',!before.hidden)
    for(const view of views) {
      const left=start+view.slot*(cardW+gap)
      view.visible=(w-left)/cardW
      view.initial=view.visible>=.36
      view.delay=.16*clamp((left-start)/Math.max(cardW,w-2*start-cardW))
      view.last=null
    }
    // Let the last visible knife settle before starting horizontal motion.
    lead=.12*h
    root.style.setProperty('--pan',pan+lead+'px')
    top=root.offsetTop
    previous=null
  }
  function inView(scroll,target) {
    return Math.max(scroll,target)>top-height && Math.min(scroll,target)<top+lead+pan
  }
  function paint(scroll) {
    const y=Math.max(-height,Math.min(lead+pan,scroll-top))
    if(y===previous)return
    previous=y
    const entry=y/height
    const title=step(-.96,-.52,entry)
    heading.style.opacity=title
    heading.style.transform=`translate3d(0,${(1-title)*75}%,0)`
    const shift=pan ? travel*ease(clamp((y-lead)/pan)) : 0
    rail.style.transform=`translate3d(${start-shift}px,0,0)`
    for(const view of views) {
      if(view.tile.hidden)continue
      // Stagger the initial row. Later knives enter as they cross the edge.
      const arrival=clamp((entry+.6-view.delay)/.74)
      const visible=view.visible+shift/cardW
      const t=view.initial ? arrival : clamp((visible-.34)/.66)
      reveal(view,arrival,t)
    }
  }
  return {layout,paint,inView}
}

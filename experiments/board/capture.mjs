import {chromium} from 'playwright-core'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {readFile, writeFile, mkdir} from 'node:fs/promises'
import {strict as assert} from 'node:assert'

const url=pathToFileURL(resolve('preview/index.html')).href
const browser=await chromium.launch({channel:'chrome',args:[
  '--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'
]})
const errors=[]
async function open(width,height,frames){
  const page=await browser.newPage({viewport:{width,height},reducedMotion:'no-preference'})
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message.slice(0,600))})
  page.on('console',m=>{
    if(m.type()==='error'){
      console.error(m.text().slice(0,900))
      errors.push(m.text().slice(0,100))
    }
  })
  await page.goto(url+(frames?'?frames':''))
  await page.waitForSelector('.product.rendered canvas',{timeout:15000})
  if(frames)await page.waitForFunction(()=>window.seekSample!==undefined)
  return page
}
try {
  // Exercise native scroll and layout before committing to the full render.
  const check=await open(1100,720,false)
  const replay=check.getByRole('button')
  await replay.waitFor({state:'visible'})
  await replay.click()
  await replay.waitFor({state:'hidden',timeout:5000})
  await replay.waitFor({state:'visible',timeout:10000})
  async function scrollStory(){
    await check.evaluate(()=>scrollTo(0,document.documentElement.scrollHeight))
    await check.waitForFunction(()=>document.querySelector('.statement').style.opacity==='1' &&
      !document.querySelector('.statement .pending') && document.querySelector('h1').style.opacity==='0')
    const top=await check.locator('main').evaluate(el=>el.getBoundingClientRect().top)
    assert.equal(top,0,'Unexpected sticky offset: '+top)
    await check.evaluate(()=>scrollTo(0,0))
    await check.waitForFunction(()=>document.querySelector('.statement').style.opacity==='0' &&
      document.querySelector('.hint').style.opacity==='1')
  }
  // Compare just the product, clear of the replay and scroll controls.
  const metal=async x=>{
    await check.mouse.move(x,300)
    await check.waitForTimeout(500)
    return check.screenshot({clip:{x:470,y:140,width:175,height:300}})
  }
  await check.waitForFunction(()=>document.querySelector('.hint').style.opacity==='1')
  assert.ok(!(await metal(90)).equals(await metal(1010)),'Steel should respond to the pointer')
  console.log('Passed pointer lighting check')
  await scrollStory()
  await check.setViewportSize({width:390,height:844})
  await scrollStory()
  console.log('Passed desktop and mobile native scroll in both directions')
  await check.setViewportSize({width:1100,height:720})
  await check.emulateMedia({reducedMotion:'reduce'})
  await check.reload()
  await replay.waitFor({state:'visible'})
  assert.equal(await check.locator('h1').evaluate(n=>getComputedStyle(n).opacity),'1')
  assert.ok((await metal(90)).equals(await metal(1010)),'Reduced motion should hold the knife still')
  await check.setViewportSize({width:390,height:844})
  await scrollStory()
  assert.deepEqual(errors,[])
  console.log('Passed replay, resize, reduced motion and console checks')
  await check.close()
  for(const [name,w,h] of [['desktop',1280,800],['mobile',468,1012]]){
    const page=await open(w,h,true)
    await mkdir('frames/'+name,{recursive:true})
    const {strike,duration}=await page.evaluate(()=>window.sampleTiming)
    const fps=50, impact=Math.round(strike*fps), end=Math.ceil(duration*fps)
    const shots=new Map([
      [0,'-macro'],[8,'-edge-in'],[18,'-reveal'],[32,'-grain'],[53,'-pull'],
      [impact-32,'-wide'],[impact-27,'-turn'],
      [impact-19,'-open'],[impact-13,'-drop'],[impact-7,'-plunge'],[impact-2,'-fall'],[impact+4,'-contact'],
      [impact+12,'-return'],[impact+40,'-mask'],[end,'']
    ])
    // A repeatable scroll pass for the film. The actual page follows
    // native scroll only, including when returning from the second block.
    const steps=180
    await writeFile('frames/'+name+'/start.txt',String(end))
    for(const [j,key] of [[16,'lift'],[34,'clear'],[54,'pivot'],[81,'edge'],
      [99,'turning'],[122,'type'],[153,'settle'],[steps,'statement']]){
      shots.set(end+j,'-'+key)
    }
    const sample=async(t,u)=>page.evaluate(([t,u])=>{
      const {reframe,zoom,gazeX,gazeY,angle,roll,pitch,bury,release,boardExit,length}=window.seekSample(t,u)
      const pending=document.querySelectorAll('.statement .pending').length
      const letters=document.querySelector('.statement .typing')?.textContent||''
      return {camera:{reframe,zoom,gazeX,gazeY},angle,roll,pitch,bury,release,boardExit,length,pending,letters}
    },[t,u])
    let lockedCamera,initialRoll
    const backtrack=[]
    for(let i=0;i<=end+steps;i++){
      const u=Math.max(0,i-end)/steps
      const state=await sample(Math.min(i/fps,duration),u)
      const {camera}=state
      if(i===0)initialRoll=state.roll
      if(i===32)assert.ok(state.roll-initialRoll>.70,'Expected over 40 degrees of roll by 640 ms')
      if(i>=end){
        if(state.release>0||state.boardExit>0)assert.ok(state.bury<0)
        if(u>.46)assert.equal(state.boardExit,1)
        if(shots.has(i))backtrack.push([u,state])
        if(u===1){
          assert.equal(state.pending,0)
          assert.equal(state.letters,'')
          assert.ok(Math.abs(state.angle-Math.PI/2)<1e-6)
          assert.ok(Math.abs(state.roll-Math.PI*2)<1e-6)
          assert.ok(Math.abs(state.length*camera.zoom/w-(w/h<=1.2?1.024:.8422))<1e-6)
        }
      }
      if(i===impact){
        assert.equal(camera.reframe,1)
        lockedCamera=camera
      }
      if(i>impact)assert.deepEqual(camera,lockedCamera,'Camera moved after impact at frame '+i)
      await page.screenshot({type:'png',path:'frames/'+name+'/'+String(i).padStart(3,'0')+'.png'})
      if(i%25===0) console.log(name,i)
      if(shots.has(i)){
        await page.screenshot({type:'jpeg',quality:94,path:'preview/'+name+shots.get(i)+'.jpg'})
        const title=await page.locator('h1').evaluate(el=>{
          const {opacity,clipPath}=getComputedStyle(el)
          return [opacity,clipPath]
        })
        if(i<=impact+12)assert.equal(title[0],'0')
        if(i===impact+40)assert.match(title[1],/^inset/)
        if(i===end)assert.deepEqual(title,['1','none'])
        if(i>end+steps/2)assert.equal(title[0],'0')
      }
    }
    for(const [u,state] of backtrack.reverse()){
      assert.deepEqual(await sample(duration,u),state,'Mismatch in reverse at '+u)
    }
    console.log(name,'passed forward and reverse, locked camera and final pose')
    await page.close()
  }
  const fallback=async name=>'url("data:image/jpeg;base64,'+(await readFile('preview/'+name+'.jpg')).toString('base64')+'")'
  const html=await readFile('preview/index.html','utf8')
  await writeFile('preview/index.html',html.replace('</style>',
    'main.still{--poster:'+await fallback('desktop')+';--second:'+await fallback('desktop-statement')+
    '} @media(max-aspect-ratio:4/5){main.still{--poster:'+await fallback('mobile')+
    ';--second:'+await fallback('mobile-statement')+'}}</style>'))
  assert.deepEqual(errors,[])
} finally { await browser.close() }

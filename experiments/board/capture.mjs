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
  for(const [name,w,h] of [['desktop',1280,800],['mobile',468,1012]]){
    const page=await open(w,h,true)
    await mkdir('frames/'+name,{recursive:true})
    const {strike,duration}=await page.evaluate(()=>window.sampleTiming)
    const fps=50, impact=Math.round(strike*fps), end=Math.ceil(duration*fps)
    const shots=new Map([
      [0,'-macro'],[32,'-grain'],[53,'-pull'],[impact-32,'-wide'],[impact-27,'-turn'],
      [impact-19,'-open'],[impact-13,'-drop'],[impact-7,'-plunge'],[impact-2,'-fall'],[impact+4,'-contact'],
      [impact+12,'-return'],[impact+40,'-mask'],[end,'']
    ])
    let lockedCamera
    for(let i=0;i<=end;i++){
      const camera=await page.evaluate(t=>{
        const {reframe,zoom,gazeX,gazeY}=window.seekSample(t)
        return {reframe,zoom,gazeX,gazeY}
      },i/fps)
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
      }
    }
    await page.close()
  }
  const fallback=async name=>'url("data:image/jpeg;base64,'+(await readFile('preview/'+name+'.jpg')).toString('base64')+'")'
  const html=await readFile('preview/index.html','utf8')
  await writeFile('preview/index.html',html.replace('</style>',
    'main.still{--poster:'+await fallback('desktop')+'} @media(max-aspect-ratio:4/5){main.still{--poster:'+await fallback('mobile')+'}}</style>'))
  assert.deepEqual(errors,[])
  const check=await open(1100,720,false)
  const replay=check.getByRole('button')
  await replay.waitFor({state:'visible'})
  await replay.click()
  await replay.waitFor({state:'hidden',timeout:5000})
  await replay.waitFor({state:'visible',timeout:10000})
  await check.setViewportSize({width:390,height:844})
  await check.emulateMedia({reducedMotion:'reduce'})
  await check.reload()
  await replay.waitFor({state:'visible'})
  assert.equal(await check.locator('h1').evaluate(n=>getComputedStyle(n).opacity),'1')
  assert.deepEqual(errors,[])
  console.log('Passed replay, resize, reduced motion and console checks')
} finally { await browser.close() }

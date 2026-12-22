import {build} from 'esbuild'
import {readFile,mkdir,writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'

const root=fileURLToPath(new URL('../../',import.meta.url))
const {outputFiles}=await build({
  absWorkingDir:root, entryPoints:['experiments/board/entry.js'], bundle:true,
  write:false,format:'iife',target:'es2020',minify:true,legalComments:'inline'
})
const data=async(path,mime)=>'data:'+mime+';base64,'+(await readFile(root+path)).toString('base64')
const stamp=await data('assets/stamp.svg','image/svg+xml')
const inter='node_modules/@fontsource-variable/inter/'
// Use the site's original line breaks, offsets and type metrics.
const page=await readFile(root+'src/page.html','utf8')
const style=await readFile(root+'src/style.css','utf8')
const statement=page.match(/<p class="statement">[\s\S]*?<\/p>/)?.[0]
const rules=style.match(/\.statement \{position:absolute;[\s\S]*?(?=\.black,\.study,\.brand)/)?.[0]
if(!statement||!rules)throw Error('Missing statement in site sources')
const html=`<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Simple Knives — The Chef</title>
<link rel="icon" href="${stamp}">
<style>
@font-face{font-family:Inter;src:url("${await data(inter+'files/inter-latin-wght-normal.woff2','font/woff2')}") format('woff2');font-weight:100 900;font-display:swap}
*{box-sizing:border-box}
body,h1,p{margin:0}
body{background:#f8f8f8;color:#101010;font:400 16px/1.1 Inter,Arial,sans-serif;-webkit-font-smoothing:antialiased}
/* Round the sticky boundary to the same CSS pixels as native scrollY. */
.story{height:365vh;height:calc(265svh + 100dvh);height:round(up,calc(265svh + 100dvh),1px)}
main{width:100%;height:100vh;height:100dvh;position:sticky;top:0;overflow:hidden;isolation:isolate}
${rules}
@media (max-width:520px) and (max-aspect-ratio:6/5) {
  .statement {font-size:6.55vw;line-height:1.06;top:calc(50% - 18vw)}
  .statement .typing::after {top:.165em}
}
.hint{position:absolute;right:2.1%;bottom:max(2.6%,env(safe-area-inset-bottom));display:flex;align-items:center;
gap:12px;min-height:44px;font-size:clamp(11px,.76vw,16px);letter-spacing:-.025em;opacity:0}
.hint::after{content:"";width:1px;height:2.2em;background:currentColor}
@media(max-aspect-ratio:4/5){.hint{right:5%}}
.product,canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.product img{display:none}
h1{position:absolute;width:100%;left:0;top:43.5%;transform:translateY(-50%);opacity:0}
h1 img{display:block;width:100%;height:auto}
button{position:absolute;left:2.1%;bottom:max(2.6%,env(safe-area-inset-bottom));display:flex;align-items:center;
gap:10px;padding:0;min-height:44px;background:transparent;border:0;color:inherit;cursor:pointer;
font:400 clamp(12px,.82vw,16px)/1 Inter,Arial,sans-serif;letter-spacing:-.03em}
button svg{width:18px;height:18px;transition:transform .45s}
button:hover svg{transform:rotate(-60deg)}
button:focus-visible{outline:1px solid;outline-offset:4px}
button:disabled{visibility:hidden}
@media(max-aspect-ratio:4/5){button{left:5%} h1{top:45%}}
@media(prefers-reduced-motion:reduce){button svg{transition:none}.story{height:200vh;height:200dvh}}
.story:has(.still){height:auto}
main.still{height:auto;position:relative}
main.still>*{display:none}
main.still::before,main.still::after{content:"";display:block;height:100vh;height:100dvh;background:center/contain no-repeat var(--poster)}
main.still::after{background-image:var(--second)}
</style></head>
<body><div class="story"><main>
<h1><img alt="Simple Knives" src="${await data('assets/wordmark.png','image/png')}"></h1>
${statement}
<div class="product" role="img" aria-label="The Chef, a hammered steel knife">
<img class="surface" alt="" src="${await data('assets/chef.png','image/png')}">
<img class="mark" alt="" src="${stamp}"></div>
<button type="button" disabled aria-label="Replay animation"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4.2 9a8.6 8.6 0 1 1 .7 8M4 3v6h6"/></svg>Replay</button>
<span class="hint" aria-hidden="true">Scroll to explore</span>
</main></div>
<script>${outputFiles[0].text}</script>
<script type="text/plain" id="licenses">${await readFile(root+inter+'LICENSE','utf8')}\n${await readFile(root+'node_modules/three/LICENSE','utf8')}</script>
</body></html>`
await mkdir(root+'preview',{recursive:true})
await writeFile(root+'preview/index.html',html)

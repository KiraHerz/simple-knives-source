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
const html=`<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Simple Knives — The Chef</title>
<link rel="icon" href="${stamp}">
<style>
@font-face{font-family:Inter;src:url("${await data(inter+'files/inter-latin-wght-normal.woff2','font/woff2')}") format('woff2');font-weight:100 900;font-display:swap}
*{box-sizing:border-box}
body,h1{margin:0}
body{background:#f8f8f8;color:#101010;overflow:hidden}
main{width:100%;height:100vh;height:100dvh;position:relative;overflow:hidden;isolation:isolate}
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
@media(prefers-reduced-motion:reduce){button svg{transition:none}}
main.still{background:center/contain no-repeat var(--poster)}
main.still>*{display:none}
main.still::before{content:'The Chef';font:italic 3em Georgia;position:absolute;inset:10%;text-align:center;z-index:-1}
</style></head>
<body><main>
<h1><img alt="Simple Knives" src="${await data('assets/wordmark.png','image/png')}"></h1>
<div class="product" role="img" aria-label="The Chef in a walnut cutting board">
<img class="surface" alt="" src="${await data('assets/chef.png','image/png')}">
<img class="mark" alt="" src="${stamp}"></div>
<button type="button" disabled aria-label="Replay animation"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4.2 9a8.6 8.6 0 1 1 .7 8M4 3v6h6"/></svg>Replay</button>
</main>
<script>${outputFiles[0].text}</script>
<script type="text/plain" id="licenses">${await readFile(root+inter+'LICENSE','utf8')}\n${await readFile(root+'node_modules/three/LICENSE','utf8')}</script>
</body></html>`
await mkdir(root+'preview',{recursive:true})
await writeFile(root+'preview/index.html',html)

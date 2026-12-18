import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import sharp from 'sharp'

const root = fileURLToPath(new URL('.', import.meta.url))
const file = path => new URL(path, import.meta.url)
const read = path => readFile(file(path), 'utf8')
const fonts = {
  'inter.woff2': '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2',
  'cormorant.woff2': '@fontsource/cormorant-garamond/files/cormorant-garamond-latin-500-normal.woff2',
  'italic.woff2': '@fontsource/cormorant-garamond/files/cormorant-garamond-latin-400-italic.woff2',
  'eb.woff2': '@fontsource/eb-garamond/files/eb-garamond-latin-400-normal.woff2',
}
const photos = new Set(['red.png', 'green.png', 'silver.png', 'cut-study.png'])

async function inlineAsset(name) {
  let bytes, mime
  if (Object.hasOwn(fonts, name)) {
    mime = 'font/woff2'
    bytes = await readFile(file('node_modules/' + fonts[name]))
  } else if (photos.has(name)) {
    mime = 'image/webp'
    bytes = await sharp(fileURLToPath(file('assets/' + name)))
      .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 90 }).toBuffer()
  } else {
    mime = name.endsWith('.svg') ? 'image/svg+xml' : 'image/png'
    bytes = await readFile(file('assets/' + name))
  }
  if (!bytes.length) throw new Error('Empty asset: ' + name)
  return 'data:' + mime + ';base64,' + bytes.toString('base64')
}

const [template, style, setStyle, bundle] = await Promise.all([
  read('src/page.html'), read('src/style.css'), read('src/set.css'),
  build({
    absWorkingDir: root, entryPoints: ['src/main.js'], write: false,
    format: 'iife', bundle: true, minify: true, target: 'es2020',
    charset: 'utf8', legalComments: 'inline',
  }),
])

for (const marker of ['<!--STYLES-->', '<!--SCRIPTS-->']) {
  if (template.split(marker).length !== 2) throw new Error('Expected exactly one ' + marker)
}

// Keep the runtime and font notices in the standalone file as well.
const vendors = ['three', '@fontsource-variable/inter', '@fontsource/cormorant-garamond', '@fontsource/eb-garamond']
const licenses = await Promise.all(vendors.map(pkg => read('node_modules/' + pkg + '/LICENSE')))
const script = bundle.outputFiles[0].text
const source = template
  .replace('<!--STYLES-->', () => '<style>\n' + style + '\n' + setStyle + '\n</style>')
  .replace('<!--SCRIPTS-->', () => '<script>\n' + script + '\n</script>\n' +
    '<script type="text/plain" id="licenses">\n' + licenses.join('\n\n') + '\n</script>')

// Substitute after bundling so the same path works in CSS, HTML and JS literals.
const asset = /(?:\.\/)?assets\/([\w.-]+\.(?:png|svg|woff2))\b/g
const names = new Set([...source.matchAll(asset)].map(m => m[1]))
const data = new Map()
for (const name of names) data.set(name, await inlineAsset(name))
const html = source.replace(asset, (_, name) => data.get(name))
await mkdir(file('dist/'), { recursive: true })
await writeFile(file('dist/index.html'), html)
console.log('dist/index.html — %s assets, %s MB', data.size, (Buffer.byteLength(html) / 1e6).toFixed(2))

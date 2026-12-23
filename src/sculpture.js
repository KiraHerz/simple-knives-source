import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, Mesh, BufferGeometry,
  Float32BufferAttribute, ShaderMaterial, DataTexture, LinearFilter, LinearMipmapLinearFilter,
  RepeatWrapping
} from 'three'
import { makeSection } from './section.js'
import { mountBoard } from './wood.js'
import { boardLighting } from './steel.js'

// Coordinates are normalized to the artwork. Use the same UV projection as
// in the storyboard, including its transparent margins and non-square pixels.
const ratio = 260 / 1617
// The handle is offset from the centre of the transparent artwork.
const pivot = (.301-.5)*ratio
const smooth = (a,b,x) => {
  const u = Math.min(1, Math.max(0,(x-a)/(b-a)))
  return u*u*(3-2*u)
}

// Read each image once. The silhouette and the GPU use the same copy of
// the pixels, even if the poster has been hidden or the context restored.
function pixels(image) {
  const canvas = document.createElement('canvas')
  const w = canvas.width = image.naturalWidth
  const h = canvas.height = image.naturalHeight
  const ctx = canvas.getContext('2d', {willReadFrequently:true})
  ctx.drawImage(image, 0, 0)
  return ctx.getImageData(0,0,w,h)
}

function sculpture({data,width:w,height:h}) {
  const rows = []
  for (let y=0;y<h;y++) {
    let a=0, b=w-1
    const alpha = x => data[(y*w+x)*4+3]
    while (a<w && alpha(a)<136) a++
    if (a===w) continue
    while (b>a && alpha(b)<136) b--
    // Interpolate the half-coverage crossings even on the thin spine.
    const crossing=(x,d)=>{
      const inside=alpha(x), outside=alpha(x+d)
      return (x+.5+d*(inside-135.5)/(inside-outside))/w
    }
    rows.push({a:crossing(a,-1), b:crossing(b,1), v:(y+.5)/h})
  }

  // Smooth subpixel steps from the raster silhouette before computing normals.
  // Reject large jumps so the sharp corners stay in place.
  const contour=rows.map(({a,b,v},i)=>{
    const filter=(key,u)=>{
      let sum=0, weight=0
      for (let j=-7;j<=7;j++){
        const x=rows[i+j]?.[key]
        if(x==null || Math.abs(x-u)>.015)continue
        sum+=x*(8-Math.abs(j))
        weight+=8-Math.abs(j)
      }
      return sum/weight
    }
    if(v<.08 || v>.898)return rows[i]
    return {a:filter('a',a),b:filter('b',b),v}
  })

  // Share vertices at the two silhouettes so the normals are continuous
  // when the camera sees the object edge on.
  const positions=[], uvs=[], margins=[], indices=[]
  const n=144
  const along=x=>.5-.5*Math.cos(Math.PI*x)
  let row=0
  for (let i=0;i<contour.length;i++) {
    const {a,b,v}=contour[i]
    if (i%(v<.595?2:4) && i>18 && i<contour.length-24 && (v<.595 || v>.663)) continue
    // At the shoulder the right outline changes very quickly. Keep the
    // vertices on the rounded part aligned from row to row, independently
    // of that outline. Otherwise long diagonal triangles crease the light.
    const end=Math.min(b,.518)
    const blend=smooth(.636,.663,v)
    const span=(end-a)*(1-blend)+(b-a)*blend
    const align=smooth(.4,.51,v)*(1-smooth(.635,.685,v))
    const radius=span*ratio*.46
    for (let j=0;j<n;j++) {
      const k=Math.min(j,n-j)/(n/2)
      const split=k<=.625 ? a+span*along(k/.625)
        : a+span+(b-a-span)*along((k-.625)/.375)
      const u=(a+(b-a)*along(k))*(1-align)+split*align
      const q=Math.min(1,Math.max(0,(u-a)/(b-a)))
      const f=Math.min(1,Math.max(0,(u-a)/span))
      const round=smooth(.424+.124*f,.609+.047*f,v)
      const fillet=1-smooth(.69,1,f)*(1-smooth(.629,.666,v))
      const curved=2*radius*Math.sqrt(f*(1-f))*fillet
      // Round the spine over a short radius and grind the opposite edge
      // down to a fine bevel. Keep both widths in the blade's own space.
      const spine=Math.min(1,(u-a)/.021)
      const grind=Math.min(1,(b-u)/.021)
      const plate=(.0039-.0032*q)*smooth(.051,.195,v)*Math.sqrt(spine*(2-spine))*grind
      const z=plate*(1-smooth(.515,.648,v)*(1-smooth(.7,1,f)*(1-blend)))+curved*round
      const seam=j===0 || j===n/2 || i===0 || i===contour.length-1
      positions.push((u-.5)*ratio-pivot,.5-v,seam?0:(j<n/2?z:-z))
      uvs.push(u,1-v)
      margins.push(u-a,b-u)
      if (row) {
        const a0=(row-1)*n+j, a1=(row-1)*n+(j+1)%n
        indices.push(a0,a0+n,a1,a1,a0+n,a1+n)
      }
    }
    row++
  }
  const geo=new BufferGeometry()
  geo.setAttribute('position',new Float32BufferAttribute(positions,3))
  geo.setAttribute('uv',new Float32BufferAttribute(uvs,2))
  geo.setAttribute('margins',new Float32BufferAttribute(margins,2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return {geo,n}
}

const vertexShader = `
attribute vec2 margins;
varying vec2 edgeDistance;
varying vec3 bladeX,bladeY;
varying vec2 useUV;
varying vec3 viewN, localN;
varying vec2 across;
#ifdef BOARD_LIGHT
varying vec3 eyeRay;
#endif
void main(){
  useUV=uv;
  edgeDistance=margins;
  localN=normal;
  viewN=normalize(normalMatrix*normal);
  bladeX=normalize(normalMatrix[0]);
  bladeY=normalize(normalMatrix[1]);
  across=normalize(vec2(bladeY.y,-bladeY.x));
  vec4 eye=modelViewMatrix*vec4(position,1.);
  #ifdef BOARD_LIGHT
  eyeRay=eye.xyz;
  #endif
  gl_Position=projectionMatrix*eye;
}`

// The studio is fixed in view space. The surface normals, including the
// hammered relief, rotate with the knife.
const fragmentShader = `
uniform sampler2D finish;
uniform sampler2D hammerMap;
uniform sampler2D ribbon;
uniform sampler2D polish;
uniform float mark, tilt;
#ifdef BOARD_LIGHT
uniform float boardLevel;
#endif
varying vec2 edgeDistance;
varying vec3 bladeX,bladeY;
varying vec2 useUV;
varying vec3 viewN, localN;
varying vec2 across;
#ifdef BOARD_LIGHT
varying vec3 eyeRay;
#endif
float band(float x, float width){
  float t=x/width;
  return exp(-t*t);
}
void main() {
  vec2 st=useUV;
  vec3 surface=normalize(viewN);
  vec3 objectN=normalize(localN);
  vec2 along=vec2(-across.y,across.x);
  vec4 texel=texture2D(finish, st);
  vec3 base=texel.rgb/max(.001,texel.a);
  float v=1.-st.y;
  float shoulder=.49+.147*sqrt(smoothstep(.092,.58,st.x));
  float roundness=smoothstep(shoulder-.034,shoulder+.025,v);
  float face=smoothstep(.5,.97,abs(objectN.z));
  vec3 hammerData=texture2D(hammerMap,st).rgb-128./255.;
  vec2 relief=hammerData.rg*2.;
  float rim=clamp(hammerData.b/3.,-.15,.15);
  float detail=face*(1.-roundness)*smoothstep(.93,1.,texel.a)
               *smoothstep(.004,.027,min(edgeDistance.x,edgeDistance.y));
  #ifdef BOARD_LIGHT
  vec3 V=normalize(-eyeRay);
  ${boardLighting}
  #else
  // Keep the perspective silhouette, but don't move reflections during a pan.
  const vec3 V=vec3(0.,0.,1.);
  // The gradients and fine grind turn with the metal, including the back.
  vec2 slope=relief*vec2(.46,.51)+vec2((.81-base.g)*.39,0.);
  vec3 N=normalize(surface+(bladeX*slope.x+bladeY*slope.y)*detail);
  vec3 R=reflect(-V,N);
  float cosine=clamp(dot(surface,V),0.,1.);
  float fresnel=pow(1.-cosine,3.);
  float glancing=1.-smoothstep(.05,.95,cosine);
  vec3 silver=vec3(.965,.982,1.);

  float window=band(dot(R,vec3(.79,.48,-.38))+.19,.28);
  float reflection=.709+.161*R.z+.102*window-.15*glancing;
  vec3 blade=(base+.69*rim*detail)*reflection;
  blade+=silver*(.22*window*glancing+.19*fresnel);
  float hammer=detail*smoothstep(.035,.31,length(relief)+abs(rim));
  float catchLight=dot(R,vec3(-.57,.79,.22));
  float softness=min(.28,.11+.36*fwidth(catchLight));
  blade+=hammer*(.115*band(catchLight-.14,softness)*(.11/softness)-.065*band(catchLight+.18,.18));
  blade+=detail*dot(relief,vec2(.08*tilt,.095*R.y));

  // Two broad reflections describe the curve of the satin finish.
  float x=dot(surface.xy,across);
  float lane=x-.17*tilt+.22*(v-.72)+.11*dot(R.xy,along);
  float soft=band(lane+.44,.34);
  float fill=band(lane-.55,.195);
  float dark=band(lane-.185,.244);
  float studio=.505+.39*soft+.41*fill-.285*dark
              +.085*band(lane+.465,.153)-.20*band(lane+.87,.20)+.19*fresnel;
  vec3 satin=mix(silver*studio,base,.105+.145*face);
  vec3 col=mix(blade,satin,roundness);
  float edge=(1.-face)*(1.-roundness);
  col=mix(col,silver*(.39+.5*window),edge);
  float curve=smoothstep(.35,.52,st.x)*(1.-smoothstep(.52,.67,st.x))*band(v-.619,.036);
  col=mix(col,base*.86,.9*curve);
  // The honed bevel and polished lip have their own reflections.
  vec2 aa=max(fwidth(edgeDistance)*.58,vec2(.0003));
  vec2 bevel=1.-smoothstep(vec2(.014,.016)-aa,vec2(.014,.016)+aa,edgeDistance);
  float edgeLight=.55+.19*R.z+.105*window;
  float plate=(1.-roundness)*(1.-smoothstep(.615,.623,v));
  col=mix(col,silver*edgeLight,plate*bevel.y*.82);
  col+=plate*silver*(.14*bevel.x+.165*band(edgeDistance.y-.008,.003+aa.y));
  float lip=1.-smoothstep(.0045-aa.y,.0045+aa.y,edgeDistance.y);
  col=mix(col,silver*(.26+.12*window),plate*lip);
  // Fine satin on the handle, transverse honing marks on the blade. Mips
  // integrate the subpixel strokes during a turn, avoiding temporal noise.
  vec2 grindUV=vec2(st.x*.105+v*.035,v*3.35);
  float satinGrain=texture2D(polish,grindUV).r-.5;
  float fine=texture2D(polish,grindUV*vec2(3.2,3.8)).g-.5;
  float grain=texture2D(polish,st*vec2(1.05,6.53)).b-.5;
  col+=(satinGrain*.064+fine*.087+grain*.038)*mix(.78,.93,roundness);
  #endif
  // Roll off the very brightest whites, keeping the texture in the light.
  vec3 peak=max(col-.83,vec3(0.));
  col-=peak*peak/(peak+.232);
  vec2 logo=(st-vec2(.287,.139))*vec2(7.85,48.85)+.5;
  if(mark>.0 && objectN.z>0. && min(logo.x,logo.y)>.0 && max(logo.x,logo.y)<1.){
    col=mix(col,vec3(.062),mark*texture2D(ribbon,logo).a);
  }
  gl_FragColor=vec4(col,1.);
}`

function texture({data,width,height},anisotropy=4) {
  const tex=new DataTexture(new Uint8Array(data.buffer),width,height)
  tex.flipY=true
  tex.premultiplyAlpha=true
  tex.generateMipmaps=true
  tex.magFilter=LinearFilter
  tex.minFilter=LinearMipmapLinearFilter
  tex.anisotropy=anisotropy
  tex.needsUpdate=true
  return tex
}

// Pack the two slopes and the rim contrast once instead of performing four
// anisotropic neighbour reads per pixel on every frame. The source is much
// wider than the model, so match the physical sample spacing on both axes.
function makeHammerMap({data:rgba,width,height},anisotropy) {
  const data=new Uint8ClampedArray(rgba.length)
  const dx=Math.round(1.3*width/(height*ratio))*4
  const dy=width*4
  for(let i=0;i<rgba.length;i+=4) {
    data[i]=data[i+1]=data[i+2]=128
    data[i+3]=255
    if(rgba[i+3]<240 || i<2*dy || i>=rgba.length-2*dy || i%dy<dx || i%dy>=dy-dx)continue
    const g=i+1
    const right=rgba[g+dx], left=rgba[g-dx]
    const up=.7*rgba[g-dy]+.3*rgba[g-2*dy]
    const down=.7*rgba[g+dy]+.3*rgba[g+2*dy]
    data[i]=128+.5*(right-left)
    data[i+1]=128+.5*(up-down)
    data[i+2]=128+3*(rgba[g]-.25*(left+right+up+down))
  }
  return texture({data,width,height},anisotropy)
}

// A repeatable microfinish in UV space. Keep this separate from the photo
// so the metal still resolves at macro scale without enlarging the bundle.
function makePolish() {
  const width=512, data=new Uint8Array(width*width*4)
  let state=341
  for(let i=0;i<data.length;i++) {
    state=(Math.imul(state,1664525)+1013904223)>>>0
    data[i]=(i%4===3) ? 255 : state>>>24
  }
  const tex=texture({data,width,height:width},2)
  tex.wrapS=tex.wrapT=RepeatWrapping
  return tex
}

export async function makeView(root) {
  const surface=root.querySelector('.surface'), stamp=root.querySelector('.mark')
  await Promise.all([surface.decode(),stamp.decode()])
  const canvas=document.createElement('canvas')
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,premultipliedAlpha:true,powerPreference:'low-power'})
  if(!gl) return null
  const renderer=new WebGLRenderer({canvas,context:gl,alpha:true,antialias:true})
  renderer.setClearColor(0,0)
  // The focal plane still spans one viewport height, matching the layout.
  const distance=3.65
  const camera=new PerspectiveCamera(360/Math.PI*Math.atan(.5/distance),1,.1,20)
  camera.position.z=distance
  const scene=new Scene()
  const artwork=pixels(surface)
  const anisotropy=Math.min(16,renderer.capabilities.getMaxAnisotropy())
  const uniforms={
    finish:{value:texture(artwork,anisotropy)},hammerMap:{value:makeHammerMap(artwork,anisotropy)},
    ribbon:{value:texture(pixels(stamp))},polish:{value:makePolish()},
    mark:{value:0},tilt:{value:0}
  }
  const material=new ShaderMaterial({vertexShader,fragmentShader,uniforms})
  // Two lighting setups share one mesh, texture set and WebGL context.
  const openingMaterial=new ShaderMaterial({vertexShader,fragmentShader,defines:{BOARD_LIGHT:1},
    uniforms:{...uniforms,boardLevel:{value:0}}})
  const {geo,n}=sculpture(artwork)
  const mesh=new Group()
  const intact=new Mesh(geo,material)
  const section=makeSection(geo,material,n)
  mesh.add(intact,section.group)
  scene.add(mesh)
  const placeBoard=mountBoard({scene,mesh,geo,n,uniforms:openingMaterial.uniforms,camera})
  let width,height,lost=false
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault()
    lost=true
    root.classList.remove('rendered')
  })
  canvas.addEventListener('webglcontextrestored',()=>{
    lost=false
    window.dispatchEvent(new Event('resize'))
  })
  root.appendChild(canvas)
  return function render(p,w,h) {
    if(lost) return
    if(width!==w || height!==h) {
      width=w; height=h
      const density=Math.max(1.25,window.devicePixelRatio || 1)
      renderer.setPixelRatio(Math.min(density,2.5,Math.sqrt(5600000/(w*h))))
      renderer.setSize(w,h,false)
      camera.aspect=w/h
      camera.updateProjectionMatrix()
    }
    mesh.scale.setScalar(p.length/h)
    const shift=pivot*p.length
    mesh.position.set((p.x-w/2+shift*Math.cos(p.angle))/h,(h/2-p.y-shift*Math.sin(p.angle))/h,(p.depth||0)/h)
    mesh.rotation.set(p.pitch,p.roll,-p.angle,'ZXY')
    section.group.visible=p.spread>0
    intact.visible=!section.group.visible
    if(section.group.visible)section.spread(p.spread)
    uniforms.tilt.value=Math.sin(p.roll)
    uniforms.mark.value=p.mark
    intact.material=p.pin ? openingMaterial : material
    placeBoard(p,w,h)
    renderer.render(scene,camera)
    if(section.group.visible)section.project(camera,p.guides,w,h)
    root.classList.add('rendered')
  }
}

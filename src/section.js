import {BufferGeometry, Float32BufferAttribute, Group, MathUtils, Mesh, ShaderMaterial, Vector3} from 'three'

// Only the slice between these two planes opens into concentric layers.
// The parent knife is still a single continuous mesh outside this shot.
const sectionCenter=.795
// The sleeve travels towards the heel. Frame its final location so the
// fully separated pieces still sit symmetrically around the optical axis.
const sleeveTravel=.045
export const sectionFocus=sectionCenter+sleeveTravel
const halfWidth=.017
const radii=[1,.775,.47,0]

const vertexShader=`
attribute vec4 profile;
varying vec4 layer;
varying vec3 viewN;
varying vec2 radial;
void main(){
  layer=profile;
  radial=vec2(position.x,position.z/.92);
  viewN=normalMatrix*normal;
  gl_Position=projectionMatrix*(modelViewMatrix*vec4(position,1.));
}`

const fragmentShader=`
uniform sampler2D polish;
varying vec4 layer;
varying vec3 viewN;
varying vec2 radial;
float band(float x, float width) {
  float c=x/width;
  return exp(-c*c);
}
void main(){
  // Sliding the layers apart keeps the same light on each surface.
  vec3 R=reflect(vec3(0.,0.,-1.),normalize(viewN));
  float r=layer.x, depth=layer.y, id=layer.z;
  float rim=layer.w;
  float graphite=1.-step(.5,abs(id-1.));
  float core=step(1.5,id);
  float outer=mix(mix(1.,.775,graphite),.47,core);
  float inner=mix(.775,.47,graphite)*(1.-core);
  float gap=min(outer-r,r-inner+core);
  float brush=texture2D(polish,radial*vec2(16.,21.)).r-.5;
  // Concentric machining marks on the plane, brushed grain on the barrel.
  float grooves=sin(r*410.)*(1.-smoothstep(.004,.012,fwidth(r)));
  float cut=.60+.04*grooves+.085*brush;
  cut+=.19*band(gap-.038,.008)-.26*band(gap-.021,.007);
  cut+=core*(.14-.21*band(r-.365,.009)+.22*band(r-.38,.007));
  // The barrel reflects the room as it rotates.
  float k=R.y+.28*R.x;
  float wall=.51+.33*band(k-.32,.34)-.255*band(k+.18,.28)+.21*band(k+.72,.20);
  wall+=.10*brush;
  float edge=min(depth,1.-depth);
  wall+=.145*band(edge-.04,.025)-.11*band(edge-.097,.021);
  float value=mix(cut,wall,step(.5,abs(rim)));
  value*=1.-graphite*.62;
  value+=graphite*.085*band(k-.38,.18)*step(.5,rim);
  if(rim<-.5)value*=.22+.53*pow(abs(2.*depth-1.),2.);
  if(abs(rim)<.5) {
    float width=max(.004,.58*fwidth(r));
    value=mix(value,.35,1.-smoothstep(.009-width,.009+width,gap));
  }
  vec3 tint=mix(vec3(.985,.995,1.),vec3(.86,.91,1.),graphite);
  gl_FragColor=vec4(clamp(tint*value,.025,1.),1.);
}`

// Reuse the exact boundary loops and surface normals from the intact model.
// No clipping planes or transparent duplicates are needed at the two cuts.
export function makeSection(source,steel,n) {
  const {position}=source.attributes
  const count=position.count/n
  function rowAt(v) {
    let row=0
    while(row<count-1 && .5-position.getY(row*n)<v)row++
    return row
  }
  const nose=rowAt(sectionCenter-halfWidth), heel=rowAt(sectionCenter+halfWidth)
  const lower=position.getY(heel*n), upper=position.getY(nose*n)
  const middle=(upper+lower)*.5
  const center=row=>(position.getX(row*n)+position.getX(row*n+n/2))*.5
  const group=new Group()
  const parts=Array.from({length:5},()=>{
    const part=new Group()
    group.add(part)
    return part
  })
  const sectionMaterial=new ShaderMaterial({vertexShader,fragmentShader,uniforms:steel.uniforms})

  function skin(part,start,end) {
    const geo=new BufferGeometry()
    for(const [key,attribute] of Object.entries(source.attributes))geo.setAttribute(key,attribute)
    geo.setIndex(source.index)
    geo.setDrawRange(start*6*n,(end-start)*6*n)
    part.add(new Mesh(geo,steel))
  }
  skin(parts[0],heel,count-1)
  skin(parts[1],nose,heel)
  skin(parts[4],0,nose)

  // Interpolate between corresponding points on the two slightly oval cuts.
  // Each layer has its own end faces and bore, even when viewed obliquely.
  function addMetal(part,build) {
    const points=[], normals=[], profiles=[], indices=[]
    function strip(id,side,r0,d0,r1,d1) {
      const start=points.length/3
      for(let ring=0;ring<2;ring++) {
        const r=ring?r1:r0, d=ring?d1:d0
        const cx=center(heel)*(1-d)+center(nose)*d
        for(let j=0;j<n;j++) {
          const a=heel*n+j, b=nose*n+j
          const x=position.getX(a)*(1-d)+position.getX(b)*d-cx
          const z=position.getZ(a)*(1-d)+position.getZ(b)*d
          points.push(cx+x*r,lower+(upper-lower)*d,z*r)
          if(side)normals.push(side*x,0,side*z/(.92*.92))
          else normals.push(0,Math.sign(r0-r1),0)
          profiles.push(r,d,id,side)
          if(!ring) {
            const i=start+j,k=start+(j+1)%n
            indices.push(i,k,i+n,k,k+n,i+n)
          }
        }
      }
    }
    const face=(id,d,outward=d)=>strip(id,0,radii[id+1-outward],d,radii[id+outward],d)
    build(strip,face)
    const geo=new BufferGeometry()
    geo.setAttribute('position',new Float32BufferAttribute(points,3))
    geo.setAttribute('normal',new Float32BufferAttribute(normals,3))
    geo.setAttribute('profile',new Float32BufferAttribute(profiles,4))
    geo.setIndex(indices)
    part.add(new Mesh(geo,sectionMaterial))
  }
  for(let id=0;id<3;id++) {
    addMetal(parts[id+1],(strip,face)=>{
      face(id,0)
      face(id,1)
      if(id>0)strip(id,1,radii[id],0,radii[id],1)
      if(id<2)strip(id,-1,radii[id+1],1,radii[id+1],0)
    })
  }
  // The cut on each fixed end shares its plane with the adjacent slice
  // but faces the opposite way.
  for(const end of [0,1])addMetal(parts[end?4:0],(_,face)=>{
    for(let id=0;id<3;id++)face(id,end,1-end)
  })

  // Place each pivot on the centreline of the actual oval section.
  const axisX=(center(heel)+center(nose))*.5
  const [cap,shell,sleeve,core,blade]=parts
  for(const layer of [shell,sleeve,core]) {
    layer.position.x=axisX
    for(const child of layer.children)child.position.x=-axisX
  }
  const {smoothstep,degToRad}=MathUtils
  function spread(amount) {
    // Overlap the end of one slide with the start of the next. All cues
    // use the same scroll coordinate, so reversing retraces each step.
    const ends=smoothstep(amount,0,.66)
    cap.position.y=-(.18+sleeveTravel)*ends
    blade.position.y=(.18-sleeveTravel)*ends
    shell.position.y=-(.105+sleeveTravel)*smoothstep(amount,.125,.635)
    sleeve.position.y=-sleeveTravel*smoothstep(amount,.355,.83)
    core.position.y=(.105-sleeveTravel)*smoothstep(amount,.585,1)

    // Let the nested profiles clear before rolling about their own axes.
    shell.rotation.y=degToRad(24)*smoothstep(amount,.30,.67)
    sleeve.rotation.y=degToRad(-30)*smoothstep(amount,.66,.88)
    core.rotation.y=degToRad(26)*smoothstep(amount,.79,1)
  }
  const anchor=new Vector3()
  function project(camera,guides,w,h) {
    for(let i=0;i<3;i++) {
      const part=parts[i+1]
      anchor.set(0,middle,0).applyMatrix4(part.matrixWorld).project(camera)
      guides[i].style.left=(anchor.x+1)*w*.5+'px'
      guides[i].style.top=(1-anchor.y)*h*.5+'px'
    }
  }
  return {group,spread,project}
}

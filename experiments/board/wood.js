import {
  BufferGeometry, Float32BufferAttribute, Mesh, Group, DataTexture, RedFormat,
  LinearFilter, RepeatWrapping, ShaderMaterial, PlaneGeometry, Vector3
} from 'three'
import { lightSteel } from './steel.js'

// Coordinates are relative to board width. The upper face is local y = 0.
// Concentric rounded contours describe the two rolled edges and milled channel.
const halfDepth=.236, thickness=.062, radius=.063
function shape(){
  const points=[], indices=[], segments=18, stride=4*(segments+1)
  function ring(inset,y){
    const first=points.length/3, r=radius-inset
    for(let quadrant=0;quadrant<4;quadrant++){
      const cx=(quadrant===0||quadrant===3?1:-1)*(.5-radius)
      const cz=(quadrant<2?1:-1)*(halfDepth-radius)
      for(let j=0;j<=segments;j++){
        const a=(quadrant+j/segments)*Math.PI*.5
        points.push(cx+r*Math.cos(a),y,cz+r*Math.sin(a))
      }
    }
    if(first)for(let j=0;j<stride;j++){
      const i=first+j,k=first+(j+1)%stride
      indices.push(i-stride,i,k-stride,k-stride,i,k)
    }
  }
  for(let j=0;j<=10;j++){
    const a=j*Math.PI/20
    ring(.011*(1-Math.sin(a)),-thickness+.011*(1-Math.cos(a)))
  }
  for(let j=0;j<=10;j++){
    const a=j*Math.PI/20
    ring(.008*(1-Math.cos(a)),-.008*(1-Math.sin(a)))
  }
  ring(.024,0)
  for(let j=0;j<=18;j++)ring(.026+.017*j/18,-.0048*Math.sin(j*Math.PI/18)**2)
  ring(.05,0)
  const center=points.length/3
  points.push(0,0,0)
  for(let j=0;j<stride;j++)indices.push(center,center-stride+(j+1)%stride,center-stride+j)
  const geo=new BufferGeometry()
  geo.setAttribute('position',new Float32BufferAttribute(points,3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

function noiseMap(){
  const data=new Uint8Array(512*512)
  let seed=38127
  for(let n=0;n<data.length;n++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    data[n]=seed>>>24
  }
  const tex=new DataTexture(data,512,512,RedFormat)
  tex.magFilter=tex.minFilter=LinearFilter
  tex.wrapS=tex.wrapT=RepeatWrapping
  tex.needsUpdate=true
  return tex
}

const vert=`
varying vec3 pos;
varying vec3 norm;
void main(){
  pos=position;
  norm=normal;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`
const distanceFn=`
float boundary(vec2 p){
  vec2 q=abs(p)-vec2(.437,.173);
  return min(max(q.x,q.y),0.)+length(max(q,0.))-.063;
}`
const wood=`
varying vec3 pos;
varying vec3 norm;
uniform sampler2D grain, logo;
uniform vec3 contact, reach;
uniform float incision;
${distanceFn}
float noise(vec2 p){return texture2D(grain,(p+.5)/512.).r-.5;}
float bell(float v){return exp(-v*v);}
void main(){
  vec3 N=normalize(norm);
  float x=pos.x, y=pos.y, z=pos.z;
  // Split walnut into long staves. Sawing the same growth rings in three
  // dimensions lets the edge grain continue around the bullnose.
  float strip=floor((z+.23)*12.8);
  float seed=noise(vec2(5.,strip+16.));
  float u=x+seed*3.;
  float curve=z+.011*noise(vec2(u*2.,strip+10.))+.003*noise(vec2(7.*u,z*15.))+.0013*noise(vec2(13.*u,67.*z));
  vec2 section=vec2(curve-strip/12.8+.15+seed*.10, (y-.042+.02*seed)*.9+.016*sin(x*5.+strip));
  float rings=length(section)+.00085*noise(vec2(u*26.,(curve+y)*80.));
  float phase=rings*112.;
  float antialias=1.-smoothstep(.15,.83,fwidth(phase));
  float line=bell((fract(phase)-.48)*5.)*antialias;
  float along=curve-.48*y;
  float figure=noise(vec2(3.9*u,44.*rings))+noise(vec2(7.*u,56.*along))*.55;
  float fibre=noise(vec2(32.*u,510.*along))+noise(vec2(83.*u,1230.*along))*.69;
  float dust=noise(vec2(x,along)*1300.);
  float pores=smoothstep(.22,.47,noise(vec2(u*115.,along*650.)));
  float v=.08*seed+.11*figure+.074*fibre+.036*dust-.04*pores-.042*line+.022*sin(phase*6.283)*antialias;
  vec3 timber=vec3(.523,.346,.229)+v*vec3(1.,.91,.73);
  float edge=boundary(pos.xz);
  float channel=bell((edge+.0345)/.0068);
  vec3 light=normalize(vec3(-.43,.88,.42));
  float spec=pow(max(0.,dot(N,normalize(light+vec3(-.18,.27,1.)))),15.);
  vec3 color=timber*(.49+.54*max(0.,dot(N,light))-.19*channel);
  color+=vec3(.17,.145,.12)*spec*(1.+fibre*.6);
  color*=1.-.21*smoothstep(.044,.064,-y);
  vec2 badge=vec2((x-.378)/.039,(y+.031)/.039)+.5;
  if (N.z>.95 && min(badge.x,badge.y)>0. && max(badge.x,badge.y)<1.)
    color*=1.-.64*texture2D(logo,badge).a;
  // Project the moving knife along the softbox direction. The penumbra
  // widens with distance from the board, but stays crisp at the cut.
  vec2 diff=pos.xz-contact.xz;
  float d=length(reach.xz);
  vec2 a=reach.xz/max(d,.0001);
  float s=dot(diff,a);
  float offset=dot(diff,vec2(-a.y,a.x));
  float height=max(0.,contact.y)+reach.y*clamp(s/max(d,.0001),0.,1.);
  float width=.0024+.17*max(0.,height);
  float body=bell(offset/width)*smoothstep(-width,width,s)*(1.-smoothstep(d-width,d+width,s));
  float core=bell(offset/(.001+.04*height))*smoothstep(-.003,.018,s);
  float shade=(body*.39+core*.13)*exp(-height*3.1);
  float ao=exp(-length(diff*vec2(1.,1.4))*41.-max(contact.y,0.)*32.);
  float cut=bell((diff.x+.003)/.012)*bell((diff.y-.18*diff.x)/.0027)*incision;
  color*=1.-min(.85,shade+.38*ao+.58*cut)*smoothstep(.2,.8,N.y);
  gl_FragColor=vec4(color,1.);
}`

const grounding=`
varying vec3 pos;
${distanceFn}
void main(){
  vec2 p=pos.xy;
  float soft=exp(-max(0.,boundary(p-vec2(.024,.024)))*29.);
  float nearEdge=exp(-max(0.,boundary(p)+.014)*120.);
  gl_FragColor=vec4(.105,.058,.031,.18*soft+.45*nearEdge);
}`

export function mountBoard({scene,mesh,geo,n,uniforms,camera}){
  const focus=new Vector3()
  const distance=camera.position.z
  const blade=mesh.children.find(child=>child.geometry===geo)
  const studio=lightSteel(blade.material)
  const rig=new Group()
  const contact=new Vector3(), reach=new Vector3()
  const data={grain:{value:noiseMap()},logo:uniforms.ribbon,incision:{value:0},
    contact:{value:contact},reach:{value:reach}}
  const board=new Mesh(shape(),new ShaderMaterial({vertexShader:vert,fragmentShader:wood,uniforms:data}))
  const ground=new Mesh(new PlaneGeometry(1.75,1.2),new ShaderMaterial({
    vertexShader:vert,fragmentShader:grounding,transparent:true,depthWrite:false
  }))
  ground.rotation.x=-Math.PI/2
  ground.position.y=-thickness-.002
  rig.add(board,ground)
  scene.add(rig)
  const a=geo.attributes.position
  const tip=new Vector3((a.getX(0)+a.getX(n/2))/2,a.getY(0),0)
  const anchor=new Vector3(),end=new Vector3(),freeOrigin=new Vector3()
  return (pose,w,h)=>{
    const aspect=w/h, narrow=aspect<.85
    const scale=Math.min(1.118,aspect*.877)
    rig.scale.setScalar(scale)
    rig.rotation.set(narrow?.235:.125,-.205,0,'XYZ')
    const level=pose.landing+.60*pose.boardExit
    rig.position.set(0,-level,0)
    rig.visible=pose.boardExit<1
    rig.updateMatrixWorld()
    // The true mesh point penetrates the wood. Lock a point just above
    // it at contact so that the surface occludes the buried steel.
    anchor.copy(tip)
    anchor.y-=pose.bury
    anchor.multiplyScalar(mesh.scale.x).applyQuaternion(mesh.quaternion)
    // makeView has already placed the free model. Blend in world space
    // so the pivot can move without swapping models or using a fade.
    freeOrigin.copy(mesh.position)
    mesh.position.copy(pose.pin).sub(anchor).lerp(freeOrigin,pose.release)
    // Follow a point in the steel, then release the camera to frame
    // both objects. One perspective lens for the whole take.
    focus.set(.021,.5-pose.track,0).multiplyScalar(mesh.scale.x)
      .applyQuaternion(mesh.quaternion).add(mesh.position)
    camera.position.set(
      focus.x+(pose.gazeX-focus.x)*pose.reframe,
      focus.y+(pose.gazeY-focus.y)*pose.reframe,
      distance/pose.zoom+focus.z*(1-pose.reframe))
    studio.value=level
    if(!rig.visible)return
    // The part of the blade under the top cannot cast a moving shadow.
    if(pose.bury<0){
      contact.copy(tip).multiplyScalar(mesh.scale.x).applyQuaternion(mesh.quaternion).add(mesh.position)
    }else contact.copy(pose.pin)
    end.set(0,-.415,0).multiplyScalar(mesh.scale.x).applyQuaternion(mesh.quaternion).add(mesh.position)
    rig.worldToLocal(contact)
    rig.worldToLocal(end)
    // Project positions into the board plane in its own coordinate system.
    for(const v of [contact,end]){
      v.x+=v.y*.74
      v.z-=v.y*.54
    }
    reach.copy(end).sub(contact)
    data.incision.value=Math.max(0,pose.bury/.026)
  }
}

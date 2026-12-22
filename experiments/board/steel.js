// Lighting variant for the private board study. Keep the shared model,
// texture packing, tone roll-off and brand stamp intact.
const lighting=`
  // A brushed, gently convex grind. Keep most of the colour of the
  // steel, but let the relief catch its own light on either face.
  float q=edgeDistance.x/max(.0001,edgeDistance.x+edgeDistance.y);
  float hammer=detail*smoothstep(.03,.29,length(relief)+abs(rim));
  vec2 slope=relief*vec2(.61,.67)+vec2((.81-base.g)*.28+.078*(q-.46),0.);
  vec3 N=normalize(surface+(bladeX*slope.x+bladeY*slope.y)*detail);
  vec3 R=reflect(-V,N);
  float cosine=clamp(dot(surface,V),0.,1.);
  float fresnel=pow(1.-cosine,3.);
  vec3 silver=vec3(.955,.976,1.);

  // The lens only translates. Intersect the reflected eye ray with a
  // fixed studio sphere so the lights have parallax along the bevel.
  vec3 P=cameraPosition+eyeRay;
  float b=dot(P,R);
  float hit=sqrt(max(.001,b*b+1.96-dot(P,P)))-b;
  vec3 ray=normalize(P+R*max(.02,hit));
  float axis=dot(ray,vec3(.76,.64,-.25));
  float spread=min(.3,.34*fwidth(axis));
  float key=band(axis-.025,.305+spread);
  float flag=band(axis+.47,.24+spread);
  float side=dot(ray,vec3(-.86,.44,.21));
  float stripWidth=.128+min(.32,.44*fwidth(side));
  float fill=band(side-.57,stripWidth)*(.128/stripWidth);
  float rimLight=band(ray.z+.24,.24);
  float studio=.526+.108*ray.z+.254*key+.16*fill-.189*flag+.116*rimLight;
  float glint=band(axis-.18,.077+spread)*(.077/(.077+spread));
  vec3 body=mix(base,vec3(.799),.42+.23*hammer);
  vec3 blade=body*(studio*1.23)+silver*(.052*glint+.15*fresnel);
  blade+=hammer*(.154*fill+.075*glint-.072*flag);
  blade+=detail*(.77*rim+.073*dot(relief,vec2(-.65,.76)));
  blade+=vec3(-.026,-.008,.014)*key;

  // Longitudinal soft sources on the rounded handle. A broad black
  // card leaves enough contrast to resolve both shoulders of the grip.
  float lane=dot(surface.xy,across)-.14*tilt+.18*(v-.72)+.15*dot(ray.xy,along);
  float soft=band(lane+.45,.345);
  float accent=band(lane-.565,.184);
  float dark=band(lane-.168,.25);
  float satin=.488+.408*soft+.438*accent-.277*dark
             +.13*band(lane+.49,.122)-.188*band(lane+.9,.19)
             +.231*fresnel+.088*fill+.072*key;
  vec3 handle=mix(silver*satin,base,.1+.074*face);
  vec3 col=mix(blade,handle,roundness);
  float edge=(1.-face)*(1.-roundness);
  col=mix(col,silver*(.31+.46*key+.31*fill+.22*fresnel),edge);
  float curve=smoothstep(.35,.52,st.x)*(1.-smoothstep(.52,.67,st.x))*band(v-.619,.036);
  col=mix(col,base*(.71+.27*key),.77*curve);

  // A different reflection angle on the ground bevel, antialiased at
  // wide framing. Preserve the thin dark line at the cutting edge.
  vec2 aa=max(fwidth(edgeDistance)*.58,vec2(.0003));
  vec2 bevel=1.-smoothstep(vec2(.014,.019)-aa,vec2(.014,.019)+aa,edgeDistance);
  float edgeLight=.47+.12*ray.z+.39*band(axis+.32,.26)+.23*rimLight;
  float plate=(1.-roundness)*(1.-smoothstep(.615,.623,v));
  col=mix(col,silver*edgeLight,plate*bevel.y*.9);
  col+=plate*silver*((.11+.12*fill)*bevel.x+.205*band(edgeDistance.y-.009,.003+aa.y));
  float lip=1.-smoothstep(.004-aa.y,.004+aa.y,edgeDistance.y);
  col=mix(col,silver*(.23+.22*key),plate*lip);

  // Subpixel strokes are integrated by mipmaps at a distance.
  vec2 grindUV=vec2(st.x*.105+v*.035,v*3.35);
  float satinGrain=texture2D(polish,grindUV).r-.5;
  float fine=texture2D(polish,grindUV*vec2(3.2,3.8)).g-.5;
  float grain=texture2D(polish,st*vec2(1.05,6.53)).b-.5;
  col+=(satinGrain*.071+fine*.089+grain*.047)*(.8+.34*key);
  float honing=texture2D(polish,vec2(st.x*.3,v*11.7+st.x*.031)).r-.5;
  float silk=texture2D(polish,vec2(st.x*.91,v*23.6)).b-.5;
  float tooth=texture2D(polish,st*vec2(2.42,16.)).g-.5;
  col+=plate*face*(.115*honing+.082*silk+.101*tooth);

  // Warm walnut bounce and local occlusion only at the cutting board.
  float height=max(0.,P.y+boardLevel);
  float bounce=exp(-height*12.)*(.46+.54*smoothstep(-.5,.4,-R.y));
  col+=vec3(.119,.013,-.092)*bounce;
  col*=1.-.31*exp(-height*94.);
`

export function lightSteel(material){
  const level={value:0}
  material.uniforms.boardLevel=level
  const varying='varying vec3 eyeRay;\n'
  const vertex='gl_Position=projectionMatrix*'
  const view='const vec3 V=vec3(0.,0.,1.);'
  const source=material.fragmentShader
  const start=source.indexOf('  // The gradients and fine grind')
  const end=source.indexOf('  // Roll off the very brightest whites')
  if(!material.vertexShader.includes(vertex) || !source.includes(view) || start<0 || end<=start){
    throw Error('Unexpected sculpture material')
  }
  material.vertexShader=varying+material.vertexShader.replace(vertex,
    'eyeRay=(modelViewMatrix*vec4(position,1.)).xyz;\n  '+vertex)
  material.fragmentShader=varying+'uniform float boardLevel;\n'
    +source.slice(0,start).replace(view,'vec3 V=normalize(-eyeRay);')
    +lighting+source.slice(end)
  return level
}

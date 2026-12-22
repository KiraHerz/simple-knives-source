// The film uses the original sculpture and maps. A fixed studio flag,
// fine cross-grain and the walnut's bounce are only used in this study.
export function lightSteel(material){
  const level={value:0}
  material.uniforms.boardLevel=level
  const varying='varying vec3 eyeRay;\n'
  const vertex='gl_Position=projectionMatrix*'
  const view='const vec3 V=vec3(0.,0.,1.);'
  const finish='// Roll off the very brightest whites'
  if(!material.vertexShader.includes(vertex) ||
     ![view,finish].every(mark=>material.fragmentShader.includes(mark))){
    throw Error('Unexpected sculpture material')
  }
  material.vertexShader=varying+material.vertexShader.replace(vertex,
    'eyeRay=(modelViewMatrix*vec4(position,1.)).xyz;\n  '+vertex)
  material.fragmentShader=varying+'uniform float boardLevel;\n'+material.fragmentShader
    .replace(view,'vec3 V=normalize(-eyeRay);')
    .replace(finish,`
  // A broad dark reflector opposite a large diffuse source adds shape
  // to the hammered pits. All reflections follow the surface normal.
  float steelFace=plate*face*(1.-bevel.x)*(1.-bevel.y);
  float flag=dot(R,vec3(-.42,.84,.34));
  float softbox=smoothstep(-.19,.74,flag);
  vec3 tone=col*(.76+.34*softbox);
  tone+=silver*hammer*(.11*(softbox-.5)+.09*rim);
  col=mix(col,tone,steelFace);

  // The finest grinding marks are smaller than the source photograph.
  // Mip filtering integrates them as the lens pulls away.
  float honing=texture2D(polish,vec2(st.x*.3,v*11.7+st.x*.031)).r-.5;
  float silk=texture2D(polish,vec2(st.x*.91,v*23.6)).b-.5;
  float tooth=texture2D(polish,st*vec2(2.42,16.)).g-.5;
  col+=steelFace*(.119*honing+.082*silk+.109*tooth);
  float height=max(0.,cameraPosition.y+eyeRay.y+boardLevel);
  float bounce=exp(-height*15.)*(.46+.54*smoothstep(-.5,.4,-R.y));
  col+=vec3(.047,-.013,-.064)*bounce*plate;
  `+finish)
  return level
}

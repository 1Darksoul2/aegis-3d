// Live 3D Aegis watch. The model file holds the shapes and soft shadows; metals, dial and studio lights are made here.
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {DRACOLoader} from 'three/addons/loaders/DRACOLoader.js';

const C=(r,g,b)=>new THREE.Color(r,g,b);                          // values are linear, same numbers as the Blender materials
const STEEL=[.70,.69,.67],GOLD=[.90,.56,.20],ROSE=[.86,.44,.28];
const LOOK={
  emerald:{metal:GOLD,num:GOLD,dial:[.0056,.224,.091],ink:[.85,.84,.80],glow:.55,crownInk:[.30,.19,.07]},
  champagne:{metal:GOLD,num:[.22,.11,.03],dial:[1,.77,.42],ink:[.03,.03,.035],glow:0,crownInk:[.30,.19,.07]},
  burgundy:{metal:ROSE,num:ROSE,dial:[.28,.0112,.0308],ink:[.85,.84,.80],glow:.55,crownInk:[.30,.19,.07]},
  blue:{metal:STEEL,num:STEEL,dial:[.0112,.063,.336],ink:[.85,.84,.80],glow:.55,crownInk:[.05,.05,.05]},
  black:{metal:GOLD,num:GOLD,dial:[.0252,.0252,.028],ink:[.85,.84,.80],glow:.55,crownInk:[.30,.19,.07]},
  white:{metal:ROSE,num:[.025,.04,.10],dial:[1,1,1],ink:[.03,.03,.035],glow:0,crownInk:[.30,.19,.07]},
  ice:{metal:STEEL,num:[.02,.07,.42],dial:[.588,.84,1],ink:[.03,.03,.035],glow:0,crownInk:[.05,.05,.05]}
};
// same richer contrast as the Blender pictures
THREE.ShaderChunk.tonemapping_pars_fragment=THREE.ShaderChunk.tonemapping_pars_fragment.replace('color = AgXOutsetMatrix * color;','color=pow(max(color,vec3(0.)),vec3(1.2));{float l=dot(color,vec3(.2126,.7152,.0722));color=max(vec3(l)+1.28*(color-l),vec3(0.));}\n\tcolor = AgXOutsetMatrix * color;');
// the softboxes stand close to the watch, so flat polished faces show a gradient instead of one flat tone
THREE.ShaderChunk.normal_fragment_maps+='\nnormal=normalize(normal+vec3(-vViewPosition.xy*.0045,0.));';
// clear glass: adds its reflections and leaves everything behind it, page background included, untouched
const CLEAR={blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneFactor,blendSrcAlpha:THREE.ZeroFactor,blendDstAlpha:THREE.OneFactor};
const DEG=Math.PI/180,PIVOT=new THREE.Vector3(0,0,-24);

// ---------- studio: the same graded softboxes as the Blender scene, seen from the camera
function studio(renderer){
  const s=new THREE.Scene(); s.background=C(.20,.20,.19);
  const col=[(1),(.97),(.93)];
  const card=(x,y,z,w,h,ramp,c=col)=>{
    const m=new THREE.ShaderMaterial({side:THREE.DoubleSide,uniforms:{p:{value:ramp.map(q=>q[0]).concat(Array(5-ramp.length).fill(2))},v:{value:ramp.map(q=>q[1]).concat(Array(5-ramp.length).fill(ramp.at(-1)[1]))},c:{value:new THREE.Vector3(...c)}},
      vertexShader:'varying vec2 q;void main(){q=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:`varying vec2 q;uniform float p[5];uniform float v[5];uniform vec3 c;
        void main(){float a=v[0];for(int i=0;i<4;i++)a=mix(a,v[i+1],smoothstep(p[i],p[i+1],q.y));
        float b=mix(.35,1.,smoothstep(0.,.3,q.x));b=mix(b,.3,smoothstep(.75,1.,q.x));gl_FragColor=vec4(c*a*b*5.2,1.);}`});
    const o=new THREE.Mesh(new THREE.PlaneGeometry(w,h),m); o.position.set(x,y,z); o.lookAt(0,y*.6,0); s.add(o);
  };
  card(-78,10,160,58,210,[[0,.15],[.3,.8],[.65,1],[1,.25]]); card(74,62,160,66,130,[[0,.10],[.5,.85],[1,.2]]);
  card(-4,14,185,66,210,[[0,.14],[.3,.40],[.55,.26],[.8,.46],[1,.2]]); card(185,10,60,90,210,[[0,.1],[.5,.60],[1,.1]]);
  card(-190,-20,50,80,220,[[0,.1],[.5,.7],[1,.1]]); card(0,-185,70,220,80,[[0,.05],[.5,.45],[1,.05]],[1,.9,.8]); card(0,200,60,260,100,[[0,.2],[.5,.9],[1,.2]]);
  const g=new THREE.PMREMGenerator(renderer),t=g.fromScene(s,0,1,1000,{size:512}).texture; g.dispose(); return t;
}

// ---------- surface detail worked out from the position on the watch, so it stays sharp when zoomed in
const NOISE=`
float h1(float n){return fract(sin(n*91.345)*47453.5453);}
float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n1(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(h1(i),h1(i+1.),f);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float keep(float w){return 1.-smoothstep(.25,.9,w);}
`;
// each entry: rough = change of roughness, tilt = lean of the surface normal, both in watch space
const DETAIL={
  brush:`vec2 b=vUv*vec2(26.,.55);float k1=keep(fwidth(b.x)),k2=keep(fwidth(b.x)*2.1),k3=keep(fwidth(b.x)*4.3);
    float a=(n2(b)-.5)*k1+(n2(b*vec2(2.1,2.)+7.)-.5)*.7*k2+(n2(b*vec2(4.3,4.)+19.)-.5)*.5*k3;rough+=a*.16;tilt+=ax*a*.055;`,
  geneva:`float q=vP.y+.55*sin(vP.x*.3);float f=fract(q*.5+.25)-.5;tilt+=vec3(0.,1.,0.)*(f*.20);rough+=(n1(q*40.)-.5)*.10*keep(fwidth(q*40.));`,
  rings:`vec2 d=vP.xy-uC;float r=length(d);float w=r*uS;float k=keep(fwidth(w));float a=(n1(w)-.5)*k+(n1(w*2.3+5.)-.5)*.6*keep(fwidth(w)*2.3);tilt+=vec3(d/max(r,1e-3),0.)*a*uD;rough+=a*.08;`,
  perlage:`vec2 g=vP.xy*.85;vec2 f=fract(g)-.5;float r=length(f);tilt+=vec3(f/max(r,1e-3),0.)*sin(r*40.)*.06*keep(fwidth(g.x)*8.);`,
  dial:`vec3 pn=texture2D(uPN,vP.xy/34.+.5).rgb;float plain=1.-pn.b*uPat;float r=length(vP.xy);float an=atan(vP.x,vP.y);float w=an*55.;float fw=min(fwidth(w),60./max(r,.01)*fwidth(r));
    float a=(n1(w+200.)-.5)*keep(fw)+(n1(w*2.7+400.)-.5)*.6*keep(fw*2.7)+(n1(w*6.1+900.)-.5)*.4*keep(fw*6.1);
    a*=plain;rough+=a*.12;tilt+=vec3(cos(an),-sin(an),0.)*a*.05+vec3((pn.rg-.5)*2.*6.*.10*uPat,0.);`
};
function detail(mat,kind,opt={}){
  mat.defines={...mat.defines,USE_UV:''};
  const u={uC:{value:new THREE.Vector2(...(opt.c||[0,0]))},uS:{value:opt.scale||20},uD:{value:opt.depth||.05},uPrint:opt.print||{value:null},uInk:opt.ink||{value:C(1,1,1)},uGlow:opt.glow||{value:0},...(opt.pattern||{})};
  mat.onBeforeCompile=s=>{
    Object.assign(s.uniforms,u);
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vP;varying vec3 vN0;').replace('#include <begin_vertex>','#include <begin_vertex>\nvP=position;vN0=normal;');
    let f=s.fragmentShader.replace('#include <common>',`#include <common>\nvarying vec3 vP;varying vec3 vN0;uniform vec2 uC;uniform float uS;uniform float uD;uniform sampler2D uPrint;uniform vec3 uInk;uniform float uGlow;${opt.pattern?'uniform sampler2D uPN;uniform sampler2D uPT;uniform float uPat;':''}uniform mat3 normalMatrix;${NOISE}`);
    f=f.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      float rough=0.;vec3 tilt=vec3(0.);{vec3 wn=normalize(vN0);vec3 ax=abs(wn.x)>.7?vec3(0.,1.,0.):vec3(1.,0.,0.);${DETAIL[kind]||''}}
      normal=normalize(normal+normalMatrix*tilt);roughnessFactor=clamp(roughnessFactor+rough,.04,1.);`);
    if(opt.print){
      f=f.replace('#include <color_fragment>',`#include <color_fragment>\nfloat pr=smoothstep(.12,.62,texture2D(uPrint,vP.xy/34.+.5).r);${opt.pattern?'diffuseColor.rgb*=mix(vec3(1.),texture2D(uPT,vP.xy/34.+.5).rgb,.9*uPat);':''}{float er=length(vP.xy);diffuseColor.rgb*=mix(1.,.45,smoothstep(15.6,17.1,er));}diffuseColor.rgb=mix(diffuseColor.rgb,uInk,pr);`)
       .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>\nmetalnessFactor*=1.-pr;`)
       .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>\ntotalEmissiveRadiance+=uInk*uGlow*pr;`);
    }
    if(opt.sunray)f=f.replace('#include <lights_physical_fragment>',`#include <lights_physical_fragment>
      {vec3 B=normalize(normalMatrix*vec3(normalize(vP.xy+1e-4),0.));B=normalize(B-normal*dot(B,normal));material.anisotropyB=B;material.anisotropyT=cross(B,normal);
       material.clearcoat*=1.-pr;material.specularF90*=1.-.8*pr;material.anisotropy*=1.-texture2D(uPN,vP.xy/34.+.5).b*uPat;material.alphaT=mix(pow2(material.roughness),1.,pow2(material.anisotropy));}`);
    s.fragmentShader=f;
  };
  mat.customProgramCacheKey=()=>kind+(opt.print?'p':'')+(opt.sunray?'s':'');
  return mat;
}

export async function createWatch(stage,{onProgress=()=>{},onMove=()=>{}}={}){
  const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'});
  renderer.toneMapping=THREE.AgXToneMapping; renderer.toneMappingExposure=1.32;
  const cv=renderer.domElement; cv.className='live'; cv.setAttribute('aria-hidden','true'); stage.prepend(cv);
  const scene=new THREE.Scene(); scene.environment=studio(renderer);
  const cam=new THREE.PerspectiveCamera(20,1,10,900),turn=new THREE.Group(),hold=new THREE.Group(); scene.add(turn); turn.add(hold); hold.position.copy(PIVOT).negate();
  turn.rotation.order='XYZ';

  const uPrint={value:null},uInk={value:C(1,1,1)},uGlow={value:0},pattern={uPN:{value:null},uPT:{value:null},uPat:{value:0}};
  const met=(c,r,x={})=>new THREE.MeshPhysicalMaterial({color:C(...c),metalness:1,roughness:r,vertexColors:true,side:THREE.DoubleSide,...x});
  const flat=(c,r,x={})=>met(c,r,{metalness:0,...x});
  const M={
    m1:met(GOLD,.09),m2:met(GOLD,.30),field:met(GOLD,.48),handm:met(GOLD,.20),num:met(GOLD,.12),crownink:met([.3,.19,.07],.4),
    polished:met(STEEL,.07),steelpol:met(STEEL,.07),rh:met(STEEL,.12,{vertexColors:false}),base:met([.42,.42,.43],.34),
    brushed:detail(met(STEEL,.28),'brush'),linkbrush:detail(met(STEEL,.265),'brush'),casebrush:detail(met(STEEL,.31),'brush'),claspeagle:met(STEEL,.09),
    dial:detail(met([1,1,1],.34,{vertexColors:false,anisotropy:.82,clearcoat:.22,clearcoatRoughness:.06}),'dial',{print:uPrint,ink:uInk,glow:uGlow,sunray:true,pattern}),
    subdial:detail(met([1,1,1],.34,{vertexColors:false,clearcoat:.22,clearcoatRoughness:.06}),'rings',{c:[.8,-5.95],scale:6,depth:.10,print:uPrint,ink:uInk,glow:uGlow}),
    geneva:detail(met([.93,.58,.20],.27),'geneva'),perlage:detail(met([.90,.56,.20],.30),'perlage'),
    rotorg:detail(met([.94,.59,.20],.26),'rings',{scale:18,depth:.07}),
    ratchet:detail(met([.92,.92,.94],.16),'rings',{c:[2.817,5.298],scale:24,depth:.07}),crownw:detail(met([.92,.92,.94],.16),'rings',{c:[7.877,7.093],scale:24,depth:.07}),
    gpol:met([.95,.64,.26],.10),mv:met([.88,.60,.26],.20),hairm:met([.80,.80,.83],.18),sp:met([.25,.35,.60],.15),
    engrave:met([.30,.17,.05],.55),etch:met([.30,.30,.31],.45),ink:met([.035,.035,.04],.5),
    spacer:flat([.025,.025,.027],.55),ruby:flat([.55,0,.03],.04,{clearcoat:1}),ruby2:flat([.50,.02,.12],.04,{clearcoat:1}),
    glass:new THREE.MeshPhysicalMaterial({color:0,metalness:0,roughness:.02,transparent:true,...CLEAR,depthWrite:false,specularIntensity:.6}),
    // domed front crystal with its polished slanted edge: only the reflections are added over the dial
    crystal:new THREE.MeshPhysicalMaterial({color:0,metalness:0,roughness:.015,ior:1.6,transparent:true,...CLEAR,depthWrite:false,specularIntensity:.38}),
    crystaledge:new THREE.MeshPhysicalMaterial({color:0xffffff,metalness:1,roughness:.05,transparent:true,opacity:.30,depthWrite:false})
  };

  for(const n of['geneva','rotorg','perlage','gpol','ratchet','crownw','steelpol'])M[n].color.multiplyScalar(.5);   // the movement sits deep in the case, so less light reaches it

  // glass seen almost edge-on turns bright, so the dome's outline shows from the side
  M.crystal.onBeforeCompile=q=>{q.fragmentShader=q.fragmentShader.replace('#include <opaque_fragment>','outgoingLight+=vec3(.50,.56,.56)*pow(1.-abs(dot(normalize(vNormal),normalize(vViewPosition))),4.)*.75;\n#include <opaque_fragment>')};

  // ---------- load the model and the printing on the dial
  // the decoder runs as a script inside the loader's worker, since shared pages may not fetch files from other sites
  const draco=new DRACOLoader().setDecoderConfig({type:'js'});
  draco._loadLibrary=async()=>`importScripts('https://cdn.jsdelivr.net/npm/three@0.${THREE.REVISION}.0/examples/jsm/libs/draco/gltf/draco_decoder.js');`;
  const tex=f=>new THREE.TextureLoader().loadAsync(f).then(t=>{t.anisotropy=renderer.capabilities.getMaxAnisotropy();return t});
  const [gltf,print,eagle]=await Promise.all([new GLTFLoader().setDRACOLoader(draco).loadAsync('model/watch.glb',e=>e.total&&onProgress(e.loaded/e.total)),tex('model/print.png'),tex('model/eagle.png')]);
  uPrint.value=print; draco.dispose(); const blank=new THREE.DataTexture(new Uint8Array([127,127,0,255]),1,1); blank.needsUpdate=true; pattern.uPN.value=pattern.uPT.value=blank;
  const dials={}; let want='sun';
  // eagle on the clasp: the cover's flat map runs in millimetres
  const E=M.claspeagle; E.defines={...E.defines,USE_UV:''};
  E.onBeforeCompile=s=>{s.uniforms.uE={value:eagle};s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nuniform sampler2D uE;')
    .replace('#include <color_fragment>',`#include <color_fragment>\nvec2 e=(vec2(vUv.x,1.-vUv.y)-vec2(-2.198,69.197))/vec2(4.397,-3.75);float em=(e.x>0.&&e.x<1.&&e.y>0.&&e.y<1.)?texture2D(uE,e).r:0.;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.046,.046,.044),em);`)
    .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.5,em);')};
  gltf.scene.traverse(o=>{if(!o.isMesh)return;const n=o.material.name; o.material=M[n]||M.polished; if(!M[n])console.warn('no material for',n);
    if(!o.geometry.attributes.color){o.material=o.material.clone();o.material.vertexColors=false}
    else if(!o.userData.soft){const a=o.geometry.attributes.color,k=a.normalized?(a.array.constructor===Uint16Array?65535:255):1;for(let i=0;i<a.array.length;i++)a.array[i]=k*(1-(1-a.array[i]/k)*.78);o.userData.soft=1}
    if(n==='glass'||n.startsWith('crystal'))o.renderOrder=n==='crystaledge'?6:5; hold.add(o.clone());});

  // ---------- movement: turn, tilt, zoom to the pointer, slide when zoomed in
  const VIEW={start:[-24,16,1],front:[0,9,1],back:[141,8,1.15],side:[78,8,1]};
  const s={yaw:-24,pitch:16,zoom:1,px:0,py:0},g={...s}; let auto=!matchMedia('(prefers-reduced-motion: reduce)').matches,dirty=true,W=1,H=1,vx=0,vy=0;
  const ZMIN=.7,ZMAX=9,DIST=235,clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
  const half=()=>{const h=36/108*DIST/2*1.2;return[h*W/H,h]};      // half of the scene, in millimetres, at zoom 1
  const bound=()=>{const[a,b]=half(),k=1-1/Math.max(1,g.zoom);g.px=clamp(g.px,-a*k,a*k);g.py=clamp(g.py,-b*k,b*k)};
  function resize(){const r=stage.getBoundingClientRect();W=r.width;H=r.height;renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));renderer.setSize(W,H,false);dirty=true}
  new ResizeObserver(resize).observe(stage); resize();
  function zoomAt(f,cx,cy){const r=stage.getBoundingClientRect(),[a,b]=half(),x=((cx-r.left)/W*2-1)*a,y=-((cy-r.top)/H*2-1)*b,z=clamp(g.zoom*f,ZMIN,ZMAX);
    g.px+=x/g.zoom-x/z;g.py+=y/g.zoom-y/z;g.zoom=z;bound();touch()}
  function touch(){auto=false;onMove()}
  const P=new Map(); let pinch=0,mid=null;
  const midp=()=>{const[a,b]=[...P.values()];return{x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(a.x-b.x,a.y-b.y)}};
  const slide=(dx,dy)=>{const[a,b]=half();g.px-=dx/W*2*a/g.zoom;g.py+=dy/H*2*b/g.zoom;bound();s.px=g.px;s.py=g.py;dirty=true};
  stage.addEventListener('pointerdown',e=>{if(!api.on||e.target.closest('button'))return;P.set(e.pointerId,{x:e.clientX,y:e.clientY});stage.setPointerCapture(e.pointerId);stage.classList.add('drag');vx=vy=0;touch();if(P.size===2)mid=midp()});
  stage.addEventListener('pointermove',e=>{const p=P.get(e.pointerId);if(!p||!api.on)return;const dx=e.clientX-p.x,dy=e.clientY-p.y;p.x=e.clientX;p.y=e.clientY;
    if(P.size===2){const m=midp();if(mid.d>0)zoomAt(m.d/mid.d,m.x,m.y);slide(m.x-mid.x,m.y-mid.y);mid=m;return}
    if(e.shiftKey||e.buttons&6)return slide(dx,dy);
    const k=.42/Math.max(1,Math.sqrt(g.zoom));vx=dx*k;vy=dy*k;g.yaw+=vx;g.pitch=clamp(g.pitch+vy,-89,89)});
  const up=e=>{if(!P.delete(e.pointerId))return;if(!P.size){stage.classList.remove('drag');g.yaw+=vx*5;g.pitch=clamp(g.pitch+vy*4,-89,89)}vx=vy=0};
  stage.addEventListener('pointerup',up);stage.addEventListener('pointercancel',up);
  stage.addEventListener('contextmenu',e=>{if(api.on)e.preventDefault()});
  stage.addEventListener('wheel',e=>{if(!api.on)return;e.preventDefault();zoomAt(Math.exp(-clamp(e.deltaY*(e.deltaMode?30:1),-150,150)*.0022),e.clientX,e.clientY)},{passive:false});
  stage.addEventListener('dblclick',e=>{if(!api.on||e.target.closest('button'))return;g.zoom>1.6?api.view('front'):zoomAt(3,e.clientX,e.clientY)});
  stage.addEventListener('keydown',e=>{if(!api.on||e.target!==stage)return;const k=e.key,t={ArrowLeft:[-8,0],ArrowRight:[8,0],ArrowUp:[0,-8],ArrowDown:[0,8]}[k];
    if(t){g.yaw+=t[0];g.pitch=clamp(g.pitch+t[1],-89,89)}else if(k==='+'||k==='=')api.zoom(1.3);else if(k==='-')api.zoom(1/1.3);else if(k==='0')api.view('front');else return;e.preventDefault();touch()});

  const api={on:true,
    colour(id){const L=LOOK[id];for(const n of['m1','m2'])M[n].color.setRGB(...L.metal);M.field.color.setRGB(...L.metal.map(c=>c*.36));M.num.color.setRGB(...L.num);M.handm.color.setRGB(...L.num);M.crownink.color.setRGB(...L.crownInk);
      M.dial.color.setRGB(...L.dial);M.subdial.color.setRGB(...L.dial);uInk.value.setRGB(...L.ink);uGlow.value=L.glow;dirty=true},
    // 'sun' is the plain sunray dial; anything else loads its pattern the first time it is picked
    async dial(id){want=id;if(id==='sun'){pattern.uPat.value=0;dirty=true;return}
      dials[id]??=Promise.all([tex(`model/dials/${id}-n.webp`),tex(`model/dials/${id}-t.webp`)]);const[n,t]=await dials[id].catch(e=>{delete dials[id];throw e});
      if(want!==id)return;pattern.uPN.value=n;pattern.uPT.value=t;pattern.uPat.value=1;dirty=true},
    view(id){const v=VIEW[id];g.yaw=v[0]+Math.round((g.yaw-v[0])/360)*360;g.pitch=v[1];g.zoom=v[2];g.px=g.py=0;touch()},
    zoom(f){const r=stage.getBoundingClientRect();zoomAt(f,r.left+W/2,r.top+H/2)},
    show(v){api.on=v;cv.style.display=v?'':'none';dirty=true},
    state:()=>({...s,auto}), jump(o){auto=false;Object.assign(g,o);Object.assign(s,g);dirty=true;frame(performance.now())}
  };
  let last=0;
  function frame(t){
    const dt=Math.min(.05,(t-last)/1000);last=t; if(!api.on)return;
    if(auto)g.yaw+=dt*16;
    const k=1-Math.exp(-dt*11);let m=0;for(const q in s){const d=g[q]-s[q];s[q]+=Math.abs(d)<1e-4?d:d*k;m+=Math.abs(d)}
    if(m<2e-4&&!dirty)return; dirty=false;
    turn.rotation.set(s.pitch*DEG,s.yaw*DEG,0);
    const[a,b]=half(),z=DIST;cam.aspect=W/H;cam.fov=2*Math.atan(b/z)/DEG;cam.zoom=s.zoom;cam.position.set(0,0,z);
    cam.setViewOffset(W,H,s.px/a*W/2*s.zoom,-s.py/b*H/2*s.zoom,W,H);cam.updateProjectionMatrix();renderer.render(scene,cam);
  }
  api.colour('emerald'); await renderer.compileAsync(scene,cam).catch(()=>{}); renderer.setAnimationLoop(frame); return api;
}

import {lessons, lessonAttempt, checkLesson} from './tutorial.js';
import {unlock, settings, saveSetting, ambience} from './fight-audio.js';
import {resetFightSound, soundFrame} from './fight-feedback.js';
import {colliders,loadStagePhysics} from './stage-physics.js';
import {setup, applyAction} from './combat.js';
import {loadProfile, saveProfile, recordMatch, hasVariant, mostUsed} from './profile.js';
import {VARIANTS} from './variants.js';
/* ELEMENTAL CLASH — native WebGL2 renderer + local and room-based combat. */
const $ = (s) => document.querySelector(s);
const canvas = $('#scene');
const ELEMENTS = [
  {id:'inferno',name:'INFERNO',title:'THE EMBERBORN',color:[1,.22,.075],hex:'#ff5a24',accent:[1,.72,.22],style:'BLAZING POWER',damage:13,skillDamage:22,speed:5,armor:0},
  {id:'frost',name:'FROST',title:'THE GLACIAL',color:[.22,.78,1],hex:'#65dfff',accent:[.78,.96,1],style:'CONTROL & DEFENSE',damage:11,skillDamage:18,speed:4.6,armor:2},
  {id:'volt',name:'VOLT',title:'THE STORMBORN',color:[1,.83,.18],hex:'#ffe34d',accent:[1,.98,.65],style:'SPEED & PRECISION',damage:12,skillDamage:20,speed:5.4,armor:0},
  {id:'terra',name:'TERRA',title:'THE STONEWARD',color:[.36,.72,.28],hex:'#79c66a',accent:[.76,.94,.48],style:'HEAVY IMPACT',damage:14,skillDamage:17,speed:4.2,armor:5},
  {id:'zephyr',name:'ZEPHYR',title:'THE SKYDANCER',color:[.18,.83,.68],hex:'#55e0c2',accent:[.72,1,.9],style:'MOBILITY',damage:10,skillDamage:17,speed:5.8,armor:0},
  {id:'umbra',name:'UMBRA',title:'THE VEILWALKER',color:[.54,.36,.96],hex:'#a58aff',accent:[.85,.74,1],style:'ARCANE BURST',damage:12,skillDamage:24,speed:4.8,armor:1},
];
const byId = (id) => ELEMENTS.find(e=>e.id===id)||ELEMENTS[0];
let mode='menu', selected=[0,1], picker=0, local=null, online=null, onlineState=null, previousOnlineView=null, onlineSnapshotAt=0, onlineId=null, room='clash-arena', last=0, accumulator=0, frame=0, cameraYaw=0, shake=0, toastTimer=0, fpsTime=0, fpsFrames=0, reconnectTimer=null, reconnectAttempts=0, manualDisconnect=false;
// Arcade state is session-local. The record and unlocks live in localStorage.
let variants=[0,0], arcadeRun=null, arcadeOutcome=null, profile=loadProfile();
const arcadeOrder=(player)=>ELEMENTS.map((_,i)=>i).filter(i=>i!==player);
const debugMode=new URLSearchParams(location.search).get('debug')==='1';if(debugMode)$('#debug').classList.add('show');
const keys=new Set(), pressed=new Set(), pointerKeys=new Set();
let reducedMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
let lastOnlineInputSignature='',onlineInputSuspended=false;

// ---------- Native WebGL2 renderer ----------
const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'high-performance'});
if(!gl){ $('#status').textContent='WEBGL2 IS NOT AVAILABLE ON THIS DEVICE'; }
const vertex=`#version 300 es
precision highp float;
layout(location=0) in vec3 aPosition;layout(location=1) in vec3 aNormal;
layout(location=2) in vec4 iM0;layout(location=3) in vec4 iM1;layout(location=4) in vec4 iM2;layout(location=5) in vec4 iM3;
layout(location=6) in vec3 iColor;layout(location=7) in vec3 iGlow;
uniform mat4 uVP;uniform float uOutline;out vec3 vNormal;out vec3 vWorld;out vec3 vColor;out vec3 vGlow;
void main(){mat4 model=mat4(iM0,iM1,iM2,iM3);vec4 w=model*vec4(aPosition+aNormal*uOutline,1.0);vWorld=w.xyz;vec3 modelScale=vec3(length(model[0].xyz),length(model[1].xyz),length(model[2].xyz));vNormal=normalize(mat3(model)*(aNormal/modelScale));vColor=iColor;vGlow=iGlow;gl_Position=uVP*w;}`;
const fragment=`#version 300 es
precision highp float;in vec3 vNormal;in vec3 vWorld;in vec3 vColor;in vec3 vGlow;uniform vec3 uEye;uniform float uOutlinePass;out vec4 outColor;
void main(){if(uOutlinePass>.5){outColor=vec4(.012,.018,.032,1.0);return;}vec3 n=normalize(vNormal);vec3 l=normalize(vec3(-.42,.88,.34));vec3 v=normalize(uEye-vWorld);float diff=max(dot(n,l),0.0);float rim=pow(1.0-max(dot(n,v),0.0),2.5);float spec=pow(max(dot(reflect(-l,n),v),0.0),28.0)*.28;float toon=floor(diff*4.0)/4.0;float light=.3+toon*.7;vec3 warm=vec3(1.0,.28,.1)*max(dot(n,normalize(vec3(.78,.18,-.56))),0.0)*.16;vec3 cool=vec3(.16,.43,1.0)*max(dot(n,normalize(vec3(-.7,.16,-.42))),0.0)*.18;vec3 c=vColor*light+warm+cool+vec3(1.0,.88,.68)*spec+vGlow*(.36+rim*1.12);float fog=smoothstep(17.0,31.0,length(uEye-vWorld));c=mix(c,vec3(.035,.055,.095),fog*.72);outColor=vec4(c,1.0);}`;
let program=null,loc={},meshes={},batches=new Map(),drawCalls=0;
function shader(type,src){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s));return s;}
if(gl){try{program=gl.createProgram();gl.attachShader(program,shader(gl.VERTEX_SHADER,vertex));gl.attachShader(program,shader(gl.FRAGMENT_SHADER,fragment));gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program));gl.useProgram(program);for(const n of ['uVP','uEye','uOutline','uOutlinePass'])loc[n]=gl.getUniformLocation(program,n);gl.enable(gl.DEPTH_TEST);gl.enable(gl.CULL_FACE);gl.cullFace(gl.BACK);gl.clearColor(.026,.019,.052,1);}catch(e){console.error(e);$('#status').textContent='3D RENDERER FAILED TO INITIALIZE';}}
function mesh(name,positions,normals){if(!gl)return null;const vao=gl.createVertexArray();gl.bindVertexArray(vao);const p=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,p);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(positions),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);const n=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,n);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(normals),gl.STATIC_DRAW);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,3,gl.FLOAT,false,0,0);const instanceBuffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,instanceBuffer);gl.bufferData(gl.ARRAY_BUFFER,22*4*256,gl.DYNAMIC_DRAW);const stride=22*4;for(let i=0;i<4;i++){gl.enableVertexAttribArray(2+i);gl.vertexAttribPointer(2+i,4,gl.FLOAT,false,stride,i*16);gl.vertexAttribDivisor(2+i,1);}gl.enableVertexAttribArray(6);gl.vertexAttribPointer(6,3,gl.FLOAT,false,stride,64);gl.vertexAttribDivisor(6,1);gl.enableVertexAttribArray(7);gl.vertexAttribPointer(7,3,gl.FLOAT,false,stride,76);gl.vertexAttribDivisor(7,1);gl.bindVertexArray(null);return meshes[name]={vao,instanceBuffer,count:positions.length/3};}
function pushTri(P,N,a,b,c,normal){P.push(...a,...b,...c);for(let i=0;i<3;i++)N.push(...normal);}
function makeSphere(name,lat=16,lon=20){const P=[],N=[];for(let y=0;y<lat;y++){const a0=Math.PI*y/lat,a1=Math.PI*(y+1)/lat;for(let x=0;x<lon;x++){const b0=2*Math.PI*x/lon,b1=2*Math.PI*(x+1)/lon;const v=(a,b)=>[Math.sin(a)*Math.cos(b),Math.cos(a),Math.sin(a)*Math.sin(b)];const p00=v(a0,b0),p01=v(a0,b1),p10=v(a1,b0),p11=v(a1,b1);pushTri(P,N,p00,p01,p10,p00);pushTri(P,N,p01,p11,p10,p11);}}return mesh(name,P,N);}
function makeCylinder(name,segments=20,top=.7,bottom=1){const P=[],N=[];for(let i=0;i<segments;i++){const a=i*2*Math.PI/segments,b=(i+1)*2*Math.PI/segments;const p0=[Math.cos(a)*bottom,0,Math.sin(a)*bottom],p1=[Math.cos(b)*bottom,0,Math.sin(b)*bottom],q0=[Math.cos(a)*top,1,Math.sin(a)*top],q1=[Math.cos(b)*top,1,Math.sin(b)*top];const n0=[Math.cos(a),.25,Math.sin(a)],n1=[Math.cos(b),.25,Math.sin(b)];pushTri(P,N,p0,q0,p1,n0);pushTri(P,N,p1,q0,q1,n1);pushTri(P,N,[0,0,0],p0,p1,[0,-1,0]);pushTri(P,N,[0,1,0],q1,q0,[0,1,0]);}return mesh(name,P,N);}
function makeCone(name,segments=20){const P=[],N=[];for(let i=0;i<segments;i++){const a=i*2*Math.PI/segments,b=(i+1)*2*Math.PI/segments;const p=[Math.cos(a),0,Math.sin(a)],q=[Math.cos(b),0,Math.sin(b)],tip=[0,1,0];const nn=[Math.cos((a+b)/2)*.7,.5,Math.sin((a+b)/2)*.7];pushTri(P,N,p,tip,q,nn);pushTri(P,N,[0,0,0],p,q,[0,-1,0]);}return mesh(name,P,N);}
function makeTorus(name,major=1,minor=.06,segments=48,sides=8){const P=[],N=[];for(let i=0;i<segments;i++)for(let j=0;j<sides;j++){const a=i*2*Math.PI/segments,b=j*2*Math.PI/sides,c=(i+1)*2*Math.PI/segments,d=(j+1)*2*Math.PI/sides;const v=(u,w)=>[(major+minor*Math.cos(w))*Math.cos(u),minor*Math.sin(w),(major+minor*Math.cos(w))*Math.sin(u)];const p=v(a,b),q=v(c,b),r=v(a,d),s=v(c,d);const norm=(u,w)=>[Math.cos(w)*Math.cos(u),Math.sin(w),Math.cos(w)*Math.sin(u)];pushTri(P,N,p,r,q,norm(a,b));pushTri(P,N,r,s,q,norm(c,d));}return mesh(name,P,N);}
function makeBox(name){const P=[],N=[];const faces=[[[0,0,1],[[-.5,-.5,.5],[.5,-.5,.5],[.5,.5,.5],[-.5,.5,.5]]],[[0,0,-1],[[.5,-.5,-.5],[-.5,-.5,-.5],[-.5,.5,-.5],[.5,.5,-.5]]],[[1,0,0],[[.5,-.5,.5],[.5,-.5,-.5],[.5,.5,-.5],[.5,.5,.5]]],[[-1,0,0],[[-.5,-.5,-.5],[-.5,-.5,.5],[-.5,.5,.5],[-.5,.5,-.5]]],[[0,1,0],[[-.5,.5,.5],[.5,.5,.5],[.5,.5,-.5],[-.5,.5,-.5]]],[[0,-1,0],[[-.5,-.5,-.5],[.5,-.5,-.5],[.5,-.5,.5],[-.5,-.5,.5]]]];for(const [n,v] of faces){pushTri(P,N,v[0],v[1],v[2],n);pushTri(P,N,v[0],v[2],v[3],n);}return mesh(name,P,N);}
if(gl){makeSphere('sphere',18,24);makeCylinder('cylinder',24);makeCone('cone',20);makeTorus('torus');makeBox('box');makeTorus('thinRing',1,.018,64,6);}
const I=()=>[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
function mul(a,b){const o=new Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)o[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3];return o;}
function trans(x,y,z){const m=I();m[12]=x;m[13]=y;m[14]=z;return m;}
function scale(x,y,z){const m=I();m[0]=x;m[5]=y;m[10]=z;return m;}
function rotY(a){const c=Math.cos(a),s=Math.sin(a);return [c,0,-s,0,0,1,0,0,s,0,c,0,0,0,0,1];}
function rotX(a){const c=Math.cos(a),s=Math.sin(a);return [1,0,0,0,0,c,s,0,0,-s,c,0,0,0,0,1];}
function perspective(fov,aspect,near,far){const f=1/Math.tan(fov/2),nf=1/(near-far);return [f/aspect,0,0,0,0,f,0,0,0,0,(far+near)*nf,-1,0,0,2*far*near*nf,0];}
function lookAt(eye,center,up){const z=norm([eye[0]-center[0],eye[1]-center[1],eye[2]-center[2]]),x=norm(cross(up,z)),y=cross(z,x);return [x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1];}
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],norm=a=>{const l=Math.hypot(...a)||1;return a.map(v=>v/l)};
let vp=I(),eye=[0,8.8,15.5];
function draw(name,model,color,glow=[0,0,0],outline=false){if(!meshes[name]||!program)return;const key=name+'|'+color.join(',')+'|'+glow.join(',')+'|'+(outline?1:0);let batch=batches.get(key);if(!batch){batch={name,data:[],outline};batches.set(key,batch);}batch.data.push(...model,...color,...glow);}
function flushBatches(){drawCalls=0;const renderBatch=(batch)=>{const m=meshes[batch.name];gl.bindVertexArray(m.vao);gl.bindBuffer(gl.ARRAY_BUFFER,m.instanceBuffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(batch.data),gl.DYNAMIC_DRAW);gl.drawArraysInstanced(gl.TRIANGLES,0,m.count,batch.data.length/22);drawCalls++;};gl.cullFace(gl.FRONT);gl.uniform1f(loc.uOutlinePass,1);gl.uniform1f(loc.uOutline,.035);for(const batch of batches.values())if(batch.outline)renderBatch(batch);gl.cullFace(gl.BACK);gl.uniform1f(loc.uOutlinePass,0);gl.uniform1f(loc.uOutline,0);for(const batch of batches.values())renderBatch(batch);gl.bindVertexArray(null);batches.clear();}
const compose=(x,y,z,sx,sy,sz,ry=0,rx=0)=>mul(mul(mul(trans(x,y,z),rotY(ry)),rotX(rx)),scale(sx,sy,sz));
function drawArena(t){
  const stone=[.12,.16,.23],edge=[.22,.29,.4],base=[.04,.055,.09];
  draw('cylinder',compose(0,-.48,0,10.7,.5,7.35),[.035,.045,.075]);
  draw('cylinder',compose(0,-.16,0,9.65,.18,6.45),base);
  draw('torus',compose(0,-.02,0,9.28,.16,6.12),edge,[.08,.13,.21]);
  draw('cylinder',compose(0,-.02,0,9.0,.13,5.8),stone);
  draw('torus',compose(0,.02,0,8.62,.15,5.48),edge,[.12,.19,.3]);
  draw('thinRing',compose(0,.06,0,8.0,1,5.03),[.3,.38,.52],[.08,.15,.26]);
  draw('thinRing',compose(0,.065,0,7.62,1,4.78),[.09,.13,.2],[.035,.09,.16]);
  draw('thinRing',compose(0,.07,0,6.55,1,4.12),[.2,.29,.42],[.08,.14,.24]);
  draw('thinRing',compose(0,.075,0,5.88,1,3.7),[.13,.19,.29],[.04,.1,.18]);
  draw('cylinder',compose(0,.005,0,4.85,.025,3.05),[.075,.095,.145],[.02,.035,.07]);
  draw('thinRing',compose(0,.04,0,3.8,1,2.4),[.16,.22,.32],[.08,.14,.22]);
  // Six rune lanes lead the eye from the fighters to the outer seal.
  const runes=[[1,.26,.08],[.28,.76,1],[1,.78,.18],[.42,.8,.32],[.15,.82,.72],[.58,.38,1]];
  for(let i=0;i<6;i++){
    const a=i*Math.PI/3,x=Math.cos(a)*8.85,z=Math.sin(a)*5.55,col=runes[i];
    draw('box',compose(x,.12,z,.22,.18,.48,a),[.19,.24,.34],[.03,.05,.08]);
    draw('cylinder',compose(x,.02,z,.25,1.28,.25,a),[.12,.16,.23]);
    draw('cone',compose(x,1.18,z,.27,.55,.27,t*.12+a),col,col.map(v=>v*.9));
    const rx=Math.cos(a)*3.5,rz=Math.sin(a)*2.25;
    draw('thinRing',compose(rx,.09,rz,.48,1,.48,t*.15+a),col,col.map(v=>v*.82));
    draw('sphere',compose(rx,.13,rz,.14,.12,.14),col,col);
  }
  // Carved perimeter pylons break the flat horizon and frame the duel.
  for(let i=0;i<18;i++){
    const a=i*Math.PI/9,x=Math.cos(a)*9.55,z=Math.sin(a)*6.0;
    const turn=-a;
    draw('box',compose(x,.25,z,.48,.62,.48,turn),[.12,.16,.24],[.015,.025,.05]);
    draw('box',compose(x,.64,z,.3,.22,.3,turn),[.22,.28,.39],[.02,.04,.07]);
    draw('sphere',compose(x,.86,z,.18,.2,.18),[.7,.38,.16],[.72,.31,.08]);
    draw('thinRing',compose(x,.08,z,.56,1,.56,t*.06+a),[.18,.25,.36],[.05,.1,.18]);
  }
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4,x=Math.cos(a)*7.8,z=Math.sin(a)*5.0;
    draw('torus',compose(x,.13,z,.82,.075,.82,t*.04),[.24,.32,.46],[.07,.14,.24]);
  }
  // Broken arch and distant obelisks create a layered, fortress-like backdrop.
  const wall=[.045,.055,.095],trim=[.13,.16,.25];
  draw('box',compose(0,1.75,-7.55,15.8,3.5,.72),wall);
  draw('box',compose(0,3.48,-7.55,16.8,.34,.98),trim);
  for(let side=-1;side<=1;side+=2){
    const x=side*5.15,z=-6.9;
    draw('box',compose(x,2.15,z,.82,4.3,.88,side*.04),[.075,.09,.15]);
    draw('box',compose(x,4.34,z,1.18,.38,1.12),trim);
    draw('box',compose(x,4.62,z,1.42,.22,1.26),[.19,.23,.34],[.025,.04,.08]);
    draw('cone',compose(x,4.72,z,.5,.72,.5,side*.22),[.19,.24,.38],[.035,.07,.14]);
    draw('sphere',compose(x,3.52,z+.48,.16,.16,.16),side<0?[1,.27,.1]:[.22,.68,1],side<0?[.82,.23,.06]:[.16,.5,.92]);
  }
  draw('box',compose(0,2.65,-7.0,.72,5.25,.8),[.08,.1,.17]);
  draw('box',compose(0,5.15,-7.0,1.28,.42,1.08),[.17,.2,.31],[.04,.06,.12]);
  draw('cone',compose(0,5.32,-7.0,.62,1.12,.62,t*.025),[.33,.38,.58],[.12,.12,.24]);
  for(let side=-1;side<=1;side+=2){
    for(let j=0;j<3;j++){
      const x=side*(7.0+j*.7),z=-4.5-j*.65,h=2.4+(j%2)*1.1;
      draw('box',compose(x,h*.5,z,.62,h,.68,side*.12),[.065,.08,.13]);
      draw('box',compose(x,h,z,.82,.24,.86),[.15,.19,.3]);
      draw('cone',compose(x,h+.14,z,.34,.52,.34,side*.18),[.2,.24,.36],[.04,.06,.12]);
    }
  }
  // Sparse suspended embers and cold motes add depth without obscuring play.
  for(let i=0;i<12;i++){
    const q=t*.18+i*2.399,rad=6.7+(i%3)*1.1,y=1.5+(i%5)*.72+Math.sin(t*.8+i)*.22;
    const x=Math.cos(q)*rad,z=-2.3+Math.sin(q)*rad*.55;
    const col=i%2?[.22,.56,.82]:[.96,.38,.16];
    draw('sphere',compose(x,y,z,.045,.09,.045),col,col.map(v=>v*.8));
  }
}
function drawFighter(f,index,t){const el=byId(f.element),vv=f.variant?VARIANTS[f.element]:null,c=vv?vv.rgb:el.color,a=vv?vv.rgb.map(v=>Math.min(1,v+.2)):el.accent;const stride=Math.min(1,Math.hypot(f.vx??0,f.vz??0)/6);const gait=Math.sin(t*10+index*Math.PI)*.3*stride;const bob=Math.sin(t*7+index)*(.025+.035*stride);const attackProgress=1-Math.min(1,(f.attackPose??0)/7);const attackSwing=(f.attackPose??0)>0?Math.sin(attackProgress*Math.PI)*.72:0;const x=f.x??(index?3.4:-3.4),z=f.z??0;const facing=index===0?Math.PI/3:-Math.PI/3;const hurt=(f.flash??0)>0;const main=hurt?[1,.82,.78]:f.awaken>0?c.map(v=>Math.min(1,v*1.18)):c;const glow=f.awaken>0?c.map(v=>Math.min(1,v*.95+.12)):c.map(v=>v*.5);const base=mul(mul(trans(x,.02+bob,z),rotY(facing)),compose(0,0,0,1.34,1.34,1.34));
  const part=(name,px,py,pz,sx,sy,sz,ry=0,rx=0,col=main,em=glow)=>draw(name,mul(base,compose(px,py,pz,sx,sy,sz,ry,rx)),col,em,true);
  // Ground contact, boots and articulated legs.
  part('sphere',0,.08,0,.72,.09,.55,0,0,[.025,.035,.055],[0,0,0]);
  part('box',-.23,.18,.04,.34,.25,.48,0,0,[.09,.12,.18]);part('box',.23,.18,.04,.34,.25,.48,0,0,[.09,.12,.18]);
  part('cylinder',-.22,.27,0,.22,.64,.22,0,.10+gait,[.13,.17,.24]);part('cylinder',.22,.27,0,.22,.64,.22,0,-.10-gait,[.13,.17,.24]);
  part('sphere',-.22,.76,0,.18,.16,.2,0,0,[.16,.2,.29]);part('sphere',.22,.76,0,.18,.16,.2,0,0,[.16,.2,.29]);
  // Waist, torso, chest plates, shoulders.
  part('cylinder',0,.82,0,.47,.34,.34,0,0,[.12,.16,.23]);part('sphere',0,1.22,0,.48,.58,.34,0,0,[.17,.21,.3]);
  part('box',0,1.28,.285,.5,.42,.12,0,0,main,glow);part('sphere',0,1.3,.37,.13,.23,.055,0,0,a,glow);part('box',0,1.03,.34,.55,.12,.08,0,0,[.08,.1,.16],[.02,.03,.05]);part('sphere',0,1.04,.405,.11,.11,.035,0,0,a,glow);
  part('sphere',-.48,1.38,0,.3,.28,.32,0,0,main,glow);part('sphere',.48,1.38,0,.3,.28,.32,0,0,main,glow);
  part('cone',-.48,1.48,0,.24,.4,.24,0,0,a,glow);part('cone',.48,1.48,0,.24,.4,.24,0,0,a,glow);
  // Arms and gauntlets, slightly animated.
  const swing=Math.sin(t*7+index*2)*.18;
  part('cylinder',-.58,.98,0,.19,.62,.2,0,-.25+swing,main,glow);part('cylinder',.58,.98,0,.19,.62,.2,0,.25-swing-attackSwing,main,glow);
  part('sphere',-.64,.62,.02,.23,.22,.23,0,0,a,glow);part('sphere',.64,.62,.02,.23,.22,.23,0,0,a,glow);
  part('cone',0,1.05,-.34,.5,1.1,.13,0,Math.PI,[.055,.075,.12],glow.map(v=>v*.25));part('sphere',0,1.85,0,.34,.39,.31,0,0,[.12,.16,.23]);part('sphere',0,1.83,.25,.22,.17,.1,0,0,main,glow);part('box',0,1.88,.335,.35,.075,.055,0,0,[.025,.04,.075],[.015,.025,.05]);part('box',-.12,1.89,.37,.065,.045,.025,0,0,a,glow);part('box',.12,1.89,.37,.065,.045,.025,0,0,a,glow);
  part('box',0,2.1,0,.48,.14,.38,0,0,a,glow);
  // Element-specific crown / silhouette language.
  if(f.element==='inferno'){part('cone',-.22,2.32,-.03,.18,.56,.18,-.2,0,a,glow);part('cone',.18,2.32,-.03,.18,.48,.18,.18,0,a,glow);part('cone',0,2.36,.04,.14,.35,.14,0,0,main,glow);}
  if(f.element==='frost'){for(let j=0;j<3;j++)part('cone',-.27+j*.27,2.28,-.02,.11,.55+(j===1?.18:0),.11,(j-1)*.28,0,a,glow);part('cone',-.5,1.55,-.04,.16,.52,.16,-.55,0,a,glow);part('cone',.5,1.55,-.04,.16,.52,.16,.55,0,a,glow);}
  if(f.element==='volt'){part('cone',-.28,2.3,-.02,.12,.55,.12,-.45,0,a,glow);part('cone',.28,2.3,-.02,.12,.55,.12,.45,0,a,glow);part('box',0,1.3,.43,.09,.48,.06,.3,0,a,glow);}
  if(f.element==='terra'){part('box',-.52,1.3,-.02,.42,.48,.42,-.2,0,a,glow);part('box',.52,1.3,-.02,.42,.48,.42,.2,0,a,glow);part('cone',0,2.3,-.04,.28,.35,.28,0,0,a,glow);}
  if(f.element==='zephyr'){part('cone',-.55,1.4,-.25,.18,.9,.12,-.8,0,a,glow);part('cone',.55,1.4,-.25,.18,.9,.12,.8,0,a,glow);part('torus',0,1.3,-.1,.82,.04,.5,t*.35,0,a,glow);}
  if(f.element==='umbra'){part('cone',-.26,2.35,-.05,.13,.6,.13,-.3,0,a,glow);part('cone',.26,2.35,-.05,.13,.6,.13,.3,0,a,glow);part('cone',0,1.3,-.42,.56,.85,.18,Math.PI,0,[.08,.06,.16],[.15,.08,.35]);}
  // Signature weapon silhouettes, built from reusable low-poly geometry.
  part('cylinder',.82,.48,.16,.075,.62,.075,0,.08,[.12,.09,.08]);
  if(f.element==='inferno'){part('box',.84,1.08,.2,.13,.78,.085,-.12-attackSwing*.45,0,a,glow);part('cone',.84,1.49,.2,.12,.32,.12,-.12,0,[1,.85,.5],glow);part('sphere',.82,.7,.2,.13,.13,.13,0,0,main,glow);}
  if(f.element==='frost'){part('cylinder',.84,.55,.16,.045,1.18,.045,0,0,[.62,.78,.92]);part('cone',.84,1.65,.16,.2,.42,.2,0,0,a,glow);part('cone',.84,.06,.16,.13,.22,.13,Math.PI,0,a,glow);}
  if(f.element==='volt'){part('box',.78,.98,.24,.11,.62,.075,-.38,0,a,glow);part('cone',.78,1.31,.24,.12,.25,.12,-.38,0,[1,1,.7],glow);part('box',.57,.72,.28,.09,.43,.07,.45,0,a,glow);}
  if(f.element==='terra'){part('cylinder',.85,.5,.15,.075,.9,.075,0,.08,[.32,.25,.16]);part('box',.86,1.3,.15,.55,.34,.42,0,0,a,glow);part('cone',.86,1.47,.15,.2,.25,.2,0,0,[.9,.96,.65],glow);}
  if(f.element==='zephyr'){part('box',.82,1.02,.2,.09,.74,.045,-.42,0,a,glow);part('box',.58,.88,.24,.08,.58,.04,.48,0,[.82,1,.96],glow);part('torus',.83,1.4,.2,.2,.035,.2,t*.5,0,a,glow);}
  if(f.element==='umbra'){part('cylinder',.84,.58,.15,.055,1.0,.055,0,0,[.19,.14,.28]);part('torus',.85,1.38,.15,.32,.055,.3,.8,0,a,glow);part('cone',1.08,1.53,.15,.2,.34,.18,0,0,a,glow);}
  if((f.awaken??0)>0){part('torus',0,.25,0,1.18,.06,.82,t*1.2,0,a,glow);part('torus',0,1.55,0,.86,.045,.62,-t*1.4,0,a,glow);for(let j=0;j<4;j++){const q=t*2.1+j*Math.PI/2;part('cone',Math.cos(q)*.62,1.25,Math.sin(q)*.42,.12,.58,.12,q,0,a,glow);}if(f.element==='zephyr'){part('cone',-.72,1.55,-.25,.25,1.1,.12,-.9,0,a,glow);part('cone',.72,1.55,-.25,.25,1.1,.12,.9,0,a,glow);}if(f.element==='frost'){for(let j=0;j<4;j++)part('cone',-.6+j*.4,1.55,-.18,.12,.72,.12,(j-1.5)*.3,0,a,glow);}}
  // Orbiting elemental motes.
  for(let i=0;i<3;i++){const q=t*1.4+i*2.1;const px=Math.cos(q)*.7,pz=Math.sin(q)*.45;part('sphere',px,1.15+Math.sin(q*1.3)*.3,pz,.055,.055,.055,0,0,a,glow);}
  if((f.attackPose??0)>0){
    const p=1-Math.min(1,(f.attackPose??0)/7),sweep=Math.sin(p*Math.PI);
    draw('torus',mul(base,compose(.76,1.08,.12,.86,.07,.66,Math.PI*.34-p*.9,Math.PI*.42)),a,a.map(v=>Math.min(1,v*.92+.12)));
    draw('torus',mul(base,compose(.5,.045,.08,.8+sweep*.45,.035,.64+sweep*.3,t*.14,0)),c,c.map(v=>v*.86));
    if(p>.35)draw('sphere',mul(base,compose(.92,1.05,.2,.12+sweep*.12,.12+sweep*.12,.12+sweep*.12)),[1,.84,.52],[1,.5,.18]);
  }
  if((f.flash??0)>0){
    draw('torus',mul(base,compose(0,.08,0,1.25,.06,.9,t*.2,0)),a,a.map(v=>v*.82));
  }
  if(f.guard)part('torus',0,1.0,.08,1.05,.045,.8,t*.5,0,a,glow);
}
let arenaRenderer=null; import('./arena-renderer.js').then(m=>m.createArenaRenderer(canvas)).then(r=>{arenaRenderer=r; r.setQuality(qualityChoice);}).catch(e=>console.error('Enhanced arena renderer unavailable; using fallback',e));
function renderScene(t, fighters, projectiles=[], effects=[], delta=1/60, props){if(arenaRenderer){arenaRenderer.render(t,fighters,projectiles,effects,cameraYaw,delta,props);return;}if(!gl||!program)return;const dpr=Math.min(devicePixelRatio||1,innerWidth<700?1.25:1.65),w=Math.floor(innerWidth*dpr),h=Math.floor(innerHeight*dpr);if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;gl.viewport(0,0,w,h);}gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);const aspect=w/h,fov=innerWidth<700?Math.PI/3:Math.PI/4;const minX=fighters.length?Math.min(...fighters.map(f=>f.x??0)):-3.4,maxX=fighters.length?Math.max(...fighters.map(f=>f.x??0)):3.4;const centerX=(minX+maxX)*.5,centerZ=fighters.length?fighters.reduce((sum,f)=>sum+(f.z??0),0)/fighters.length:0;const spanX=maxX-minX+6;const distance=Math.max(16,spanX/(2*Math.tan(fov*.5)*aspect));eye=[centerX+Math.sin(cameraYaw)*distance*.05,.3+distance*.42,centerZ+distance];const proj=perspective(fov,aspect,.1,100),view=lookAt(eye,[centerX,.3,centerZ],[0,1,0]);vp=mul(proj,view);batches.clear();gl.useProgram(program);gl.uniformMatrix4fv(loc.uVP,false,new Float32Array(vp));gl.uniform3fv(loc.uEye,new Float32Array(eye));drawArena(t);fighters.forEach((f,i)=>drawFighter(f,i,t));for(const p of projectiles){const e=byId(p.element);draw('sphere',compose(p.x,.8,p.z,.19,.19,.19,t*4),e.accent,e.color.map(v=>v*.9));draw('torus',compose(p.x,.8,p.z,.32,.025,.32,t*4),e.color,e.color);draw('sphere',compose(p.x-p.vx*.035,.8,p.z-p.vz*.035,.12,.12,.12,t*4),e.color,e.color.map(v=>v*.7));draw('sphere',compose(p.x-p.vx*.07,.8,p.z-p.vz*.07,.07,.07,.07,t*4),e.color,e.color.map(v=>v*.45));}for(const e of effects){const el=byId(e.element);const life=e.life??8;const radius=e.kind==='ultimate'?Math.max(.4,(24-life)*.18):Math.max(.25,(8-life)*.16);if(!reducedMotion||e.kind!=='ultimate')draw('torus',compose(e.x,.12,e.z,radius,.05,radius,t*.3),el.color,el.color);}flushBatches();}

// ---------- Local simulation ----------
const controls = [
  {
    left: 'KeyA',
    rightward: 'KeyD',
    down: 'KeyS',
    ssl: 'KeyW',
    ssr: 'KeyE',
    attack: 'Digit1',
    right: 'Digit2',
    kick: 'Digit3',
    heavy: 'Digit4',
    skill: 'KeyG',
    dash: 'ShiftLeft',
    guard: 'KeyH',
    ultimate: 'KeyR',
    jump: 'Space',
  },
  {
    left: 'ArrowLeft',
    rightward: 'ArrowRight',
    down: 'ArrowDown',
    ssl: 'ArrowUp',
    ssr: 'Period',
    attack: 'Digit7',
    right: 'Digit8',
    kick: 'Digit9',
    heavy: 'Digit0',
    skill: 'KeyK',
    dash: 'KeyL',
    guard: 'KeyI',
    ultimate: 'KeyU',
    jump: 'Enter',
  },
];
const padButtons = {
  attack: 0,
  right: 1,
  kick: 2,
  heavy: 3,
  guard: 4,
  skill: 5,
  dash: 6,
  jump: 7,
  ultimate: 8,
  ssl: 12,
  ssr: 11,
  down: 13,
};
function keyControl(c, index = 0) {
  const gp = navigator.getGamepads?.()[index];
  const held = (key) => keys.has(key) || pressed.has(key);
  const pad = (i) => !!gp?.buttons[i]?.pressed;
  const axis = gp?.axes[0] || 0;
  const input = {
    relative: true,
    mx: Number(held(c.rightward) || pad(15)) - Number(held(c.left) || pad(14)),
    mz: 0,
  };
  if (!input.mx && Math.abs(axis) > 0.2) input.mx = axis;
  for (const [key, i] of Object.entries(padButtons)) input[key] = held(c[key]) || pad(i);
  input.attack ||= held(index ? 'KeyJ' : 'KeyF');
  input.heavy ||= held(index ? 'KeyO' : 'KeyQ');
  input.down ||= gp?.axes[1] > 0.6;
  return input;
}
let lastImpact = -1;
function newLocal(training = false) {
  resetFightSound();
  previousTick=-1;physical=null;
  lastImpact = -1;
  accumulator = 0;
  pressed.clear();
  return practiceState(training);
}
function practiceState(training=false) {
  let state = setup(['p1', 'p2']);
  for (const [i, f] of state.fighters.entries()) {
    state = applyAction(state, f.id, { type: 'select', element: ELEMENTS[selected[i]].id });
  }
  return { ...state, training };
}

// The ladder is five fights against the other five warriors, in roster order.
function arcadeState(step) {
  const foe = arcadeOrder(selected[0])[step] ?? 0;
  let state = setup(['p1', 'p2']);
  state = applyAction(state, 'p1', { type: 'select', element: ELEMENTS[selected[0]].id });
  state = applyAction(state, 'p2', { type: 'select', element: ELEMENTS[foe].id });
  return state;
}
function newArcade() {
  resetFightSound();
  previousTick = -1;
  physical = null;
  lastImpact = -1;
  accumulator = 0;
  pressed.clear();
  arcadeOutcome = null;
  return arcadeState(arcadeRun?.step ?? 0);
}
function arcadeProgressText() {
  if (!arcadeRun) return '';
  const foe = ELEMENTS[arcadeOrder(selected[0])[arcadeRun.step]];
  return 'FIGHT ' + (arcadeRun.step + 1) + ' OF 5 · vs ' + foe.name;
}
function showArcadeProgress() {
  const node = $('#arcade-progress');
  if (!arcadeRun) {
    node.hidden = true;
    node.textContent = '';
    return;
  }
  node.hidden = false;
  node.textContent = 'ARCADE · ' + arcadeProgressText();
}
function arcadeResult() {
  local.over = true;
  ambience(false);
  const order = arcadeOrder(selected[0]);
  const won = local.winner === 'p1';
  const cleared = won && arcadeRun.step >= order.length - 1;
  const fighter = ELEMENTS[selected[0]].id;
  profile = recordMatch(profile, { fighter, won, clearedLadder: cleared });
  saveProfile(profile);
  arcadeOutcome = won ? 'win' : 'loss';
  const title = $('#result-title'), sub = $('#result-sub'), rematch = $('#rematch'), back = $('#return-menu');
  if (cleared) {
    title.textContent = 'LADDER CLEARED';
    sub.textContent = ELEMENTS[selected[0]].name + ' VARIANT UNLOCKED · ' + VARIANTS[fighter].name;
    rematch.textContent = 'PLAY AGAIN';
    back.textContent = 'MAIN MENU';
  } else if (won) {
    title.textContent = 'FIGHT ' + (arcadeRun.step + 1) + ' WON';
    sub.textContent = 'NEXT: ' + ELEMENTS[order[arcadeRun.step + 1]].name;
    rematch.textContent = 'NEXT FIGHT';
    back.textContent = 'EXIT LADDER';
  } else {
    title.textContent = 'DEFEAT';
    sub.textContent = 'FIGHT ' + (arcadeRun.step + 1) + ' OF 5 · CONTINUE?';
    rematch.textContent = 'CONTINUE';
    back.textContent = 'GIVE UP';
  }
  $('#result').classList.add('show');
  showArcadeProgress();
}
function arcadeContinue() {
  const last = arcadeOrder(selected[0]).length - 1;
  if (arcadeOutcome === 'win') arcadeRun.step = arcadeRun.step >= last ? 0 : arcadeRun.step + 1;
  local = newArcade();
  $('#result').classList.remove('show');
  ambience(true);
  showArcadeProgress();
  $('#status').textContent = 'ARCADE LADDER · ' + arcadeProgressText();
}

function trainingInput(state, level) {
  const [enemy, bot] = state.fighters;
  const dx = enemy.x - bot.x,
    dz = enemy.z - bot.z,
    d = Math.hypot(dx, dz) || 1;
  const difficulty = level === undefined ? $('#difficulty').value : level >= 3 ? 'hard' : 'normal';
  if (difficulty === 'dummy') return {};
  const frame = state.tick * 3 + (state.subTick || 0);
  // Arcade passes a numeric level; training keeps its original pace exactly.
  const pace = level === undefined ? (difficulty === 'hard' ? 50 : 90) : Math.max(44, 104 - level * 14);
  const cycle = Math.floor(frame / pace),
    t = frame % pace;
  const plan = cycle % 10;
  if (bot.grabbed && difficulty === 'hard' && bot.gripAge === 7)
    return { [bot.grabbed === 'throw1' ? 'attack' : 'right']: true };
  if (plan === 7 && t < 10) return { mx: t % 3 === 0 ? bot.facing : 0, kick: t === 9 };
  if (d > 1.9) return { mx: dx / d, mz: dz / d, skill: frame % 180 === 0, dash: d > 5 && t === 0 };
  if (plan === 6 && t < 8) return { down: true };
  if (plan === 8 && t === 4) return { ssl: cycle % 20 === 8, ssr: cycle % 20 !== 8 };
  if (t === 8)
    return [
      { attack: true },
      { right: true },
      { attack: true, kick: true },
      { down: true, kick: true },
      { heavy: true },
      { right: true, heavy: true },
      { right: true },
      { kick: true },
      { kick: true },
      { ultimate: bot.energy >= 100, down: true, heavy: true },
    ][plan];
  if (bot.move?.key === 'light' && bot.move.contact === 'hit') return { right: true };
  return {
    guard: difficulty === 'hard' && !!enemy.move && t > 20,
    down: !!enemy.move?.key.startsWith('low'),
  };
}
function localStep() {
  if (mode==='tutorial' && advanceLesson()) return;
  if (!local || local.phase === 'over') return;
  const before=local.fighters[0];
  let playerInput;
  for (let i = 0; i < 2; i++) {
    let input;
    if (i===0) playerInput=input=keyControl(controls[0],0);
    else if (mode==='tutorial') input=tutorialDummy();
    else if (mode==='arcade') input=trainingInput(local,arcadeRun.step);
    else input=local.training ? trainingInput(local) : keyControl(controls[1],1);
    local = applyAction(local, local.fighters[i].id, { type: 'input', input });
  }
  pressed.clear();
  local = applyAction(local, '__server__', { type: 'tick', frames: 1 });
  soundFrame(local);
  if (mode==='tutorial') { observeLesson(playerInput,before);return; }
  if (mode==='arcade') {if (local.phase === 'over') arcadeResult();return;}
  if (local.phase === 'over') {
    ambience(false);
    local.over = true;
    $('#result-title').textContent = local.draw
      ? 'DRAW'
      : local.winner === 'p1'
        ? 'PLAYER 1 WINS'
        : 'PLAYER 2 WINS';
    $('#result-sub').textContent = 'THE ELEMENTS HAVE CHOSEN THEIR CHAMPION';
    $('#result').classList.add('show');
  }
}

// Gate audiovisual cues on contact, including repeated online snapshots.
function feedback(view) {
  let newest = lastImpact;
  for (const event of view.effects ?? []) {
    if (!(event.frame > lastImpact)) continue;
    newest = Math.max(newest, event.frame);
    const block = event.kind === 'block';
    if (!reducedMotion) shake = Math.max(shake, block ? 0.054 : event.strong ? 0.145 : 0.098);

  }
  lastImpact = newest;
}
// ---------- Menus, networking and input ----------
function showToast(msg){const t=$('#toast');t.textContent=msg;t.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('show'),2300);}
const ELEMENT_SIGILS={
  inferno:'<path d="M24 4c2.6 7.4-6.2 9.4-6.2 16.2 0 4 2.8 6.8 6.2 6.8s6.2-2.8 6.2-6.8c0-3-1.8-5.2-2.2-8 5.2 3.4 8.2 8.6 8.2 13.8 0 8.4-6 14-14.2 14S10 34.8 10 26c0-9.2 8.6-13.2 14-22z" fill="currentColor" fill-opacity=".2"/><path d="M24 20c1.6 4-3.4 4.6-3.4 8.4 0 2.2 1.6 3.8 3.4 3.8s3.4-1.6 3.4-3.8c0-2.8-2.6-4-3.4-8.4z" fill="currentColor"/>',
  frost:'<g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M24 5v38M7.5 14.5l33 19M40.5 14.5l-33 19"/><path d="M24 11l-4 5m4-5 4 5M24 37l-4-5m4 5 4-5M12 18l6 .8m-6-.8 3-5M36 30l-6-.8m6 .8-3 5M36 18l-6 .8m6-.8-3-5M12 30l6-.8m-6 .8 3 5"/></g>',
  volt:'<path d="M29 3L10 27h9l-4 18 20-26h-9z" fill="currentColor" fill-opacity=".24"/><path d="M29 3L10 27h9l-4 18 20-26h-9z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/>',
  terra:'<circle cx="24" cy="24" r="17" fill="none" stroke="currentColor" stroke-width="1.6" stroke-opacity=".55"/><path d="M24 39c-9-3-14-10-14-19 8 0 14 4 17 10" fill="currentColor" fill-opacity=".18" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M13 41c4-8 8-12 15-15" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M30 15l3 5-4 3 4 3-3 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
  zephyr:'<g fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 18h20c4 0 6-2 6-5s-2-5-5-5-5 2-5 5"/><path d="M10 28h24c5 0 7 3 7 6s-3 6-7 6-6-3-6-6"/><path d="M6 37h12"/></g>',
  umbra:'<path d="M24 5c9 7 13 14 13 22 0 8-6 14-13 16-7-2-13-8-13-16 0-8 4-15 13-22z" fill="currentColor" fill-opacity=".2" stroke="currentColor" stroke-width="2"/><path d="M18 24l4 1M30 25l-4-1" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M16 38l4-6h8l4 6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-opacity=".7"/>'
};
const sigilMarkup=(id)=>'<svg viewBox="0 0 48 48" aria-hidden="true">'+(ELEMENT_SIGILS[id]||ELEMENT_SIGILS.inferno)+'</svg>';
const statBar=(label,ratio,hex)=>'<span class="card-stat">'+label+'<i><b style="width:'+Math.round(Math.max(8,Math.min(100,ratio*100)))+'%;background:'+hex+'"></b></i></span>';

const variantText=(i)=>{
  const el=ELEMENTS[selected[i]];
  if(!hasVariant(profile,el.id))return ' · VARIANT LOCKED';
  return variants[i]?' · VARIANT '+VARIANTS[el.id].name:' · VARIANT READY · V';
};
function refreshCharacterCards(){
  for(let i=0;i<2;i++) if(variants[i]&&!hasVariant(profile,ELEMENTS[selected[i]].id)) variants[i]=0;
  document.querySelectorAll('#character-grid .character').forEach((card,i)=>{
    const p1=selected[0]===i,p2=(mode==='local'&&selected[1]===i);
    const badge=card.querySelector('.pick-badge');
    if(badge)badge.textContent=p1&&p2?'P1 · P2':p1?'P1':p2?'P2':'';
    card.classList.toggle('selected',p1||p2);
    card.setAttribute('aria-pressed',p1||p2?'true':'false');
    const el=ELEMENTS[i],unlocked=hasVariant(profile,el.id);
    const armed=unlocked&&variants[picker]===1&&selected[picker]===i;
    card.classList.toggle('variant-on',armed);
    card.classList.toggle('variant-locked',!unlocked);
    if(armed)card.style.setProperty('--v',VARIANTS[el.id].hex);else card.style.removeProperty('--v');
    const tag=card.querySelector('.variant-tag');
    if(tag)tag.textContent=unlocked?(armed?'VARIANT ON':VARIANTS[el.id].name):'VARIANT LOCKED';
  });
  if(mode==='local'){
    const a=ELEMENTS[selected[0]].name,b=ELEMENTS[selected[1]].name;
    $('#selection-hint').textContent='P1 '+a+' · P2 '+b+' — '+ELEMENTS[selected[0]].style+' vs '+ELEMENTS[selected[1]].style;
  }else{
    $('#selection-hint').textContent=ELEMENTS[selected[0]].name+' — '+ELEMENTS[selected[0]].style+variantText(0);
  }
  showArcadeProgress();
}
function toggleVariant(){
  const el=ELEMENTS[selected[picker]];
  if(!hasVariant(profile,el.id)){
    showToast('CLEAR THE ARCADE LADDER WITH '+el.name+' TO UNLOCK ITS VARIANT');
    return;
  }
  variants[picker]=variants[picker]?0:1;
  refreshCharacterCards();
  showToast(variants[picker]?VARIANTS[el.id].name+' VARIANT ON':'DEFAULT COLOURS');
}

function selectWarrior(index){
  selected[picker]=index;
  refreshCharacterCards();
  if(mode==='roster') {$('#select-lead').textContent=ELEMENTS[index].title;return;}
  if(mode==='local'&&picker===0){
    picker=1;
    $('#select-lead').textContent='Player 2, choose your warrior.';
  }else if(mode==='local'){
    $('#select-lead').textContent='Both warriors selected. Ready to clash.';
  }else{
    $('#select-lead').textContent= ELEMENTS[index].name+' selected. Enter the arena when ready.';
  }
}

$('#character-grid').addEventListener('keydown',event=>{
  const step={ArrowLeft:-1,ArrowRight:1,ArrowUp:-2,ArrowDown:2}[event.key];
  if(!step)return;
  event.preventDefault();
  const cards=Array.from(event.currentTarget.children);
  cards[(cards.indexOf(event.target)+step+cards.length)%cards.length].focus();
});
function openSelect(nextMode){
  $('#cpu-setting').hidden=nextMode!=='training';
  $('#begin').hidden=nextMode==='roster';
  $('#room-row').classList.add('hidden');
  mode=nextMode;
  picker=0;
  $('#menu').classList.add('hidden');
  $('#select').classList.remove('hidden');
  $('#select-lead').textContent=nextMode==='local'?'Player 1 chooses first. Player 2 chooses next.':nextMode==='arcade'?'Choose your warrior. Five CPU fights follow, each a little stronger.':nextMode==='training'?'Choose your warrior. The training rival will adapt to your movement.':'Choose your warrior before entering the online arena.';
  $('#select-eyebrow').textContent=nextMode==='online'?'ONLINE ARENA · YOUR WARRIOR':nextMode==='arcade'?'ARCADE LADDER · FIGHT 1 OF 5':'CHOOSE YOUR WARRIOR';
  if(mode==='tutorial')$('#select-lead').textContent='Choose a fighter for your guided lessons.';
  if(mode==='roster')$('#select-lead').textContent='Choose a fighter to inspect their strengths.';
  const grid=$('#character-grid');
  grid.innerHTML='';
  ELEMENTS.forEach((e,i)=>{
    const b=document.createElement('button');
    b.className='character';
    b.style.setProperty('--c',e.hex);
    b.setAttribute('aria-label',e.name+', '+e.style);
    b.innerHTML='<img src="/assets/portraits/'+e.id+'.webp" alt=""><span class="sigil">'+sigilMarkup(e.id)+'</span><span class="pick-badge"></span>'+
      '<b class="card-name">'+e.name+'</b><span class="card-title">'+['Fire','Ice','Lightning','Earth','Wind','Shadow'][i]+'</span><span class="variant-tag"></span>'+
      '<span class="card-stats">'+statBar('PWR',e.damage/14,e.hex)+statBar('SPD',e.speed/5.8,e.hex)+statBar('GRD',e.armor/5+.12,e.hex)+'</span>';
    b.addEventListener('click',()=>selectWarrior(i));
    grid.append(b);
  });
  grid.children[selected[0]].focus({preventScroll:true});
  refreshCharacterCards();
  const first=grid.querySelector('.character');
  if(first)first.focus({preventScroll:true});
}

function startGame(){if(mode==='online'){connectOnline();return;}if(mode==='arcade'){arcadeRun={step:0};local=newArcade();$('#select').classList.add('hidden');$('#menu').classList.add('hidden');enterFight();showArcadeProgress();return;}local=newLocal(mode==='training');if(mode==='tutorial')startTutorial();onlineState=null;$('#select').classList.add('hidden');$('#menu').classList.add('hidden');enterFight();}
function enterWaiting(){document.body.classList.remove('fight-active');['#hud1','#hud2','#center-hud','#controls','#mobile-controls'].forEach(id=>$(id).classList.remove('show'));$('#leave-match').classList.add('show');}
function enterFight(){ambience(!pauseMenu.open && (mode!=='online' || onlineState?.view?.phase==='fight'));document.body.dataset.mode=mode;
if(!['training','tutorial','online','arcade'].includes(mode))mode='local';$('#rematch').textContent='REMATCH';$('#return-menu').textContent='MAIN MENU';if(!document.body.classList.contains('fight-active'))expandList(mode==='training');document.body.classList.add('fight-active');$('#hud1').classList.add('show');$('#hud2').classList.add('show');$('#center-hud').classList.add('show');$('#controls').classList.add('show');$('#mobile-controls').classList.add('show');$('#leave-match').classList.add('show');$('#control-p2').classList.toggle('hidden',mode!=='local');$('#status').textContent=mode==='online'?'ONLINE DUEL · ROOM '+room.toUpperCase():mode==='arcade'?'ARCADE LADDER · '+arcadeProgressText():mode==='training'?'TRAINING MODE · PRACTICE YOUR ELEMENT':'LOCAL DUEL · TWO WARRIORS';$('#result').classList.remove('show');}
function playerIdentity(){let id=sessionStorage.getItem('ec:player');if(!id){id='warrior-'+Math.random().toString(36).slice(2,11);sessionStorage.setItem('ec:player',id);}return id;}
function connectOnline(){resetFightSound();lastImpact=-1;window.ecSelectedSent=false;manualDisconnect=false;onlineState=null;previousOnlineView=null;lastOnlineInputSignature='';onlineInputSuspended=false;room=($('#room-code').value||room||'clash-arena').trim().toLowerCase().replace(/[^a-z0-9-]/g,'').slice(0,18)||'clash-arena';onlineId??=playerIdentity();$('#select').classList.add('hidden');$('#status').textContent=reconnectAttempts?'RECONNECTING TO ARENA…':'CONNECTING TO ARENA…';const proto=location.protocol==='https:'?'wss:':'ws:';const ws=new WebSocket(`${proto}//${location.host}/ws/${encodeURIComponent(room)}`);online=ws;ws.addEventListener('open',()=>{reconnectAttempts=0;clearTimeout(reconnectTimer);ws.send(JSON.stringify({type:'join',playerId:onlineId}));$('#status').textContent='CONNECTED · WAITING FOR OPPONENT';});ws.addEventListener('message',(ev)=>{let msg;try{msg=JSON.parse(ev.data);}catch{return;}if(msg.type==='state'){previousOnlineView=onlineState?.view??msg.view;onlineState=msg;onlineSnapshotAt=performance.now();if(msg.status==='playing'||msg.status==='over'){if(previousOnlineView?.tick>msg.view.tick)lastImpact=-1;soundFrame(msg.view,pauseMenu.open);const mine=msg.view?.fighters?.find(f=>f.id===onlineId);if(!window.ecSelectedSent && msg.status==='playing' && msg.view?.tick<=240 && mine?.element!==ELEMENTS[selected[0]].id){ws.send(JSON.stringify({type:'action',action:{type:'select',element:ELEMENTS[selected[0]].id}}));window.ecSelectedSent=true;}else if(msg.view?.tick>240||mine?.element===ELEMENTS[selected[0]].id){window.ecSelectedSent=true;}enterFight();$('#status').textContent=msg.connectedPlayers<2?'WAITING FOR OPPONENT…':'ONLINE DUEL · ROOM '+room.toUpperCase();if(msg.status==='over'||msg.view?.phase==='over'){ambience(false);const winner=msg.view?.winner;$('#result-title').textContent=msg.view?.draw?'DRAW':winner===onlineId?'VICTORY':'DEFEAT';$('#result-sub').textContent='THE ARENA REMEMBERS';$('#result').classList.add('show');}}else if(msg.status==='waiting'){enterWaiting();$('#status').textContent='WAITING FOR A SECOND WARRIOR · SHARE ROOM: '+room.toUpperCase();}}else if(msg.type==='error')showToast(msg.error.toUpperCase());});ws.addEventListener('close',()=>{if(online!==ws)return;online=null;if(mode==='online'&&!manualDisconnect){reconnectAttempts++;const wait=Math.min(6000,800*2**Math.min(reconnectAttempts-1,3));$('#status').textContent=`CONNECTION LOST · RECONNECTING IN ${Math.ceil(wait/1000)}S`;reconnectTimer=setTimeout(connectOnline,wait);}});}

function sendOnlineInput() {
  if (
    mode !== 'online' ||
    !online ||
    online.readyState !== WebSocket.OPEN ||
    onlineState?.status !== 'playing' ||
    onlineInputSuspended || pauseMenu.open
  )
    return;
  const input = keyControl(controls[0]),
    signature = JSON.stringify(input);
  if (signature === lastOnlineInputSignature) return;
  online.send(JSON.stringify({ type: 'action', action: { type: 'input', input } }));
  lastOnlineInputSignature = signature;
}
function sendOnlineNeutral() {
  if (
    mode !== 'online' ||
    !online ||
    online.readyState !== WebSocket.OPEN ||
    onlineState?.status !== 'playing'
  )
    return;
  const input = {
      mx: 0,
      mz: 0,
      attack: false,
      skill: false,
      dash: false,
      guard: false,
      ultimate: false,
      jump: false,
      heavy: false,
    },
    signature = JSON.stringify(input);
  if (signature === lastOnlineInputSignature) return;
  online.send(JSON.stringify({ type: 'action', action: { type: 'input', input } }));
  lastOnlineInputSignature = signature;
}
$('#leave-match').addEventListener('click',()=>$('#return-menu').click());$('#rematch').addEventListener('click',()=>{if(mode==='online'&&online?.readyState===WebSocket.OPEN){online.send(JSON.stringify({type:'reset'}));$('#result').classList.remove('show');}else if(mode==='arcade'){arcadeContinue();}else{ambience(true);local=newLocal(mode==='training');$('#result').classList.remove('show');}});$('#return-menu').addEventListener('click',()=>{if(mode==='tutorial')hideTutorial();ambience(false);manualDisconnect=true;clearTimeout(reconnectTimer);if(online){if(online.readyState===WebSocket.OPEN)online.send(JSON.stringify({type:'leave'}));online.close();online=null;}onlineState=null;local=null;mode='menu';$('#result').classList.remove('show');$('#hud1').classList.remove('show');$('#hud2').classList.remove('show');$('#center-hud').classList.remove('show');$('#controls').classList.remove('show');$('#mobile-controls').classList.remove('show');$('#leave-match').classList.remove('show');document.body.classList.remove('fight-active');$('#menu').classList.remove('hidden');$('#status').textContent='CHOOSE YOUR ELEMENT';arcadeRun=null;arcadeOutcome=null;showArcadeProgress();$('#stats').classList.add('hidden');window.ecSelectedSent=false;});
$('#arcade-mode').addEventListener('click',()=>openSelect('arcade'));$('#local-mode').addEventListener('click',()=>openSelect('local'));$('#variant-toggle').addEventListener('click',toggleVariant);$('#training-mode').addEventListener('click',()=>openSelect('training'));$('#online-mode').addEventListener('click',()=>{$('#room-row').classList.toggle('hidden');});$('#join-online').addEventListener('click',()=>openSelect('online'));$('#begin').addEventListener('click',startGame);$('#back-menu').addEventListener('click',()=>{$('#select').classList.add('hidden');$('#menu').classList.remove('hidden');mode='menu';});
window.addEventListener('keydown',e=>{if(pauseMenu.open)return;if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code))e.preventDefault();if(e.code==='Enter'&&document.body.classList.contains('fight-active'))e.preventDefault();if(!keys.has(e.code))pressed.add(e.code);keys.add(e.code);if(mode==='online')sendOnlineInput();});window.addEventListener('keyup',e=>{keys.delete(e.code);if(mode==='online')pressed.delete(e.code);if(mode==='online')sendOnlineInput();});window.addEventListener('blur',()=>{keys.clear();pressed.clear();pointerKeys.clear();if(mode==='online'){onlineInputSuspended=true;sendOnlineNeutral();}});window.addEventListener('focus',()=>{if(mode==='online'){onlineInputSuspended=false;lastOnlineInputSignature='';sendOnlineInput();}});document.addEventListener('visibilitychange',()=>{if(document.hidden){if(mode==='online'){onlineInputSuspended=true;sendOnlineNeutral();}}else if(mode==='online'){onlineInputSuspended=false;lastOnlineInputSignature='';sendOnlineInput();}});document.querySelectorAll('#mobile-controls button').forEach(b=>{const k=b.dataset.key;const down=e=>{e.preventDefault();pointerKeys.add(k);keys.add(k);pressed.add(k);if(mode==='online')sendOnlineInput();};const up=e=>{e.preventDefault();pointerKeys.delete(k);keys.delete(k);if(mode==='online')pressed.delete(k);if(mode==='online')sendOnlineInput();};b.addEventListener('pointerdown',e=>{down(e);});b.addEventListener('pointerup',up);b.addEventListener('pointercancel',up);b.addEventListener('pointerleave',up);});
setInterval(sendOnlineInput,50);setInterval(()=>{if(online?.readyState===WebSocket.OPEN)online.send('__ping');},30000);
function interpolatedOnlineView(now){const current=onlineState?.view;if(!current)return null;const previous=previousOnlineView;if(!previous?.fighters?.length||current.fighters.some(f=>f.frozen))return current;const alpha=Math.max(0,Math.min(1,(now-onlineSnapshotAt)/50));const fighters=current.fighters.map(f=>{const p=previous.fighters.find(x=>x.id===f.id);return p?{...f,x:p.x+(f.x-p.x)*alpha,z:p.z+(f.z-p.z)*alpha,y:Math.max(0,(p.y??0)+((f.y??0)-(p.y??0))*alpha)}:f;});const elapsed=Math.max(0,Math.min(.05,(now-onlineSnapshotAt)/1000));const projectiles=(current.projectiles??[]).map(p=>({...p,x:p.x+p.vx*elapsed,z:p.z+p.vz*elapsed}));return {...current,fighters,projectiles};}
// Keep the existing HUD slots. Replacing identical text every frame causes
// layout work between combat ticks, especially while a hit is frozen.
function setLabel(node,text){
  if(node.textContent!==text)node.textContent=text;
}
const moveRows = [
  ['1', 'Jab'],
  ['2', 'Right punch'],
  ['3', 'Left kick'],
  ['4', 'Right kick · launch'],
  ['1+3', 'Basic throw 1 · break 1'],
  ['2+4', 'Basic throw 2 · break 2'],
  ['d+1', 'Low punch'],
  ['d+3', 'Long low kick'],
  ['d+4', 'Low kick'],
  ['WS1', 'Rising punch'],
  ['WS2', 'Rising launcher'],
  ['WS3', 'Rising kick'],
  ['WS4', 'Fast rising kick'],
  ['f,f,f+2', 'Running punch'],
  ['f,f,f+3', 'Running kick'],
  ['f,f,f+4', 'Running heavy kick'],
  ['SSL + 1–4', 'Sidestep left attack'],
  ['SSR + 1–4', 'Sidestep right attack'],
  ['1 → 2/3/4', 'On hit · string'],
  ['Guard', 'On block · cancel'],
  ['f,f,f', 'Run forward'],
  ['d + guard', 'Block low'],
];
const list = $('#move-list');
list.innerHTML =
  '<button id="toggle-list" aria-expanded="false">MOVES · M</button><strong id="current-move"></strong>' +
  '<div class="commands">' +
  moveRows.map(([key, label]) => '<div><kbd>' + key + '</kbd>' + label + '</div>').join('') +
  '</div>';
function expandList(open) {
  $('#controls').classList.toggle('expanded', open);
  $('#toggle-list').setAttribute('aria-expanded', String(open));
  $('#toggle-list').textContent = open ? 'CLOSE MOVES · M' : 'MOVES · M';
}
$('#toggle-list').onclick = () => expandList(!$('#controls').classList.contains('expanded'));
window.addEventListener('keydown', (e) => {
  if (!pauseMenu.open && e.code === 'KeyM' && !e.repeat && document.body.classList.contains('fight-active'))
    $('#toggle-list').click();
});
function updateHud(fighters) {
  if (!fighters?.length) return;
  const a = fighters[0],
    b = fighters[1];
  const player = mode === 'online' && b.id === onlineId ? b : a;
  const current = player.grabbed
    ? 'BREAK · ' + player.grabbed.slice(-1)
    : player.move?.name ||
      (player.run
        ? 'Running'
        : player.step
          ? 'Sidestep'
          : player.crouch
            ? 'Crouch'
            : player.rise
              ? 'While rising'
              : byId(player.element).name);
  setLabel($('#current-move'), current);
  for (const [i, f] of [a, b].entries()) {
    const el = byId(f.element);
    const hud = $('#hud' + (i + 1));
    hud.style.setProperty('--c', el.hex);
    const sigil = $('#sigil' + (i + 1));
    if (sigil && sigil.dataset.element !== el.id) {
      sigil.innerHTML = '<img alt="" src="/assets/portraits/' + el.id + '.webp">';
      sigil.dataset.element = el.id;
    }
    setLabel($('#name' + (i + 1)), el.name);
    setLabel($('#sub' + (i + 1)), f.blockstun ? 'BLOCK' : f.combo > 1 ? f.combo + ' HIT COMBO' : el.title);
    $('#hp' + (i + 1)).style.width = Math.max(0, Math.min(100, f.hp)) + '%';
    $('#en' + (i + 1)).style.width = Math.max(0, Math.min(100, f.energy || 0)) + '%';
    hud.classList.toggle('won', f.id === (mode === 'online' ? onlineState?.view?.winner : local?.winner));
    hud.classList.toggle('low', (f.hp ?? 100) <= 30);
    hud.classList.toggle('guarding', Boolean(f.guard));
    hud.classList.toggle('charged', (f.energy || 0) >= 100);
  }
  const ticks = onlineState?.view?.tick ?? local?.tick ?? 0;
  const remaining = Math.max(0, 99 - Math.floor(ticks / 20));
  const timer = $('#timer');
  setLabel(timer, String(remaining).padStart(2, '0'));
  timer.classList.toggle('low', remaining <= 15);
  setLabel($('#round'), local?.over || onlineState?.view?.phase === 'over' ? 'MATCH OVER' : 'ROUND 01');
}
const physicsToggle = $('#physics'),
  physicsStatus = $('#physics-status');
let solver = null,
  physical = null,
  previousTick = -1;
try {
  physicsToggle.checked = localStorage.getItem('ec.physics') !== 'off';
} catch {}
function physicsFailed(error) {
  console.warn('Jolt unavailable. Using match colliders.', error);
  solver = physical = null;
  physicsToggle.checked = false;
  physicsStatus.textContent = 'Simple colliders · Jolt unavailable';
}
async function configurePhysics() {
  previousTick = -1;
  physical = null;
  if (!physicsToggle.checked) {
    physicsStatus.textContent = 'Simple colliders';
    return;
  }
  physicsStatus.textContent = 'Loading…';
  try {
    solver = await loadStagePhysics();
    if (physicsToggle.checked) physicsStatus.textContent = 'Active · 60 Hz';
  } catch (error) {
    physicsFailed(error);
  }
}
physicsToggle.onchange = () => {
  try {
    localStorage.setItem('ec.physics', physicsToggle.checked ? 'on' : 'off');
  } catch {}
  configurePhysics();
};
configurePhysics();
function stepStage(view) {
  if (!physicsToggle.checked || !solver || view.phase !== 'fight' || view.paused || document.hidden) return;
  try {
    if (previousTick < 0 || view.tick < previousTick) solver.reset();
    previousTick = view.tick;
    physical = solver.step(view.fighters);
  } catch (error) {
    physicsFailed(error);
  }
}
function drawMatch(view, now, dt) {
  const base = physical
    ? view.fighters.map((f, i) => ({ ...f, x: physical.fighters[i].x, z: physical.fighters[i].z }))
    : colliders(view.fighters);
  const fighters = base.map((f, i) => ({ ...f, variant: variants[i] ? 1 : 0 }));
  renderScene(now / 1000, fighters, view.projectiles, view.effects, dt, physical?.props);
}
document.addEventListener('visibilitychange', () => {
  last = performance.now();
  accumulator = 0;
});
function animate(now) {
  const dt = Math.min(0.05, (now - last) / 1000 || 0);
  last = now;
  frame++;
  if (
    document.hidden || pauseMenu.open ||
    !$('#menu').classList.contains('hidden') ||
    !$('#select').classList.contains('hidden') ||
    !$('#stats').classList.contains('hidden')
  ) {
    if (!document.hidden) {
      physical = null;
      previousTick = -1;
    }
    requestAnimationFrame(animate);
    return;
  }
  if (mode === 'online' && !onlineInputSuspended) sendOnlineInput();
  if (mode === 'local' || mode === 'training' || mode === 'tutorial' || mode === 'arcade') {
    accumulator += dt;
    while (accumulator >= 1 / 60) {
      localStep();
      if (local) stepStage(local);
      accumulator -= 1 / 60;
    }
    if (local) {
      feedback(local);
      drawMatch(local, now, dt);
      updateHud(local.fighters);
    }
  } else if (mode === 'online' && onlineState?.view) {
    accumulator += dt;
    const v = interpolatedOnlineView(performance.now()) ?? onlineState.view;
    feedback(v);
    while (accumulator >= 1 / 60) {
      stepStage(v);
      accumulator -= 1 / 60;
    }
    drawMatch(v, now, dt);
    updateHud(onlineState.view.fighters);
  } else {
    accumulator = 0;
    const preview = [
      { element: ELEMENTS[selected[0]].id, variant: variants[0] ? 1 : 0, x: -3.4, z: 0, hp: 100, energy: 0 },
      { element: ELEMENTS[selected[1]].id, variant: variants[1] ? 1 : 0, x: 3.4, z: 0, hp: 100, energy: 0 },
    ];
    renderScene(now / 1000, preview, [], [], dt);
  }
  if (shake > 0 && !reducedMotion) {
    cameraYaw = Math.sin(now * 0.08) * shake * shake * 4;
    shake = Math.max(0, shake - dt);
  } else cameraYaw = 0;
  if (!local || mode === 'online') pressed.clear();
  if (debugMode) {
    fpsFrames++;
    if (now - fpsTime > 500) {
      $('#debug').textContent =
        `${Math.round((fpsFrames * 1000) / (now - fpsTime))} FPS · ${drawCalls} BATCHES · ${canvas.width}×${canvas.height}`;
      fpsFrames = 0;
      fpsTime = now;
    }
  }
  requestAnimationFrame(animate);
}
requestAnimationFrame(animate);

// The orbit is drawn once at twice display resolution.
const orbit=$('.orbit canvas').getContext('2d');
orbit.translate(600,600);
let seed=7;
const roll=()=> (seed=seed*16807%2147483647)/2147483647;
for(const radius of [481,492,497,517]){
  orbit.beginPath(); orbit.arc(0,0,radius,0,2*Math.PI);
  orbit.strokeStyle=radius===492?'#ffe297':'#fee6ac69';
  orbit.lineWidth=radius===492?2:1; orbit.stroke();
}
for(let i=0;i<2200;i++){
  const t=roll()*Math.PI*2, r=492+(roll()-.5)*(roll()**3*159+16);
  const x=r*Math.cos(t),y=r*Math.sin(t),s=roll()**4*3+.6;
  orbit.fillStyle='rgba(255,231,168,'+(.18+roll()*.82)+')';
  orbit.beginPath();orbit.arc(x,y,s,0,Math.PI*2);orbit.fill();
  if(i%31===0){
    orbit.save(); orbit.translate(x,y);
    orbit.shadowColor='#ffc956';orbit.shadowBlur=12;orbit.fillStyle='#fffddf';
    orbit.beginPath();
    for(let j=0;j<8;j++){const d=j%2?3:roll()*15+7;orbit.lineTo(0,d);orbit.rotate(Math.PI/4)}
    orbit.fill();orbit.restore();
  }
}
const menu=$('#menu');
function wakeMenu(){
  menu.classList.add('started');
  $('#local-mode').focus();
}
menu.addEventListener('click',event=>{
  if(!event.target.closest('nav,dialog,.room-row'))wakeMenu();
});
window.addEventListener('keydown',event=>{
  if(menu.classList.contains('hidden')||$('#preferences').open||event.target.matches('input'))return;
  if(!menu.classList.contains('started')&&!event.target.closest('nav')){
    event.preventDefault();wakeMenu();return;
  }
  if(event.code==='Escape')$('#room-row').classList.add('hidden');
  const items=[...menu.querySelectorAll('nav button')];
  const d={ArrowRight:1,ArrowDown:1,ArrowLeft:-1,ArrowUp:-1}[event.code];
  if(d){event.preventDefault();items[(items.indexOf(document.activeElement)+d+items.length)%items.length].focus()}
});
$('#settings-mode').onclick=()=>$('#preferences').showModal();
$('#roster-mode').onclick=()=>openSelect('roster');
$('#motion').checked=reducedMotion;
$('#motion').onchange=e=>{reducedMotion=e.target.checked};
$('#online-mode').addEventListener('click',()=>{if(!$('#room-row').classList.contains('hidden'))$('#room-code').focus()});

const pauseMenu = $('#pause-menu');
const requestedQuality = new URLSearchParams(location.search).get('quality');
let qualityPending = false;
let qualityChoice = /^(auto|[0-5])$/.test(requestedQuality) ? requestedQuality : settings.quality;
$('#mix-quality').value = qualityChoice;
$('#mix-quality').onchange = event => {
  qualityChoice = event.target.value;
  saveSetting('quality',qualityChoice);
  qualityPending=true;
};
for (const key of ['master','music','effects']) {
  const slider = $('#mix-'+key);
  slider.value = Math.round(settings[key]*100);
  slider.oninput = () => saveSetting(key,Number(slider.value)/100);
}
function setMuted(muted) {
  saveSetting('muted',muted);
  $('#mix-muted').checked=muted;
  $('#sound').checked=!muted;
}
$('#mix-muted').checked=settings.muted;
$('#sound').checked=!settings.muted;
$('#mix-muted').onchange=e=>setMuted(e.target.checked);
$('#sound').onchange=e=>setMuted(!e.target.checked);
function togglePause() {
  if (pauseMenu.open) {pauseMenu.close();return;}
  if (!document.body.classList.contains('fight-active')) return;
  keys.clear(); pressed.clear(); pointerKeys.clear();
  if (mode==='online') sendOnlineNeutral();
  if (mode==='tutorial') renderChecklist();
  const currentTier=document.querySelector('[data-quality]')?.dataset.quality;
  $('#mix-quality').options[0].textContent=currentTier && qualityChoice==='auto' ? 'Automatic ('+currentTier+')' : 'Automatic';
  $('#pause-online').hidden=mode!=='online';
  $('#pause-title').textContent=mode==='online'?'Match settings':'Paused';
  ambience(false);
  pauseMenu.showModal();
}
$('#pause-open').onclick=togglePause;
$('#resume-match').onclick=()=>pauseMenu.close();
pauseMenu.addEventListener('close',()=>{
  arenaRenderer?.resetFrameClock();
  if (qualityPending) {arenaRenderer?.setQuality(qualityChoice);qualityPending=false;}
  last=performance.now(); accumulator=0;
  if ((mode==='online'?onlineState?.view:local)?.phase==='fight') ambience(true);
});
window.addEventListener('keydown',e=>{
  if (!['Escape','KeyP'].includes(e.code) || !document.body.classList.contains('fight-active')) return;
  e.preventDefault(); e.stopImmediatePropagation();
  if (!e.repeat) togglePause();
},true);
async function enableAudio() {
  try {if (!await unlock()) return;} catch {return;}
  window.removeEventListener('click',enableAudio,true);
  window.removeEventListener('keydown',enableAudio,true);
}
window.addEventListener('click',enableAudio,true);
window.addEventListener('keydown',enableAudio,true);

// The lesson cursor is independent of earned checks. Skips and revisits never
// award completion. Only this client-side practice session uses staged starts.
const tutorialKey='ec:tutorial:v1';
let cursor=0, earned=new Set(), attempt, transition=0, promptText='';
function saveTutorial(next=cursor) {
  try {localStorage.setItem(tutorialKey,JSON.stringify({cursor:next,earned:[...earned]}));} catch {}
}
function startTutorial() {
  cursor=0; earned=new Set();
  try {
    const data=JSON.parse(localStorage.getItem(tutorialKey));
    if (Array.isArray(data?.earned)) earned=new Set(data.earned.filter(id=>lessons.some(l=>l[0]===id)));
    if (Number.isInteger(data?.cursor)) cursor=Math.max(0,Math.min(lessons.length,data.cursor));
  } catch {}
  $('#tutorial-guide').hidden=false;
  $('#lesson-checklist').hidden=false;
  $('#lesson-pause-exit').hidden=false;
  loadLesson(cursor);
}
function hideTutorial() {
  $('#tutorial-guide').hidden=true;
  $('#lesson-checklist').hidden=true;
  $('#lesson-checklist').open=false;
  $('#lesson-pause-exit').hidden=true;
}
function showLessonPrompt(text) {
  if (promptText!==text) {promptText=text;$('#lesson-prompt').textContent=text;}
}
function loadLesson(index) {
  cursor=index;transition=0;attempt=lessonAttempt();
  keys.clear();pressed.clear();pointerKeys.clear();
  const lesson=lessons[cursor];
  $('#lesson-skip').hidden=!lesson;
  $('#lesson-count').textContent=lesson?'Step '+(cursor+1)+' of '+lessons.length:earned.size+' of '+lessons.length+' completed';
  $('#lesson-name').textContent=lesson?lesson[1]:'Practice finished';
  showLessonPrompt(lesson?lesson[2]:'Open the pause checklist to practise any step again.');
  if (lesson) resetDrill();
  saveTutorial();
}
function resetDrill() {
  attempt=lessonAttempt();
  local=practiceState();
  const [player,dummy]=local.fighters;
  player.x=-.90;dummy.x=.90;
  if (lessons[cursor][0]==='ultimate') player.energy=100;
  if (lessons[cursor][0]==='skill') player.energy=18;
  previousTick=-1;physical=null;lastImpact=-1;
  resetFightSound();soundFrame(local,true);
}
function tutorialDummy() {
  const id=lessons[cursor][0];
  if (id==='break' && attempt.frame===70) return {attack:true,kick:true};
  return {guard:id==='low1'};
}
function advanceLesson() {
  if (!lessons[cursor]) return true;
  if (transition && --transition===0) {loadLesson(cursor+1);return true;}
  return false;
}
function observeLesson(input,before) {
  const [player,dummy]=local.fighters;
  const [id,,prompt]=lessons[cursor];
  if (transition) return;
  if (checkLesson(id,attempt,input,before,player)) {
    earned.add(id);saveTutorial(cursor+1);transition=32;
    showLessonPrompt('Completed');return;
  }
  if (id==='break') showLessonPrompt(player.grabbed?'Grabbed! Tap 1 now.':prompt);
  if (id==='combo') showLessonPrompt(player.move?.key==='light' && player.move.contact==='hit'?'Jab landed! Tap 2 now.':prompt);
  // Reset failed attempts in striking range, including a missed break or cancel.
  const retryAttack=cursor>=6 && !player.move && before.move && !player.grabbed;
  if (retryAttack || (id==='break' && attempt.frame>=145) || local.phase==='over') {
    resetDrill();showLessonPrompt(prompt);
  }
}
function renderChecklist() {
  const list=$('#lesson-links');
  list.replaceChildren();
  lessons.forEach(([id,title],index)=>{
    const item=document.createElement('li'),button=document.createElement('button');
    button.textContent=(earned.has(id)?'\u2713 ':'\u25cb ')+title;
    button.setAttribute('aria-label',title+(earned.has(id)?', completed':', incomplete')+'. Practise step '+(index+1));
    if (index===cursor) button.setAttribute('aria-current','step');
    button.onclick=()=>{loadLesson(index);pauseMenu.close();};
    item.append(button);list.append(item);
  });
}
$('#tutorial-mode').onclick=()=>openSelect('tutorial');
$('#lesson-skip').onclick=()=>{if (cursor<lessons.length) loadLesson(cursor+1);};
$('#lesson-exit').onclick=()=>$('#return-menu').click();
$('#lesson-pause-exit').onclick=()=>{pauseMenu.close();$('#return-menu').click();};

// ---------- Saved record ----------
function openStats(){
  $('#menu').classList.add('hidden');
  $('#select').classList.add('hidden');
  $('#stats').classList.remove('hidden');
  renderStats();
}
function renderStats(){
  const p=profile, used=mostUsed(p), rate=p.matches?Math.round(p.wins*100/p.matches):0;
  $('#stats-grid').innerHTML=[['MATCHES',p.matches],['WINS',p.wins],['LOSSES',p.losses],['WIN RATE',rate+'%'],['BEST STREAK',p.bestStreak],['MOST USED',used?byId(used).name:'—']]
    .map(([k,v])=>'<div><span>'+k+'</span><strong>'+v+'</strong></div>').join('');
  $('#stats-fighters').innerHTML=ELEMENTS.map((e,i)=>{
    const wins=p.winsByFighter?.[e.id]??0;
    const unlock=hasVariant(p,e.id)?VARIANTS[e.id].name+' VARIANT':'VARIANT LOCKED';
    return '<div class="stats-row" style="--c:'+e.hex+'"><b>'+e.name+'</b><span>'+wins+' WINS</span><span>'+unlock+'</span></div>';
  }).join('');
}
$('#stats-mode').onclick=openStats;
$('#stats-back').onclick=()=>{$('#stats').classList.add('hidden');$('#menu').classList.remove('hidden');};
window.addEventListener('keydown',e=>{
  if(e.code!=='KeyV'||e.repeat||pauseMenu.open)return;
  if($('#select').classList.contains('hidden'))return;
  e.preventDefault();toggleVariant();
});

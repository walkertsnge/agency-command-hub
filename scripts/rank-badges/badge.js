/*
 * The rank badges, drawn in three.js: a shield with curved metal feathers, a cut gem and three level stones. Each of
 * the ten tiers has its own metal, shield outline, gem cut and colour; LEVEL says how much of it each level shows.
 * Only render.cjs uses this file. The shapes are our own designs.
 */
import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
const D=Math.PI/180;
// metal, trim, field, gem, glow, roughness
export const TIERS=[
 {n:"Bronze",m:"#8a5231",t:"#b87a4a",f:"#24140b",g:"#b5713c",l:"#ff9a4a",r:.5,fe:3,L:1.75,o:0,gem:0},
 {n:"Silver",m:"#9ba3ab",t:"#dfe6ec",f:"#141a20",g:"#b9d4ea",l:"#9fd0ff",r:.36,fe:4,L:2.05,o:1,gem:1},
 {n:"Gold",m:"#c98a22",t:"#ffd777",f:"#2a1904",g:"#ffc02e",l:"#ffb52e",r:.3,fe:5,L:2.25,o:2,gem:2},
 {n:"Platinum",m:"#8fb3b3",t:"#e3fbf6",f:"#08201f",g:"#35e0cb",l:"#3cf0da",r:.26,fe:5,L:2.4,o:3,gem:3},
 {n:"Diamond",m:"#7f93ad",t:"#e8f3ff",f:"#071630",g:"#2f9bff",l:"#49a8ff",r:.22,fe:6,L:2.5,o:1,gem:4},
 {n:"Champion",m:"#5a5076",t:"#d9c8ff",f:"#140a33",g:"#8a45ff",l:"#9d5cff",r:.26,fe:6,L:2.6,o:4,gem:5},
 {n:"Master",m:"#4a3436",t:"#e0a25a",f:"#2b0509",g:"#ff2438",l:"#ff3a4a",r:.3,fe:7,L:2.65,o:2,gem:6},
 {n:"Grand Master",m:"#b98a2c",t:"#ffe9a6",f:"#02251a",g:"#12d67c",l:"#2bf09a",r:.24,fe:7,L:2.75,o:3,gem:7},
 {n:"Legend",m:"#35302f",t:"#b4522a",f:"#2c0b02",g:"#ff6a10",l:"#ff6a1a",r:.34,fe:8,L:2.8,o:4,gem:8},
 {n:"The Chosen Ones",m:"#efe3c6",t:"#ffd98a",f:"#3a2a10",g:"#fff4d8",l:"#ffe7b0",r:.16,fe:9,L:2.85,o:5,gem:9}];
const half=[
 [[0,1.45],[1.1,1.15],[1.15,-.1],[.75,-1.05],[0,-1.75]],
 [[0,1.7],[.55,1.3],[1.2,1.25],[1.1,-.2],[.65,-1.2],[0,-2]],
 [[0,1.55],[.45,1.2],[1.2,1.5],[1.05,.2],[1.2,-.4],[.55,-1.35],[0,-2.15]],
 [[0,1.85],[.75,1.25],[1.3,.45],[1.1,-.6],[.45,-1.45],[0,-2.2]],
 [[0,1.5],[.5,1.6],[1.3,1.2],[1.1,.3],[1.25,-.5],[.55,-1.5],[0,-2.35]],
 [[0,1.95],[.6,1.4],[1.35,1.25],[1.15,.35],[1.3,-.5],[.6,-1.5],[0,-2.45]]];
const outline=o=>{const h=half[o];return[...h,...h.slice(1,-1).reverse().map(([x,y])=>[-x,y])]};
function geo(pos){const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(pos,3));const uv=[];for(let i=0;i<pos.length;i+=3)uv.push(pos[i]*.28+pos[i+2]*.2,pos[i+1]*.28);g.setAttribute("uv",new T.Float32BufferAttribute(uv,2));g.computeVertexNormals();return g}
const quad=(a,b,c,d)=>[...a,...b,...c,...a,...c,...d];
/** Closed chiselled frame: profile is a list of [scale, z] from outside to inside. */
function frame(pts,prof,cy=-.2){const out=[];const at=(p,[k,z])=>[p[0]*k,(p[1]-cy)*k+cy,z];for(let i=0;i<pts.length;i++){const a=pts[i],b=pts[(i+1)%pts.length];for(let j=0;j<prof.length-1;j++)out.push(...quad(at(a,prof[j]),at(a,prof[j+1]),at(b,prof[j+1]),at(b,prof[j])))}return geo(out)}
/** A curved blade with a raised spine: feathers, horns, rays. */
function blade({x,y,ang,len,w,curve=0,h=.16,z=0,root=.6}){const S=22,c=[];let px=x,py=y;for(let i=0;i<=S;i++){const s=i/S,a=(ang+curve*s)*D;const W=w*(s<.3?root+(1-root)*Math.sin(s/.3*Math.PI/2):Math.pow(1-(s-.3)/.7,.75));c.push([px,py,-Math.sin(a)*W,Math.cos(a)*W,h*(.35+.65*Math.min(1,W/w)),s]);px+=Math.cos(a)*len/S;py+=Math.sin(a)*len/S}
 const prof=[[1,0],[.8,.6],[.12,1],[0,.82],[-.12,1],[-.8,.6],[-1,0]];const strips=[];
 for(let j=0;j<prof.length-1;j++){const v=[],ix=[],uv=[];c.forEach(([X,Y,nx,ny,H])=>{for(const p of[prof[j],prof[j+1]]){v.push(X+nx*p[0],Y+ny*p[0],z+H*p[1]);uv.push((X+nx*p[0])*.28,(Y+ny*p[0])*.28)}});for(let i=0;i<S;i++){const a=i*2;ix.push(a,a+1,a+3,a,a+3,a+2)}
  const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(v,3));g.setAttribute("uv",new T.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeVertexNormals();strips.push(g.toNonIndexed())}
 return mergeGeometries(strips)}
function cut(pts,z,h,cx=0,cy=0){const o=[],at=(p,k,zz)=>[cx+p[0]*k,cy+p[1]*k,zz],n=pts.length,mid=i=>{const a=pts[i],b=pts[(i+1)%n];return[(a[0]+b[0])/2,(a[1]+b[1])/2]};
 for(let i=0;i<n;i++){const a=at(pts[i],1,z),b=at(pts[(i+1)%n],1,z),m=at(mid(i),.78,z+h*.62),pm=at(mid((i+n-1)%n),.78,z+h*.62),ta=at(pts[i],.5,z+h),tb=at(pts[(i+1)%n],.5,z+h);
  o.push(...a,...m,...b,...a,...ta,...m,...m,...ta,...tb,...m,...tb,...b,...ta,...[cx,cy,z+h*1.08],...tb)}return geo(o)}
const ngon=(n,r,sy=1,rot=0)=>[...Array(n)].map((_,i)=>{const a=(rot-i*360/n)*D;return[Math.sin(-a)*-r*-1,Math.cos(a)*r*sy]});
const star=(n,R,r,sy=1)=>[...Array(n*2)].map((_,i)=>{const a=i*180/n*D,q=i%2?r:R;return[Math.sin(a)*q,Math.cos(a)*q*sy]});
const GEMS=[star(5,.72,.34),ngon(8,.62,1.15,22.5),[[0,.95],[.5,.35],[.5,-.25],[0,-.95],[-.5,-.25],[-.5,.35]],ngon(6,.7,1.2),[[0,1],[.62,.35],[.4,-.45],[0,-1],[-.4,-.45],[-.62,.35]],
 [[0,.45],[.32,.85],[.75,.6],[.6,-.15],[0,-1],[-.6,-.15],[-.75,.6],[-.32,.85]],star(4,1.05,.46,1.05),[[0,1.05],[.45,.75],[.72,.1],[.45,-.6],[0,-1.05],[-.45,-.6],[-.72,.1],[-.45,.75]],star(6,1.02,.56,1.08),star(8,1.12,.62,1.1)];
let noise;function grunge(){if(noise)return noise;const c=document.createElement("canvas");c.width=c.height=512;const x=c.getContext("2d");x.fillStyle="#808080";x.fillRect(0,0,512,512);let s=7;const R=()=>(s=(s*16807)%2147483647)/2147483647;
 for(let i=0;i<900;i++){const r=4+R()*34,X=R()*512,Y=R()*512,v=R()>.5?255:0;for(const dx of[-512,0,512])for(const dy of[-512,0,512]){if(X+dx<-40||X+dx>552||Y+dy<-40||Y+dy>552)continue;const g=x.createRadialGradient(X+dx,Y+dy,0,X+dx,Y+dy,r);g.addColorStop(0,`rgba(${v},${v},${v},.13)`);g.addColorStop(1,`rgba(${v},${v},${v},0)`);x.fillStyle=g;x.fillRect(0,0,512,512)}}
 for(let i=0;i<260;i++){x.strokeStyle=`rgba(${R()>.5?"255,255,255":"0,0,0"},${.1+R()*.22})`;x.lineWidth=.5+R();const X=R()*512,Y=R()*512,a=R()*6.3,l=6+R()*40;x.beginPath();x.moveTo(X,Y);x.lineTo(X+Math.cos(a)*l,Y+Math.sin(a)*l);x.stroke()}
 noise=new T.CanvasTexture(c);noise.wrapS=noise.wrapT=T.RepeatWrapping;noise.anisotropy=8;return noise}
let glowT;function glow(color,s,o,z,y=0){if(!glowT){const c=document.createElement("canvas");c.width=c.height=256;const x=c.getContext("2d"),g=x.createRadialGradient(128,128,0,128,128,128);g.addColorStop(0,"rgba(255,255,255,1)");g.addColorStop(.25,"rgba(255,255,255,.42)");g.addColorStop(.6,"rgba(255,255,255,.1)");g.addColorStop(1,"rgba(255,255,255,0)");x.fillStyle=g;x.fillRect(0,0,256,256);glowT=new T.CanvasTexture(c)}
 const p=new T.Sprite(new T.SpriteMaterial({map:glowT,color,transparent:true,opacity:o,blending:T.AdditiveBlending,depthWrite:false,depthTest:z<1}));p.scale.set(s,s,1);p.position.set(0,y,z);return p}
export function environment(r){const s=new T.Scene();{const c=document.createElement("canvas");c.width=8;c.height=256;const x=c.getContext("2d"),g=x.createLinearGradient(0,0,0,256);g.addColorStop(0,"#fff6e8");g.addColorStop(.3,"#b9b2ab");g.addColorStop(.47,"#6d6a6c");g.addColorStop(.56,"#2c2a2e");g.addColorStop(1,"#1a1516");x.fillStyle=g;x.fillRect(0,0,8,256);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;s.add(new T.Mesh(new T.SphereGeometry(30,32,32),new T.MeshBasicMaterial({map:t,side:T.BackSide})))}const b=(c,i,p,sc)=>{const m=new T.Mesh(new T.BoxGeometry(1,1,1),new T.MeshBasicMaterial({color:new T.Color(c).multiplyScalar(i)}));m.position.set(...p);m.scale.set(...sc);m.lookAt(0,0,0);s.add(m)};
 b("#fff1dc",16,[-6,8,7],[6,3,.1]);b("#cfe0ff",7,[9,3,4],[2,8,.1]);b("#ffb070",4,[-9,-3,3],[2,6,.1]);b("#ffffff",5,[0,-9,5],[8,1.2,.1]);b("#fff",5,[2,6,12],[2.4,1,.1]);return new T.PMREMGenerator(r).fromScene(s,.02).texture}
/** How much of the badge each level shows: level 1 has short wings and a dim gem, level 3 everything. */
const LEVEL={1:{wing:.66,feathers:.6,gem:.42,glow:0,rays:.55},2:{wing:.84,feathers:.8,gem:.75,glow:.5,rays:.8},3:{wing:1,feathers:1,gem:1,glow:1.15,rays:1}};
export function buildBadge(i,level){const q=TIERS[i],G=new T.Group(),n=grunge(),lv=LEVEL[level];
 const metal=(c,r=q.r,dark=1)=>new T.MeshPhysicalMaterial({color:new T.Color(c).multiplyScalar(dark),metalness:1,roughness:r,roughnessMap:n,bumpMap:n,bumpScale:i===9?.6:2.2,side:T.DoubleSide,envMapIntensity:1.25,clearcoat:i>3?.5:.15,clearcoatRoughness:.25});
 const M=metal(q.m),M2=metal(q.m,q.r+.06,.62),Tr=metal(q.t,Math.max(.12,q.r-.1)),gemM=new T.MeshPhysicalMaterial({color:new T.Color(q.g).multiplyScalar(lv.gem),metalness:i===0?1:.05,roughness:i===0?.35:.06,emissive:i===0?"#000":q.l,emissiveIntensity:(i===0?0:i===9?.16:.2)*lv.gem*lv.gem,clearcoat:1,clearcoatRoughness:.03,flatShading:true,envMapIntensity:1.8,side:T.DoubleSide});
 const add=(g,m,p=G)=>{const x=new T.Mesh(g,m);x.castShadow=x.receiveShadow=true;p.add(x);return x};
 // wings
 const W=new T.Group();const fe=Math.max(2,Math.round(q.fe*lv.feathers)),wl=q.L*lv.wing;for(let k=0;k<fe;k++){const f=k/(fe-1);add(blade({x:.55,y:.95-f*1.75,ang:30-f*62,len:wl*(1.12-.5*f)*(k===0?1.08:1),w:.36+.012*(9-fe),curve:46-f*4,h:.24,z:-.5+k*.035}),k%2?M:M2,W)}
 if(i>=3&&level>1){const c=Math.max(2,Math.round(Math.min(6,i)*lv.feathers));for(let k=0;k<c;k++){const f=k/(c-1);add(blade({x:.6,y:.85-f*1.4,ang:34-f*64,len:wl*(.74-.26*f),w:.25,curve:44,h:.2,z:-.22+k*.03}),i>=6?Tr:M,W)}}
 if(i>=5){const c=Math.max(1,(i>=8?3:i>=6?2:1)-(level===1?1:0));for(let k=0;k<c;k++)add(blade({x:.35+k*.34,y:1.25-k*.12,ang:78-k*17,len:(1.25+(i-5)*.14-k*.22)*(.5+.5*lv.wing),w:.2,curve:k%2?28:-16,h:.2,z:-.12+k*.04}),k%2?M:Tr,W)}
 if(i>=2&&level>1)for(let k=0;k<Math.min(level,i-1);k++)add(blade({x:.75-k*.16,y:-.85-k*.36,ang:-8-k*20,len:.85-k*.12,w:.15,curve:42,h:.15,z:.02}),Tr,W);
 const W2=W.clone();W2.scale.x=-1;G.add(W,W2);
 // halo ring and rays
 if(i>=7&&(level>1||i===9)){const R=i===9?2.15:1.95;const t=new T.Mesh(new T.TorusGeometry(R,.085,10,96),Tr);t.position.set(0,.1,-.75);G.add(t);const t2=new T.Mesh(new T.TorusGeometry(R-.24,.035,8,96),M);t2.position.copy(t.position);G.add(t2);
  const c=i===9?28:i===8?18:14;for(let k=0;k<c;k++){const a=k*360/c+90;const L=(i===9?(k%2?.65:1.15):.5)*lv.rays;add(blade({x:Math.cos(a*D)*(R-.05),y:.1+Math.sin(a*D)*(R-.05),ang:a,len:L,w:i===9?.085:.12,h:.1,z:-.8,root:.9}),k%2?M:Tr)}}
 // crest and point
 add(blade({x:0,y:1.1,ang:90,len:(.95+i*.085)*(level===1?.72:level===2?.9:1.08),w:.24+i*.012,h:.3,z:.1,root:.8}),Tr);add(blade({x:0,y:-1.35,ang:-90,len:1.25+i*.06,w:.3,h:.26,z:0,root:.8}),M);
 // shield
 const o=outline(q.o).map(([x,y])=>[x*.94,y*.94]);const back=new T.Shape(o.map(p=>new T.Vector2(p[0]*.9,(p[1]+.2)*.9-.2)));const field=new T.Mesh(new T.ShapeGeometry(back),new T.MeshPhysicalMaterial({color:q.f,metalness:.55,roughness:.42,bumpMap:n,bumpScale:2,clearcoat:.8,clearcoatRoughness:.2}));field.position.z=.12;field.receiveShadow=true;G.add(field);
 const fl=(g,m)=>{g.computeVertexNormals();return add(g,m)};fl(frame(o,[[1.1,-.1],[1.07,.25],[.98,.46],[.9,.44],[.84,.2]]),M);fl(frame(o,[[.86,.2],[.83,.36],[.79,.38],[.755,.14]]),Tr);
 // radial engraving on the field
 for(let k=0;k<8;k++){const a=k*45+22.5;add(blade({x:Math.cos(a*D)*.5,y:-.1+Math.sin(a*D)*.5,ang:a,len:.62,w:.05,h:.06,z:.12}),M2)}
 // gem in its setting
 const gp=GEMS[q.gem],gs=.82+i*.012,cy=.12;const set=gp.map(p=>[p[0]*gs,p[1]*gs+cy]);
 if(i>0)fl(frame(set,[[1.36,.12],[1.3,.4],[1.17,.5],[1.03,.36]],cy),Tr);
 add(cut(gp.map(p=>[p[0]*gs,p[1]*gs]),i?.34:.2,i?.42:.4,0,cy),i?gemM:Tr);
 // side studs
 if(i>=4)for(const k of[-1,1])add(cut(ngon(6,.13,1.3),.42,.18,k*1.02,.72),gemM);
 // level: three stones on the point, or a full row at the top
 for(let k=0;k<3;k++){const x=(k-1)*.34,y=-1.2-(k===1?.16:0),on=k<level,s=ngon(4,.16,1.15);fl(frame(s.map(p=>[p[0]*1.45+x*0,p[1]*1.45]),[[1,.3],[.92,.52],[.74,.5]],0),Tr).position.set(x,y,0);const lit=on?new T.MeshPhysicalMaterial({color:i?q.g:"#ffb066",emissive:q.l,emissiveIntensity:.45,roughness:.08,clearcoat:1,flatShading:true,side:T.DoubleSide}):new T.MeshPhysicalMaterial({color:"#0d0b0a",roughness:.35,metalness:.4,flatShading:true,side:T.DoubleSide});add(cut(s.map(p=>[p[0]*1.05,p[1]*1.05]),.46,.16,x,y),lit)}
 if(i===9)for(let k=0;k<6;k++){const a=(k*60+30)*D;add(cut([[0,.26],[.09,0],[0,-.26],[-.09,0]],.2,.14,Math.cos(a)*2.95,.15+Math.sin(a)*2.95),gemM)}
 // light
 const s=[.14,.22,.28,.34,.4,.45,.5,.52,.6,.62][i]*lv.glow;if(s){G.add(glow(q.l,7.5,s*.55,-1.2,.1),glow(q.l,2.3,s*.34,1.4,cy));const p=new T.PointLight(q.l,(5+i*.9)*lv.glow,6,1.8);p.position.set(0,cy,1.5);G.add(p)}
 return G}
export function makeRenderer(px){const r=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});r.setSize(px,px);r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=1.05;r.shadowMap.enabled=true;r.shadowMap.type=T.PCFShadowMap;return r}
export function render(r,env,i,lv){const s=new T.Scene();s.environment=env;const g=buildBadge(i,lv);g.position.y=-.15;s.add(g);const k=new T.DirectionalLight("#fff0da",2.6);k.position.set(-3.5,6,7);k.castShadow=true;k.shadow.mapSize.set(2048,2048);Object.assign(k.shadow.camera,{left:-4,right:4,top:4,bottom:-4});k.shadow.bias=-.0008;k.shadow.radius=3;s.add(k);const c=new T.PerspectiveCamera(22,1,.1,60);c.position.set(0,0,18.8);r.render(s,c)}

import * as THREE from "three";
import { SCENE } from "../palette";

/** 3D simplex noise (Ashima Arts / Stefan Gustavson, MIT) and a 4-octave fbm. */
const NOISE = /* glsl */ `
vec3 mod289(vec3 x){return x-floor(x*(1./289.))*289.;}
vec4 mod289(vec4 x){return x-floor(x*(1./289.))*289.;}
vec4 permute(vec4 x){return mod289(((x*34.)+1.)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1./6.,1./3.);const vec4 D=vec4(0.,.5,1.,2.);
  vec3 i=floor(v+dot(v,C.yyy));vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz);vec3 l=1.-g;vec3 i1=min(g.xyz,l.zxy);vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx;vec3 x2=x0-i2+C.yyy;vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.,i1.z,i2.z,1.))+i.y+vec4(0.,i1.y,i2.y,1.))+i.x+vec4(0.,i1.x,i2.x,1.));
  float n_=.142857142857;vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.*floor(p*ns.z*ns.z);vec4 x_=floor(j*ns.z);vec4 y_=floor(j-7.*x_);
  vec4 x=x_*ns.x+ns.yyyy;vec4 y=y_*ns.x+ns.yyyy;vec4 h=1.-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy);vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.+1.;vec4 s1=floor(b1)*2.+1.;vec4 sh=-step(h,vec4(0.));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x);vec3 p1=vec3(a0.zw,h.y);vec3 p2=vec3(a1.xy,h.z);vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
  vec4 m=max(.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.);m=m*m;
  return 42.*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}
float fbm(vec3 p){float a=.5;float s=0.;for(int i=0;i<4;i++){s+=a*snoise(p);p*=2.03;a*=.5;}return s;}
`;

/**
 * The orb (A6): layered fbm flowing over the surface, a white-hot centre, a grey edge, and an "iris": a soft
 * brighter disc that drifts toward whatever has its attention. uIntensity is the MRR brightness (0.15 dormant,
 * 0.25–1 otherwise); uBreath is the breathing envelope; uAlert tints the edge danger at 25% (never the only signal).
 */
export function createOrbMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 0 },
      uBreath: { value: 0.5 },
      uIris: { value: new THREE.Vector3(0, 0, 1) },
      uIrisSize: { value: 0.32 },
      uAlert: { value: 0 },
      uFlare: { value: 0 },
      uOpacity: { value: 1 },
      uGold: { value: new THREE.Color(SCENE.gold) },
      uAmber: { value: new THREE.Color(SCENE.amber) },
      uEmber: { value: new THREE.Color(SCENE.ember) },
      uDanger: { value: new THREE.Color(SCENE.danger) },
    },
    transparent: true,
    toneMapped: false,
    vertexShader: /* glsl */ `
      varying vec3 vObj;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        vObj = position;
        vec4 world = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - world.xyz);
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime, uIntensity, uBreath, uIrisSize, uAlert, uFlare, uOpacity;
      uniform vec3 uIris, uGold, uAmber, uEmber, uDanger;
      varying vec3 vObj;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      ${NOISE}
      void main() {
        vec3 n = normalize(vNormalW);
        float facing = clamp(dot(n, normalize(vViewDir)), 0.0, 1.0);
        float fres = pow(1.0 - facing, 2.2);
        // Two layers of noise flowing over the surface at different speeds.
        vec3 p = normalize(vObj) * 1.6;
        float flow = fbm(p + vec3(0.0, uTime * 0.07, uTime * 0.05));
        float swirl = fbm(p * 2.1 - vec3(uTime * 0.11, 0.0, uTime * 0.04) + flow);
        float plasma = clamp(0.55 + 0.45 * flow + 0.35 * swirl, 0.0, 1.0);
        // White-hot centre, grey toward the edge (the uniform names keep their old roles).
        vec3 col = mix(uEmber, uAmber, smoothstep(0.15, 0.75, facing));
        col = mix(col, uGold * 1.25, smoothstep(0.6, 1.0, facing) * plasma);
        // The iris: a soft brighter disc around the direction of attention.
        float iris = smoothstep(cos(uIrisSize), cos(uIrisSize * 0.35), dot(n, normalize(uIris)));
        col += uGold * iris * 0.9 * (0.6 + 0.4 * plasma);
        // Edge: ember rim, tinted danger when an alert is open.
        vec3 rim = mix(uEmber, uDanger, uAlert * 0.25) * fres * 1.6;
        float breath = 0.82 + 0.18 * uBreath;
        float level = uIntensity * breath * (1.0 + uFlare * 0.6);
        vec3 outCol = (col * (0.35 + 0.65 * plasma) + rim) * level * 2.2;
        gl_FragColor = vec4(outCol, uOpacity);
      }
    `,
  });
}

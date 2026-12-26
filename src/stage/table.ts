import * as THREE from 'three'
import { canvas, font, INK, tex } from './materials'

/** A packing mat printed with a real centimetre grid. 1 unit = 10 cm. */
export function makeMat() {
  const g = new THREE.Group()
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { ink: { value: new THREE.Color('#5d564a') }, fade: { value: 6.6 } },
    vertexShader: `varying vec3 vP; void main(){ vec4 w = modelMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `
      varying vec3 vP; uniform vec3 ink; uniform float fade;
      float grid(vec2 p, float w){ vec2 d=fwidth(p); vec2 a=abs(fract(p-.5)-.5)/d; float l=min(a.x,a.y); return (1.-min(l/w,1.)); }
      void main(){
        float r=length(vP.xz*vec2(.86,1.05));
        float f=1.-smoothstep(fade*.42,fade,r);
        float fine=grid(vP.xz*10.,1.)*.085*(1.-smoothstep(2.4,4.8,r));
        float ten=grid(vP.xz,1.)*.2;
        gl_FragColor=vec4(ink,max(fine,ten)*f);
        #include <colorspace_fragment>
      }`,
  })
  const grid = new THREE.Mesh(new THREE.PlaneGeometry(26, 26), mat)
  grid.rotation.x = -Math.PI / 2; grid.position.y = 0.002; grid.renderOrder = 0
  g.add(grid)
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.3, color: '#3a2a18' }))
  shadow.rotation.x = -Math.PI / 2; shadow.receiveShadow = true
  g.add(shadow)
  return g
}

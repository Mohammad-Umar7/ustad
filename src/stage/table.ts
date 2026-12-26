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

/** A soft pool of darkness where something touches the table. */
export function makeContact() {
  const t = tex(canvas(256, 256, (g) => {
    const d = g.createImageData(256, 256)
    for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
      const dx = Math.max(0, Math.abs(x - 127.5) - 84) / 43, dy = Math.max(0, Math.abs(y - 127.5) - 84) / 43
      const a = Math.pow(Math.max(0, 1 - Math.hypot(dx, dy)), 2.1)
      d.data[(y * 256 + x) * 4 + 3] = a * 255
    }
    g.putImageData(d, 0, 0)
  }))
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: t, color: '#2a1d10', transparent: true, opacity: 0.4, depthWrite: false }))
  m.rotation.x = -Math.PI / 2; m.position.y = 0.004; m.renderOrder = 1
  return m
}

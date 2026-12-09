"use client";

import { animate } from "animejs";
import { useEffect, useRef } from "react";
import * as THREE from "three";

/** WebGL wire surface. `terrain` = drifting ridge field (auth),
 *  `surface` = implied-volatility smile / term-structure surface (market). */
export default function Scene({
  variant = "terrain",
  className,
}: {
  variant?: "terrain" | "surface";
  className?: string;
}) {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
    } catch {
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    el.appendChild(renderer.domElement);
    renderer.domElement.style.cssText = "width:100%;height:100%;display:block";

    const css = getComputedStyle(document.documentElement);
    const col = (v: string, f: string) => new THREE.Color((css.getPropertyValue(v) || f).trim());
    const uniforms = {
      uTime: { value: 0 },
      uIntro: { value: 0 },
      uMode: { value: variant === "terrain" ? 0 : 1 },
      uMouse: { value: new THREE.Vector2(0, 0) },
      uA: { value: col("--faint", "#5a5850") },
      uB: { value: col("--ember", "#ff5a1f") },
    };

    const N = variant === "terrain" ? 72 : 44;
    const W = 8;
    const pos: number[] = [];
    for (let i = 0; i <= N; i++)
      for (let j = 0; j <= N; j++) pos.push((i / N - 0.5) * W, 0, (j / N - 0.5) * W);
    const idx: number[] = [];
    const at = (i: number, j: number) => i * (N + 1) + j;
    for (let i = 0; i <= N; i++)
      for (let j = 0; j <= N; j++) {
        if (i < N) idx.push(at(i, j), at(i + 1, j));
        if (j < N) idx.push(at(i, j), at(i, j + 1));
      }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);

    const mat = new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        uniform float uTime; uniform float uIntro; uniform float uMode; uniform vec2 uMouse;
        varying float vH; varying float vA;
        void main(){
          vec3 p = position;
          float h;
          if (uMode < 0.5) {
            h = sin(p.x*1.15 + uTime*0.32)*0.42 + sin(p.z*0.95 - uTime*0.24)*0.36
              + sin((p.x+p.z)*1.9 + uTime*0.45)*0.13 + sin(p.x*3.1 - p.z*2.3 + uTime*0.6)*0.045;
            float d = distance(p.xz, uMouse*3.0);
            h += exp(-d*d*0.9)*0.38;
          } else {
            float k = p.x/4.0; float t = (p.z+4.0)/8.0;
            h = 0.15 + 1.35*k*k*(1.15 - 0.55*t) + 0.55*(1.0-t)*(1.0-t) - 0.22*k;
            h += 0.035*sin(uTime*0.9 + p.x*2.2 + p.z*1.3);
            h -= 0.55;
          }
          float edge = 1.0 - smoothstep(2.6, 4.0, max(abs(p.x), abs(p.z)));
          float reveal = smoothstep(-4.0, 4.0, p.z + (uIntro*9.0 - 5.0)) ;
          p.y = h * uIntro;
          vH = h;
          vA = edge * (0.18 + 0.82*reveal) * (0.35 + 0.65*uIntro);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uA; uniform vec3 uB;
        varying float vH; varying float vA;
        void main(){
          float m = smoothstep(-0.2, 0.85, vH);
          gl_FragColor = vec4(mix(uA, uB, m*m), vA * (0.55 + 0.45*m));
        }`,
    });
    const mesh = new THREE.LineSegments(geo, mat);
    const group = new THREE.Group();
    group.add(mesh);
    const scene = new THREE.Scene();
    scene.add(group);
    const camera = new THREE.PerspectiveCamera(variant === "terrain" ? 38 : 34, 1, 0.1, 60);
    camera.position.set(0, variant === "terrain" ? 2.5 : 3.1, variant === "terrain" ? 6.6 : 7.6);
    camera.lookAt(0, -0.2, 0);

    const size = () => {
      const w = el.clientWidth || 1;
      const h = el.clientHeight || 1;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    size();
    const ro = new ResizeObserver(size);
    ro.observe(el);

    const target = new THREE.Vector2();
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      target.set(((e.clientX - r.left) / r.width - 0.5) * 2, ((e.clientY - r.top) / r.height - 0.5) * 2);
    };
    window.addEventListener("pointermove", onMove);

    const intro = animate(uniforms.uIntro, { value: [0, 1], duration: 2600, ease: "outExpo" });

    let raf = 0;
    let visible = true;
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    io.observe(el);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t0 = performance.now();
    const frame = () => {
      raf = requestAnimationFrame(frame);
      if (!visible || document.hidden) return;
      uniforms.uTime.value = still ? 4 : (performance.now() - t0) / 1000;
      uniforms.uMouse.value.lerp(new THREE.Vector2(target.x, -target.y * 0.6), 0.05);
      group.rotation.y = Math.sin(uniforms.uTime.value * 0.08) * 0.22 + target.x * 0.12;
      camera.position.x += (target.x * 0.5 - camera.position.x) * 0.03;
      camera.lookAt(0, -0.2, 0);
      renderer.render(scene, camera);
    };
    frame();

    return () => {
      cancelAnimationFrame(raf);
      intro.cancel();
      ro.disconnect();
      io.disconnect();
      window.removeEventListener("pointermove", onMove);
      geo.dispose();
      mat.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [variant]);

  return <div ref={host} className={className} aria-hidden="true" />;
}

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { cn } from '@/lib/utils';

interface HeroSceneProps {
  readonly className?: string;
  readonly layerLabels: readonly string[];
}

const PALETTE = {
  raw: new THREE.Color('#f59e0b'),
  hashed: new THREE.Color('#38bdf8'),
  verified: new THREE.Color('#10b981'),
  line: new THREE.Color('#9fb4c8'),
};

const PARTICLE_VERTEX = /* glsl */ `
  attribute vec4 aSeed;
  uniform float uTime;
  uniform float uScroll;
  uniform float uPixelRatio;
  uniform vec3 uRaw;
  uniform vec3 uHashed;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    float speed = 0.045 + aSeed.w * 0.05;
    float t = fract(uTime * speed + aSeed.x * 0.1591 + aSeed.w * 7.31);
    float e = pow(t, 1.75);
    float angle = aSeed.x + e * (2.2 + aSeed.w * 1.6);
    float radius = mix(aSeed.y, 0.18, e);
    float layerY = (floor(aSeed.w * 7.0) - 3.0) * (0.24 + uScroll * 0.28);
    float y = mix(aSeed.z, layerY, smoothstep(0.0, 0.85, e));
    vec3 pos = vec3(cos(angle) * radius, y, sin(angle) * radius);

    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mv;
    float size = mix(2.6, 1.3, e) * (0.6 + aSeed.w * 0.8);
    gl_PointSize = size * uPixelRatio * (24.0 / -mv.z);

    vColor = mix(uRaw, uHashed, smoothstep(0.45, 0.92, e));
    vAlpha = smoothstep(0.0, 0.08, t) * (1.0 - smoothstep(0.9, 1.0, t)) * (0.35 + 0.65 * e);
  }
`;

const PARTICLE_FRAGMENT = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    float core = smoothstep(0.5, 0.0, d);
    float glow = pow(core, 2.2);
    gl_FragColor = vec4(vColor, vAlpha * glow);
  }
`;

function circlePoints(radius: number, segments: number): THREE.Vector3[] {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= segments; i += 1) {
    const a = (i / segments) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
  }
  return pts;
}

function tickSegments(radius: number, count: number, length: number): THREE.BufferGeometry {
  const positions: number[] = [];
  for (let i = 0; i < count; i += 1) {
    const a = (i / count) * Math.PI * 2;
    const long = i % 4 === 0 ? 1.8 : 1;
    const r0 = radius + 0.02;
    const r1 = radius + 0.02 + length * long;
    positions.push(Math.cos(a) * r0, 0, Math.sin(a) * r0, Math.cos(a) * r1, 0, Math.sin(a) * r1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  return geo;
}

interface LayerRig {
  readonly group: THREE.Group;
  readonly arc: THREE.Mesh;
  readonly radius: number;
  readonly direction: number;
}

/**
 * Interactive WebGL centerpiece: raw telemetry (amber) spirals inward, is hashed (cyan)
 * through a 7-layer attestation core and anchored to a chain of Concordium blocks.
 * Reacts to pointer (parallax) and scroll (layers separate, camera dollies).
 */
export function HeroScene({ className, layerLabels }: HeroSceneProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const labelRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch {
      setFailed(true);
      return;
    }

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(pixelRatio);
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0x060a0f, 9, 20);
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 60);
    const lookAt = new THREE.Vector3(0, 0.1, 0);

    const world = new THREE.Group();
    scene.add(world);

    const disposables: { dispose: () => void }[] = [];
    const track = <T extends { dispose: () => void }>(item: T): T => {
      disposables.push(item);
      return item;
    };

    /* ── 7-layer attestation core ── */
    const core = new THREE.Group();
    world.add(core);
    const layers: LayerRig[] = [];
    for (let i = 0; i < 7; i += 1) {
      const radius = 1.62 - i * 0.15;
      const group = new THREE.Group();
      const isTop = i === 6;

      const ringGeo = track(new THREE.BufferGeometry().setFromPoints(circlePoints(radius, 160)));
      const ringMat = track(
        new THREE.LineBasicMaterial({ color: PALETTE.line, transparent: true, opacity: 0.32 + i * 0.05 })
      );
      group.add(new THREE.Line(ringGeo, ringMat));

      const ticks = new THREE.LineSegments(
        track(tickSegments(radius, 24 + i * 8, 0.045)),
        track(new THREE.LineBasicMaterial({ color: PALETTE.line, transparent: true, opacity: 0.22 }))
      );
      group.add(ticks);

      const discMat = track(
        new THREE.MeshBasicMaterial({
          color: isTop ? PALETTE.verified : PALETTE.hashed,
          transparent: true,
          opacity: isTop ? 0.05 : 0.018,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      const disc = new THREE.Mesh(track(new THREE.CircleGeometry(radius, 96)), discMat);
      disc.rotation.x = -Math.PI / 2;
      group.add(disc);

      const arcMat = track(
        new THREE.MeshBasicMaterial({
          color: i === 6 ? PALETTE.verified : i >= 4 ? PALETTE.hashed : PALETTE.raw,
          transparent: true,
          opacity: 0.85,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const arc = new THREE.Mesh(
        track(new THREE.RingGeometry(radius - 0.012, radius + 0.012, 96, 1, 0, Math.PI * (0.32 + (i % 3) * 0.18))),
        arcMat
      );
      arc.rotation.x = -Math.PI / 2;
      group.add(arc);


      core.add(group);
      layers.push({ group, arc, radius, direction: i % 2 === 0 ? 1 : -1 });
    }

    /* Merkle root: nested wireframe polyhedra at the heart of the core */
    const rootOuter = new THREE.LineSegments(
      track(new THREE.EdgesGeometry(track(new THREE.IcosahedronGeometry(0.34, 0)))),
      track(new THREE.LineBasicMaterial({ color: PALETTE.hashed, transparent: true, opacity: 0.9 }))
    );
    const rootInner = new THREE.Mesh(
      track(new THREE.OctahedronGeometry(0.16, 0)),
      track(new THREE.MeshBasicMaterial({ color: PALETTE.verified, transparent: true, opacity: 0.9 }))
    );
    core.add(rootOuter, rootInner);

    /* Anchor beam: from the core down to the chain */
    const beamGeo = track(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, -0.4, 0), new THREE.Vector3(0, -2.55, 0)])
    );
    const beamMat = track(new THREE.LineDashedMaterial({ color: PALETTE.verified, dashSize: 0.06, gapSize: 0.05, transparent: true, opacity: 0.8 }));
    const beam = new THREE.Line(beamGeo, beamMat);
    beam.computeLineDistances();
    world.add(beam);

    /* Concordium chain of blocks */
    const chain = new THREE.Group();
    chain.position.y = -2.75;
    world.add(chain);
    const blockGeo = track(new THREE.EdgesGeometry(track(new THREE.BoxGeometry(0.42, 0.42, 0.42))));
    const blockMats: THREE.LineBasicMaterial[] = [];
    const BLOCKS = 11;
    const SPACING = 0.72;
    for (let i = 0; i < BLOCKS; i += 1) {
      const mat = track(new THREE.LineBasicMaterial({ color: PALETTE.line, transparent: true, opacity: 0.4 }));
      blockMats.push(mat);
      const block = new THREE.LineSegments(blockGeo, mat);
      block.position.x = (i - (BLOCKS - 1) / 2) * SPACING;
      chain.add(block);
    }
    const linkGeo = track(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3((-(BLOCKS - 1) / 2) * SPACING - 0.6, 0, 0),
        new THREE.Vector3(((BLOCKS - 1) / 2) * SPACING + 0.6, 0, 0),
      ])
    );
    chain.add(new THREE.Line(linkGeo, track(new THREE.LineBasicMaterial({ color: PALETTE.line, transparent: true, opacity: 0.18 }))));

    /* Polar floor grid */
    const grid = new THREE.PolarGridHelper(6.5, 24, 10, 96, 0x2a3a4a, 0x1a2632);
    const gridMats = Array.isArray(grid.material) ? grid.material : [grid.material];
    gridMats.forEach((m) => {
      m.transparent = true;
      m.opacity = 0.35;
    });
    grid.position.y = -2.98;
    world.add(grid);
    disposables.push(grid.geometry);
    gridMats.forEach((m) => disposables.push(m));

    /* Telemetry particles */
    const COUNT = window.innerWidth < 768 ? 1400 : 2600;
    const seeds = new Float32Array(COUNT * 4);
    for (let i = 0; i < COUNT; i += 1) {
      seeds[i * 4] = Math.random() * Math.PI * 2;
      seeds[i * 4 + 1] = 2.6 + Math.random() * 3.6;
      seeds[i * 4 + 2] = (Math.random() - 0.5) * 3.6;
      seeds[i * 4 + 3] = Math.random();
    }
    const particleGeo = track(new THREE.BufferGeometry());
    particleGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(COUNT * 3), 3));
    particleGeo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
    const particleMat = track(
      new THREE.ShaderMaterial({
        vertexShader: PARTICLE_VERTEX,
        fragmentShader: PARTICLE_FRAGMENT,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uScroll: { value: 0 },
          uPixelRatio: { value: pixelRatio },
          uRaw: { value: PALETTE.raw },
          uHashed: { value: PALETTE.hashed },
        },
      })
    );
    const particles = new THREE.Points(particleGeo, particleMat);
    particles.frustumCulled = false;
    core.add(particles);

    /* ── Interaction state ── */
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    let scroll = 0;
    let wide = true;

    const onPointer = (e: PointerEvent) => {
      pointer.tx = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.ty = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener('pointermove', onPointer, { passive: true });

    const resize = () => {
      const parent = canvas.parentElement;
      const w = parent?.clientWidth ?? window.innerWidth;
      const h = parent?.clientHeight ?? window.innerHeight;
      wide = w >= 1024;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);

    let visible = true;
    const io = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? true;
    });
    io.observe(canvas);

    const timer = new THREE.Timer();
    const projected = new THREE.Vector3();
    let raf = 0;
    let elapsed = 0;

    const frame = () => {
      raf = window.requestAnimationFrame(frame);
      timer.update();
      if (!visible || document.hidden) return;
      const delta = Math.min(timer.getDelta(), 0.05);
      elapsed += delta * (reduceMotion ? 0.25 : 1);

      scroll = Math.min(1, Math.max(0, window.scrollY / (window.innerHeight * 0.9)));
      pointer.x += (pointer.tx - pointer.x) * 0.05;
      pointer.y += (pointer.ty - pointer.y) * 0.05;

      world.position.x = wide ? 1.45 : 0;
      world.position.y = wide ? 0.62 : 1.1;
      world.rotation.y = pointer.x * 0.32;
      world.rotation.x = pointer.y * 0.08;

      const spacing = 0.24 + scroll * 0.28;
      layers.forEach((layer, i) => {
        layer.group.position.y = (i - 3) * spacing;
        layer.group.rotation.y = elapsed * 0.12 * layer.direction * (1 + i * 0.08);
        layer.arc.rotation.z = elapsed * 0.5 * layer.direction;
      });
      rootOuter.rotation.set(elapsed * 0.3, elapsed * 0.45, 0);
      rootInner.rotation.set(0, -elapsed * 0.8, elapsed * 0.2);
      const pulse = 1 + Math.sin(elapsed * 2.2) * 0.08;
      rootInner.scale.setScalar(pulse);

      chain.position.x = -((elapsed * 0.18) % SPACING);
      const center = Math.round((BLOCKS - 1) / 2);
      blockMats.forEach((mat, i) => {
        const near = i === center;
        mat.color.copy(near ? PALETTE.verified : PALETTE.line);
        mat.opacity = near ? 0.95 : 0.28 + (1 - Math.abs(i - center) / center) * 0.2;
      });
      beam.position.y = -((elapsed * 0.08) % 0.11);

      particleMat.uniforms.uTime.value = elapsed;
      particleMat.uniforms.uScroll.value = scroll;

      const dist = (wide ? 9.2 : 11.5) - scroll * 1.6;
      camera.position.set(Math.sin(pointer.x * 0.15) * 0.6, 2.1 - scroll * 0.9 + pointer.y * -0.2, dist);
      camera.lookAt(lookAt);

      renderer.render(scene, camera);

      /* Project layer labels into the DOM overlay */
      const rect = canvas.getBoundingClientRect();
      layers.forEach((layer, i) => {
        const el = labelRefs.current[i];
        if (!el) return;
        // labels sit on the right flank of each ring (rings are circular, so rotation does not move the flank)
        projected.set(world.position.x + layer.radius + 0.22, layer.group.position.y + world.position.y, 0);
        projected.project(camera);
        const x = (projected.x * 0.5 + 0.5) * rect.width;
        const y = (-projected.y * 0.5 + 0.5) * rect.height;
        el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translateY(-50%)`;
        el.style.opacity = wide ? String(0.35 + scroll * 0.65) : '0';
      });
    };
    frame();

    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onPointer);
      ro.disconnect();
      io.disconnect();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
    };
  }, []);

  if (failed) {
    return (
      <div className={cn('pointer-events-none grid place-items-center', className)} aria-hidden>
        <svg viewBox="0 0 200 200" className="h-[60%] w-[60%] opacity-60">
          {[0, 1, 2, 3, 4, 5, 6].map((i) => (
            <ellipse key={i} cx="100" cy={70 + i * 10} rx={80 - i * 8} ry={18 - i * 1.6} fill="none" stroke="var(--line-strong)" />
          ))}
          <circle cx="100" cy="100" r="6" fill="var(--acc)" />
        </svg>
      </div>
    );
  }

  return (
    <div className={cn('pointer-events-none', className)} aria-hidden>
      <canvas ref={canvasRef} className="block h-full w-full" />
      <div className="absolute inset-0 overflow-hidden">
        {layerLabels.map((label, i) => (
          <div
            key={label}
            ref={(el) => {
              labelRefs.current[i] = el;
            }}
            className="absolute left-0 top-0 flex items-center gap-2 whitespace-nowrap font-mono text-[10px] uppercase tracking-[0.16em] text-mute opacity-0 will-change-transform"
          >
            <span className="h-px w-6 bg-line-strong" />
            <span className="text-faint">L{i + 1}</span>
            <span>{label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default HeroScene;

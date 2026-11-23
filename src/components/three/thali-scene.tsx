"use client";

import {
  ContactShadows,
  Environment,
  Float,
  Lightformer,
  PresentationControls,
  Sparkles,
} from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";

/**
 * The landing-page hero object: a steel thali, modelled entirely in code.
 *
 * Every mesh is procedural — lathe profiles for the plate and katoris, a
 * jittered icosphere for the rice, canvas textures for the rotis — so there are
 * no model files to download and nothing here fetches from a CDN. Lighting comes
 * from in-scene Lightformers for the same reason (drei's HDRI presets load from
 * a third-party host).
 *
 * Interaction: drag to turn the plate (it springs back), and the whole group
 * leans gently toward the pointer. Rendering pauses whenever the canvas is
 * scrolled out of view.
 */

const STEEL = {
  color: "#d9d3ca",
  metalness: 0.92,
  roughness: 0.22,
  envMapIntensity: 1.25,
} as const;

/** Lathe profile for a shallow plate with a rolled rim. */
function usePlateGeometry() {
  return useMemo(() => {
    const pts: THREE.Vector2[] = [];
    pts.push(new THREE.Vector2(0, 0));
    pts.push(new THREE.Vector2(2.35, 0));
    pts.push(new THREE.Vector2(2.55, 0.08));
    pts.push(new THREE.Vector2(2.72, 0.24));
    pts.push(new THREE.Vector2(2.8, 0.3));
    pts.push(new THREE.Vector2(2.84, 0.28));
    pts.push(new THREE.Vector2(2.8, 0.24));
    pts.push(new THREE.Vector2(2.66, 0.14));
    pts.push(new THREE.Vector2(2.45, 0.06));
    pts.push(new THREE.Vector2(0, 0.06));
    return new THREE.LatheGeometry(pts, 96);
  }, []);
}

/** Lathe profile for a katori (small steel bowl). */
function useKatoriGeometry() {
  return useMemo(() => {
    const pts: THREE.Vector2[] = [];
    pts.push(new THREE.Vector2(0, 0));
    pts.push(new THREE.Vector2(0.42, 0));
    pts.push(new THREE.Vector2(0.56, 0.08));
    pts.push(new THREE.Vector2(0.66, 0.28));
    pts.push(new THREE.Vector2(0.7, 0.44));
    pts.push(new THREE.Vector2(0.73, 0.46));
    pts.push(new THREE.Vector2(0.68, 0.44));
    pts.push(new THREE.Vector2(0.64, 0.3));
    pts.push(new THREE.Vector2(0.54, 0.12));
    pts.push(new THREE.Vector2(0, 0.1));
    return new THREE.LatheGeometry(pts, 64);
  }, []);
}

/** Toasted roti: warm base with scattered char spots, drawn once to a canvas. */
function useRotiTexture() {
  return useMemo(() => {
    if (typeof document === "undefined") return null;
    const size = 256;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    const g = ctx.createRadialGradient(128, 128, 20, 128, 128, 128);
    g.addColorStop(0, "#e9c088");
    g.addColorStop(1, "#c98f4e");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    // Deterministic spots so the texture doesn't change between renders.
    let seed = 7;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let i = 0; i < 70; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 2 + rand() * 9;
      ctx.fillStyle = `rgba(${90 + rand() * 40}, ${45 + rand() * 20}, 15, ${0.25 + rand() * 0.45})`;
      ctx.beginPath();
      ctx.ellipse(
        x,
        y,
        r,
        r * (0.6 + rand() * 0.6),
        rand() * Math.PI,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, []);
}

/** A mound of rice: a squashed icosphere with every vertex nudged a little. */
function useRiceGeometry() {
  return useMemo(() => {
    const geo = new THREE.IcosahedronGeometry(0.78, 5);
    const pos = geo.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const n =
        Math.sin(v.x * 23.1) * Math.cos(v.z * 19.7) * Math.sin(v.y * 31.3);
      v.multiplyScalar(1 + n * 0.035);
      v.y = Math.max(v.y, -0.05) * 0.55;
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    geo.computeVertexNormals();
    return geo;
  }, []);
}

function Katori({
  position,
  food,
  garnish,
}: {
  position: [number, number, number];
  food: string;
  garnish?: string;
}) {
  const geo = useKatoriGeometry();
  return (
    <group position={position}>
      <mesh geometry={geo} castShadow receiveShadow>
        <meshStandardMaterial {...STEEL} side={THREE.DoubleSide} />
      </mesh>
      {/* The curry surface, sitting just under the rim. */}
      <mesh position={[0, 0.36, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.65, 48]} />
        <meshStandardMaterial color={food} roughness={0.35} metalness={0} />
      </mesh>
      {garnish &&
        [0, 1, 2, 3, 4].map((i) => (
          <mesh
            key={i}
            position={[
              Math.cos(i * 1.7) * 0.32,
              0.38,
              Math.sin(i * 1.7) * 0.32,
            ]}
            rotation={[0, i, 0]}
          >
            <boxGeometry args={[0.12, 0.05, 0.12]} />
            <meshStandardMaterial color={garnish} roughness={0.6} />
          </mesh>
        ))}
    </group>
  );
}

function Thali() {
  const plate = usePlateGeometry();
  const rice = useRiceGeometry();
  const roti = useRotiTexture();
  const group = useRef<THREE.Group>(null);

  // Lean toward the pointer and keep a slow idle turn.
  useFrame((state, delta) => {
    const g = group.current;
    if (!g) return;
    g.rotation.y += delta * 0.12;
    g.rotation.x = THREE.MathUtils.damp(
      g.rotation.x,
      state.pointer.y * -0.12,
      3,
      delta,
    );
    g.rotation.z = THREE.MathUtils.damp(
      g.rotation.z,
      state.pointer.x * -0.08,
      3,
      delta,
    );
  });

  return (
    <group ref={group}>
      <mesh geometry={plate} castShadow receiveShadow>
        <meshStandardMaterial {...STEEL} side={THREE.DoubleSide} />
      </mesh>

      {/* Katoris round the back half of the plate. */}
      <Katori position={[-1.2, 0.06, -1.15]} food="#e0a321" />
      <Katori position={[0.25, 0.06, -1.6]} food="#3f6a24" garnish="#f3ead8" />
      <Katori position={[1.55, 0.06, -0.85]} food="#7b2f1d" />
      <Katori position={[1.75, 0.06, 0.65]} food="#efe9dc" garnish="#6b8f3a" />

      {/* Rice */}
      <mesh geometry={rice} position={[-0.95, 0.07, 0.65]} castShadow>
        <meshStandardMaterial color="#f5f0e4" roughness={0.85} />
      </mesh>

      {/* Two rotis, one folded over the other's edge. */}
      <mesh
        position={[0.35, 0.12, 1.15]}
        rotation={[-0.06, 0.4, 0.05]}
        castShadow
      >
        <cylinderGeometry args={[0.85, 0.85, 0.05, 48]} />
        <meshStandardMaterial map={roti} color="#ffffff" roughness={0.8} />
      </mesh>
      <mesh
        position={[0.55, 0.2, 0.95]}
        rotation={[-0.18, 1.2, 0.12]}
        castShadow
      >
        <cylinderGeometry args={[0.8, 0.8, 0.05, 48]} />
        <meshStandardMaterial map={roti} color="#fff4e6" roughness={0.8} />
      </mesh>

      {/* Lemon wedge and green chilli for colour. */}
      <mesh position={[-0.2, 0.16, -0.2]} rotation={[0, 0.6, Math.PI / 2]}>
        <sphereGeometry args={[0.2, 24, 16, 0, Math.PI]} />
        <meshStandardMaterial color="#f2d64b" roughness={0.5} />
      </mesh>
      <mesh position={[-1.75, 0.12, -0.1]} rotation={[Math.PI / 2, 0, 0.9]}>
        <capsuleGeometry args={[0.06, 0.7, 8, 16]} />
        <meshStandardMaterial color="#3e8a2c" roughness={0.4} />
      </mesh>
    </group>
  );
}

function Lights() {
  return (
    <>
      <ambientLight intensity={0.35} />
      <directionalLight
        position={[4, 7, 3]}
        intensity={2.2}
        color="#ffe2b8"
        castShadow
        shadow-mapSize={[1024, 1024]}
      />
      <pointLight position={[-4, 2, -3]} intensity={18} color="#ff9b3d" />
      {/* Local reflections for the steel — no network HDRI. */}
      <Environment resolution={256}>
        <Lightformer
          form="rect"
          intensity={3}
          color="#fff1dc"
          position={[0, 5, -2]}
          scale={[10, 3, 1]}
        />
        <Lightformer
          form="circle"
          intensity={2.5}
          color="#ffb15c"
          position={[-5, 1, 2]}
          scale={3}
        />
        <Lightformer
          form="rect"
          intensity={1.5}
          color="#9ec7ff"
          position={[5, 2, 1]}
          scale={[3, 5, 1]}
        />
      </Environment>
    </>
  );
}

export default function ThaliScene({ className }: { className?: string }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) =>
      setVisible(entry?.isIntersecting ?? true),
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div ref={wrap} className={className}>
      <Canvas
        shadows
        dpr={[1, 2]}
        frameloop={visible ? "always" : "never"}
        camera={{ position: [0, 5.4, 7.6], fov: 34 }}
        gl={{ antialias: true, alpha: true }}
        style={{ touchAction: "pan-y" }}
      >
        <Lights />
        <PresentationControls
          global={false}
          cursor
          snap
          speed={1.4}
          rotation={[0.08, -0.4, 0]}
          polar={[-0.15, 0.25]}
          azimuth={[-Math.PI / 2, Math.PI / 2]}
        >
          <Float speed={1.6} rotationIntensity={0.15} floatIntensity={0.5}>
            <group position={[0, -0.2, 0]}>
              <Thali />
            </group>
          </Float>
        </PresentationControls>
        <Sparkles
          count={46}
          scale={[8, 4, 6]}
          size={2.4}
          speed={0.35}
          color="#ffb347"
          opacity={0.8}
        />
        <ContactShadows
          position={[0, -0.75, 0]}
          opacity={0.45}
          scale={10}
          blur={2.6}
          far={3}
          color="#2a1505"
        />
      </Canvas>
    </div>
  );
}

'use client';

import { useEffect, useRef } from 'react';
import * as THREE from 'three';

/**
 * Interactive 3D WebGL Security Lattice (Sky Blue & Teal — Ocean & Blue)
 * Lightweight Three.js scene with pointer parallax and reduced-motion support.
 */
export function Hero3DCanvas() {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const scene = new THREE.Scene();
    const width = container.clientWidth || 520;
    const height = container.clientHeight || 420;

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(0, 0.2, 6.2);

    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(renderer.domElement);

    // Lighting: Sky Blue + Teal Rim Lights
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
    scene.add(ambientLight);

    const skyLight = new THREE.PointLight(0xed8336, 18, 20);
    skyLight.position.set(3.5, 3, 4);
    scene.add(skyLight);

    const steelLight = new THREE.PointLight(0x19a6b4, 14, 20);
    steelLight.position.set(-3.5, -2.5, 3.5);
    scene.add(steelLight);

    const group = new THREE.Group();
    scene.add(group);

    // Core faceted security crystal (Deep Ocean metallic)
    const coreGeo = new THREE.IcosahedronGeometry(1.35, 0);
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0x8c3b10,
      metalness: 0.78,
      roughness: 0.22,
      flatShading: true,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    group.add(coreMesh);

    // Wireframe boundary shield around core
    const wireGeo = new THREE.IcosahedronGeometry(1.62, 1);
    const wireMat = new THREE.MeshBasicMaterial({
      color: 0xf59e5f,
      wireframe: true,
      transparent: true,
      opacity: 0.28,
    });
    const wireMesh = new THREE.Mesh(wireGeo, wireMat);
    group.add(wireMesh);

    // Teal enforcement ring 1
    const ring1Geo = new THREE.TorusGeometry(2.15, 0.032, 16, 80);
    const ring1Mat = new THREE.MeshStandardMaterial({
      color: 0x19a6b4,
      metalness: 0.88,
      roughness: 0.2,
    });
    const ring1 = new THREE.Mesh(ring1Geo, ring1Mat);
    ring1.rotation.x = Math.PI / 2.6;
    ring1.rotation.y = Math.PI / 8;
    group.add(ring1);

    // Sky blue outer orbital ring 2
    const ring2Geo = new THREE.TorusGeometry(2.55, 0.02, 16, 90);
    const ring2Mat = new THREE.MeshStandardMaterial({
      color: 0xed8336,
      metalness: 0.7,
      roughness: 0.25,
      transparent: true,
      opacity: 0.7,
    });
    const ring2 = new THREE.Mesh(ring2Geo, ring2Mat);
    ring2.rotation.x = -Math.PI / 3;
    ring2.rotation.z = Math.PI / 5;
    group.add(ring2);

    // Orbiting agent/tool nodes
    const nodes: { mesh: THREE.Mesh; radius: number; speed: number; offset: number; yAmp: number }[] = [];
    const nodeGeo = new THREE.OctahedronGeometry(0.11, 0);
    for (let i = 0; i < 6; i++) {
      const isTeal = i % 2 === 0;
      const nodeMat = new THREE.MeshStandardMaterial({
        color: isTeal ? 0x2dd4bf : 0xf59e5f,
        emissive: isTeal ? 0x0f766e : 0xd46a22,
        emissiveIntensity: 0.55,
        metalness: 0.6,
        roughness: 0.2,
      });
      const mesh = new THREE.Mesh(nodeGeo, nodeMat);
      group.add(mesh);
      nodes.push({
        mesh,
        radius: 2.15 + (i % 2) * 0.42,
        speed: 0.45 + i * 0.08,
        offset: (i * Math.PI) / 3,
        yAmp: 0.55 + (i % 3) * 0.2,
      });
    }

    let mouseX = 0;
    let mouseY = 0;
    const handlePointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      mouseX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      mouseY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    };
    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w === 0 || h === 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    let animId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      animId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();

      if (!prefersReducedMotion) {
        coreMesh.rotation.y = t * 0.28;
        coreMesh.rotation.x = Math.sin(t * 0.2) * 0.18;
        wireMesh.rotation.y = -t * 0.16;
        ring1.rotation.z = t * 0.25;
        ring2.rotation.y = -t * 0.18;

        nodes.forEach((n) => {
          const angle = t * n.speed + n.offset;
          n.mesh.position.set(
            Math.cos(angle) * n.radius,
            Math.sin(angle * 1.3) * n.yAmp,
            Math.sin(angle) * n.radius
          );
          n.mesh.rotation.y = t * 1.2;
        });

        // Smooth pointer parallax
        group.rotation.y += (mouseX * 0.32 - group.rotation.y) * 0.05;
        group.rotation.x += (mouseY * 0.22 - group.rotation.x) * 0.05;
      }

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('resize', handleResize);
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      coreGeo.dispose();
      coreMat.dispose();
      wireGeo.dispose();
      wireMat.dispose();
      ring1Geo.dispose();
      ring1Mat.dispose();
      ring2Geo.dispose();
      ring2Mat.dispose();
      nodeGeo.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="relative w-full h-[340px] sm:h-[420px] lg:h-[460px] select-none"
      aria-label="Interactive 3D security boundary lattice"
    />
  );
}


import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import * as THREE from 'three';
import gsap from 'gsap';
import { descentPathData, getTowerRecord, useElevateStore } from '../store/useElevateStore';
import { floorElevationMeters } from './materials';

function samplePiecewiseSpline(
  curve: THREE.CatmullRomCurve3,
  times: number[],
  p: number,
  out: THREE.Vector3,
): THREE.Vector3 {
  const clamped = Math.max(0, Math.min(1, p));
  const segCount = times.length - 1;
  if (segCount <= 0) return curve.getPoint(0, out);

  for (let i = 0; i < segCount; i++) {
    const t0 = times[i];
    const t1 = times[i + 1];
    if (clamped <= t1 || i === segCount - 1) {
      const span = Math.max(t1 - t0, 1e-6);
      const local = Math.max(0, Math.min(1, (clamped - t0) / span));
      const u = (i + local) / segCount;
      return curve.getPoint(u, out);
    }
  }
  return curve.getPoint(1, out);
}

export function CameraRig() {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const tweenRef = useRef<gsap.core.Tween | null>(null);
  const { camera, size } = useThree();

  const tower = useElevateStore((s) => s.tower);
  const floor = useElevateStore((s) => s.floor);
  const cameraMode = useElevateStore((s) => s.cameraMode);
  const reducedMotion = useElevateStore((s) => s.reducedMotion);
  const journeyProgress = useElevateStore((s) => s.journeyProgress);
  const resetCounter = useElevateStore((s) => s.resetCounter);

  const isExplore = journeyProgress >= 0.93;
  const wasExploreRef = useRef(false);

  const { camCurve, targetCurve, times } = useMemo(() => {
    const wps = descentPathData.curveWaypoints;
    const camPts = wps.map((w) => new THREE.Vector3(...w.camThree));
    const tgtPts = wps.map((w) => new THREE.Vector3(...w.targetThree));
    return {
      camCurve: new THREE.CatmullRomCurve3(camPts, false, 'centripetal', 0.45),
      targetCurve: new THREE.CatmullRomCurve3(tgtPts, false, 'centripetal', 0.45),
      times: wps.map((w) => w.t),
    };
  }, []);

  const scratchCam = useMemo(() => new THREE.Vector3(), []);
  const scratchTarget = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => {
    const controls = controlsRef.current;
    if (controls && !useElevateStore.getState().journeyProgress) {
      controls.target.set(-100, 35, -1450);
      controls.update();
    }
  }, []);

  const killActiveTween = () => {
    if (tweenRef.current) {
      tweenRef.current.kill();
      tweenRef.current = null;
    }
  };

  // Continuous 7-stage descent interpolation while journeyProgress < 0.93
  useFrame((_, delta) => {
    const controls = controlsRef.current;
    if (!controls) return;
    const state = useElevateStore.getState();
    const p = state.journeyProgress;

    if (p >= 0.93) {
      return;
    }

    killActiveTween();

    samplePiecewiseSpline(camCurve, times, p, scratchCam);
    samplePiecewiseSpline(targetCurve, times, p, scratchTarget);

    // Subtle courtyard wide-angle pull in Stage 6 (p ≈ 0.77..0.92)
    const stage6Factor = Math.max(0, 1 - Math.abs(p - 0.84) / 0.10);
    const targetFov = 38 + stage6Factor * 4;
    const persp = camera as THREE.PerspectiveCamera;
    if (persp.isPerspectiveCamera && Math.abs(persp.fov - targetFov) > 0.08) {
      persp.fov = state.reducedMotion
        ? targetFov
        : THREE.MathUtils.damp(persp.fov, targetFov, 7, Math.min(delta, 0.05));
      persp.updateProjectionMatrix();
    }

    if (state.reducedMotion) {
      camera.position.copy(scratchCam);
      controls.target.copy(scratchTarget);
      controls.update();
    } else {
      const dt = Math.min(delta, 0.05);
      camera.position.x = THREE.MathUtils.damp(camera.position.x, scratchCam.x, 7.5, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, scratchCam.y, 7.5, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, scratchCam.z, 7.5, dt);
      controls.target.x = THREE.MathUtils.damp(controls.target.x, scratchTarget.x, 8, dt);
      controls.target.y = THREE.MathUtils.damp(controls.target.y, scratchTarget.y, 8, dt);
      controls.target.z = THREE.MathUtils.damp(controls.target.z, scratchTarget.z, 8, dt);
      controls.update();
    }
  });

  // Handoff to interactive OrbitControls + GSAP tower framing inside Stage 7 Explore
  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;

    if (!isExplore) {
      wasExploreRef.current = false;
      return;
    }

    const enteringExploreNow = !wasExploreRef.current;
    wasExploreRef.current = true;
    killActiveTween();

    const persp = camera as THREE.PerspectiveCamera;
    if (persp.isPerspectiveCamera && Math.abs(persp.fov - 38) > 0.08) {
      persp.fov = 38;
      persp.updateProjectionMatrix();
    }

    const isCompactViewport = size.width < 680;
    const distanceScale = isCompactViewport ? 1.25 : 1;

    let nextPos: [number, number, number];
    let nextTarget: [number, number, number];

    if (cameraMode === 'tower') {
      const record = getTowerRecord(tower);
      const [tx, tz] = record.schematicPosition;
      const focusY = Math.max(18, floorElevationMeters(floor));
      nextTarget = [tx, focusY * 0.68, tz];
      nextPos = [
        tx + 72 * distanceScale,
        focusY * 0.78 + 42,
        tz + 84 * distanceScale,
      ];
    } else {
      nextTarget = [0, 44, 0];
      nextPos = [175 * distanceScale, 155 * distanceScale, 210 * distanceScale];
    }

    if (reducedMotion || enteringExploreNow) {
      // Smoothly glide right into canonical Explore viewpoint if entering Stage 7, or snap under reduced motion
      if (reducedMotion) {
        camera.position.set(...nextPos);
        controls.target.set(...nextTarget);
        controls.update();
        return;
      }
    }

    const proxy = {
      cx: camera.position.x,
      cy: camera.position.y,
      cz: camera.position.z,
      tx: controls.target.x,
      ty: controls.target.y,
      tz: controls.target.z,
    };

    tweenRef.current = gsap.to(proxy, {
      cx: nextPos[0],
      cy: nextPos[1],
      cz: nextPos[2],
      tx: nextTarget[0],
      ty: nextTarget[1],
      tz: nextTarget[2],
      duration: 0.9,
      ease: 'power3.out',
      onUpdate: () => {
        camera.position.set(proxy.cx, proxy.cy, proxy.cz);
        controls.target.set(proxy.tx, proxy.ty, proxy.tz);
        controls.update();
      },
      onComplete: () => {
        tweenRef.current = null;
      },
    });

    return () => {
      killActiveTween();
    };
  }, [isExplore, camera, cameraMode, floor, reducedMotion, resetCounter, size.width, tower]);

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enabled={isExplore}
      enableDamping
      dampingFactor={0.07}
      enablePan={false}
      minDistance={55}
      maxDistance={460}
      maxPolarAngle={Math.PI * 0.48}
      onStart={killActiveTween}
    />
  );
}

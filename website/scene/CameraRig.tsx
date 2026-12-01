import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import * as THREE from 'three';
import gsap from 'gsap';
import {
  computeFloorLateralExtraction,
  computeFloorVerticalPosition,
  getTowerExtractDirection,
} from '../data/towerSlots';
import { descentPathData, getTowerRecord, useElevateStore } from '../store/useElevateStore';
import { attachFullScreenCanvasWheelScroll } from '../utils/deviceTier';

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
  const userInterruptedRef = useRef(false);
  const { camera, gl, size, invalidate } = useThree();

  const tower = useElevateStore((s) => s.tower);
  const floor = useElevateStore((s) => s.floor);
  const cameraMode = useElevateStore((s) => s.cameraMode);
  const floorExtracted = useElevateStore((s) => s.floorExtracted);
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
  useFrame((frameState, delta) => {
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

    const stage6Factor = Math.max(0, 1 - Math.abs(p - 0.84) / 0.10);
    const aspect = size.width / Math.max(1, size.height);
    const portraitBoost = aspect < 0.9 ? (0.9 - aspect) * 24 : 0;
    const targetFov = 38 + stage6Factor * 4 + portraitBoost;
    const persp = camera as THREE.PerspectiveCamera;
    let needsMoreFrames = false;
    if (persp.isPerspectiveCamera && Math.abs(persp.fov - targetFov) > 0.08) {
      persp.fov = state.reducedMotion
        ? targetFov
        : THREE.MathUtils.damp(persp.fov, targetFov, 7, Math.min(delta, 0.05));
      persp.updateProjectionMatrix();
      needsMoreFrames = Math.abs(persp.fov - targetFov) > 0.08;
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
      if (
        camera.position.distanceTo(scratchCam) > 0.04 ||
        controls.target.distanceTo(scratchTarget) > 0.04
      ) {
        needsMoreFrames = true;
      }
    }

    if (needsMoreFrames) {
      frameState.invalidate();
    }
  });

  // Reset manual camera interruption flag on explicit mode/selection/reset changes
  useEffect(() => {
    userInterruptedRef.current = false;
  }, [tower, floor, cameraMode, floorExtracted, resetCounter]);

  // Handoff to interactive OrbitControls + GSAP framing for master / tower / extracted overhead
  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;

    if (!isExplore) {
      wasExploreRef.current = false;
      return;
    }

    wasExploreRef.current = true;
    killActiveTween();

    const aspect = size.width / Math.max(1, size.height);
    const portraitBoost = aspect < 0.9 ? (0.9 - aspect) * 24 : 0;
    const exploreFov = 38 + portraitBoost;
    const persp = camera as THREE.PerspectiveCamera;
    if (persp.isPerspectiveCamera && Math.abs(persp.fov - exploreFov) > 0.08) {
      persp.fov = exploreFov;
      persp.updateProjectionMatrix();
    }

    if (userInterruptedRef.current) {
      return;
    }

    const distanceScale = aspect < 0.85 ? 1.48 : size.width < 1060 ? 1.18 : 1;
    const record = getTowerRecord(tower);
    const [tx, tz] = record.schematicPosition;
    const [dirX, , dirZ] = getTowerExtractDirection(tower);

    let nextPos: [number, number, number];
    let nextTarget: [number, number, number];

    if (cameraMode === 'extracted' && floor > 0) {
      const spreadVal = Math.max(0.75, useElevateStore.getState().spread || 1);
      const trayY = computeFloorVerticalPosition(floor, floor, true, spreadVal);
      const [extX, extZ] = computeFloorLateralExtraction(
        tower,
        floor,
        floor,
        true,
        spreadVal,
      );
      const trayCenterX = tx + extX;
      const trayCenterY = trayY + 2.6;
      const trayCenterZ = tz + extZ;

      nextTarget = [trayCenterX, trayCenterY, trayCenterZ];
      nextPos = [
        trayCenterX + dirX * 32 * distanceScale,
        trayCenterY + 52 * distanceScale,
        trayCenterZ + dirZ * 32 * distanceScale,
      ];
    } else if (cameraMode === 'tower') {
      const currentSpread = useElevateStore.getState().spread;
      const liveFloorY = computeFloorVerticalPosition(floor, floor, true, currentSpread);
      const focusY = Math.max(36, liveFloorY);
      nextTarget = [tx, Math.min(82, focusY * 0.72), tz];
      nextPos = [
        tx + dirX * 96 * distanceScale + (dirZ === 0 ? 64 : 0),
        Math.max(64, focusY * 0.78 + 52),
        tz + dirZ * 96 * distanceScale + (dirX === 0 ? 64 : 0),
      ];
    } else {
      nextTarget = [0, 44, 0];
      nextPos = [175 * distanceScale, 155 * distanceScale, 210 * distanceScale];
    }

    // Center hero architecture inside clear left open frame beside floating 312px desktop dock
    if (size.width >= 960) {
      const fwd = new THREE.Vector3(
        nextTarget[0] - nextPos[0],
        0,
        nextTarget[2] - nextPos[2],
      ).normalize();
      if (fwd.lengthSq() > 0.01) {
        const screenRight = new THREE.Vector3(-fwd.z, 0, fwd.x).normalize();
        const rightShift = cameraMode === 'extracted' ? 5.5 : cameraMode === 'tower' ? 9.5 : 18.0;
        nextTarget = [
          nextTarget[0] + screenRight.x * rightShift,
          nextTarget[1],
          nextTarget[2] + screenRight.z * rightShift,
        ];
        nextPos = [
          nextPos[0] + screenRight.x * rightShift,
          nextPos[1],
          nextPos[2] + screenRight.z * rightShift,
        ];
      }
    }

    if (reducedMotion) {
      camera.position.set(...nextPos);
      controls.target.set(...nextTarget);
      controls.update();
      invalidate();
      return;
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
      duration: cameraMode === 'extracted' ? 1.15 : 0.9,
      ease: 'power3.out',
      onUpdate: () => {
        camera.position.set(proxy.cx, proxy.cy, proxy.cz);
        controls.target.set(proxy.tx, proxy.ty, proxy.tz);
        controls.update();
        invalidate();
      },
      onComplete: () => {
        tweenRef.current = null;
        invalidate();
      },
    });

    return () => {
      killActiveTween();
    };
  }, [isExplore, camera, cameraMode, floor, floorExtracted, reducedMotion, resetCounter, size.width, tower, invalidate]);

  useEffect(() => {
    const dom = gl.domElement;
    dom.style.touchAction = 'pan-y';
    const onWheelCapture = (ev: WheelEvent) => {
      if (controlsRef.current) {
        controlsRef.current.enableZoom = ev.ctrlKey || ev.metaKey;
      }
    };
    dom.addEventListener('wheel', onWheelCapture, { capture: true, passive: true });
    const detachScroll = attachFullScreenCanvasWheelScroll(dom);
    return () => {
      detachScroll();
      dom.removeEventListener('wheel', onWheelCapture, { capture: true });
    };
  }, [gl]);

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enabled={isExplore}
      enableDamping
      dampingFactor={0.075}
      enableZoom={false}
      enablePan={false}
      minDistance={28}
      maxDistance={460}
      maxPolarAngle={Math.PI * 0.48}
      onStart={() => {
        userInterruptedRef.current = true;
        killActiveTween();
      }}
    />
  );
}

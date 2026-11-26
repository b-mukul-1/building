import { useEffect, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import gsap from 'gsap';
import { getTowerRecord, useElevateStore } from '../store/useElevateStore';
import { FLOOR_BASE_Y, FLOOR_HEIGHT_STEP } from './materials';

export function CameraRig() {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const tweenRef = useRef<gsap.core.Tween | null>(null);
  const { camera, size } = useThree();

  const tower = useElevateStore((s) => s.tower);
  const floor = useElevateStore((s) => s.floor);
  const cameraMode = useElevateStore((s) => s.cameraMode);
  const reducedMotion = useElevateStore((s) => s.reducedMotion);
  const resetCounter = useElevateStore((s) => s.resetCounter);

  const killActiveTween = () => {
    if (tweenRef.current) {
      tweenRef.current.kill();
      tweenRef.current = null;
    }
  };

  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;

    killActiveTween();

    const isCompactViewport = size.width < 680;
    const distanceScale = isCompactViewport ? 1.24 : 1;

    let nextPos: [number, number, number];
    let nextTarget: [number, number, number];

    if (cameraMode === 'tower') {
      const record = getTowerRecord(tower);
      const [tx, tz] = record.schematicPosition;
      const focusY = Math.max(8, floor * FLOOR_HEIGHT_STEP + FLOOR_BASE_Y);
      nextTarget = [tx, focusY * 0.65, tz];
      nextPos = [
        tx + 34 * distanceScale,
        focusY * 0.8 + 18,
        tz + 38 * distanceScale,
      ];
    } else {
      nextTarget = [0, 16, 0];
      nextPos = [88 * distanceScale, 86 * distanceScale, 110 * distanceScale];
    }

    if (reducedMotion) {
      camera.position.set(...nextPos);
      controls.target.set(...nextTarget);
      controls.update();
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
  }, [camera, cameraMode, tower, resetCounter, reducedMotion, size.width]);

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      enableZoom={false}
      minPolarAngle={0.15}
      maxPolarAngle={1.48}
      onStart={killActiveTween}
    />
  );
}

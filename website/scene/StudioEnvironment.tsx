import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';

/**
 * Procedural zero-network PMREM Image-Based Lighting (IBL) environment rig.
 * Generates soft studio/sky hemisphere reflections on GPU so brushed metals, architectural glass,
 * veined stone, and water surfaces exhibit realistic specular depth without external HDR downloads.
 */
export function StudioEnvironment({
  mood = 'daylight',
  intensity = 0.72,
}: {
  mood?: 'daylight' | 'dusk' | 'evening' | 'nighttime' | 'morning' | 'afternoon' | 'sunset';
  intensity?: number;
}) {
  const { gl, scene } = useThree();

  useEffect(() => {
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure =
      mood === 'nighttime' || mood === 'dusk' ? 0.96 : mood === 'sunset' ? 1.05 : 1.08;
  }, [gl, mood]);

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    pmrem.compileEquirectangularShader();

    const envScene = new THREE.Scene();
    const isDark = mood === 'nighttime' || mood === 'dusk';
    const isWarm = mood === 'sunset' || mood === 'evening';

    envScene.background = new THREE.Color(
      isDark ? '#0f1624' : isWarm ? '#3a2b22' : '#96acc2',
    );

    // Overhead skylight card
    const topMat = new THREE.MeshBasicMaterial({
      color: isDark ? '#2a3a58' : isWarm ? '#f5cfa0' : '#f4f8fc',
      side: THREE.DoubleSide,
    });
    const topPanel = new THREE.Mesh(new THREE.PlaneGeometry(18, 18), topMat);
    topPanel.position.set(0, 8, 0);
    topPanel.rotation.x = Math.PI * 0.5;
    envScene.add(topPanel);

    // Horizon warm sun bounce softbox
    const sideMat = new THREE.MeshBasicMaterial({
      color: isDark ? '#544637' : isWarm ? '#ffae6e' : '#fff0d8',
      side: THREE.DoubleSide,
    });
    const sidePanel = new THREE.Mesh(new THREE.PlaneGeometry(16, 7), sideMat);
    sidePanel.position.set(8, 2.5, -8);
    sidePanel.lookAt(0, 0, 0);
    envScene.add(sidePanel);

    // Cool fill softbox opposite key
    const coolMat = new THREE.MeshBasicMaterial({
      color: isDark ? '#1a273d' : '#bed4e8',
      side: THREE.DoubleSide,
    });
    const coolPanel = new THREE.Mesh(new THREE.PlaneGeometry(16, 8), coolMat);
    coolPanel.position.set(-9, 3.0, 9);
    coolPanel.lookAt(0, 0, 0);
    envScene.add(coolPanel);

    // Ground bounce card
    const groundMat = new THREE.MeshBasicMaterial({
      color: isDark ? '#141210' : '#4a4339',
      side: THREE.DoubleSide,
    });
    const groundPanel = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), groundMat);
    groundPanel.position.set(0, -6, 0);
    groundPanel.rotation.x = -Math.PI * 0.5;
    envScene.add(groundPanel);

    const envRT = pmrem.fromScene(envScene, 0.045);
    const prevEnv = scene.environment;
    scene.environment = envRT.texture;
    if ('environmentIntensity' in scene) {
      (scene as THREE.Scene & { environmentIntensity: number }).environmentIntensity = intensity;
    }

    return () => {
      if (scene.environment === envRT.texture) {
        scene.environment = prevEnv;
      }
      topPanel.geometry.dispose();
      topMat.dispose();
      sidePanel.geometry.dispose();
      sideMat.dispose();
      coolPanel.geometry.dispose();
      coolMat.dispose();
      groundPanel.geometry.dispose();
      groundMat.dispose();
      envRT.dispose();
      pmrem.dispose();
    };
  }, [gl, scene, mood, intensity]);

  return null;
}

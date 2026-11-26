import * as THREE from 'three';
import { resolveFinishOption } from '../data/interiorThemes';
import type { FinishSelection } from '../data/types';

const canvasTextureCache = new Map<string, THREE.CanvasTexture>();
const bumpTextureCache = new Map<string, THREE.CanvasTexture>();

function getOrCreateBumpTexture(
  pattern: 'marble' | 'wood' | 'stone' | 'weave' | undefined,
): THREE.CanvasTexture | null {
  if (!pattern || typeof document === 'undefined') return null;
  const existing = bumpTextureCache.get(pattern);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);

  if (pattern === 'wood') {
    for (let y = 0; y < 256; y += 32) {
      ctx.fillStyle = '#404040';
      ctx.fillRect(0, y, 256, 2);
      ctx.fillStyle = '#929292';
      for (let g = 4; g < 30; g += 5) {
        ctx.fillRect(0, y + g, 256, 1);
      }
    }
  } else if (pattern === 'marble') {
    ctx.strokeStyle = '#6c6c6c';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 8; i += 1) {
      ctx.beginPath();
      const y0 = i * 32;
      ctx.moveTo(0, y0);
      ctx.bezierCurveTo(84, y0 + 16, 172, y0 - 16, 256, y0 + 12);
      ctx.stroke();
    }
  } else if (pattern === 'stone') {
    for (let i = 0; i < 360; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? '#9c9c9c' : '#646464';
      ctx.fillRect((i * 53) % 254, (i * 97) % 254, 2, 2);
    }
  } else if (pattern === 'weave') {
    ctx.fillStyle = '#a0a0a0';
    for (let i = 0; i < 256; i += 6) {
      ctx.fillRect(i, 0, 2, 256);
      ctx.fillRect(0, i, 256, 2);
    }
  }

  const bump = new THREE.CanvasTexture(canvas);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(3, 3);
  bump.needsUpdate = true;
  bumpTextureCache.set(pattern, bump);
  return bump;
}

function getOrCreateProceduralTexture(
  pattern: 'marble' | 'wood' | 'stone' | 'weave' | undefined,
  primaryHex: string,
  secondaryHex?: string,
): THREE.CanvasTexture | null {
  if (!pattern || typeof document === 'undefined') return null;
  const key = `${pattern}:${primaryHex}:${secondaryHex ?? ''}`;
  const existing = canvasTextureCache.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = primaryHex;
  ctx.fillRect(0, 0, 256, 256);
  const accent = secondaryHex ?? primaryHex;

  if (pattern === 'marble') {
    ctx.strokeStyle = accent;
    ctx.globalAlpha = 0.24;
    for (let i = 0; i < 9; i += 1) {
      ctx.lineWidth = (i % 3) + 0.8;
      ctx.beginPath();
      const y0 = i * 28;
      ctx.moveTo(0, y0);
      ctx.bezierCurveTo(84, y0 + 18, 172, y0 - 16, 256, y0 + 14);
      ctx.stroke();
    }
  } else if (pattern === 'wood') {
    ctx.fillStyle = accent;
    for (let y = 0; y < 256; y += 32) {
      ctx.globalAlpha = y % 64 === 0 ? 0.16 : 0.08;
      ctx.fillRect(0, y, 256, 2);
      ctx.globalAlpha = 0.07;
      for (let g = 4; g < 30; g += 6) {
        ctx.fillRect(0, y + g, 256, 1);
      }
    }
  } else if (pattern === 'stone') {
    ctx.fillStyle = accent;
    for (let i = 0; i < 240; i += 1) {
      ctx.globalAlpha = (i % 5) * 0.03 + 0.03;
      const rx = (i * 53) % 254;
      const ry = (i * 97) % 254;
      ctx.fillRect(rx, ry, 2 + (i % 2), 2);
    }
  } else if (pattern === 'weave') {
    ctx.fillStyle = accent;
    ctx.globalAlpha = 0.14;
    for (let i = 0; i < 256; i += 8) {
      ctx.fillRect(i, 0, 2, 256);
      ctx.fillRect(0, i, 256, 2);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  canvasTextureCache.set(key, tex);
  return tex;
}

/**
 * Applies all 7 customizable interior finish channels onto a cloned Type 3C glTF scene
 * (`elevate_apartment_3c.glb`) across both the Blueprint-to-Reality Studio and the Walkthrough.
 */
export function applyFinishesToApartmentScene(root: THREE.Object3D, finishes: FinishSelection): void {
  const floorOpt = resolveFinishOption('flooring', finishes.flooring);
  const furnOpt = resolveFinishOption('furnitureStyle', finishes.furnitureStyle);
  const wallOpt = resolveFinishOption('wallColor', finishes.wallColor);
  const cabOpt = resolveFinishOption('cabinetry', finishes.cabinetry);
  const counterOpt = resolveFinishOption('countertop', finishes.countertop);
  const curtainOpt = resolveFinishOption('curtains', finishes.curtains);
  const lightOpt = resolveFinishOption('lighting', finishes.lighting);

  const floorTex = getOrCreateProceduralTexture(floorOpt.pattern, floorOpt.albedoHex, floorOpt.secondaryHex);
  const floorBump = getOrCreateBumpTexture(floorOpt.pattern);
  const counterTex = getOrCreateProceduralTexture(counterOpt.pattern, counterOpt.albedoHex, counterOpt.secondaryHex);
  const counterBump = getOrCreateBumpTexture(counterOpt.pattern);
  const cabTex = getOrCreateProceduralTexture(cabOpt.pattern, cabOpt.albedoHex, cabOpt.secondaryHex);
  const cabBump = getOrCreateBumpTexture(cabOpt.pattern);
  const fabricTex = getOrCreateProceduralTexture(furnOpt.pattern, furnOpt.albedoHex, furnOpt.secondaryHex);
  const fabricBump = getOrCreateBumpTexture(furnOpt.pattern);

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];

    mats.forEach((m) => {
      if (!m) return;
      const mat = m as THREE.MeshStandardMaterial;
      const name = mat.name || '';

      if (name === 'Mat_BottochinoMarble') {
        mat.color.set(floorOpt.albedoHex);
        mat.roughness = floorOpt.roughness;
        mat.metalness = floorOpt.metalness;
        mat.map = floorTex;
        mat.bumpMap = floorBump;
        mat.bumpScale = floorOpt.pattern === 'wood' ? 0.015 : 0.006;
        mat.envMapIntensity = 1.05;
        mat.needsUpdate = true;
      } else if (name === 'Mat_EuropeanOak') {
        const bedFloorHex =
          floorOpt.id === 'charcoal_slate'
            ? '#474548'
            : floorOpt.id === 'nordic_ash'
              ? '#cdb496'
              : floorOpt.id === 'statuario_pearl'
                ? '#7a583f'
                : '#8f6944';
        mat.color.set(bedFloorHex);
        mat.roughness = Math.max(0.32, floorOpt.roughness);
        mat.bumpMap = getOrCreateBumpTexture('wood');
        mat.bumpScale = 0.014;
        mat.needsUpdate = true;
      } else if (name === 'Mat_AptWallInt' || name === 'Mat_AptWallExt') {
        mat.color.set(wallOpt.albedoHex);
        mat.roughness = wallOpt.roughness;
        mat.envMapIntensity = 0.65;
      } else if (name === 'Mat_TaupeLacquer') {
        mat.color.set(cabOpt.albedoHex);
        mat.roughness = cabOpt.roughness;
        mat.metalness = cabOpt.metalness;
        mat.map = cabTex;
        mat.bumpMap = cabBump;
        mat.bumpScale = 0.008;
        mat.needsUpdate = true;
      } else if (name === 'Mat_CalacattaQuartz') {
        mat.color.set(counterOpt.albedoHex);
        mat.roughness = counterOpt.roughness;
        mat.metalness = counterOpt.metalness;
        mat.map = counterTex;
        mat.bumpMap = counterBump;
        mat.bumpScale = 0.005;
        mat.envMapIntensity = 1.15;
        mat.needsUpdate = true;
      } else if (name === 'Mat_BoucleLinen') {
        mat.color.set(furnOpt.albedoHex);
        mat.roughness = furnOpt.roughness;
        mat.metalness = furnOpt.metalness;
        mat.map = fabricTex;
        mat.bumpMap = fabricBump;
        mat.bumpScale = 0.018;
        mat.needsUpdate = true;
      } else if (name === 'Mat_SageVelvet') {
        mat.color.set(furnOpt.secondaryHex ?? '#4f5d4e');
        mat.roughness = Math.min(0.92, furnOpt.roughness + 0.04);
      } else if (name === 'Mat_AmericanWalnut') {
        mat.color.set(furnOpt.trimHex ?? cabOpt.albedoHex);
      } else if (name === 'Mat_SheerCurtain') {
        mat.color.set(curtainOpt.albedoHex);
        mat.roughness = curtainOpt.roughness;
        mat.userData.baseOpacity = curtainOpt.opacity ?? 0.82;
        mat.opacity = mat.userData.baseOpacity;
        mat.transparent = true;
      } else if (name === 'Mat_BrushedBronze') {
        mat.color.set(
          furnOpt.id === 'timeless_luxury'
            ? '#b59352'
            : furnOpt.id === 'midnight_residence'
              ? '#4b5059'
              : '#5e4c3a',
        );
      } else if (name === 'Mat_WarmBrassLamp') {
        const isWarm = lightOpt.lightPreset === 'evening';
        mat.emissive.set(isWarm ? '#ffca7a' : '#ffe8c2');
        mat.emissiveIntensity = (lightOpt.warmLampIntensity ?? 1.2) * 0.65;
      }
    });
  });
}

import * as THREE from 'three';
import { resolveFinishOption } from '../data/interiorThemes';
import type { FinishSelection } from '../data/types';
import { getHardwareProfile } from '../utils/deviceTier';
import { getSharedPbrTexture } from './masterMaterialEngine';

const canvasTextureCache = new Map<string, THREE.CanvasTexture>();
const bumpTextureCache = new Map<string, THREE.CanvasTexture>();

function applyPbrSet(
  mat: THREE.MeshStandardMaterial,
  folder: string | null,
  opts: { repeat?: number; normalScale?: number; includeColor?: boolean; onLoaded?: () => void } = {},
): boolean {
  if (!folder) return false;
  const repeat = opts.repeat ?? 2;
  const includeColor = opts.includeColor ?? true;
  const base = `/assets/textures/pbr/${folder}`;
  const markDirty = () => {
    mat.needsUpdate = true;
    opts.onLoaded?.();
  };
  let anyAttached = false;
  const hw = getHardwareProfile();
  if (includeColor) {
    const col = getSharedPbrTexture(`${base}/color.webp`, { isColor: true, repeat }, markDirty);
    if (col) {
      mat.map = col;
      anyAttached = true;
    }
  }
  if (!hw.skipNormalRoughnessMaps) {
    const norm = getSharedPbrTexture(`${base}/normal.webp`, { isColor: false, repeat }, markDirty);
    if (norm) {
      mat.normalMap = norm;
      const ns = opts.normalScale ?? 0.35;
      mat.normalScale = new THREE.Vector2(ns, ns);
      mat.bumpMap = null;
      anyAttached = true;
    }
    const rough = getSharedPbrTexture(`${base}/roughness.webp`, { isColor: false, repeat }, markDirty);
    if (rough) {
      mat.roughnessMap = rough;
      anyAttached = true;
    }
  }
  return anyAttached;
}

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

const swWebGLCache = new WeakMap<THREE.WebGLRenderer, boolean>();

/**
 * Returns true when running on a CPU software WebGL rasterizer (e.g. SwiftShader/llvmpipe)
 * so demanding idle loops and DPR can pace cleanly without starving hardware GPUs.
 */
export function isSoftwareWebGL(gl: THREE.WebGLRenderer): boolean {
  const cached = swWebGLCache.get(gl);
  if (cached !== undefined) return cached;
  let isSw = false;
  try {
    const rawGl = gl.getContext();
    const dbg = rawGl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = dbg ? String(rawGl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
    isSw = /swiftshader|llvmpipe|software|mesa offscreen/i.test(rendererStr);
  } catch {
    isSw = false;
  }
  swWebGLCache.set(gl, isSw);
  return isSw;
}

/**
 * Converts physical transmission glazing (e.g. `Mat_ClearArchGlass`) to crisp specular
 * alpha transparency so Three.js skips full-screen transmission FBO double-scene + mipmap blur passes.
 */
export function normalizeArchitecturalGlass(material: THREE.Material): void {
  const phys = material as THREE.MeshPhysicalMaterial;
  if (typeof phys.transmission === 'number' && phys.transmission > 0) {
    phys.transmission = 0;
    phys.thickness = 0;
    phys.transparent = true;
    phys.opacity = 0.24;
    phys.roughness = 0.04;
    phys.metalness = 0.12;
    phys.envMapIntensity = 1.65;
    phys.depthWrite = false;
  }
}

/**
 * Applies all 7 customizable interior finish channels onto a cloned Type 3C glTF scene
 * (`elevate_apartment_3c.glb`) across both the Blueprint-to-Reality Studio and the Walkthrough.
 */
export function applyFinishesToApartmentScene(
  root: THREE.Object3D,
  finishes: FinishSelection,
  onTextureLoaded?: () => void,
): void {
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

  const seenMaterials = new Set<string>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];

    mats.forEach((m) => {
      if (!m || seenMaterials.has(m.uuid)) return;
      seenMaterials.add(m.uuid);
      const mat = m as THREE.MeshStandardMaterial;
      const name = mat.name || '';

      if (name === 'Mat_BottochinoMarble') {
        mat.color.set(floorOpt.albedoHex);
        mat.roughness = floorOpt.roughness;
        mat.metalness = floorOpt.metalness;
        const folder =
          floorOpt.id === 'charcoal_slate'
            ? 'slate_tile'
            : floorOpt.id === 'nordic_ash'
              ? 'european_oak'
              : floorOpt.id === 'statuario_pearl'
                ? 'calacatta_marble'
                : 'botticino_marble';
        const hasPbr = applyPbrSet(mat, folder, {
          repeat: floorOpt.pattern === 'wood' || floorOpt.pattern === 'stone' ? 3 : 2,
          normalScale: floorOpt.pattern === 'wood' ? 0.36 : 0.22,
          onLoaded: onTextureLoaded,
        });
        if (!hasPbr) {
          mat.map = floorTex;
          mat.bumpMap = floorBump;
          mat.bumpScale = floorOpt.pattern === 'wood' ? 0.015 : 0.006;
        }
        mat.envMapIntensity = 1.08;
        mat.needsUpdate = true;
      } else if (name === 'Mat_EuropeanOak') {
        const bedFloorHex =
          floorOpt.id === 'charcoal_slate'
            ? '#474548'
            : floorOpt.id === 'nordic_ash'
              ? '#cdb496'
              : floorOpt.id === 'statuario_pearl'
                ? '#c8a982'
                : '#b89468';
        mat.color.set(bedFloorHex);
        mat.roughness = Math.max(0.32, floorOpt.roughness);
        const hasPbr = applyPbrSet(mat, floorOpt.id === 'charcoal_slate' ? 'slate_tile' : 'european_oak', {
          repeat: 3,
          normalScale: 0.38,
          onLoaded: onTextureLoaded,
        });
        if (!hasPbr) {
          mat.bumpMap = getOrCreateBumpTexture('wood');
          mat.bumpScale = 0.014;
        }
        mat.envMapIntensity = 0.92;
        mat.needsUpdate = true;
      } else if (name === 'Mat_AptWallInt' || name === 'Mat_AptWallExt') {
        mat.color.set(wallOpt.albedoHex);
        mat.roughness = wallOpt.roughness;
        applyPbrSet(mat, 'white_plaster', { repeat: 2, normalScale: 0.16, includeColor: false, onLoaded: onTextureLoaded });
        mat.envMapIntensity = 0.72;
        mat.needsUpdate = true;
      } else if (name === 'Mat_TaupeLacquer') {
        mat.color.set(cabOpt.albedoHex);
        mat.roughness = cabOpt.roughness;
        mat.metalness = cabOpt.metalness;
        if (cabOpt.pattern === 'wood') {
          const woodFolder = cabOpt.id === 'pale_ash_matte' ? 'european_oak' : 'american_walnut';
          if (!applyPbrSet(mat, woodFolder, { repeat: 2, normalScale: 0.32, onLoaded: onTextureLoaded })) {
            mat.map = cabTex;
            mat.bumpMap = cabBump;
            mat.bumpScale = 0.008;
          }
        } else {
          mat.map = null;
          mat.normalMap = null;
          applyPbrSet(mat, 'white_plaster', { repeat: 2, normalScale: 0.06, includeColor: false, onLoaded: onTextureLoaded });
        }
        mat.envMapIntensity = 0.95;
        mat.needsUpdate = true;
      } else if (name === 'Mat_CalacattaQuartz') {
        mat.color.set(counterOpt.albedoHex);
        mat.roughness = counterOpt.roughness;
        mat.metalness = counterOpt.metalness;
        const cFolder = counterOpt.pattern === 'stone' ? 'travertine' : 'calacatta_marble';
        if (!applyPbrSet(mat, cFolder, { repeat: 2, normalScale: 0.24, onLoaded: onTextureLoaded })) {
          mat.map = counterTex;
          mat.bumpMap = counterBump;
          mat.bumpScale = 0.005;
        }
        mat.envMapIntensity = 1.18;
        mat.needsUpdate = true;
      } else if (name === 'Mat_BoucleLinen') {
        mat.color.set(furnOpt.albedoHex);
        mat.roughness = furnOpt.roughness;
        mat.metalness = furnOpt.metalness;
        if (!applyPbrSet(mat, 'boucle_linen', { repeat: 4, normalScale: 0.44, onLoaded: onTextureLoaded })) {
          mat.map = fabricTex;
          mat.bumpMap = fabricBump;
          mat.bumpScale = 0.018;
        }
        mat.envMapIntensity = 0.68;
        mat.needsUpdate = true;
      } else if (name === 'Mat_SageVelvet') {
        mat.color.set(furnOpt.secondaryHex ?? '#4f5d4e');
        mat.roughness = Math.min(0.92, furnOpt.roughness + 0.04);
        applyPbrSet(mat, 'boucle_linen', { repeat: 5, normalScale: 0.32, includeColor: false, onLoaded: onTextureLoaded });
        mat.needsUpdate = true;
      } else if (name === 'Mat_AmericanWalnut') {
        const walnutTint =
          furnOpt.id === 'nordic_serenity'
            ? '#e5d4be'
            : furnOpt.id === 'timeless_luxury'
              ? '#deb887'
              : furnOpt.id === 'midnight_residence'
                ? '#7e7670'
                : '#c6a484';
        mat.color.set(walnutTint);
        mat.roughness = 0.36;
        applyPbrSet(mat, 'american_walnut', { repeat: 2, normalScale: 0.34, onLoaded: onTextureLoaded });
        mat.envMapIntensity = 1.24;
        mat.needsUpdate = true;
      } else if (name === 'Mat_SheerCurtain') {
        mat.color.set(curtainOpt.albedoHex);
        mat.roughness = curtainOpt.roughness;
        mat.userData.baseOpacity = curtainOpt.opacity ?? 0.82;
        mat.opacity = mat.userData.baseOpacity;
        mat.transparent = true;
      } else if (name === 'Mat_BrushedBronze') {
        mat.color.set(
          furnOpt.id === 'timeless_luxury'
            ? '#c4a265'
            : furnOpt.id === 'midnight_residence'
              ? '#6e737c'
              : '#8d7252',
        );
        mat.roughness = 0.28;
        mat.metalness = 0.72;
        mat.envMapIntensity = 1.55;
      } else if (name === 'Mat_WarmBrassLamp') {
        const isWarm = lightOpt.lightPreset === 'evening';
        mat.emissive.set(isWarm ? '#ffca7a' : '#ffe8c2');
        mat.emissiveIntensity = (lightOpt.warmLampIntensity ?? 1.2) * 0.65;
      }
    });
  });
}

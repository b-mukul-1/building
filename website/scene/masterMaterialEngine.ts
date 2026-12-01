import * as THREE from 'three';
import type { LightingMode } from '../data/types';
import { getHardwareProfile } from '../utils/deviceTier';

export interface PbrChannelUrls {
  color?: string;
  normal?: string;
  roughness?: string;
  emissive?: string;
  repeat?: number;
  roughnessScalar?: number;
  metalnessScalar?: number;
  envIntensity?: number;
  normalScale?: number;
}

const sharedTextureCache = new Map<string, THREE.Texture>();
const pendingTextureCallbacks = new Map<string, Array<(t: THREE.Texture) => void>>();
const sharedLoader = typeof window !== 'undefined' ? new THREE.TextureLoader() : null;

export function getSharedPbrTexture(
  url: string,
  opts: { isColor?: boolean; repeat?: number; flipY?: boolean } = {},
  onReady?: (tex: THREE.Texture) => void,
): THREE.Texture | null {
  if (!sharedLoader || typeof document === 'undefined') return null;
  const repeat = opts.repeat ?? 1;
  const isColor = opts.isColor ?? true;
  const flipY = opts.flipY ?? false;
  const key = `${url}|${repeat}|${isColor ? 'srgb' : 'lin'}|${flipY ? '1' : '0'}`;

  const existing = sharedTextureCache.get(key);
  if (existing) {
    if (onReady && existing.image) onReady(existing);
    else if (onReady) {
      const q = pendingTextureCallbacks.get(key);
      if (q) q.push(onReady);
    }
    return existing;
  }

  const callbacks: Array<(t: THREE.Texture) => void> = onReady ? [onReady] : [];
  pendingTextureCallbacks.set(key, callbacks);

  const tex = sharedLoader.load(
    url,
    (loaded) => {
      const q = pendingTextureCallbacks.get(key) ?? [];
      pendingTextureCallbacks.delete(key);
      for (const cb of q) cb(loaded);
    },
    undefined,
    () => {
      pendingTextureCallbacks.delete(key);
    },
  );
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.flipY = flipY;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  sharedTextureCache.set(key, tex);
  return tex;
}

const EXTERIOR_PBR_RECIPES: Record<string, PbrChannelUrls> = {
  Mat_IvoryPlaster: {
    color: '/assets/textures/pbr/white_plaster/color.webp',
    normal: '/assets/textures/pbr/white_plaster/normal.webp',
    roughness: '/assets/textures/pbr/white_plaster/roughness.webp',
    repeat: 1,
    roughnessScalar: 0.72,
    normalScale: 0.45,
    envIntensity: 0.78,
  },
  Mat_TravertineStone: {
    color: '/assets/textures/pbr/travertine/color.webp',
    normal: '/assets/textures/pbr/travertine/normal.webp',
    roughness: '/assets/textures/pbr/travertine/roughness.webp',
    repeat: 1,
    roughnessScalar: 0.58,
    normalScale: 0.72,
    envIntensity: 0.92,
  },
  Mat_PaverStone: {
    color: '/assets/textures/pbr/courtyard_pavers/color.webp',
    normal: '/assets/textures/pbr/courtyard_pavers/normal.webp',
    roughness: '/assets/textures/pbr/courtyard_pavers/roughness.webp',
    repeat: 2,
    roughnessScalar: 0.74,
    normalScale: 0.55,
    envIntensity: 0.78,
  },
  Mat_StiltStone: {
    color: '/assets/textures/pbr/slate_tile/color.webp',
    normal: '/assets/textures/pbr/slate_tile/normal.webp',
    roughness: '/assets/textures/pbr/slate_tile/roughness.webp',
    repeat: 1,
    roughnessScalar: 0.74,
    normalScale: 0.45,
    envIntensity: 0.72,
  },
  Mat_TimberDeck: {
    color: '/assets/textures/pbr/american_walnut/color.webp',
    normal: '/assets/textures/pbr/american_walnut/normal.webp',
    roughness: '/assets/textures/pbr/american_walnut/roughness.webp',
    repeat: 2,
    roughnessScalar: 0.52,
    normalScale: 0.58,
    envIntensity: 0.90,
  },
  Mat_PoolMosaic: {
    color: '/assets/textures/pbr/pool_mosaic/color.webp',
    normal: '/assets/textures/pbr/pool_mosaic/normal.webp',
    roughness: '/assets/textures/pbr/pool_mosaic/roughness.webp',
    repeat: 2,
    roughnessScalar: 0.28,
    normalScale: 0.45,
    envIntensity: 1.05,
  },
  Mat_WaterSurface: {
    normal: '/assets/textures/pbr/water_ripple/normal.webp',
    roughnessScalar: 0.045,
    metalnessScalar: 0.16,
    envIntensity: 1.55,
  },
  Mat_LawnTurf: {
    color: '/assets/textures/pbr/grass_turf/color.webp',
    normal: '/assets/textures/pbr/grass_turf/normal.webp',
    repeat: 1,
    roughnessScalar: 0.88,
    normalScale: 0.45,
    envIntensity: 0.55,
  },
  Mat_SportsTurf: {
    color: '/assets/textures/pbr/grass_turf/color.webp',
    normal: '/assets/textures/pbr/grass_turf/normal.webp',
    repeat: 1,
    roughnessScalar: 0.82,
    normalScale: 0.35,
  },
  Mat_AsphaltRoad: {
    color: '/assets/textures/pbr/asphalt/color.webp',
    normal: '/assets/textures/pbr/asphalt/normal.webp',
    roughness: '/assets/textures/pbr/asphalt/roughness.webp',
    repeat: 1,
    roughnessScalar: 0.84,
    normalScale: 0.50,
    envIntensity: 0.65,
  },
  Mat_CityArterial: {
    color: '/assets/textures/pbr/asphalt/color.webp',
    normal: '/assets/textures/pbr/asphalt/normal.webp',
    repeat: 2,
    roughnessScalar: 0.82,
    normalScale: 0.42,
  },
  Mat_Sector59Street: {
    color: '/assets/textures/pbr/asphalt/color.webp',
    normal: '/assets/textures/pbr/asphalt/normal.webp',
    repeat: 2,
    roughnessScalar: 0.84,
    normalScale: 0.40,
  },
  Mat_CityPlains: {
    color: '/assets/textures/pbr/grass_turf/color.webp',
    normal: '/assets/textures/pbr/grass_turf/normal.webp',
    repeat: 2,
    roughnessScalar: 0.94,
    normalScale: 0.35,
    envIntensity: 0.42,
  },
  Mat_AravalliRidge: {
    color: '/assets/textures/pbr/grass_turf/color.webp',
    normal: '/assets/textures/pbr/grass_turf/normal.webp',
    repeat: 2,
    roughnessScalar: 0.90,
    normalScale: 0.52,
    envIntensity: 0.48,
  },
  Mat_Sector59Ground: {
    color: '/assets/textures/pbr/grass_turf/color.webp',
    normal: '/assets/textures/pbr/grass_turf/normal.webp',
    repeat: 2,
    roughnessScalar: 0.92,
    normalScale: 0.42,
    envIntensity: 0.50,
  },
  Mat_ContextHighrise: {
    color: '/assets/textures/pbr/white_plaster/color.webp',
    normal: '/assets/textures/pbr/white_plaster/normal.webp',
    repeat: 1,
    roughnessScalar: 0.66,
    normalScale: 0.38,
  },
  Mat_ContextMidrise: {
    color: '/assets/textures/pbr/travertine/color.webp',
    normal: '/assets/textures/pbr/travertine/normal.webp',
    repeat: 1,
    roughnessScalar: 0.72,
    normalScale: 0.40,
  },
};

function createWaterRippleNormalTex(): THREE.CanvasTexture | null {
  const key = '__water_ripple_normal__';
  const existing = sharedTextureCache.get(key) as THREE.CanvasTexture | undefined;
  if (existing) return existing;
  if (typeof document === 'undefined') return null;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const imgData = ctx.createImageData(256, 256);
  for (let y = 0; y < 256; y += 1) {
    for (let x = 0; x < 256; x += 1) {
      const u = (x / 256) * Math.PI * 2;
      const v = (y / 256) * Math.PI * 2;
      const dx = Math.cos(u * 4 + v * 2) * 0.25 + Math.cos(u * 9 - v * 5) * 0.14;
      const dy = Math.sin(v * 5 - u * 3) * 0.25 + Math.sin(v * 8 + u * 6) * 0.14;
      const idx = (y * 256 + x) * 4;
      imgData.data[idx] = Math.round((dx * 0.5 + 0.5) * 255);
      imgData.data[idx + 1] = Math.round((dy * 0.5 + 0.5) * 255);
      imgData.data[idx + 2] = 248;
      imgData.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(imgData, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.colorSpace = THREE.NoColorSpace;
  sharedTextureCache.set(key, tex);
  return tex;
}

/**
 * Hydrates exterior glTF StandardMaterials (Towers, Courtyard, Roads, Sector 59, City DEM)
 * with cached 512px CC0 Poly Haven / ambientCG WebP maps & organic twilight window emissives.
 */
export function applyExteriorPBRMaterials(
  root: THREE.Object3D,
  lightingMode: LightingMode = 'daylight',
  onTextureLoaded?: () => void,
): void {
  const seenMaterials = new Set<string>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];

    mats.forEach((m) => {
      if (!m || seenMaterials.has(m.uuid)) return;
      seenMaterials.add(m.uuid);
      const std = m as THREE.MeshStandardMaterial;
      const name = std.name || '';

      if (name === 'Mat_ContextCommercial') {
        const isDusk = lightingMode === 'dusk';
        std.map = null;
        std.emissiveMap = null;
        std.roughnessMap = null;
        std.color.set(isDusk ? '#6b7e90' : '#bcc9d3');
        std.emissive.set(isDusk ? '#4a5d6e' : '#6c7e8c');
        std.emissiveIntensity = isDusk ? 0.35 : 0.24;
        std.roughness = isDusk ? 0.18 : 0.26;
        std.metalness = 0.14;
        std.envMapIntensity = 1.4;
        std.needsUpdate = true;
        return;
      }

      if (name === 'Mat_ArchGlass') {
        const isDusk = lightingMode === 'dusk';
        if (std.userData.pbrLightingMode === lightingMode && std.userData.pbrArchBound) {
          return;
        }
        const winCol = getSharedPbrTexture('/assets/textures/pbr/facade_windows/color.webp', {
          isColor: true,
          repeat: 1,
        }, () => {
          std.needsUpdate = true;
          onTextureLoaded?.();
        });
        const winEm = getSharedPbrTexture('/assets/textures/pbr/facade_windows/emissive.webp', {
          isColor: true,
          repeat: 1,
        }, () => {
          std.needsUpdate = true;
          onTextureLoaded?.();
        });
        const winRough = getSharedPbrTexture('/assets/textures/pbr/facade_windows/roughness.webp', {
          isColor: false,
          repeat: 1,
        }, () => {
          std.needsUpdate = true;
          onTextureLoaded?.();
        });
        // Keep diffuse/emissive/roughness maps permanently bound across lighting presets so
        // dusk <-> daylight transitions only mutate uniform scalars and never recompile WebGL shaders.
        const hw = getHardwareProfile();
        const hadBoundMaps = Boolean(std.userData.pbrArchBound);
        if (winCol && std.map !== winCol) std.map = winCol;
        if (winEm && std.emissiveMap !== winEm) std.emissiveMap = winEm;
        if (!hw.skipNormalRoughnessMaps && winRough && std.roughnessMap !== winRough) {
          std.roughnessMap = winRough;
        }
        if (isDusk) {
          std.emissive.set('#ffc884');
          std.emissiveIntensity = 1.35;
          std.color.set('#8ba2b4');
          std.roughness = 0.09;
          std.metalness = 0.38;
        } else {
          std.emissive.set('#4a6b82');
          std.emissiveIntensity = 0.28;
          std.color.set('#9cb6c9');
          std.roughness = 0.14;
          std.metalness = 0.22;
        }
        std.envMapIntensity = 1.45;
        std.userData.pbrLightingMode = lightingMode;
        if (!hadBoundMaps) {
          std.userData.pbrArchBound = true;
          std.needsUpdate = true;
        }
        return;
      }

      if (name === 'Mat_WaterSurface') {
        if (std.userData.pbrHydrated) return;
        const ripple = createWaterRippleNormalTex();
        if (ripple) {
          std.normalMap = ripple;
          std.normalScale = new THREE.Vector2(0.28, 0.28);
        }
        std.roughness = 0.04;
        std.metalness = 0.16;
        std.envMapIntensity = 1.65;
        std.userData.pbrHydrated = true;
        std.needsUpdate = true;
        return;
      }

      if (name === 'Mat_BalconyGlass') {
        if (std.userData.pbrHydrated) return;
        std.roughness = 0.05;
        std.metalness = 0.14;
        std.envMapIntensity = 1.55;
        std.userData.pbrHydrated = true;
        std.needsUpdate = true;
        return;
      }

      const recipe = EXTERIOR_PBR_RECIPES[name];
      if (!recipe || std.userData.pbrHydrated) return;

      const hw = getHardwareProfile();
      if (recipe.color) {
        const cTex = getSharedPbrTexture(recipe.color, { isColor: true, repeat: recipe.repeat ?? 1 }, () => {
          std.needsUpdate = true;
          onTextureLoaded?.();
        });
        if (cTex) std.map = cTex;
      }
      if (!hw.skipNormalRoughnessMaps && recipe.normal) {
        const nTex = getSharedPbrTexture(recipe.normal, { isColor: false, repeat: recipe.repeat ?? 1 }, () => {
          std.needsUpdate = true;
          onTextureLoaded?.();
        });
        if (nTex) {
          std.normalMap = nTex;
          const ns = recipe.normalScale ?? 0.5;
          std.normalScale = new THREE.Vector2(ns, ns);
        }
      }
      if (!hw.skipNormalRoughnessMaps && recipe.roughness) {
        const rTex = getSharedPbrTexture(recipe.roughness, { isColor: false, repeat: recipe.repeat ?? 1 }, () => {
          std.needsUpdate = true;
          onTextureLoaded?.();
        });
        if (rTex) std.roughnessMap = rTex;
      }
      if (recipe.roughnessScalar !== undefined) std.roughness = recipe.roughnessScalar;
      if (recipe.metalnessScalar !== undefined) std.metalness = recipe.metalnessScalar;
      if (recipe.envIntensity !== undefined) std.envMapIntensity = recipe.envIntensity;
      std.userData.pbrHydrated = true;
      std.needsUpdate = true;
    });
  });
}

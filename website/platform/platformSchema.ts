import type { DeveloperProjectPack } from '../data/types';

/**
 * Runtime structural validator for developer project bundles imported into the Admin Console
 * or onboarded from a multi-developer CMS/SQL endpoint.
 */
export function validateDeveloperPack(raw: unknown): {
  valid: boolean;
  errors: string[];
  pack: DeveloperProjectPack | null;
} {
  const errors: string[] = [];
  if (!raw || typeof raw !== 'object') {
    return { valid: false, errors: ['Payload must be a JSON object.'], pack: null };
  }
  const obj = raw as Record<string, unknown>;
  for (const field of ['id', 'slug', 'developerName', 'projectName', 'sectorLocality', 'city'] as const) {
    if (typeof obj[field] !== 'string' || !String(obj[field]).trim()) {
      errors.push(`Missing required string field: ${field}`);
    }
  }
  if (!obj.project || typeof obj.project !== 'object') {
    errors.push('Missing project object with towers and layouts.');
  } else {
    const p = obj.project as Record<string, unknown>;
    if (!Array.isArray(p.towers) || p.towers.length === 0) {
      errors.push('project.towers must contain at least one tower.');
    }
    if (!Array.isArray(p.layouts) || p.layouts.length === 0) {
      errors.push('project.layouts must contain at least one layout.');
    }
  }
  if (!Array.isArray(obj.reraIds)) {
    errors.push('reraIds must be an array of regulator identifiers (or empty array if pending).');
  }
  if (!Array.isArray(obj.enabledThemes) || obj.enabledThemes.length === 0) {
    errors.push('enabledThemes must enable at least one interior theme.');
  }

  return {
    valid: errors.length === 0,
    errors,
    pack: errors.length === 0 ? (obj as unknown as DeveloperProjectPack) : null,
  };
}

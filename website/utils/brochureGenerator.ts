import { getThemeById, resolveFinishOption } from '../data/interiorThemes';
import type {
  DetailedLayoutRecord,
  DeveloperProjectPack,
  FinishSelection,
  InteriorThemeId,
  TowerId,
} from '../data/types';

export interface PersonalizedBrochureInput {
  clientName: string;
  advisorNote: string;
  pack: DeveloperProjectPack;
  tower: TowerId;
  floor: number;
  layout: DetailedLayoutRecord | null;
  themeId: InteriorThemeId;
  finishes: FinishSelection;
  adminPriceLabel: string;
  availabilityLabel: string;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function generatePersonalizedBrochureHtml(input: PersonalizedBrochureInput): string {
  const theme = getThemeById(input.themeId);
  const finishRows = [
    ['Flooring Surface', resolveFinishOption('flooring', input.finishes.flooring).label],
    ['Furniture & Upholstery', resolveFinishOption('furnitureStyle', input.finishes.furnitureStyle).label],
    ['Architectural Wall Finish', resolveFinishOption('wallColor', input.finishes.wallColor).label],
    ['Kitchen & Wardrobe Joinery', resolveFinishOption('cabinetry', input.finishes.cabinetry).label],
    ['Worktop Stone Spec', resolveFinishOption('countertop', input.finishes.countertop).label],
    ['Window Drapery', resolveFinishOption('curtains', input.finishes.curtains).label],
    ['Lighting Scene', resolveFinishOption('lighting', input.finishes.lighting).label],
  ];

  const layoutRooms = (input.layout?.rooms ?? [])
    .slice(0, 14)
    .map(
      (r) =>
        `<tr><td>${escapeHtml(r.name)}</td><td>${escapeHtml(r.imperial)}</td><td>${escapeHtml(r.metricMm ?? 'Brochure plate only')}</td></tr>`,
    )
    .join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(input.pack.projectName)} — Personalized Residence Dossier</title>
  <style>
    body { font-family: Georgia, 'Times New Roman', serif; margin: 40px auto; max-width: 820px; color: #1d1c1a; line-height: 1.5; }
    .head { border-bottom: 2px solid #8a734a; padding-bottom: 16px; margin-bottom: 22px; }
    .eyebrow { font-family: system-ui, sans-serif; font-size: 11px; letter-spacing: 0.14em; text-transform: uppercase; color: #7e663f; }
    h1 { font-size: 32px; font-weight: 500; margin: 6px 0 4px; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; margin-bottom: 22px; }
    .card { border: 1px solid #d9d0c0; border-radius: 6px; padding: 14px; background: #faf8f4; }
    h2 { font-size: 18px; font-weight: 600; margin: 0 0 8px; border-bottom: 1px solid #e4dccd; padding-bottom: 4px; }
    table { width: 100%; border-collapse: collapse; font-family: system-ui, sans-serif; font-size: 13px; margin-top: 8px; }
    th, td { text-align: left; padding: 6px 8px; border-bottom: 1px solid #ebe4d7; }
    th { font-weight: 600; color: #5b5347; }
    .disclaimer { margin-top: 24px; padding: 12px 14px; background: #f2ece1; border-left: 3px solid #8a734a; font-family: system-ui, sans-serif; font-size: 11.5px; color: #464037; }
  </style>
</head>
<body>
  <div class="head">
    <div class="eyebrow">Personalized Architectural &amp; Specification Dossier</div>
    <h1>${escapeHtml(input.pack.projectName)}</h1>
    <div>${escapeHtml(input.pack.sectorLocality)} · ${escapeHtml(input.pack.city)}</div>
    <p><strong>Prepared For:</strong> ${escapeHtml(input.clientName || 'Prospective Resident / Advisor Session')} · <strong>Generated:</strong> ${escapeHtml(new Date().toLocaleDateString('en-IN'))}</p>
  </div>

  <div class="grid">
    <div class="card">
      <h2>Selected Residence Profile</h2>
      <p><strong>Tower &amp; Level:</strong> Tower ${escapeHtml(input.tower)} · Level ${String(input.floor).padStart(2, '0')}</p>
      <p><strong>Configuration:</strong> ${escapeHtml(input.layout ? `${input.layout.name} (Type ${input.layout.id})` : 'Tower Selection Overview')}</p>
      ${
        input.layout
          ? `<p><strong>Verified Brochure / HRERA Areas:</strong> ${input.layout.areas.superSqft.toLocaleString()} sq ft super · ${input.layout.areas.carpetSqft.toLocaleString()} sq ft carpet · ${input.layout.areas.balconySqft} sq ft balcony</p>`
          : ''
      }
      <p><strong>Availability:</strong> ${escapeHtml(input.availabilityLabel)}<br/><strong>Price Status:</strong> ${escapeHtml(input.adminPriceLabel)}</p>
    </div>

    <div class="card">
      <h2>Curated Interior Specification</h2>
      <p><strong>Theme Direction:</strong> ${escapeHtml(theme.name)}<br/><small>${escapeHtml(theme.tagline)}</small></p>
      <table>
        <tbody>
          ${finishRows.map(([k, v]) => `<tr><th>${escapeHtml(k)}</th><td>${escapeHtml(v)}</td></tr>`).join('')}
        </tbody>
      </table>
    </div>
  </div>

  ${
    layoutRooms
      ? `<div class="card"><h2>Verified Space Dimensions (${escapeHtml(input.layout?.id ?? '')})</h2><table><thead><tr><th>Room / Space</th><th>Brochure (ft/in)</th><th>HRERA CAD (mm)</th></tr></thead><tbody>${layoutRooms}</tbody></table></div>`
      : ''
  }

  ${
    input.advisorNote.trim()
      ? `<div class="card" style="margin-top:16px"><h2>Advisory Session Note</h2><p>${escapeHtml(input.advisorNote.trim())}</p></div>`
      : ''
  }

  <div class="disclaimer">
    <strong>Provenance &amp; Regulatory Disclosures:</strong> ${escapeHtml(input.pack.provenanceDisclaimer)}
    Regulator identifiers: ${escapeHtml(input.pack.reraIds.join(' | '))}.
    Interior finishes, material palettes, and indicative customization concepts are visual studies and do not constitute an offer or contractual finish schedule.
  </div>
</body>
</html>`;
}

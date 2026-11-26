import type {
  FinishChannelId,
  FinishOptionSpec,
  InteriorThemeId,
  InteriorThemeSpec,
} from './types';

export const FINISH_OPTIONS: Record<FinishChannelId, FinishOptionSpec[]> = {
  flooring: [
    {
      id: 'marble_botticino',
      channel: 'flooring',
      label: 'Botticino Cream Marble',
      shortLabel: 'Botticino',
      swatchHex: '#d5cbb9',
      albedoHex: '#d4cab8',
      secondaryHex: '#b9ac94',
      roughness: 0.18,
      metalness: 0.02,
      pattern: 'marble',
    },
    {
      id: 'statuario_pearl',
      channel: 'flooring',
      label: 'Book-Matched Statuario',
      shortLabel: 'Statuario',
      swatchHex: '#eceae4',
      albedoHex: '#ebe8e1',
      secondaryHex: '#8d9299',
      roughness: 0.14,
      metalness: 0.03,
      pattern: 'marble',
    },
    {
      id: 'nordic_ash',
      channel: 'flooring',
      label: 'Brushed European Ash',
      shortLabel: 'European Ash',
      swatchHex: '#cbb396',
      albedoHex: '#c8ae8d',
      secondaryHex: '#9f8261',
      roughness: 0.44,
      metalness: 0.0,
      pattern: 'wood',
    },
    {
      id: 'charcoal_slate',
      channel: 'flooring',
      label: 'Honed Cardoso Slate',
      shortLabel: 'Cardoso Slate',
      swatchHex: '#35383d',
      albedoHex: '#383b41',
      secondaryHex: '#25272b',
      roughness: 0.48,
      metalness: 0.04,
      pattern: 'stone',
    },
  ],
  furnitureStyle: [
    {
      id: 'modern_reserve',
      channel: 'furnitureStyle',
      label: 'Bouclé Oatmeal & Smoked Walnut',
      shortLabel: 'Modern Reserve',
      swatchHex: '#b8ad99',
      albedoHex: '#bfb5a2',
      secondaryHex: '#4f5d4e',
      trimHex: '#4a301e',
      roughness: 0.88,
      metalness: 0.0,
      pattern: 'weave',
    },
    {
      id: 'timeless_luxury',
      channel: 'furnitureStyle',
      label: 'Cognac Aniline Leather & Brass',
      shortLabel: 'Cognac Club',
      swatchHex: '#8a5232',
      albedoHex: '#8e5434',
      secondaryHex: '#d9c5a2',
      trimHex: '#b59352',
      roughness: 0.42,
      metalness: 0.06,
      pattern: 'weave',
    },
    {
      id: 'nordic_serenity',
      channel: 'furnitureStyle',
      label: 'Flax Ivory & Pale Birch Trim',
      shortLabel: 'Nordic Flax',
      swatchHex: '#ddd7ca',
      albedoHex: '#e2dcd0',
      secondaryHex: '#8ca196',
      trimHex: '#c4ab89',
      roughness: 0.90,
      metalness: 0.0,
      pattern: 'weave',
    },
    {
      id: 'midnight_residence',
      channel: 'furnitureStyle',
      label: 'Obsidian Textured Velvet & Bronze',
      shortLabel: 'Midnight Velvet',
      swatchHex: '#363b45',
      albedoHex: '#383d47',
      secondaryHex: '#8e7350',
      trimHex: '#222428',
      roughness: 0.84,
      metalness: 0.02,
      pattern: 'weave',
    },
  ],
  wallColor: [
    {
      id: 'warm_ivory',
      channel: 'wallColor',
      label: 'Warm Bone Limewash',
      shortLabel: 'Bone Ivory',
      swatchHex: '#eae4d8',
      albedoHex: '#e9e3d7',
      roughness: 0.78,
      metalness: 0.0,
    },
    {
      id: 'alabaster_silk',
      channel: 'wallColor',
      label: 'Alabaster Venetian Silk',
      shortLabel: 'Alabaster',
      swatchHex: '#f3efe6',
      albedoHex: '#f1ede3',
      roughness: 0.68,
      metalness: 0.0,
    },
    {
      id: 'birch_mist',
      channel: 'wallColor',
      label: 'Nordic Birch Mist',
      shortLabel: 'Birch Mist',
      swatchHex: '#e7eae5',
      albedoHex: '#e6e9e4',
      roughness: 0.80,
      metalness: 0.0,
    },
    {
      id: 'nocturne_mineral',
      channel: 'wallColor',
      label: 'Nocturne Taupe Mineral',
      shortLabel: 'Taupe Mineral',
      swatchHex: '#706a61',
      albedoHex: '#766f65',
      roughness: 0.76,
      metalness: 0.0,
    },
  ],
  cabinetry: [
    {
      id: 'taupe_lacquer',
      channel: 'cabinetry',
      label: 'Matte Taupe Lacquer',
      shortLabel: 'Taupe Matte',
      swatchHex: '#756b5e',
      albedoHex: '#746a5d',
      roughness: 0.34,
      metalness: 0.05,
    },
    {
      id: 'chestnut_veneer',
      channel: 'cabinetry',
      label: 'Burled Chestnut & Walnut',
      shortLabel: 'Chestnut Veneer',
      swatchHex: '#593722',
      albedoHex: '#593621',
      secondaryHex: '#3e2415',
      roughness: 0.32,
      metalness: 0.02,
      pattern: 'wood',
    },
    {
      id: 'pale_ash_matte',
      channel: 'cabinetry',
      label: 'Scandi White-Oiled Ash',
      shortLabel: 'White Ash',
      swatchHex: '#d2c3aa',
      albedoHex: '#d4c5ac',
      secondaryHex: '#b4a286',
      roughness: 0.45,
      metalness: 0.0,
      pattern: 'wood',
    },
    {
      id: 'ebonized_oak',
      channel: 'cabinetry',
      label: 'Ebonized Black Oak',
      shortLabel: 'Ebonized Oak',
      swatchHex: '#252629',
      albedoHex: '#27282c',
      secondaryHex: '#151619',
      roughness: 0.38,
      metalness: 0.04,
      pattern: 'wood',
    },
  ],
  countertop: [
    {
      id: 'calacatta_gold',
      channel: 'countertop',
      label: 'Calacatta Gold Quartz',
      shortLabel: 'Calacatta Gold',
      swatchHex: '#f1ede4',
      albedoHex: '#f0ece3',
      secondaryHex: '#bfa26d',
      roughness: 0.14,
      metalness: 0.02,
      pattern: 'marble',
    },
    {
      id: 'emperador_cream',
      channel: 'countertop',
      label: 'Cream Marfil Stone',
      shortLabel: 'Cream Marfil',
      swatchHex: '#dfd1ba',
      albedoHex: '#ded0b8',
      secondaryHex: '#9d825f',
      roughness: 0.16,
      metalness: 0.02,
      pattern: 'marble',
    },
    {
      id: 'limestone_matt',
      channel: 'countertop',
      label: 'Honed Jura Limestone',
      shortLabel: 'Jura Limestone',
      swatchHex: '#dcd8ce',
      albedoHex: '#dcd7cd',
      roughness: 0.34,
      metalness: 0.0,
      pattern: 'stone',
    },
    {
      id: 'nero_marquina',
      channel: 'countertop',
      label: 'Nero Marquina Veined',
      shortLabel: 'Nero Marquina',
      swatchHex: '#212224',
      albedoHex: '#232427',
      secondaryHex: '#e6e0d5',
      roughness: 0.14,
      metalness: 0.04,
      pattern: 'marble',
    },
  ],
  curtains: [
    {
      id: 'belgian_sheer',
      channel: 'curtains',
      label: 'Sheer Belgian Ecru Linen',
      shortLabel: 'Belgian Sheer',
      swatchHex: '#eee9df',
      albedoHex: '#ede8de',
      roughness: 0.86,
      metalness: 0.0,
      opacity: 0.78,
    },
    {
      id: 'champagne_silk',
      channel: 'curtains',
      label: 'Warm Champagne Silk Drapery',
      shortLabel: 'Champagne Silk',
      swatchHex: '#d9ccb2',
      albedoHex: '#d8cbb1',
      roughness: 0.56,
      metalness: 0.05,
      opacity: 0.90,
    },
    {
      id: 'oat_flax',
      channel: 'curtains',
      label: 'Nordic Semi-Sheer Flax',
      shortLabel: 'Semi-Sheer Flax',
      swatchHex: '#f5f4ef',
      albedoHex: '#f4f2ec',
      roughness: 0.88,
      metalness: 0.0,
      opacity: 0.72,
    },
    {
      id: 'charcoal_drape',
      channel: 'curtains',
      label: 'Graphite Blackout Drapery',
      shortLabel: 'Graphite Drape',
      swatchHex: '#43454a',
      albedoHex: '#43464c',
      roughness: 0.88,
      metalness: 0.0,
      opacity: 0.94,
    },
  ],
  lighting: [
    {
      id: 'daylight',
      channel: 'lighting',
      label: 'Balanced Architectural Daylight',
      shortLabel: 'Daylight',
      swatchHex: '#fff5e4',
      albedoHex: '#fff5e4',
      roughness: 0.2,
      metalness: 0.0,
      lightPreset: 'daylight',
      ambientColor: '#eef2f6',
      ambientIntensity: 0.92,
      keyColor: '#fff4df',
      keyIntensity: 2.05,
      warmLampIntensity: 0.95,
    },
    {
      id: 'evening',
      channel: 'lighting',
      label: 'Warm Reserve 2900K Cove Glow',
      shortLabel: 'Warm Glow',
      swatchHex: '#f3be72',
      albedoHex: '#f3be72',
      roughness: 0.2,
      metalness: 0.0,
      lightPreset: 'evening',
      ambientColor: '#7b7899',
      ambientIntensity: 0.56,
      keyColor: '#ffd29d',
      keyIntensity: 1.45,
      warmLampIntensity: 2.45,
    },
    {
      id: 'nordic_morning',
      channel: 'lighting',
      label: 'Crisp Diffuse Morning (4800K)',
      shortLabel: 'Nordic Crisp',
      swatchHex: '#f6fbff',
      albedoHex: '#f6fbff',
      roughness: 0.2,
      metalness: 0.0,
      lightPreset: 'daylight',
      ambientColor: '#e7f0f8',
      ambientIntensity: 1.08,
      keyColor: '#ffffff',
      keyIntensity: 1.85,
      warmLampIntensity: 0.65,
    },
    {
      id: 'midnight_spots',
      channel: 'lighting',
      label: 'Midnight Gallery Pin-Spots',
      shortLabel: 'Midnight Mood',
      swatchHex: '#93a2bd',
      albedoHex: '#93a2bd',
      roughness: 0.2,
      metalness: 0.0,
      lightPreset: 'evening',
      ambientColor: '#3b4359',
      ambientIntensity: 0.42,
      keyColor: '#ffbe7b',
      keyIntensity: 1.05,
      warmLampIntensity: 2.95,
    },
  ],
};

export const INTERIOR_THEMES: InteriorThemeSpec[] = [
  {
    id: 'modern_reserve',
    name: 'Modern Reserve',
    tagline: 'Ricardo Bofill Coastal Warmth × Quiet Architectural Restraint',
    paletteSwatches: ['#d5cbb9', '#b8ad99', '#4a301e', '#bfa26d'],
    accentHex: '#d8bd8a',
    description:
      'Botticino cream marble slabs, matte bone limewash walls, smoked American walnut joinery, and oatmeal bouclé seating anchored by linear warm brass glow.',
    finishes: {
      flooring: 'marble_botticino',
      furnitureStyle: 'modern_reserve',
      wallColor: 'warm_ivory',
      cabinetry: 'taupe_lacquer',
      countertop: 'calacatta_gold',
      curtains: 'belgian_sheer',
      lighting: 'daylight',
    },
  },
  {
    id: 'timeless_luxury',
    name: 'Timeless Luxury',
    tagline: 'Book-Matched Statuario × Cognac Club Leather × Champagne Brass',
    paletteSwatches: ['#eceae4', '#8a5232', '#593722', '#b59352'],
    accentHex: '#e2c086',
    description:
      'High-contrast veined Statuario pearl floors, burled chestnut cabinetry, cognac saddle upholstery, and soft 2900K amber chandelier lighting.',
    finishes: {
      flooring: 'statuario_pearl',
      furnitureStyle: 'timeless_luxury',
      wallColor: 'alabaster_silk',
      cabinetry: 'chestnut_veneer',
      countertop: 'emperador_cream',
      curtains: 'champagne_silk',
      lighting: 'evening',
    },
  },
  {
    id: 'nordic_serenity',
    name: 'Nordic Serenity',
    tagline: 'Brushed European Ash × Birch Mist Plaster × Pale Flax Linen',
    paletteSwatches: ['#cbb396', '#e7eae5', '#ddd7ca', '#8ca196'],
    accentHex: '#b4c7ba',
    description:
      'Airy scandinavian proportion across white-oiled ash millwork, diffuse 4800K skylight ambience, matte limestone worktops, and breathable flax drapery.',
    finishes: {
      flooring: 'nordic_ash',
      furnitureStyle: 'nordic_serenity',
      wallColor: 'birch_mist',
      cabinetry: 'pale_ash_matte',
      countertop: 'limestone_matt',
      curtains: 'oat_flax',
      lighting: 'nordic_morning',
    },
  },
  {
    id: 'midnight_residence',
    name: 'Midnight Residence',
    tagline: 'Cardoso Charcoal Slate × Ebonized Black Oak × Gallery Pin-Spots',
    paletteSwatches: ['#35383d', '#252629', '#706a61', '#93a2bd'],
    accentHex: '#c7aa79',
    description:
      'Sculptural evening gallery atmosphere pairing honed charcoal slate, Nero Marquina island stone, obsidian textured velvet seating, and moody dramatic lighting.',
    finishes: {
      flooring: 'charcoal_slate',
      furnitureStyle: 'midnight_residence',
      wallColor: 'nocturne_mineral',
      cabinetry: 'ebonized_oak',
      countertop: 'nero_marquina',
      curtains: 'charcoal_drape',
      lighting: 'midnight_spots',
    },
  },
];

export function resolveFinishOption(
  channel: FinishChannelId,
  optionId: string,
): FinishOptionSpec {
  const list = FINISH_OPTIONS[channel];
  return list.find((item) => item.id === optionId) ?? list[0];
}

export function getThemeById(themeId: InteriorThemeId): InteriorThemeSpec {
  return INTERIOR_THEMES.find((t) => t.id === themeId) ?? INTERIOR_THEMES[0];
}

export function computeEmiEstimate(params: {
  principalPriceInr: number;
  downPaymentPct: number;
  tenureYears: number;
  annualInterestPct: number;
}) {
  const price = Math.max(0, params.principalPriceInr);
  const downPct = Math.max(0, Math.min(90, params.downPaymentPct));
  const years = Math.max(1, Math.min(35, params.tenureYears));
  const ratePct = Math.max(0, Math.min(24, params.annualInterestPct));

  const downPaymentInr = Math.round(price * (downPct / 100));
  const loanPrincipalInr = Math.max(0, price - downPaymentInr);
  const months = years * 12;
  const r = ratePct / 12 / 100;

  let monthlyEmiInr = 0;
  if (loanPrincipalInr > 0) {
    if (r === 0) {
      monthlyEmiInr = Math.round(loanPrincipalInr / months);
    } else {
      const factor = (1 + r) ** months;
      monthlyEmiInr = Math.round((loanPrincipalInr * r * factor) / (factor - 1));
    }
  }
  const totalPaymentInr = monthlyEmiInr * months;
  const totalInterestInr = Math.max(0, totalPaymentInr - loanPrincipalInr);

  return {
    propertyPriceInr: price,
    downPaymentInr,
    loanPrincipalInr,
    months,
    monthlyEmiInr,
    totalInterestInr,
    totalPaymentInr,
  };
}

export function formatInrCompact(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount) || amount <= 0) {
    return 'Not Published';
  }
  if (amount >= 10_000_000) {
    return `₹${(amount / 10_000_000).toFixed(2)} Cr`;
  }
  if (amount >= 100_000) {
    return `₹${(amount / 100_000).toFixed(2)} L`;
  }
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

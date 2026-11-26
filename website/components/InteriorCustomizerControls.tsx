import { useState } from 'react';
import { FINISH_OPTIONS, INTERIOR_THEMES } from '../data/interiorThemes';
import type { FinishChannelId } from '../data/types';
import {
  formatDistanceImperialMetric,
  useInteriorCustomizerStore,
} from '../store/useInteriorCustomizerStore';

const CHANNEL_LABELS: { id: FinishChannelId; label: string }[] = [
  { id: 'flooring', label: 'Flooring Surface' },
  { id: 'furnitureStyle', label: 'Furniture & Upholstery' },
  { id: 'wallColor', label: 'Wall Colour & Limewash' },
  { id: 'cabinetry', label: 'Kitchen & Joinery' },
  { id: 'countertop', label: 'Stone Countertops' },
  { id: 'curtains', label: 'Window Drapery' },
  { id: 'lighting', label: 'Interior Lighting' },
];

export function InteriorCustomizerControls({
  mode = 'all',
}: {
  mode?: 'themes' | 'tools' | 'all';
}) {
  const [configName, setConfigName] = useState('');
  const [tourCopied, setTourCopied] = useState(false);

  const themeId = useInteriorCustomizerStore((s) => s.themeId);
  const finishes = useInteriorCustomizerStore((s) => s.finishes);
  const emptyCompareMode = useInteriorCustomizerStore((s) => s.emptyCompareMode);
  const compareSplitPct = useInteriorCustomizerStore((s) => s.compareSplitPct);
  const measureActive = useInteriorCustomizerStore((s) => s.measureActive);
  const measurePointsXZ = useInteriorCustomizerStore((s) => s.measurePointsXZ);
  const measurePresetLabel = useInteriorCustomizerStore((s) => s.measurePresetLabel);
  const savedConfigs = useInteriorCustomizerStore((s) => s.savedConfigs);

  const applyTheme = useInteriorCustomizerStore((s) => s.applyTheme);
  const setFinish = useInteriorCustomizerStore((s) => s.setFinish);
  const setEmptyCompareMode = useInteriorCustomizerStore((s) => s.setEmptyCompareMode);
  const setCompareSplitPct = useInteriorCustomizerStore((s) => s.setCompareSplitPct);
  const setMeasureActive = useInteriorCustomizerStore((s) => s.setMeasureActive);
  const clearMeasurePoints = useInteriorCustomizerStore((s) => s.clearMeasurePoints);
  const setPresetMeasurement = useInteriorCustomizerStore((s) => s.setPresetMeasurement);
  const saveCurrentConfiguration = useInteriorCustomizerStore((s) => s.saveCurrentConfiguration);
  const loadConfiguration = useInteriorCustomizerStore((s) => s.loadConfiguration);
  const deleteConfiguration = useInteriorCustomizerStore((s) => s.deleteConfiguration);
  const encodeShareableTourSearch = useInteriorCustomizerStore((s) => s.encodeShareableTourSearch);

  const measuredMeters =
    measurePointsXZ.length === 2
      ? Math.hypot(
          measurePointsXZ[1][0] - measurePointsXZ[0][0],
          measurePointsXZ[1][1] - measurePointsXZ[0][1],
        )
      : null;

  return (
    <div className="cust-block">
      {(mode === 'themes' || mode === 'all') && (
        <>
          {/* 4 Signature Interior Themes with Cycles Reference Preview */}
          <div className="apt3c-control-group">
            <span className="group-label">Interior Design Themes (Live 3D + Walkthrough)</span>
            <div className="cust-theme-grid" role="group" aria-label="4 Signature interior themes">
              {INTERIOR_THEMES.map((th, idx) => (
                <button
                  key={th.id}
                  type="button"
                  data-theme-id={th.id}
                  aria-pressed={themeId === th.id}
                  className={themeId === th.id ? 'cust-theme-card is-active' : 'cust-theme-card'}
                  onClick={() => applyTheme(th.id)}
                >
                  <img
                    className="cust-theme-thumb"
                    src={`/assets/renders/themes/theme_0${idx + 1}_${th.id}.png`}
                    alt={`${th.name} Blender preview`}
                  />
                  <div className="cust-swatches">
                    {th.paletteSwatches.map((hex) => (
                      <span key={hex} style={{ backgroundColor: hex }} />
                    ))}
                  </div>
                  <strong>{th.name}</strong>
                  <small>{th.tagline.split('×')[0].trim()}</small>
                </button>
              ))}
            </div>
          </div>

          {/* Real-Time Customization Across All 7 Channels */}
          <div className="apt3c-control-group">
            <span className="group-label">Customize Individual Surfaces &amp; Lighting</span>
            <div className="cust-channels-list">
              {CHANNEL_LABELS.map((ch) => (
                <label key={ch.id} className="cust-channel-row">
                  <span>{ch.label}</span>
                  <select
                    aria-label={ch.label}
                    data-finish-channel={ch.id}
                    value={finishes[ch.id]}
                    onChange={(e) => setFinish(ch.id, e.target.value)}
                  >
                    {FINISH_OPTIONS[ch.id].map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          </div>
        </>
      )}

      {(mode === 'tools' || mode === 'all') && (
        <>
          {/* Empty-Home Split Curtain & 3D Measurement Tool */}
          <div className="apt3c-control-group">
            <span className="group-label">Empty-Home Comparison &amp; 3D Measure</span>
            <div className="segmented">
              <button
                type="button"
                aria-pressed={emptyCompareMode === 'split'}
                onClick={() =>
                  setEmptyCompareMode(emptyCompareMode === 'split' ? 'off' : 'split')
                }
              >
                {emptyCompareMode === 'split' ? 'Split Curtain ON' : 'Split Compare'}
              </button>
              <button
                type="button"
                id="measure-toggle-btn"
                aria-pressed={measureActive}
                onClick={() => setMeasureActive(!measureActive)}
              >
                {measureActive ? 'Measure Tool ON' : 'Tape Measure 3D'}
              </button>
            </div>

            {emptyCompareMode === 'split' && (
              <label className="slider-row">
                <span>Furnished / Bare Shell Split ({compareSplitPct}%)</span>
                <input
                  type="range"
                  min={8}
                  max={92}
                  value={compareSplitPct}
                  aria-label="Empty vs furnished split curtain position"
                  onChange={(e) => setCompareSplitPct(Number(e.target.value))}
                />
              </label>
            )}

            {measureActive && (
              <div className="cust-measure-box" data-testid="measure-readout" aria-live="polite">
                <p>
                  {measuredMeters !== null
                    ? `Span: ${formatDistanceImperialMetric(measuredMeters)}${measurePresetLabel ? ` · ${measurePresetLabel}` : ''}`
                    : measurePointsXZ.length === 1
                      ? 'Point A set — click a 2nd point on apartment floorplate'
                      : 'Click any 2 floor points in 3D or test verified span preset below:'}
                </p>
                <div className="cust-mini-btns">
                  <button
                    type="button"
                    id="measure-preset-living-btn"
                    onClick={() =>
                      setPresetMeasurement([-1.56, -5.0], [-1.56, 2.25], 'Living & Dining Span')
                    }
                  >
                    Measure Living Length (7.25 m)
                  </button>
                  <button type="button" onClick={clearMeasurePoints}>
                    Clear Pins
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Saved Configurations & Shareable Personalized Tours */}
          <div className="apt3c-control-group">
            <span className="group-label">Saved Presets &amp; Shareable Tour Link</span>
            <div className="cust-save-row">
              <input
                id="save-config-name-input"
                type="text"
                placeholder="Name configuration..."
                value={configName}
                onChange={(e) => setConfigName(e.target.value)}
              />
              <button
                type="button"
                id="save-config-btn"
                onClick={() => {
                  saveCurrentConfiguration(configName);
                  setConfigName('');
                }}
              >
                Save
              </button>
            </div>
            <button
              type="button"
              id="copy-share-tour-btn"
              className="cust-tour-btn"
              onClick={() => {
                const rel = encodeShareableTourSearch();
                const fullUrl =
                  typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}${rel}` : rel;
                window.history.replaceState(null, '', rel);
                navigator.clipboard?.writeText(fullUrl).catch(() => {});
                setTourCopied(true);
                setTimeout(() => setTourCopied(false), 2000);
              }}
            >
              {tourCopied ? 'Tour URL Updated & Copied ✓' : 'Copy Personalized Tour URL ↗'}
            </button>

            {savedConfigs.length > 0 && (
              <div className="cust-saved-list" data-testid="saved-configs-list">
                {savedConfigs.slice(0, 5).map((cfg) => (
                  <div key={cfg.id} className="cust-saved-item">
                    <button type="button" onClick={() => loadConfiguration(cfg.id)}>
                      {cfg.name}
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${cfg.name}`}
                      onClick={() => deleteConfiguration(cfg.id)}
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

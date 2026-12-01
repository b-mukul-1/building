import { useMemo, useState } from 'react';
import { formatInrCompact, INTERIOR_THEMES } from '../data/interiorThemes';
import type { LayoutId, LeadStatus, TowerId, UnitAvailabilityStatus } from '../data/types';
import { useCinemaStore } from '../store/useCinemaStore';
import {
  getActiveProjectPack,
  getAllProjectPacks,
  usePlatformStore,
} from '../store/usePlatformStore';

type AdminTab = 'projects' | 'inventory' | 'leads' | 'assets';

export function AdminConsole() {
  const [activeTab, setActiveTab] = useState<AdminTab>('inventory');
  const [selectedTower, setSelectedTower] = useState<TowerId>('A');
  const [selectedFloor, setSelectedFloor] = useState<number>(18);
  const [slotIdxInput, setSlotIdxInput] = useState<number>(1);
  const [flatCodeInput, setFlatCodeInput] = useState('');
  const [availInput, setAvailInput] = useState<UnitAvailabilityStatus>('available');
  const [priceInput, setPriceInput] = useState<string>('');
  const [waDraft, setWaDraft] = useState('');
  const [importJsonText, setImportJsonText] = useState('');
  const [importMessage, setImportMessage] = useState<string | null>(null);

  const activeProjectId = usePlatformStore((s) => s.activeProjectId);
  const customPacks = usePlatformStore((s) => s.customPacks);
  const whatsappByProject = usePlatformStore((s) => s.whatsappByProject);
  const crmWebhookUrl = usePlatformStore((s) => s.crmWebhookUrl);
  const crmLastSyncNote = usePlatformStore((s) => s.crmLastSyncNote);
  const unitOverrides = usePlatformStore((s) => s.unitOverrides);
  const leads = usePlatformStore((s) => s.leads);
  const [crmDraft, setCrmDraft] = useState(() => crmWebhookUrl ?? '');

  const setAdminMode = usePlatformStore((s) => s.setAdminMode);
  const switchActiveProject = usePlatformStore((s) => s.switchActiveProject);
  const importProjectPackJson = usePlatformStore((s) => s.importProjectPackJson);
  const setWhatsappE164 = usePlatformStore((s) => s.setWhatsappE164);
  const setCrmWebhookUrl = usePlatformStore((s) => s.setCrmWebhookUrl);
  const syncLeadToCrm = usePlatformStore((s) => s.syncLeadToCrm);
  const retryPendingLeadSync = usePlatformStore((s) => s.retryPendingLeadSync);
  const exportLeadsCsv = usePlatformStore((s) => s.exportLeadsCsv);
  const upsertUnitOverride = usePlatformStore((s) => s.upsertUnitOverride);
  const clearUnitOverride = usePlatformStore((s) => s.clearUnitOverride);
  const updateLeadStatus = usePlatformStore((s) => s.updateLeadStatus);
  const exportPlatformSnapshotJson = usePlatformStore((s) => s.exportPlatformSnapshotJson);

  const cinemaManifest = useCinemaStore.getState();
  void cinemaManifest;

  const allPacks = useMemo(() => getAllProjectPacks({ customPacks }), [customPacks]);
  const activePack = useMemo(
    () => getActiveProjectPack({ activeProjectId, customPacks, whatsappByProject }),
    [activeProjectId, customPacks, whatsappByProject],
  );

  const towerObj = activePack.project.towers.find((t) => t.id === selectedTower) ?? activePack.project.towers[0];
  const slots =
    selectedFloor > (towerObj.steppedSetbackFloor ?? 999) && towerObj.upperWingSlots
      ? towerObj.upperWingSlots
      : towerObj.typicalSlots ?? ['3C'];
  const clampedSlot = Math.min(slots.length - 1, Math.max(0, slotIdxInput));
  const resolvedLayoutId: LayoutId = slots[clampedSlot] ?? '3C';

  const handleSaveUnitOverride = (e: React.FormEvent) => {
    e.preventDefault();
    const key = `${selectedTower}-${selectedFloor}-${clampedSlot}`;
    const parsedPrice = Number(priceInput.replace(/[^\d]/g, ''));
    upsertUnitOverride({
      unitKey: key,
      tower: selectedTower,
      floor: selectedFloor,
      slotIndex: clampedSlot,
      layoutId: resolvedLayoutId,
      wingCode: `Slot ${clampedSlot + 1}`,
      officialFlatCode: flatCodeInput.trim() || null,
      availability: availInput,
      adminPriceInr: Number.isFinite(parsedPrice) && parsedPrice > 0 ? parsedPrice : null,
      advisorNote: 'Entered explicitly by Developer Sales Admin',
    });
    setFlatCodeInput('');
    setPriceInput('');
  };

  const handleExportSnapshot = () => {
    const json = exportPlatformSnapshotJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activePack.slug}-admin-snapshot.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div id="sales-admin-console" className="admin-shell">
      <header className="admin-topbar">
        <div>
          <span className="eyebrow">SEPARATED DEVELOPER ADMINISTRATION CONSOLE · {activePack.developerName}</span>
          <h1>{activePack.projectName} — Inventory, Pricing &amp; CRM</h1>
        </div>
        <div className="admin-topbar-actions">
          <button type="button" className="adv-sec-btn" onClick={handleExportSnapshot}>
            Export Snapshot JSON
          </button>
          <button
            type="button"
            id="admin-return-customer-btn"
            className="adv-primary-btn"
            onClick={() => setAdminMode(false)}
          >
            ← Return to Customer 3D Experience
          </button>
        </div>
      </header>

      <nav className="admin-tabs" role="tablist" aria-label="Administration sections">
        {(
          [
            ['projects', `Projects & Developer Packs (${allPacks.length})`],
            ['inventory', `Towers, Floors & Inventory (${Object.keys(unitOverrides).length} overrides)`],
            ['leads', `Leads & Appointments (${leads.length})`],
            ['assets', 'Architectural Themes & Assets'],
          ] as [AdminTab, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            data-admin-tab={id}
            aria-selected={activeTab === id}
            className={activeTab === id ? 'is-active' : undefined}
            onClick={() => setActiveTab(id)}
          >
            {label}
          </button>
        ))}
      </nav>

      <main className="admin-main">
        {activeTab === 'projects' && (
          <section className="admin-grid">
            <article className="admin-panel">
              <h2>Active Real Estate Project Packs (Multi-Developer Reusable)</h2>
              <div className="admin-pack-list">
                {allPacks.map((pk) => (
                  <div
                    key={pk.id}
                    className={pk.id === activePack.id ? 'admin-pack-card is-active' : 'admin-pack-card'}
                  >
                    <div>
                      <strong>{pk.projectName}</strong>
                      <small>
                        {pk.developerName} · {pk.sectorLocality} · {pk.project.towers.length} Towers /{' '}
                        {pk.project.residences} Units
                      </small>
                    </div>
                    <button
                      type="button"
                      className="adv-sec-btn"
                      onClick={() => switchActiveProject(pk.id)}
                    >
                      {pk.id === activePack.id ? 'Active Pack ✓' : 'Activate Project'}
                    </button>
                  </div>
                ))}
              </div>

              <hr className="adv-sep" />
              <h3>Configure Official Sales Desk WhatsApp (E.164)</h3>
              <div className="admin-inline-row">
                <input
                  id="admin-wa-input"
                  type="tel"
                  placeholder="e.g. +919810000000 (leave blank for unconfigured)"
                  value={waDraft || activePack.whatsappE164 || ''}
                  onChange={(e) => setWaDraft(e.target.value)}
                />
                <button
                  type="button"
                  id="admin-save-wa-btn"
                  className="adv-primary-btn"
                  onClick={() => setWhatsappE164(activePack.id, waDraft)}
                >
                  Save Official WhatsApp
                </button>
              </div>
            </article>

            <article className="admin-panel">
              <h2>Import Additional Developer Project JSON Pack</h2>
              <p>
                Reuse the entire visualization &amp; configurator platform for another developer by
                importing a valid <code>DeveloperProjectPack</code> JSON document (validated against{' '}
                <code>platformSchema.ts</code>).
              </p>
              <textarea
                rows={10}
                placeholder='Paste DeveloperProjectPack JSON ({ "id": "...", "projectName": "...", ... })'
                value={importJsonText}
                onChange={(e) => setImportJsonText(e.target.value)}
              />
              <div className="admin-inline-row">
                <button
                  type="button"
                  className="adv-primary-btn"
                  onClick={() => {
                    const res = importProjectPackJson(importJsonText);
                    setImportMessage(
                      res.ok
                        ? 'Developer Project Pack imported & activated ✓'
                        : `Validation errors: ${res.errors.join('; ')}`,
                    );
                  }}
                >
                  Validate &amp; Onboard Project
                </button>
              </div>
              {importMessage && <p className="admin-status-msg">{importMessage}</p>}
            </article>
          </section>
        )}

        {activeTab === 'inventory' && (
          <section className="admin-grid">
            <article className="admin-panel">
              <h2>Publish Authorized Unit Status &amp; Consideration</h2>
              <p>
                By default every unit remains strictly <code>unverified_public_archive</code> with
                unpublished price. Only entries explicitly saved here appear on the customer dashboard.
              </p>
              <form className="admin-form" onSubmit={handleSaveUnitOverride}>
                <div className="admin-inline-row">
                  <label>
                    <span>Tower</span>
                    <select
                      id="admin-tower-select"
                      value={selectedTower}
                      onChange={(e) => setSelectedTower(e.target.value as TowerId)}
                    >
                      {activePack.project.towers.map((tw) => (
                        <option key={tw.id} value={tw.id}>
                          Tower {tw.id} ({tw.topRecordedFloor}F · {tw.units} units)
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span>Floor</span>
                    <input
                      id="admin-floor-input"
                      type="number"
                      min={1}
                      max={towerObj.topRecordedFloor}
                      value={selectedFloor}
                      onChange={(e) => setSelectedFloor(Number(e.target.value) || 1)}
                    />
                  </label>
                  <label>
                    <span>Wing Slot</span>
                    <select
                      value={clampedSlot}
                      onChange={(e) => setSlotIdxInput(Number(e.target.value))}
                    >
                      {slots.map((lid, i) => (
                        <option key={`${lid}-${i}`} value={i}>
                          Slot {i + 1} · Type {lid}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="admin-inline-row">
                  <label>
                    <span>Official Flat No. (Optional)</span>
                    <input
                      id="admin-flat-code-input"
                      type="text"
                      placeholder="e.g. A-1802"
                      value={flatCodeInput}
                      onChange={(e) => setFlatCodeInput(e.target.value)}
                    />
                  </label>
                  <label>
                    <span>Availability Status</span>
                    <select
                      id="admin-avail-select"
                      value={availInput}
                      onChange={(e) => setAvailInput(e.target.value as UnitAvailabilityStatus)}
                    >
                      <option value="unverified_public_archive">Unverified Public Archive</option>
                      <option value="available">Available</option>
                      <option value="reserved">Reserved</option>
                      <option value="sold">Sold</option>
                    </select>
                  </label>
                  <label>
                    <span>Developer Quote (INR)</span>
                    <input
                      id="admin-price-input"
                      type="number"
                      min={0}
                      step={100000}
                      placeholder="e.g. 58500000"
                      value={priceInput}
                      onChange={(e) => setPriceInput(e.target.value)}
                    />
                  </label>
                </div>

                <button type="submit" id="admin-save-unit-btn" className="adv-primary-btn">
                  Save Authorized Unit Override ({selectedTower}-{selectedFloor}-{clampedSlot})
                </button>
              </form>
            </article>

            <article className="admin-panel">
              <h2>Active Developer Overrides ({Object.keys(unitOverrides).length})</h2>
              {Object.values(unitOverrides).length === 0 ? (
                <p className="muted-cell">
                  No developer overrides active. Customer portal strictly displays Unverified Public
                  Archive across all 556 units.
                </p>
              ) : (
                <table className="adv-compare-table">
                  <thead>
                    <tr>
                      <th>Unit Key</th>
                      <th>Type</th>
                      <th>Flat Code</th>
                      <th>Status</th>
                      <th>Quote</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {Object.values(unitOverrides).map((u) => (
                      <tr key={u.unitKey}>
                        <td>{u.unitKey}</td>
                        <td>Type {u.layoutId}</td>
                        <td>{u.officialFlatCode ?? '—'}</td>
                        <td>{u.availability}</td>
                        <td>{formatInrCompact(u.adminPriceInr)}</td>
                        <td>
                          <button
                            type="button"
                            className="adv-link-btn"
                            onClick={() => clearUnitOverride(u.unitKey)}
                          >
                            Revert
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </article>
          </section>
        )}

        {activeTab === 'leads' && (
          <article className="admin-panel">
            <h2>Submitted Customer Enquiries &amp; CRM Sync ({leads.length})</h2>
            <div className="admin-crm-bar">
              <div className="admin-inline-row">
                <input
                  id="admin-crm-webhook-input"
                  type="url"
                  placeholder="CRM Webhook URL (e.g. /api/enquiries on Vercel or https://hooks.zapier.com/...)"
                  value={crmDraft}
                  onChange={(e) => setCrmDraft(e.target.value)}
                />
                <button
                  type="button"
                  id="admin-save-crm-btn"
                  className="adv-primary-btn"
                  onClick={() => setCrmWebhookUrl(crmDraft)}
                >
                  Save Webhook
                </button>
                <button
                  type="button"
                  id="admin-retry-crm-btn"
                  className="adv-ghost-btn"
                  onClick={() => void retryPendingLeadSync()}
                >
                  Retry Pending Sync
                </button>
                <button
                  type="button"
                  id="admin-export-csv-btn"
                  className="adv-ghost-btn"
                  onClick={() => {
                    const csv = exportLeadsCsv();
                    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `elevate-leads-${new Date().toISOString().slice(0, 10)}.csv`;
                    a.click();
                    URL.revokeObjectURL(url);
                  }}
                >
                  Export CSV
                </button>
              </div>
              {crmLastSyncNote && (
                <p className="admin-status-msg" data-testid="crm-sync-note">
                  {crmLastSyncNote}
                </p>
              )}
            </div>
            {leads.length === 0 ? (
              <p className="muted-cell">
                No customer enquiries captured yet. Any visit request submitted on `#advisory`
                appears here with honest status `pending_developer_contact`.
              </p>
            ) : (
              <table className="adv-compare-table">
                <thead>
                  <tr>
                    <th>Ref ID</th>
                    <th>Visitor</th>
                    <th>Contact</th>
                    <th>Selection &amp; Theme</th>
                    <th>Status</th>
                    <th>CRM Sync</th>
                    <th>Advisor Update</th>
                  </tr>
                </thead>
                <tbody>
                  {leads.map((ld) => (
                    <tr key={ld.id}>
                      <td>{ld.id}</td>
                      <td>{ld.visitorName}</td>
                      <td>
                        {ld.visitorPhone || '—'} / {ld.visitorEmail || '—'}
                      </td>
                      <td>
                        T-{ld.interestedTower} F{ld.interestedFloor} · {ld.interestedLayout ?? '3C'} ·{' '}
                        {ld.savedConfigSummary}
                      </td>
                      <td>
                        <code>{ld.status}</code>
                      </td>
                      <td>
                        <div className="admin-sync-cell">
                          <code>{ld.syncStatus ?? 'local_queue'}</code>
                          {crmWebhookUrl && ld.syncStatus !== 'webhook_synced' && (
                            <button
                              type="button"
                              className="adv-ghost-btn"
                              onClick={() => void syncLeadToCrm(ld.id)}
                            >
                              Sync
                            </button>
                          )}
                        </div>
                      </td>
                      <td>
                        <select
                          aria-label={`Lead status for ${ld.id}`}
                          value={ld.status}
                          onChange={(e) => updateLeadStatus(ld.id, e.target.value as LeadStatus)}
                        >
                          <option value="pending_developer_contact">Pending Developer Contact</option>
                          <option value="contacted">Contacted by Advisor</option>
                          <option value="scheduled_by_staff">Scheduled by Sales Staff</option>
                          <option value="closed">Closed</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </article>
        )}

        {activeTab === 'assets' && (
          <section className="admin-grid">
            <article className="admin-panel">
              <h2>Curated Interior Themes (4 Blender + WebGL Presets)</h2>
              <div className="admin-themes-grid">
                {INTERIOR_THEMES.map((th, idx) => (
                  <div key={th.id} className="admin-theme-card">
                    <img
                      src={`/assets/renders/themes/theme_0${idx + 1}_${th.id}.png`}
                      alt={`${th.name} Blender Cycles reference`}
                    />
                    <div>
                      <strong>{th.name}</strong>
                      <small>{th.tagline}</small>
                    </div>
                  </div>
                ))}
              </div>
            </article>
            <article className="admin-panel">
              <h2>Architectural Models &amp; SQL Database Artifacts</h2>
              <ul className="adv-facts-list">
                <li>
                  <strong>Database Schema:</strong> <code>database/schema.sql</code> +{' '}
                  <code>database/seed_elevate.sql</code>
                </li>
                <li>
                  <strong>Platform Docs:</strong> <code>docs/PLATFORM_ARCHITECTURE.md</code>
                </li>
                <li>
                  <strong>Multi-LOD Architecture GLBs:</strong>{' '}
                  <code>elevate_master_detailed.glb</code>, <code>medium</code>,{' '}
                  <code>lightweight</code>, <code>elevate_city_gurugram.glb</code>,{' '}
                  <code>elevate_sector59_context.glb</code>, <code>elevate_apartment_3c.glb</code>
                </li>
                <li>
                  <strong>Cinematic Pipeline:</strong> 13 Scenes · 26 Cycles Keyframes · 143 WebP
                  sequence frames tracked in <code>CINEMATIC_MANIFEST.json</code>
                </li>
              </ul>
            </article>
          </section>
        )}
      </main>
    </div>
  );
}

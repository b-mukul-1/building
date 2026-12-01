import { useMemo, useState } from 'react';
import { computeEmiEstimate, formatInrCompact, getThemeById } from '../data/interiorThemes';
import type { LayoutId, LeadAppointment } from '../data/types';
import { useElevateStore } from '../store/useElevateStore';
import { useInteriorCustomizerStore } from '../store/useInteriorCustomizerStore';
import { getActiveProjectPack, usePlatformStore } from '../store/usePlatformStore';
import { generatePersonalizedBrochureHtml } from '../utils/brochureGenerator';

export function AdvisoryPlatformSection() {
  const tower = useElevateStore((s) => s.tower);
  const floor = useElevateStore((s) => s.floor);
  const slotIndex = useElevateStore((s) => s.slotIndex);

  const themeId = useInteriorCustomizerStore((s) => s.themeId);
  const finishes = useInteriorCustomizerStore((s) => s.finishes);
  const savedConfigs = useInteriorCustomizerStore((s) => s.savedConfigs);

  const activeProjectId = usePlatformStore((s) => s.activeProjectId);
  const customPacks = usePlatformStore((s) => s.customPacks);
  const whatsappByProject = usePlatformStore((s) => s.whatsappByProject);
  const unitOverrides = usePlatformStore((s) => s.unitOverrides);
  const favourites = usePlatformStore((s) => s.favourites);
  const compareLayoutIds = usePlatformStore((s) => s.compareLayoutIds);
  const emiPriceInr = usePlatformStore((s) => s.emiPriceInr);
  const emiDownPaymentPct = usePlatformStore((s) => s.emiDownPaymentPct);
  const emiTenureYears = usePlatformStore((s) => s.emiTenureYears);
  const emiInterestRatePct = usePlatformStore((s) => s.emiInterestRatePct);
  const setAdminMode = usePlatformStore((s) => s.setAdminMode);
  const toggleFavourite = usePlatformStore((s) => s.toggleFavourite);
  const toggleCompareLayout = usePlatformStore((s) => s.toggleCompareLayout);
  const setEmiInputs = usePlatformStore((s) => s.setEmiInputs);
  const submitSiteVisitEnquiry = usePlatformStore((s) => s.submitSiteVisitEnquiry);
  const leads = usePlatformStore((s) => s.leads);

  const activePack = useMemo(
    () => getActiveProjectPack({ activeProjectId, customPacks, whatsappByProject }),
    [activeProjectId, customPacks, whatsappByProject],
  );

  const towerRecord = activePack.project.towers.find((t) => t.id === tower) ?? activePack.project.towers[0];
  const currentSlots =
    floor > (towerRecord.steppedSetbackFloor ?? 999) && towerRecord.upperWingSlots
      ? towerRecord.upperWingSlots
      : towerRecord.typicalSlots ?? [];
  const selectedLayoutId: LayoutId | null =
    slotIndex !== null && currentSlots[slotIndex] ? currentSlots[slotIndex] : currentSlots[0] ?? '3C';
  const activeLayout =
    activePack.layouts.find((l) => l.id === selectedLayoutId) ?? activePack.layouts[0] ?? null;

  const unitKey = `${tower}-${floor}-${slotIndex ?? 0}`;
  const unitOverride = unitOverrides[unitKey];
  const adminPriceLabel = unitOverride?.adminPriceInr
    ? `${formatInrCompact(unitOverride.adminPriceInr)} (Developer Admin Local Entry)`
    : 'Not Published (Request Official Developer Quote)';
  const availabilityLabel = unitOverride
    ? `${unitOverride.availability.replaceAll('_', ' ')}${unitOverride.officialFlatCode ? ` · Flat ${unitOverride.officialFlatCode}` : ''}`
    : 'Unverified Public Archive (No Live Inventory Claim)';

  // Configurable EMI calculation
  const effectivePrincipal = emiPriceInr > 0 ? emiPriceInr : unitOverride?.adminPriceInr ?? 0;
  const emi = useMemo(
    () =>
      computeEmiEstimate({
        principalPriceInr: effectivePrincipal,
        downPaymentPct: emiDownPaymentPct,
        tenureYears: emiTenureYears,
        annualInterestPct: emiInterestRatePct,
      }),
    [effectivePrincipal, emiDownPaymentPct, emiTenureYears, emiInterestRatePct],
  );

  // Personalized Brochure State
  const [brochureClientName, setBrochureClientName] = useState('');
  const [brochureAdvisorNote, setBrochureAdvisorNote] = useState('');
  const [brochurePreviewHtml, setBrochurePreviewHtml] = useState<string | null>(null);

  // WhatsApp & Site Visit Enquiry State
  const [manualWhatsappRecipient, setManualWhatsappRecipient] = useState('');
  const [waCopied, setWaCopied] = useState(false);
  const [visitorName, setVisitorName] = useState('');
  const [visitorPhone, setVisitorPhone] = useState('');
  const [visitorEmail, setVisitorEmail] = useState('');
  const [preferredDate, setPreferredDate] = useState('');
  const [enquirySubmitted, setEnquirySubmitted] = useState<LeadAppointment | null>(null);
  const [enquiryError, setEnquiryError] = useState<string | null>(null);

  const activeTheme = getThemeById(themeId);
  const whatsappMessage = `Hello, I am reviewing ${activePack.projectName} (${activePack.sectorLocality}) — Tower ${tower}, Level ${floor}, Type ${selectedLayoutId ?? '3C'}, Interior Theme: ${activeTheme.name}. Please share official availability & current price sheet.`;
  const configuredWaDigits = (activePack.whatsappE164 || manualWhatsappRecipient).replace(/[^\d]/g, '');
  const whatsappDeepLink = configuredWaDigits
    ? `https://wa.me/${configuredWaDigits}?text=${encodeURIComponent(whatsappMessage)}`
    : null;

  const handleGenerateBrochure = () => {
    const html = generatePersonalizedBrochureHtml({
      clientName: brochureClientName,
      advisorNote: brochureAdvisorNote,
      pack: activePack,
      tower,
      floor,
      layout: activeLayout,
      themeId,
      finishes,
      adminPriceLabel,
      availabilityLabel,
    });
    setBrochurePreviewHtml(html);
  };

  const handleDownloadBrochure = () => {
    const html =
      brochurePreviewHtml ??
      generatePersonalizedBrochureHtml({
        clientName: brochureClientName,
        advisorNote: brochureAdvisorNote,
        pack: activePack,
        tower,
        floor,
        layout: activeLayout,
        themeId,
        finishes,
        adminPriceLabel,
        availabilityLabel,
      });
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activePack.slug}-T${tower}-L${floor}-${themeId}.html`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleSubmitEnquiry = (e: React.FormEvent) => {
    e.preventDefault();
    if (!visitorName.trim() || (!visitorPhone.trim() && !visitorEmail.trim())) {
      setEnquiryError('Please provide your name and a phone number or email address.');
      return;
    }
    setEnquiryError(null);
    const created = submitSiteVisitEnquiry({
      visitorName,
      visitorPhone,
      visitorEmail,
      preferredDate,
      interestedTower: tower,
      interestedFloor: floor,
      interestedLayout: selectedLayoutId,
      savedConfigSummary: `${activeTheme.name} (${savedConfigs.length} saved presets)`,
      channel: 'web_enquiry',
    });
    setEnquirySubmitted(created);
    setVisitorName('');
    setVisitorPhone('');
    setVisitorEmail('');
  };

  const favLayoutKey = `layout:${selectedLayoutId ?? '3C'}`;
  const isCurrentFav = favourites.includes(favLayoutKey) || favourites.includes(unitKey);

  return (
    <section className="advisory-section" id="advisory" aria-labelledby="advisory-heading">
      <div className="advisory-header">
        <div>
          <span className="eyebrow">06 / VERIFIED PROPERTY ADVISORY &amp; RESIDENT DESK</span>
          <h2 id="advisory-heading">{activePack.projectName} — Specifications &amp; Tools</h2>
          <p className="advisory-subtitle">{activePack.provenanceDisclaimer}</p>
        </div>
        <div className="advisory-header-actions">
          <button
            type="button"
            id="fav-current-unit-btn"
            className={isCurrentFav ? 'adv-pill is-fav' : 'adv-pill'}
            aria-pressed={isCurrentFav}
            onClick={() => toggleFavourite(favLayoutKey)}
          >
            {isCurrentFav ? `★ Favourited Type ${selectedLayoutId}` : `☆ Favourite Type ${selectedLayoutId}`}
          </button>
          <span className="adv-fav-count" data-testid="favourites-count">
            {favourites.length} Favourites
          </span>
        </div>
      </div>

      {/* 1. Apartment Layout Side-by-Side Comparison + Favourites */}
      <div className="adv-grid-wide">
        <article className="adv-card">
          <div className="adv-card-head">
            <div>
              <h3>Apartment Configuration Comparison</h3>
              <small>Select 2–4 documented residences to compare verified areas &amp; exposures</small>
            </div>
            <div className="adv-chip-row" role="group" aria-label="Toggle residences in comparison">
              {activePack.layouts.map((lay) => {
                const inComp = compareLayoutIds.includes(lay.id);
                const isFav = favourites.includes(`layout:${lay.id}`);
                return (
                  <div key={lay.id} className="adv-chip-pair">
                    <button
                      type="button"
                      className={inComp ? 'adv-chip is-active' : 'adv-chip'}
                      data-compare-layout={lay.id}
                      aria-pressed={inComp}
                      onClick={() => toggleCompareLayout(lay.id)}
                    >
                      {inComp ? `✓ Type ${lay.id}` : `+ Type ${lay.id}`}
                    </button>
                    <button
                      type="button"
                      className={isFav ? 'adv-star is-fav' : 'adv-star'}
                      aria-label={`Favourite Type ${lay.id}`}
                      onClick={() => toggleFavourite(`layout:${lay.id}`)}
                    >
                      {isFav ? '★' : '☆'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="adv-table-wrap">
            <table className="adv-compare-table">
              <thead>
                <tr>
                  <th>Specification</th>
                  {compareLayoutIds.map((id) => (
                    <th key={id}>Type {id}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Typology</td>
                  {compareLayoutIds.map((id) => {
                    const lay = activePack.layouts.find((l) => l.id === id);
                    return <td key={id}>{lay?.name ?? '—'}</td>;
                  })}
                </tr>
                <tr>
                  <td>Super Area</td>
                  {compareLayoutIds.map((id) => {
                    const lay = activePack.layouts.find((l) => l.id === id);
                    return <td key={id}>{lay ? `${lay.areas.superSqft.toLocaleString()} sq ft` : '—'}</td>;
                  })}
                </tr>
                <tr>
                  <td>Carpet Area</td>
                  {compareLayoutIds.map((id) => {
                    const lay = activePack.layouts.find((l) => l.id === id);
                    return <td key={id}>{lay ? `${lay.areas.carpetSqft.toLocaleString()} sq ft` : '—'}</td>;
                  })}
                </tr>
                <tr>
                  <td>Balcony Area</td>
                  {compareLayoutIds.map((id) => {
                    const lay = activePack.layouts.find((l) => l.id === id);
                    return <td key={id}>{lay ? `${lay.areas.balconySqft} sq ft` : '—'}</td>;
                  })}
                </tr>
                <tr>
                  <td>Carpet / Super Ratio</td>
                  {compareLayoutIds.map((id) => {
                    const lay = activePack.layouts.find((l) => l.id === id);
                    return (
                      <td key={id}>
                        {lay ? `${((lay.areas.carpetSqft / lay.areas.superSqft) * 100).toFixed(1)}%` : '—'}
                      </td>
                    );
                  })}
                </tr>
                <tr>
                  <td>Official Pricing / Status</td>
                  {compareLayoutIds.map((id) => {
                    const matchingOverride = Object.values(unitOverrides).find(
                      (u) => u.layoutId === id && u.adminPriceInr,
                    );
                    return (
                      <td key={id} className="muted-cell">
                        {matchingOverride
                          ? `${formatInrCompact(matchingOverride.adminPriceInr)} (Admin Entry)`
                          : 'Unpublished · Quote via Desk'}
                      </td>
                    );
                  })}
                </tr>
              </tbody>
            </table>
          </div>
        </article>

        {/* 2. Verified Regulatory, Occupation Certificate & Provenance Ledger */}
        <article className="adv-card">
          <h3>Verified Property &amp; RERA Record</h3>
          <ul className="adv-facts-list">
            <li>
              <strong>Architects:</strong> {activePack.project.architects?.designArchitect} · Exec:{' '}
              {activePack.project.architects?.executiveArchitect}
            </li>
            <li>
              <strong>Total Sanctioned Program:</strong> {activePack.project.residences} residences
              (+ {activePack.project.serviceUnits ?? 0} service · {activePack.project.ewsUnits ?? 0}{' '}
              EWS) across {activePack.project.approvedSiteAcres ?? activePack.project.marketedAcres} acres
            </li>
            {activePack.reraIds.map((rid) => (
              <li key={rid}>
                <strong>Regulator Record:</strong> {rid}
              </li>
            ))}
            {activePack.occupationCertificates.map((oc) => (
              <li key={oc.phase}>
                <strong>Phase {oc.phase} OC ({oc.date}):</strong> {oc.summary}
              </li>
            ))}
          </ul>
          <p className="adv-footnote">
            Currently Selected Unit: <strong>Tower {tower} · Floor {floor}</strong> ({availabilityLabel}) ·{' '}
            <button type="button" className="adv-link-btn" onClick={() => setAdminMode(true)}>
              Open Sales Admin Inventory ↗
            </button>
          </p>
        </article>
      </div>

      {/* 3. Configurable EMI Estimator + Personalized Brochure + Enquiries */}
      <div className="adv-grid-three">
        {/* Configurable EMI Calculator */}
        <article className="adv-card" id="emi-calculator">
          <h3>Configurable EMI Estimator</h3>
          <p className="adv-card-desc">
            User-configurable financing model. Enter your own agreed or illustrative consideration (no
            official pricing is fabricated).
          </p>
          <div className="adv-form-stack">
            <label>
              <span>Illustrative / Quote Amount (INR)</span>
              <input
                id="emi-price-input"
                type="number"
                min={0}
                step={500000}
                placeholder="Enter amount (e.g. 55000000)"
                value={effectivePrincipal || ''}
                onChange={(e) => setEmiInputs({ emiPriceInr: Number(e.target.value) || 0 })}
              />
            </label>
            <div className="adv-inline-inputs">
              <label>
                <span>Down Payment ({emiDownPaymentPct}%)</span>
                <input
                  type="range"
                  min={10}
                  max={80}
                  step={5}
                  value={emiDownPaymentPct}
                  onChange={(e) => setEmiInputs({ emiDownPaymentPct: Number(e.target.value) })}
                />
              </label>
              <label>
                <span>Tenure ({emiTenureYears} yrs)</span>
                <input
                  type="range"
                  min={5}
                  max={30}
                  step={1}
                  value={emiTenureYears}
                  onChange={(e) => setEmiInputs({ emiTenureYears: Number(e.target.value) })}
                />
              </label>
            </div>
            <label>
              <span>Interest Rate ({emiInterestRatePct.toFixed(2)}% p.a.)</span>
              <input
                id="emi-rate-input"
                type="number"
                min={5}
                max={18}
                step={0.1}
                value={emiInterestRatePct}
                onChange={(e) => setEmiInputs({ emiInterestRatePct: Number(e.target.value) || 8.5 })}
              />
            </label>
          </div>
          <div className="adv-emi-output" data-testid="emi-output" aria-live="polite">
            <div>
              <small>Estimated Monthly EMI</small>
              <strong>
                {emi.monthlyEmiInr > 0
                  ? `₹${emi.monthlyEmiInr.toLocaleString('en-IN')} / mo`
                  : 'Enter consideration INR above'}
              </strong>
            </div>
            <div>
              <small>Loan Principal ({100 - emiDownPaymentPct}%)</small>
              <span>{formatInrCompact(emi.loanPrincipalInr)}</span>
            </div>
            <div>
              <small>Total Interest ({emiTenureYears} yrs)</small>
              <span>{formatInrCompact(emi.totalInterestInr)}</span>
            </div>
          </div>
        </article>

        {/* Personalized Brochure & WhatsApp Desk */}
        <article className="adv-card" id="brochure-whatsapp">
          <h3>Personalized Dossier &amp; WhatsApp</h3>
          <p className="adv-card-desc">
            Generate a custom specification dossier with your selected Theme ({activeTheme.name}) and
            verified floor dimensions.
          </p>
          <div className="adv-form-stack">
            <label>
              <span>Resident / Client Name</span>
              <input
                id="brochure-client-name"
                type="text"
                placeholder="e.g. Aarav Mehta"
                value={brochureClientName}
                onChange={(e) => setBrochureClientName(e.target.value)}
              />
            </label>
            <label>
              <span>Session Note (Optional)</span>
              <input
                type="text"
                placeholder="Vastu NE wing preference, Floor 18"
                value={brochureAdvisorNote}
                onChange={(e) => setBrochureAdvisorNote(e.target.value)}
              />
            </label>
            <div className="adv-btn-row">
              <button type="button" id="generate-brochure-btn" className="adv-primary-btn" onClick={handleGenerateBrochure}>
                Preview Dossier
              </button>
              <button type="button" id="download-brochure-btn" className="adv-sec-btn" onClick={handleDownloadBrochure}>
                Download HTML
              </button>
            </div>
          </div>

          <hr className="adv-sep" />

          <div className="adv-wa-box">
            <strong>WhatsApp Advisory Share</strong>
            <small>
              {activePack.whatsappE164
                ? `Configured Sales Desk: ${activePack.whatsappE164}`
                : 'No official brokerage WhatsApp is configured yet — copy summary below or enter your advisor number.'}
            </small>
            {!activePack.whatsappE164 && (
              <input
                type="tel"
                placeholder="Optional advisor WhatsApp (+91...)"
                value={manualWhatsappRecipient}
                onChange={(e) => setManualWhatsappRecipient(e.target.value)}
              />
            )}
            <div className="adv-btn-row">
              <button
                type="button"
                id="copy-wa-summary-btn"
                className="adv-sec-btn"
                onClick={() => {
                  navigator.clipboard?.writeText(whatsappMessage).catch(() => {});
                  setWaCopied(true);
                  setTimeout(() => setWaCopied(false), 2000);
                }}
              >
                {waCopied ? 'Copied Summary ✓' : 'Copy WhatsApp Summary'}
              </button>
              {whatsappDeepLink && (
                <a
                  id="whatsapp-deeplink"
                  className="adv-primary-btn"
                  href={whatsappDeepLink}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open WhatsApp ↗
                </a>
              )}
            </div>
          </div>
        </article>

        {/* Honest Site Visit Enquiry Queue */}
        <article className="adv-card" id="site-visit-enquiry">
          <h3>Site Visit &amp; Dossier Enquiry</h3>
          <p className="adv-card-desc">
            Requests enter the advisory queue as <em>Pending Contact</em>; no visit time is booked
            automatically.
          </p>
          <form className="adv-form-stack" onSubmit={handleSubmitEnquiry}>
            <label>
              <span>Full Name *</span>
              <input
                id="enquiry-name"
                type="text"
                required
                placeholder="Your full name"
                value={visitorName}
                onChange={(e) => setVisitorName(e.target.value)}
              />
            </label>
            <div className="adv-inline-inputs">
              <label>
                <span>Phone</span>
                <input
                  id="enquiry-phone"
                  type="tel"
                  placeholder="+91 98..."
                  value={visitorPhone}
                  onChange={(e) => setVisitorPhone(e.target.value)}
                />
              </label>
              <label>
                <span>Email</span>
                <input
                  id="enquiry-email"
                  type="email"
                  placeholder="name@example.com"
                  value={visitorEmail}
                  onChange={(e) => setVisitorEmail(e.target.value)}
                />
              </label>
            </div>
            <label>
              <span>Preferred Date Request</span>
              <input
                id="enquiry-date"
                type="date"
                value={preferredDate}
                onChange={(e) => setPreferredDate(e.target.value)}
              />
            </label>
            <small className="adv-context-note">
              Attached context: Tower {tower} · Floor {floor} · Type {selectedLayoutId} · Theme{' '}
              {activeTheme.name}
            </small>
            {enquiryError && <p className="adv-err">{enquiryError}</p>}
            <button type="submit" id="submit-enquiry-btn" className="adv-primary-btn">
              Submit Request (Pending Sales Contact)
            </button>
          </form>

          {enquirySubmitted && (() => {
            const liveLead = leads.find((l) => l.id === enquirySubmitted.id) ?? enquirySubmitted;
            const syncLabel =
              liveLead.syncStatus === 'webhook_synced'
                ? `Synced to ${liveLead.syncEndpointLabel ?? 'CRM webhook'}`
                : liveLead.syncStatus === 'webhook_failed'
                  ? 'Saved in Local Queue (CRM retry pending)'
                  : 'Saved in Local Advisory Queue';
            return (
              <div className="adv-enquiry-receipt" data-testid="enquiry-receipt" role="status">
                <strong>Recorded in Advisory Queue ({liveLead.id})</strong>
                <p>
                  Status: <code>{liveLead.status}</code> · {syncLabel}. No appointment is confirmed
                  yet — accessible inside Sales Admin for follow-up.
                </p>
              </div>
            );
          })()}
        </article>
      </div>

      {/* Personalized Brochure Print Preview Modal */}
      {brochurePreviewHtml && (
        <div
          id="brochure-preview-modal"
          className="adv-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Personalized Architectural Dossier Preview"
        >
          <div className="adv-modal-sheet">
            <div className="adv-modal-bar">
              <strong>Personalized Residence Dossier Preview</strong>
              <div className="adv-btn-row">
                <button type="button" className="adv-sec-btn" onClick={handleDownloadBrochure}>
                  Download HTML
                </button>
                <button
                  type="button"
                  id="close-brochure-modal-btn"
                  className="adv-primary-btn"
                  onClick={() => setBrochurePreviewHtml(null)}
                >
                  Close Preview ×
                </button>
              </div>
            </div>
            <iframe
              title="Personalized Architectural Brochure Document"
              className="adv-brochure-iframe"
              srcDoc={brochurePreviewHtml}
            />
          </div>
        </div>
      )}
    </section>
  );
}

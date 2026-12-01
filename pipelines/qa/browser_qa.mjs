import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..');
const QA_OUT_DIR = path.join(__dirname, 'output');

function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 4173;
      server.close((err) => (err ? reject(err) : resolve(port)));
    });
    server.on('error', reject);
  });
}

async function waitForServer(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for preview server at ${url}`);
}

async function launchBrowser() {
  const launchArgs = [
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-webgl',
    '--ignore-gpu-blocklist',
  ];

  // Try Playwright-managed Chromium first; fall back to Brave Browser if needed
  try {
    return await chromium.launch({ headless: true, args: launchArgs });
  } catch (primaryErr) {
    const bravePath = '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser';
    if (fs.existsSync(bravePath)) {
      return await chromium.launch({
        headless: true,
        executablePath: bravePath,
        args: launchArgs,
      });
    }
    throw primaryErr;
  }
}

async function setRangeValue(page, selector, value) {
  await page.locator(selector).evaluate((el, val) => {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(el, String(val));
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, value);
}

async function runQA() {
  fs.mkdirSync(QA_OUT_DIR, { recursive: true });
  const distDir = path.join(REPO_ROOT, 'dist');
  if (!fs.existsSync(distDir)) {
    throw new Error('dist/ not found. Run "npm run build" before browser QA.');
  }

  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}/`;
  const previewProc = spawn(
    'npx',
    ['vite', 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
    { cwd: REPO_ROOT, stdio: ['ignore', 'pipe', 'pipe'] },
  );

  let browser;
  const report = {
    timestamp: new Date().toISOString(),
    baseUrl,
    checks: [],
    screenshots: [],
    consoleErrors: [],
    pageErrors: [],
    failedRequests: [],
  };

  try {
    await waitForServer(baseUrl);
    browser = await launchBrowser();

    // 1. Desktop WebGL + GLB + Interactive Flow
    const desktopCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await desktopCtx.newPage();

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const loc = msg.location()?.url ? ` @ ${msg.location().url}` : '';
        report.consoleErrors.push(`${msg.text()}${loc}`);
      }
    });
    page.on('response', (res) => {
      if (res.status() >= 400) {
        report.failedRequests.push(`${res.status()} ${res.url()}`);
      }
    });
    page.on('pageerror', (err) => {
      report.pageErrors.push(String(err));
    });
    page.on('requestfailed', (req) => {
      report.failedRequests.push(`${req.url()} (${req.failure()?.errorText ?? 'failed'})`);
    });

    await page.goto(baseUrl, { waitUntil: 'networkidle' });
    await page.waitForSelector('canvas');
    await page.waitForFunction(
      () => document.getElementById('stage-label')?.getAttribute('data-model-source') === 'blender-glb',
      null,
      { timeout: 12000 },
    );
    await page.waitForTimeout(850);

    const attributionText = await page.locator('#geo-attribution').textContent();
    assert.ok(
      attributionText?.includes('OpenStreetMap') && attributionText?.includes('Copernicus DEM'),
      'Required geographic attributions missing',
    );
    const stage1Title = await page.locator('.descent-title').textContent();
    assert.ok(stage1Title?.includes('Aravalli'), 'Stage 1 city aerial title missing');

    const canvasDims = await page.evaluate(() => {
      const c = document.querySelector('canvas');
      if (!c) return null;
      const rect = c.getBoundingClientRect();
      return {
        width: rect.width,
        height: rect.height,
        bufferW: c.width,
        bufferH: c.height,
      };
    });
    assert.ok(canvasDims && canvasDims.width > 500 && canvasDims.height > 400, 'Desktop canvas size invalid');

    const desktopStage1Shot = path.join(QA_OUT_DIR, 'qa_desktop_stage1_city.png');
    await page.screenshot({ path: desktopStage1Shot });
    report.screenshots.push(path.relative(REPO_ROOT, desktopStage1Shot));

    // Jump to Stage 4 (Boundary reveal) and Stage 6 (Sanctuary amenities)
    await page.click('button[data-stage="4"]');
    await page.waitForTimeout(1150);
    const desktopStage4Shot = path.join(QA_OUT_DIR, 'qa_desktop_stage4_boundary.png');
    await page.screenshot({ path: desktopStage4Shot });
    report.screenshots.push(path.relative(REPO_ROOT, desktopStage4Shot));

    await page.click('button[data-stage="6"]');
    await page.waitForTimeout(1250);
    const desktopStage6Shot = path.join(QA_OUT_DIR, 'qa_desktop_stage6_courtyard.png');
    await page.screenshot({ path: desktopStage6Shot });
    report.screenshots.push(path.relative(REPO_ROOT, desktopStage6Shot));

    // Advance into Stage 7 (Interactive Explore)
    await page.click('#skip-to-explore');
    await page.waitForFunction(
      () => {
        const el = document.getElementById('stage-label');
        return el?.getAttribute('data-model-source') === 'blender-glb' && el?.textContent?.includes('ARCHITECTURAL 3D');
      },
      null,
      { timeout: 10000 },
    );
    await page.waitForSelector('.control-aside.control-aside-open');
    await page.waitForTimeout(900);
    report.checks.push({
      name: 'opening_descent_and_progressive_glb_loaded',
      status: 'passed',
      canvasDims,
    });

    const desktopMasterShot = path.join(QA_OUT_DIR, 'qa_desktop_master.png');
    await page.screenshot({ path: desktopMasterShot });
    report.screenshots.push(path.relative(REPO_ROOT, desktopMasterShot));

    assert.equal(
      await page.locator('[data-testid="explore-scroll-cue"]').count(),
      1,
      'Visible scroll mouse cue missing in Stage 7 Explore',
    );

    // Signature GSAP Disassembly + Overhead Perspective + Selectable Floor Units
    await page.click('button[data-tower="B"]');
    await setRangeValue(page, '#floor-range', 22);
    await page.click('#extract-floor-btn');
    await page.waitForFunction(
      () =>
        document.getElementById('stage-label')?.textContent?.includes('EXTRACTED') &&
        document.getElementById('explode-output')?.textContent?.trim() === '100%',
      null,
      { timeout: 15000 },
    );
    await page.waitForTimeout(1050);

    const extractedShot = path.join(QA_OUT_DIR, 'qa_desktop_extracted_overhead.png');
    await page.screenshot({ path: extractedShot });
    report.screenshots.push(path.relative(REPO_ROOT, extractedShot));

    // Select an individual apartment wing on the extracted floor & confirm URL persistence across reload
    await page.click('button[data-unit-btn="1"]');
    await page.waitForTimeout(550);
    const unitPressed = await page.locator('button[data-unit-btn="1"]').getAttribute('aria-pressed');
    assert.equal(unitPressed, 'true', 'Selected wing button should set aria-pressed="true"');
    const unitUrl = page.url();
    assert.ok(
      unitUrl.includes('tower=B') && unitUrl.includes('floor=22') && unitUrl.includes('slot=1'),
      `URL should persist selection cleanly (got ${unitUrl})`,
    );

    const unitSelectedShot = path.join(QA_OUT_DIR, 'qa_desktop_unit_selected.png');
    await page.screenshot({ path: unitSelectedShot });
    report.screenshots.push(path.relative(REPO_ROOT, unitSelectedShot));

    console.log('[browser_qa] Reloading persisted URL selection...');
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForFunction(
      () => document.getElementById('stage-label')?.textContent?.includes('EXTRACTED'),
      null,
      { timeout: 10000 },
    );
    assert.equal((await page.locator('#floor-output').textContent())?.trim(), '22');
    report.checks.push({
      name: 'signature_disassembly_unit_selection_and_url_reload',
      status: 'passed',
    });

    // Rapid selection switching, keyboard shortcuts, and orbit camera interruption
    console.log('[browser_qa] Testing rapid tower switching, keyboard shortcuts & bidirectional scroll...');
    await page.click('#reset-view');
    await page.waitForTimeout(550);
    await page.keyboard.press('d');
    await page.keyboard.press('ArrowUp');
    await page.click('button[data-tower="C"]');
    await page.click('button[data-tower="E"]');
    await page.click('button[data-tower="B"]');
    await setRangeValue(page, '#floor-range', 33);
    const levelB = await page.locator('#floor-output').textContent();
    assert.equal(levelB?.trim(), '33');

    await page.click('button[data-tower="C"]');
    const levelC = await page.locator('#floor-output').textContent();
    assert.equal(levelC?.trim(), '30');

    // Interactive orbit drag across 3D canvas + keyboard Escape cleanup
    const canvasBox = await page.locator('.stage canvas').boundingBox();
    assert.ok(canvasBox, 'Canvas bounding box missing');
    await page.mouse.move(canvasBox.x + canvasBox.width * 0.5, canvasBox.y + canvasBox.height * 0.5);
    await page.mouse.down();
    await page.mouse.move(
      canvasBox.x + canvasBox.width * 0.65,
      canvasBox.y + canvasBox.height * 0.45,
      { steps: 8 },
    );
    await page.mouse.up();

    // Full-screen wheel scroll over LEFT 3D canvas must scroll page vertically cleanly
    await page.mouse.move(canvasBox.x + canvasBox.width * 0.28, canvasBox.y + canvasBox.height * 0.5);
    const wheelBeforeExplore = await page.evaluate(() => window.scrollY);
    await page.mouse.wheel(0, 420);
    await page.waitForTimeout(550);
    const wheelAfterExplore = await page.evaluate(() => window.scrollY);
    assert.ok(
      wheelAfterExplore > wheelBeforeExplore + 120,
      `Expected wheel over left 3D canvas to scroll page vertically (${wheelBeforeExplore} -> ${wheelAfterExplore})`,
    );

    // Forward & Reverse deterministic scroll check inside disassembly track
    const scrollInfo = await page.evaluate(() => {
      const sec = document.getElementById('explore');
      const track = Math.max(1, (sec?.offsetHeight ?? 4000) - window.innerHeight + 58);
      return { track };
    });
    await page.evaluate((y) => window.scrollTo(0, y), Math.round(scrollInfo.track * 0.96));
    await page.waitForFunction(
      () => parseInt(document.getElementById('explode-output')?.textContent ?? '0', 10) >= 70,
      null,
      { timeout: 6000 },
    );
    const scrolledSpread = parseInt(
      (await page.locator('#explode-output').textContent()) ?? '0',
      10,
    );
    assert.ok(scrolledSpread >= 70, `Forward scroll should drive disassembly (got ${scrolledSpread}%)`);

    await page.evaluate((y) => window.scrollTo(0, y), Math.round(scrollInfo.track * 0.74));
    try {
      await page.waitForFunction(
        () => parseInt(document.getElementById('explode-output')?.textContent ?? '100', 10) <= 15,
        null,
        { timeout: 6000 },
      );
    } catch (err) {
      const diag = await page.evaluate(() => ({
        sy: window.scrollY,
        exp: document.getElementById('explode-output')?.textContent,
        stage: document.getElementById('stage-label')?.textContent,
      }));
      throw new Error(`Reverse scroll timeout: ${JSON.stringify(diag)} (${err.message})`);
    }
    const reversedSpread = parseInt(
      (await page.locator('#explode-output').textContent()) ?? '100',
      10,
    );
    assert.ok(reversedSpread <= 15, `Reverse scroll should reassemble floors (got ${reversedSpread}%)`);
    report.checks.push({
      name: 'rapid_switching_keyboard_orbit_and_bidirectional_scroll',
      status: 'passed',
    });

    // Switch back to Tower A, set disassembly 65%, switch to Dusk study & Focus Tower A
    await page.click('button[data-tower="A"]');
    await setRangeValue(page, '#explode-range', 65);
    await page.getByRole('button', { name: 'Dusk study' }).click();
    await page.getByRole('button', { name: /Focus Tower A/i }).click();
    await page.waitForTimeout(1000);

    const desktopDuskShot = path.join(QA_OUT_DIR, 'qa_desktop_exploded_dusk.png');
    await page.screenshot({ path: desktopDuskShot });
    report.screenshots.push(path.relative(REPO_ROOT, desktopDuskShot));

    // Verify slot selection & D/E unresolved guardrail
    // On Tower A Floor 30 (stepped upper wing > 29), 2 upper slots exist: ["3C", "3A"]
    await page.getByRole('button', { name: /Typical slot 1 · 3C/i }).click();
    const detailText = await page.locator('#plans .detail').textContent();
    assert.ok(detailText?.includes('2,595 sq ft super area'), 'Type 3C super area missing');
    assert.ok(detailText?.includes('1,432 sq ft carpet area'), 'Type 3C carpet area missing');
    assert.ok(detailText?.includes('4030 x 7255'), 'HRERA A-32/A-40 room dimension missing');
    await page.locator('#plans').scrollIntoViewIfNeeded();
    await page.waitForTimeout(350);
    const desktopPlansShot = path.join(QA_OUT_DIR, 'qa_desktop_blueprint.png');
    await page.screenshot({ path: desktopPlansShot });
    report.screenshots.push(path.relative(REPO_ROOT, desktopPlansShot));

    // Switch to Tower D (33 floors, typical plate at floor 30 has 4 slots)
    await page.click('button[data-tower="D"]');
    await page.getByRole('button', { name: /Typical slot 1 · 3C/i }).click();
    const towerDDetail = await page.locator('#plans .detail').textContent();
    assert.ok(
      towerDDetail?.includes('Official flat unit numbers remain unresolved'),
      'Tower D unresolved flat ID notice missing',
    );
    report.checks.push({ name: 'layout_provenance_and_d_e_guardrail', status: 'passed' });

    // Type 3C Blueprint-to-Reality 10-Stage Studio QA
    console.log('[browser_qa] Testing Type 3C Blueprint-to-Reality Studio...');
    await page.locator('#interior-3c').scrollIntoViewIfNeeded();
    await page.waitForTimeout(550);

    // Stage 02: Architectural Linework + Synchronized CAD SVG
    await page.locator('.apt3c-stage-grid button').nth(1).click();
    await page.waitForTimeout(650);
    const stage2Heading = await page.locator('#interior-3c-heading').textContent();
    assert.ok(stage2Heading?.includes('Architectural Linework'), `Expected Stage 2 heading, got ${stage2Heading}`);
    const aptBlueprintShot = path.join(QA_OUT_DIR, 'qa_desktop_apt3c_blueprint.png');
    await page.screenshot({ path: aptBlueprintShot });
    report.screenshots.push(path.relative(REPO_ROOT, aptBlueprintShot));

    // Stage 07: Cutaway Walls + Kitchen & Bath Fittings
    await page.locator('.apt3c-stage-grid button').nth(6).click();
    await page.locator('#interior-3c').getByRole('button', { name: 'Cutaway' }).click();
    await page.waitForTimeout(750);
    const aptCutawayShot = path.join(QA_OUT_DIR, 'qa_desktop_apt3c_cutaway.png');
    await page.screenshot({ path: aptCutawayShot });
    report.screenshots.push(path.relative(REPO_ROOT, aptCutawayShot));

    // Stage 10: Complete Furnished Residence + Room Selection Inspection
    await page.locator('.apt3c-stage-grid button').nth(9).click();
    await page.locator('#interior-3c').getByRole('button', { name: 'Full Walls' }).click();
    await page.locator('#interior-3c .apt3c-room-pills button', { hasText: 'Living & Dining' }).click();
    await page.waitForTimeout(1050);
    const roomReadout = await page.locator('#interior-3c .apt3c-room-readout').textContent();
    assert.ok(
      roomReadout?.includes("13'3\"") && roomReadout?.includes('4030 x 7255'),
      `Living room readout missing verified dimensions: ${roomReadout}`,
    );
    const aptCompleteShot = path.join(QA_OUT_DIR, 'qa_desktop_apt3c_complete.png');
    await page.screenshot({ path: aptCompleteShot });
    report.screenshots.push(path.relative(REPO_ROOT, aptCompleteShot));

    // Empty Apartment Mode + Section Plane Clipping + Top-Down View
    await page.locator('#interior-3c').getByRole('button', { name: 'Top Plan' }).click();
    await page.locator('#interior-3c').getByRole('button', { name: 'Empty Apt' }).click();
    await page.locator('#interior-3c .toggle-pill').click();
    await page.waitForTimeout(950);
    const aptSectionEmptyShot = path.join(QA_OUT_DIR, 'qa_desktop_apt3c_section_empty.png');
    await page.screenshot({ path: aptSectionEmptyShot });
    report.screenshots.push(path.relative(REPO_ROOT, aptSectionEmptyShot));

    // Reversible Bidirectional Scroll inside #interior-3c
    const intScroll = await page.evaluate(() => {
      const el = document.getElementById('interior-3c');
      const top = window.scrollY + (el?.getBoundingClientRect().top ?? 0);
      const track = Math.max(1, (el?.offsetHeight ?? 4000) - window.innerHeight);
      return { top, track };
    });
    await page.evaluate((y) => window.scrollTo(0, y), Math.round(intScroll.top + intScroll.track * 0.96));
    await page.waitForFunction(
      () => document.getElementById('interior-3c-heading')?.textContent?.includes('Cinematic Residence Orbit'),
      null,
      { timeout: 5000 },
    );
    const fwdHeading = await page.locator('#interior-3c-heading').textContent();
    assert.ok(fwdHeading?.includes('Cinematic Residence Orbit'), `Expected Stage 10 after forward scroll, got ${fwdHeading}`);

    await page.evaluate((y) => window.scrollTo(0, y), Math.round(intScroll.top + intScroll.track * 0.16));
    await page.waitForFunction(() => {
      const txt = document.getElementById('interior-3c-heading')?.textContent ?? '';
      return txt.includes('Architectural Linework') || txt.includes('Rooms & Dimensions');
    }, null, { timeout: 5000 });
    const revHeading = await page.locator('#interior-3c-heading').textContent();
    assert.ok(
      revHeading?.includes('Architectural Linework') || revHeading?.includes('Rooms & Dimensions'),
      `Expected Stage 2/3 after reverse scroll, got ${revHeading}`,
    );

    // Multi-typology 3D & CAD layout switch + full-screen wheel scroll over interior canvas
    await page.click('[data-testid="layout-pill-4"]');
    await page.waitForTimeout(300);
    const panel4Txt = await page.locator('#interior-3c .apt3c-panel-head').textContent();
    assert.ok(panel4Txt?.includes('3,395 sq ft'), `Expected Type 4 sq ft in studio panel, got ${panel4Txt}`);
    await page.click('[data-testid="layout-pill-3C"]');
    await page.waitForTimeout(250);

    const aptBox = await page.locator('#interior-3c .apt3c-canvas-shell').boundingBox();
    assert.ok(aptBox, 'Interior canvas bounding box missing');
    await page.mouse.move(aptBox.x + aptBox.width * 0.28, aptBox.y + aptBox.height * 0.5);
    const wheelBeforeInt = await page.evaluate(() => window.scrollY);
    await page.mouse.wheel(0, 420);
    await page.waitForTimeout(550);
    const wheelAfterInt = await page.evaluate(() => window.scrollY);
    assert.ok(
      wheelAfterInt > wheelBeforeInt + 120,
      `Expected wheel over Interior 3D canvas to scroll vertically (${wheelBeforeInt} -> ${wheelAfterInt})`,
    );

    report.checks.push({
      name: 'type3c_blueprint_to_reality_and_reversible_scroll',
      status: 'passed',
    });
    console.log('[browser_qa] Type 3C Desktop QA complete.');

    // 1b. Continuous Photorealistic Architectural Walkthrough QA
    console.log('[browser_qa] Testing Photorealistic Walkthrough & Solar Horizon...');
    await page.locator('#walkthrough').scrollIntoViewIfNeeded();
    await page.waitForTimeout(550);

    // Stop 01: Dollhouse Exterior Cutaway
    await page.locator('#walkthrough').getByRole('button', { name: 'Dollhouse Top' }).click();
    await page.waitForTimeout(1050);
    const wtDollhouseShot = path.join(QA_OUT_DIR, 'qa_desktop_wt_dollhouse.png');
    await page.screenshot({ path: wtDollhouseShot });
    report.screenshots.push(path.relative(REPO_ROOT, wtDollhouseShot));

    // Stop 03: Eye-level Living & Sunset Lighting
    await page.locator('#walkthrough').getByRole('button', { name: '03 Living Eye' }).click();
    await page.locator('#walkthrough').getByRole('button', { name: 'Sunset 17:40' }).click();
    await page.waitForTimeout(1150);
    const wtSunsetShot = path.join(QA_OUT_DIR, 'qa_desktop_wt_sunset.png');
    await page.screenshot({ path: wtSunsetShot });
    report.screenshots.push(path.relative(REPO_ROOT, wtSunsetShot));

    // Free Explore Night Mode + Mini-Plan Room Doorway Navigation -> Master
    await page.locator('#walkthrough').getByRole('button', { name: 'Night 21:00' }).click();
    await page.locator('#walkthrough .apt3c-room-pills button', { hasText: 'Master' }).click();
    await page.waitForTimeout(1600);
    const fovTransformAfter = await page.locator('#wt-minimap-fov').getAttribute('transform');
    assert.ok(fovTransformAfter?.includes('translate(') && fovTransformAfter?.includes('rotate('), `Expected live mini-map radar transform, got ${fovTransformAfter}`);
    const wtNightShot = path.join(QA_OUT_DIR, 'qa_desktop_wt_night_room.png');
    await page.screenshot({ path: wtNightShot });
    report.screenshots.push(path.relative(REPO_ROOT, wtNightShot));

    // Floor-specific Balcony Horizon (Tower E Floor 24 NW, Morning Sun)
    await page.locator('.wt-tower-strip button', { hasText: 'T-E' }).click();
    await page.locator('.wt-wing-strip button', { hasText: 'NW' }).click();
    await page.locator('#walkthrough').getByRole('button', { name: 'Morning 07:30' }).click();
    await page.locator('#walkthrough').getByRole('button', { name: /Step to Balcony/i }).click();
    await page.waitForFunction(
      () => document.getElementById('wt-heading')?.textContent?.includes('Balcony'),
      null,
      { timeout: 12000 },
    );
    await page.waitForTimeout(450);
    const balconyHeading = await page.locator('#wt-heading').textContent();
    assert.ok(balconyHeading?.includes('Balcony'), `Expected camera to reach Balcony, got ${balconyHeading}`);
    const wtBalconyShot = path.join(QA_OUT_DIR, 'qa_desktop_wt_balcony.png');
    await page.screenshot({ path: wtBalconyShot });
    report.screenshots.push(path.relative(REPO_ROOT, wtBalconyShot));

    // Walkthrough bidirectional scroll & full-screen wheel over left canvas
    await page.locator('#walkthrough').getByRole('button', { name: 'Guided Scroll Cruise' }).click();
    const wtScroll = await page.evaluate(() => {
      const el = document.getElementById('walkthrough');
      const top = window.scrollY + (el?.getBoundingClientRect().top ?? 0);
      const track = Math.max(1, (el?.offsetHeight ?? 3600) - window.innerHeight);
      return { top, track };
    });
    await page.evaluate((y) => window.scrollTo(0, y), Math.round(wtScroll.top + wtScroll.track * 0.25));
    await page.waitForTimeout(200);
    const wtBox = await page.locator('#walkthrough .wt-canvas-shell').boundingBox();
    assert.ok(wtBox, 'Walkthrough canvas box missing');
    await page.mouse.move(wtBox.x + wtBox.width * 0.28, wtBox.y + wtBox.height * 0.5);
    const wheelBeforeWt = await page.evaluate(() => window.scrollY);
    await page.mouse.wheel(0, 420);
    await page.waitForTimeout(550);
    const wheelAfterWt = await page.evaluate(() => window.scrollY);
    assert.ok(
      wheelAfterWt > wheelBeforeWt + 120,
      `Expected wheel over Walkthrough 3D canvas to scroll vertically (${wheelBeforeWt} -> ${wheelAfterWt})`,
    );
    await page.evaluate((y) => window.scrollTo(0, y), Math.round(wtScroll.top + wtScroll.track * 0.96));
    await page.waitForFunction(
      () => document.getElementById('wt-heading')?.textContent?.includes('Balcony'),
      null,
      { timeout: 6000 },
    );
    const wtEndTitle = await page.locator('#wt-heading').textContent();
    assert.ok(wtEndTitle?.includes('Balcony'), `Expected Balcony Panorama at end of scroll, got ${wtEndTitle}`);

    await page.evaluate((y) => window.scrollTo(0, y), Math.round(wtScroll.top + wtScroll.track * 0.04));
    await page.waitForFunction(
      () => document.getElementById('wt-heading')?.textContent?.includes('Dollhouse'),
      null,
      { timeout: 6000 },
    );
    const wtStartTitle = await page.locator('#wt-heading').textContent();
    assert.ok(wtStartTitle?.includes('Dollhouse'), `Expected Dollhouse after reverse scroll, got ${wtStartTitle}`);

    report.checks.push({
      name: 'photorealistic_walkthrough_navigation_solar_and_balcony',
      status: 'passed',
    });

    // 1c. Matched 13-Scene Cinema Sequence Director & Live 3D Hand-off QA
    console.log('[browser_qa] Testing Cinema Director & Matched Video↔3D Transitions...');
    await page.click('#cinema-drawer-btn');
    await page.waitForSelector('#cinema-director-drawer');
    await page.waitForFunction(
      () =>
        Array.from(document.querySelectorAll<HTMLImageElement>('#cinema-director-drawer img'))
          .slice(0, 8)
          .every((img) => img.complete && img.naturalWidth > 0),
      null,
      { timeout: 8000 },
    );
    await page.waitForTimeout(300);
    const sceneCardsCount = await page.locator('#cinema-director-drawer .cinema-card').count();
    assert.equal(sceneCardsCount, 13, `Expected all 13 cinematic scenes in drawer, got ${sceneCardsCount}`);
    const drawerShot = path.join(QA_OUT_DIR, 'qa_desktop_cinema_drawer.png');
    await page.screenshot({ path: drawerShot });
    report.screenshots.push(path.relative(REPO_ROOT, drawerShot));

    // Play Matched Scene 08 (Living Room Walkthrough) & verify crossfade handoff back into live 3D
    await page.locator('button[data-cinema-scene="08"]').click();
    await page.waitForSelector('#cinema-transition-stage.phase-playing', { timeout: 5000 });
    await page.waitForFunction(() => {
      const el = document.getElementById('cinema-transition-stage');
      return !el || getComputedStyle(el).opacity === '1';
    });
    const playingShot = path.join(QA_OUT_DIR, 'qa_desktop_cinema_playing.png');
    await page.screenshot({ path: playingShot });
    report.screenshots.push(path.relative(REPO_ROOT, playingShot));

    if (await page.locator('#cinema-return-live-btn').isVisible().catch(() => false)) {
      await page.keyboard.press('Escape');
    }
    await page.waitForFunction(
      () => document.querySelectorAll('#cinema-transition-stage').length === 0,
      null,
      { timeout: 6000 },
    );
    const overlayCount = await page.locator('#cinema-transition-stage').count();
    assert.equal(overlayCount, 0, 'Cinema transition overlay should cleanly unmount back to interactive 3D');
    report.checks.push({
      name: 'cinematic_13_scene_pipeline_and_matched_3d_handoff',
      status: 'passed',
    });

    // 1d. Interior 4 Themes, 7 Finish Channels, Split Compare, 3D Measure & Saved Tour QA
    console.log('[browser_qa] Testing 4 Interior Themes, Surface Customizer, Measure 3D & Share Tour...');
    await page.locator('#interior-3c').scrollIntoViewIfNeeded();
    await page.waitForTimeout(450);
    await page.click('button[data-studio-tab="themes"]');
    await page.waitForSelector('button[data-theme-id="timeless_luxury"]');
    await page.click('button[data-theme-id="timeless_luxury"]');
    await page.waitForTimeout(300);
    await page.click('button[data-theme-id="midnight_residence"]');
    await page.selectOption('select[data-finish-channel="flooring"]', 'nordic_ash');
    const customizerShot = path.join(QA_OUT_DIR, 'qa_desktop_themes_customizer.png');
    await page.screenshot({ path: customizerShot });
    report.screenshots.push(path.relative(REPO_ROOT, customizerShot));

    await page.click('button[data-studio-tab="tools"]');
    await page.click('#measure-toggle-btn');
    await page.click('#measure-preset-living-btn');
    const measureTxt = await page.locator('[data-testid="measure-readout"]').textContent();
    assert.ok(measureTxt?.includes('7.25 m'), `Expected 7.25 m readout, got ${measureTxt}`);
    await page.fill('#save-config-name-input', 'Midnight Ash QA');
    await page.click('#save-config-btn');
    const savedListTxt = await page.locator('[data-testid="saved-configs-list"]').textContent();
    assert.ok(savedListTxt?.includes('Midnight Ash QA'), 'Saved configuration missing');
    await page.click('#copy-share-tour-btn');
    const tourSearch = await page.evaluate(() => window.location.search);
    assert.ok(tourSearch.includes('theme=midnight_residence') && tourSearch.includes('tour=1'), 'Shareable tour URL missing theme/tour flags');
    await page.click('button[data-studio-tab="build"]');
    report.checks.push({
      name: 'interior_themes_material_customizer_measure_and_tour_share',
      status: 'passed',
    });

    // 1e. Advisory Suite: Apartment Compare, Configurable EMI, Brochure, Favourites & Honest Leads
    console.log('[browser_qa] Testing Advisory Suite (Compare, EMI, Brochure, Favourites, Enquiry)...');
    await page.locator('#advisory').scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    await page.click('button[data-compare-layout="4"]');
    await page.click('#fav-current-unit-btn');
    await page.fill('#emi-price-input', '55000000');
    const emiText = await page.locator('[data-testid="emi-output"]').textContent();
    assert.ok(emiText?.includes('₹') && emiText?.includes('/ mo'), `Expected calculated INR EMI, got ${emiText}`);

    await page.fill('#brochure-client-name', 'Aarav Mehta');
    await page.click('#generate-brochure-btn');
    await page.waitForSelector('#brochure-preview-modal');
    await page.click('#close-brochure-modal-btn');

    await page.fill('#enquiry-name', 'Aarav Mehta');
    await page.fill('#enquiry-phone', '+919800000001');
    await page.click('#submit-enquiry-btn');
    const receiptTxt = await page.locator('[data-testid="enquiry-receipt"]').textContent();
    assert.ok(
      receiptTxt?.includes('pending_developer_contact'),
      `Enquiry must honestly remain pending_developer_contact (got ${receiptTxt})`,
    );
    const advisoryShot = path.join(QA_OUT_DIR, 'qa_desktop_advisory_desk.png');
    await page.screenshot({ path: advisoryShot });
    report.screenshots.push(path.relative(REPO_ROOT, advisoryShot));
    report.checks.push({
      name: 'advisory_comparison_emi_brochure_favourites_and_honest_enquiry',
      status: 'passed',
    });

    // 1f. Fullscreen Sales-Gallery Presentation Mode + Manual Override
    console.log('[browser_qa] Testing Sales-Gallery Presentation Mode & Manual Override...');
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(250);
    await page.click('#presentation-mode-btn');
    await page.waitForSelector('#sales-gallery-bar');
    await page.click('button[data-gallery-chapter="theme_nordic"]');
    await page.waitForTimeout(450);
    const galleryText = await page.locator('#sales-gallery-bar').textContent();
    assert.ok(galleryText?.includes('MANUAL OVERRIDE'), 'Manual chapter jump should engage MANUAL OVERRIDE');
    const galleryShot = path.join(QA_OUT_DIR, 'qa_desktop_gallery_presentation.png');
    await page.screenshot({ path: galleryShot });
    report.screenshots.push(path.relative(REPO_ROOT, galleryShot));
    await page.click('#gallery-exit-btn');
    assert.equal(await page.locator('#sales-gallery-bar').count(), 0, 'Gallery bar should exit cleanly');
    report.checks.push({
      name: 'sales_gallery_presentation_and_manual_override',
      status: 'passed',
    });

    // 1g. Separated Sales Admin Console (Inventory Override, Leads, Blender Theme Previews)
    console.log('[browser_qa] Testing Separated Administration Console & Live Reflection...');
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.click('#admin-mode-btn');
    await page.waitForSelector('#sales-admin-console');
    assert.equal(await page.locator('#advisory').count(), 0, 'Customer experience should be separated when Admin Console is active');
    await page.selectOption('#admin-tower-select', 'A');
    await page.fill('#admin-floor-input', '18');
    await page.fill('#admin-flat-code-input', 'A-1802');
    await page.fill('#admin-price-input', '58500000');
    await page.click('#admin-save-unit-btn');
    const adminBodyText = await page.locator('#sales-admin-console').textContent();
    assert.ok(adminBodyText?.includes('A-1802') && adminBodyText?.includes('5.85 Cr'), 'Saved Admin unit override missing');
    await page.click('button[data-admin-tab="leads"]');
    const adminLeadsTxt = await page.locator('#sales-admin-console').textContent();
    assert.ok(adminLeadsTxt?.includes('Aarav Mehta'), 'Submitted enquiry missing from Admin Leads tab');
    await page.fill('#admin-crm-webhook-input', '/api/enquiries');
    await page.click('#admin-save-crm-btn');
    const crmNote = await page.locator('[data-testid="crm-sync-note"]').textContent();
    assert.ok(crmNote?.includes('/api/enquiries'), `Expected CRM webhook confirmation, got ${crmNote}`);
    assert.equal(await page.locator('#admin-export-csv-btn').count(), 1, 'Export CSV button missing');
    await page.fill('#admin-crm-webhook-input', '');
    await page.click('#admin-save-crm-btn');
    await page.click('button[data-admin-tab="assets"]');
    await page.waitForTimeout(450);
    const adminShot = path.join(QA_OUT_DIR, 'qa_desktop_admin_console.png');
    await page.screenshot({ path: adminShot });
    report.screenshots.push(path.relative(REPO_ROOT, adminShot));
    await page.click('#admin-return-customer-btn');
    await page.waitForSelector('#advisory');
    report.checks.push({
      name: 'separated_admin_console_inventory_leads_and_assets',
      status: 'passed',
    });

    await desktopCtx.close();

    // 2. Mobile responsive + Touch + Nav Sheet check (390x844)
    console.log('[browser_qa] Running mobile 390x844 Touch & Nav QA...');
    const mobileCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const mobilePage = await mobileCtx.newPage();
    await mobilePage.goto(baseUrl, { waitUntil: 'networkidle' });
    await mobilePage.waitForSelector('.stage canvas');
    await mobilePage.waitForTimeout(900);

    // Open & verify mobile slide-over menu grants full access to Cinematics, Gallery & Admin
    await mobilePage.click('#mobile-nav-btn');
    await mobilePage.waitForSelector('#mobile-nav-sheet');
    const mobileNavText = await mobilePage.locator('#mobile-nav-sheet').textContent();
    assert.ok(
      mobileNavText?.includes('Cinematics Director') && mobileNavText?.includes('Sales Admin'),
      'Mobile nav sheet must expose Cinematics & Sales Admin',
    );
    await mobilePage.click('#mobile-nav-btn');

    const overflowStage1 = await mobilePage.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    assert.equal(overflowStage1, false, 'Mobile Stage 1 has horizontal overflow');
    const mobileStage1Shot = path.join(QA_OUT_DIR, 'qa_mobile_stage1.png');
    await mobilePage.screenshot({ path: mobileStage1Shot });
    report.screenshots.push(path.relative(REPO_ROOT, mobileStage1Shot));

    await mobilePage.click('#skip-to-explore');
    await mobilePage.waitForSelector('.control-aside.control-aside-open');
    await mobilePage.waitForTimeout(850);

    // Touch tap / drag orbit interaction check on mobile canvas
    await mobilePage.touchscreen.tap(195, 220);
    await mobilePage.waitForTimeout(250);

    const overflow = await mobilePage.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    assert.equal(overflow, false, 'Mobile Explore viewport has horizontal overflow');
    const mobileShot = path.join(QA_OUT_DIR, 'qa_mobile.png');
    await mobilePage.screenshot({ path: mobileShot });
    report.screenshots.push(path.relative(REPO_ROOT, mobileShot));

    await mobilePage.locator('#interior-3c .apt3c-viewport').scrollIntoViewIfNeeded();
    await mobilePage.waitForTimeout(850);
    const overflowAptMobile = await mobilePage.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    assert.equal(overflowAptMobile, false, 'Mobile Type 3C Interior has horizontal overflow');
    const mobileAptShot = path.join(QA_OUT_DIR, 'qa_mobile_apt3c.png');
    await mobilePage.screenshot({ path: mobileAptShot });
    report.screenshots.push(path.relative(REPO_ROOT, mobileAptShot));

    await mobilePage.locator('#walkthrough').scrollIntoViewIfNeeded();
    await mobilePage.waitForTimeout(750);
    const overflowWtMobile = await mobilePage.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    assert.equal(overflowWtMobile, false, 'Mobile Walkthrough has horizontal overflow');
    const mobileWtShot = path.join(QA_OUT_DIR, 'qa_mobile_wt.png');
    await mobilePage.screenshot({ path: mobileWtShot });
    report.screenshots.push(path.relative(REPO_ROOT, mobileWtShot));

    report.checks.push({ name: 'mobile_responsive_touch_and_nav_layout', status: 'passed' });
    await mobileCtx.close();

    // 2b. Tablet responsive check (1024x768)
    console.log('[browser_qa] Running tablet 1024x768 QA...');
    const tabletCtx = await browser.newContext({ viewport: { width: 1024, height: 768 } });
    const tabletPage = await tabletCtx.newPage();
    await tabletPage.goto(baseUrl, { waitUntil: 'networkidle' });
    await tabletPage.waitForSelector('.stage canvas');
    await tabletPage.click('#skip-to-explore');
    await tabletPage.waitForTimeout(850);
    const tabletOverflow = await tabletPage.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    assert.equal(tabletOverflow, false, 'Tablet Explore has horizontal overflow');
    const tabletExploreShot = path.join(QA_OUT_DIR, 'qa_tablet_explore.png');
    await tabletPage.screenshot({ path: tabletExploreShot });
    report.screenshots.push(path.relative(REPO_ROOT, tabletExploreShot));
    await tabletPage.locator('#interior-3c .apt3c-viewport').scrollIntoViewIfNeeded();
    await tabletPage.waitForTimeout(850);
    const tabletAptShot = path.join(QA_OUT_DIR, 'qa_tablet_apt3c.png');
    await tabletPage.screenshot({ path: tabletAptShot });
    report.screenshots.push(path.relative(REPO_ROOT, tabletAptShot));
    report.checks.push({ name: 'tablet_1024x768_responsive_layout', status: 'passed' });
    await tabletCtx.close();

    // 2c. Slow Network (3G Throttling) Asset Streaming Check
    console.log('[browser_qa] Testing Slow-3G throttled initial asset loading...');
    const slowCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const slowPage = await slowCtx.newPage();
    const cdp = await slowCtx.newCDPSession(slowPage);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 160,
      downloadThroughput: 450 * 1024,
      uploadThroughput: 150 * 1024,
    });
    await slowPage.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 20000 });
    await slowPage.waitForSelector('.stage canvas', { timeout: 20000 });
    await slowPage.waitForSelector('.descent-card', { timeout: 15000 });
    await slowPage.waitForTimeout(900);
    report.checks.push({ name: 'slow_network_progressive_boot', status: 'passed' });
    await slowCtx.close();

    // 3. Reduced motion + Non-WebGL fallback check
    const fallbackCtx = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      reducedMotion: 'reduce',
    });
    const fallbackPage = await fallbackCtx.newPage();
    await fallbackPage.goto(`${baseUrl}?webgl=0`, { waitUntil: 'networkidle' });
    await fallbackPage.waitForSelector('.fallback-panel');
    await fallbackPage.locator('.stage').scrollIntoViewIfNeeded();
    await fallbackPage.waitForTimeout(300);
    const cards = await fallbackPage.locator('.fallback-card').count();
    assert.equal(cards, 5, 'WebGL fallback should list all 5 towers');
    const fallbackShot = path.join(QA_OUT_DIR, 'qa_nowebgl_fallback.png');
    await fallbackPage.screenshot({ path: fallbackShot });
    report.screenshots.push(path.relative(REPO_ROOT, fallbackShot));

    await fallbackPage.locator('[data-testid="apt3c-fallback"]').scrollIntoViewIfNeeded();
    await fallbackPage.waitForTimeout(300);
    const fallbackAptShot = path.join(QA_OUT_DIR, 'qa_nowebgl_apt3c.png');
    await fallbackPage.screenshot({ path: fallbackAptShot });
    report.screenshots.push(path.relative(REPO_ROOT, fallbackAptShot));

    await fallbackPage.locator('[data-testid="wt-fallback"]').scrollIntoViewIfNeeded();
    await fallbackPage.waitForTimeout(300);
    const fallbackWtShot = path.join(QA_OUT_DIR, 'qa_nowebgl_wt.png');
    await fallbackPage.screenshot({ path: fallbackWtShot });
    report.screenshots.push(path.relative(REPO_ROOT, fallbackWtShot));
    report.checks.push({ name: 'reduced_motion_and_webgl_fallback', status: 'passed' });
    await fallbackCtx.close();

    assert.equal(report.consoleErrors.length, 0, `Console errors: ${report.consoleErrors.join('; ')}`);
    assert.equal(report.pageErrors.length, 0, `Page errors: ${report.pageErrors.join('; ')}`);
    assert.equal(report.failedRequests.length, 0, `Failed requests: ${report.failedRequests.join('; ')}`);

    const reportPath = path.join(QA_OUT_DIR, 'qa_report.json');
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n', 'utf-8');
    console.log('[browser_qa] PASSED:', JSON.stringify(report, null, 2));
  } finally {
    if (browser) await browser.close();
    previewProc.kill('SIGTERM');
  }
}

runQA().catch((err) => {
  console.error('[browser_qa] FAILED:', err);
  process.exit(1);
});

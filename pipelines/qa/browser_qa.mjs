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
      () => document.getElementById('stage-label')?.textContent?.includes('BLENDER GLB'),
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
      () => document.getElementById('stage-label')?.textContent?.includes('BLENDER GLB SCHEMATIC'),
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

    // Signature GSAP Disassembly + Overhead Perspective + Selectable Floor Units
    await page.click('button[data-tower="B"]');
    await setRangeValue(page, '#floor-range', 22);
    await page.click('#extract-floor-btn');
    await page.waitForFunction(
      () =>
        document.getElementById('stage-label')?.textContent?.includes('EXTRACTED') &&
        document.getElementById('explode-output')?.textContent?.trim() === '100%',
      null,
      { timeout: 8000 },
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
    const canvasBox = await page.locator('canvas').boundingBox();
    assert.ok(canvasBox, 'Canvas bounding box missing');
    await page.mouse.move(canvasBox.x + canvasBox.width * 0.5, canvasBox.y + canvasBox.height * 0.5);
    await page.mouse.down();
    await page.mouse.move(
      canvasBox.x + canvasBox.width * 0.65,
      canvasBox.y + canvasBox.height * 0.45,
      { steps: 8 },
    );
    await page.mouse.up();

    // Forward & Reverse deterministic scroll check inside disassembly track
    const scrollInfo = await page.evaluate(() => {
      const sec = document.getElementById('explore');
      const track = Math.max(1, (sec?.offsetHeight ?? 4000) - window.innerHeight + 58);
      return { track };
    });
    await page.evaluate((y) => window.scrollTo(0, y), Math.round(scrollInfo.track * 0.96));
    await page.waitForTimeout(350);
    const scrolledSpread = parseInt(
      (await page.locator('#explode-output').textContent()) ?? '0',
      10,
    );
    assert.ok(scrolledSpread >= 70, `Forward scroll should drive disassembly (got ${scrolledSpread}%)`);

    await page.evaluate((y) => window.scrollTo(0, y), Math.round(scrollInfo.track * 0.74));
    await page.waitForTimeout(350);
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

    await desktopCtx.close();

    // 2. Mobile responsive check
    const mobileCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const mobilePage = await mobileCtx.newPage();
    await mobilePage.goto(baseUrl, { waitUntil: 'networkidle' });
    await mobilePage.waitForSelector('canvas');
    await mobilePage.waitForTimeout(900);

    const overflowStage1 = await mobilePage.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    assert.equal(overflowStage1, false, 'Mobile Stage 1 has horizontal overflow');
    const mobileStage1Shot = path.join(QA_OUT_DIR, 'qa_mobile_stage1.png');
    await mobilePage.screenshot({ path: mobileStage1Shot });
    report.screenshots.push(path.relative(REPO_ROOT, mobileStage1Shot));

    await mobilePage.click('#skip-to-explore');
    await mobilePage.waitForSelector('.control-aside.control-aside-open');
    await mobilePage.waitForTimeout(750);

    const overflow = await mobilePage.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    assert.equal(overflow, false, 'Mobile Explore viewport has horizontal overflow');
    const mobileShot = path.join(QA_OUT_DIR, 'qa_mobile.png');
    await mobilePage.screenshot({ path: mobileShot });
    report.screenshots.push(path.relative(REPO_ROOT, mobileShot));
    report.checks.push({ name: 'mobile_responsive_layout', status: 'passed' });
    await mobileCtx.close();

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

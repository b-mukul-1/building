import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, draco, prune } from '@gltf-transform/functions';
import draco3d from 'draco3dgltf';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..');
const RAW_DIR = path.join(REPO_ROOT, 'models', 'raw');
const OPT_DIR = path.join(REPO_ROOT, 'models', 'optimized');
const PUBLIC_MODELS_DIR = path.join(REPO_ROOT, 'public', 'assets', 'models');

async function optimizeDirectory() {
  fs.mkdirSync(OPT_DIR, { recursive: true });
  fs.mkdirSync(PUBLIC_MODELS_DIR, { recursive: true });

  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({
      'draco3d.decoder': await draco3d.createDecoderModule(),
      'draco3d.encoder': await draco3d.createEncoderModule(),
    });

  const glbFiles = fs
    .readdirSync(RAW_DIR)
    .filter((f) => f.toLowerCase().endsWith('.glb'));

  if (glbFiles.length === 0) {
    throw new Error(`No .glb files found in ${RAW_DIR}`);
  }

  const results = [];
  for (const fileName of glbFiles) {
    const rawPath = path.join(RAW_DIR, fileName);
    const optPath = path.join(OPT_DIR, fileName);
    const publicPath = path.join(PUBLIC_MODELS_DIR, fileName);

    const rawBytes = fs.statSync(rawPath).size;
    const document = await io.read(rawPath);

    await document.transform(
      dedup(),
      prune(),
      draco({
        method: 'edgebreaker',
        encodeSpeed: 5,
        decodeSpeed: 5,
      }),
    );

    const nodes = document.getRoot().listNodes().map((n) => n.getName());
    const floorNodes = nodes.filter((name) => /^TW_[A-E]_F\d{2}$/.test(name));
    const towerNodes = nodes.filter((name) => /^Tower_[A-E]$/.test(name));

    await io.write(optPath, document);
    fs.copyFileSync(optPath, publicPath);
    const optBytes = fs.statSync(optPath).size;

    const record = {
      fileName,
      rawBytes,
      optimizedBytes: optBytes,
      savingsPct: Number((((rawBytes - optBytes) / rawBytes) * 100).toFixed(1)),
      towerNodesCount: towerNodes.length,
      floorNodesCount: floorNodes.length,
      publicPath: path.relative(REPO_ROOT, publicPath),
    };
    results.push(record);
    console.log('[optimize_glb]', JSON.stringify(record));
  }

  return results;
}

optimizeDirectory().catch((err) => {
  console.error('[optimize_glb] Failed:', err);
  process.exit(1);
});

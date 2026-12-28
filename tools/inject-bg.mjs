// 注入一张测试背景图并设为图片背景（用于验证背景层 / 自动对比度）
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = path.join(process.cwd(), 'build', 'test-profile', 'data');
const assetsDir = path.join(dataDir, 'assets');
fs.mkdirSync(assetsDir, { recursive: true });
const src = path.join(root, 'tools', 'fixtures', 'test-bg.png');
const fileName = 'bg_test_scene.png';
fs.copyFileSync(src, path.join(assetsDir, fileName));
const dataFile = path.join(dataDir, 'data.json');
const d = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
d.assets = d.assets || {};
d.assets['bg_test'] = {
  id: 'bg_test',
  fileName,
  name: 'test-bg.png',
  mime: 'image/png',
  size: fs.statSync(src).size,
  createdAt: Date.now(),
};
d.settings.background = {
  ...d.settings.background,
  kind: 'image',
  assetId: 'bg_test',
  autoContrast: true,
  luminance: 0.5,
  overlayOpacity: 0.35,
  blur: 0,
  brightness: 1,
  position: 'center',
};
d.updatedAt = Date.now();
fs.writeFileSync(dataFile, JSON.stringify(d));
console.log('bg injected:', fileName, 'luminance placeholder 0.5');

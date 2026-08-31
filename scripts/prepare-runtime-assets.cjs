const fs = require('fs');
const path = require('path');

const projectRoot = path.resolve(__dirname, '..');
const source = path.join(projectRoot, 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm');
const targetDir = path.join(projectRoot, 'build');
const target = path.join(targetDir, 'sql-wasm.wasm');
const zxingSource = path.join(projectRoot, 'node_modules', '@zxing', 'browser', 'umd', 'zxing-browser.min.js');
const zxingTarget = path.join(targetDir, 'zxing-browser.min.js');

if (!fs.existsSync(source)) {
  throw new Error(`sql-wasm.wasm nao encontrado em ${source}`);
}

fs.mkdirSync(targetDir, { recursive: true });
fs.copyFileSync(source, target);

console.log(`[prepare-runtime-assets] Copiado ${source} -> ${target}`);

if (!fs.existsSync(zxingSource)) {
  throw new Error(`zxing-browser.min.js nao encontrado em ${zxingSource}`);
}

fs.copyFileSync(zxingSource, zxingTarget);

console.log(`[prepare-runtime-assets] Copiado ${zxingSource} -> ${zxingTarget}`);

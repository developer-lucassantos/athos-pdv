const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const rootDir = path.resolve(__dirname, '..');
const profilePath = path.join(rootDir, 'build', 'client-profile.json');
const sourceDbPath = path.join(process.env.USERPROFILE || 'C:/Users/lsant', 'AppData', 'Roaming', 'pizzaria-pdv', 'pizzaria.db');
const seedDbPath = path.join(rootDir, 'src', 'main', 'pizzaria.db');
const outputDir = 'C:/Users/lsant/Desktop/PDV COM LICENSA/CLONE SOPHIA FORCADO';

const defaultProfile = {
  variantName: 'default',
  motoboyFeesOnly: false,
  lockMotoboyCalculationMode: false,
  catalogPreset: 'default',
  forceCatalogReplace: false,
  forceSeedDbReplace: false,
};

const cloneProfile = {
  ...defaultProfile,
  variantName: 'clone-sophia-force-db',
  forceSeedDbReplace: true,
};

function writeJson(filePath, value) {
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

function run(command, args) {
  const result = spawnSync(command, args, {
    cwd: rootDir,
    stdio: 'inherit',
    shell: true,
  });

  if (result.status !== 0) {
    throw new Error(`Falha ao executar: ${command} ${args.join(' ')}`);
  }
}

function ensureSeedDb() {
  if (!fs.existsSync(sourceDbPath)) {
    throw new Error(`Banco de origem não encontrado: ${sourceDbPath}`);
  }
  fs.copyFileSync(sourceDbPath, seedDbPath);
}

try {
  ensureSeedDb();
  writeJson(profilePath, cloneProfile);
  run('npm', ['run', 'build', '--', `--config.directories.output="${outputDir}"`]);
} finally {
  writeJson(profilePath, defaultProfile);
}


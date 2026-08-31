const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const rootDir = path.resolve(__dirname, '..');
const profilePath = path.join(rootDir, 'build', 'client-profile.json');
const outputDir = 'C:/Users/lsant/Desktop/PDV COM LICENSA/RICA PARMEGIANA';

const defaultProfile = {
  variantName: 'default',
  motoboyFeesOnly: false,
  lockMotoboyCalculationMode: false,
};

const ricaProfile = {
  variantName: 'rica-parmegiana',
  motoboyFeesOnly: false,
  lockMotoboyCalculationMode: false,
  catalogPreset: 'rica-parmegiana',
  forceCatalogReplace: true,
  categoryAliases: {
    lanche: 'Pratos',
  },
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

try {
  writeJson(profilePath, ricaProfile);
  run('npm', ['run', 'build', '--', `--config.directories.output="${outputDir}"`]);
} finally {
  writeJson(profilePath, defaultProfile);
}

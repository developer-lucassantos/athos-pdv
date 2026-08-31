const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const rootDir = path.resolve(__dirname, '..');
const profilePath = path.join(rootDir, 'build', 'client-profile.json');
const defaultProfile = {
  variantName: 'default',
  motoboyFeesOnly: false,
  lockMotoboyCalculationMode: false,
};
const clientProfile = {
  variantName: 'cliente-somente-taxas',
  motoboyFeesOnly: true,
  lockMotoboyCalculationMode: true,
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
  writeJson(profilePath, clientProfile);
  run('npm', ['run', 'build', '--', '--config.directories.output=C:/Users/lsant/Desktop/ATHOS_CLIENTE_SOMENTE_TAXAS']);
} finally {
  writeJson(profilePath, defaultProfile);
}

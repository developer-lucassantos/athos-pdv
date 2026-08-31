const path = require('path');

exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== 'win32') {
    return;
  }

  const { rcedit } = await import('rcedit');
  const exeName = `${context.packager.appInfo.productFilename}.exe`;
  const exePath = path.join(context.appOutDir, exeName);
  const projectDir = context.packager.projectDir || process.cwd();
  const iconPath = path.join(projectDir, 'build', 'icon.ico');

  await rcedit(exePath, { icon: iconPath });
  console.log(`[afterPack] Icone aplicado em ${exePath}`);
};

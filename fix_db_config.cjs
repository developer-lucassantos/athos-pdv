const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');

async function fixConfig() {
  const SQL = await initSqlJs();
  const localDb = 'pizzaria.db';
  
  if (!fs.existsSync(localDb)) {
    console.log('Banco local não encontrado. Certifique-se de estar na pasta raiz do projeto.');
    return;
  }

  const fileBuffer = fs.readFileSync(localDb);
  const db = new SQL.Database(fileBuffer);
  
  // 1. Corrigir license_config
  const resLicense = db.exec("SELECT value FROM app_settings WHERE key = 'license_config'");
  if (resLicense[0]) {
    const config = JSON.parse(resLicense[0].values[0][0]);
    config.validationUrl = 'http://localhost:8787/license/check';
    config.enabled = true;
    db.run("UPDATE app_settings SET value = ? WHERE key = 'license_config'", [JSON.stringify(config)]);
    console.log('✅ URL de validação atualizada para LOCAL (8787).');
  }

  // 2. Corrigir admin_panel_config (opcional mas recomendado)
  const resAdmin = db.exec("SELECT value FROM app_settings WHERE key = 'admin_panel_config'");
  if (resAdmin[0]) {
    const adminConfig = JSON.parse(resAdmin[0].values[0][0]);
    adminConfig.adminApiUrl = 'http://localhost:8787';
    db.run("UPDATE app_settings SET value = ? WHERE key = 'admin_panel_config'", [JSON.stringify(adminConfig)]);
    console.log('✅ URL do Painel Administrativo atualizada para LOCAL (8787).');
  }

  const data = db.export();
  fs.writeFileSync(localDb, Buffer.from(data));
  console.log('--- Configurações salvas no banco de dados. ---');
}

fixConfig();

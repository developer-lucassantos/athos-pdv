const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');

async function revertToCloud() {
  const SQL = await initSqlJs();
  const localDb = 'pizzaria.db';
  
  if (!fs.existsSync(localDb)) {
    console.log('Banco local não encontrado.');
    return;
  }

  const fileBuffer = fs.readFileSync(localDb);
  const db = new SQL.Database(fileBuffer);
  
  // 1. Reverter license_config para PRODUÇÃO (Cloudflare)
  const resLicense = db.exec("SELECT value FROM app_settings WHERE key = 'license_config'");
  if (resLicense[0]) {
    const config = JSON.parse(resLicense[0].values[0][0]);
    config.validationUrl = 'https://athos-license-api.athos-pdv-api.workers.dev/license/check';
    config.enabled = true;
    db.run("UPDATE app_settings SET value = ? WHERE key = 'license_config'", [JSON.stringify(config)]);
    console.log('✅ URL de validação revertida para NUVEM (Production).');
  }

  // 2. Reverter admin_panel_config
  const resAdmin = db.exec("SELECT value FROM app_settings WHERE key = 'admin_panel_config'");
  if (resAdmin[0]) {
    const adminConfig = JSON.parse(resAdmin[0].values[0][0]);
    adminConfig.adminApiUrl = 'https://athos-license-api.athos-pdv-api.workers.dev';
    db.run("UPDATE app_settings SET value = ? WHERE key = 'admin_panel_config'", [JSON.stringify(adminConfig)]);
    console.log('✅ URL do Painel Administrativo revertida para NUVEM.');
  }

  // 3. Reverter delivery_config (pedidos online)
  const resDelivery = db.exec("SELECT value FROM app_settings WHERE key = 'delivery_config'");
  if (resDelivery[0]) {
    const delivery = JSON.parse(resDelivery[0].values[0][0]);
    delivery.onlineOrderApiUrl = 'https://athos-orders-api.athos-pdv-api.workers.dev';
    delivery.onlineOrderStoreToken = 'athos-token-01';
    delivery.onlineOrderStoreId = 'athos-loja-01';
    db.run("UPDATE app_settings SET value = ? WHERE key = 'delivery_config'", [JSON.stringify(delivery)]);
    console.log('✅ URL de Pedidos Online revertida para NUVEM.');
  }

  const data = db.export();
  fs.writeFileSync(localDb, Buffer.from(data));
  console.log('--- DB Configurado para PRODUÇÃO ONLINE. ---');
}

revertToCloud();

const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');
const { app } = require('electron');

async function checkConfig() {
  const SQL = await initSqlJs();
  // No environment variables, we need to know the path.
  // Standard path for Electron userData on Windows for this app:
  const dbPath = path.join(process.env.APPDATA, 'Sistema de Pedidos Athos', 'pizzaria.db');
  
  if (!fs.existsSync(dbPath)) {
    console.log(`Banco não encontrado em: ${dbPath}`);
    // Tenta no diretório local se não for executável instalado
    const localDb = 'pizzaria.db';
    if (fs.existsSync(localDb)) {
      console.log('Usando banco local.');
      const fileBuffer = fs.readFileSync(localDb);
      const db = new SQL.Database(fileBuffer);
      const res = db.exec("SELECT value FROM app_settings WHERE key = 'license_config'");
      console.log('Configuração de Licença:', res[0].values[0][0]);
    }
    return;
  }

  const fileBuffer = fs.readFileSync(dbPath);
  const db = new SQL.Database(fileBuffer);
  const res = db.exec("SELECT value FROM app_settings WHERE key = 'license_config'");
  console.log('Configuração de Licença (Instalado):', res[0].values[0][0]);
}

checkConfig();

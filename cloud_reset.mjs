import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

const ASAAS_KEY = process.env.ASAAS_API_KEY;
const ADMIN_TOKEN = process.env.LICENSE_ADMIN_TOKEN;
const WEBHOOK_TOKEN = process.env.ASAAS_WEBHOOK_TOKEN;

if (!ASAAS_KEY || !ADMIN_TOKEN || !WEBHOOK_TOKEN) {
  throw new Error('Defina ASAAS_API_KEY, LICENSE_ADMIN_TOKEN e ASAAS_WEBHOOK_TOKEN antes de executar.');
}

function runWranglerSecret(name, value) {
  return new Promise((resolve, reject) => {
    console.log(`Setting secret ${name}...`);
    // Usamos spawn para passar o valor via stdin, evitando problemas de shell
    const child = spawn('npx', ['wrangler', 'secret', 'put', name, '-c', 'cloudflare/wrangler.jsonc'], {
        shell: true,
        stdio: ['pipe', 'inherit', 'inherit']
    });

    child.stdin.write(value + '\n');
    child.stdin.end();

    child.on('close', (code) => {
      if (code === 0) {
        console.log(`✅ Secret ${name} set successfully.`);
        resolve();
      } else {
        reject(new Error(`Failed to set secret ${name} (code ${code})`));
      }
    });
  });
}

async function clearKV() {
  return new Promise((resolve, reject) => {
    console.log('Clearing KV config...');
    const child = spawn('npx', ['wrangler', 'kv:key', 'delete', '--binding', 'LICENSE_STORE', 'config', '-c', 'cloudflare/wrangler.jsonc'], {
        shell: true,
        stdio: 'inherit'
    });

    child.on('close', (code) => {
       // Ignoramos erro se a chave não existir
       console.log('✅ KV check/clear done.');
       resolve();
    });
  });
}

async function resetAll() {
  try {
    await runWranglerSecret('ASAAS_API_KEY', ASAAS_KEY);
    await runWranglerSecret('LICENSE_ADMIN_TOKEN', ADMIN_TOKEN);
    await runWranglerSecret('ASAAS_WEBHOOK_TOKEN', WEBHOOK_TOKEN);
    await clearKV();
    console.log('\n--- TUDO PRONTO PARA O DEPLOY ---');
  } catch (err) {
    console.error('❌ Erro no reset:', err.message);
    process.exit(1);
  }
}

resetAll();

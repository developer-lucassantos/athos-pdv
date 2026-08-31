const fs = require('fs');
const https = require('https');

async function test() {
  try {
    const envPath = '.env';
    if (!fs.existsSync(envPath)) {
      console.log('Arquivo .env nao encontrado.');
      return;
    }
    
    const env = fs.readFileSync(envPath, 'utf8');
    const match = env.match(/ASAAS_API_KEY=(.*)/);
    if (!match) {
      console.log('Chave ASAAS_API_KEY nao encontrada no .env');
      return;
    }
    
    const apiKey = match[1].trim().replace(/^["']|["']$/g, '');
    console.log(`Testando chave (limpa): ${apiKey.substring(0, 15)}...`);
    
    const options = {
      method: 'GET',
      hostname: 'api.asaas.com',
      port: 443,
      path: '/v3/finance/balance',
      headers: {
        'Content-Type': 'application/json',
        'access_token': apiKey,
        'User-Agent': 'Athos-Debug-Script'
      }
    };

    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', (d) => data += d);
      res.on('end', () => {
        console.log(`Status: ${res.statusCode}`);
        if (res.statusCode === 200) {
          console.log('✅ A chave e VALIDA!');
          console.log('Resposta:', data);
        } else {
          console.log('❌ A chave e INVALIDA (ou sem permissao).');
          console.log('Resposta do Asaas:', data);
        }
      });
    });

    req.on('error', (e) => console.error('Erro na requisição:', e.message));
    req.end();
  } catch (err) {
    console.error('Erro no script:', err.message);
  }
}

test();

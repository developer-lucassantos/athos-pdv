const { execSync } = require('child_process');

function killOnPort(port) {
  try {
    const output = execSync(`netstat -ano | findstr :${port}`).toString();
    const lines = output.split('\n').filter(l => l.includes('LISTENING'));
    for (const line of lines) {
      const match = line.trim().match(/(\d+)$/);
      if (match) {
        const pid = match[1];
        console.log(`Encerrando processo ${pid} na porta ${port}...`);
        execSync(`taskkill /F /PID ${pid}`);
      }
    }
  } catch (err) {
    console.log(`Nenhum processo rodando na porta ${port}.`);
  }
}

killOnPort(8787);
killOnPort(8788);

import { app } from 'electron';
import fs from 'fs';
import path from 'path';

const logPath = path.join(app.getPath('userData'), 'athos-system.log');

export function log(message, level = 'INFO') {
  const timestamp = new Date().toISOString();
  const logEntry = `[${timestamp}] [${level}] ${message}\n`;
  
  try {
    fs.appendFileSync(logPath, logEntry);
    console.log(logEntry.trim());
  } catch (err) {
    console.error('Falha ao escrever no log:', err);
  }
}

export function logError(message, error) {
  const errorMsg = error ? `${message}: ${error.message}\n${error.stack}` : message;
  log(errorMsg, 'ERROR');
}

import pkg from 'whatsapp-web.js';
const { Client, LocalAuth, MessageMedia } = pkg;
import qrcode from 'qrcode';
import { log, logError } from './logger.js';

let client = null;
let currentStatus = 'DISCONNECTED'; // 'DISCONNECTED', 'QR', 'READY', 'AUTHENTICATING'
let currentQrCodeDataUrl = null;
const handledMessageIds = new Set();

// Callbacks to notify the frontend when state changes
let onStatusChangeCallback = null;
let onQrCodeCallback = null;
let onMessageCallback = null;

export function setWhatsappCallbacks(onStatusChange, onQrCode, onMessage) {
  onStatusChangeCallback = onStatusChange;
  onQrCodeCallback = onQrCode;
  onMessageCallback = onMessage;
}

function emitIncomingMessage(message) {
  try {
    const messageId = String(message?.id?._serialized || message?.id || '');
    if (messageId && handledMessageIds.has(messageId)) {
      return;
    }
    if (messageId) {
      handledMessageIds.add(messageId);
      if (handledMessageIds.size > 5000) {
        handledMessageIds.clear();
      }
    }

    log(`[WhatsApp] Mensagem recebida de ${message?.from || 'desconhecido'}: ${String(message?.body || '').slice(0, 80)}`);
    if (!onMessageCallback) return;
    onMessageCallback({
      from: String(message?.from || ''),
      body: String(message?.body || ''),
      fromMe: Boolean(message?.fromMe),
      timestamp: Number(message?.timestamp || 0),
      id: messageId,
      reply: async (text) => {
        try {
          await message.reply(String(text || ''));
          log(`[WhatsApp] Resposta enviada via reply para ${message?.from || 'desconhecido'}`);
          return { success: true };
        } catch (error) {
          logError('[WhatsApp] Falha ao responder via message.reply', error);
          return { success: false, error: error?.message || 'falha ao responder' };
        }
      },
    });
  } catch (error) {
    logError('[WhatsApp] Falha ao processar mensagem recebida', error);
  }
}

function updateStatus(status) {
  currentStatus = status;
  log(`[WhatsApp] Status changed to: ${status}`);
  if (onStatusChangeCallback) {
    onStatusChangeCallback(status);
  }
}

export async function startWhatsapp() {
  if (client) {
    return { success: true, status: currentStatus };
  }

  updateStatus('AUTHENTICATING');

  try {
    client = new Client({
      authStrategy: new LocalAuth({
        dataPath: './.wwebjs_auth'
      }),
      webVersionCache: { 
        type: 'remote', 
        remotePath: 'https://raw.githubusercontent.com/wppconnect-team/wa-version/main/html/2.2412.54.html' 
      },
      puppeteer: {
        headless: true,
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--disable-accelerated-2d-canvas',
          '--no-first-run',
          '--no-zygote',
          '--disable-gpu'
        ]
      }
    });

    client.on('qr', async (qr) => {
      log('[WhatsApp] QR Code received');
      updateStatus('QR');
      currentQrCodeDataUrl = await qrcode.toDataURL(qr);
      if (onQrCodeCallback) {
        onQrCodeCallback(currentQrCodeDataUrl);
      }
    });

    client.on('ready', () => {
      log('[WhatsApp] Client is ready!');
      updateStatus('READY');
      currentQrCodeDataUrl = null;
    });

    client.on('authenticated', () => {
      log('[WhatsApp] Authenticated successfully!');
      updateStatus('AUTHENTICATING');
    });

    client.on('auth_failure', (msg) => {
      logError('[WhatsApp] Authentication failed', msg);
      updateStatus('DISCONNECTED');
    });

    client.on('disconnected', (reason) => {
      log(`[WhatsApp] Client disconnected: ${reason}`);
      updateStatus('DISCONNECTED');
      client = null;
    });

    client.on('message', emitIncomingMessage);

    await client.initialize();
    return { success: true, status: currentStatus };

  } catch (error) {
    logError('[WhatsApp] Failed to initialize', error);
    updateStatus('DISCONNECTED');
    client = null;
    return { success: false, error: error.message };
  }
}

export function getWhatsappStatus() {
  return {
    status: currentStatus,
    qrCodeUrl: currentQrCodeDataUrl
  };
}

export async function logoutWhatsapp() {
  if (!client) {
    return { success: true };
  }
  
  try {
    await client.logout();
  } catch (error) {
    logError('[WhatsApp] Logout failed', error);
  } finally {
    try { await client.destroy(); } catch(e){}
    client = null;
    updateStatus('DISCONNECTED');
    return { success: true };
  }
}

export async function sendWhatsappMessage(phone, text) {
  if (!client || currentStatus !== 'READY') {
    return { success: false, error: 'O WhatsApp não está conectado e pronto.' };
  }

  try {
    const rawTarget = String(phone || '').trim();
    if (!rawTarget) {
      return { success: false, error: 'Destino da mensagem não informado.' };
    }

    if (rawTarget.includes('@')) {
      await client.sendMessage(rawTarget, text);
      log(`[WhatsApp] Mensagem enviada para chatId ${rawTarget}`);
      return { success: true };
    }

    const formattedPhone = String(phone).replace(/\D/g, '');
    
    if (formattedPhone.length < 10) {
      return { success: false, error: 'Número de telefone inválido.' };
    }
    
    // Build the correct JID depending on if it has country code prefix. Usually 55.
    let chatId = formattedPhone;
    if (formattedPhone.length <= 11) {
       chatId = `55${formattedPhone}`;
    }
    chatId = `${chatId}@c.us`;

    await client.sendMessage(chatId, text);
    log(`[WhatsApp] Mensagem enviada para ${chatId}`);
    return { success: true };
  } catch (error) {
    logError('[WhatsApp] Error sending message', error);
    return { success: false, error: error.message };
  }
}

export async function sendWhatsappImageFromFile(phone, imagePath, caption = '') {
  if (!client || currentStatus !== 'READY') {
    return { success: false, error: 'O WhatsApp não está conectado e pronto.' };
  }

  try {
    const rawTarget = String(phone || '').trim();
    if (!rawTarget) {
      return { success: false, error: 'Destino da mensagem não informado.' };
    }

    const media = MessageMedia.fromFilePath(String(imagePath || '').trim());
    if (rawTarget.includes('@')) {
      await client.sendMessage(rawTarget, media, { caption: String(caption || '') });
      log(`[WhatsApp] Imagem enviada para chatId ${rawTarget}`);
      return { success: true };
    }

    const formattedPhone = String(phone).replace(/\D/g, '');
    if (formattedPhone.length < 10) {
      return { success: false, error: 'Número de telefone inválido.' };
    }

    let chatId = formattedPhone;
    if (formattedPhone.length <= 11) {
      chatId = `55${formattedPhone}`;
    }
    chatId = `${chatId}@c.us`;

    await client.sendMessage(chatId, media, { caption: String(caption || '') });
    log(`[WhatsApp] Imagem enviada para ${chatId}`);
    return { success: true };
  } catch (error) {
    logError('[WhatsApp] Error sending image', error);
    return { success: false, error: error.message };
  }
}

import React, { useEffect, useState } from 'react';
import { notifyError, notifySuccess } from '../lib/feedback';

const api = window.athosAPI;

function WhatsApp() {
  const [status, setStatus] = useState('DISCONNECTED');
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState(null);
  const [isStarting, setIsStarting] = useState(false);

  useEffect(() => {
    api.whatsapp.onStatusChanged((newStatus) => {
      setStatus(newStatus);
      if (newStatus === 'READY' || newStatus === 'DISCONNECTED') {
        setQrCodeDataUrl(null);
        setIsStarting(false);
      }
    });

    api.whatsapp.onQrReady((dataUrl) => {
      setQrCodeDataUrl(dataUrl);
      setStatus('QR');
      setIsStarting(false);
    });

    api.whatsapp.getStatus().then((res) => {
      if (res) {
        setStatus(res.status);
        if (res.qrCodeUrl) {
          setQrCodeDataUrl(res.qrCodeUrl);
        }
      }
    });
  }, []);

  const handleStart = async () => {
    setIsStarting(true);
    const result = await api.whatsapp.start();
    if (!result?.success) {
      notifyError(result?.error || 'Erro ao iniciar o WhatsApp.');
      setIsStarting(false);
      return;
    }
    notifySuccess('Conexão do WhatsApp iniciada. Escaneie o QR Code.');
  };

  const handleLogout = async () => {
    const result = await api.whatsapp.logout();
    if (!result?.success) {
      notifyError(result?.error || 'Erro ao desconectar.');
    } else {
      setStatus('DISCONNECTED');
      setQrCodeDataUrl(null);
      notifySuccess('WhatsApp desconectado com sucesso.');
    }
  };

  return (
    <div className="page" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', textAlign: 'center', padding: '40px' }}>
      <h2 style={{ marginBottom: '20px' }}>Bot de Automação do WhatsApp</h2>
      
      {status === 'DISCONNECTED' && (
        <div className="card" style={{ padding: '40px', maxWidth: '400px' }}>
          <h3>Aparelho Desconectado</h3>
          <p style={{ color: 'var(--muted)', margin: '20px 0' }}>
            Inicie a conexão para gerar o QR Code. Ao escanear, o sistema passará a enviar as comandas automaticamente em segundo plano.
          </p>
          <button className="btn btn-primary" style={{ width: '100%', padding: '12px' }} onClick={handleStart} disabled={isStarting}>
            {isStarting ? 'Iniciando Robô...' : 'Gerar QR Code'}
          </button>
        </div>
      )}

      {status === 'AUTHENTICATING' && (
        <div className="card" style={{ padding: '40px', maxWidth: '400px' }}>
          <h3>Autenticando...</h3>
          <p style={{ color: 'var(--muted)', marginTop: '20px' }}>
            Aguarde enquanto o sistema sincroniza a sua conta.
          </p>
        </div>
      )}

      {status === 'QR' && qrCodeDataUrl && (
        <div className="card" style={{ padding: '40px', maxWidth: '400px' }}>
          <h3>Escaneie o QR Code</h3>
          <p style={{ color: 'var(--muted)', marginBottom: '20px' }}>
            Abra o WhatsApp no seu celular, vá em "Aparelhos conectados" e aponte a câmera para o quadro abaixo.
          </p>
          <img src={qrCodeDataUrl} alt="QR Code WhatsApp" style={{ width: '250px', height: '250px', margin: '0 auto', display: 'block', border: '5px solid white', borderRadius: '10px' }} />
        </div>
      )}

      {status === 'READY' && (
        <div className="card" style={{ padding: '40px', maxWidth: '400px', border: '2px solid var(--success)' }}>
          <h3 style={{ color: 'var(--success)' }}>Bot Conectado e Ativo! ✓</h3>
          <p style={{ color: 'var(--muted)', margin: '20px 0' }}>
            A integração está funcionando perfeitamente. Toda comanda finalizada com um telefone válido será enviada silenciosamente em background.
          </p>
          <button className="btn btn-danger" style={{ width: '100%', padding: '12px' }} onClick={handleLogout}>
            Desconectar Aparelho
          </button>
        </div>
      )}
    </div>
  );
}

export default WhatsApp;

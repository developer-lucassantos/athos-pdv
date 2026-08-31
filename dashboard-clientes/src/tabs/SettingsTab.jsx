import React from 'react';
import { Settings2, ExternalLink, ShieldCheck, LogOut, Server } from 'lucide-react';

export default function SettingsTab({ 
  config, 
  setConfig, 
  saveConfig, 
  resetServerUrl,
  adminPassword, 
  setAdminPassword, 
  loginAdmin, 
  logoutAdmin, 
  sessionToken, 
  loading,
  updatePolicy,
  setUpdatePolicy,
  saveUpdatePolicy,
}) {
  const persistPolicy = async () => {
    try {
      await saveUpdatePolicy(updatePolicy);
      alert('Política de atualização salva com sucesso.');
    } catch (error) {
      alert(error?.message || 'Não foi possível salvar a política de atualização.');
    }
  };

  return (
    <div className="tab-container settings-tab slide-in">
      <header className="mobile-header">
        <h1>Ajustes</h1>
      </header>

      <div className="settings-section">
        <label className="settings-label">Conexão do Servidor</label>
        <div className="settings-card form-content">
          <div className="form-group flexCenter" style={{justifyContent: 'flex-start', paddingBottom: 10, marginBottom: 10, borderBottom: '1px solid #eff0f2'}}>
             <Server size={20} color="#8C52FF" style={{marginRight: 8}}/>
             <strong>Status: {sessionToken ? <span style={{color:'#10B981'}}>Online</span> : <span style={{color:'#EF4444'}}>Offline</span>}</strong>
          </div>
          <label><span>URL da sua API</span>
            <input value={config.serverUrl} onChange={e => setConfig({...config, serverUrl: e.target.value})} placeholder="https://..." />
          </label>
          <button className="inline-text-button" type="button" onClick={() => resetServerUrl()}>
            Restaurar URL oficial do backend
          </button>
          <label><span>Chave Mestra (Senha do Server)</span>
            <input type="password" value={adminPassword} onChange={e => setAdminPassword(e.target.value)} placeholder="Sua senha secreta..." />
          </label>
          
          {!sessionToken ? (
            <button className="mobile-button primary" onClick={() => loginAdmin()} disabled={loading || !adminPassword}>
              {loading ? 'Conectando...' : 'Conectar Servidor'} <ShieldCheck size={18}/>
            </button>
          ) : (
            <button className="mobile-button danger" onClick={() => logoutAdmin()}>
              Desconectar <LogOut size={18}/>
            </button>
          )}
        </div>
      </div>

      <div className="settings-section">
        <label className="settings-label">Smarter Configs</label>
        <div className="settings-card form-content">
          <label><span>Código do Produto Padrão</span>
            <input value={config.productCode} onChange={e => setConfig({...config, productCode: e.target.value})} placeholder="athos-pdv" />
          </label>
          <label><span>Nome da sua Empresa</span>
            <input value={config.companyName} onChange={e => setConfig({...config, companyName: e.target.value})} placeholder="Athos Systems" />
          </label>
          <label><span>Forma de cobrança padrão</span>
            <select value={config.asaasBillingType || 'PIX'} onChange={e => setConfig({...config, asaasBillingType: e.target.value})}>
              <option value="PIX">PIX</option>
              <option value="BOLETO">Boleto</option>
              <option value="UNDEFINED">Definir depois</option>
            </select>
          </label>
          <p className="form-help-text">
            O painel libera clientes manualmente no primeiro contato. Quando você bloquear um cliente, o backend prepara a cobrança para ele regularizar o acesso.
          </p>
          <button className="mobile-button secondary" onClick={() => saveConfig()}>
            Salvar Preferências <Settings2 size={18}/>
          </button>
        </div>
      </div>

      <div className="settings-section">
        <label className="settings-label">Atualizações do PDV</label>
        <div className="settings-card form-content">
          <label><span>Versão alvo global (ex: 1.0.8)</span>
            <input
              value={updatePolicy.targetVersion}
              onChange={e => setUpdatePolicy({ ...updatePolicy, targetVersion: e.target.value })}
              placeholder="1.0.8"
            />
          </label>
          <label><span>Versão mínima obrigatória (opcional)</span>
            <input
              value={updatePolicy.minimumVersion}
              onChange={e => setUpdatePolicy({ ...updatePolicy, minimumVersion: e.target.value })}
              placeholder="1.0.7"
            />
          </label>
          <label><span>Link do instalador (.exe)</span>
            <input
              value={updatePolicy.downloadUrl}
              onChange={e => setUpdatePolicy({ ...updatePolicy, downloadUrl: e.target.value })}
              placeholder="https://seusite.com/athos-setup.exe"
            />
          </label>
          <label><span>URL do feed automático (pasta com latest.yml)</span>
            <input
              value={updatePolicy.feedUrl || ''}
              onChange={e => setUpdatePolicy({ ...updatePolicy, feedUrl: e.target.value })}
              placeholder="https://seusite.com/updates"
            />
          </label>
          <label style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <input
              type="checkbox"
              checked={Boolean(updatePolicy.forceUpdate)}
              onChange={e => setUpdatePolicy({ ...updatePolicy, forceUpdate: e.target.checked })}
              style={{ width: 18, height: 18 }}
            />
            <span style={{ margin: 0 }}>Forçar atualização quando houver nova versão</span>
          </label>
          <label><span>Mensagem para o cliente</span>
            <textarea
              rows={3}
              value={updatePolicy.notes}
              onChange={e => setUpdatePolicy({ ...updatePolicy, notes: e.target.value })}
              placeholder="Ex: Correção crítica de estabilidade e impressão."
            />
          </label>
          <button className="mobile-button primary" onClick={persistPolicy} disabled={!sessionToken}>
            Salvar Política de Atualização
          </button>
          <p className="form-help-text">
            Para atualização automática no app, use a URL da pasta que contém o arquivo <strong>latest.yml</strong>.
            O link do instalador continua como fallback.
          </p>
        </div>
      </div>

    </div>
  );
}

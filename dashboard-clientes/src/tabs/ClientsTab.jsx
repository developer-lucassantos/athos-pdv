import React, { useMemo, useState } from 'react';
import { Search, Plus, ArchiveX, ShieldAlert, BadgeCheck, CheckCircle2, Ban, Copy, Save, AlertCircle, ChevronLeft } from 'lucide-react';

export default function ClientsTab({ 
  licenses, 
  statusLabels, 
  statusTone, 
  formatCurrency, 
  onSave, 
  onDelete, 
  onQuickUpdate,
  isSaving,
  defaultBillingType,
  asaasProvisionEnabled,
}) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedLicense, setSelectedLicense] = useState(null); // null means list view, object means details view
  const [draft, setDraft] = useState(null); // when drafting, we are in edit/create mode
  
  const filteredLicenses = useMemo(() => {
    const query = search.trim().toLowerCase();
    return licenses.filter(l => {
      const ms = statusFilter === 'all' || l.status === statusFilter;
      const mq = !query || [l.licenseKey, l.customerName, l.customerEmail].some(v => String(v).toLowerCase().includes(query));
      return ms && mq;
    });
  }, [licenses, search, statusFilter]);

  const handleCopy = (text) => {
    navigator.clipboard.writeText(text).catch(() => {});
    alert('Copiado: ' + text);
  };

  const handleCreateNew = () => {
    const rnd = Math.random().toString(36).slice(2, 7).toUpperCase();
    setDraft({
      licenseKey: `ATHOS-${rnd}`,
      customerName: '',
      customerEmail: '',
      customerPhone: '',
      customerCpfCnpj: '',
      planName: 'Plano Mensal',
      monthlyValue: 99,
      dueDay: 10,
      status: 'active',
      notes: '',
      asaasBillingType: defaultBillingType || 'PIX',
      updateTargetVersion: '',
      updateMinimumVersion: '',
      updateDownloadUrl: '',
      updateFeedUrl: '',
      updateForce: false,
      updateNotes: '',
    });
  };

  const startEdit = (lic) => {
    setDraft({ ...lic, originalKey: lic.licenseKey });
  };

  const saveDraft = async () => {
    const saved = await onSave(draft);
    if (!saved) {
      return;
    }

    setDraft(null);
    setSelectedLicense(saved);
  };

  const removeLicense = async (lic) => {
    if (window.confirm(`Tem certeza que deseja apagar o cliente ${lic.customerName || lic.licenseKey}? Essa ação remove a licença do banco.`)) {
      const removed = await onDelete(lic.licenseKey);
      if (removed) {
        setSelectedLicense(null);
      }
    }
  };

  // VIEWS:
  // 1. DRAFT VIEW (Create/Edit)
  if (draft) {
    return (
      <div className="tab-container form-tab slide-in">
        <header className="mobile-header sticky-header">
           <button className="ghost-icon-button" onClick={() => setDraft(null)}><ChevronLeft size={24} /></button>
           <h2>{draft.licenseKey ? 'Editar Cliente' : 'Novo Cliente'}</h2>
           <div style={{width: 24}}></div>
        </header>

        <div className="form-content">
          <label><span>Chave (ID)</span>
            <input value={draft.licenseKey} readOnly={!!selectedLicense} onChange={e => setDraft({...draft, licenseKey: e.target.value.toUpperCase()})} placeholder="ATHOS-001" />
          </label>
          <label><span>Nome</span>
            <input value={draft.customerName} onChange={e => setDraft({...draft, customerName: e.target.value})} placeholder="Pizzaria Exemplo" />
          </label>
          <label><span>Telefone</span>
            <input value={draft.customerPhone} onChange={e => setDraft({...draft, customerPhone: e.target.value})} placeholder="(11) 99999-9999" type="tel" />
          </label>
          <label className="field-highlight"><span>CPF/CNPJ (opcional)</span>
            <input
              value={draft.customerCpfCnpj || ''}
              onChange={e => setDraft({...draft, customerCpfCnpj: e.target.value})}
              placeholder="000.000.000-00"
              inputMode="numeric"
            />
          </label>
          <label><span>Plano</span>
            <input value={draft.planName} onChange={e => setDraft({...draft, planName: e.target.value})} placeholder="Ex: Mensal" />
          </label>
          <label><span>Mensalidade (R$)</span>
            <input type="number" value={draft.monthlyValue} onChange={e => setDraft({...draft, monthlyValue: Number(e.target.value)})} />
          </label>
          <label><span>Vencimento (Dia)</span>
            <input type="number" value={draft.dueDay} onChange={e => setDraft({...draft, dueDay: Number(e.target.value)})} />
          </label>
          <label><span>Status</span>
            <select value={draft.status} onChange={e => setDraft({...draft, status: e.target.value})}>
              <option value="active">Ativo (Liberado)</option>
              <option value="blocked">Bloqueado</option>
              <option value="past_due">Em Atraso</option>
              <option value="canceled">Cancelado</option>
            </select>
          </label>
          <label><span>Forma de cobrança (Asaas)</span>
            <select value={draft.asaasBillingType || 'PIX'} onChange={e => setDraft({...draft, asaasBillingType: e.target.value})}>
              <option value="PIX">PIX</option>
              <option value="BOLETO">Boleto</option>
              <option value="UNDEFINED">Definir depois</option>
            </select>
          </label>
          <label><span>Anotações</span>
            <textarea rows={3} value={draft.notes} onChange={e => setDraft({...draft, notes: e.target.value})}></textarea>
          </label>
          <label><span>Atualização específica deste cliente (versão)</span>
            <input
              value={draft.updateTargetVersion || ''}
              onChange={e => setDraft({...draft, updateTargetVersion: e.target.value})}
              placeholder="Ex: 1.0.8"
            />
          </label>
          <label><span>Versão mínima obrigatória (opcional)</span>
            <input
              value={draft.updateMinimumVersion || ''}
              onChange={e => setDraft({...draft, updateMinimumVersion: e.target.value})}
              placeholder="Ex: 1.0.7"
            />
          </label>
          <label><span>Link do instalador para este cliente</span>
            <input
              value={draft.updateDownloadUrl || ''}
              onChange={e => setDraft({...draft, updateDownloadUrl: e.target.value})}
              placeholder="https://seusite.com/cliente-x.exe"
            />
          </label>
          <label><span>Feed de atualização automática (latest.yml)</span>
            <input
              value={draft.updateFeedUrl || ''}
              onChange={e => setDraft({...draft, updateFeedUrl: e.target.value})}
              placeholder="https://seusite.com/updates-cliente-x"
            />
          </label>
          <label style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <input
              type="checkbox"
              checked={Boolean(draft.updateForce)}
              onChange={e => setDraft({...draft, updateForce: e.target.checked})}
              style={{ width: 18, height: 18 }}
            />
            <span style={{ margin: 0 }}>Forçar atualização para este cliente</span>
          </label>
          <label><span>Mensagem da atualização</span>
            <textarea
              rows={3}
              value={draft.updateNotes || ''}
              onChange={e => setDraft({...draft, updateNotes: e.target.value})}
              placeholder="Ex: Atualização obrigatória de segurança."
            />
          </label>
          {asaasProvisionEnabled && (
            <p className="form-help-text">
              O CPF/CNPJ ajuda a identificar o cliente no financeiro, mas o bloqueio manual e a cobrança continuam funcionando mesmo sem ele.
            </p>
          )}

          <button className="mobile-button primary" onClick={saveDraft} disabled={isSaving}>
            {isSaving ? 'Salvando...' : 'Salvar Cliente'}
          </button>
        </div>
      </div>
    );
  }

  // 2. DETAIL VIEW
  if (selectedLicense) {
    const l = licenses.find(x => x.licenseKey === selectedLicense.licenseKey) || selectedLicense;
    return (
      <div className="tab-container detail-tab slide-in">
        <header className="mobile-header sticky-header">
           <button className="ghost-icon-button" onClick={() => setSelectedLicense(null)}><ChevronLeft size={24} /></button>
           <h2>Detalhes</h2>
           <button className="ghost-icon-button" onClick={() => startEdit(l)}><Plus size={24} style={{opacity:0}}/></button>
        </header>
        
        <div className="detail-hero">
           <div className={`status-avatar ${statusTone[l.status]}`}>
             {l.status === 'active' ? <BadgeCheck size={32} /> : <ShieldAlert size={32} />}
           </div>
           <h3>{l.customerName || 'Cliente sem nome'}</h3>
           <p className="detail-key" onClick={() => handleCopy(l.licenseKey)}>{l.licenseKey} <Copy size={12}/></p>
           <span className={`status-pill ${statusTone[l.status]}`}>{statusLabels[l.status]}</span>
        </div>

        <div className="detail-info-grid">
           <div className="info-box"><span>Vencimento</span><strong>Dia {l.dueDay || '--'}</strong></div>
           <div className="info-box"><span>Valor</span><strong>{formatCurrency(l.monthlyValue)}</strong></div>
           <div className="info-box full highlight-box"><span>CPF/CNPJ (Financeiro)</span><strong>{l.customerCpfCnpj || 'Não informado'}</strong></div>
           <div className="info-box full"><span>Telefone</span><strong>{l.customerPhone || 'Nenhum'}</strong></div>
           {(l.updateTargetVersion || l.updateMinimumVersion) ? (
             <div className="info-box full">
               <span>Atualização dedicada</span>
               <strong>
                 {l.updateTargetVersion ? `Alvo ${l.updateTargetVersion}` : 'Sem versão alvo'}
                 {l.updateMinimumVersion ? ` • Mín ${l.updateMinimumVersion}` : ''}
               </strong>
             </div>
           ) : null}
        </div>

        <div className="action-buttons-grid">
          <button className="action-btn success" onClick={async () => {
            const updated = await onQuickUpdate(l, 'active');
            if (updated) {
              setSelectedLicense(updated);
            }
          }}>
            <CheckCircle2 size={18}/><span>Ativar Acesso</span>
          </button>
          <button className="action-btn danger" onClick={async () => {
            const updated = await onQuickUpdate(l, 'blocked');
            if (updated) {
              setSelectedLicense(updated);
            }
          }}>
            <Ban size={18}/><span>Bloquear</span>
          </button>
          <button className="action-btn edit" onClick={() => startEdit(l)}>
            <Save size={18}/><span>Editar</span>
          </button>
          <button className="action-btn outline-danger" onClick={() => removeLicense(l)}>
            <ArchiveX size={18}/><span>Excluir</span>
          </button>
        </div>
      </div>
    );
  }

  // 3. LIST VIEW
  return (
    <div className="tab-container list-tab slide-in">
      <header className="mobile-header">
        <h1>Clientes</h1>
        <button className="ghost-icon-button add-btn" onClick={handleCreateNew}><Plus size={24} /></button>
      </header>

      <div className="search-bar-wrapper">
        <div className="search-input">
          <Search size={18} />
          <input placeholder="Buscar cliente ou chave..." value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <select className="filter-select" value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
          <option value="all">Todos</option>
          <option value="active">Ativos</option>
          <option value="blocked">Bloqueados</option>
          <option value="past_due">Atrasados</option>
        </select>
      </div>

      <div className="list-content">
        {filteredLicenses.length === 0 ? (
           <div className="empty-state-mobile">
             <ShieldAlert size={32} />
             <p>Nenhum cliente encontrado.</p>
           </div>
        ) : (
          filteredLicenses.map(l => (
            <div key={l.licenseKey} className="mobile-list-item" onClick={() => setSelectedLicense(l)}>
               <div className="item-avatar">
                 {l.customerName ? l.customerName.charAt(0).toUpperCase() : <BadgeCheck size={16}/>}
               </div>
               <div className="item-info">
                 <strong>{l.customerName || l.licenseKey}</strong>
                 <span>{l.planName || 'Sem plano'} • {formatCurrency(l.monthlyValue)}</span>
               </div>
               <div className="item-status">
                 <div className={`status-dot ${statusTone[l.status]}`}></div>
               </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

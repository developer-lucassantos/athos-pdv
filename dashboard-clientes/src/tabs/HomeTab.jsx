import React, { useMemo } from 'react';
import { WalletCards, ShieldAlert, BadgeCheck, Loader2 } from 'lucide-react';

export default function HomeTab({ licenses, formatCurrency, onNavigate }) {
  const stats = useMemo(() => {
    const active = licenses.filter(l => l.status === 'active' || l.status === 'trialing');
    const blocked = licenses.filter(l => ['blocked', 'expired', 'past_due', 'canceled', 'unpaid'].includes(l.status));
    const revenue = active.reduce((acc, l) => acc + (Number(l.monthlyValue) || 0), 0);
    const lostRevenue = blocked.reduce((acc, l) => acc + (Number(l.monthlyValue) || 0), 0);

    return { activeCount: active.length, blockedCount: blocked.length, total: licenses.length, revenue, lostRevenue };
  }, [licenses]);

  return (
    <div className="tab-container home-tab slide-in">
      <header className="mobile-header">
        <div className="header-greeting">
          <p className="eyebrow">Painel de Ativações</p>
          <h1>Boas-vindas</h1>
        </div>
      </header>

      <section className="stats-cards-wrapper">
        <div className="stat-card hero-stat-card">
          <div className="stat-card-top">
            <div className="stat-icon-wrapper positive"><WalletCards size={20} /></div>
            <span>Mensalidade base</span>
          </div>
          <h2>{formatCurrency(stats.revenue)}</h2>
          <p>Receita estimada dos clientes ativos</p>
        </div>

        <div className="stat-grid-duo">
          <button className="stat-card duo-card" onClick={() => onNavigate('clients', 'active')}>
            <div className="stat-icon-wrapper success"><BadgeCheck size={18} /></div>
            <h2>{stats.activeCount}</h2>
            <p>Clientes<br/>Ativos</p>
          </button>
          
          <button className="stat-card duo-card danger-card" onClick={() => onNavigate('clients', 'blocked')}>
            <div className="stat-icon-wrapper danger"><ShieldAlert size={18} /></div>
            <h2>{stats.blockedCount}</h2>
            <p>Acessos<br/>Bloqueados</p>
          </button>
        </div>
      </section>

      <section className="quick-actions">
        <h3>Ações Rápidas</h3>
        <button className="mobile-button primary-hollow" onClick={() => onNavigate('clients', 'new')}>
          + Novo Cliente
        </button>
      </section>
    </div>
  );
}

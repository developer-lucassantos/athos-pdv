import React from 'react';
import { Home, Users, Settings } from 'lucide-react';

export default function BottomNav({ currentTab, onChangeTab }) {
  const tabs = [
    { id: 'home', label: 'Estatísticas', icon: Home },
    { id: 'clients', label: 'Clientes', icon: Users },
    { id: 'settings', label: 'Ajustes', icon: Settings }
  ];

  return (
    <nav className="bottom-nav">
      {tabs.map(t => {
        const Icon = t.icon;
        const isActive = currentTab === t.id;
        return (
          <button 
            key={t.id} 
            className={`nav-item ${isActive ? 'active' : ''}`}
            onClick={() => onChangeTab(t.id)}
          >
            <Icon size={24} />
            <span className="nav-label">{t.label}</span>
            {isActive && <div className="nav-indicator" />}
          </button>
        )
      })}
    </nav>
  );
}

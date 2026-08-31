# Backup e release do Athos PDV

## Versão preservada

- Versão do código: 1.1.0
- Aplicativo instalado verificado: Sistema de Pedidos Athos 1.1.0
- Instalador correspondente: Sistema de Pedidos Athos Setup 1.1.0.exe
- Data do build identificado: 21/07/2026

## O que pertence ao Git

O repositório guarda código-fonte, configurações sem segredos, scripts, ícones,
componentes web, aplicativo do motoboy e arquivos necessários para recompilar.

## O que não pertence ao Git

- `.env` e credenciais;
- bancos SQLite e backups de operação;
- sessões do WhatsApp;
- `node_modules`, builds intermediários e caches;
- instaladores e executáveis gerados;
- `local.properties`, keystores e material de assinatura Android.

Os binários finais são publicados como assets de uma Release do GitHub.

## Fluxo para uma atualização futura

1. Clone o repositório.
2. Execute `npm ci`.
3. Copie `.env.example` para `.env` e configure os segredos localmente.
4. Desenvolva e valide com `npm run dev`.
5. Atualize a versão em `package.json` e `package-lock.json`.
6. Gere o instalador com `npm run build`.
7. Faça commit e push do código.
8. Crie uma Release com a mesma versão e anexe instalador, blockmap e `latest.yml`.

## Componentes auxiliares recuperados

- `extras/scanner-web`: scanner web usado pelo ecossistema Athos.
- `extras/site-hostgator`: fonte recuperada da implantação HostGator.
- `extras/site-marketing-original`: versão-fonte anterior do site institucional.

Essas cópias foram mantidas por segurança, mas não participam do build do PDV.

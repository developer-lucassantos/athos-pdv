# Sistema de Pedidos Athos

Sistema desktop de pedidos para pizzarias desenvolvido com Electron, React e SQLite.

## Funcionalidades

- **Cadastro de Produtos**: Pizzas (tradicional e broto), bebidas e adicionais
- **Operação de pedidos**: Criação de pedidos delivery e balcão
- **Quadro Kanban**: Acompanhamento de pedidos em 3 colunas:
  - Em preparo
  - Prontos
  - Em rota de entrega
- **Histórico recente**: Visualização dos pedidos concluídos
- **Impressão de Comanda**: Para cozinha e cliente
- **Fechamento de Pedido**: Seleção de forma de pagamento (dinheiro, cartão, PIX) com suporte a troco
- **Relatórios**:
  - Vendas totais
  - Ticket médio
  - Itens mais vendidos
  - Vendas por dia

## Como Executar

### Desenvolvimento

```bash
# Instalar dependências
npm install

# Rodar em modo de desenvolvimento
npm run dev
```

### Build

```bash
npm run build
```

O build gera o instalador na pasta configurada em `build.directories.output` no `package.json`.

## Restaurar o ambiente em outro computador

```bash
git clone https://github.com/coding-lucas/athos-pdv.git
cd athos-pdv
npm ci
copy .env.example .env
npm run dev
```

Preencha o `.env` localmente. Credenciais, bancos de dados, sessões do WhatsApp,
logs, dependências e instaladores não fazem parte do histórico Git.

## Componentes incluídos

- Aplicativo desktop Electron/React e backend local em `src/`.
- Dashboard de clientes em `dashboard-clientes/`.
- Aplicativo de motoboy e projeto Android em `motoboy-app/` e `android/`.
- Workers e serviços de licença/pedidos em `cloudflare/` e `server/`.
- Scanner web e versões recuperadas do site em `extras/`.
- Scripts de build e empacotamento em `scripts/` e `build/`.

O instalador validado da versão 1.1.0 fica nos assets da Release `v1.1.0` no GitHub.

## Estrutura do Projeto

```
athos/
├── src/
│   ├── main/          # Código Electron (back-end)
│   │   ├── main.js    # Ponto de entrada
│   │   ├── preload.js # Ponte segura entre Electron e React
│   │   └── database.js # Banco de dados SQLite
│   └── renderer/      # Código React (front-end)
│       └── src/
│           ├── App.jsx
│           ├── main.jsx
│           ├── index.css
│           ├── pages/
│           │   ├── PDV.jsx
│           │   ├── Kanban.jsx
│           │   ├── Produtos.jsx
│           │   └── Relatorios.jsx
│           └── components/
├── index.html
├── package.json
├── vite.config.js
└── pizzaria.db (ambiente de desenvolvimento)
```

## Tecnologias

- **Electron**: Framework para aplicações desktop
- **React**: Biblioteca UI
- **React Router**: Navegação entre páginas
- **sql.js**: SQLite compilado para WebAssembly
- **Vite**: Build tool e dev server

## Licença

ISC

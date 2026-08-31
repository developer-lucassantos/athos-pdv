# Athos Motoboy

App mobile do motoboy para pareamento com a loja Athos.

## Rodar local

```bash
npm run motoboy:dev
```

URL local:

```text
http://127.0.0.1:5174/
```

## Fluxo atual

1. No PDV, abra `Configuracoes > Pedidos Online > Parear app do motoboy`.
2. Gere o QR Code/código temporário.
3. No app do motoboy, escaneie o QR ou digite o código de 6 dígitos.
4. O app chama `POST /motoboy/pair`, recebe o `deviceToken` e salva no armazenamento local do aparelho.
5. Nas próximas aberturas, o app entra direto pareado e valida com `GET /motoboy/me`.

## Telas criadas

- Pareamento por QR Code ou código manual.
- Início com acumulado da semana, total do dia, caixinhas e entrega atual.
- Entregas com filtros de hoje, semana e últimos 15 dias.
- Relatórios com filtros de quarta a domingo, 7 dias e 15 dias.
- Ajustes do aparelho com dados do pareamento, validação de conexão, sincronização com pedido de permissão de localização e despareamento.

Para visualizar todas as telas sem parear de verdade:

```text
http://127.0.0.1:5174/?demo=1
```

## Build web

```bash
npm run motoboy:build
```

O build sai em `dist/motoboy-app`.

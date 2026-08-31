# API de licenças

Este diretório contém a API pública do Dashboard Clientes.

## O que precisa no backend

- `LICENSE_ADMIN_TOKEN`: senha administrativa, guardada só no backend. Nesta versão o padrão configurado está como `admin`.
- `PRODUCT_CODE`: código do produto, padrão `athos-pdv`.
- `PRODUCT_NAME`: nome do produto, padrão `Athos PDV`.
- `LICENSE_STORE`: namespace KV para guardar licenças e sessões.
- `ASAAS_API_KEY`: chave de API do Asaas (backend apenas).
- `ASAAS_API_URL`: opcional, padrão `https://api.asaas.com/v3`.
- `ASAAS_WEBHOOK_TOKEN`: token compartilhado com o webhook do Asaas.

## Fluxo esperado

1. O dashboard web faz login em `POST /admin/login`.
2. O backend retorna uma sessão temporária.
3. O dashboard usa essa sessão em `GET /licenses?sync=1&productCode=athos-pdv` e `POST /admin/licenses`.
4. O PDV consulta `POST /license/check` com a chave da licença e `productCode`.
5. Para provisionamento automático: `POST /admin/licenses/provision-asaas`.
6. Download do instalador do portal: `GET /portal/download/latest?token=<sessao_portal>`.

## Arquivos principais

- `license-worker.mjs`
- `wrangler.jsonc`

# API de pedidos e motoboy

O Worker `orders-worker.mjs` também concentra a integração online da loja e o pareamento do app do motoboy.

## Pareamento do motoboy

1. O PDV chama `POST /internal/motoboy/pairing/start` com `Authorization: Bearer <token-da-loja>` e `{ "storeId": "athos-tu8tz" }`.
2. O Worker retorna um código de 6 dígitos, validade de 10 minutos e um payload para QR Code.
3. O app do motoboy chama `POST /motoboy/pair` com `{ "code": "123456", "deviceName": "Celular do motoboy" }`.
4. O Worker retorna `deviceToken`. O app salva esse token no aparelho e, nas próximas aberturas, usa direto.
5. Para validar o aparelho, o app chama `GET /motoboy/me` com `Authorization: Bearer <deviceToken>`.
6. Para atualizar rastreio, o app chama `POST /motoboy/location` com latitude, longitude, precisão e `Authorization: Bearer <deviceToken>`.
7. Para a loja acompanhar, o PDV chama `GET /internal/motoboy/location?storeId=athos-tu8tz` com `Authorization: Bearer <token-da-loja>`.

No `wrangler-orders.jsonc`, `ATHOS-TU8TZ` está cadastrado com token local de desenvolvimento. Em produção, use um token real e privado no ambiente do Cloudflare.

# Segurança

Nunca faça commit de `.env`, tokens, chaves financeiras, bancos de clientes,
sessões autenticadas, keystores ou arquivos de configuração locais.

Os scripts administrativos leem segredos exclusivamente de variáveis de ambiente.
Para incidentes ou rotação de credenciais, revogue primeiro a chave no provedor e
depois atualize apenas o ambiente de execução correspondente.

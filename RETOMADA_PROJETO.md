# Retomada do English Lab

## P0 e P1

- Código enviado ao GitHub no commit `6289a65`.
- Migração P0 verificada por leitura. Duas credenciais estavam criptografadas e puderam ser descriptografadas.
- Migração P1 aplicada pelo usuário e estrutura verificada por leitura. O usuário informou sucesso no teste manual do aplicativo.
- A restauração completa de backup no Supabase ainda precisa de verificação com conta de teste.

## P2

- Implementados testes de SRS, desafios, avaliações, streaming e reconhecimento simulado.
- Avaliações inválidas retornam erro recuperável. A prática de pronúncia compara transcrições e informa seus limites.
- Revisões de vocabulário agora são salvas. Lições e recompensas usam a nova função de banco para evitar bônus duplicados.
- Modais principais receberam suporte a foco, Escape e navegação por teclado.
- A abertura de uma lição e o fechamento por Escape foram conferidos no Edge local.
- A migração de recompensas ainda precisa ser aplicada e testada conforme `RECOMPENSAS_P2_DEPLOY.md`.

## Próxima verificação

Teste em conta de homologação os fluxos de lições, vocabulário, nivelamento e recompensas após recarga. Verifique voz e permissões em navegadores reais, foco dos modais, contraste, zoom e telas pequenas e grandes. Registre os resultados antes de publicar.

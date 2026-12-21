# Retomada do English Lab

## P0 e P1

- Código enviado ao GitHub no commit `6289a65`.
- Migração P0 verificada por leitura. Duas credenciais estavam criptografadas e puderam ser descriptografadas.
- Migração P1 aplicada pelo usuário e estrutura verificada por leitura. O usuário informou sucesso no teste manual do aplicativo.
- O usuário confirmou a conclusão dos testes de backup e restauração na homologação.

## P2

- Implementados testes de SRS, desafios, avaliações, streaming e reconhecimento simulado.
- Avaliações inválidas retornam erro recuperável. A prática de pronúncia compara transcrições e informa seus limites.
- Revisões de vocabulário agora são salvas. Lições e recompensas usam a nova função de banco para evitar bônus duplicados.
- Modais principais receberam suporte a foco, Escape e navegação por teclado.
- A abertura de uma lição e o fechamento por Escape foram conferidos no Edge local.
- A tabela e a função da migração de recompensas foram verificadas por leitura no Supabase.

## Publicação e homologação

- Commit `a2a3244` publicado em https://app-ingles-sable.vercel.app na Vercel.
- Build de produção concluído. Página inicial, login, manifesto e proteção de rotas verificados por HTTP. Login e painel abertos no navegador.
- O usuário informou que concluiu os testes restantes de conversa, lições e XP, backup, voz, PWA, celular e CI. Os resultados foram relatados pelo usuário e não foram reproduzidos integralmente pelo agente.

## P3 — Monitoramento local

- Implementados eventos estruturados de servidor e navegador, com campos limitados e sem mensagens privadas nos eventos personalizados.
- Adicionado `/api/health` para verificar disponibilidade da aplicação.
- Os 20 testes, TypeScript, lint e build de produção passaram localmente.
- Commit `486b1eb` publicado na Vercel em https://app-ingles-sable.vercel.app. Saúde e login retornaram HTTP 200. A consulta de logs funcionou, sem eventos personalizados no período consultado.
- Consulte `MONITORAMENTO_P3.md` para operar os logs e conhecer os limites.

## P4 — Plano de estudos

- Publicado o plano diário com revisões, lições e foco nas notas das avaliações no commit `88b62ea`.
- Criada migração para histórico de notas com acesso por usuário e suporte no backup.
- Migração aplicada no Supabase App Ingles. Tabela, RLS, duas políticas e função de restauração verificadas por consulta.
- Consulte `PLANO_ESTUDOS_P4.md` para a ordem de publicação e homologação.
- Deploy Vercel pronto em https://app-ingles-sable.vercel.app. Saúde e login verificados por HTTP.
- Em sessão autenticada, o painel carregou, a seleção de tempo mudou a sugestão e o link abriu a lição correta. A exportação de backup retornou perfil, lições, vocabulário e avaliações sem campos de credenciais. A conta não tinha histórico de avaliações nem revisões pendentes.
- Teste adicional no Supabase com papel autenticado e `ROLLBACK` passou para inserção de notas, isolamento por RLS e restauração repetida sem duplicação. A integração com o provedor de IA e a exibição de histórico preenchido continuam sem teste real.

## Próxima etapa

O próximo trabalho proposto é P5, metas semanais. O P6 fica para depois. Consulte `CONTINUAR_P5.md` para o estado, as tarefas e os critérios de conclusão.

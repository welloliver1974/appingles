# English Lab — Ponto de retomada

## Estado atual

- Projeto local em `E:\Apps\AppIngles`. App em https://app-ingles-sable.vercel.app.
- P0 a P4 implementados e publicados. O código P4 está no commit `88b62ea` e o registro de publicação no `9256e31`.
- A migração `supabase/migrations/202612210001_practice_assessments.sql` foi aplicada no projeto Supabase App Ingles. A tabela, RLS, políticas e função de restauração foram conferidas.
- P4 validado com painel autenticado, seleção de tempo, link de lição e exportação. Inserção de notas, isolamento RLS e restauração sem duplicação passaram em transação com `ROLLBACK`. Nenhum registro de teste foi mantido.
- A chamada real ao provedor de IA e o painel com histórico preenchido ainda não foram validados em uma conta de teste. O teste transacional não cobre a chamada ao provedor.
- `npm test` passou com 28 testes na última verificação. TypeScript, lint e build passaram na publicação P4. As alterações posteriores de documentação e testes podem estar apenas no workspace. Confira `git status -sb` antes de editar.
- Consulte `RETOMADA_PROJETO.md`, `PLANO_ESTUDOS_P4.md` e `MONITORAMENTO_P3.md` para os detalhes. O alerta agendado verifica disponibilidade pelo GitHub Actions. Entrega de e-mail depende das preferências da conta responsável pelo agendamento.

## Próximo trabalho — P5: metas semanais

O P5 é uma proposta e ainda não foi implementado. Comece inspecionando o código e os dados existentes para evitar duplicar funções.

1. **Metas semanais** — permitir definir objetivos por habilidade, começando pelas que têm dados confiáveis. Mostrar a semana e o período usado. Definir claramente a unidade de cada meta, por exemplo, revisões concluídas ou lições finalizadas.
2. **Progresso** — contar atividades realmente registradas. Verificar quais datas e eventos já existem em `user_lesson_progress`, `user_vocabulary` e `practice_assessments`. Se faltarem eventos, definir a persistência necessária antes de prometer contagens históricas. Exibir estado sem dados quando não houver evidência.
3. **Recomendações** — usar notas recentes e revisões pendentes para sugerir foco da semana. Explicar a origem da sugestão e permitir continuar praticando sem avaliação prévia. Não atribuir notas a escuta, leitura ou escrita sem medições correspondentes.
4. **Relatório semanal** — mostrar metas, atividades e variação das notas quando houver pelo menos duas avaliações comparáveis. Tratar limites de semana e fuso horário de forma consistente.
5. **Integração** — aproveitar `src/lib/study-plan.ts`, `src/components/dashboard/PersonalizedStudyPlan.tsx` e as telas `/dashboard` e `/progress`. Preservar o plano diário P4.

## Critérios de conclusão do P5

- Metas são salvas e recuperadas por usuário, quando houver persistência. Toda tabela nova deve ter RLS e migração aditiva revisada.
- Relatório e contagens refletem dados reais, inclusive semana vazia e virada de semana. Testar usuários isolados, metas inválidas, fuso horário e ausência de avaliações.
- Incluir os novos dados no backup e restauração transacional quando aplicável. Manter compatibilidade com backups antigos.
- Testar regras de cálculo com dados sintéticos e validar a interface em sessão de teste. Registrar o que foi observado e o que permanece pendente.
- Executar `npm test`, `npx tsc --noEmit`, `npm run lint` e `npm run build`. Ler as instruções de `AGENTS.md` e a documentação relevante do Next em `node_modules/next/dist/docs/` antes de alterar código.

## Depois — P6: exercícios personalizados

Propor exercícios a partir de dificuldades verificadas, registrar tentativas e integrar revisão espaçada. Definir o formato e os critérios de avaliação antes de usar respostas de IA. Mostrar evolução por tentativas reais. Planejar depois da entrega do P5.

## Cuidados na retomada

- O usuário pediu apenas salvar este contexto. P5 e P6 aguardam solicitação de implementação.
- Não sobrescrever alterações locais existentes. Conferir o diff antes de commit ou publicação.
- Não expor credenciais, transcrições ou dados de alunos em logs e documentação. Usar dados sintéticos nos testes.
- Para publicar alterações de banco, confirmar o projeto correto e a autorização para aplicar a migração. Registrar a verificação e a publicação separadamente.

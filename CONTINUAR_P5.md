# English Lab — Ponto de retomada

> **Instrução para qualquer IA ao iniciar a sessão:**
> 1. Rode `git status -sb` antes de editar.
> 2. Leia `AGENTS.md` e a documentação relevante do Next.js em `node_modules/next/dist/docs/` antes de alterar código.
> 3. Consulte `RETOMADA_PROJETO.md` se precisar do histórico P0–P4.
> 4. Confirme com o usuário por qual etapa começar (**padrão sugerido: Etapa 1**).

## Estado atual

- Projeto local em `E:\Apps\AppIngles`. App em https://app-ingles-sable.vercel.app.
- Branch `main` sincronizada com `origin/main` no commit `2250924` (`docs: record P4 verification, P5 handoff, and add study plan tests`).
- P0 a P4 implementados e publicados. O código P4 está no commit `88b62ea` e o registro de publicação no `9256e31`.
- A migração `supabase/migrations/202612210001_practice_assessments.sql` foi aplicada no projeto Supabase App Ingles. A tabela, RLS, políticas e função de restauração foram conferidas.
- P4 validado com painel autenticado, seleção de tempo, link de lição e exportação. Inserção de notas, isolamento RLS e restauração sem duplicação passaram em transação com `ROLLBACK`. Nenhum registro de teste foi mantido.
- A chamada real ao provedor de IA e o painel com histórico preenchido ainda não foram validados em uma conta de teste. O teste transacional não cobre a chamada ao provedor.
- `npm test` passou com **28/28 testes** na última verificação (`2250924`). TypeScript, lint e build passaram na publicação P4.
- Consulte `RETOMADA_PROJETO.md`, `PLANO_ESTUDOS_P4.md` e `MONITORAMENTO_P3.md` para os detalhes. O alerta agendado verifica disponibilidade pelo GitHub Actions. Entrega de e-mail depende das preferências da conta responsável pelo agendamento.

## Próxima sessão — Prioridades na ordem sugerida

Diagnóstico resumido do produto: o app já tem excelente base técnica (BYOK multi-provedor com credenciais criptografadas, RLS, backup transacional, SRS, streaming em `/talk`, plano diário P4 e monitoramento). O maior salto de valor agora não é criar novas telas, e sim eliminar os últimos dados hardcoded, validar a IA real ponta a ponta e fechar o ciclo semanal de evolução (P5).

### Etapa 1 — Remover dados hardcoded e conectar métricas reais (prioridade imediata)

1. **English Radar (notas fictícias e divergentes):**
   - `src/app/(dashboard)/dashboard/page.tsx` usa valores fixos: `speaking: 72, vocabulary: 68, listening: 78, grammar: 82, reading: 85, writing: 74`.
   - `src/app/(dashboard)/progress/page.tsx` usa valores fixos diferentes: `speaking: 74, vocabulary: 70, listening: 80, grammar: 82, reading: 86, writing: 75`.
   - **O que fazer:** alimentar o radar com dados reais de `practice_assessments` para as habilidades efetivamente medidas e exibir estado neutro / sem medição para habilidades ainda sem coleta real (não inventar notas para escuta, leitura ou escrita sem medição correspondente). Reaproveitar a mesma lógica entre `/dashboard` e `/progress`.
2. **Fallbacks pessoais hardcoded:**
   - Remover nome `"Welld"` e valores iniciais fictícios (`streakDays = 5`, `userXp = 1240`) em:
     - `src/app/(dashboard)/dashboard/page.tsx`
     - `src/app/(dashboard)/learn/page.tsx` (`totalXp = 1240`)
     - `src/app/(dashboard)/progress/page.tsx` (`totalXp = 1240`)
     - `src/app/(dashboard)/talk/page.tsx` (saudação inicial `"Hello Welld!..."`)
   - **O que fazer:** substituir por dados do perfil autenticado com estado de carregamento ou fallback neutro (ex.: `"Olá!"` / `0` ou skeleton enquanto carrega).
3. **Critérios de pronto da Etapa 1:**
   - Nenhum nome pessoal ou nota fictícia visível em contas novas/reais.
   - Consistência de métricas entre `/dashboard` e `/progress`.
   - `npm test`, `npx tsc --noEmit`, `npm run lint` e `npm run build` passando.

### Etapa 2 — Validação ponta a ponta com provedor de IA real

- Em uma conta de teste com provedor configurado em `/settings`, percorrer o fluxo completo:
  `/settings` (provedor ativo) → `/talk` (conversa + avaliação CEFR via `/api/ai/evaluate`) → persistência em `practice_assessments` → exibição real em `/dashboard` e `/progress`.
- Validar também a recomendação visual do plano diário P4 com histórico preenchido.
- **Segurança:** nunca registrar chaves de API, prompts privados ou transcrições de alunos em logs ou documentação.

### Etapa 3 — P5: metas semanais

O P5 é uma proposta e ainda não foi implementado. Comece inspecionando o código e os dados existentes para evitar duplicar funções.

1. **Metas semanais** — permitir definir objetivos por habilidade, começando pelas que têm dados confiáveis. Mostrar a semana e o período usado. Definir claramente a unidade de cada meta, por exemplo, revisões concluídas ou lições finalizadas.
2. **Progresso** — contar atividades realmente registradas. Verificar quais datas e eventos já existem em `user_lesson_progress`, `user_vocabulary` e `practice_assessments`. Se faltarem eventos, definir a persistência necessária antes de prometer contagens históricas. Exibir estado sem dados quando não houver evidência.
3. **Recomendações** — usar notas recentes e revisões pendentes para sugerir foco da semana. Explicar a origem da sugestão e permitir continuar praticando sem avaliação prévia. Não atribuir notas a escuta, leitura ou escrita sem medições correspondentes.
4. **Relatório semanal** — mostrar metas, atividades e variação das notas quando houver pelo menos duas avaliações comparáveis. Tratar limites de semana e fuso horário de forma consistente.
5. **Integração** — aproveitar `src/lib/study-plan.ts`, `src/components/dashboard/PersonalizedStudyPlan.tsx` e as telas `/dashboard` e `/progress`. Preservar o plano diário P4.

#### Critérios de conclusão do P5

- Metas são salvas e recuperadas por usuário, quando houver persistência. Toda tabela nova deve ter RLS e migração aditiva revisada.
- Relatório e contagens refletem dados reais, inclusive semana vazia e virada de semana. Testar usuários isolados, metas inválidas, fuso horário e ausência de avaliações.
- Incluir os novos dados no backup e restauração transacional quando aplicável. Manter compatibilidade com backups antigos.
- Testar regras de cálculo com dados sintéticos e validar a interface em sessão de teste. Registrar o que foi observado e o que permanece pendente.
- Executar `npm test`, `npx tsc --noEmit`, `npm run lint` e `npm run build`. Ler as instruções de `AGENTS.md` e a documentação relevante do Next em `node_modules/next/dist/docs/` antes de alterar código.

### Etapa 4 — Backlog de produto (pós-P5)

- **Currículo:** expandir o volume de lições em `src/lib/curriculum-data.ts` (hoje cobre A1–C2 + Exam Prep em estrutura enxuta).
- **Voz e pronúncia:** manter transparência na UI sobre os limites da Web Speech API (qualidade varia por navegador/SO e o feedback de pronúncia compara transcrições de texto, não fonemas).
- **P6 — Exercícios personalizados:** propor exercícios a partir de dificuldades verificadas, registrar tentativas e integrar revisão espaçada. Definir o formato e os critérios de avaliação antes de usar respostas de IA. Mostrar evolução por tentativas reais. Planejar depois da entrega do P5.

## Cuidados na retomada

- O usuário pediu apenas salvar este contexto para retomar amanhã. As etapas acima aguardam solicitação de implementação.
- Não sobrescrever alterações locais existentes. Conferir o diff antes de commit ou publicação.
- Não expor credenciais, transcrições ou dados de alunos em logs e documentação. Usar dados sintéticos nos testes.
- Para publicar alterações de banco, confirmar o projeto correto e a autorização para aplicar a migração. Registrar a verificação e a publicação separadamente.

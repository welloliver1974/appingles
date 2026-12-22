# English Lab — Ponto de retomada

> **Instrução para qualquer IA ao iniciar a sessão:**
> 1. Rode `git status -sb` antes de editar.
> 2. Leia `AGENTS.md` e a documentação relevante do Next.js em `node_modules/next/dist/docs/` antes de alterar código.
> 3. Consulte `RETOMADA_PROJETO.md` se precisar do histórico P0–P4.
> 4. Confirme com o usuário por qual etapa começar (**padrão sugerido: prioridade remanescente — Voz e pronúncia, ver Etapa 5**).

## Estado atual

- Projeto local em `E:\Apps\AppIngles`. App em https://app-ingles-sable.vercel.app.
- Branch `main` sincronizada com `origin/main` em `8288dec` (P6, currículo de 42 lições e fix de hidratação `#418` em `/progress`).
- P0 a P4 implementados e publicados. O código P4 está no commit `88b62ea` e o registro de publicação no `9256e31`.
- A migração `supabase/migrations/202612210001_practice_assessments.sql` foi aplicada no projeto Supabase App Ingles. A tabela, RLS, políticas e função de restauração foram conferidas.
- P4 validado com painel autenticado, seleção de tempo, link de lição e exportação. Inserção de notas, isolamento RLS e restauração sem duplicação passaram em transação com `ROLLBACK`. Nenhum registro de teste foi mantido.
- Etapa 1, Etapa 2, **P5 (Etapa 3)**, expansão de currículo (**42 lições**) e **P6 (exercícios personalizados)** concluídos e publicados em produção (`https://app-ingles-sable.vercel.app`). `npm test` passou com **42/42 testes**.
- As migrações `202612210001_practice_assessments.sql`, `202612220001_weekly_goals.sql` e `202612220002_practice_attempts.sql` foram aplicadas no Supabase App Ingles.
- A migração aditiva `supabase/migrations/202612220001_weekly_goals.sql` foi aplicada pelo usuário no Supabase App Ingles e validada via interface (edição, persistência após reload e restauração).
- Fluxo real com provedor de IA validado ponta a ponta (`/settings` com Groq `openai/gpt-oss-120b` → `/talk` streaming + `/api/ai/evaluate` → `SessionReportModal` → `practice_assessments` → `/dashboard` P4 + Radar → `/progress` Radar + Diagnóstico).
- Consulte `RETOMADA_PROJETO.md`, `PLANO_ESTUDOS_P4.md` e `MONITORAMENTO_P3.md` para os detalhes. O alerta agendado verifica disponibilidade pelo GitHub Actions. Entrega de e-mail depende das preferências da conta responsável pelo agendamento.

## Próxima sessão — Prioridades na ordem sugerida

Diagnóstico resumido do produto: o app já tem excelente base técnica (BYOK multi-provedor com credenciais criptografadas, RLS, backup transacional, SRS, streaming em `/talk`, plano diário P4 e monitoramento). As Etapas 1–3 e o P6 foram concluídos (dados reais no radar, validação da IA real ponta a ponta, metas semanais P5, currículo de 42 lições e exercícios personalizados). O backlog remanescente está na Etapa 5 (voz e pronúncia).

### Etapa 1 — Concluída: dados reais no radar e remoção de fallbacks hardcoded

- Criado `src/lib/skill-radar.ts` (`EMPTY_SKILL_RADAR`, `buildSkillRadar`, `getRadarSummary`, `formatRadarScore`) e atualizado `SkillRadarData` em `src/types/profile.ts` para aceitar `number | null` (não inventar notas para `listening`, `reading` e `writing` sem medição).
- `EnglishRadar.tsx`, `/dashboard`, `/progress` e `/settings` (`FluencyReportModal`) agora consultam `practice_assessments` reais e exibem estado neutro/sem medição quando não há avaliações.
- Removidos fallbacks pessoais/fictícios (`"Welld"`, `1240`, `1420`, `streakDays = 5` e radar fixo) em `/dashboard`, `/learn`, `/progress`, `/settings`, `/talk`, `Header.tsx`, `VoiceOrb.tsx` e `SessionReportModal.tsx`.
- Adicionados testes unitários em `scripts/test-skill-radar.cjs` (`npm test` 31/31).

### Etapa 2 — Concluída: validação ponta a ponta com provedor de IA real

- **Validado em produção (`https://app-ingles-sable.vercel.app`):**
  - `/settings`: provedor Groq (`openai/gpt-oss-120b`) com teste de conexão HTTP 200 (273ms).
  - `/talk`: chat em streaming HTTP 200, avaliação pós-sessão (`/api/ai/evaluate`, `maxTokens: 2500`) retornando HTTP 200, persistência em `practice_assessments` e abertura do `SessionReportModal` alinhado ao schema da API (notas em `%`, pontos fortes, melhorias, correções e vocabulário).
  - `/dashboard`: Plano Diário P4 exibiu `Última avaliação 8.5/10 · variação 1.0` e sugestões atualizadas; Radar exibiu médias reais (`Speaking 75%`, `Vocabulary 85%`, `Grammar 80%`) e `—` para habilidades sem medição.
  - `/progress`: Radar idêntico ao `/dashboard`, Diagnóstico Pedagógico destacando `Speaking (Foco Atual)` e zero erros no console.
- **Pendências menores corrigidas:**
  - `getDailyChallenge(level)` em `/dashboard` agora roda apenas no cliente via `isClient` (`useSyncExternalStore`) para eliminar o mismatch de hidratação `#418` na virada de dia UTC vs fuso local.
  - Botão `"Concluir e Voltar ao Painel"` no `SessionReportModal` agora fecha o modal e navega para `/dashboard` via `useRouter()`.

### Etapa 3 — Concluída: P5 — metas semanais

- **Implementado e publicado em produção (`1d3c566`):**
  - `src/lib/weekly-goals.ts`: `DEFAULT_WEEKLY_GOALS`, `WEEKLY_GOAL_LIMITS`, `validateWeeklyGoals`, `normalizeWeeklyGoalsRow`, `getWeekBounds`, `isWithinWeek` e `buildWeeklyReport` (conta lições finalizadas, conversas avaliadas e palavras distintas com última revisão na semana; calcula `scoreDelta` somente com ≥ 2 avaliações comparáveis; não atribui notas a escuta/leitura/escrita sem medição).
  - `src/components/dashboard/WeeklyGoalsCard.tsx`: componente reutilizável em `/dashboard` (`compact`) e `/progress` (relatório completo), usando `useSyncExternalStore` para evitar mismatch de fuso horário entre SSR e cliente. Inclui editor de metas por usuário.
  - `supabase/migrations/202612220001_weekly_goals.sql`: aplicada pelo usuário no Supabase App Ingles (`weekly_goals` com RLS por usuário e `restore_learning_backup_with_weekly_goals`).
  - `src/lib/learning-backup.ts`: normaliza e valida `weeklyGoals` opcional mantendo compatibilidade com backups `1.0.0` e `2.0.0`.
  - Testes em `scripts/test-weekly-goals.cjs` e caso de `weeklyGoals` em `scripts/test-backup.cjs` (`npm test` 37/37).
- **Validado em produção (`https://app-ingles-sable.vercel.app`):**
  - `/dashboard`: **zero erros no console** (erro de hidratação `#418` resolvido), Plano Diário P4 intacto e card compacto `Metas semanais · 21/12 – 27/12` com contagens reais (`0/2 lições`, `2/2 avaliações`, `0/10 palavras`), foco recomendado e variação de notas (`Geral +1.0`, `Speaking +1.0`, `Vocabulary +1.0`, `Grammar +1.0`).
  - `/progress`: relatório completo idêntico ao `/dashboard`; edição de metas (`2 → 3`), salvamento (`"Metas semanais salvas!"`), persistência após reload e restauração (`3 → 2`) confirmados no Supabase com zero erros no console.
- **Backup integrado:** `src/app/api/learning-backup/route.ts` agora exporta `weeklyGoals` e restaura usando `restore_learning_backup_with_weekly_goals`.

### Etapa 4 — Concluída: currículo (42 lições) e P6 — exercícios personalizados

- **Currículo (concluído — 42 lições):** `src/lib/curriculum-data.ts` expandido para **6 lições por nível** (`A1`, `A2`, `B1`, `B2`, `C1`, `C2`, `EXAM_PREP`), mantendo todos os IDs originais intactos e validado por `scripts/test-curriculum.cjs`.
- **P6 — Exercícios personalizados (concluído e publicado; migração aplicada):**
  - `src/lib/targeted-practice.ts`: gera exercícios determinísticos a partir da menor habilidade medida (`speaking`, `vocabulary`, `grammar`), do currículo verificado (`CURRICULUM_LESSONS`) e do vocabulário ativo do aluno (SRS, quando há ≥ 4 palavras distintas); calcula precisão acumulada e tendência recente via `calculateAttemptStats`.
  - `src/components/progress/WeaknessQuizModal.tsx`: atualizado para substituir as 4 perguntas fixas por treino personalizado real, integrando atualização automática do SRS em questões de vocabulário e registro de tentativas em `practice_attempts` (com fallback seguro caso a tabela ainda não exista).
  - `supabase/migrations/202612220002_practice_attempts.sql`: aplicada pelo usuário no Supabase App Ingles sem erros (`practice_attempts` com RLS por usuário para `SELECT`/`INSERT`), registrada no commit `b189595`.

### Etapa 5 — Prioridade remanescente: voz e pronúncia

- Manter transparência na UI sobre os limites da Web Speech API (qualidade varia por navegador/SO e o feedback de pronúncia compara transcrições de texto, não fonemas).

## Cuidados na retomada

- Leia `AVALIACAO_APP.md` para o parecer geral (pontos fortes, riscos e prioridades sugeridas) registrado em `84a035f`.
- Não sobrescrever alterações locais existentes. Conferir o diff antes de commit ou publicação.
- Não expor credenciais, transcrições ou dados de alunos em logs e documentação. Usar dados sintéticos nos testes.
- Para publicar alterações de banco, confirmar o projeto correto e a autorização para aplicar a migração. Registrar a verificação e a publicação separadamente.

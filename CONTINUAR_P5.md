# English Lab — Ponto de retomada

> **Instrução para qualquer IA ao iniciar a sessão:**
> 1. Rode `git status -sb` antes de editar.
> 2. Leia `AGENTS.md` e a documentação relevante do Next.js em `node_modules/next/dist/docs/` antes de alterar código.
> 3. Consulte `RETOMADA_PROJETO.md` se precisar do histórico P0–P4.
> 4. Confirme com o usuário por qual etapa começar (**padrão sugerido: Etapa 3 — P5: metas semanais**).

## Estado atual

- Projeto local em `E:\Apps\AppIngles`. App em https://app-ingles-sable.vercel.app.
- Branch `main` sincronizada com `origin/main` no commit `2250924` (`docs: record P4 verification, P5 handoff, and add study plan tests`).
- P0 a P4 implementados e publicados. O código P4 está no commit `88b62ea` e o registro de publicação no `9256e31`.
- A migração `supabase/migrations/202612210001_practice_assessments.sql` foi aplicada no projeto Supabase App Ingles. A tabela, RLS, políticas e função de restauração foram conferidas.
- P4 validado com painel autenticado, seleção de tempo, link de lição e exportação. Inserção de notas, isolamento RLS e restauração sem duplicação passaram em transação com `ROLLBACK`. Nenhum registro de teste foi mantido.
- Etapa 1 e Etapa 2 concluídas e validadas em produção (`https://app-ingles-sable.vercel.app`, commit `a5e6480`). `npm test` passou com **31/31 testes**.
- Fluxo real com provedor de IA validado ponta a ponta (`/settings` com Groq `openai/gpt-oss-120b` → `/talk` streaming + `/api/ai/evaluate` → `SessionReportModal` → `practice_assessments` → `/dashboard` P4 + Radar → `/progress` Radar + Diagnóstico).
- Consulte `RETOMADA_PROJETO.md`, `PLANO_ESTUDOS_P4.md` e `MONITORAMENTO_P3.md` para os detalhes. O alerta agendado verifica disponibilidade pelo GitHub Actions. Entrega de e-mail depende das preferências da conta responsável pelo agendamento.

## Próxima sessão — Prioridades na ordem sugerida

Diagnóstico resumido do produto: o app já tem excelente base técnica (BYOK multi-provedor com credenciais criptografadas, RLS, backup transacional, SRS, streaming em `/talk`, plano diário P4 e monitoramento). O maior salto de valor agora não é criar novas telas, e sim eliminar os últimos dados hardcoded, validar a IA real ponta a ponta e fechar o ciclo semanal de evolução (P5).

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
- **Pendências menores observadas (opcional corrigir antes/durante P5):**
  - `/dashboard` ainda registra `Minified React error #418` no console em virada de dia UTC vs fuso local (provável `getDailyChallenge(level)` com `new Date()` durante SSR).
  - Botão `"Concluir e Voltar ao Painel"` no `SessionReportModal` fecha o modal permanecendo em `/talk` em vez de navegar para `/dashboard`.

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

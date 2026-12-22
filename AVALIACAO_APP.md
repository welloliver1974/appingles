# Avaliação do English Lab — panorama para retomada

> **Para qualquer IA que abrir este repositório:** este arquivo resume a avaliação geral do app feita em 21/12/2026, sobre o commit `84a035f`. Leia junto com `CONTINUAR_P5.md` (estado atual e prioridades) e `AGENTS.md` (regras do Next.js deste projeto). É um parecer técnico/de produto, não uma lista de tarefas obrigatórias.

## Base analisada

- `git status` limpo, `main` sincronizada com `origin/main` em `84a035f`.
- Cerca de **15,4 mil linhas** em **108 arquivos** `.ts`/`.tsx`, **92 commits** e **42 testes** passando (`npm test`).
- O parecer foi feito por leitura da estrutura, dos arquivos de segurança, dos testes e do histórico — **não** rodando o app em navegador nem revisando cada arquivo linha a linha.

## Pontos fortes

- **Segurança acima da média para projeto pessoal.** Chaves de IA cifradas com AES-256-GCM e AAD por usuário (`src/lib/ai/server-security.ts`), service role somente no servidor, RLS + `REVOKE` em `ai_credentials`/tabelas de limite, rate limit via RPC (`consume_ai_request`), validação estrita de provedor/modelo/temperatura/maxTokens, limite de tamanho de corpo e de mensagens, checagem de origem (`checkOrigin`) nas rotas de IA e allowlist de `baseUrl` contra SSRF (com exceção controlada para Ollama em `localhost`/`127.0.0.1`).
- **Domínio de aprendizagem coerente.** SRS, radar de habilidades que usa `null` em vez de inventar nota, metas semanais, exercícios personalizados determinísticos, backup/restore transacional, PWA, temas e monitoramento se conectam de verdade em vez de serem telas isoladas.
- **Organização clara.** `src/lib` (lógica pura e testável) separada de `components` e das rotas de API; testes em `scripts/` cobrindo radar, metas, backup, currículo, SRS e plano de estudos. O histórico mostra disciplina: feature → teste → validação em produção → documentação.
- **Transparência com IA.** Multi-provedor BYOK, streaming, avaliação pós-sessão com schema alinhado e fallback seguro quando a tabela ainda não existe. O fix recente de hidratação `#418` em `/progress` mostra atenção real a SSR/hidratação.

## Fraquezas e riscos

1. **CI existe, mas cobre só o estático/unitário.** `.github/workflows/ci.yml` roda `npm ci`, `npx tsc --noEmit`, `npm run lint`, `npm test` e `npm run build` em push/PR para `main` — e já se pagou: a execução #19 (`4e6499c`) falhou no Lint e o commit seguinte (`a5e6480`) corrigiu; a partir daí todas as execuções passaram (a #31, em `0e37514`, verde em todos os passos). Fica faltando um E2E de navegador: regressões de runtime como o `#418` só aparecem em inspeção manual.
   - *Correção (22/12/2026): a primeira versão deste parecer dizia "sem CI rodando test/lint/build a cada push" — era incorreto; o workflow já existia no repositório.*
2. **Testes só unitários, em `node --test` com `.cjs`.** Para 15 mil linhas, 42 testes é pouco, e não existe fluxo ponta a ponta automatizado (login → settings → talk → evaluate → dashboard → progress). `scripts/test-supabase.mjs` nem está no `npm test`.
3. **Arquivos muito grandes.** `src/app/(dashboard)/settings/page.tsx` tem ~1.395 linhas e `src/lib/curriculum-data.ts` ~1.454 — principais candidatos a virar módulos/componentes. O settings concentra formulários, teste de conexão, backup/restore e relatório de fluência num só arquivo.
4. **BYOK limita adoção.** Ótimo para privacidade, mas todo novo usuário precisa configurar a própria chave antes de qualquer recurso de IA; não há onboarding guiado nem modo demo/trial. É escolha de produto, não bug, mas afeta quem chega.
5. **Voz depende da Web Speech API.** Qualidade varia por navegador/SO e o feedback de pronúncia compara transcrições de texto, não fonemas. Já registrado como backlog (Etapa 5 do `CONTINUAR_P5.md`); manter a transparência na UI e tratar STT real como projeto separado.
6. Observação menor de ambiente: o git emite aviso `credential-manager-core is not a git command` (config local do Windows), mas o push funciona normalmente.

## Prioridades sugeridas (por valor/custo)

1. Manter o CI verde e adicionar um E2E feliz com Playwright (pode rodar só manualmente antes do deploy).
2. Quebrar `settings/page.tsx` e `curriculum-data.ts` em módulos, sem pressa.
3. Depois, a Etapa 5 (voz/pronúncia) ou — se o objetivo for atrair usuários — um fluxo de onboarding/demo.

## Ressalva

A avaliação foi feita em modo somente leitura, sem subir servidor local nem validar o deploy em produção. Números e caminhos citados refletem o commit `84a035f`; se o código avançar, reconfira antes de tratar algo como pendente.

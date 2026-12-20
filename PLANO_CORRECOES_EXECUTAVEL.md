# English Lab — Plano de correções e melhorias

## Objetivo e modo de uso

Este é o roteiro de execução da auditoria local de 18/12/2026. Corrigir primeiro riscos de exposição de dados, depois confiabilidade de build e persistência, e por fim qualidade e testes. O diagnóstico foi feito por leitura do código e comandos locais. Não houve acesso ao Supabase de produção nem teste visual da interface.

Para qualquer agente que assumir o trabalho:

1. Ler `AGENTS.md`, conferir `git status --short` e preservar alterações existentes. Antes de alterar código Next.js, consultar a seção relevante de `node_modules/next/dist/docs/` e observar depreciações.
2. Executar uma etapa por vez, registrar comandos e resultados ao final deste arquivo. Revisar o diff e rodar as verificações da etapa. Não marcar concluído apenas porque o código foi escrito.
3. Não imprimir `.env.local`, tokens ou dados de usuários. Usar dados fictícios nos testes. Não executar SQL em produção, revogar chaves ou alterar serviços externos sem autorização específica.
4. Usar migrações SQL versionadas para mudanças no banco. Documentar ordem de implantação, compatibilidade temporária e recuperação antes de remover colunas ou dados.
5. Os arquivos históricos `PENDENTES_CORRECOES.md` e `PROJECT_MEMORY.md` contêm afirmações antigas de conclusão. Validar o comportamento atual no código e nos testes.

## Linha de base observada

- `npx tsc --noEmit --incremental false` não apresentou erros na execução local.
- `npm run lint` falhou. Em `src`, foram observados 19 erros e 38 avisos. A execução geral também percorreu `.kilo/worktrees`, elevando a contagem.
- `npm run build` falhou ao baixar três famílias de Google Fonts. O build precisa ser repetido em ambiente sem acesso externo depois da correção.
- Git estava limpo antes da elaboração deste plano. Nenhuma alteração funcional foi feita na auditoria.

## P0 — Proteger rotas e credenciais de IA

**Evidência** — `src/app/api/ai/{chat,evaluate,models,test-connection}/route.ts` aceitam requisições sem verificar usuário. `models` usa `baseUrl` fornecida pelo cliente em `fetch`. `src/lib/ai/providers/openai-compatible.ts` também usa URLs configuráveis. Em chat e evaluate, uma chave de ambiente pode ser combinada com uma URL enviada pelo cliente.

**Implementação**

- Criar um helper de autenticação de servidor com Supabase SSR, utilizando cookies da requisição e `auth.getUser()`. Aplicá-lo a todas as rotas de IA e retornar 401 quando não houver usuário válido. Não depender somente do proxy de páginas.
- Definir e aplicar um esquema de validação para corpo, provedor, mensagens, tamanho total, temperatura e tokens. Retornar 400 para entradas inválidas. Rejeitar papéis `system` enviados pelo cliente e construir as instruções de sistema no servidor.
- Para provedores conhecidos, resolver a URL no servidor. Se `custom` ou `ollama` precisarem de URLs configuráveis, restringir a destinos explicitamente autorizados pelo operador, com validação de protocolo e destino, bloqueio de redirecionamentos e proteção contra acesso a redes internas. Documentar como habilitar Ollama em desenvolvimento. Nunca enviar chave do servidor a destino arbitrário.
- Definir limites de frequência por usuário e limites de concorrência para chamadas e testes de modelos. Usar armazenamento compartilhado em produção. Adicionar timeout e cancelamento quando o cliente desconectar.
- Sanitizar erros e logs para não devolver ou registrar chaves, cabeçalhos ou respostas sensíveis do provedor.

**Aceite** — Sem sessão, as quatro rotas retornam 401 sem chamar provedores. URL não autorizada, redirecionamento para rede interna e corpo inválido são rejeitados. Com sessão e provedor simulado, chat em streaming e sem streaming, avaliação e teste de conexão funcionam. Excesso de uso retorna 429. Cobrir os casos com testes automatizados e mocks de rede.

## P0 — Retirar segredos de armazenamento exposto

**Evidência** — `supabase/schema.sql` contém `profiles.ai_api_key` em texto; `src/app/(dashboard)/settings/page.tsx` sincroniza a chave com `localStorage` e exporta `profile` e `aiConfig` no backup. A política RLS limita linhas, mas o navegador recebe a chave.

**Implementação**

- Escolher o modelo de credenciais por usuário. Preferir segredo criptografado no servidor com chave de criptografia fora do banco e acesso exclusivamente servidor. Manter apenas metadados não secretos no perfil acessível ao cliente.
- Criar migração aditiva para armazenamento protegido e rotas autenticadas para salvar, substituir e excluir chave. Restringir permissões e revisar RLS. Nunca retornar a chave completa após salvá-la. A interface deve mostrar apenas estado configurado.
- Migrar chaves existentes em operação controlada e verificar uso antes de remover a coluna antiga e os privilégios de leitura. Se houver exposição suspeita, orientar rotação com o titular. Não executar a migração automaticamente em produção.
- Remover gravação de segredos em `localStorage`, parâmetros do cliente e exportações. Remover cópias locais antigas quando o usuário atualizar o app. Tratar importações antigas com chave de forma explícita e segura.

**Aceite** — Inspeção das respostas, armazenamento do navegador e backup não revela chave. Usuário A não lê nem modifica credenciais de B. Configuração salva continua utilizável após recarregar. Testar migração com dados fictícios e plano de recuperação.

## P0 — Corrigir autenticação biométrica

**Evidência** — `src/lib/biometrics.ts` gera desafios no cliente, aceita qualquer assertion retornada e grava tokens Supabase no `localStorage`. O fluxo de login em `src/app/(auth)/login/page.tsx` restaura esses tokens.

**Implementação**

- Remover o fluxo que considera a presença de uma assertion como autenticação e a cópia de tokens em armazenamento próprio. Limpar as chaves legadas no navegador.
- Verificar a solução de passkeys suportada pela versão instalada do Supabase. Se ela não atender, implementar registro e autenticação WebAuthn com biblioteca mantida, desafio gerado no servidor, prazo curto, uso único, verificação de origem, RP ID, assinatura, credencial e verificação de usuário.
- Vincular credenciais à conta autenticada no registro. Criar sessão válida apenas após verificação no servidor. Se a integração segura ainda não estiver pronta, desabilitar o botão de biometria com aviso claro e manter login por senha/OAuth.

**Aceite** — Assertion inválida, desafio repetido ou expirado e credencial de outra conta não autenticam. Login normal continua funcionando. Testar em navegador compatível com autenticador e documentar limitações do ambiente de teste.

## P0 — Impedir cache de conteúdo privado

**Evidência** — `public/sw.js` pré-cacheia rotas autenticadas e armazena respostas GET de navegação. Na ativação apaga todos os caches com nome diferente do seu.

**Implementação**

- Restringir cache a arquivos públicos estáticos identificados por origem e caminho. Não armazenar HTML autenticado, respostas de API ou dados de sessão.
- Usar página offline pública para navegação sem rede. Versionar o cache e remover apenas caches pertencentes ao English Lab.
- Revisar `src/components/pwa/PwaRegister.tsx` para registrar mesmo quando o evento `load` já ocorreu e remover listeners no cleanup.

**Aceite** — Após login, logout e uso offline em dispositivo compartilhado, nenhum conteúdo privado é recuperável pelo Cache Storage. Assets públicos e página offline funcionam. Testar atualização de uma versão antiga do worker.

## P1 — Tornar o build reproduzível

**Evidência** — `src/app/layout.tsx` importa Plus Jakarta Sans, JetBrains Mono e Newsreader por `next/font/google`. O build local falhou por falta de acesso ao Google Fonts.

**Implementação**

- Usar arquivos de fontes locais com licença adequada via `next/font/local`, ou pilhas de fontes de sistema se os arquivos licenciados não estiverem disponíveis. Preservar as variáveis CSS usadas em `src/app/globals.css`.
- Confirmar que todos os pesos e estilos referenciados existem. Verificar renderização desktop e mobile.

**Aceite** — `npm run build` conclui sem acesso a serviços de fontes e `npm run start` serve a página inicial. Não adicionar fontes sem licença verificável.

## P1 — Corrigir lint e escopo de verificação

**Implementação**

- Ajustar `eslint.config.mjs` para ignorar `.kilo/**` e diretórios gerados pertinentes. Revisar `tsconfig.json`, cujo `include` amplo também pode incluir worktrees, e limitar a arquivos do projeto e tipos gerados do Next.
- Corrigir os erros de `react-hooks/set-state-in-effect`, `react-hooks/immutability` e `react/no-unescaped-entities` em `src`. Para estado derivado, calcular no render; para sincronização externa, usar callbacks ou subscriptions com cleanup. Remover imports e variáveis não usados.
- Não desabilitar regras globalmente para esconder erros. Verificar `ThemeToggle.tsx`, páginas de dashboard/settings e modais indicados pelo ESLint.

**Aceite** — `npm run lint` e `npx tsc --noEmit` terminam com código zero. Documentar avisos remanescentes justificados, se houver.

## P1 — Garantir persistência e restauração confiáveis

**Evidência** — `settings/page.tsx` ignora o campo `error` de algumas operações Supabase e mostra sucesso. O backup inclui perfil, preferências, configuração e vocabulário, mas a importação restaura apenas parte dos dados. A importação usa `phonetic_ipa`, coluna ausente em `supabase/schema.sql`.

**Implementação**

- Conferir todos os retornos `{ data, error }`, inclusive upserts, e mostrar sucesso apenas após persistência confirmada. Distinguir falha parcial de sucesso completo.
- Definir formato de backup versionado e sem segredos. Incluir campos de perfil, vocabulário com estado SRS, preferências e progresso que o produto promete restaurar. Validar tipos, limites e versão antes de gravar.
- Alinhar schema e código para fonética e demais campos. Criar migração aditiva quando necessário. Definir política explícita para duplicatas, com chave estável e conflito apropriado, preservando propriedade pelo usuário autenticado.
- Restaurar com operação transacional no servidor quando necessário ou reportar falhas parciais por item. Não confiar em `user_id` vindo do arquivo. Testar exportação e importação em conta de teste.

**Aceite** — Ciclo exportar/importar preserva campos documentados e não duplica itens. Arquivo inválido não altera dados. Erros de banco aparecem na interface. Nenhuma chave é exportada.

## P1 — Revisar autenticação e onboarding

- Inspecionar `src/app/(auth)/{login,signup}/page.tsx`, `src/lib/supabase/middleware.ts` e configuração de callbacks. Validar `next` para aceitar apenas caminhos internos seguros antes de navegar.
- Implementar e testar callback adequado ao fluxo Supabase usado para confirmação de e-mail e OAuth. Conferir URLs de redirecionamento autorizadas no ambiente de teste.
- Revisar `supabase/fix_trigger.sql` e `schema.sql`: falhas no trigger são silenciadas. Definir recuperação de perfil ausente e monitoramento sem expor dados. Garantir que o onboarding não dependa de perfil inexistente.

**Aceite** — Cadastro com e sem confirmação, login, logout, recuperação de perfil e acesso a rotas protegidas passam em ambiente de teste. Redirecionamentos externos via `next` são recusados.

## P2 — Qualidade dos fluxos pedagógicos

- Criar testes unitários para `src/lib/srs.ts`, desafios diários e limites de níveis. Incluir erros de data, repetição e atualização de facilidade.
- Validar em runtime o JSON de `src/app/api/ai/evaluate/route.ts`. Tratar resposta incompleta ou inválida do provedor com mensagem recuperável. Evitar alegar certificação oficial ou precisão fonética sem avaliação acústica adequada.
- Testar `/talk` com streaming interrompido, voz indisponível, permissão de microfone negada e alternância de áudio. Garantir encerramento de reconhecimento e síntese ao sair da página.
- Testar lição, vocabulário, teste de nível, progresso e recompensas com usuário de teste. Conferir persistência após recarga e evitar recompensas duplicadas.
- Revisar acessibilidade de modais, foco, navegação por teclado, contraste e zoom. Verificar layouts em telas pequenas e grandes.

## P2 — Automatizar e atualizar documentação

- Adicionar testes unitários e de integração adequados ao projeto. Usar provedores de IA simulados e banco local ou ambiente Supabase de teste. Não usar credenciais reais no CI.
- Atualizar `.github/workflows/ci.yml` para executar lint, TypeScript, testes e build. Fixar versão de Node compatível com as dependências e documentar instalação com `npm ci`.
- Atualizar `README.md`, `.env.example` e documentação de arquitetura para refletir o comportamento verificado. Registrar migrações e procedimento de recuperação. Revisar afirmações históricas de conclusão.

## Ordem de entrega e verificação final

1. Proteger APIs e limitar destinos, com testes de autenticação e validação.
2. Migrar credenciais e corrigir biometria. Planejar implantação coordenada com o banco.
3. Corrigir cache privado e atualização do service worker.
4. Resolver build, lint e erros de persistência. Validar migrações em banco de teste.
5. Revisar onboarding, fluxos pedagógicos e CI.

Executar `npm ci`, `npm run lint`, `npx tsc --noEmit`, testes adicionados e `npm run build`. Subir o build em ambiente de teste e verificar página inicial, cadastro, login, conversação, avaliação, vocabulário, progresso, configurações, backup e PWA. Registrar resultados e limitações reais. Se uma integração externa não puder ser testada, registrar a pendência com o motivo.

## Registro de execução

| Etapa | Estado | Evidência |
| --- | --- | --- |
| Auditoria local | Concluída | Leitura, lint, TypeScript e tentativa de build |
| Correções P0 | Implementadas e migração verificada | Duas credenciais criptografadas e nenhuma na fila antiga. Código enviado no commit `6289a65`. |
| Correções P1 | Implementadas e homologação informada | Migração verificada por leitura. Usuário confirmou os testes restantes, incluindo backup e restauração. |
| Melhorias P2 | Implementadas e publicadas | Testes locais e build aprovados. Estrutura da migração de recompensas verificada por leitura. Usuário confirmou a homologação. |
| Monitoramento P3 | Publicado | Commit `486b1eb` na Vercel. 20 testes, TypeScript, lint e build aprovados. Saúde e login HTTP 200; consulta de logs disponível, sem eventos personalizados no período verificado. |

### Atualização P2

Há testes automatizados para SRS, desafios, avaliação, streaming e reconhecimento simulado. A migração de recompensas está disponível no Supabase. O commit `a2a3244` foi publicado na Vercel com build aprovado. O usuário informou que concluiu os testes de conversa, lições e XP, backup, voz, PWA, celular e CI. A confirmação dos fluxos completos é um relato do usuário.

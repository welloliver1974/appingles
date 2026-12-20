# Implantação das correções P0

## Pré-requisitos

- Configure `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY` no servidor. A chave de serviço nunca deve usar prefixo `NEXT_PUBLIC_`.
- Gere uma chave de 32 bytes aleatórios em Base64 para `AI_CREDENTIALS_ENCRYPTION_KEY`. Por exemplo, execute `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"` em ambiente confiável. Guarde-a no gerenciador de segredos e mantenha uma cópia de recuperação protegida. Perder a chave impede a leitura das credenciais.
- Configure `APP_ORIGIN` com a origem pública exata, sem barra final. Em desenvolvimento use `http://localhost:3000`.
- Para provedores customizados ou Ollama, configure `AI_ALLOWED_BASE_URLS` com URLs completas confiáveis separadas por vírgula. Só autorize destinos sob seu controle. Use HTTPS para serviços remotos e não autorize endereços internos de infraestrutura. `localhost` se refere ao servidor Next.js.

## Ordem de implantação

1. Faça backup protegido do banco e teste a sequência em um projeto Supabase de teste. A migração SQL remove `profiles.ai_api_key` depois de copiar valores para uma tabela restrita temporária. Planeje uma janela de manutenção, pois a versão antiga do app usa essa coluna.
2. Configure os segredos do servidor. Aplique `supabase/migrations/202612180001_secure_ai.sql` no banco alvo com privilégios de migração. O script pressupõe as colunas de configuração presentes em `supabase/schema.sql`.
3. No ambiente confiável com as mesmas variáveis de servidor, execute `node scripts/migrate-ai-credentials.cjs`. O script criptografa os registros antigos, verifica a leitura e remove cada cópia temporária. Se houver conflito ou falha, preserve o registro antigo e revise a causa antes de repetir. Verifique que `ai_legacy_credentials` está vazia ao finalizar.
4. Implante esta versão do app e valide uma conta de teste. Em Configurações, teste o provedor e uma conversa. O endpoint de migração manual permite recuperar uma configuração antiga ainda pendente. Chaves que existiam apenas no navegador podem ser transferidas pelo aviso exibido ao abrir o app. Confirme a conta antes de transferir.
5. Confirme no navegador que não há chaves no `localStorage`, que o cache não contém páginas privadas e que a versão nova do service worker está ativa. Login por biometria foi desativado até existir uma integração WebAuthn verificada no servidor. Senha e Google permanecem disponíveis.

## Verificação e recuperação

- Execute `node --test scripts/test-p0.cjs` e `npx tsc --noEmit --incremental false`. Os testes locais usam serviços simulados.
- Teste chamadas sem sessão, isolamento entre duas contas, limite de uso, provedores habilitados, logout e navegação offline em ambiente de teste.
- Se precisar reverter, interrompa o tráfego da versão nova, preserve os segredos e restaure o banco a partir do backup protegido conforme o procedimento do ambiente. A versão antiga depende da coluna removida. Não faça reversão automática com perda de dados.
- Considere revogar e substituir chaves e sessões que possam ter sido expostas antes da correção. A rotação da chave de criptografia exige recriptografar os registros com planejamento prévio.

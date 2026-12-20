# English Lab

Aplicativo de estudo de inglês com conversação por IA, vocabulário, lições e revisão espaçada. Usa Next.js, React e Supabase.

## Instalação

Use Node.js 22 ou superior e npm. Na pasta do projeto, execute `npm ci`.

Configure `.env.local` com os valores do seu projeto Supabase. O modelo seguro está em `config/env.example`. Preserve seu `.env.local` caso já exista.

- `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_ANON_KEY` são usados pelo aplicativo.
- `SUPABASE_SERVICE_ROLE_KEY` e `AI_CREDENTIALS_ENCRYPTION_KEY` são exclusivos do servidor. A chave de criptografia deve conter 32 bytes codificados em Base64.
- `APP_ORIGIN` deve corresponder à origem pública do aplicativo.
- `AI_ALLOWED_BASE_URLS` permite configurar destinos adicionais de IA quando necessário.

Execute `npm run dev` e abra [localhost:3000](http://localhost:3000). Configure o provedor de IA em Configurações após entrar.

## Banco e implantação

Para um projeto Supabase novo, aplique `supabase/schema.sql` e as migrações em `supabase/migrations` em ordem. Para um banco existente, confira quais migrações já foram aplicadas e faça backup antes de executar as restantes. Consulte [segurança](SEGURANCA_P0_DEPLOY.md), [backup](BACKUP_P1_DEPLOY.md) e [recompensas](RECOMPENSAS_P2_DEPLOY.md).

As credenciais de IA são criptografadas no servidor. Guarde a chave de criptografia em um gerenciador de segredos para permitir recuperação. Nunca publique `.env.local`.

## Verificação

Execute `npm run lint`, `npx tsc --noEmit`, `npm test` e `npm run build`. O CI usa provedores simulados nos testes e não precisa de credenciais reais de IA.

## Limites

As avaliações de nível são estimativas pedagógicas baseadas na transcrição. O aplicativo não oferece certificação oficial nem mede precisão fonética a partir de texto. O reconhecimento e a síntese de voz dependem do navegador e das permissões do dispositivo. Login biométrico permanece desativado.

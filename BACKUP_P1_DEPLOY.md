# Backup e restauração — implantação P1

O código novo depende de `supabase/migrations/202612190001_backup_restore.sql`. A migração adiciona a coluna de fonética e uma função de restauração transacional com as permissões do usuário autenticado.

1. Faça backup protegido e aplique a migração primeiro em um projeto Supabase de teste. Ela ainda não foi executada pelo agente em nenhum banco.
2. Teste exportar e importar um JSON em uma conta de teste. Confira perfil, vocabulário, revisões, lições e preferências de voz. A importação atualiza palavras com o mesmo texto, sem diferenciar maiúsculas, e preserva os demais registros.
3. Verifique o isolamento entre duas contas. O arquivo importado não define o proprietário dos registros. A função usa `auth.uid()` e as políticas RLS existentes.
4. Depois da validação, aplique a migração no ambiente alvo antes de publicar o código. A restauração falha de forma transacional se houver erro no banco.
5. Para login Google e confirmação por e-mail, permita a URL `/auth/callback` da origem do app em Authentication → URL Configuration no Supabase. Configure a origem pública em `APP_ORIGIN`.

Execute `npm test`, `npm run lint`, `npx tsc --noEmit` e `npm run build` antes de publicar. Os testes locais não executam o SQL no Supabase.

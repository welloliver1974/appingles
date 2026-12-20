# English Lab — Ponto de retomada

## Estado em 18/12/2026

- P0 implementado localmente. APIs de IA autenticadas, limites de uso, destinos restritos e credenciais criptografadas no servidor.
- Biometria antiga desativada até existir integração WebAuthn verificada no servidor. Login por senha e Google mantidos.
- Service worker atualizado para evitar cache de páginas privadas.
- Migração no Supabase verificada por leitura. Duas configurações criptografadas, nenhuma na fila antiga e duas descriptografadas com sucesso na verificação local.
- Variáveis de servidor configuradas em `.env.local`. Os valores são secretos e não devem ser copiados para este documento.
- Sete testes de segurança simulados passaram e TypeScript passou.
- Erro de fontes do Next.js corrigido com fontes de sistema. Scripts `dev` e `build` usam Webpack. Build de produção com Webpack concluído com sucesso.

## Atualização da retomada

- P1 implementado localmente. Lint terminou sem erros, com avisos de código não utilizado. TypeScript, build Webpack e 10 testes passaram.
- Rotas públicas e redirecionamentos protegidos verificados no servidor local. APIs sem sessão retornaram 401.
- Login OAuth e confirmação por e-mail agora usam `/auth/callback`. O layout recupera perfis ausentes.
- Backup e restauração usam a migração `supabase/migrations/202612190001_backup_restore.sql`. Ela ainda precisa ser testada e aplicada no Supabase. Procedimento em `BACKUP_P1_DEPLOY.md`.

## Próxima sessão

1. Parar qualquer servidor antigo e executar `npm run dev`.
2. Testar login, Configurações → Testar Conexão e uma conversa real. Verificar avaliação e vocabulário com uma conta de teste.
3. Conferir PWA após atualização e logout. Validar que conteúdo privado não fica no cache.
4. Se for publicar, configurar os segredos no ambiente de hospedagem e seguir `SEGURANCA_P0_DEPLOY.md`. Conferir `APP_ORIGIN` para o domínio publicado.
5. Validar a migração P1 em banco de teste e os fluxos reais de login e restauração. Depois seguir o P2 em `PLANO_CORRECOES_EXECUTAVEL.md`.

As mudanças permanecem na árvore de trabalho do Git. Nenhum commit ou deploy foi feito nesta sessão.

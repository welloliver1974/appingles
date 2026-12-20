# Migração de recompensas P2

Antes de publicar o código P2, faça backup do banco e aplique `supabase/migrations/202612200001_learning_rewards.sql` no SQL Editor do Supabase. A migração cria o registro de resgates e a função `claim_learning_reward`.

Teste com uma conta de teste após aplicar a migração.

1. Conclua uma lição e recarregue a página. A conclusão deve permanecer e a repetição não deve conceder XP adicional.
2. Resgate o desafio diário duas vezes, inclusive em outra sessão. O saldo deve aumentar uma vez.
3. Faça o teste de nível novamente. O nível pode ser atualizado e o bônus de 100 XP é concedido uma vez por conta.
4. Confira a revisão de vocabulário após recarregar e o bônus de escrita, limitado a um por dia.

O histórico de resgates anterior à migração não é reconstruído. Lições já registradas em `user_lesson_progress` não recebem novo bônus. Para reverter uma publicação, restaure primeiro a versão anterior do aplicativo. Preserve a tabela e os registros de resgate até decidir sobre a recuperação do banco.

O backup atual ainda não inclui `learning_reward_claims`. Ao restaurar em outra conta, os bônus diários podem ser resgatados novamente naquele dia.

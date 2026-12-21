# Plano de estudos P4

O painel sugere atividades conforme o nível, a meta diária, as revisões pendentes, as lições concluídas e as notas da última avaliação de conversa. O aluno pode escolher o tempo disponível e atualizar as sugestões após praticar. A comparação entre as duas últimas notas aparece quando há histórico suficiente.

As notas são estimativas da avaliação por IA. O histórico guarda apenas nível, notas e data, sem transcrições. Os dados anteriores à migração não são reconstruídos. O backup inclui as novas avaliações e restaura itens com a mesma data sem duplicá-los.

## Publicação

1. Verifique se as migrações P0 a P2 estão aplicadas no Supabase.
2. A migração `supabase/migrations/202612210001_practice_assessments.sql` foi aplicada no projeto App Ingles. A tabela, RLS, duas políticas e a função de restauração foram verificadas por consulta.
3. O commit `88b62ea` foi publicado na Vercel. Finalize uma conversa com avaliação em uma conta de teste.
4. Volte ao painel e confira as notas, a recomendação, os links e a exportação e restauração do backup.

## Validação em produção

O painel autenticado, a mudança de duração, a abertura da lição e o formato da exportação foram conferidos. A conta usada não tinha avaliações ou revisões pendentes.

Uma verificação adicional no Supabase passou em transação revertida. Foram testados a inserção de notas com papel autenticado, o bloqueio de leitura e inserção de outro usuário e a restauração repetida sem duplicação. Nenhum registro do teste foi mantido. A chamada real ao provedor de IA e a recomendação visual com histórico preenchido seguem sem homologação autenticada.

Sem a migração, o painel informa que o histórico está indisponível e usa os demais dados. O backup exige a nova migração.

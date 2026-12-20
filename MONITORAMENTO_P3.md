# Monitoramento do English Lab

## Consultar eventos

No projeto `app-ingles` da Vercel, abra **Logs** e filtre por `english-lab`. Os eventos personalizados são emitidos em JSON com `kind`, `route`, `name`, `fingerprint` e `timestamp`. Use a impressão digital (`fingerprint`) para agrupar ocorrências semelhantes e a rota para localizar o fluxo afetado.

Os tipos incluem erros de requisição do servidor, falhas de IA e backup, erros do navegador e falhas capturadas pelas telas de erro. Os eventos do navegador exigem uma sessão autenticada. O código envia apenas metadados limitados e uma impressão digital da pilha, sem mensagens, pilhas completas, parâmetros de URL, credenciais ou dados de alunos. Logs gerados pelo próprio framework e por outros serviços seguem suas próprias configurações.

## Verificar disponibilidade

Faça uma requisição GET a `/api/health`. A resposta esperada é HTTP 200 com `{"status":"ok"}`. Esse teste verifica se a aplicação responde. Ele não verifica conexão com Supabase ou provedores de IA.

## Limites operacionais

- O limite de eventos do navegador é local a cada instância e pode variar entre instâncias da Vercel.
- Erros do navegador antes do login ou sem conexão podem não chegar ao servidor.
- A retenção dos logs depende do plano e das configurações da Vercel. A verificação automática de disponibilidade usa GitHub Actions. A exportação de logs ainda não está configurada.
- Se `APP_ORIGIN` estiver definido, ele deve corresponder à origem usada pelo navegador para enviar eventos.

## Verificação automática de disponibilidade

O workflow **Production health** no GitHub Actions consulta `/api/health` e `/login` a cada 30 minutos. Ele repete a verificação até três vezes antes de marcar a execução como falha. Também pode ser executado manualmente pela aba Actions.

O GitHub pode atrasar execuções agendadas e desativá-las após 60 dias sem atividade em repositórios públicos. As notificações de falha dependem das preferências da conta associada ao agendamento em [GitHub Notifications](https://github.com/settings/notifications). Verifique **Actions** e habilite e-mail para workflows com falha.

Essa verificação cobre disponibilidade HTTP e o formato da resposta de saúde. Falhas de IA ou eventos registrados apenas nos logs exigem acompanhamento dos logs ou um serviço de alertas adicional. Alertas nativos de anomalia da Vercel exigem Pro ou Enterprise com Observability Plus.

## Verificação local

Execute `npm test`, `npx tsc --noEmit`, `npm run lint -- --quiet` e `npm run build`. Os testes de ingestão simulam a autenticação e não enviam eventos à Vercel.

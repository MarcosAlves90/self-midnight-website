# Exclusão da própria conta (#43)

O pedido começa em **Configurações da conta**. O titular digita
**EXCLUIR** e confirma a identidade com senha ou Google vinculado. A senha
vai somente para o SDK de autenticação. O backend recebe um ID token
com revogação verificada e autenticação de até cinco minutos.
Não aceita UID, referências ou etapas do cliente.

O aceite cria uma trava e um pedido durável em uma transação. O recibo
privado distingue processamento de conclusão e pode ser consultado sem
entrar na conta. Reenvios cooperam com o mesmo pedido; uma falha parcial
não é informada como exclusão concluída.

## Removido, preservado e bloqueado

- Remove o acesso e, por último, o registro do Auth. Apaga o documento
  privado com todas as suas subcoleções, incluindo fichas e anotações, e
  só remove imagens com titularidade registrada pelo servidor.
- Desvincula o membro e seus convites da campanha sem reabrir credenciais
  consumidas. Mantém os números do histórico de concessões de pontos,
  retirando os identificadores dessa conta e o texto livre do registro
  afetado. As demais fichas continuam intocadas.
- Conta privilegiada e o último mestre ficam bloqueados. Imagens legadas
  sem titularidade verificável, uploads em andamento, histórico ainda não
  suportado, dados contraditórios ou inventários truncados exigem revisão.
  Nesses casos o pedido não começa e nada é removido.
- Dados de provedores externos sem controle do MidNight e cópias
  exportadas não fazem parte do pedido. Dados históricos assinados não
  são reescritos sem um caminho comprovado de anonimização.
- O recibo final não guarda UID ou inventário. A trava restante serve
  apenas para que tokens antigos não recriem dados; o worker limpa
  travas vencidas e recibos expirados.

Uma imagem com propriedade registrada não é apagada quando o inventário
encontra a mesma imagem em dados compartilhados. A verificação ocorre
antes da aceitação e novamente ao conferir as referências compartilhadas
no worker. Nesses casos, a referência precisa de análise antes de apagar a mídia.

## Operar a fila

O fluxo de execução **fica desligado por padrão**. As Rules atualizadas
e o worker autenticado precisam estar operacionais antes de qualquer
ativação. A variável `MIDNIGHT_ACCOUNT_ERASURE_ENABLED` habilita a
experiência, e `MIDNIGHT_ACCOUNT_ERASURE_WORKER_SECRET` deve ser um
segredo exclusivo do servidor (pelo menos 32 bytes). Um agendador
administrado chama `POST /api/internal/account-erasure-worker` periodicamente
com `Authorization: Bearer <segredo>`, sem corpo nem query. Esse endpoint
não aceita UID ou lista arbitrária de pedidos. Não habilite o fluxo antes
de comprovar que o agendador consegue retomar falhas e limpar a fila.
Execute o worker pelo menos a cada cinco minutos. O site só aceita
pedidos quando o worker registrou uma verificação nos últimos quinze
minutos; o primeiro ciclo permite a abertura do fluxo.

Caso uma nova referência surja no intervalo ou um provedor fique
indisponível, o worker usa as etapas já concluídas para tentar novamente.
Não acione a exclusão administrativa como atalho para um pedido parado; a
etapa que falhou deve ser identificada com informação e acesso mínimos.

## Testes

Use dados fictícios. Os testes do serviço simulam o Firestore, o Auth
e o armazenamento externo, sem enviar efeitos destrutivos a provedores
ou contas reais. O teste visual usa respostas sintéticas da API e não
envia pedido de exclusão.


### Pausar novos pedidos e reconciliar mídia

Desativar `MIDNIGHT_ACCOUNT_ERASURE_ENABLED` pausa somente novos pedidos.
Mantenha o agendador e `MIDNIGHT_ACCOUNT_ERASURE_WORKER_SECRET` ativos para
drenar pedidos já aceitos e consultar recibos. Tanto os bloqueios de escrita
do Admin SDK quanto os das regras de cliente continuam sendo aplicados a
partir dos registros persistidos, mesmo com a chave desativada.

O worker também reconcilia uploads abandonados. Antes de ativar esse fluxo,
publique o índice Firestore de `privateAccountMedia` em `state, updatedAt`.
O upload normal usa apenas imagens pequenas processadas sincronamente e tem
timeout de 20 segundos no cliente do provedor. Uma reserva incompleta aguarda
duas horas antes da primeira tentativa de limpeza. O worker reserva primeiro
a reconciliação em transação, impedindo uma confirmação de upload atrasada.
Ele usa somente o identificador emitido pelo servidor e registrado no
inventário de propriedade. O registro só é removido depois que o Cloudinary
confirma exclusão ou ausência. Um erro transitório preserva a reserva e permite
tentar novamente; a indisponibilidade da reconciliação não pausa trabalhos de
exclusão aceitos. A resposta interna informa se a reconciliação esteve
indisponível, sem expor IDs ou dados de conta.

Se o provedor devolver um identificador diferente, preserve a reserva em
`upload-identity-unverified` para análise operacional de propriedade. Não
apague o identificador estranho com base nessa resposta. O pedido de
exclusão continua bloqueado nesse estado enquanto não houver evidência
confiável de que o arquivo desconhecido não existe ou foi resolvido.


### Registros privados do encontro

Avaliações, projetos de invenção e oportunidades de informação são registros privados do servidor. Quando um registro referencia a conta como titular, alvo (quando aplicável) ou mestre, o inventário inclui seu caminho validado. O worker revalida os vínculos e remove apenas esses registros sob o bloqueio da exclusão, antes de excluir a autenticação. Referências no arquivo compartilhado do encontro continuam sujeitas às regras de inventário e anonimização gerais: excluir um registro privado não edita história compartilhada nem restaura gasto de cena.

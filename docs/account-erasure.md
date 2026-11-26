# Exclusão da própria conta (#43)

A tela de configurações **verifica a identidade**; ainda não executa nem
agenda exclusão. Foi removida a mensagem simulada dizendo que a conta havia
sido excluída. O fluxo chama reautenticação por senha ou pelo Google, se
vinculado à conta atual. A senha é usada somente pelo SDK do Firebase Auth.
O servidor recebe somente o token renovado, verifica revogação e
`auth_time` de até cinco minutos, usa somente o UID decodificado e não aceita
corpo, query string ou um UID do cliente. Consulta sinais conhecidos de
privilégio na conta e na campanha e retorna só um estado, sem expor
identificadores, perfis ou mensagens de erro do SDK. Nenhum pedido é criado.
A consulta limitada é um diagnóstico, não prova que a conta pode ser apagada.

## Política do fluxo final

- Confirmar intenção, reautenticar e vincular a operação à própria conta.
- Remover conta e fichas privadas; o histórico compartilhado permanece
  sem informação que identifique o usuário.
- Bloquear contas privilegiadas ou o último mestre enquanto a responsabilidade
  não puder ser transferida com segurança.
- Nunca testar a execução em contas ou dados reais.

## O que impede a ativação da exclusão

1. A rota administrativa atual apaga primeiro o login. Não a chamar nem
   compartilhar esse caminho como autoatendimento. Fazer a análise e a
   aceitação durável antes de qualquer operação irreversível. Um futuro
   executor precisa de estado privado recuperável e dos checkpoints da
   operação, sem reportar conclusão parcial como exclusão.
2. Antes da aceitação, aplicar a trava ao mesmo tempo que a decisão de
   elegibilidade. Cobrir tanto escritas diretas nas Rules como APIs de
   fichas, convites, papéis, compras, veículos, bases e encontros; uma trava
   apenas no botão não impede novos vínculos ou recriação de fichas.
   Transferência de titularidade/último mestre ainda não tem contrato seguro.
3. Auditar histórico de campanha, concessões, compras, veículos, transmissões
   e encontros; apagar/reprojetar os identificadores e conteúdo identificável
   autorizado sem apagar o histórico compartilhado. Arquivos de encontro
   assinados exigem reemissão, não substituição textual de campos. UID,
   identificadores vinculáveis e referências a fichas removidas não devem
   permanecer em uma versão compartilhada dita anônima.
4. A aplicação não associa com segurança identificadores de mídia externos
   ao dono. Não apagar arquivos por URLs nem usar a rota de upload para
   inferir propriedade. Uma manifestação de propriedade verificável e o
   tratamento explícito de arquivos antigos são pré-condições.
5. Somente depois de aceitar uma solicitação durável, restringir escritas e
   revogar acesso de forma recuperável; processar as etapas com retries
   idempotentes, apagar a autenticação por último e liberar apenas um
   recibo privado mínimo. O fluxo final não deve anunciar apagamento de
   exportações locais nem fazer promessa sobre recursos externos não verificados.

Os testes atuais usam exclusivamente dublês do cliente, do Firebase Admin e
do banco. Não há rota destrutiva, worker ativo ou ação de deleção nesta entrega.

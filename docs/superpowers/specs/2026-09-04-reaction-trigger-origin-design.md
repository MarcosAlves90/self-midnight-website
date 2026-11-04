# Especificação: origem técnica da ocorrência de reação

## Problema

O ledger identifica o participante que pode reagir, mas perde quem originou o
evento. Isso impede distinguir, por exemplo, contatos ou ataques de fontes
específicas e torna o payload insuficiente para auditoria futura.

## Evidência normativa primária

- PDF em inglês fornecido pelo usuário, _Mutants & Masterminds Deluxe Hero's
  Handbook_, Cap. 6, p. 195: a Reaction Damage de Doctor Shock ocorre quando
  outra entidade toca o personagem, evidenciando uma relação entre quem toca e
  quem reage.
- A página não define o schema técnico de eventos. `sourceParticipantId` é,
  portanto, uma projeção de domínio da plataforma, não uma nova regra de jogo.

## Contrato

- `EncounterReactionTrigger.sourceParticipantId` é opcional para preservar
  triggers existentes, mas, quando presente, deve ser um participante válido e
  não vazio.
- Produtores automáticos de ataque, dano e contato preenchem a origem com o
  participante que iniciou a ação/contato.
- O reducer preserva a origem no ledger e o preflight exige igualdade quando o
  request da reação informa a origem.
- Um request legado sem origem continua compatível como wildcard; ele não pode
  afirmar uma origem específica.
- O estado de entrada continua imutável e nenhuma ação adicional é consumida.

## Compatibilidade e limites

- Triggers antigos sem `sourceParticipantId` continuam carregáveis e utilizáveis;
  não há migração destrutiva nem default inventado.
- A origem ainda é somente um participante; efeito, instrumento, distância,
  alvo secundário, momento, autorização e narrativa não fazem parte desta
  fatia.
- Não há matching semântico, prioridade, interrupção, janela, expiração,
  histórico, persistência ou UI.

## Critério de aceite

Ataques, dano e contato retornam ocorrências com origem e alvo corretos; o
ledger rejeita origem inexistente e uma reação com origem divergente falha antes
do roller. Requests legados sem origem permanecem compatíveis.

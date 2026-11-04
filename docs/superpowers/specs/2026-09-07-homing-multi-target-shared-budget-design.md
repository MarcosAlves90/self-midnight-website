# Especificação: orçamento compartilhado de Homing multi-alvo

## Objetivo

Fazer o scheduler persistente respeitar a regra de Homing de uma única
checagem por rodada para cada request multi-alvo, mesmo quando há uma entry de
fila por alvo.

## Evidência normativa

O PDF inglês, Cap. 6, p. 193, concede novas checagens a Homing, mas afirma que
o efeito ainda realiza somente uma checagem por rodada. A p. 195 mantém a
independência das checagens iniciais de Multiattack por alvo. O motor deve
preservar ambas: a seleção inicial continua independente; os retries da mesma
request Homing compartilham o orçamento temporal.

## Contrato

- Entries com a mesma request Homing, ator, poder, efeito, conjunto de alvos e
  `nextTurnKey` formam um grupo de retry.
- Um grupo consome no máximo uma entry por `turnKey`.
- A entry processada é a primeira na ordem persistida, tornando a escolha
  determinística sem inventar seleção automática de alvo.
- Após o resultado, todos os alvos ainda presentes em `result.homing` são
  re-enfileirados para a próxima chave com a mesma request atualizada e o
  mesmo `attemptsRemaining` compartilhado.
- Se o budget acabar ou não houver alvo pendente, nenhum retry é criado.
- Requests de poderes/efeitos distintos não compartilham orçamento.
- Options legadas e o envelope versionado usam a mesma política.

## Invariantes

- Uma tentativa decrementa o budget exatamente uma vez.
- Um hit remove somente o alvo acertado; um miss conserva os alvos pendentes.
- Nenhuma entrada recebida é mutada.
- Os executores especializados continuam responsáveis por resistência,
  consequências, estágios, rank, ledger e lock já observado.
- A fila continua serializável e compatível com schedules antigos que não
  tinham um identificador de grupo explícito.

## Fora de escopo

- Inferir ocultação, sentidos, Countered ou troca de alvo.
- Escolher alvo por estratégia de jogo.
- Unificar armazenamento especializado dentro de `EncounterState`.
- Alterar a resolução inicial independente de Multiattack.

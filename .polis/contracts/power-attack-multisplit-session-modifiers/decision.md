# Decisão POLIS — modifiers de sessão em Dano Multiattack/Split

## Autoridade canônica

Fonte primária: *Mutants & Masterminds Deluxe Hero’s Handbook* (2013), pp. 139, 195–196 e 250. Power Attack troca até −2 de bônus de ataque por +2 no bônus do efeito; a vantagem permite até −5/+5. O ataque não pode ser reduzido abaixo de +0, e o bônus do efeito não pode ultrapassar o dobro do rank-base.

Multiattack contra vários alvos faz uma jogada por alvo, aplica a penalidade igual ao total de alvos em cada check e mantém misses independentes. Split compartilha uma jogada de ataque, comparada com as defesas dos alvos, e divide o rank total em parcelas positivas.

## Evidência do comportamento

O caminho de Dano direto já deriva os modificadores de ataque da ficha e da SessionState, incluindo o rank de LUT/DES projetado após Weaken, condições e Aid aplicável. Os wrappers de Dano Multiattack/Split montavam o limite de Power Attack com o valor-base da ficha e Accurate, enquanto os executores genéricos de ataque eram chamados sem SessionState. Assim, esses ataques omitiam modifiers ativos e o limite de N podia ser validado com bônus maior que aquele do check direto.

## Decisões de composição Midnight

### Multiattack Damage

- Um único N vale para a ação toda e é aplicado a cada check por alvo.
- Cada check usa seus modifiers de sessão e Aid aplicável; Aid com consumo `next-applicable-check` é consumido na primeira checagem compatível, respeitando a ordem de alvos.
- O cap de N usa o menor bônus disponível entre os checks selecionados, antes da penalidade independente por quantidade de alvos. Essa política é produto Midnight para um N compartilhado, não uma afirmação de que o livro define esse algoritmo composto.
- A penalidade canônica de Multiattack por quantidade de alvos continua separada de −N e se soma a cada check.
- Cada acerto mantém o rank efetivo R+N do efeito Damage; o bônus não é multiplicado nem repartido pelo número de alvos.

### Split Damage

- A jogada compartilhada usa os modifiers de ataque da SessionState e Aid do primeiro alvo na ordem enviada. A mesma resolução/modifier set é usada em todas as comparações contra defesa, preservando o único check do Split.
- O cap de N é calculado para esse check compartilhado; não se toma um mínimo entre checks por alvo, pois Split não faz um check separado para cada alvo.
- Mantém-se a composição já adotada pelo Midnight: calcular R+N uma vez, então dividir esse total em parcelas positivas cuja soma é exatamente R+N. Não adicionar N a cada parcela.
- A escolha do contexto do primeiro alvo e a ordem combinada com Power Attack são decisões de produto; as páginas citadas definem os mecanismos separadamente e não estabelecem uma ruling composta.

## Invariantes e limites

- A habilidade enfraquecida usa a política já escolhida: floor do rank restante a partir dos PP agregados; o ledger de PP não é alterado nem convertido.
- Derivar fichas, vantagens, estado de sessão, Aid, alvos e postura ativa somente do estado carregado no servidor. O cliente continua enviando somente N e as escolhas de alvo/alocação já suportadas.
- Validar N contra 2/5, rank-base R e bônus disponível do check correspondente antes de rolar, consumir ação/postura, remover Aid, alterar SessionState ou persistir.
- A postura existente permanece turn-scoped e imutável até o turno seguinte; uma postura ativa que deixe de caber no check atual é rejeitada sem mutação.
- Não alterar formatos de request, persistência, Firestore ou schemas; nenhuma migração.
- Escopo restrito a Dano padrão/instantâneo já suportado em Multiattack multi-target e Split. Multiattack/Split de Weaken, Aflição, Área, Homing, outras combinações e geometria não fazem parte desta decisão.

## Fontes e relações

- Handbook, Power Attack advantage e maneuver: impresso pp. 139 e 250.
- Handbook, Multiattack multiple targets: impresso p. 195.
- Handbook, Split: impresso p. 196 (página física 197 do PDF).
- Implementação/precedentes e limites rastreados no registro `records/power-attack-maneuver-runtime.md`, nos contratos POLIS anteriores de Multiattack e Split e no relatório externo desta auditoria.

## Histórico de validação

Esta decisão foi registrada após o baseline e a captura RED, antes da implementação de produção. Evidências de gates, pacote e commit devem ser acrescentadas somente após POLIS concluir e verificar a entrega.

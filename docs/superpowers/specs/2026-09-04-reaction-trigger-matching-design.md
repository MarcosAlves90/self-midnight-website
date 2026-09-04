# Especificação: matching mínimo do gatilho de reação

## Problema

O evento de reação já transporta um `kind`, mas qualquer poder pode receber
qualquer kind. O PDF exige que a reação seja vinculada a uma circunstância
específica; sem essa comparação, o executor não consegue impedir uma reação
fora da circunstância configurada.

## Evidência normativa primária

- PDF em inglês fornecido pelo usuário, Cap. 6, p. 195: o modificador Reaction
  exige especificar a circunstância que ativa o efeito, com exemplos como ser
  tocado/atacado ou outro poder ser ativado na presença do usuário.
- A decisão de a circunstância ser adequada pertence ao mestre; o domínio deve
  comparar os dados estruturados disponíveis, sem tentar interpretar texto.

## Contrato

- `ReactionTriggerDefinition` em `EffectOptions` contém `kind` e `description`,
  ambos não vazios.
- `getPowerEffectProfile` projeta essa definição somente quando configurada,
  sem adicionar propriedades `undefined` a perfis antigos.
- Um `PowerAttackRule` ou `PowerSavingThrowRule` com `actionType: "reaction"`
  exige que o efeito projetado seja reativo, tenha definição configurada e
  receba `reactionTrigger.kind` igual à definição.
- Mismatch ou configuração ausente falha antes do roller e não expõe estados.
- A comparação é exata e case-sensitive; o domínio não avalia descrições nem
  inventa um catálogo fechado de tipos.

## Fora de escopo

- Descobrir o evento no fluxo de combate.
- Normalizar sinonímia, interpretar linguagem natural ou autorizar a decisão do
  mestre.
- Prioridade, fila, interrupções, limite por evento, histórico, UI e migração
  automática de poderes antigos.

## Critério de aceite

Um poder reativo configurado só executa quando o `kind` do trigger observado
corresponde exatamente ao `kind` declarado no efeito; powers antigos sem esse
campo continuam carregáveis, mas não podem ser executados como reação até que
sejam configurados.

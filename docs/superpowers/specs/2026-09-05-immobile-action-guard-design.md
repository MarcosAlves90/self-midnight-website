# Especificação — Bloqueio de ação de movimento para Imóvel/Paralisado

## Objetivo

Fazer o guard central de ações respeitar a consequência já projetada pelo
estado de sessão para personagens `Immobile`/`Paralyzed`: uma ação explícita
de movimento não pode ser consumida enquanto o participante estiver imobilizado.

## Fonte normativa

O PDF primário em inglês, Capítulo 1, pp. 17–19, define que:

- `Immobile` não possui deslocamento e não pode se mover do lugar ocupado,
  embora ainda possa realizar ações não proibidas por outra condição.
- `Paralyzed` inclui `Defenseless` e `Immobile`, além de estar fisicamente
  atordoado; o personagem permanece consciente e pode realizar ações puramente
  mentais que não envolvam movimento físico.

Esta fatia implementa somente a parte que o contrato atual consegue observar
sem inferência: `actionType: "move"` representa a ação de movimento. A
distinção semântica entre ações físicas e mentais ainda não existe no request
de poderes/combate e fica explicitamente fora do escopo.

## Evidência no código atual

- `IMMOBILE_CONDITION_IDS` já reconhece `imovel`, `immobile`, `paralisado` e
  `paralyzed`.
- `getSessionMovementRestriction` já projeta esses IDs para `"immobile"`, com
  escopo por participante.
- `assertEncounterActionAllowed` só consulta `getSessionActionRestriction`;
  portanto um participante apenas imobilizado ainda consegue consumir uma
  ação `move`.
- `EncounterActionType` já possui a categoria explícita `"move"`, o que evita
  classificar ataques, poderes ou ações mentais por suposição.

## Decisões de design

1. Reusar `getSessionMovementRestriction`; não duplicar aliases nem criar um
   segundo catálogo de condições.
2. Bloquear somente `actionType === "move"` quando a projeção for
   `"immobile"`.
3. Preservar a precedência existente: `stunned` e `dazed` continuam produzindo
   seus erros próprios antes da guarda de imobilidade.
4. Permitir `standard`, `full`, `free` e `reaction` para um participante que
   esteja somente imobilizado; a semântica física/mental desses tipos ainda não
   é conhecida pelo domínio.
5. A validação continua pura: nenhuma condição derivada ou evento extra é
   gravado, e uma rejeição não altera o encontro.

## Invariantes

- Ações de movimento não são consumidas para participantes imobilizados.
- Ações não-movement não são bloqueadas por esta fatia.
- `Paralyzed` herda o bloqueio de movimento por meio do catálogo existente.
- Participantes e estados de encontro não relacionados permanecem isolados.
- O guard continua sendo executado antes de roller, evento ou consumo de slot.

## Critérios de aceitação

- Cada alias de `Immobile` e `Paralyzed` rejeita `move` com mensagem estável.
- Um participante apenas imobilizado ainda pode consumir cada ação não-movement
  válida, incluindo `reaction` com trigger registrado.
- `Stunned` continua vencendo quando coexistem `Stunned` e `Immobile`.
- Os testes preservam o estado do encontro quando a ação é rejeitada.
- A suíte, typecheck, lint, build, Prettier e diff check passam.

## Limites e próximos gaps

Esta fatia não adiciona origem automática de `Paralyzed`, rolagens, sentidos,
geometria, movimento numérico, persistência, replay ou UI. Também não inventa
um classificador de ação física/mental; essa extensão exige um contrato de
ação explícito nos executores e uma nova investigação do domínio.

## Referências

- [[_Pesquisa - Session Movement Condition Runtime]]
- [[_Pesquisa - Surprised Condition Runtime]]
- [[_Pesquisa - Incapacitated Condition Runtime]]
- [[04 Gaps - Combate, Condições e Recursos De Sessão]]
- [[02 Mapa De Cobertura Atual]]
- [[10 Backlog Priorizado - Plataforma M&M]]

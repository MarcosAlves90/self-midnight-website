# Design: comando de Construct integrado ao turno

## Problema

O PDF define que o dono pode dar ordens ao Construct, que comandar é uma ação
de movimento e que a última ordem permanece até outra ser dada. O motor já
possui perfil, registro de sessão e orçamento de ações, mas o comando ainda não
atravessa esses três limites: não confirma o registro do Construct, não exige o
owner do controle e não consome a ação de movimento do turno.

## Fonte normativa

O PDF inglês _Mutants & Masterminds Deluxe Hero's Handbook_, Cap. 7, p. 232,
define comando verbal/entendível, ação de movimento, obediência, diferença
entre Construct não inteligente e inteligente e persistência da última ordem.
Owner, identidade de caller e formato do texto são boundaries do produto.

## Decisão

Adicionar `construct-command` no boundary de `encounter-session-state` com:

- `registerConstructControl`, que associa `constructId`, `ownerId` e o modo
  derivado do perfil;
- `issueConstructOrder`, que valida o perfil já registrado em `SessionState`,
  exige `actorId === ownerId`, verifica a presença do Construct no encontro e
  aplica um evento `spend-action` de movimento ao owner ativo;
- a operação devolve a última ordem atualizada e o evento de gasto para que a
  boundary de persistência/journal possa registrá-lo.

Uma ordem registra `issuedBy`, texto, `actionCost: "move"` e interpretação
`literal` para `automaton` ou `interpretive` para `immobile-intellect`. O
controle recebido e a ordem devolvida são cópias defensivas; a operação não
executa efeitos da ordem.

## Fora de escopo

- Firebase, claims, papéis de usuário, GM override ou autenticação;
- distância, alcance ou movimento real;
- parser de linguagem natural ou catálogo de ordens;
- resolver “attack/guard/follow”, autonomia, Summon, dano ou reparo;
- persistência remota, claims, sincronização ou tela de encontro;
- transportar o ledger para uma ficha persistida.

## Invariantes

1. Controle duplicado com mesmo owner/mode é idempotente.
2. O owner não pode mudar sem recriar o controle em uma boundary futura.
3. Caller que não seja owner não emite nova ordem.
4. Ordem vazia não é registrada.
5. O comando só usa o controle quando o Construct está registrado no encontro e
   as habilidades ausentes da sessão correspondem ao modo do controle.
6. O comando gasta exatamente uma ação de movimento do owner ativo; falhas não
   alteram encontro, controle nem ordem anterior.
7. Estado e ordens retornados não compartilham referências mutáveis com input.

## Validação

- RED: módulo inexistente e cenários de registro/comando/turno.
- GREEN: automaton literal, intelecto interpretativo, owner, última ordem,
  registro de sessão/encontro, consumo de movimento, idempotência, rejeições e
  imutabilidade.
- Regressão: constructs, session-state e suíte completa.

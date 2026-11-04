# Split + Homing + Damage Design

> Fonte normativa: PDF em inglês de Mutants & Masterminds Deluxe Hero's Handbook.

## Pergunta

Como permitir que misses de um efeito `Damage` com `Split` e `Homing` sejam
retestados no turno seguinte sem restaurar o rank integral do poder?

## Evidência primária

- Cap. 6, p. 156: Damage é um ataque que exige Toughness contra `rank + 15`
  e aplica as consequências graduais de dano.
- Cap. 6, p. 193: Homing dá novas oportunidades em ação livre, uma checagem
  por rodada; o lock se perde por ocultação, Countered ou outro alvo.
- Cap. 6, p. 196: Split divide o rank entre alvos, faz uma checagem contra
  cada alvo e resolve o efeito no rank reduzido de cada parcela.

A combinação agregada é contrato do motor; o livro descreve os extras
separadamente.

## Evidência no código antes da fatia

- `executePowerSplitWithDamageResistance` já calcula a resistência com
  `attack.rank`, mas rejeita qualquer composição com `teleguiado`.
- `executePowerAttackWithDamageResistance` já suporta Homing unitário, porém
  resolve a resistência pelo rank integral do perfil.
- `executeHomingMultiTargetPowerAttackWithDamageResistance` já implementa a
  fila multi-alvo, retry livre, remoção no hit e retenção no miss.

## Decisão arquitetural

Reutilizar a fila multi-alvo existente e adicionar ao request unitário um
campo opcional `damageRank` como rank efetivo da parcela:

1. o wrapper de Split mantém uma ação inicial e converte somente misses em
   requests da fila existente;
2. cada request carrega `damageRank = attack.rank`;
3. o executor unitário valida o rank e usa-o para Impervious, resistência,
   CD e Secondary Damage;
4. o retry transforma apenas a ação em `free`; o acerto remove a parcela e
   o miss mantém a parcela e consome uma tentativa.

Nenhum scheduler global, persistência/replay, autorização, UI, troca de alvo
ou semântica nova de lock entra nesta fatia.

## Invariantes

- `damageRank` é inteiro não negativo e não excede o rank do poder.
- Split continua exigindo pelo menos dois alvos e a soma das parcelas igual ao
  rank do efeito.
- A fila preserva `targetDefense`, modifiers, personagem, contexto e
  `damageRank` de cada alvo.
- A resistência usa `damageRank + 15`; Critical e Penetrating continuam
  aplicados pelas funções existentes.
- O request e a sessão de entrada permanecem imutáveis.

## Verificação TDD

- RED: testes de Split + Homing + Damage devem falhar enquanto a rejeição
  estiver presente; teste unitário deve falhar antes da validação de
  `damageRank`/CD reduzida.
- GREEN: fila com ranks [2, 3], retry hit em ação livre com CD 17, retry miss
  mantendo a parcela e regressão do Homing unitário existente.
- Gates: foco, regressão, typecheck, lint, Prettier, build e diff check.

## Fora de escopo

Scheduler externo, storage/replay, autorização, UI, sentidos/ocultação
observáveis, Countered persistido e generalização de todas as composições.

# Design: Homing Weaken com Absent Ability por alvo

## Contexto

O executor de `Weaken` single-target e os boundaries de `Multiattack`/`Split`
já conseguem distinguir um hit normal de um hit contra uma ficha que não
possui a resistência exigida. A fila de Homing multi-alvo já transporta o
`PowerAttackWithWeakenRequest` de cada alvo, incluindo o snapshot opcional de
`targetCharacter`, mas a retentativa ainda usa apenas
`executePowerAttackWithWeaken`.

Isso faz a primeira tentativa e a retentativa terem contratos diferentes: a
primeira pode reconhecer `Absent Ability`, enquanto o retry pode rolar um
salvamento que a ficha não pode fazer.

## Fonte normativa

- PDF inglês, Cap. 3, p. 109: uma criatura sem uma habilidade falha
  automaticamente em qualquer check que a exija.
- PDF inglês, Cap. 6, p. 186: Weaken usa Fortitude por padrão e pode usar
  Will com `Alternate Resistance`.
- PDF inglês, Cap. 6, p. 193: Homing dá uma tentativa adicional no início do
  próximo turno, como ação livre; cada rank dá uma tentativa, mas há no máximo
  uma checagem por rodada. Concealment que faz a tentativa errar quebra o lock,
  assim como atingir outro alvo.
- A regra de Multiattack/Split já documentada em Cap. 6, pp. 195-196 explica
  por que cada entrada pendente continua independente e por que o Split carrega
  o rank da parcela.

## Decisão

Adicionar `executeHomingMultiTargetPowerAttackWithWeakenOutcome` como boundary
paralelo, sem substituir `executeHomingMultiTargetPowerAttackWithWeaken`.

O boundary deve:

1. reutilizar a mesma preparação de retry, validação de lock e cálculo da
   próxima fila do executor legado;
2. delegar o ataque a `executePowerAttackWithWeakenOutcome`, preservando
   `effectRank` da entrada Homing;
3. retornar `automatic-failure` quando a tentativa acerta uma ficha com
   Fortitude/Will ausente, sem rolar resistência, aplicar perda/trait ou
   produzir schedules de efeitos normais;
4. remover apenas o alvo cujo ataque acertou — inclusive o hit automático por
   Absent Ability — e manter misses na fila enquanto houver tentativas;
5. manter `targetCharacter` no clone da fila, com validação de shape, sem
   fabricar snapshot quando o caller não o forneceu;
6. preservar o contrato e o comportamento dos callers legados.

## Fora do escopo

- scheduler persistente, replay e eventos de encontro;
- lock break remoto, claims, roles e autorização de caller;
- UI/adapters que obtenham a ficha do alvo;
- manutenção de `Secondary`, `Progressive` ou `Concentration` após o retry;
- Damage/Toughness ou inferência de novos efeitos para a falha automática.

## Invariantes

- nenhum retry é executado antes de validar turno, ator, alvo pendente e lock;
- no máximo uma tentativa é consumida por chamada;
- o estado da sessão só muda quando o resolver de Weaken o produzir;
- automatic failure não inventa grau numérico nem perda de pontos;
- a fila de alvos restantes é derivada somente do resultado do ataque e do
  orçamento de Homing existente.

## Critérios de aceitação

- retry com ficha elegível retorna `resolved`, mantém resistência/perda e
  remove o alvo atingido;
- retry com Fortitude/Will ausente retorna `automatic-failure`, não rola o
  salvamento, não cria trait/perda e remove apenas aquele alvo da fila;
- retry que erra mantém o alvo e consome uma tentativa;
- outra entrada pendente permanece intacta quando uma entrada falha
  automaticamente;
- requests criados sem `targetCharacter` continuam usando o caminho legado;
- o barrel público exporta o novo executor e os tipos discriminados.

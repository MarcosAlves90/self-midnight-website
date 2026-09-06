# Homing + Multiattack + Weaken

## Objetivo

Permitir que o wrapper de `Multiattack + Enfraquecer` publique e consuma
retries de `Homing` sem perder a resistência nem a perda de traço do
Enfraquecer. Esta fatia cobre somente Multiattack; Split exige preservar um
rank efetivo por parcela e será tratado em uma fatia própria.

## Autoridade normativa

- PDF inglês de Mutants & Masterminds Deluxe Hero's Handbook, Cap. 6, p. 186:
  Enfraquecer exige um ataque e depois uma resistência de Fortitude ou Will;
  a perda é limitada ao rank efetivo do efeito.
- Mesmo PDF, p. 193: Homing concede uma nova checagem no começo do próximo
  turno, usa apenas uma ação livre para manutenção e permite outras ações;
  cada rank concede uma tentativa adicional, mas continua havendo somente uma
  checagem por rodada. Perda de lock, Countered ou acerto em alvo diferente
  encerra as tentativas.
- Mesmo PDF, p. 195: Multiattack faz uma checagem independente por alvo na
  mesma ação padrão.

As páginas acima definem os componentes do comportamento. A fila agregada e a
seleção explícita de alvo são uma inferência de produto, registrada abaixo,
não uma citação de uma regra combinada no livro.

## Evidência no código

- `executePowerAttackWithWeaken` já resolve Ataque → Resistência → perda e
  publica `PowerHomingWeakenRequest` para o caso unitário.
- `executePowerMultiattackWithWeaken` já resolve o ataque por alvo e a
  consequência em sequência, mas rejeita `teleguiado` antes da rolagem.
- `executePowerMultiattack` já publica uma fila base com misses, orçamento
  global e chave do próximo turno; o wrapper especializado atualmente não
  pode descartar essa fila.

## Contrato proposto

Criar `PowerHomingMultiTargetWeakenRequest` com:

- `uses`: requests completos de `PowerAttackWithWeakenRequest`, um por miss;
- `attemptsRemaining`: orçamento global, limitado às aplicações de Homing;
- `nextTurnKey`: turno do próximo retry do ator.

Criar `executeHomingMultiTargetPowerAttackWithWeaken`, que recebe encounter,
session, request, `targetId` e roller. A função valida o alvo pendente, lock,
ator ativo, turno, efeito Enfraquecer e orçamento; altera apenas a ação da
tentativa para `free`; chama o executor unitário de Enfraquecer; devolve a
session atualizada e decrementa uma tentativa. Um acerto remove o alvo da
fila; um miss ordinário o mantém; a fila termina quando não há tentativas ou
alvos.

## Invariantes e compatibilidade

- A chamada inicial continua consumindo uma única ação padrão e fazendo uma
  checagem independente por alvo.
- Cada retry é uma única checagem livre por turno do ator; o orçamento global
  não é duplicado por alvo.
- O retry conserva resistência alternativa, `Affects Insubstantial`, traço,
  política de recuperação, descritores, eventos e consequências já suportadas
  pelo executor unitário.
- A composição especializada deixa de rejeitar Homing somente quando o
  contrato completo puder ser publicado; nenhum wrapper de Split, Dano ou
  Aflição será alterado nesta fatia.
- O resultado do wrapper passa a expor a fila especializada no nível
  superior, sem duplicar a fila unitária em cada alvo.

## Fora de escopo

Split + Homing + Enfraquecer, Homing com Dano/Aflição multi-alvo, scheduler
global, persistência/replay, autorização, UI, sentidos, ocultação, Countered,
geometria e adapter remoto permanecem explícitos no backlog.

## Validação

RED/GREEN focado para publicação, seleção, hit, miss ordinário, resistência e
estado de sessão; depois regressão completa, typecheck, lint, Prettier, build e
diff check.

## Links

- [[_Pesquisa - Homing]]
- [[_Pesquisa - Homing Multiattack Split]]
- [[_Pesquisa - Multiattack Weaken]]
- [[_Tarefas - Desenvolvimento M&M]]

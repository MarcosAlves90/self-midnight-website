# SDD — Randomize em Nulificar

## Autoridade

- Fonte primária: _Mutants & Masterminds Deluxe Hero's Handbook_, Cap. 6,
  p. 174, PDF em inglês fornecido pelo usuário.
- A regra `Randomize` determina que, em vez de ser contra-atacado, o(s)
  efeito(s) alvo de Nulificar adquirem a falha `Uncontrolled` e saem de
  controle conforme a decisão do mestre; o custo é `+0 por graduação`.

## Gap observado

- `executePowerNullify` e `executePowerNullifySimultaneous` só retornam
  `nullified` ou `not-nullified` depois da oposição.
- O catálogo não expõe o extra específico de Nulificar.
- O motor não possui informação suficiente para simular o comportamento
  arbitrado pelo mestre, então não deve inventá-lo como regra determinística.

## Decisão

- Adicionar `randomizar-nulificar` ao catálogo como extra específico, com
  custo `0` por graduação.
- Em uma oposição vencida com o extra, retornar `outcome: "randomized"` e um
  `randomizedEffect` serializável com o efeito, dono conhecido, alvo, poder
  originador e `modifierId: "incontrolavel"`.
- O mesmo contrato será aplicado independentemente a cada alvo de
  `Simultaneous`; uma oposição perdida continua `not-nullified`.
- `Randomize` substitui a supressão: não criar ledger de Concentração para um
  alvo randomizado. O adapter/GM decide o comportamento posterior.

## Invariantes e limites

- Ataque perdido não cria handoff.
- Oposição perdida não cria handoff.
- O resultado não modifica o `EncounterState` nem tenta escolher um novo
  efeito, alvo ou ação fora do contrato do livro.
- `effectUserId` é incluído quando o alvo permite identificá-lo; continua
  opcional para sujeitos sem dono informado pelo adapter.
- Sustained, Concentration, Área, Selective, UI, persistência externa e replay
  completo ficam fora desta fatia, salvo a interação de não criar concentração.

## Aceitação

1. O catálogo expõe `randomizar-nulificar` com custo zero por graduação.
2. Uma oposição vencida retorna `randomized` e handoff `Incontrolável`.
3. O handoff identifica o dono quando o alvo é o usuário do efeito.
4. Simultaneous resolve cada alvo sem transformar falhas em randomizações.
5. Misses e oposições perdidas mantêm seus resultados atuais.
6. Testes focados, regressão, typecheck, lint, build, Prettier e diff check
   passam antes da publicação.

## Evidência de entrega

- RED: 4 falhas antes da produção: catálogo, constante pública e dois
  resultados sem o handoff.
- GREEN: 3 arquivos e 111 testes focados; regressão com 178 arquivos e 1.420
  testes.
- Gates: typecheck, lint (0 erros e 4 avisos preexistentes), build (18/18
  páginas), Prettier e `git diff --check` passaram.
- Publicação: `00b5e62` em `origin/release/general`; `origin/main` intocada.

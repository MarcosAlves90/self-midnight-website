# Plano: Team Attacks e Teamwork

## Fatia

Resolver Team Attack no módulo de combat-resolution com TDD. O resultado será
utilizável por adaptadores de poderes sem acoplar a regra coletiva a Damage,
Affliction ou a uma ficha de exemplo.

## Tarefas

- [x] 1. Escrever testes RED para validação, mesma identidade de efeito e
     resistência, limite de cinco ranks, papéis, falhas, efeito sem ataque e
     cálculo de +2/+5.
- [x] 2. Implementar TeamAttackRequest/Resolution e resolveTeamAttack com
     Teamwork +5 somente nos apoiadores.
- [x] 3. Exportar o contrato no barrel público e cobrir o boundary de API.
- [x] 4. Rodar gates focados e completos, atualizar Obsidian com evidência do
     PDF, limites e testes, criar commit local e apresentar a fatia antes de
     publicar.

## Critérios de aceite

- Um Team Attack válido com dois acertos retorna o maior rank atingido e +2
  quando os demais acertos somam um grau.
- Três ou mais graus dos demais acertos retornam +5.
- Misses não reduzem nem anulam acertos válidos.
- Um membro sem ataque check não rola d20 e adiciona um grau quando não é o
  principal.
- Teamwork +5 aparece apenas no check de apoiador elegível.
- Requests incompatíveis falham antes do roller.
- Typecheck, lint, testes, Prettier, build e diff check permanecem verdes.

## Dependências posteriores

Delay sincronizado, consumo de ações e composição com resistências de efeitos
devem ser fatias próprias, porque não existem hoje como contrato único no estado
de encontro.

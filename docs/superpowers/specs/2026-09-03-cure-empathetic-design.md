# Design — Cura Empática

**Data:** 2026-09-03  
**Status:** concluído para Cura unitária; Área possui especificação complementar
**Escopo:** backlash de condições em Cura unitária

## Contexto

O livro de Mutantes & Malfeitores 3ª edição define Empático como uma falha de
Cura: quando o usuário cura outra pessoa, adquire as condições removidas e deve
se recuperar delas normalmente. O motor já transforma condições em eventos
imutáveis, mas `executePowerCure` atualmente remove condições do alvo sem
aplicar o backlash no ator. O catálogo também ainda não expõe o modificador
específico de Cura.

## Decisão

Adicionar Empático ao catálogo de falhas específicas de Cura com custo de `-1`
por graduação e fazer a resolução unitária identificar as condições realmente
removidas durante a aplicação de graus. Quando `actorId !== targetId` e o
modificador se aplica ao efeito, cada condição removida é reaplicada ao ator
com um ID novo e fonte `cure:empatico`.

Penalidades temporárias de Resistência não são condições e não geram backlash.
No uso em si mesmo não há cópia adicional. Energizante continua sendo a fonte
única do backlash de fadiga, evitando duplicidade quando os modificadores forem
combinados.

Ressurreição e Estabilizar combinados com Empático permanecem rejeitados até
terem contratos próprios. A combinação com Área é tratada pela especificação
complementar `2026-09-03-cure-empathetic-area-design.md`; os caminhos unitários
à distância e Percepção reutilizam a mesma transição.

## Invariantes

- Falha no teste não aplica backlash.
- Somente condições efetivamente removidas pelo grau atual são reaplicadas.
- Cada condição reaplicada recebe ID único, pertence ao ator e preserva seus
  dados de condição relevantes.
- Cura em si mesmo não reaplica condições.
- Penalidade temporária removida não vira condição no ator.
- Uma utilização continua consumindo uma ação e respeitando o limite por turno.
- A sessão de entrada e o request permanecem imutáveis.

## Fora de escopo

- Empatia em Área, que é detalhada na especificação complementar.
- Ressurreição ou Estabilizar automático com Empático.
- Doenças, venenos, objetos, Incurável, Persistente, Temporário e UI.
- Recuperação automática do backlash ou relógio/histórico de sessão.

# Design — Cura Empática em Área

**Data:** 2026-09-03  
**Status:** aprovado para implementação  
**Escopo:** backlash Empático na operação `executePowerCureArea`

## Contexto

O livro de Mutantes & Malfeitores 3ª edição permite Cura Empática de Área. Ao
curar outros personagens, o curador adquire as condições de Dano removidas de
cada alvo; a combinação é perigosa porque pode transferir várias condições de
uma vez (Cap. 5, p. 103). O motor já resolve Área com uma rolagem e uma
transição por alvo, mas rejeita Empático antes de aplicar os resultados.

## Decisão

Permitir `empatico` em `executePowerCureArea`. Durante a mesma utilização,
acumular as condições de Dano efetivamente removidas de cada alvo cujo ID seja
diferente do ator e, ao final das recuperações, reaplicar cópias ao ator pela
mesma transição de eventos usada por Cura unitária.

Um alvo cujo ID seja o próprio ator é tratado como Auto-Cura e não produz
backlash. Fadiga recuperada por Energizante continua em sua trilha própria e
não é duplicada pelo Empático. Ressurreição e Estabilizar permanecem rejeitados
pela operação de Área; não serão inferidos a partir da lista de alvos.

## Invariantes

- Cada alvo recebe no máximo o grau da rolagem compartilhada.
- Somente condições removidas de outros alvos são transferidas ao ator.
- Condições não recuperáveis não geram cópias.
- Cada cópia recebe ID novo, pertence ao ator e mantém os dados da condição.
- Falha não altera alvos nem aplica backlash.
- Uma utilização continua consumindo uma ação e o limite de Cura por turno.
- A sessão e o request de entrada permanecem imutáveis.

## Fora de escopo

- Geometria, raio, linha de efeito, seleção automática e autorização da área.
- Empático combinado com Ressurreição ou Estabilizar.
- Doenças/venenos, Afeta Objetos, Persistente, Temporário e UI.

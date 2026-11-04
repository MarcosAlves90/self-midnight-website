# Reações no encontro — Design

## Objetivo

Representar usos de reação como eventos do encontro que podem ocorrer fora do turno ativo, sem consumir o orçamento de ações padrão, movimento ou livre.

## Regra e evidência

- `LIVRO — Cap. 8, p. 178:` reação ocorre em resposta a outro acontecimento e pode ocorrer mesmo quando não é o turno do personagem; poderes e características podem usá-la.
- O estado atual restringe todo `spend-action` ao participante ativo e só conhece `standard`, `move` e `free`; isso impede que um executor declare uma reação.

## Escopo

- incluir `reaction` no tipo público de ação declarada;
- aceitar `spend-action` de reação somente em encontro iniciado e para participante existente;
- permitir reação fora do turno ativo;
- não alterar nenhum saldo de `ActionBudget` e retornar `changed: false`;
- fazer `consumeEncounterAction` aceitar e emitir o evento de reação.

## Fora de escopo

- catálogo de gatilhos, janela de resposta ou limite por acontecimento;
- regras específicas de poderes, contra-ataque e interrupção;
- log append-only, persistência, autorização e UI.

## Invariantes

- reações nunca criam saldo nem decrementam `standard`, `move` ou `free`;
- encontro não iniciado, participante ausente ou ID vazio falham;
- reação não exige que o participante seja o ativo;
- ações de turno continuam exigindo o participante ativo e seus saldos;
- a transição não muta o estado ou o evento recebido.

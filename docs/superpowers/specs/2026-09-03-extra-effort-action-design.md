# Ação adicional por esforço extra — Design

## Objetivo

Conectar o benefício `action` do esforço extra ao orçamento transitório do encontro, concedendo uma ação padrão ou de movimento adicional no turno ativo e mantendo a fadiga pendente no estado de sessão.

## Regra e evidência

- `LIVRO — Cap. 1, p. 19:` esforço extra é uma ação livre limitada a uma vez por turno e pode conceder uma ação adicional.
- `LIVRO — Cap. 8, p. 178:` a ação adicional pode ser uma ação padrão ou uma ação de movimento no turno.
- `SessionState` já controla o limite por `turnKey` e a fadiga posterior; `EncounterState` já controla o participante ativo e os saldos de ações.

## Escopo

- adicionar evento de encontro `grant-action` com origem explícita `extra-effort`;
- permitir concessão de exatamente uma ação `standard` ou `move` ao participante ativo;
- criar `executeExtraEffortAction`, que aplica o uso de esforço extra e a concessão em estados puros;
- retornar os dois estados derivados e os eventos ordenados por contexto;
- preservar aplicação posterior da fadiga via evento já existente.

## Fora de escopo

- benefícios de esforço extra `bonus`, `power`, `power-stunt`, `save`, `reroll`, `speed` e `strength`;
- gastar a ação livre do turno, conversões, reações ou ponto heroico;
- aplicar automaticamente a fadiga no mesmo caso de uso;
- persistência remota, histórico append-only, autorização e UI.

## Invariantes

- ação extra exige encontro iniciado e participante ativo;
- somente `standard` ou `move` pode ser concedida;
- uso repetido no mesmo `turnKey` falha antes de retornar qualquer estado derivado;
- sucesso incrementa somente o saldo escolhido e cria exatamente uma fadiga pendente;
- erro em qualquer estado preserva as entradas sem mutação;
- evento de concessão identifica a origem `extra-effort` para manter a intenção auditável.

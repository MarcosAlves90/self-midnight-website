# Uso de poder de salvamento — Design

## Objetivo

Transformar um `Power` existente em uma execução de salvamento no encontro usando uma regra de efeito explícita.

## Escopo

- localizar o efeito indicado em `Power.effects`;
- exigir ação, tipo de salvamento, CD, alvo e modificadores explícitos;
- construir `SavingThrowRequest` e delegar para `executeSavingThrow`;
- preservar identificação de poder/efeito sem aplicar consequência automaticamente.

## Fora de escopo

- inferir `save`, CD, rank, resistência, dano, condição ou ação de campos editoriais;
- escolher tabela de Aflição ou outro efeito;
- contra-ataque, sustentação, alternativas, UI, Firebase, persistência e sincronização.

## Invariantes

- o efeito precisa existir e ter ID próprio no `Power`;
- a ação e o salvamento vêm da regra do uso, não de `Effect.action` ou descrição;
- uma execução faz uma rolagem e um consumo por meio dos módulos existentes;
- `Power`, encontro e requests permanecem imutáveis.

## Evidência de regra

`Mutantes e Malfeitores 3e`, Cap. 6, pp. 89–150, separa composição e resolução de efeitos; Cap. 8, pp. 177–194, descreve salvamentos no conflito. A consequência continua uma etapa posterior para respeitar a semântica específica do efeito.

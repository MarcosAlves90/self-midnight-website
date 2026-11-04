# Tabela declarativa de consequências de salvamento — Design

## Objetivo

Selecionar uma lista explícita de consequências a partir do grau de falha de um salvamento, sem codificar no motor a semântica de um poder específico.

## Escopo

- representar entradas com limiar positivo e lista não vazia de consequências;
- escolher o maior limiar alcançado pelo grau de falha;
- preservar a ordem dos itens da lista selecionada;
- tratar resistência e ausência de limiar como seleção vazia;
- validar a tabela e o contexto mínimo da resolução.

## Fora de escopo

- aplicar eventos em `SessionState`;
- escolher consequências por nome, categoria, rank ou descrição;
- afirmar qual tabela pertence a Aflição, Dano ou outro efeito do livro;
- calcular CD, resistência, recuperação ou persistência.

## Contrato proposto

```ts
interface SavingThrowConsequenceRule {
  failureDegree: number;
  consequences: readonly SavingThrowConsequence[];
}

interface SavingThrowConsequenceSelection {
  resolution: SavingThrowResolution;
  rule: SavingThrowConsequenceRule | null;
  consequences: readonly SavingThrowConsequence[];
}

function selectSavingThrowConsequences(
  resolution: SavingThrowResolution,
  rules: readonly SavingThrowConsequenceRule[],
): SavingThrowConsequenceSelection;
```

O resultado seleciona o maior limiar menor ou igual à magnitude do grau negativo. A entrada `rules` é declarativa e não é reordenada nem mutada.

## Invariantes

- limiares são inteiros positivos e únicos;
- cada lista de consequências é não vazia;
- resolução resistida ou sem limiar retorna `rule: null` e lista vazia;
- falha seleciona no máximo uma entrada;
- a aplicação das consequências continua sendo responsabilidade de `combat-consequences`/`power-uses`.

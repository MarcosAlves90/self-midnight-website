# Uso de poder com tabela de consequências — Design

## Objetivo

Integrar a seleção declarativa por grau ao uso de poder de salvamento, mantendo separadas resolução de encontro, escolha de regra e aplicação do estado de sessão.

## Escopo

- aceitar uma tabela explícita de `SavingThrowConsequenceRule`;
- executar uma única resolução/ação por uso;
- selecionar o maior limiar alcançado;
- aplicar a lista selecionada pela API plural;
- retornar seleção e aplicação para explicação e auditoria;
- tratar resistência ou ausência de limiar como uso sem aplicação.

## Fora de escopo

- associar automaticamente tabela a nome, categoria, descrição ou rank;
- calcular CD, resistência, dano ou condições a partir do catálogo;
- persistir log, alterar build ou adicionar UI;
- remover ou alterar as APIs singular/plural existentes.

## Contrato proposto

```ts
interface PowerSavingThrowWithConsequenceTableRequest {
  use: PowerSavingThrowUseRequest;
  rules: readonly SavingThrowConsequenceRule[];
}

interface PowerSavingThrowWithConsequenceTableResult {
  request: PowerSavingThrowWithConsequenceTableRequest;
  use: PowerSavingThrowUseResult;
  selection: SavingThrowConsequenceSelection;
  application: SavingThrowConsequencesResult | null;
}
```

`application` é `null` quando a seleção é vazia. Em caso de erro, os estados de entrada permanecem intactos; a validação estrutural da tabela ocorre antes da rolagem.

## Invariantes

- uma rolagem e uma ação são delegadas a `executePowerSavingThrow`;
- seleção e aplicação usam os módulos já testados;
- a lista de eventos mantém a ordem da regra selecionada;
- resistência/no-threshold não chama a aplicação vazia;
- nenhuma semântica é derivada de campos editoriais do poder.

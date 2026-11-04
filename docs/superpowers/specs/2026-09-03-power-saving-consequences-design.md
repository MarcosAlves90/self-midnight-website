# Uso de poder com múltiplas consequências — Design

## Objetivo

Compor um uso de poder com salvamento e várias consequências explícitas, preservando a API singular existente e evitando repetir resolução, consumo de ação ou aplicação de eventos.

## Escopo

- adicionar `executePowerSavingThrowWithConsequences`;
- executar uma única rolagem e consumir uma única ação;
- delegar a composição da sessão para `applySavingThrowConsequences`;
- retornar todos os eventos e o estado final na ordem declarada;
- manter `executePowerSavingThrowWithConsequence` funcionando sem alteração de contrato.

## Fora de escopo

- inferir consequências a partir do nome, categoria, rank ou descrição do `Power`;
- alterar a escolha da CD, do salvamento ou do tipo de ação;
- transformar automaticamente dano em resistência, Aflição ou condições do livro;
- persistência, auditoria, UI ou integração Firebase.

## Contrato proposto

```ts
interface PowerSavingThrowWithConsequencesRequest {
  use: PowerSavingThrowUseRequest;
  consequences: readonly SavingThrowConsequence[];
}

function executePowerSavingThrowWithConsequences(
  encounter: EncounterState,
  session: SessionState,
  request: PowerSavingThrowWithConsequencesRequest,
  rollD20?: D20Roller,
): PowerSavingThrowWithConsequencesResult;
```

O resultado mantém o uso resolvido em `use` e a transição da sessão em `consequences`. Uma resistência produz lista de eventos vazia e o mesmo estado. Em caso de erro, os objetos de entrada permanecem intactos e nenhuma transição intermediária é retornada.

## Invariantes

- a API plural valida o envelope e delega a validação dos itens ao módulo `combat-consequences`;
- o encontro é resolvido uma vez e o orçamento de ação é consumido uma vez;
- a ordem dos eventos coincide com a ordem da lista recebida;
- a API singular preserva seu request e seu resultado atuais;
- nenhum campo editorial do `Power` vira regra implícita.

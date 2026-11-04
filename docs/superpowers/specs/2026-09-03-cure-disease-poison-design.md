# Design — Bônus de Cura contra Doença e Veneno

**Data:** 2026-09-03  
**Status:** aprovado para implementação  
**Escopo:** bônus no próximo salvamento contra descritores `doença` ou `veneno`

## Contexto

O livro de Mutantes & Malfeitores 3ª edição permite que Cura conceda ao alvo
um bônus igual à graduação de Cura no próximo teste de salvamento contra um
efeito com o descritor doença ou veneno (Cap. 5, p. 103). O catálogo e o
executor atual descrevem essa capacidade, mas não há uma operação que a grave
na sessão nem uma resolução de salvamento que consuma o bônus correto.

O estado já possui `TemporaryModifier`, porém o contrato atual só filtra por
tipo de teste e fonte. Sem escopo por descritor e consumo explícito, o bônus
poderia vazar para efeitos não relacionados ou ser reutilizado indefinidamente.

## Decisão

Adicionar `executePowerCureDiseasePoison` como uma operação unitária de Cura:
ela valida o efeito e os participantes, consome a ação/limite de Cura do
turno e grava no alvo um modificador temporário de `+rank` para salvamentos,
com os descritores normalizados `doença` e `veneno`, duração até o uso e fonte
`cure:disease-poison`.

Adicionar ao estado de sessão escopo opcional por descritor e a política de
consumo `next-applicable-check`. Criar `executePowerSavingThrowWithSession`
para coletar o modificador aplicável antes da rolagem e removê-lo somente
depois que o salvamento for resolvido. Os compositores de consequências,
aflição e tabela usarão essa fronteira para não deixar o bônus escapar.

O executor legado `executePowerSavingThrow` permanece compatível e sem sessão;
callers que possuem estado devem usar a nova fronteira explícita.

## Invariantes

- O bônus só se aplica a salvamentos cujo poder tenha `doença` ou `veneno`.
- O bônus vale uma vez, inclusive quando o salvamento falha.
- Um descritor não correspondente não consome o modificador.
- A operação de concessão cria um único modificador, não rola Cura e mantém
  requests/estados de entrada imutáveis.
- A concessão consome uma ação e compartilha o limite de uma Cura por turno.
- O resultado da rolagem contém o bônus aplicado; o resultado de sessão contém
  a remoção consumida.

## Fora de escopo

- Aplicar doença ou veneno, seus efeitos, CD, graus e progressão.
- Tratamento por perícia, imunidade, descritores compostos ou sinonímia livre.
- Área, seleção de alvos, distância, autorização e UI para a concessão.
- Restaurador, Afeta Objetos, Persistente e Temporário.

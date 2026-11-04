# Especificação — Tratamento contra Doença e Veneno

**Data:** 2026-09-03  
**Status:** aprovado para implementação  
**Escopo:** bônus temporário de Tratamento no próximo salvamento aplicável

## Regra de referência

Em `Tratar Doenças ou Veneno`, sempre que o paciente fizer um salvamento contra
a indisposição, o personagem faz um teste de Tratamento. Um grau de sucesso
concede bônus de circunstância +2 ao salvamento; três ou mais graus concedem
+5. Tratamento pode ser usado no próprio personagem para tratar doença ou
veneno, com penalidade de circunstância –5 (Cap. 3, p. 74; Cap. 5, p. 103).

O livro não define uma CD universal para o teste de Tratamento dessa ação. A
CD é, portanto, obrigatória e explícita no request, ficando sob decisão da
cena/orquestrador.

## Decisão

Criar `executeTreatmentDiseasePoison(session, request, rollD20?)` em
`combat-consequences`. A operação valida ator, alvo, perícia treinada
`TRATAMENTO`, descritores `doença`/`veneno` e a CD fornecida. Em seguida resolve
o teste de perícia, aplica automaticamente –5 quando ator e alvo são o mesmo
participante e, em sucesso, grava no alvo um `TemporaryModifier` de +2 ou +5
para o próximo salvamento com os descritores tratados.

O estado e os eventos retornados usam a mesma transição já consumida por
Cura; isso permite que salvamentos unitários, Resistência de Dano, Aflição e
Esforço Extra consumam o bônus sem caminhos paralelos.

## Invariantes

- Falha não grava bônus nem altera a sessão.
- Um e três graus de sucesso produzem respectivamente +2 e +5.
- O bônus é limitado a salvamentos contra os descritores solicitados e é
  consumido somente no primeiro salvamento aplicável.
- Auto-Tratamento é permitido apenas para essa operação e recebe –5 uma vez.
- A CD, os descritores, a lista de habilidades e os estados de entrada são
  explícitos e imutáveis.
- O evento de aplicação do modificador é retornado para persistência.

## Fora de escopo

- Aplicação, progressão, contágio, imunidade ou cura automática de doenças e
  venenos.
- Diagnóstico, oferecer tratamento, redução do tempo de recuperação e Reviver.
- Geometria, autorização, UI, relógio de jogo e persistência remota.
- Empilhamento ou substituição de múltiplos bônus de Tratamento além do modelo
  existente de modificadores temporários.

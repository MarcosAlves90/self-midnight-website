# Design — salvamento adicional por esforço extra

## Objetivo

Representar o benefício `save` como um salvamento adicional contra um efeito em andamento, sem consumir uma ação padrão, de movimento ou livre do encontro.

## Fonte normativa

- Mutantes & Malfeitores 3ª edição, Capítulo 1, seção “Esforço Extra”, p. 19: o benefício concede um teste de salvamento adicional contra um efeito em andamento.

## Contrato

- `executeExtraEffortSave(session, request, rollD20?)` recebe um `SavingThrowRequest` e resolve-o com `resolveSavingThrow`.
- `participantId` identifica o personagem que está tentando o salvamento e precisa coincidir com `savingThrow.targetId`.
- O retorno expõe a resolução, o evento `use-extra-effort` com benefício `save` e a sessão com fadiga pendente.
- Nenhum evento de encontro ou consumo de ação é produzido.

## Invariantes

- O uso é limitado a uma vez por `turnKey`.
- Participante, turno e contexto de salvamento são validados antes da rolagem.
- Falha da rolagem ou do contexto não expõe consumo parcial.
- O estado de entrada e o request de salvamento permanecem imutáveis.

## Fora de escopo

- Aplicar automaticamente dano, condição ou outra consequência ao falhar.
- Modelar compulsão/controle ou o adiamento especial da fadiga.
- Consumir ações do encontro ou decidir a janela de início/fim do turno.

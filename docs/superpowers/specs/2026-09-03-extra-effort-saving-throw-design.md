# Design — salvamento com bônus por esforço extra

## Objetivo

Conectar o benefício `bonus` a um salvamento real, mantendo separado o benefício `save` (salvamento adicional) e sem transformar um teste defensivo em ação de encontro.

## Contrato

- `executeExtraEffortSavingThrow(session, request, rollD20?)` recebe o request do benefício e um `SavingThrowRequest`.
- O `checkKind` do esforço deve ser `salvamento`.
- O participante do esforço deve ser o `targetId` do salvamento, pois ele é quem realiza o teste.
- O modificador contextual é anexado a uma nova lista antes de `resolveSavingThrow`.
- O retorno expõe o request original, o bônus, a resolução e a nova sessão.

## Invariantes

- O request, as listas e a sessão de entrada permanecem imutáveis.
- Validações de contexto ocorrem antes do consumo do esforço e da rolagem.
- Repetição no mesmo `turnKey` é rejeitada pelo agregado de sessão.
- Falha do roller não expõe a sessão intermediária consumida.
- O benefício `bonus` não emite evento de ação do encontro.

## Fora de escopo

- Aplicação automática das consequências do salvamento.
- Alteração da ficha, persistência, autorização do roller ou UI.
- Regras específicas de Fortitude, Resistência ou Vontade além do resolvedor atual.

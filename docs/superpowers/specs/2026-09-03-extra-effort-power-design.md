# Design — benefício de poder por esforço extra

## Objetivo

Representar o benefício `power` do esforço extra como um perfil de efeito derivado, elevando sua graduação em +1 até o início do próximo turno.

## Fonte normativa

- Mutantes & Malfeitores 3ª edição, Capítulo 1, seção “Esforço Extra”, p. 19: o benefício aumenta um efeito de poder em +1 graduação até o início do próximo turno; efeitos permanentes não podem ser aumentados desta maneira.

## Contrato

- `executeExtraEffortPower(session, request)` resolve o perfil do efeito identificado e retorna uma cópia com `rank + 1`.
- O retorno declara `expires: "start-of-next-turn"` para que a camada de encontro aplique o limite temporal sem transformar a alteração em estado permanente.
- O uso registra `use-extra-effort` com benefício `power` e deixa fadiga pendente.

## Invariantes

- O efeito permanente é rejeitado antes do consumo.
- Um `turnKey` só pode usar esforço extra uma vez.
- O `Power` e o `SessionState` de entrada não são mutados.
- O perfil original permanece disponível no retorno junto do perfil elevado.

## Fora de escopo

- Persistir a graduação elevada em `Power`.
- Executar automaticamente ataque ou salvamento.
- Criar um novo relógio de duração no estado de sessão; a expiração é um contrato explícito para a futura camada de encontro.

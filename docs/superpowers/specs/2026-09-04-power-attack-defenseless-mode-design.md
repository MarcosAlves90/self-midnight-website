# Especificação — Modo Indefeso em ataques de poder

## Contexto

`executeAttack` já resolve ataques contra alvos Indefesos em modo normal ou de
rotina, mas `executePowerAttack` descartava qualquer escolha de rotina ao
montar seu `AttackExecutionRequest`. Isso deixava poderes ofensivos diferentes
do ataque genérico.

## Fonte normativa primária

- [Mutants & Masterminds Deluxe Hero's Handbook — PDF em inglês](https://drive.google.com/file/d/1cYcomJq3UV_Mszjf7L-CgR9prU2bvcM0/view?usp=drive_link), Cap. 1, pp. 13 e 17.
- Rotina usa resultado como d20 10.
- Contra Indefeso, o atacante pode escolher rotina; uma rolagem normal que
  acerte é crítica.

## Objetivo

Transportar `defenselessMode` da regra explícita de `PowerAttack` para o
executor de ataque, mantendo a mesma validação e sem duplicar a resolução.

## Contrato e invariantes

- `PowerAttackRule.defenselessMode` é opcional e aceita `routine` ou `normal`.
- O campo é encaminhado somente quando informado; requests legados mantêm o
  shape efetivo anterior.
- A marca `targetDefense.defenseless === true` continua obrigatória para o
  modo especial.
- O executor comum mantém a decisão de modo, roller, ação e `criticalHit`.
- O poder, a regra de entrada e o request permanecem imutáveis.

## Fora de escopo

- Gerar a marca de Indefeso a partir de uma regra de poder.
- Alterar CD, rank, dano, consequências ou confirmação de crítico.
- Adicionar rotina automática a alvos com defesa 0 sem marca semântica.

## Critérios de aceite

1. Poder ofensivo encaminha rotina e usa d20 10 sem chamar o roller.
2. Poder ofensivo preserva marcador e resultado de ataque normal contra
   Indefeso.
3. Ataques de poder legados continuam usando o roller normalmente.
4. Modo inválido ou alvo sem marca segue rejeitado pelo executor comum.
5. Testes focados, suíte, typecheck, lint, build, Prettier e `git diff
--check` passam.

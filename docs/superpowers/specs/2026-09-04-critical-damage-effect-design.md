# Especificação — Efeito crítico aumentado em Dano

## Contexto

O motor já identifica ataques normais críticos contra Indefeso, mas não
identificava críticos por natural 20 no executor nem aplicava uma consequência
escolhida ao salvamento de Dano.

## Fonte normativa primária

- [Mutants & Masterminds Deluxe Hero's Handbook — PDF em inglês](https://drive.google.com/file/d/1cYcomJq3UV_Mszjf7L-CgR9prU2bvcM0/view?usp=drive_link), Cap. 8, pp. 240–241.
- Natural 20 gera acerto automático e ameaça; só é crítico quando o total da
  jogada alcança a defesa do alvo.
- Entre os efeitos de um crítico, `Increased Effect` eleva em +5 a dificuldade
  de resistir ao efeito do ataque.

## Objetivo

Projetar `criticalHit` no executor de ataque e permitir que o fluxo de Dano
escolha explicitamente `increased-effect`, aumentando sua CD em 5 apenas quando
o ataque foi crítico.

## Contrato e invariantes

- Ataque normal contra Indefeso que acerta é crítico.
- Natural 20 que não alcança a defesa é acerto, mas não é crítico.
- Natural 20 que alcança a defesa é crítico.
- `criticalEffect` é opcional no fluxo de Dano e atualmente aceita somente
  `increased-effect`.
- O bônus +5 só incide quando `attack.execution.criticalHit` é verdadeiro.
- Sem opção crítica, a CD permanece `rank + 15`; ataque não crítico nunca
  recebe aumento implícito.
- O executor mantém request, encounter e session imutáveis.

## Fora de escopo

- Efeitos `Added Effect` e `Alternate Effect`.
- Confirmação adicional, minions e detalhes de dano além da CD.
- Seleção automática de efeito crítico.
- Críticos em salvamentos ou ataques que não passam pelo fluxo de Dano.

## Critérios de aceite

1. `executeAttack` marca natural 20 crítico somente quando confirma pela
   defesa.
2. `Increased Effect` soma +5 à CD de Dano em acerto crítico.
3. A mesma opção não altera CD em acerto não crítico.
4. Requests sem opção e fluxos legados preservam a CD.
5. Testes focados, suíte, typecheck, lint, build, Prettier e `git diff
--check` passam.

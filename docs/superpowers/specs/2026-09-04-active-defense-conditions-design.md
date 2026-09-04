# Especificação — Condições de defesas ativas

## Contexto

`projectCharacterDefenses` já compõe as defesas a partir do atributo associado,
do investimento da ficha e de Weakened aplicado na sessão. Porém, o resultado
ignorava o efeito mecânico das condições `vulneravel` e `indefeso`; apenas o
bônus de Defensive Roll era suprimido por esses IDs.

## Fonte normativa primária

- [Mutants & Masterminds Deluxe Hero's Handbook — PDF em inglês](https://drive.google.com/file/d/1cYcomJq3UV_Mszjf7L-CgR9prU2bvcM0/view?usp=drive_link), Cap. 1, p. 17.
- `Vulnerable` reduz pela metade as defesas ativas, arredondando o valor final
  para cima.
- `Defenseless` reduz os bônus de defesa ativa a 0 e supera `Vulnerable`.
- Defesas ativas nesta integração são `Aparar` e `Esquiva`; Fortitude,
  Resistência e Vontade continuam salvamentos não ativos.

## Objetivo

Projetar as condições de defesa ativa no mesmo núcleo usado por alvos de
ataque, preservando a composição da ficha e o estado da sessão sem mutação.

## Contrato e invariantes

- Sem sessão/participante, a projeção permanece igual à anterior.
- `vulneravel` transforma apenas `Aparar` e `Esquiva` em
  `Math.ceil(total / 2)`.
- `indefeso` transforma apenas `Aparar` e `Esquiva` em `0`.
- Se ambas existirem, `indefeso` vence independentemente da ordem na lista.
- Fortitude, Resistência e Vontade não recebem a redução de defesa ativa.
- O request, a ficha e o estado da sessão permanecem imutáveis.

## Fora de escopo

- Produção de condições por manobras, poderes ou efeitos.
- Ataques de rotina, críticos automáticos ou bônus circunstanciais derivados
  de `Indefenseless`.
- Estado de ativação/manutenção de Protection sustentada.
- Limites de Power Level, UI específica de condições e persistência.

## Critérios de aceite

1. `Vulnerable` reduz Aparar/Esquiva e arredonda para cima.
2. `Defenseless` zera Aparar/Esquiva.
3. `Defenseless` supera `Vulnerable`.
4. As três defesas não ativas permanecem inalteradas.
5. Um `createCharacterDefenseTarget` consume os valores condicionados.
6. Testes focados, suíte, typecheck, lint, build, Prettier e `git diff
--check` passam.

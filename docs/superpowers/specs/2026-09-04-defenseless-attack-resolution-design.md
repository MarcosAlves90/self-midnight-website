# Especificação — Ataque contra Indefeso

## Contexto

O alvo de ataque já pode ser projetado com Aparar/Esquiva iguais a zero quando
o participante está Indefeso, mas a resolução ainda não oferece os dois modos
específicos previstos pelo sistema: rotina ou rolagem normal com acerto crítico.

## Fonte normativa primária

- [Mutants & Masterminds Deluxe Hero's Handbook — PDF em inglês](https://drive.google.com/file/d/1cYcomJq3UV_Mszjf7L-CgR9prU2bvcM0/view?usp=drive_link), Cap. 1, pp. 13 e 17.
- Em circunstâncias de rotina, o resultado é calculado como se o d20 fosse 10.
- Contra um alvo `Defenseless`, o atacante pode tratar o ataque como rotina.
- Se escolher uma rolagem normal, qualquer acerto contra o alvo Indefeso é
  tratado como acerto crítico.

## Objetivo

Adicionar uma resolução explícita para ataque contra alvo marcado como
Indefeso, reutilizando `resolveAttack` e deixando consumo de ação e aplicação
de consequências para as camadas que já possuem essas responsabilidades.

## Contrato

```ts
type DefenselessAttackMode = "routine" | "normal";

interface DefenselessAttackRequest {
  attack: AttackRequest;
  mode: DefenselessAttackMode;
}

interface DefenselessAttackResolution {
  request: DefenselessAttackRequest;
  attack: AttackResolution;
  mode: DefenselessAttackMode;
  criticalHit: boolean;
}
```

Invariantes:

- O alvo precisa carregar `defenseless: true`; zerar manualmente a defesa não
  autoriza a regra especial.
- Rotina sempre usa d20 efetivo 10 e não chama o roller fornecido.
- Rolagem normal delega ao roller e só marca `criticalHit` quando há acerto.
- O modo rotina nunca marca acerto crítico automático.
- O request e o resultado de `resolveAttack` são preservados sem mutação.

## Fora de escopo

- Consumir ação de encontro.
- Aplicar dano, Aflição ou outras consequências.
- Produzir Indefeso por manobra/efeito.
- Confirmação de crítico, aumento de grau ou regra de dano crítico além do
  marcador desta resolução.

## Critérios de aceite

1. Alvo defenseless derivado da sessão carrega a marca explícita.
2. Ataque de rotina usa d20 10 e pode acertar sem aleatoriedade.
3. Ataque normal contra Indefeso marca acerto como crítico.
4. Falha normal não marca crítico.
5. Alvo sem marca Indefeso é rejeitado pela API especial.
6. Testes focados, suíte, typecheck, lint, build, Prettier e `git diff
--check` passam.

# Especificação — Alvo de defesa derivado da ficha

## Contexto

As resoluções de combate aceitam `CheckTarget` pronto. Isso deixa o chamador
responsável por repetir a aritmética das defesas e permite que um alvo fique
defasado em relação à ficha ou ao saldo transitório de `Enfraquecer`.

## Fonte normativa primária

- [Mutants & Masterminds Deluxe Hero's Handbook — PDF em inglês](https://drive.google.com/file/d/1cYcomJq3UV_Mszjf7L-CgR9prU2bvcM0/view?usp=drive_link), Cap. 1, p. 16, e Cap. 3, pp. 109–110.
- O livro define que ataques comparam o teste contra a classe de defesa do
  alvo e que as defesas são baseadas em atributos associados.
- A projeção transitória aplicada ao atributo segue `Weaken`, Cap. 6, p. 186.

## Objetivo

Fornecer uma fábrica explícita para transformar uma ficha e uma defesa
selecionada em `CheckTarget & { kind: "defesa" }`, reutilizando
`projectCharacterDefenses` e mantendo a API existente de `resolveAttack`.

## Contrato

```ts
interface CharacterDefenseTargetRequest {
  character: {
    attributes: readonly Pick<Attribute, "id" | "value">[];
    defenses?: CharacterDocument["defenses"];
  };
  defense: CharacterDefenseId;
  session?: SessionState;
  participantId?: string;
}

function createCharacterDefenseTarget(
  request: CharacterDefenseTargetRequest,
): CheckTarget & { kind: "defesa" };
```

Invariantes:

- A defesa escolhida é validada contra os cinco IDs suportados.
- `label` é canônico e legível (`Aparar`, `Esquiva`, `Fortitude`, `Resistência`
  ou `Vontade`); não é derivado de texto fornecido pelo usuário.
- `value` é o `total` da projeção compartilhada, incluindo investimento e
  perdas transitórias no atributo associado.
- O resultado sempre tem `kind: "defesa"`, portanto pode ser passado a
  `resolveAttack` sem adaptação adicional.
- Sessão e participante obedecem ao mesmo contrato de par da projeção; sem
  sessão, o comportamento legado é preservado.
- A fábrica não muta a ficha ou a sessão.

## Fora de escopo

- Alterar `AttackRequest`, `resolveAttack` ou outros executores para aceitar
  fichas diretamente.
- Inferir a defesa por distância, efeito, nome traduzido ou alias.
- Criar condições de `Debilitated`, `Defenseless` ou `Absent Ability`.
- Resolver Toughness proveniente de poderes/vantagens ou regras de PL.

## Critérios de aceite

1. A fábrica retorna um alvo de defesa válido para cada ID e valor projetado.
2. O alvo é consumível por `resolveAttack`.
3. `Enfraquecer` em `VIG` reduz alvos de Fortitude e Resistência, sem afetar
   Esquiva ou Vontade.
4. IDs inválidos e par sessão/participante incompleto são rejeitados antes de
   gerar um alvo.
5. Testes, typecheck, lint, build, Prettier e `git diff --check` passam.

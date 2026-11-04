# Especificação — Integração da ficha em salvamentos de poderes

## Contexto

`executePowerSavingThrowWithSession` já conhece a `SessionState` e o
`targetId`, mas recebe apenas modificadores externos. Por isso, a perda
transitória de `Enfraquecer` não chega automaticamente a Aflição, doenças,
venenos e outros poderes que usam esse executor.

## Fonte normativa primária

- [Mutants & Masterminds Deluxe Hero's Handbook — PDF em inglês](https://drive.google.com/file/d/1cYcomJq3UV_Mszjf7L-CgR9prU2bvcM0/view?usp=drive_link), Cap. 1, p. 15, Cap. 3, pp. 109–110, e Cap. 6, p. 186.
- Um resistance check soma d20, defesa apropriada e modificadores contra a CD
  do perigo; `Weaken` reduz o atributo temporariamente.

## Objetivo

Permitir que o executor com sessão receba a ficha do alvo e acrescente o
modificador efetivo do salvamento antes dos modificadores temporários da
sessão, mantendo a CD e as chamadas legadas inalteradas.

## Contrato

```ts
interface PowerSavingThrowWithSessionRequest extends PowerSavingThrowUseRequest {
  targetCharacter?: {
    attributes: readonly Pick<Attribute, "id" | "value">[];
    defenses?: CharacterDocument["defenses"];
  };
}

function executePowerSavingThrowWithSession(
  encounter: EncounterState,
  session: SessionState,
  request: PowerSavingThrowWithSessionRequest,
  rollD20?: D20Roller,
): PowerSavingThrowWithSessionResult;
```

Invariantes:

- Quando `targetCharacter` existe, `targetId` é o participante usado para
  projetar o salvamento e a sessão continua responsável por perdas/temporários.
- A ordem dos modificadores é: bônus derivado da ficha, modificadores do
  caller e modificadores temporários consumíveis.
- A CD não é recalculada nem alterada.
- Sem `targetCharacter`, a lista de modificadores e o comportamento legado são
  preservados.
- O executor não muta ficha, request ou sessão original.

## Fora de escopo

- Alterar o executor sem sessão para exigir ficha.
- Inferir o tipo de resistência a partir do efeito; `rule.save` continua
  explícito.
- Recalcular CDs, efeitos de poder, Toughness por poderes ou condições de
  debilitado.

## Critérios de aceite

1. O executor com sessão adiciona o bônus projetado quando uma ficha é
   fornecida.
2. Uma perda em Vigor reduz o salvamento físico correspondente.
3. Temporários e modificadores fornecidos continuam presentes e consumíveis.
4. Requests legados sem ficha preservam o resultado.
5. Testes, typecheck, lint, build, Prettier e `git diff --check` passam.

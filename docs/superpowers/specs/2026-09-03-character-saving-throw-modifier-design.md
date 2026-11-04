# Especificação — Modificador de salvamento derivado da ficha

## Contexto

`SavingThrowRequest` já modela corretamente uma rolagem contra uma CD, mas
seus `modifiers` ainda precisam ser montados manualmente. Isso deixa de fora
o valor efetivo de Fortitude, Resistência ou Vontade quando a ficha sofre
`Enfraquecer`.

## Fonte normativa primária

- [Mutants & Masterminds Deluxe Hero's Handbook — PDF em inglês](https://drive.google.com/file/d/1cYcomJq3UV_Mszjf7L-CgR9prU2bvcM0/view?usp=drive_link), Cap. 1, p. 15, e Cap. 3, pp. 109–110.
- O livro define `Resistance Check = d20 + defense bonus + modifiers vs. hazard's DC` e lista Dodge, Fortitude, Toughness e Will como defesas apropriadas.
- O Cap. 3 define os atributos-base das defesas; a redução transitória segue
  `Weaken`, Cap. 6, p. 186.

## Objetivo

Criar uma fábrica que transforme uma ficha e um tipo de salvamento em um
`CheckModifier` canônico, reutilizando `projectCharacterDefenses` e sem
alterar `SavingThrowRequest` ou `resolveSavingThrow`.

## Contrato

```ts
interface CharacterSavingThrowModifierRequest {
  character: {
    attributes: readonly Pick<Attribute, "id" | "value">[];
    defenses?: CharacterDocument["defenses"];
  };
  save: SavingThrowKind;
  session?: SessionState;
  participantId?: string;
}

function createCharacterSavingThrowModifier(
  request: CharacterSavingThrowModifierRequest,
): CheckModifier;
```

Invariantes:

- `fortitude`, `resistencia` e `vontade` selecionam a defesa homônima da
  projeção compartilhada.
- O label é canônico; o valor é o total efetivo, incluindo investimento e
  perda transitória do atributo associado.
- O resultado é um modificador de salvamento, não uma CD nem um `CheckTarget`.
- Sessão e participante são opcionais juntos e a fábrica preserva chamadas
  sem sessão.
- Ficha e sessão não são mutadas.

## Fora de escopo

- Alterar a CD de efeitos ou decidir qual resistência um poder usa.
- Selecionar automaticamente salvamento por efeito, descritor ou distância.
- Modelar Toughness de poderes/vantagens, condições ou limites de PL.
- Alterar os executores existentes para aceitar `CharacterDocument` diretamente.

## Critérios de aceite

1. Os três tipos de salvamento geram labels e valores corretos.
2. O modificador pode ser usado por `resolveSavingThrow`.
3. `Enfraquecer` em Vigor reduz Fortitude e Resistência; Vontade permanece
   isolada.
4. Tipos inválidos e par sessão/participante incompleto são rejeitados.
5. Testes, typecheck, lint, build, Prettier e `git diff --check` passam.

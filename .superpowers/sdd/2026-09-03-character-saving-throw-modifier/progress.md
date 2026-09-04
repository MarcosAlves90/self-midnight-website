# SDD — Modificador de salvamento derivado da ficha

## Escopo

Criar uma fábrica que transforme uma ficha e `SavingThrowKind` em
`CheckModifier`, reutilizando a projeção de defesas e preservando a CD do
efeito.

## Fonte primária

- PDF em inglês: [Mutants & Masterminds Deluxe Hero's Handbook](https://drive.google.com/file/d/1cYcomJq3UV_Mszjf7L-CgR9prU2bvcM0/view?usp=drive_link), Cap. 1, p. 15, Cap. 3, pp. 109–110.
- Regra aplicada: `Resistance Check = d20 + defense bonus + modifiers vs.
  hazard's DC`; Fortitude, Toughness/Resistência e Will/Vontade são defesas
  apropriadas conforme o efeito.
- Interação transitória: perda de atributo por `Weaken`, Cap. 6, p. 186,
  reutilizada pela projeção de defesas.

## TDD

- RED observado em `create-character-saving-throw-modifier.test.ts`: import
  falhou porque a fábrica ainda não existia.
- GREEN: 7 testes passaram cobrindo os três salvamentos, consumo por
  `resolveSavingThrow`, perda em Vigor, isolamento de Vontade e rejeições.
- Typecheck e lint confirmaram o shape mínimo compartilhado com os adaptadores
  de defesa, sem acoplar callers a atributos hidratados completos.

## Decisões

- `fortitude`, `resistencia` e `vontade` mapeiam apenas para a defesa homônima;
  a seleção continua explícita do caller.
- A fábrica retorna bônus (`CheckModifier`), nunca a CD e nunca um
  `CheckTarget`; `resolveSavingThrow` permanece inalterado.
- O valor vem de `projectCharacterDefenses`, incluindo investimento e perda
  transitória, sem repetir aritmética.
- Sessão e participante seguem o contrato de par; sem sessão, o comportamento
  anterior é preservado.

## Validação

- Foco: 1 arquivo / 7 testes passou.
- Suíte completa: 129 arquivos / 852 testes passou.
- `npm run type`: passou.
- `npm run lint`: 0 erros e 4 warnings preexistentes, nos arquivos já
  conhecidos (`block-navigation.js`, `prettify.js`, `sorter.js` e
  `eslint.config.mjs`).
- `npm run build`: passou; 18 rotas geradas. O warning conhecido de edge
  runtime continua presente.
- Prettier dos arquivos da fatia e `git diff --check`: passaram.

## Publication

- Commit: `9a56bba feat(combat-resolution): derive saving modifiers from characters`.
- Ledger documental: incluído no commit de documentação desta fatia.
- Target: `origin/release/general`; `origin/main` permanece inalterada.

## Limites e próxima fatia

- Nenhum executor de poder escolhe automaticamente a resistência usando a
  fábrica; os requests continuam recebendo seus modificadores explicitamente.
- A distinção entre Resistência/Toughness e efeitos de poderes, condições,
  limites de PL e ausência de atributo permanece aberta.
- Próxima investigação: aplicar modificadores transitórios a executores de
  poderes sem duplicar a escolha de resistência nem alterar CDs.

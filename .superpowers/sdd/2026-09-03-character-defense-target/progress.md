# SDD — Alvo de defesa derivado da ficha

## Escopo

Criar uma fábrica que transforma atributos, investimentos e estado transitório
de uma ficha em `CheckTarget & { kind: "defesa" }`, sem alterar o contrato dos
resolvedores de combate.

## Fonte primária

- PDF em inglês: [Mutants & Masterminds Deluxe Hero's Handbook](https://drive.google.com/file/d/1cYcomJq3UV_Mszjf7L-CgR9prU2bvcM0/view?usp=drive_link), Cap. 1, p. 16, Cap. 3, pp. 109–110.
- Regra aplicada: ataques usam a classe de defesa do alvo; cada defesa é
  baseada em um atributo e pode receber pontos investidos acima da base.
- Interação: a perda temporária no atributo segue `Weaken`, Cap. 6, p. 186, e
  é reutilizada pela projeção de defesas já publicada.

## TDD

- RED observado em `create-character-defense-target.test.ts`: import falhou
  porque a fábrica ainda não existia.
- GREEN: 8 testes passaram cobrindo os cinco IDs/labels, valor projetado,
  consumo por `resolveAttack`, perda em Vigor, isolamento, ID inválido e par
  incompleto de sessão.
- Typecheck inicialmente encontrou dependência excessiva de `Attribute`
  hidratado; o contrato foi reduzido ao shape mínimo `id/value`, sem mudar o
  comportamento e mantendo compatibilidade com `CharacterDocument` real.

## Decisões

- `createCharacterDefenseTarget` recebe a defesa explicitamente; não escolhe
  por distância, nome de poder ou texto de interface.
- O label é canônico e o valor vem exclusivamente de
  `projectCharacterDefenses`, evitando duplicar a aritmética.
- O alvo retornado tem sempre `kind: "defesa"` e continua sendo aceito pelo
  `resolveAttack` existente.
- A fábrica não muta a ficha nem a sessão e não cria aliases ou condições
  derivadas.

## Validação

- Foco: 1 arquivo / 8 testes passou.
- Suíte completa: 128 arquivos / 845 testes passou.
- `npm run type`: passou.
- `npm run lint`: 0 erros e 4 warnings preexistentes, nos arquivos já
  conhecidos (`block-navigation.js`, `prettify.js`, `sorter.js` e
  `eslint.config.mjs`).
- `npm run build`: passou; 18 rotas geradas. O warning conhecido de edge
  runtime continua presente.
- Prettier dos arquivos da fatia e `git diff --check`: passaram.

## Publication

- Commit: `ab9d4fd feat(combat-resolution): build defense targets from characters`.
- Ledger documental: incluído no commit de documentação desta fatia.
- Target: `origin/release/general`; `origin/main` permanece inalterada.

## Limites e próxima fatia

- A fábrica ainda não é chamada automaticamente por uma tela ou fluxo de
  combate; ela é um adaptador explícito para os callers.
- Requests de salvamento, seleção automática por efeito, Toughness por poderes
  e condições de `Debilitated`/`Defenseless` continuam fora desta fatia.
- Próxima investigação: aplicar a mesma fronteira explícita a alvos de
  salvamento derivados da ficha, sem confundir defesa-alvo com CD do efeito.

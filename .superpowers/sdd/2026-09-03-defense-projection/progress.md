# SDD — Projeção explícita de defesas

## Escopo

Implementar o adaptador de domínio que transforma atributos, pontos investidos
e perdas transitórias de `Enfraquecer` nas cinco defesas da ficha, mantendo o
formato persistido compatível.

## Fonte primária

- PDF em inglês: [Mutants & Masterminds Deluxe Hero's Handbook](https://drive.google.com/file/d/1cYcomJq3UV_Mszjf7L-CgR9prU2bvcM0/view?usp=drive_link), Cap. 3, pp. 109–110.
- Regra aplicada: cada defesa tem um atributo associado; a graduação base é a
  graduação desse atributo; pontos investidos elevam a defesa; alterar o
  atributo altera os traços associados.
- Interação já implementada: `Weaken` do Cap. 6, p. 186, reduz o atributo
  temporariamente e recupera pontos ao longo dos turnos.

## TDD

- RED observado em `src/modules/character-defense/domain/project-character-defenses.test.ts`:
  o import falhou porque o módulo ainda não existia.
- GREEN: o módulo passou a cobrir mapeamento, soma, perda por atributo,
  isolamento, defaults, imutabilidade observável e validação do par sessão /
  participante.
- Integração: `AdvancedStatus` passou a consumir `projectCharacterDefenses`
  para os cinco totais; os inputs continuam editando somente o investimento.

## Decisões

- Mapeamento explícito: `aparar→LUT`, `esquiva→AGI`, `fortitude→VIG`,
  `resistencia→VIG`, `vontade→PRO`.
- A perda transitória reduz `base`; `invested` continua sendo o valor da ficha;
  `total = base - weakened + invested`.
- Valores negativos são preservados; o adaptador não inventa clamp, condição
  de debilitado ou semântica de ausência de atributo.
- Sessão e participante são opcionais juntos; sem sessão a saída preserva o
  comportamento anterior.
- Não foram criados aliases por nomes traduzidos nem mudanças na economia da
  ficha.

## Validação

- Foco: 1 arquivo / 4 testes passou.
- Suíte completa: 127 arquivos / 837 testes passou.
- `npm run type`: passou.
- `npm run lint`: 0 erros e 4 warnings preexistentes, nos arquivos já
  conhecidos (`block-navigation.js`, `prettify.js`, `sorter.js` e
  `eslint.config.mjs`).
- `npm run build`: passou; 18 rotas geradas. O warning conhecido de edge
  runtime continua desabilitando static generation nessa página.
- Prettier dos arquivos novos e `git diff --check`: passaram.

## Publication

- Commit do adaptador e contrato: `dddbe97 feat(character-defense): project derived defenses`.
- Commit da integração na ficha: `8265837 refactor(status): use shared defense projection`.
- Ledger documental: incluído no commit de documentação desta fatia.
- Target: `origin/release/general`; `origin/main` permanece inalterada.

## Limites e próxima fatia

- O adaptador ainda não constrói automaticamente `CheckTarget` a partir de um
  `CharacterDocument` dentro das resoluções de combate.
- `Debilitated`, ausência de atributos, Toughness por poderes/vantagens,
  limites de PL e seleção de defesa do ataque permanecem fora desta fatia.
- Próxima investigação: adaptar um alvo de combate derivado da ficha sem
  duplicar o cálculo nem transformar nomes livres em regras implícitas.

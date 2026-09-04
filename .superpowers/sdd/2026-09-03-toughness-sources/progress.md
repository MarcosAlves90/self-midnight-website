# SDD Ledger — Fontes adicionais de Toughness

## Escopo

Projetar o valor efetivo de Toughness a partir de Vigor, investimento em
Resistência, Protection permanente e Defensive Roll ativo, reutilizando a
projeção de defesas em salvamentos, dano e tela de status.

## Fonte normativa primária

- *Mutants & Masterminds Deluxe Hero's Handbook* — PDF em inglês fornecido
  pelo usuário: Cap. 5, p. 135, e Cap. 6, p. 174.
- Defensive Roll concede bônus de Toughness igual aos graus, mas perde o
  bônus sob Vulnerável ou Indefeso.
- Protection concede +1 de Toughness por graduação e sua forma padrão é
  permanente; a variante sustentada precisa de estado de ativação.

## RED

Os testes adicionados falharam antes da implementação porque não existia
`projectCharacterToughness`, `rolamento_defensivo` não existia no catálogo e
`createCharacterSavingThrowModifier` ignorava poderes/vantagens. A projeção
isolada capturou a ausência das fontes; a regressão do adaptador capturou o
total incorreto de Resistência.

## GREEN

- Criado `projectCharacterToughness`, delegando a base para
  `projectCharacterDefenses`.
- Protection usa `getPowerEffectProfile` e soma apenas efeitos `protecao` com
  duração `permanente`, incluindo `effectOptions[effectId].rank`.
- Defensive Roll usa a vantagem canônica `rolamento_defensivo` e é suprimido
  quando a sessão contém `vulneravel` ou `indefeso` para o participante.
- O adaptador de salvamento usa a projeção completa somente em `resistencia`;
  Fortitude e Vontade continuam usando apenas suas defesas.
- A tela `AdvancedStatus` usa a mesma projeção, evitando total visual
  diferente do motor.

## Compatibilidade e limites

- Ausência de poderes/vantagens preserva o total de defesas anterior.
- `targetCharacter` continua aceitando shape mínimo; poderes e vantagens são
  opcionais.
- Protection sustentada, alternativas de poder e estado ativo/inativo não
  são presumidos.
- `indefeso` é reconhecido como ID de condição, mas nenhum fluxo atual cria
  essa condição; a produção de condições indefeso continua uma lacuna.
- Não foram inferidos objetos, equipamento, outros poderes, limites de Power
  Level ou bônus de condições não representadas.

## Validação

- Projeção e catálogo: 12 testes aprovados.
- Consumidores e regressão de dano: 32 testes aprovados.
- Suíte: 132 arquivos e 867 testes aprovados.
- `npm run type`: aprovado.
- `npm run lint`: 0 erros; 4 avisos preexistentes em utilitários/configuração.
- `npm run build`: aprovado; 18 rotas geradas e aviso conhecido de Edge
  Runtime.
- Prettier: arquivos da fatia formatados.
- `git diff --check`: aprovado.

## Publicação

- Implementação e testes: `6567120` — `feat(character-defense): project toughness sources`.
- Ledger e encerramento do plano: incluído no commit de documentação desta
  fatia.

## Próxima investigação

Modelar a origem de `Indefeso` no fluxo de condições e verificar fontes de
Toughness fora da ficha básica, principalmente poderes alternativos/sustained,
sem ativá-los implicitamente enquanto o estado operacional não existir.

# Task 5 Report: integrar relatório e edição de vantagens ao contexto de status

## Status

Implementado.

## Arquivos alterados

- `src/contexts/CharacterSheetContext.tsx`
- `src/components/pages/status/advanced-status/advanced-status.tsx`
- `src/components/pages/status/status-page-content.tsx`
- `src/components/pages/status/advantages/index.tsx`
- `src/components/pages/status/advantages/advantage-list.tsx`
- `src/components/pages/status/advantages/advantage-card.tsx`
- `src/components/pages/status/advantages/advantages.test.tsx`

## RED

Teste criado primeiro em `src/components/pages/status/advantages/advantages.test.tsx`.

Quebras que o teste cobre:

- A seção de vantagens precisa renderizar nome, categoria, graus, custo, resumo e controles acessíveis.
- Vantagem desconhecida precisa permanecer renderizada e sinalizada.
- Estado vazio precisa continuar com controles de seleção por catálogo.
- Busca/filtro e helpers de edição precisam retornar dados imutáveis com IDs estáveis e limites de graus.
- Status precisa inserir vantagens na página e exibir saldo/violações vindos do relatório de domínio compartilhado.

Comando RED inicial:

```bash
npm test -- --run src/components/pages/status/advantages/advantages.test.tsx
```

Saída relevante:

```text
FAIL src/components/pages/status/advantages/advantages.test.tsx
Error: Failed to load url ./index ... Does the file exist?
Test Files 1 failed (1)
Tests no tests
```

Após criar a implementação mínima, houve uma falha de expectativa no teste: o fixture usado para orçamento tinha saldo correto `15 - 21 - 6 = -12`, mas o teste esperava `-11`. Corrigi o valor esperado para manter expectativa derivada manualmente.

## GREEN

Implementação entregue:

- `CharacterSheetContext` agora expõe `buildReport: CharacterBuildReport | null`, calculado por `validateCharacterBuild` a partir do estado atual de atributos, defesas, perícias, vantagens e poderes.
- `AdvancedStatus` deixou de calcular localmente orçamento/categorias e passou a consumir `buildReport.budget` e `buildReport.violations`.
- Defesas preservam botões de rolagem e apresentação existente; violações de limite de pares agora vêm do relatório de domínio. O aviso legado de disparidade de defesas foi mantido como apresentação existente.
- Nova seção `AdvantagesSection` foi inserida em `StatusPageContent`, no mesmo nível visual de perícias e poderes.
- Nova UI de vantagens cobre busca, filtro por categoria, seleção do catálogo, estado vazio, total de PP, cards, notas, remoção e aviso para vantagem desconhecida preservada.
- Helpers puros em `advantage-list.tsx` cobrem criação de instância com ID estável via factory, alteração de graus com `ranked/maxRanks`, notas e remoção.

## Comandos e resultados

Focado:

```bash
npm test -- --run src/components/pages/status/advantages/advantages.test.tsx
```

Resultado final:

```text
Test Files 1 passed (1)
Tests 8 passed (8)
```

Typecheck:

```bash
npm run type
```

Resultado final:

```text
tsc --noEmit
exit 0
```

Lint nos arquivos alterados:

```bash
npx eslint --max-warnings=0 src/contexts/CharacterSheetContext.tsx src/components/pages/status/advanced-status/advanced-status.tsx src/components/pages/status/status-page-content.tsx src/components/pages/status/advantages/index.tsx src/components/pages/status/advantages/advantage-list.tsx src/components/pages/status/advantages/advantage-card.tsx src/components/pages/status/advantages/advantages.test.tsx
```

Resultado final:

```text
ESLint: No issues found
```

Suíte completa:

```bash
npm test
```

Resultado final:

```text
Test Files 39 passed (39)
Tests 127 passed (127)
```

Lint global:

```bash
npm run lint
```

Resultado final:

```text
ESLint: 1 errors, 4 warnings in 5 files
```

Ocorrências globais fora do write set desta task:

- `coverage/lcov-report/block-navigation.js`: warning `core`, linha 1, unused eslint-disable.
- `coverage/lcov-report/prettify.js`: warning `core`, linha 1, unused eslint-disable.
- `coverage/lcov-report/sorter.js`: warning `core`, linha 1, unused eslint-disable.
- `eslint.config.mjs`: warning `import/no-anonymous-default-export`, linha 3.
- `src/contexts/character-sheet-advantages.test.tsx`: error `react-hooks/globals`, linha 45, reassignment de `latestProbe` durante render.

Whitespace:

```bash
git diff --check
```

Resultado final:

```text
exit 0
```

## Self-review

- Fonte única: orçamento e categorias em `AdvancedStatus` vêm de `buildReport.budget`; o arquivo não mantém mais `attributesSpent`, `skillsSpent`, `powersSpent` nem `calculatePowerTotalCost`.
- Vantagens desconhecidas: `getAdvantageDefinition` pode retornar `undefined`; o card usa `advantageId` como nome, exibe mensagem de revisão e mantém notas/graus da instância.
- Graus: alterações passam por helper que trava não ranqueadas em 1, respeita `maxRanks` quando definido e mantém mínimo 1.
- Persistência: a UI chama `updateAdvantages` com updater funcional; não toca Firebase diretamente.
- Escopo: não criei rota, não acoplei à galeria, não alterei `extraPoints` nem Pontos Heroicos.
- Docs não commitados em `docs/superpowers/specs/...` e `docs/superpowers/plans/...` foram preservados fora do stage.

## Preocupações e limitações

- O ambiente de teste é `node` e não há Testing Library instalada. Por isso, interações reais de DOM/React não foram exercitadas por clique/digitação; a cobertura de interação ficou nos helpers puros que produzem as listas encaminhadas para `updateAdvantages` e no markup estático acessível.
- O lint global continua falhando por itens existentes fora do write set. O lint restrito aos arquivos alterados passou.

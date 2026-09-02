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

## Fix Round 1

### Review lido

Base de revisão considerada:

- Prompt da rodada: High stale filtered selector; Medium duplicated cost rule; Medium interaction/regression coverage.
- `.superpowers/sdd/2026-09-02-character-economy/progress.md`: registra Task 5 não aprovada pelos mesmos três achados.
- `.superpowers/sdd/2026-09-02-character-economy/review-a526e15..b4323fc.diff`: diff revisado mostra `selectedDefinitionId`, add sem validação contra lista filtrada e soma local de `advantage.ranks`.

### RED

Adicionei regressões antes da correção em `src/components/pages/status/advantages/advantages.test.tsx`.

Quebras cobertas:

- Total em vantagens deve renderizar `budget.spentByCategory.advantages` do relatório, não a soma local de `ranks`.
- Seleção obsoleta deve reconciliar para a primeira definição visível ou `""` quando não houver opções.
- Add deve criar instância apenas a partir da seleção visível reconciliada e não inserir nada quando a lista filtrada estiver vazia.

Comando RED:

```bash
npm test -- --run src/components/pages/status/advantages/advantages.test.tsx
```

Saída relevante:

```text
FAIL src/components/pages/status/advantages/advantages.test.tsx
3 failed | 7 passed (10)
expected markup to contain '9 PP'
reconcileVisibleAdvantageSelection is not a function
createVisibleAdvantageAddition is not a function
```

### GREEN

Correções aplicadas:

- `reconcileVisibleAdvantageSelection` escolhe a seleção atual apenas se ela estiver em `filteredDefinitions`; caso contrário usa a primeira definição visível ou `""`.
- `createVisibleAdvantageAddition` usa essa reconciliação e retorna a lista original quando não há definição visível.
- `AdvantageList` reconcilia seleção nos handlers de busca/categoria, renderiza o `select` com a seleção visível e o add usa a decisão visível filtrada.
- `AdvantageList` removeu a soma local de `advantages.reduce(...)`; agora recebe `advantagePointCost`.
- `AdvantagesSection` passa `buildReport?.budget.spentByCategory.advantages ?? 0` para manter renderização estável enquanto o relatório ainda não existe.

### Comandos e resultados

Focado:

```bash
npm test -- --run src/components/pages/status/advantages/advantages.test.tsx
```

Resultado final:

```text
Test Files 1 passed (1)
Tests 10 passed (10)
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

Lint nos arquivos alterados da rodada:

```bash
npx eslint --max-warnings=0 src/components/pages/status/advantages/index.tsx src/components/pages/status/advantages/advantage-list.tsx src/components/pages/status/advantages/advantages.test.tsx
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
Tests 129 passed (129)
```

Lint global:

```bash
npm run lint
```

Resultado final:

```text
ESLint: 1 errors, 4 warnings in 5 files
```

Ocorrências globais fora do write set desta rodada:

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

### Self-review

- A seleção filtrada não pode mais adicionar vantagem escondida por busca/categoria: o `select`, o estado reconciliado e o helper de add usam a mesma lista visível.
- O total agregado de vantagens vem do relatório de domínio compartilhado; a soma local foi removida de `AdvantageList`.
- A cobertura foi fortalecida dentro da limitação atual sem Testing Library: a decisão de seleção/add é testada em helpers puros e a renderização do total do relatório é testada por markup estático.
- Docs não commitados em `docs/superpowers/specs/...` e `docs/superpowers/plans/...` continuam preservados fora do stage.

### Preocupações

- Ainda não há teste de clique/digitação real porque o ambiente não inclui Testing Library nem DOM test runner. A cobertura adicionada testa a lógica exata usada pelo componente, mas não simula eventos no navegador.
- O lint global segue bloqueado por itens pré-existentes fora do escopo desta rodada; o lint restrito aos arquivos alterados passou.

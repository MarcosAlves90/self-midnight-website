# Task 2 Report: Tornar vantagens parte do modelo persistido e da hidratação legada

## Status

Implementado e validado.

## RED

Comando:

```bash
npm test -- --run src/lib/mappers/character-mapper.test.ts src/contexts/character-sheet-advantages.test.tsx
```

Output relevante:

```text
Test Files  2 failed (2)
Tests  4 failed (4)

mapFirestoreToCharacter advantages > hydrates legacy documents without advantages as an empty list
expected undefined to deeply equal []

mapFirestoreToCharacter advantages > preserves persisted advantage instances without catalog coupling
expected undefined to deeply equal [ Array(1) ]

CharacterSheetProvider advantages > hydrates selected character advantages into sheet state
expected [] to deeply equal [ { id: 'advantage-1', ... } ]

CharacterSheetProvider advantages > marks only changed advantages dirty and skips equal content
latestProbe?.updateAdvantages is not a function
```

Observacao: o primeiro teste de contexto usou `renderToStaticMarkup` com providers mockados, conforme padrao existente. O teste de dirty/autosave foi ajustado durante o ciclo porque `renderToStaticMarkup` nao executa updates de estado disparados apos o render; a cobertura ficou no helper real usado por listas, com a chave `advantages`.

## GREEN

Implementacao:

- `CharacterDocument` agora possui `advantages: AdvantageInstance[]`.
- `CharacterSheetState` e `CharacterSheetContextType` agora expõem `advantages` e `updateAdvantages`.
- `mapFirestoreToCharacter` hidrata documentos legados com `data.advantages ?? []` e preserva instancias persistidas sem consultar catalogo.
- `buildCharacterFingerprint` inclui `advantages`.
- Sincronizacao/merge do `CharacterSheetProvider` inclui `advantages`, preservando valor local quando o campo esta dirty.
- `updateAdvantages` usa o mesmo `applyListSectionUpdate` de listas/poderes.
- Construtores/fixtures diretamente exigidos pelo typecheck receberam `advantages: []`.

Comando:

```bash
npm test -- --run src/lib/mappers/character-mapper.test.ts src/contexts/character-sheet-advantages.test.tsx
```

Output:

```text
Test Files  2 passed (2)
Tests  5 passed (5)
```

## Validacao

Comando:

```bash
npm run type
```

Output:

```text
> tsc --noEmit
```

Comando:

```bash
npm test
```

Output:

```text
Test Files  35 passed (35)
Tests  102 passed (102)
```

Comando:

```bash
git diff --check
```

Output:

```text
sem output
```

## Arquivos Alterados

- `src/lib/types/character.ts`
- `src/lib/mappers/character-mapper.ts`
- `src/contexts/CharacterSheetContext.tsx`
- `src/lib/mappers/character-mapper.test.ts`
- `src/contexts/character-sheet-advantages.test.tsx`
- `src/components/pages/gallery/new-character-form.tsx`
- `src/components/pages/gallery/character-card.test.tsx`
- `src/components/pages/gallery/character-gallery-export.test.ts`
- `src/lib/character-exchange/export.test.ts`
- `src/lib/character-exchange/validate.ts`
- `src/services/repository/character-repo.test.ts`
- `src/services/repository/local-character-repo.test.ts`

## Self-Review

- Escopo mantido na persistencia/hidratacao/modelo de ficha; nenhuma economia, UI de vantagens ou exchange de vantagens foi implementado.
- O contexto depende apenas do tipo `AdvantageInstance`; nao importa catalogo nem valida IDs de catalogo, preservando extensoes desconhecidas.
- `applyListSectionUpdate` continua evitando dirty/autosave para conteudo equivalente via fingerprint.
- Troca de personagem usa `createSheetStateFromDocument`, entao `advantages` nao e omitido ao resetar estado por novo personagem.
- Refresh/sync com mesmo personagem inclui `advantages` no fingerprint e no merge por dirty field.
- As alteracoes preexistentes em `docs/superpowers/specs/2026-09-02-character-economy-design.md` e `docs/superpowers/plans/2026-09-02-character-economy.md` foram preservadas e nao devem entrar no commit.

## Preocupacoes

- `CharacterImportFields` deriva de `CharacterData`; por isso o typecheck exigiu `advantages` tambem no caminho de importacao. Mantive `advantages: []` em `validate.ts`, sem implementar export/import real de vantagens nesta task.
- Para testar dirty/autosave sem biblioteca de DOM, exportei `applyListSectionUpdate` e `buildCharacterFingerprint`. Isso amplia um pouco a superficie exportada do contexto, mas manteve o teste focado em comportamento real e sem dependencias novas.
- A execucao de testes emite warnings existentes do ambiente: Vite CJS Node API deprecated e `module.register()` deprecated.

# Plano: estado de encontro — iniciativa e turnos

> Execute com SDD/TDD. Cada tarefa começa pelo teste que falha, usa implementador novo, passa por revisão independente e termina em commit pequeno.

## Task 1: contrato e transições do encontro

**Arquivos:**

- Criar `src/modules/encounter-state/domain/types.ts`.
- Criar `src/modules/encounter-state/domain/encounter-state.ts`.
- Criar `src/modules/encounter-state/domain/encounter-state.test.ts`.

**Produz:** `EncounterParticipant`, `EncounterState`, `EncounterEvent`, `createEncounterState` e `applyEncounterEvent`.

**Casos TDD:**

- criação com id válido e estado vazio;
- ordenação por iniciativa, desempate e ID;
- rejeição de IDs/rótulos vazios e números inválidos;
- adicionar, alterar iniciativa e remover antes do início;
- impedir alterações do roster após o início;
- iniciar com primeiro ativo e rodada 1;
- rejeitar início sem participantes e avanço antes do início;
- avançar participante e iniciar nova rodada ao cruzar o fim;
- início repetido e remoção ausente idempotentes;
- não mutar estado/eventos/dados aninhados.

**Validação:**

```bash
npm test -- --run src/modules/encounter-state/domain/encounter-state.test.ts
```

**Commit:** `feat(encounter-state): add initiative and turn transitions`

## Task 2: barrel público e documentação

**Arquivos:**

- Criar `src/modules/encounter-state/index.ts`.
- Criar `src/modules/encounter-state/index.test.ts`.
- Atualizar `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/04 Gaps - Combate, Condições e Recursos De Sessão.md`.
- Atualizar `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/05 Gaps - Poderes, Limites e Resolução.md`.
- Atualizar `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/10 Backlog Priorizado - Plataforma M&M.md`.

**Casos TDD/documentação:**

- barrel expõe funções e tipos sem caminhos internos;
- notas registram evidência, limites e próximos gaps com links Obsidian preservados.

**Commit de código:** `feat(encounter-state): expose public encounter API`

**Commit de notas:** `docs(encounter-state): record initiative slice`

## Verificação final

```bash
npm run type
npm run lint
npm test -- --run
npm run build
git diff --check origin/release/general..HEAD
```

O push desta fatia depende de autorização posterior; o push solicitado nesta rodada foi o da fatia de consequências anterior.

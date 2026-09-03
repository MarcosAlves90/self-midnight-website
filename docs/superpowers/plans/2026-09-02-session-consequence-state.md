# Plano: estado de consequências de sessão

> Execute este plano com SDD/TDD. Cada tarefa deve começar pelo teste que falha, usar um implementador novo, passar por revisão focada e terminar em commit pequeno.

## Task 1: contrato e transições básicas

**Arquivos:**

- Criar `src/modules/session-state/domain/types.ts`.
- Criar `src/modules/session-state/domain/session-state.ts`.
- Criar `src/modules/session-state/domain/session-state.test.ts`.

**Produz:** `SessionState`, `SessionEvent`, `ConditionInstance`, `applySessionEvent` e `createSessionState`.

**Casos TDD:**

- estado inicial sem participantes;
- aplicação de condição preservando origem, componentes, estágio e duração;
- duas instâncias da mesma condição coexistindo;
- remoção existente e remoção idempotente;
- registro de dano/fadiga criando participante e acumulando valores;
- rejeição de identificador vazio, componentes inválidos, estágio/quantidade inválidos;
- estado original permanece intacto.

**Validação:**

```bash
npm test -- --run src/modules/session-state/domain/session-state.test.ts
```

**Commit:** `feat(session-state): add consequence state transitions`

## Task 2: duração e contrato público

**Arquivos:**

- Modificar `src/modules/session-state/domain/session-state.ts`.
- Modificar `src/modules/session-state/domain/session-state.test.ts`.
- Criar `src/modules/session-state/index.ts`.
- Criar `src/modules/session-state/index.test.ts`.

**Produz:** `advanceConditionDurations` e barrel público.

**Casos TDD:**

- duração de 3 rodadas vira 2 sem mutar a entrada;
- duração de 1 rodada remove a condição;
- cena, recuperação e permanente permanecem;
- importação pública expõe funções e tipos sem importar caminhos internos.

**Validação:**

```bash
npm test -- --run src/modules/session-state
```

**Commit:** `feat(session-state): advance temporary conditions`

## Task 3: documentação do gap e integração de qualidade

**Arquivos:**

- Atualizar `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/04 Gaps - Combate, Condições e Recursos De Sessão.md`.
- Atualizar `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/05 Gaps - Poderes, Limites e Resolução.md`.
- Atualizar `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/10 Backlog Priorizado - Plataforma M&M.md`.

**Conteúdo:**

- regra do livro em paráfrase e páginas;
- evidência dos arquivos implementados e comandos de validação;
- distinção entre estado declarativo entregue e regras de consequência ainda ausentes;
- links Obsidian preservados.

**Commit:** `docs(session-state): record consequence state slice`

## Verificação final

```bash
npm run type
npm run lint
npm test -- --run
npm run build
git diff --check origin/release/general..HEAD
```

Não fazer push nesta fatia sem autorização explícita posterior; o push solicitado nesta rodada cobre o resolvedor já concluído.

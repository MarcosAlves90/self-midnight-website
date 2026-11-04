# Plano: scheduler persistente de outcome Homing Affliction

## Fatia

Integrar a união outcome-aware do retry Homing multi-alvo ao avanço de turno,
mantendo o contrato legado e a persistência de schedules.

## Passos TDD

1. **RED** — ampliar `advance-encounter-turn.test.ts` com uma ficha que não
   possui a habilidade de Will, um schedule persistido e uma rolagem de ataque;
   afirmar falha automática, uma única rolagem, nenhuma condição, novo campo
   preenchido e schedule consumido sem requeue.
2. **GREEN** — adaptar o processador genérico de grupos para receber um
   extrator de próximo request; usar o executor outcome-aware somente para
   Affliction; coletar o novo campo e projetar resultados resolvidos no campo
   legado.
3. **REFACTOR** — preservar agrupamento, IDs e os caminhos Damage/Weaken;
   atualizar barrel/tipos somente se necessário e formatar os arquivos tocados.
4. **Verificação** — foco, regressão encounter/power, suíte, typecheck, lint,
   Prettier, build e diff check.

## Arquivos previstos

- `src/modules/encounter-session-state/domain/advance-encounter-turn.ts`
- `src/modules/encounter-session-state/domain/advance-encounter-turn.test.ts`
- `docs/superpowers/specs/2026-09-07-homing-affliction-scheduler-outcome-design.md`

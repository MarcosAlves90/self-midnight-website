# Plano: janela de ponto heroico para Esforço Extra

## Execução TDD

- [x] adicionar teste do evento que cancela uma unidade pendente;
- [x] adicionar teste de uma pendência cancelada no avanço do turno;
- [x] adicionar teste de duas pendências, no-op sem pendência e saldo vazio;
- [x] executar RED e registrar as falhas;
- [x] implementar evento e opção explícita no orquestrador;
- [x] executar GREEN e validar `fatigueApplied`/`extraEffortFatigueRecovered`;
- [x] rodar regressão completa, typecheck, lint, build, Prettier e diff check;
- [x] atualizar o vault Obsidian e os índices;
- [x] fazer commit e push em `origin/release/general`.

## Invariantes

- no máximo uma unidade pendente é cancelada por decisão;
- o ponto heroico só é consumido quando existe pendência;
- a fila restante segue o mesmo executor de progressão;
- a entrada permanece imutável;
- nenhum relógio é inventado no estado de sessão.

# SDD — Sustained em Concentration Nullify

## Autoridade

- Fonte primária: _Mutants & Masterminds Deluxe Hero's Handbook_, Cap. 6,
  p. 174, PDF em inglês fornecido pelo usuário.
- A regra `Sustained` de Nulificar diz que, quando aplicada a `Concentration
Nullify`, manter os efeitos contra-atacados suprimidos custa apenas uma ação
  livre por turno, por `+1 ponto por graduação`.
- `Concentration Nullify` continua sendo a regra de manutenção e reativação da
  p. 173; esta fatia altera somente o tipo da ação de manutenção.

## Gap observado

- O ledger `PowerNullifyConcentration` não registra o custo de manutenção.
- `executePowerNullifyConcentrationMaintenance` sempre emite uma ação padrão,
  embora o domínio de encontros já aceite ação livre sem consumir as ações
  padrão/movimento.
- Inferência de produto: o token serializável precisa carregar a exceção, pois
  a manutenção não recebe o `Power` original.

## Decisão

- Adicionar `sustentado-nulificar` ao catálogo como extra específico de
  Nulificar, `+1` por graduação, sem `isFlat`.
- Adicionar ao ledger o marcador opcional `maintenanceActionType?: "free"`.
  Ausência significa ação padrão para preservar tokens legados; o executor
  nunca aceita outros tipos nesse campo.
- Ao criar o ledger, gravar o marcador somente quando o poder tiver tanto
  `concentracao-nulificar` quanto `sustentado-nulificar`.
- A manutenção usa o marcador e continua exigindo o turno correto, a cena
  correta e a sequência de manutenção. Reativação e oposição não mudam.

## Invariantes e limites

- `Sustained` não transforma Nulificar instantâneo em Concentration por si só;
  sem `concentracao-nulificar`, nenhum ledger de manutenção é criado.
- Tokens sem marcador continuam produzindo ação padrão.
- Ação livre não altera os saldos de ação existentes; o evento continua sendo
  retornado para replay/observabilidade.
- Área, Selective, Randomize, UI, persistência externa e descoberta automática
  de poderes ficam fora desta fatia.

## Aceitação

1. O catálogo expõe o extra específico com custo `+1` por graduação.
2. Um Nullify com Concentração e Sustentado cria token com manutenção livre.
3. A manutenção desse token retorna `actionType: "free"` e preserva ações
   padrão/movimento.
4. Um token legado sem marcador continua usando `actionType: "standard"`.
5. Marcador inválido falha antes de aplicar evento.
6. Testes focados, regressão, typecheck, lint, build, Prettier e diff check
   passam antes da publicação.

## Evidência de entrega

- RED: 4 testes falharam antes da produção: catálogo, constante pública,
  marcador do ledger e validação do marcador.
- GREEN: 3 arquivos e 59 testes focados passaram; a regressão passou com 178
  arquivos e 1.416 testes.
- Gates: `npm run type`, `npm run lint` (0 erros e 4 avisos preexistentes),
  `npm run build` (18/18 páginas), Prettier e `git diff --check` passaram.
- Publicação: implementação e testes foram publicados em
  `origin/release/general` no commit `8f8d0ca`.

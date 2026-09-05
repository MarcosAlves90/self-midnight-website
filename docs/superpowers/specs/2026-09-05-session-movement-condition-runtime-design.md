# Runtime de Movimento das Condições — Especificação

## Objetivo

Projetar a projeção de movimento que falta ao estado de sessão para que as condições compostas do Mutantes & Malfeitores não percam seus efeitos de deslocamento quando são persistidas como um único `conditionId`.

## Fonte normativa

- PDF primário em inglês, Capítulo 1, pp. 17–19:
  - `Hindered` reduz o deslocamento à metade, isto é, –1 no rank de velocidade.
  - `Immobile` remove a velocidade de movimento e impede o deslocamento.
  - `Fatigued` é `Hindered`.
  - `Exhausted` é `Impaired` e `Hindered`.
  - `Prone` e `Staggered` são `Hindered`.
  - `Paralyzed` é `Immobile` e ainda permite ações puramente mentais.
- A regra de `Restrained` depende do contexto: pode ser `Hindered` ou `Immobile` conforme a âncora/agente da contenção. Sem esse fato no modelo atual, não haverá inferência automática para esse ID.

## Diagnóstico do código atual

- `src/modules/session-state/domain/condition-implications.ts` só centraliza as implicações de `Incapacitated`/`Dying`.
- `getSessionActionRestriction` já conhece `Tonto` e as condições que impedem qualquer ação, mas `Abatido` não deriva a parte `Dazed` de `Staggered`.
- Não existe projeção de movimento no módulo de sessão nem um executor de geometria/deslocamento que possa ser chamado com segurança.
- O catálogo de Aflição já usa os IDs `impedido`, `exausto`, `imovel`, `caido`, `atordoado`, `paralisado` e `incapacitado`; portanto a projeção deve reconhecer esses IDs, mais aliases ingleses estáveis, sem migrar dados.

## Decisão

1. Estender o catálogo puro de `condition-implications.ts` com duas listas e predicados:
   - `HINDERED_CONDITION_IDS` para `impedido`, `fatigado`, `exausto`, `caido` e `abatido`, com aliases ingleses.
   - `IMMOBILE_CONDITION_IDS` para `imovel` e `paralisado`, com aliases ingleses.
2. Criar `getSessionMovementRestriction(session, participantId)` com o retorno fechado `normal | hindered | immobile`.
3. Dar precedência a `immobile` sobre `hindered`, independentemente da ordem do ledger, reproduzindo a regra de que `Immobile` supersede `Hindered`.
4. Fazer `Abatido` também projetar a restrição de ação `dazed`, porque `Staggered` é `Dazed + Hindered`; a parte de movimento ficará na nova projeção.
5. Exportar a API pelo barrel de `session-state` para adapters futuros e testes, sem criar estado derivado persistido, eventos novos, cálculo de distância, bloqueio de toda ação `move` ou UI.

## Invariantes

- A consulta é pura: não muta sessão, participante ou condições.
- Participante ausente e participante sem condições retornam `normal`.
- Uma condição desconhecida nunca produz limitação por aproximação textual.
- `Immobile` vence `Hindered`; várias condições `Hindered` não acumulam redução além de uma unidade sem uma regra explícita futura.
- `Paralyzed` só produz `immobile` nesta fatia. A restrição de ações físicas versus mentais exige um contrato de ação que o motor ainda não possui e permanece explicitamente fora do escopo.
- `Restrained` não é inferido sem dados de âncora/autoridade; o chamador deverá fornecer essa decisão quando o modelo suportá-la.

## Critérios de aceitação

- Cada ID português e alias inglês documentado tem teste do predicado correspondente.
- `getSessionMovementRestriction` cobre normal, `hindered`, `immobile`, precedência e participante inexistente.
- `getSessionActionRestriction` retorna `dazed` para `abatido` e preserva a precedência existente de `stunned`.
- O barrel público expõe os novos predicados, listas, tipo e consulta.
- A suíte focada, regressão, typecheck, lint, build, Prettier e `git diff --check` passam antes da publicação.

## Não objetivos

- Movimento em mapa, alcance, deslocamento diagonal, cobertura, linha de efeito, velocidade da ficha ou geometria de Área.
- Converter a condição composta em várias instâncias persistidas.
- Inferir `Restrained`, `Bound`, `Blind`, sentidos ou penalidades de perícia.
- Permitir automaticamente ações mentais para `Paralyzed` antes de existir classificação física/mental das ações.

## Riscos e mitigação

- **Risco:** um adapter interpretar `immobile` como proibição de qualquer ação `move`.
  **Mitigação:** a API se chama `MovementRestriction`; sua documentação e testes não alteram `consumeEncounterAction`, pois o livro permite ações não locomotoras.
- **Risco:** IDs antigos em inglês divergirem do catálogo português.
  **Mitigação:** aliases são constantes explícitas e só ampliam leitura; nenhum dado é reescrito.
- **Risco:** chamar `Abatido` de `dazed` sem expor `hindered`.
  **Mitigação:** a condição aparece simultaneamente nos catálogos de ação e movimento, com testes independentes.

## Referências

- [[_Pesquisa - Session Movement Condition Runtime]]
- [[04 Gaps - Combate, Condições e Recursos De Sessão]]
- [[02 Mapa De Cobertura Atual]]
- [[10 Backlog Priorizado - Plataforma M&M]]
- [[_Tarefas - Desenvolvimento M&M]]

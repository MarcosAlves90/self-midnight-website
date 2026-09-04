# Multiattack + Weaken + Secondary Effect — Design Spec

## Objetivo

Permitir que um poder com `Multiattack`, `Weaken` e `Secondary Effect` gere uma resistência secundária independente para cada alvo atingido, sem repetir a jogada de ataque e sem consumir uma nova ação no turno posterior.

## Fonte primária e regra

- **Mutants & Masterminds Deluxe Hero’s Handbook**, PDF em inglês fornecido pelo usuário.
- Weaken: Cap. 6, p. 186 impressa (p. 187 física do PDF). É um ataque corpo a corpo; após acertar, o alvo faz Fortitude ou Will contra `10 + rank`; em falha perde pontos iguais à diferença entre o resultado e a CD, limitado ao rank do efeito.
- Multiattack: Cap. 6, p. 195 impressa (p. 196 física do PDF). Em múltiplos alvos há uma jogada de ataque por alvo; errar um alvo não impede as jogadas restantes.
- Secondary Effect: Cap. 6, p. 196 impressa (p. 197 física do PDF). Um efeito instantâneo afeta o alvo novamente no round seguinte, no fim do turno do atacante; a resistência é normal e não há uma nova jogada de ataque. Efeitos secundários não se acumulam.

## Estado atual e gap

O módulo `execute-power-attack-multiattack-weaken.ts` já compõe ataques independentes, resistências e aplicação de `Weaken`, mas ignora o modificador `efeito-secundario`. Já existem executores e agendamento para `Secondary Effect` de `Damage` e `Affliction`, porém não existe uma representação de `Secondary Weaken` nem seu disparo no avanço do turno.

## Decisão de design

1. Criar um executor puro de resistência secundária:

   ```ts
   export interface SecondaryWeakenRequest extends PowerAttackWithWeakenRequest {
     initialTurnKey: string;
   }

   export function executeSecondaryPowerAttackWithWeaken(
     session: SessionState,
     request: SecondaryWeakenRequest,
     rollD20?: D20Roller,
   ): SecondaryPowerAttackWithWeakenResult;
   ```

   Ele valida `efeito-secundario`, deriva o rank completo do perfil do efeito, chama `resolvePowerWeakenAfterHit` e não chama o executor de ataque nem altera os orçamentos de ação.

2. Estender `PowerMultiattackWeakenResult` com `secondaryWeakens`. Para cada hit, registrar uma `SecondaryWeakenRequest` com o alvo, trait, modificadores de resistência, rank implícito no poder e chave `${round}:${actorId}`. Para cada miss, não criar agendamento.

3. Corrigir o ledger de Weaken para permitir a mesma origem de poder/efeito/traço em participantes diferentes. A unicidade é necessária dentro do participante, mas a aplicação de eventos não deve rejeitar o mesmo identificador lógico em outro alvo, pois Multiattack pode atingir vários alvos com o mesmo traço.

4. Estender `advanceEncounterTurn` com `secondaryWeakenResistances` e `rollSecondaryWeaken`. A fila é indexada pelo participante cujo turno terminou, executada uma vez nesse momento e encadeada com o estado de sessão retornado pelos efeitos secundários anteriores.

5. Não implementar nesta fatia persistência automática da fila, coalescência de efeitos secundários ou integração com UI/encounter builder. Essas responsabilidades continuam explícitas nas bordas existentes e serão tratadas em fatias próprias.

## Invariantes

- Um miss nunca cria resistência secundária.
- Cada hit de Multiattack tem sua própria resistência inicial e sua própria resistência secundária.
- O mesmo poder/efeito/traço pode manter um ledger independente em cada participante atingido.
- A resistência secundária usa o rank integral do efeito, não um rank reduzido pelo número de alvos.
- A resistência secundária não repete ataque, não consome ação e não altera iniciativa.
- `Progressiva` e `Concentração` continuam rejeitadas no caminho Multiattack + Weaken, pois não têm composição definida nesta fatia.
- O estado de sessão é imutável por transição; resultados posteriores recebem a sessão anterior já atualizada.
- A fila deve ser validada contra o participante/ator correspondente antes de qualquer rolagem.

## Fora de escopo e incertezas

- A regra do livro diz que Secondary Effects não se acumulam. Esta fatia preserva a fila explícita e não adiciona deduplicação, pois a camada de domínio ainda não possui uma identidade persistente de efeito secundário para mesclar com segurança.
- O agendamento é retornado ao chamador; a persistência em ficha/encounter será investigada separadamente.

## Critérios de aceite

- Executor secundário resolve uma resistência de Weaken sem ataque e aplica a perda correta.
- Executor rejeita uma requisição sem `efeito-secundario` antes de rolar.
- Composição multi-alvo agenda somente os hits e mantém a ordem dos alvos.
- Avanço de turno executa a fila do ator cujo turno acabou, mantém os orçamentos de ação e encadeia a sessão.
- Testes focados, suíte completa, typecheck, lint, build e `git diff --check` passam.

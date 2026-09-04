# Single-target Secondary Effect — Affliction e Weaken — Design Spec

## Objetivo

Completar `Secondary Effect` nos ataques unitários de `Affliction` e `Weaken`, permitindo transportar a resistência atrasada e a agenda comum sem criar uma nova ação.

## Fonte primária e regra

- **Mutants & Masterminds Deluxe Hero's Handbook**, PDF em inglês fornecido pelo usuário.
- Cap. 6, p. 196 impressa (folha física 197): qualquer efeito de duração instantânea com `Secondary Effect` afeta imediatamente e novamente na rodada seguinte, ao fim do turno do atacante, com resistência normal e sem novo ataque; a mesma origem não acumula efeitos secundários.

## Evidência do gap

Os executores de ataque unitário de `Affliction` e `Weaken` resolvem ataque e resistência inicial e já possuem caminhos Homing, mas seus resultados não expõem `Secondary Effect`. Os executores secundários já existentes só eram alcançáveis pelos compositores Multiattack/Split.

## Decisão de design

1. Após um hit unitário, criar o request secundário com os dados da mesma utilização, alvo, save/stages ou traço, e `initialTurnKey` da rodada do ataque.
2. Expor `secondaryEffect` e um `secondaryEffectSchedule` opcional em cada resultado. O schedule reutiliza o ledger comum e permite adoção incremental.
3. Manter misses sem efeito secundário. Homing continua retornando sua continuação em misses; quando a retentativa acerta, o resultado passa a carregar a agenda.
4. Preservar requests e resultados anteriores; a nova saída é aditiva e o delayed executor continua sem ataque/ação.

## Invariantes

- O efeito imediato continua sendo resolvido uma vez.
- O delayed request usa a mesma resistência normal e a mesma origem do ataque.
- O vencimento é o próximo turno do atacante e o ledger comum governa consumo/não-acúmulo.
- A ação inicial e uma eventual retentativa Homing não são duplicadas pelo efeito secundário.

## Fora de escopo

- Alterar a regra de Homing, persistência durável, replay, UI, Área, geometria ou autorização.
- Criar Secondary Effect para efeitos não instantâneos ou para poderes sem o extra.

## Critérios de aceite

- Testes unitários cobrem hit/miss, request, schedule e ausência do extra.
- Testes Homing cobrem retentativa que acerta carregando a agenda.
- Suíte, typecheck, lint, Prettier, build e diff check passam.

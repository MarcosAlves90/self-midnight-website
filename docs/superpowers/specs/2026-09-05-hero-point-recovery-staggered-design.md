# Design: Hero Point Recover para Staggered

## Fonte normativa

- PDF primário em inglês fornecido pelo usuário, _Mutants & Masterminds Deluxe Hero's Handbook_, Cap. 1, pp. 17-18: condições combinadas podem ser resolvidas individualmente; Staggered representa Dazed + Hindered e remover Dazed deixa apenas Hindered.
- Mesma fonte, Cap. 1, p. 20: Recover remove Dazed, Fatigued ou Stunned imediatamente e converte Exhausted em Fatigued.

## Problema

O motor já reconhece `abatido` e `staggered` como condições compostas para as restrições de ação e movimento, mas `executeHeroPointRecovery` rejeita esses aliases. Isso impede a aplicação da regra de resolução individual do livro: recuperar o componente Dazed sem remover o componente Hindered.

## Contrato

- `executeHeroPointRecovery` aceita `abatido` e `staggered` como condições recuperáveis compostas.
- Ao recuperar `abatido`, a instância é substituída por `impedido` (`Impedido`); ao recuperar `staggered`, é substituída por `hindered` (`Hindered`).
- A operação gasta exatamente um ponto heroico e retorna `mode: "downgraded"`, `recoveredCondition` original e `replacementCondition` aplicada.
- A instância substituta preserva `id`, `participantId`, `components`, origem, duração, estágio, graus de falha e demais metadados opcionais. O mesmo id mantém a identidade do efeito enquanto o estado representado muda.
- Depois da operação, o participante não fica sob a restrição de ação Dazed, mas continua sob a restrição de movimento Hindered.
- A entrada permanece imutável; saldo vazio rejeita a operação antes de remover ou substituir a condição.

## Decisão

Modelar a resolução de Staggered como um downgrade explícito para o alias de Hindered correspondente, em vez de criar duas condições independentes ou adicionar um decompositor genérico. Isso respeita o catálogo bilingue atual, evita duplicação de estado e mantém o escopo mínimo da regra comprovada.

## Critérios de aceite

- Os aliases português e inglês passam pelo mesmo contrato de downgrade.
- O estado final contém apenas a condição Hindered equivalente e conserva o payload da instância.
- `getSessionActionRestriction` retorna `none` e `getSessionMovementRestriction` retorna `hindered` após o Recover.
- Falta de ponto heroico continua sem mutação.
- Os comportamentos já existentes para Dazed, Stunned, Fatigued e Exhausted permanecem inalterados.

## Fora de escopo

- Modelar todos os compostos do livro como árvores de componentes.
- Criar histórico, replay, persistência, UI ou autorização novos.
- Inferir decomposição para condições compostas não descritas na fonte.

## Links

- [[_Pesquisa - Hero Point Recovery Staggered]]
- [[_Pesquisa - Hero Point Recovery Aliases]]
- [[_Pesquisa - Dazed Stunned Condition Catalogs]]

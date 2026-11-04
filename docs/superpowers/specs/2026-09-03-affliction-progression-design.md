# Design — progressão não cumulativa de Aflição

## Objetivo

Aplicar a regra de que condições da mesma Aflição não se acumulam: um grau maior substitui o estágio menor, enquanto uma nova falha igual ou menor preserva o estágio já ativo.

## Contrato

- `applyAfflictionStage` identifica condições da mesma instância lógica pelo `source` e pelo alvo.
- Ao subir de grau, remove os estágios anteriores e aplica a nova condição em uma transição pura.
- Ao repetir ou obter grau menor, retorna no-op e preserva o estágio superior.
- O resultado mantém `event` como o evento de aplicação para compatibilidade e acrescenta `events` na ordem de remoção e aplicação.

## Invariantes

- Condições sem `source` mantêm o comportamento legado e não são presumidas como pertencentes à mesma Aflição.
- Somente condições do mesmo alvo e `source` participam da progressão.
- Uma falha não retorna estado parcial, mesmo quando a remoção já foi calculada internamente.
- Estado, resolução, tabela e condições recebidas permanecem imutáveis.

## Fora de escopo

- Extra `Cumulativo`, que permite acumular graus deliberadamente.
- Progressão automática por rodada e salvamentos de manutenção.
- Catálogo completo dos efeitos mecânicos de cada condição.

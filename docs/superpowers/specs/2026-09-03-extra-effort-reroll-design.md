# Nova tentativa por esforço extra — Design

## Objetivo

Conectar o benefício `reroll` do esforço extra ao resolvedor genérico de testes, mantendo a tentativa anterior, registrando fadiga pendente e respeitando o limite de uma utilização por turno.

## Regra e evidência

- `LIVRO — Cap. 1, pp. 19–20:` esforço extra oferece uma nova tentativa como benefício, com custo de fadiga posterior e limite de uma vez por turno.
- `rerollCheck` já preserva o contexto da tentativa anterior e aceita roller injetável; `SessionState` já valida `turnKey` e acumula a fadiga pendente.

## Escopo

- criar `executeExtraEffortReroll` com participante, `turnKey` e resolução anterior;
- aplicar `use-extra-effort` com benefício `reroll` e chamar `rerollCheck` uma vez;
- retornar resolução nova, d20 bruto observado, evento e sessão derivada;
- manter tentativa anterior acessível através do contrato do reroll;
- rejeitar repetição no mesmo turno sem mutar a sessão original.

## Fora de escopo

- melhoria de 1–10 para 11–20, que pertence ao ponto heroico;
- nova tentativa de ataque/poder com consequências automáticas;
- aplicação imediata de fadiga, gasto de ponto heroico, histórico, persistência, autorização e UI.

## Invariantes

- roller é consultado uma vez somente após validação do participante/turnKey;
- falha do roller ou da resolução não expõe a sessão derivada;
- sucesso cria exatamente uma fadiga pendente e não altera fadiga acumulada;
- o resultado anterior permanece disponível dentro de `reroll.request.previous`;
- nenhuma request, resultado ou estado recebido é mutado.

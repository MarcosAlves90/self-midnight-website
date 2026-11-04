# Especificação — Agendamento de Fortitude na Virada de Rodada

## Contexto

O motor já resolve individualmente a Fortitude de Moribundo, mas `advanceEncounterTurn` ainda não oferece uma fronteira para executar os testes periódicos previstos pelo livro. A integração precisa acontecer somente quando a iniciativa reinicia, receber os modificadores e a fonte de rolagem explicitamente e manter a troca de turno compatível com chamadas legadas.

## Regra de referência

- `LIVRO — Cap. 8, seção Moribundo:` o personagem faz Fortitude contra CD 15 imediatamente e a cada rodada enquanto continuar Moribundo.
- Um grau de sucesso mantém a condição, dois estabilizam; graus de falha acumulados chegam à morte no terceiro grau.

## Contrato

Adicionar opção opcional a `advanceEncounterTurn`:

```ts
interface AdvanceEncounterTurnOptions {
  moribundFortitude?: Readonly<Record<string, readonly CheckModifier[]>>;
  rollMoribundFortitude?: (participantId: string) => number;
}
```

- Chamadas sem options preservam exatamente o comportamento anterior.
- A operação avança o encontro e durações como hoje; somente se `roundAdvanced` for `true` executa um check para cada id presente em `moribundFortitude`, na ordem da iniciativa.
- Cada check chama `executeMoribundFortitudeCheck` com os modificadores declarados e um roller limitado ao id do participante.
- O retorno adiciona `moribundFortitude: readonly MoribundFortitudeCheckResult[]`, vazio quando nenhum check foi agendado.
- A validação de options ocorre antes da transição do encontro e exige ids de participantes existentes, listas de modificadores e roller função quando fornecido.

## Invariantes

- Não há check em uma troca de turno que não feche a rodada.
- Nenhum check é criado implicitamente para participantes Moribundos; o chamador declara o conjunto e os modificadores.
- Falha de uma validação ou check não expõe um retorno parcialmente avançado; encontro e sessão de entrada continuam imutáveis.
- A ordem dos resultados é determinística pela ordem de iniciativa, não pela ordem das chaves do objeto.

## Fora de escopo

- A verificação imediata ao aplicar Moribundo, Tratamento, Cura, autorização, persistência de histórico, UI e rolagem visual.
- Escolha automática de modificadores de Fortitude ou descoberta de participantes fora do encontro.

## Critérios de aceite

1. Chamada legada sem options continua sem rolagens e com `moribundFortitude: []`.
2. Em uma virada de rodada, checks declarados executam na ordem da iniciativa e encadeiam `failureDegrees`/estabilização na sessão retornada.
3. Antes da virada, as mesmas options não executam check.
4. Participante desconhecido, options inválidas e roller inválido falham antes de avançar o encontro.
5. Barrel público, testes focados, suíte, typecheck, lint, build e diff check passam.

## Relações

- [[04 Gaps - Combate, Condições e Recursos De Sessão]]
- [[10 Backlog Priorizado - Plataforma M&M]]
- [[2026-09-03-moribund-recovery-design]]

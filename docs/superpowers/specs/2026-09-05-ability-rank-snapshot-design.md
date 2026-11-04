# Design: Snapshot de ranks-base de habilidades na sessão

## Contexto

O PDF primário em inglês define que uma habilidade abaixo de `–5` fica
`Debilitated` e que `Weaken` não pode reduzi-la além desse ponto. O runtime já
registra perdas de `Weaken` e projeta consequências para condições explícitas,
mas o estado da sessão ainda não conserva os ranks-base da ficha. Sem esse
valor, `WeakenedTrait.maximum` não pode ser usado com segurança: ele é o limite
do efeito que causou a perda, não o rank da habilidade do personagem.

## Fonte normativa

- PDF primário fornecido pelo usuário, Cap. 3, pp. 107–109: ranks de
  habilidades, alteração de habilidades e consequências de `Debilitated`.
- PDF primário, Cap. 6, p. 186: a perda acumulada de `Weaken` é limitada pelo
  rank do efeito; uma habilidade abaixo de `–5` fica debilitada e não pode ser
  reduzida novamente até recuperar pelo menos `–5`.

## Decisão

Adicionar um snapshot opcional e imutável de ranks-base no participante da
sessão:

```ts
baseAbilityRanks?: Readonly<Record<"FOR" | "VIG" | "AGI" | "DES" | "LUT" | "INT" | "PRO" | "PRE", number>>
```

O snapshot é fornecido no evento `register-participant`, validado como um
contrato completo das oito habilidades e preenchido somente quando ainda não
existe. Registro repetido idêntico continua idempotente; um snapshot diferente
não sobrescreve silenciosamente o estado e gera conflito.

O domínio de sessão não importa `CharacterDocument`: o adaptador pode criar o
snapshot a partir de uma lista mínima de `{ id, value }`. Eventos e sessões
legadas sem snapshot continuam válidos.

## Projeção

Quando há snapshot, o rank efetivo de uma habilidade é:

`baseRank - soma das perdas de WeakenedTrait do mesmo participante e trait`.

`effectiveRank < –5` é `Debilitated`; `effectiveRank === –5` ainda não é.
Sem snapshot, a projeção retorna `unavailable` e não produz falso negativo nem
assume rank `0`. Condições explícitas `debilitated-*` continuam válidas
independentemente da disponibilidade do snapshot.

## Escopo desta fatia

- Contrato e validação do snapshot.
- Registro compatível no `ParticipantSessionState`.
- Projeção pura de rank-base, perda acumulada, rank efetivo e estado
  `Debilitated`.
- União da projeção automática com condições explícitas já existentes.
- Testes de limites, isolamento, recuperação, imutabilidade e compatibilidade.

## Fora de escopo

- Limitar os produtores de `Weaken` ao espaço restante do rank-base; isso será
  a próxima fatia após a auditoria dos caminhos de produção.
- Criar/remover condições derivadas no ledger.
- Alterar `CharacterDocument`, persistência ou formato de intercâmbio.
- `Absent Ability` e regras de rank-base fora do contrato de personagem.

## Invariantes

- A ausência de snapshot nunca é convertida em rank `0`.
- `maximum` de um `WeakenedTrait` não participa da projeção do rank-base.
- O snapshot não é substituído por um registro conflitante.
- A recuperação da perda pode retirar a projeção automática ao retornar a
  habilidade para `–5` ou acima.
- A consulta não muta a sessão nem seus arrays.

## Critérios de aceite

- Os oito IDs são aceitos exatamente uma vez e valores são inteiros.
- IDs ausentes, duplicados ou desconhecidos falham antes de alterar a sessão.
- Sessões antigas sem snapshot continuam funcionando como antes.
- `–5` não deriva `Debilitated`; `–6` deriva.
- Perdas de múltiplos efeitos são somadas por participante e traço.
- Registro posterior preenche snapshot ausente; conflito é rejeitado.
- Testes focados, suíte, typecheck, lint, Prettier, build e diff check passam.

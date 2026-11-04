# Especificação — Estabilização de Moribundo por Tratamento

## Contexto

O motor já resolve a Fortitude do personagem moribundo, mas ainda não representa a intervenção de outro personagem. Isso deixa incompleto o caminho de recuperação previsto para uma cena: uma ação padrão de Tratamento pode estabilizar um alvo moribundo sem apagar dano ou simular uma rolagem escondida.

## Regra de referência

- `LIVRO — Cap. 3, seção Tratamento, p. 74:` Tratamento exige treinamento, usa Intelecto e estabiliza personagens moribundos com uma ação padrão contra CD 15.
- A própria pessoa não pode usar Tratamento para se estabilizar; o uso em si mesmo é limitado a diagnosticar, oferecer tratamento e tratar doenças ou venenos.
- Um teste sem ferramentas médicas apropriadas sofre –5; essa circunstância entra como modificador explícito do request para o orquestrador/UI decidir quando se aplica.

## Contrato

Criar `executeMoribundTreatment(session, request, rollD20?)` em `combat-consequences`:

```ts
interface MoribundTreatmentRequest {
  actorId: string;
  targetId: string;
  skills: readonly Skill[];
  attributes: readonly Attribute[];
  modifiers?: readonly CheckModifier[];
}
```

- O resolvedor usa a perícia fixa `TRATAMENTO`, alvo `CD de Tratamento = 15` e `kind: "cd"`.
- O retorno expõe `request`, a `CharacterSkillCheckResolution`, status `continues` ou `stabilized`, a sessão derivada e os eventos emitidos.
- Um teste bem-sucedido remove somente a instância `moribundo` do alvo.
- Uma falha não altera a sessão e não emite evento.
- O executor exige ator e alvo presentes na sessão, atores diferentes e Moribundo no alvo antes de rolar.

## Invariantes

- A operação é pura: request, listas de personagem, condição e sessão de entrada permanecem imutáveis.
- A validação ocorre antes da rolagem; ator igual ao alvo, participante ausente, perícia ausente/não treinada e request malformado falham sem consumir d20.
- Apenas `moribundo` é removido; dano, fadiga, outras condições e modificadores permanecem.
- `modifiers` é opcional para preservar composição com modificadores temporários sem duplicar regra de ferramentas/biologia.

## Fora de escopo

- Cura por poder, remoção de Tonto/Atordoado, redução de dano, recuperação fora da cena e ressurreição.
- Controle de ação padrão, autorização, log persistido, sincronização, UI ou agendamento automático por rodada.
- Penalidade de –5 implícita: o chamador deve fornecê-la quando a ficção indicar falta de ferramentas.

## Critérios de aceite

1. Um Tratamento treinado bem-sucedido estabiliza o alvo e emite um `remove-condition`.
2. Uma falha deixa o Moribundo e o estado exatamente como estavam.
3. Autoestabilização, ator/ alvo ausentes e request inválido falham antes da rolagem.
4. O barrel público exporta a operação e seus tipos.
5. Foco, suíte completa, typecheck, lint, build e `git diff --check` passam.

## Relações

- [[04 Gaps - Combate, Condições e Recursos De Sessão]]
- [[05 Gaps - Poderes, Limites e Resolução]]
- [[10 Backlog Priorizado - Plataforma M&M]]
- [[2026-09-03-moribund-recovery-design]]

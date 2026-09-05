# Design: Encaminhamento de natureza de ação em usos de poder

## Fonte normativa

- O PDF primário em inglês, _Mutants & Masterminds Deluxe Hero's Handbook_, Cap. 1, p. 18, define que `Paralyzed` impede movimento físico, mas mantém ações puramente mentais que não envolvam movimento.
- O livro não classifica automaticamente cada poder por descritor, alcance ou efeito. A classificação da ação é contexto de uso.

## Problema

Os executores de baixo nível de ataque e salvamento já aceitam `EncounterActionNature`, mas os wrappers de poder não transportam o campo. Um caller pode classificar um ataque ou salvamento direto, porém perde a classificação ao usar `executePowerAttack` ou `executePowerSavingThrow`, deixando o guard sem a informação necessária para `Paralyzed`.

## Contrato

- `PowerAttackUseRequest.actionNature` e `PowerSavingThrowUseRequest.actionNature` são opcionais e aceitam apenas `physical` ou `mental`.
- O campo é encaminhado para `executeAttack`/`executeSavingThrow` e permanece no request retornado.
- Valores inválidos e propriedades herdadas/inconsistentes são rejeitados antes de roller, consumo de ação ou mutação.
- Requests legados sem o campo permanecem compatíveis; a ausência não é inferida.
- Wrappers que compõem esses requests (`Homing`, `Multiattack`, `Split`, `Affliction`, `Weaken`, `Nullify` e demais) preservam a classificação pela composição já baseada no request de ataque/salvamento. `Multiattack` e `Split` copiam o campo para o primeiro alvo, que é o único envelope que consome ação; resoluções adicionais são puras e não criam um segundo evento.

## Decisão

Adicionar o campo no request de uso, não em `PowerAttackRule`/`PowerSavingThrowRule`, porque a natureza é uma propriedade da execução contextual e deve ser preservada através de retries e resultados. Reutilizar `validateEncounterActionNature` para manter uma única allowlist.

## Critérios de aceite

- Ataque de poder físico contra `Paralyzed` falha antes do roller e sem consumir ação.
- Salvamento de poder físico contra `Paralyzed` falha antes do roller e sem consumir ação.
- Ataque e salvamento mentais são aceitos quando as demais regras permitem e registram a natureza no evento.
- `executeHomingPowerAttack` preserva a natureza do request original.
- `executePowerMultiattack` e `executePowerSplitAttack` preservam a natureza no evento da ação compartilhada.
- Requests sem natureza mantêm o comportamento legado.
- Descritores, nomes e alcance não são usados como heurística.

## Fora de escopo

- Classificar automaticamente poderes existentes.
- Alterar o construtor/UI, persistência/replay ou o schema de fichas.
- Inferir natureza para efeitos de `Nullify`, `Cure`, `Weaken` ou outras operações sem classificação explícita.

## Links

- [[_Pesquisa - Paralyzed Action Nature]]
- [[_Pesquisa - Attack Specific Condition Runtime]]
- [[04 Gaps - Combate, Condições e Recursos De Sessão]]
- [[05 Gaps - Poderes, Limites e Resolução]]
- [[10 Backlog Priorizado - Plataforma M&M]]

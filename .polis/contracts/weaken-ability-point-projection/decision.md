# Weaken — projeção de pontos de poder em habilidades

## Decisão do Midnight

**Atualizada em 2026-10-03 por instrução explícita do usuário:** projetar a graduação restante arredondando para baixo. A versão anterior desta decisão está preservada abaixo e nos registros históricos.

Para uma habilidade intrínseca de rank-base inteiro:

```text
totalPP = soma das perdas ativas do participante e habilidade, normalizando aliases
effectiveRank=floor(baseRank-totalPP/2)
lostRanks = baseRank - effectiveRank
```

**Não é RAW confirmado. Arredonda-se para baixo o rank restante**, não a perda. Como a base é inteira, o resultado equivale a perder `ceil(totalPP/2)` ranks inteiros; isto é a consequência matemática da projeção, não uma regra canônica adicional. O saldo de PP continua no ledger: nenhuma sobra é descartada nem exige um novo campo.

Exemplo pedido: rank-base4, perda de3PP → rank2 e saldo bruto3PP; se recuperar1PP, saldo2 → rank3; se, em vez disso, perder mais1PP, saldo4 → continua rank2. Matriz `PP perdidos→ranks perdidos`: `0→0`, `1→1`, `2→1`, `3→2`, `4→2`. Agregar fontes e aliases antes da projeção. Em rank-base−5, 1PP resulta em−6 e ativa debilitação; exatamente−5 continua sem debilitação.

## Base normativa e evidência

- **Deluxe Hero’s Handbook, Third Edition ©2013, p.107:** uma graduação de habilidade custa dois power points.
- **p.186:** Weaken retira PP pela margem da resistência, com orçamento limitado pela graduação do efeito; recupera um PP ao fim do turno do alvo. Habilidades abaixo de−5 ficam debilitadas e não podem sofrer novas perdas até recuperarem pelo menos−5.
- A economia existente já cobra dois PP por graduação de habilidade. O ledger automático grava a margem em PP, sem conversão de custo.
- A reprodução externa do baseline `498f60d8` observou dois PP de LUT/DES virarem penalidade−2, em vez de−1. O saldo bruto e a imutabilidade permaneceram corretos; a falha era de projeção.
- `Power Profiles`, pp.158–159, descarta frações especificamente para Growth/Shrinking, não globalmente para Weaken. A FAQ oficial `SuperPoweredFAQ.pdf` trata de licença editorial, não dessa mecânica. A seção arquivada Ask Steve conferida é explicitamente de2e; não foi transplantada para3e.

A pesquisa e as fontes materialmente verificadas, com suas limitações de acesso/edição/autoria, ficam no arquivo externo `midnight-weaken-ability-units-2026-10-03/audit/research-conclusion.md` do perfil Hermes ativo. Catálogos confirmam a identidade de publicações, não o conteúdo textual de uma regra.

## Razão e trade-off

A proposta do usuário trata a fração como progresso recuperável no ledger, enquanto a projeção expõe somente ranks inteiros. Assim 3PP podem reduzir2 ranks, e recuperar1PP de 3 para2 melhora o rank em1; passar de3 para4PP não reduz mais um rank. O comportamento é mais forte que a decisão anterior nos saldos ímpares (1PP reduz1 rank) e pode antecipar a debilitação. Essa diferença foi escolhida pelo proprietário do produto; não foi autenticada como regra publicada de Weaken 3e.

O Handbook confirma2PP por rank de habilidade (p.107) e perda/recuperação em PP para Weaken (p.186). A pesquisa arquivada não autenticou convenção publicada para saldos ímpares; lacuna de pesquisa não equivale a prova de inexistência. Não migrar saldos nem adicionar armazenamento fracionário: recalcular a graduação restante a partir dos PP existentes.

## Fronteira da implementação

Um conversor específico e puro, `getWeakenedAbilityRankLoss`, recebe **PP já agregados e validados** e é aplicado somente às habilidades:

- Modificadores de ataque de Luta/Destreza.
- Parcela de habilidade das defesas, salvamentos e Toughness. Vulnerable continua arredondando sua própria divisão para cima, **depois** desta projeção.
- Parcela de atributo intrínseco das perícias, propagada a testes opostos e trabalho em equipe.
- Projeção baseada no snapshot e debilitação derivada. Restrição de ação/movimento/consciência/Indefeso e guard de Weaken herdam o rank corrigido.

Elegibilidade server-owned de Ataque Poderoso e o roll real leem a mesma projeção uma vez, através de seus consumidores existentes; nenhum bônus é reinjetado no bridge. API/local e UI não ganham novos campos: summaries e apresentação de perda de Weaken continuam em PP.

## Compatibilidade e limites protegidos

- `WeakenedTrait.points` e `maximum` continuam PP; `maximum` é orçamento da fonte, numericamente ligado à graduação efetiva do efeito, não rank da habilidade alvo.
- `SessionAbilityRankProjection.weakenedPoints` permanece PP. `ProjectedCharacterDefense.weakened` é o subtraendo em **graduações perdidas da habilidade**, agora documentado.
- Nenhuma mutação de ficha/snapshot, migração, reescrita de ledger, fonte/ID, máximo, resistência/margem, recuperação, Restorative/Reversible, ou reparo global de efeitos especiais.
- Snapshots ausentes continuam `unavailable`; não assumir base zero. Condições explícitas de debilitação continuam suficientes, e habilidades ausentes mantêm sua semântica.
- Valores manuais/importados sem unidade conservam o contrato vigente de PP. Não há evidência para adivinhar a intenção histórica do autor ou converter números automaticamente. Perdas que o clamp anterior impediu não podem ser reconstruídas a partir do saldo.
- Perda direta de perícia/comparativo e atributos customizados não canônicos mantêm o comportamento existente, **sem afirmar conversão canônica de seus custos**. Poder/defesa diretamente enfraquecidos, Strength Damage e omissões de caps em Multiattack/Split continuam gaps independentes.

## Contrato, provas e encerramento

## Decisão anterior supersedida — 2026-10-03

A decisão inicial arredondava para baixo os ranks perdidos: `lostRanks=floor(totalPP/2)`, preservando rank-base menos esses ranks. Foi registrada no commit `33923ce448db7040949ae4422cac32f3e525b456`, árvore `15eed740e52b21b2bce26713264493831e19d988`, pacote externo `ed365b566bf2d47a6f098236bb07d1695e13a50cbbb4d6f21497f5895b3e3ccd`. Exemplos antigos: 1PP→0 rank perdido;3PP→1. Esta composição foi autorizada pelo usuário à época, não era RAW autenticado. Em mensagem posterior o usuário escolheu arredondar para baixo o **rank restante**, supersedendo-a; não aplicar a política antiga ao código atual.

## Nova correção sob contrato — 2026-10-03

- Contrato estrito v6 final (escopo ampliado) `0fed77d76ed7a0e983d2a6774653e9187d1f302c8f513eb1a9d16191b600fa45`, baseline limpo `33923ce448db7040949ae4422cac32f3e525b456`; plano `8517d0a1bf178902a379d1ab6121fcb5c6f9fa922fa15b758b0bcdb84ddca0a1`.
- RED final v6 `b789ba63a321cf5cf3c0ba9a8c4bb9765b255c3b2a4977eccaff20a9038e1233`, status PASS, abrange sete arquivos de teste. Capturada em worktree isolado e limpo do mesmo baseline, com os sete deltas de teste byte-idênticos aos do repositório principal e sem produção alterada no worktree de captura. Só esta prova final vale para o pacote.
- A RED de cinco arquivos foi ampliada depois que a suíte completa revelou oracles antigos em consumidores de ataque. O build v5 encontrou mais uma expectativa de Luta3PP no teste de isolamento; ela foi atualizada para−2 e incluída nesta captura final. Nenhuma assertion foi removida e nenhum gate foi relaxado.
- Helper implementado: projeta com `ceil(totalPP/2)` ranks perdidos, equivalente a `floor(baseRank-totalPP/2)` para bases inteiras. Isso segue a proposta do usuário e não é arredondamento publicado confirmado.
- A suíte completa da primeira tentativa de pacote detectou três oracles herdadas que ainda contavam PP como ranks (cap Aflição, Toughness de Dano character-backed e saving throw de poder). Os ajustes v3 preservam a intenção/imutabilidade:4 ranks de DES são8PP; Toughness8 com2PP fica7; Fortitude7 com2PP fica6.
- O teste de persistência de veículo após movimento remoto também pressupunha acerto sem controlar o dado. No baseline limpo, o probe POLIS reproduziu o mesmo miss com1natural e passou com12. Só esse fixture agora fixa a amostra em0.55 depois da iniciativa, com restauração da spy em `finally`; todas as assertions foram mantidas. Não houve mudança de veículo, dado1natural, nem redução/skip de gates. Evidências em `diagnostics/vehicle-baseline/` e razões em `proofs/v3-test-correction-reasons.md`, no arquivo externo.
- Na fatia v3 anterior, a policy standard habilitou `test.complete`, lint, typecheck e build; coverage/dependency foram dispensadas previamente pelo proprietário; smoke, compatibility, migration, security e platform não tinham comandos aplicáveis. Isso descreve o artefato v3 histórico, não valida a correção atual.
- Provas diagnósticas não substituem o build/verify/inspect final. Só registrar entrega após pacote externo aprovado, revisão independente e commit local com árvore conferida; a KB deve guardar o resultado real e seus limites.
- Firebase real/browser E2E não são demonstrados por mocks ou testes estruturais. Não alegar que rodaram.
- A compactação da KB é posterior ao fechamento desta fatia; deve preservar fontes, decisões, provas, referências, provenance, história e gaps recuperáveis.
- Nenhum pacote `.polis` deve ser guardado na aplicação, e nenhum push ou alteração de produção remota foi autorizado.

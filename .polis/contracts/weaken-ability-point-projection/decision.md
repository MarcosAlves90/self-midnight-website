# Weaken — projeção de pontos de poder em habilidades

## Decisão do Midnight

**Adotada em 2026-10-03**, sob autorização do usuário para escolher a solução mais coerente com o sistema e registrar a decisão na KB e no POLIS (mensagem `1556042599293255731`).

Para uma habilidade intrínseca:

```text
totalPP = soma das perdas ativas do participante e habilidade, normalizando aliases
lostRanks = floor(totalPP/2)
effectiveRank = baseRank - lostRanks
```

**Não é RAW confirmado para perdas ímpares.** O custo de dois PP por graduação e a perda em PP são canônicos; a convenção para o resto ímpar é uma composição explícita do produto. A pesquisa não autenticou uma cláusula de3e que determine floor, ceil ou frações; isso não prova inexistência de esclarecimento em arquivos inacessíveis.

Exemplos de saldo PP → graduações perdidas: `0→0`, `1→0`, `2→1`, `3→1`, `4→2`. Somar as fontes antes de dividir: duas fontes de1PP retiram uma graduação, não zero. Arredonda-se a **perda**, não cada fonte nem o rank final negativo. Assim, base−5 com1PP continua−5; com2PP passa a−6 e fica debilitada pela projeção.

## Base normativa e evidência

- **Deluxe Hero’s Handbook, Third Edition ©2013, p.107:** uma graduação de habilidade custa dois power points.
- **p.186:** Weaken retira PP pela margem da resistência, com orçamento limitado pela graduação do efeito; recupera um PP ao fim do turno do alvo. Habilidades abaixo de−5 ficam debilitadas e não podem sofrer novas perdas até recuperarem pelo menos−5.
- A economia existente já cobra dois PP por graduação de habilidade. O ledger automático grava a margem em PP, sem conversão de custo.
- A reprodução externa do baseline `498f60d8` observou dois PP de LUT/DES virarem penalidade−2, em vez de−1. O saldo bruto e a imutabilidade permaneceram corretos; a falha era de projeção.
- `Power Profiles`, pp.158–159, descarta frações especificamente para Growth/Shrinking, não globalmente para Weaken. A FAQ oficial `SuperPoweredFAQ.pdf` trata de licença editorial, não dessa mecânica. A seção arquivada Ask Steve conferida é explicitamente de2e; não foi transplantada para3e.

A pesquisa e as fontes materialmente verificadas, com suas limitações de acesso/edição/autoria, ficam no arquivo externo `midnight-weaken-ability-units-2026-10-03/audit/research-conclusion.md` do perfil Hermes ativo. Catálogos confirmam a identidade de publicações, não o conteúdo textual de uma regra.

## Razão e trade-off

Projetar apenas graduações completas evita ampliar uma perda parcial de um PP para uma penalidade inteira correspondente a dois PP. O resto continua acumulável/recuperável no ledger. Bônus, caps e snapshots permanecem inteiros, sem alterar seus contratos para meios ranks. Uma fonte de Weaken limitada a apenas1PP pode não alterar sozinha o bônus de uma habilidade de2PP/rank; esse limite é consequência explícita desta política, não uma exceção publicada atribuída ao livro.

Uma futura fonte oficial inequívoca ou decisão diferente do proprietário exige nova alteração de contrato/prova. Não migrar saldos para ranks só para mudar a apresentação.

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

- Contrato final v3: `095df4eb9b6df84f595b58ae5d0e94f25f747244f1441a1993f6e5c1f5d1fdc5`, baseline `498f60d8cf3d9f0af859f0413ba6b33e32957ee8`.
- Plano final v3: `d50ab89d1b97a61af15ae2e3eef59780b45da814a6c34001af01033da6eb8ec3`.
- RED final v3: `34a079711d4eb200d567b98db1f6e5b6f35b376535436986fc49ba83e5c29bb5`, com22 arquivos-alvo. Capturada num worktree isolado do baseline, com delta **apenas de testes**, antes da transferência dos ajustes adicionais ao repositório principal. A implementação inicial já estava respaldada pela RED v2 anterior à produção (`919eb6de28418c5315975c6b691dcb30fdc8f72d7fcb289b05ea2876bd6febac`); a extensão v3 não altera a lógica de produção, apenas amplia consumidores/oracles e esta documentação.
- A suíte completa da primeira tentativa de pacote detectou três oracles herdadas que ainda contavam PP como ranks (cap Aflição, Toughness de Dano character-backed e saving throw de poder). Os ajustes v3 preservam a intenção/imutabilidade:4 ranks de DES são8PP; Toughness8 com2PP fica7; Fortitude7 com2PP fica6.
- O teste de persistência de veículo após movimento remoto também pressupunha acerto sem controlar o dado. No baseline limpo, o probe POLIS reproduziu o mesmo miss com1natural e passou com12. Só esse fixture agora fixa a amostra em0.55 depois da iniciativa, com restauração da spy em `finally`; todas as assertions foram mantidas. Não houve mudança de veículo, dado1natural, nem redução/skip de gates. Evidências em `diagnostics/vehicle-baseline/` e razões em `proofs/v3-test-correction-reasons.md`, no arquivo externo.
- A policy final conserva `test.complete`, lint, typecheck e build; não há redução de gates. Coverage/dependency foram dispensadas previamente pelo proprietário; smoke, compatibility, migration, security e platform não possuem comandos aplicáveis declarados. Não converter essa ausência em garantia.
- Provas diagnósticas não substituem o build/verify/inspect final. Só registrar entrega após pacote externo aprovado, revisão independente e commit local com árvore conferida; a KB deve guardar o resultado real e seus limites.
- Firebase real/browser E2E não são demonstrados por mocks ou testes estruturais. Não alegar que rodaram.
- A compactação da KB é posterior ao fechamento desta fatia; deve preservar fontes, decisões, provas, referências, provenance, história e gaps recuperáveis.
- Nenhum pacote `.polis` deve ser guardado na aplicação, e nenhum push ou alteração de produção remota foi autorizado.

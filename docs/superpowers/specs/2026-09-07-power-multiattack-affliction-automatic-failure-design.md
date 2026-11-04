# Power Multiattack Affliction Automatic Failure — Design Spec

## Context

`executePowerMultiattackWithAffliction` faz uma ação de multiattack e resolve
cada alvo em sequência, mas usa sempre `resolvePowerAfflictionAfterHit`. Com
`targetCharacter`, um alvo cuja resistência depende de habilidade ausente ainda
rola o salvamento.

## Fonte normativa

- PDF inglês, Cap. 6, p. 149: Affliction escolhe condição por grau de falha;
  não há grau numérico definido para Absent Ability.
- PDF inglês, Cap. 3, p. 109: habilidade ausente falha automaticamente em check
  que a requeira.
- PDF inglês, Cap. 6, pp. 149 e 246: cada alvo tem ataque/resistência próprios;
  miss não produz efeito.

## Contrato proposto

Adicionar `executePowerMultiattackWithAfflictionOutcome`:

- executa a ação e todos os ataques exatamente uma vez;
- retorna `attacks[]` com resultados independentes por alvo;
- miss mantém `resistance: null` sem consumir temporários do alvo;
- hit elegível mantém resolução, estágio, schedules e concentração legados;
- hit automático retorna `kind: "automatic-failure"`, `resistance: null`,
  `application: null`, `consequence: "not-applied"` e dados do salvamento sem
  alterar os outros alvos;
- o executor legado permanece intacto.

## Invariantes

1. A ação multiattack é consumida uma vez.
2. Um alvo automático não chama roller de resistência nem `applyAfflictionStage`.
3. Temporários são consumidos somente pelo alvo cujo hit abriu a resistência.
4. A sessão evolui em ordem de alvo e cada resultado vê o estado anterior do
   próprio processamento.
5. Nenhum grau ou condição default é fabricado.

## Fora de escopo

- split, homing, secondary effect, Damage ou Weaken fora do pipeline multiattack;
- alteração dos schedules legados para alvos elegíveis;
- escolha de condição para falha automática.

## Aceite

- TDD cobre dois alvos com um automático e um elegível, miss isolado e export;
- regressão multiattack/Affliction/consequências permanece verde;
- typecheck, lint, Prettier, build, suíte e diff check passam.

# SDD Progress — Cura Empática

**Data:** 2026-09-03  
**Spec:** `docs/superpowers/specs/2026-09-03-cure-empathetic-design.md`  
**Plano:** `docs/superpowers/plans/2026-09-03-cure-empathetic.md`  
**Status:** concluído

## Decisão implementada

`Empático` foi adicionado ao catálogo como falha específica de `Cura`, com
custo de `-1` por graduação. A resolução unitária retorna as instâncias de
condição removidas pelo grau obtido e reaplica somente essas condições ao ator,
com IDs novos e eventos normais de sessão. O fluxo ignora Auto-Cura, mantém
Energizante como único produtor do backlash de fadiga e rejeita combinações
Empático + Área, Ressurreição ou Estabilizar automático ainda sem contrato.

## Evidência TDD

- RED: os testes focados falharam antes do catálogo e do backlash existirem.
- GREEN: 13 testes focados da fatia passaram.
- Regressão: 117 arquivos e 759 testes passaram.

## Invariantes verificadas

- Falha, Auto-Cura e recuperação de penalidade temporária não geram backlash.
- Apenas condições efetivamente removidas são copiadas.
- Cada cópia pertence ao ator, preserva os dados relevantes e recebe ID novo.
- Área e Estabilizar automático são rejeitados antes de rolar ou consumir ação.
- Requests e estados de entrada permanecem imutáveis.

## Gate de verificação

- Prettier direcionado: passou.
- `npm test`: 117/117 arquivos, 759/759 testes.
- `npm run type`: passou.
- `npm run lint`: 0 erros; 4 avisos preexistentes de `import/no-anonymous-default-export`.
- `npm run build`: passou; 18 páginas estáticas geradas.
- `git diff --check`: passou.
- O build segue executável sem Firebase configurado.

## Publicação

- Commit funcional: `f8e5b0d` (`feat(power-uses): apply Empático Cure backlash`).
- Commit de documentação: será registrado após o commit.
- Branch: `release/general`.
- `origin/main` permanece em `3a1390c992f8b44f0ef260e345c28302bc596123`.

## Próximas lacunas

- Doenças e venenos com bônus no próximo teste de resistência.
- Afeta Objetos, Persistente e Temporário, condicionados aos contratos de
  objetos, condições incuráveis e expiração ainda ausentes no motor.

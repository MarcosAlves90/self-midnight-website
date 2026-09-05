# Plano: elegibilidade de alvo em Nulificar

**Especificação:** `docs/superpowers/specs/2026-09-04-power-nullify-descriptor-design.md`  
**Data:** 2026-09-04

## Estratégia

Fatia vertical de pré-voo: compartilhar a comparação de descritores já usada
por Cura Restaurativa, exigir contexto do alvo e bloquear Inato antes do
ataque. TDD seguirá RED → GREEN → regressão; nenhum estado de efeito será
persistido.

## Tarefas

- [x] 1. Escrever testes RED em
     `src/modules/power-uses/domain/execute-power-nullify.test.ts` para
     descritor compatível, normalização, incompatibilidade, lista vazia,
     Inato e ausência de rolagem/ação.
- [x] 2. Rodar o teste focado e confirmar a falha do contrato atual.
- [x] 3. Extrair a comparação reutilizável para
     `src/modules/powers/domain/descriptor-compatibility.ts` e preservar
     Cura Restaurativa sem duplicação.
- [x] 4. Implementar a validação de elegibilidade em `executePowerNullify`.
- [x] 5. Rodar testes focados e a regressão dos executores envolvidos.
- [x] 6. Atualizar exports, SDD, Obsidian, typecheck, lint, build, Prettier e
     `git diff --check`.
- [x] 7. Fazer commit Conventional Commit e push para
     `origin/release/general`.

## Limites

Não criar taxonomia de descritores, resolver `Broad` ou assumir que o registry
externo conhece o efeito alvo. O caller fornece os fatos do alvo; o domínio
somente valida e compara.

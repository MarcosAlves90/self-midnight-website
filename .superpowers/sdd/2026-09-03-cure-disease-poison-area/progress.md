# SDD Progress — Cura de doença e veneno com Área

**Date:** 2026-09-03  
**Spec:** `docs/superpowers/specs/2026-09-03-cure-disease-poison-area-design.md`  
**Plan:** `docs/superpowers/plans/2026-09-03-cure-disease-poison-area.md`  
**Status:** complete

## Evidence ledger

| Stage         | Evidence                                                                                                      | Status |
| ------------- | ------------------------------------------------------------------------------------------------------------- | ------ |
| Investigation | Unitária rejeita `Área`; Cura com Área já valida alvos explícitos, uma ação e uma Cura por turno.             | ✅     |
| Design        | Um modificador temporário independente por alvo, sem rolagem adicional.                                       | ✅     |
| Red           | Testes para distribuição, consumo independente, validação e guarda; falharam pela função pública inexistente. | ✅     |
| Green         | Implementação, fábrica DRY de modificadores e exports; 13 testes focados passaram.                            | ✅     |
| Full gate     | 119 arquivos/785 testes; typecheck; lint com 0 erros e 4 avisos legados; Prettier; build; `git diff --check`. | ✅     |
| Publish       | `9302695` implementação; ledger SDD/plano e notas Obsidian publicados; push para `origin/release/general`.   | ✅     |

## Scope guard

- Não alterar `origin/main`.
- Não modelar geometria/alcance nesta fatia.
- Não misturar a operação de bônus com Ressurreição ou Estabilizar.

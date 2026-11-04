# Plano — Inventário de ficha com Equipment/Device

1. RED: cobrir o tipo de rota `inventory`, hidratação/fingerprint/update da
   seção `assets` e normalização/validação do formulário.
2. GREEN: estender `CharacterSheetContext` e `DashboardRuntimeProviders` com
   `InventoryProviders`; criar rota index/[id], loader e skeleton.
3. GREEN: substituir o cartão “Classificado” por link e criar UI responsiva
   com ledger, lista de assets, formulário de equipment/device e ações CRUD.
4. Regressão: executar foco, suíte completa, typecheck, lint, build, Prettier e
   diff check; corrigir somente falhas desta fatia.
5. Atualizar Obsidian com regra do PDF, evidência, limites, testes e progresso;
   publicar em `origin/release/general` sem tocar `origin/main`.

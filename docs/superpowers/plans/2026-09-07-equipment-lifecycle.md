# Plano — Ciclo de vida de Equipment

1. Escrever RED para o ledger puro, transições, restauração e invariantes.
2. Extrair lookup comum de `CharacterAsset` para evitar validações divergentes.
3. Implementar `EquipmentLifecycleState` e eventos sem acoplar sessão/campanha.
4. Rodar foco, typecheck, regressão, lint, Prettier, build e diff check.
5. Atualizar Obsidian com a regra, ausência de adapter, contrato e limites.
6. Publicar após revisão do diff e confirmação da branch `release/general`.

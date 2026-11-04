# Plano — contrato e ledger de ativos de equipamento

## Fatia

Esta fatia cria um núcleo persistível para equipamento comum e dispositivos,
com validação de orçamento de equipamento. Não implementa UI, veículos,
quartéis, construtos ou dano/reparo.

## Passos TDD

1. Escrever RED para `CharacterAsset`, orçamento de cinco pontos por graduação,
   duplicidade, vínculo de dispositivo e compatibilidade sem `assets`.
2. Implementar o módulo `character-assets` e seu barrel público.
3. Integrar `assets` no relatório de construção sem misturar o custo de
   equipamento ao custo de pontos de poder.
4. Integrar mapper Firestore e o contrato de import/export portátil de modo
   opcional e retrocompatível.
5. Rodar suíte focada, suíte completa, typecheck, lint, build, Prettier e
   `git diff --check`.
6. Atualizar o vault com evidências, limites, métricas e publicação.

## Invariantes de saída

- O mesmo ativo não aparece duas vezes no ledger.
- Um dispositivo sem poder vinculado não passa como `evaluable`.
- Fichas legadas não ganham ativos implícitos.
- Um equipamento excedente gera erro calculável, sem mutar a ficha.

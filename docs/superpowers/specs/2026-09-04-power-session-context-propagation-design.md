# Especificação: propagação de contexto nos wrappers de poder

## Problema

Os executores básicos já conseguem rejeitar movimento e ação completa para
participantes Tonto quando recebem SessionState, mas wrappers de poderes que
já recebem a sessão ainda descartam esse contexto ao chamá-los.

## Contrato

- executePowerAttack e executePowerSavingThrow aceitam SessionState opcional.
- Wrappers de ataque com sessão encaminham a mesma instância ao executor.
- executePowerSavingThrowWithSession encaminha a sessão depois de enriquecer
  os modificadores.
- executePowerUse aceita sessão opcional e preserva a compatibilidade das
  chamadas sem o quarto argumento.
- A rejeição ocorre antes do evento spend-action e nenhuma consequência é
  aplicada quando o consumo falha.

## Evidência normativa

O PDF primário em inglês de Mutants & Masterminds, Cap. 1, p. 17, limita
Dazed a uma ação livre e uma ação padrão, que pode ser usada para movimento.

## Fora de escopo

Conversão/concessão de ações, reações, Atordoado e componentes de UI continuam
como fatias separadas.

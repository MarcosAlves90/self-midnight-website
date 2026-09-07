# Plano: bloqueio de Esforço Extra para criaturas sem Stamina

## Objetivo

Fazer a regra “sem Stamina não pode exercer Esforço Extra” atravessar o perfil
de Construct, o registro de sessão e o executor comum de bônus sem consumir
estado indevidamente.

## Fatias de implementação

1. Escrever RED para a projeção de `VIG` e para o gate central de bônus.
2. Adicionar `VIG` à semântica/registro de Construct e validar o conjunto no
   controle de comando.
3. Rejeitar `executeExtraEffortBonus` antes de `use-extra-effort` quando `VIG`
   estiver ausente; preservar participantes elegíveis.
4. Rodar foco, regressão relacionada, typecheck, lint, build, Prettier e diff
   check.
5. Atualizar Obsidian e preparar commit para aprovação de push.

## Critério de aceite

Um Construct registrado por seu perfil não pode usar nenhum benefício de
Esforço Extra e a sessão permanece inalterada; um participante normal ou com
outra habilidade ausente continua podendo usar o bônus conforme o contrato
existente.

# Plano: Absent Ability no Weaken de alvo único

## Fatia

Transportar o outcome de falha automática por habilidade ausente para o
executor de Weaken de alvo único, sem alterar as APIs legadas nem os caminhos
compostos.

## Passos TDD

1. Adicionar testes RED no executor de Weaken:
   - hit com Fortitude ausente retorna `automatic-failure`, faz apenas a
     rolagem de ataque e não registra perda;
   - miss continua `resolved` e não rola resistência;
   - alvo elegível usa modificador da ficha e resistência normal;
   - Resistência Alternativa usa Will e falha automaticamente com PRE ausente;
   - request/session permanecem imutáveis e temporários são consumidos uma
     única vez.
2. Adicionar `targetCharacter` ao contrato e integrar o modificador da ficha
   ao resolver normal de Weaken.
3. Implementar `executePowerAttackWithWeakenOutcome`, com preflight somente
   para detectar a habilidade ausente e delegação ao caminho legado quando não
   houver falha automática.
4. Exportar função e tipos no barrel de `power-uses`.
5. Rodar foco, regressão, typecheck, lint, formatação, build e diff check.
6. Atualizar o Obsidian, registrar limites e publicar a fatia em
   `origin/release/general`.

## Critérios de aceite

- não há segundo d20 no caminho automático;
- não há `SavingThrowResolution` sintética;
- não há `WeakenedTrait`, perda, Secondary ou Progressive no automático;
- o caminho sem ausência preserva o comportamento anterior e agora usa a
  ficha quando fornecida;
- `origin/main` permanece intocada.

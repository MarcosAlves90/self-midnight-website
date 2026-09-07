# Plano — falha automática em skill checks de personagem

## Objetivo

Integrar a consulta de Absent Ability ao primeiro caller de skill check que já
carrega participante, sessão, skill e atributos, sem quebrar a API legada nem
fabricar uma rolagem.

## Arquivos

- Modificar: `src/modules/skill-resolution/domain/types.ts`
- Modificar: `src/modules/skill-resolution/domain/resolve-character-skill.ts`
- Testar: `src/modules/skill-resolution/domain/resolve-character-skill.test.ts`
- Modificar/testar: `src/modules/skill-resolution/index.ts` e `index.test.ts`

## Sequência TDD

- [x] Escrever RED para ausência explícita, roller não chamado, caminho
      resolvido legado e imutabilidade.
- [x] Executar o foco e confirmar RED.
- [x] Implementar outcome discriminado, delegando o caminho normal.
- [x] Executar foco e regressões de skill/session em GREEN.
- [x] Rodar typecheck, lint, Prettier, build, suíte integral e diff check.
- [ ] Atualizar Obsidian, fechar este plano e publicar em
      `origin/release/general`.

## Resultado técnico até aqui

- RED: o novo import falhou porque o caller de outcome ainda não existia.
- GREEN: foco de skill/index `24/24`; regressão skill/session `511` testes;
  suíte integral `206/2.060` testes.
- Gates: typecheck, lint (`0` erros e `4` avisos históricos), Prettier e build
  passaram; diff check será repetido antes do commit.
- Escopo: ausência explícita retorna outcome discriminado antes do roller;
  caminho sem ausência delega ao resolver legado e preserva compatibilidade.

## Limites

- não alterar `resolveCharacterSkillCheck` nesta primeira integração;
- não adaptar modos fixos ou checks opostos sem contrato próprio;
- não tocar `origin/main`.

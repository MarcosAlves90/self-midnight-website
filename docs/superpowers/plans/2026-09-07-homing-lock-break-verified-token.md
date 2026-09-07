# Plano: mapper de token verificado para autorização Homing

## Fatia

Compor um `DecodedIdToken` já retornado por `verifyIdToken` em
`HomingLockBreakAuthorization`, reutilizando o parser de `encounterRoles` e
mantendo a verificação/token boundary fora do domínio.

## TDD

1. RED: criar testes do mapper com token verificado sintético, role Homing,
   `admin` sem role e claim inválido.
2. GREEN: implementar `createHomingLockBreakAuthorizationFromVerifiedToken` em
   uma biblioteca de infraestrutura sem chamada Firebase.
3. GREEN: confirmar por tipo que o mapper recebe `DecodedIdToken` e usar o
   `uid` como subject.
4. REFACTOR: manter o mapper sem efeitos colaterais e sem exportar qualquer
   atalho que aceite token bruto.

## Validação

- teste focado do mapper e `encounter-state`;
- `npm run type`, `npm run lint`, Prettier, build e `git diff --check`;
- `npm test` antes de publicar;
- atualizar Obsidian com o limite de que nenhum endpoint ainda invoca o
  mapper.

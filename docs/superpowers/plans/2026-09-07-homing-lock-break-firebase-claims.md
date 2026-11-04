# Plano: ingestão de roles de encontro a partir de claims

## Fatia

Ler o claim explícito `encounterRoles` na borda de autenticação, expor os
roles no `AuthContext` e mantê-los separados do claim `admin`, com deny-by-
default para dados ausentes ou inválidos.

## TDD

1. RED: criar testes do parser para lista válida, claim ausente, `admin` sem
   role, lista inválida e imutabilidade.
2. GREEN: implementar `extractEncounterRolesFromClaims` e sua constante de
   claim no application boundary.
3. GREEN: adicionar `encounterRoles` ao `AuthContext`, preenchendo-o com o
   token Firebase e zerando-o em logout/local mode/erro.
4. REFACTOR: exportar apenas o contrato necessário e verificar que não há
   fallback de `admin`.

## Validação

- teste focado do parser e `encounter-state`;
- `npm run type`, `npm run lint`, Prettier, build e `git diff --check`;
- `npm test` antes de publicar;
- registrar no Obsidian que a emissão server-side do claim continua aberta.

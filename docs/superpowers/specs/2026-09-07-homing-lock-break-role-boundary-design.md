# Design: fronteira de papel para autorização de quebra Homing

## Contexto

`applyAuthorizedHomingLockBreak` já recebe uma allowlist de IDs, mas a
aplicação ainda não possui um adapter de encontro que transforme uma identidade
autenticada em essa autorização. O Firebase atual expõe o claim `admin` para
administração da plataforma; não há claim/role de adjudicação Homing nem uma
rota produtiva de encontro localizada. Tratar `admin` como autoridade de mesa
misturaria dois contextos de permissão.

## Fonte normativa

O PDF em inglês de _Mutants & Masterminds Deluxe Hero's Handbook_, Cap. 6,
p. 193, define o comportamento de Homing: uma falha pode receber outra
checagem no início do turno seguinte, a manutenção usa ação livre e concealment
contra o sentido acurado pode quebrar o lock. A p. 195 define checagens
independentes por alvo para Multiattack.

O livro não define autenticação, claims, roles ou autoridade de adjudicação.
Esses elementos são política de aplicação e não podem ser apresentados como
regra do sistema.

## Evidência do código

- `AuthContext` lê `tokenResult.claims.admin` e expõe `isAdmin`.
- A API administrativa verifica `decoded.admin === true`.
- `encounter-state` expõe o command boundary Homing, mas sua autorização ainda
  é uma allowlist de IDs fornecida pelo chamador.
- Não foi localizado claim/role de encontro nem um caller remoto/UI para esse
  command.

## Decisão

Criar no módulo `encounter-state/application` uma conversão pura de um
`EncounterAuthorizationPrincipal` para `HomingLockBreakAuthorization`.

- O principal contém `subjectId` e uma lista de roles normalizados.
- Somente o role explícito `encounter:homing-lock-break-observer` autoriza o
  próprio `subjectId` como observador.
- `platform-admin`, `admin` ou qualquer role não listado não concede a
  permissão por fallback.
- A conversão valida entradas e não muta o principal nem sua lista de roles.
- A função não importa Firebase; um adapter futuro poderá mapear claims
  confiáveis para esse principal na borda da aplicação.

## Invariantes

1. Um principal sem o role Homing produz uma autorização sem observadores.
2. Um principal com o role produz somente seu próprio ID, nunca uma allowlist
   global ou IDs vindos do payload.
3. Identidade de plataforma e autoridade de encontro permanecem separadas.
4. O domínio continua recebendo apenas seu contrato existente e não conhece
   Firebase, JWT, Firestore ou contexto React.

## Não escopo

- Emitir ou alterar custom claims no Firebase.
- Decidir se `admin` deve ser ou não GM/adjudicador.
- Criar UI, rota remota, persistência ou sessão de encontro.
- Inferir concealment, Countering, alvo diferente ou qualquer fato da mesa.

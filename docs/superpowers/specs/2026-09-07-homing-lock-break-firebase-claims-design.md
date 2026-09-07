# Design: ingestão de roles de encontro a partir de claims

## Contexto

`6778a65` criou a conversão agnóstica de um principal com roles para a
autorização Homing. A aplicação ainda não transporta roles do token de
autenticação para esse principal. O claim Firebase existente `admin` é usado
pela administração de usuários e não representa autoridade de adjudicação.

## Fonte normativa

O PDF em inglês de _Mutants & Masterminds Deluxe Hero's Handbook_, Cap. 6,
p. 193, define a manutenção e as condições que quebram um lock Homing. A p.
195 define que Multiattack faz uma checagem independente por alvo.

O livro não define Firebase, JWT, claims ou roles. `encounterRoles` é um
contrato de infraestrutura, não uma regra de Mutantes & Malfeitores.

## Evidência

- `AuthContext` já chama `getIdTokenResult(true)` e lê `admin`.
- O backend administrativo verifica o claim `admin` com token validado.
- Não há claim de encontro emitido ou endpoint produtivo de adjudicação
  localizado.

## Decisão

Adicionar um parser puro para o claim `encounterRoles` e projetar seus valores
no `AuthContext`.

- O claim aceito é exatamente uma lista de strings não vazias.
- Claim ausente, não-lista ou com item inválido produz `[]` (deny-by-default).
- O claim `admin` nunca é convertido para role de encontro.
- O contexto local sempre expõe `encounterRoles: []`.
- A projeção no cliente é informativa; qualquer boundary remoto futuro deve
  verificar o token no servidor antes de executar comandos.
- O parser não importa Firebase Admin nem coloca autenticação no domínio.

## Invariantes

1. `admin: true` sozinho não habilita quebra Homing.
2. Um claim malformado não produz autorização parcial.
3. Roles são transportados sem mutar o objeto de claims.
4. A API pública do domínio continua recebendo somente roles normalizados.

## Não escopo

- Emissão/edição de `encounterRoles` pelo Firebase Admin.
- UI para escolher GM/adjudicadores.
- Endpoint remoto, persistência ou verificação server-side do command.
- Mudança nas regras de Homing, Multiattack ou nos reducers.

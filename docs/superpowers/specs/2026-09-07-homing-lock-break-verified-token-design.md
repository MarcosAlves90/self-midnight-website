# Design: mapper de token verificado para autorização Homing

## Contexto

O dashboard já projeta `encounterRoles` no cliente, mas um caller server-side
precisa consumir o resultado de `verifyIdToken` antes de criar a autorização do
command. A aplicação possui `DecodedIdToken` do Firebase Admin e ainda não
possui endpoint de encontro para fazer essa composição.

## Fonte normativa

O PDF em inglês de _Mutants & Masterminds Deluxe Hero's Handbook_, Cap. 6,
p. 193, define as oportunidades e causas de quebra do lock Homing; p. 195
mantém a independência das checagens de Multiattack por alvo. O livro não
define autenticação, Firebase ou verificação de tokens.

## Decisão

Criar um mapper de infraestrutura que receba `DecodedIdToken` já validado por
`verifyIdToken` e produza `HomingLockBreakAuthorization` via o application
boundary existente.

- `token.uid` vira `subjectId`.
- `token.encounterRoles` passa pelo parser deny-by-default já existente.
- `admin` nunca é promovido.
- O mapper não chama Firebase Admin, não verifica assinatura e não executa o
  command; a responsabilidade de verificar fica explicitamente no caller.
- A função permanece fora do domínio e pode ser usada por uma rota futura.

## Invariantes

1. Só um token cujo caller já confirmou `verifyIdToken` deve ser aceito.
2. Token sem role Homing gera allowlist vazia.
3. Claim malformado não produz autorização parcial.
4. A função não cria persistência, evento ou efeito colateral.

## Não escopo

- Endpoint Homing, sessão, replay remoto ou Firestore.
- Emissão/alteração de custom claims.
- Verificação criptográfica dentro do mapper.
- Uso de `admin` como role de encontro.

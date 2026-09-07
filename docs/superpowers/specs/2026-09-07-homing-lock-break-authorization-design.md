# SDD: autorização da observação de quebra do lock de Homing

## Problema

`break-homing-locks` é um primitive de domínio/replay e, por isso, não recebe
uma sessão de usuário nem pode decidir quem é mestre, jogador ou sistema. Sem
uma fronteira de comando, qualquer adapter poderia emitir a observação sem
declarar sua origem autorizada.

## Fonte e limite normativo

O PDF inglês, Cap. 6, p. 193, define os fatos que encerram Homing: ocultação
efetiva no sentido acurado, Countered antes do acerto ou atingir alvo diferente.
Ele não define papéis de software, permissões ou identidade de usuário. A
allowlist de autorização é, portanto, contrato de aplicação e não regra de
Mutantes & Malfeitores.

## Objetivo

Oferecer um comando explícito que valide a origem declarada e uma política de
autorização fornecida pelo adapter antes de aplicar o evento já existente.
Manter o evento puro para replay e não acoplar o domínio a autenticação,
Firebase ou UI.

## Decisão

Estender a observação com `observerId?` para manter journals legados válidos e
adicionar:

```ts
interface HomingLockBreakAuthorization {
  authorizedObserverIds: readonly string[];
}
```

`assertHomingLockBreakAuthorized` exige `observerId` na observação e confirma
que ele está na allowlist. `applyAuthorizedHomingLockBreak` executa essa
asserção e então chama `applyEncounterEvent` com `break-homing-locks`.

`applyEncounterEvent` continua aceitando o evento sem a allowlist porque é a
primitive necessária para replay de um journal já autorizado. Adapters novos
devem usar o comando autorizado antes de registrar/aplicar o evento.

## Invariantes

- IDs vazios, allowlist ausente ou observador fora da allowlist falham antes
  de mutar o encontro.
- A autorização não decide se o fato de ocultação/Countered/alvo diferente é
  verdadeiro; ela só autoriza a origem que o observou.
- A política de autorização é fornecida de fora e pode representar um mestre,
  sistema ou serviço sem o motor conhecer esses papéis.
- Journals legados sem `observerId` continuam reproduzíveis; o caminho seguro
  para novas emissões exige o campo.

## Fora do escopo

- Autenticação de usuário, Firebase, claims, UI ou persistência de sessão.
- Inferência de sentidos, cobertura, geometria ou validade da adjudicação.
- Alteração da regra de Homing, orçamento compartilhado ou seleção de alvo.

## Critérios de aceite

- RED demonstra que o caminho autorizado ainda não existe.
- GREEN cobre observador autorizado, não autorizado, ausente, allowlist
  inválida, não mutação e aplicação bem-sucedida.
- Replay de eventos legados permanece compatível.
- Regressão e gates completos continuam verdes.

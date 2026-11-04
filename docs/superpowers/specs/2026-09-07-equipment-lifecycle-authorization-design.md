# SDD — Autorização da adjudicação de Equipment

## Objetivo

Impedir que qualquer caller técnico transforme diretamente uma entrada de
journal em decisão de dano, perda, destruição ou reposição de Equipment. O
domínio deve exigir um adjudicador explícito e uma autorização fornecida pelo
caller, sem acoplar a Firebase ou inventar uma role global de “GM”.

## Fonte normativa

O PDF inglês atribui ao Gamemaster a decisão sobre complicações de falha e o
tempo/recursos da reposição, além de permitir Ponto Heroico on-hand conforme sua
decisão (Cap. 7, pp. 213–214). O livro não define claims, IDs, roles técnicas
ou autenticação. Esses elementos são contrato de produto, não regra do sistema.

## Evidência arquitetural

`EncounterAuthorizationPrincipal` e a autorização de Homing separam identidade
verificada, allowlist de domínio e criação de evento/record. O workspace não
possui role de GM nem claim de campanha. A fatia reutiliza o padrão de allowlist
por IDs, mas mantém o nome `adjudicator` para não afirmar que Firebase ou uma
role específica já existe.

## Contrato

- `EquipmentLifecycleAdjudication` é um evento de ciclo de vida com
  `adjudicatorId` explícito.
- `EquipmentLifecycleAuthorization` contém os IDs autorizados pelo caller.
- `createAuthorizedEquipmentLifecycleEvent` valida evento, adjudicador e
  allowlist; em sucesso retorna uma cópia do evento sem carregar identidade no
  ledger.
- `createAuthorizedEquipmentLifecycleEventRecord` compõe o evento autorizado
  com o factory do journal, preservando metadata técnico separado.
- Assets ausentes e Devices continuam sendo rejeitados pelo ledger/replay;
  autorização não substitui validação de catálogo.

## Não objetivos

- Não mapear `DecodedIdToken`, criar claims, role `gm` ou endpoint Firebase.
- Não escolher dono de campanha/sessão, persistência, concorrência ou UI.
- Não decidir se um evento narrativo deve ocorrer; apenas exigir que o caller
  apresente uma identidade explicitamente autorizada.

## Invariantes e limites

- Adjudicador ausente, vazio ou fora do allowlist falha sem criar evento.
- Allowlist vazia é válida como estado sem autoridade, mas não autoriza ninguém.
- O evento retornado é clone defensivo e não contém `adjudicatorId`; a
  proveniência da adjudicação deve ser mantida pelo record/auditoria do caller.
- `source` do evento continua limitado a `gm-complication` ou
  `gm-adjudication`; isso não prova autenticidade por si só.

## Validação

RED deve cobrir autorização, recusa, campos inválidos, clone defensivo,
composição com record e preservação do catálogo/Device. GREEN deve permanecer
100% puro e sem imports de Firebase.

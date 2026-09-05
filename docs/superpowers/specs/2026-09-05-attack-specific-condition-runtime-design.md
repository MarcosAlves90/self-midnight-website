# Design: Runtime de condições específicas de ataque

## Fonte normativa

- PDF primário em inglês fornecido pelo usuário, _Mutants & Masterminds Deluxe Hero's Handbook_, Cap. 1, p. 17: `Disabled` impõe –5 em checks e pode ser limitado a checks específicos, como `Attack Disabled`; `Impaired` impõe –2 e pode ser limitado da mesma forma, como `Attack Impaired`.
- A fonte não autoriza tratar uma condição específica como genérica. O escopo pertence ao nome da condição e deve ser preservado no domínio.

## Problema

O motor já projeta `Impaired`, `Bound`, `Exhausted` e `Disabled` genéricos, mas não possui IDs nem predicados para as variantes de ataque. O caminho de ataques já projeta condições posicionais (`Prone`), porém ignora essas penalidades específicas.

## Contrato

- `attack-impaired` é reconhecido somente como uma condição de ataque e projeta –2 no check do atacante.
- `attack-disabled` é reconhecido somente como uma condição de ataque e projeta –5 no check do atacante.
- Quando o atacante possui `attack-disabled`, a projeção de `attack-impaired` é suprimida, seguindo a precedência de `Disabled` sobre `Impaired` no mesmo escopo.
- Os IDs específicos não serão adicionados aos catálogos genéricos `IMPAIRED_CONDITION_IDS` ou `DISABLED_CONDITION_IDS`; consultas de perícia, salvamento e defesa não recebem esses modificadores por acidente.
- A projeção é imutável, determinística e reutilizada tanto pela coleta genérica de checks de ataque quanto pelo helper de condições usado em ataques de poderes.
- Condições `Fighting Impaired`/`Fighting Disabled`, `Perception Impaired`/`Perception Disabled`, aliases localizados, origem, recuperação, persistência e UI permanecem fora desta fatia por não haver contexto de traço confirmado no contrato atual.

## Decisão

Criar um projetor interno de condições por `CheckKind`, com os IDs específicos de ataque ativados apenas quando `kind === "ataque"`. O helper de ataque consumirá esse projetor para que o runtime de `executePowerAttack` receba a penalidade sem duplicar a regra. A ordem do resultado permanece estável: penalidades de condição do atacante, depois modificadores posicionais já existentes.

## Critérios de aceite

- O catálogo público expõe ambos os IDs e predicados reconhecendo somente os slugs confirmados.
- `collectTemporaryModifiers(..., "ataque")` projeta os específicos; os demais `CheckKind` não os projetam.
- `attack-disabled` suprime `attack-impaired` independentemente da ordem em que as condições foram aplicadas.
- `executePowerAttack` inclui a penalidade de `attack-impaired`/`attack-disabled` no request de resolução sem mutar a sessão.
- A condição genérica `Disabled` continua tendo precedência sobre `Impaired` e não é duplicada pela nova regra.
- Condições específicas de ataque no alvo não penalizam o ataque do atacante.

## Fora de escopo

- Inferir escopo a partir de `components`, labels, nomes de poderes ou traduções.
- Mapear `Fighting` para qualquer `CheckKind` sem um identificador explícito de traço.
- Modelar variantes de percepção, habilidades derivadas, defesa do alvo, recuperação ou persistência.

## Links

- [[_Pesquisa - Impaired Condition Runtime]]
- [[_Pesquisa - Paralyzed Action Nature]]
- [[04 Gaps - Combate, Condições e Recursos De Sessão]]
- [[10 Backlog Priorizado - Plataforma M&M]]

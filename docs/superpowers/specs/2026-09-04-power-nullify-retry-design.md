# Power Nullify Retry Design

**Data:** 2026-09-04  
**Fonte normativa:** Mutants & Masterminds Deluxe Hero's Handbook, PDF primário em inglês, Cap. 1, pp. 19–20 e Cap. 6, pp. 173–174.

## Regra coberta

Nulificar usa uma ação padrão e, quando o ataque atinge, resolve um teste
oposto. Se o teste oposto de Nulificar falhar por dois ou mais graus, uma
nova tentativa contra o mesmo sujeito na mesma cena exige Esforço Extra. O
benefício Retry apenas autoriza a nova tentativa; ele não fornece bônus nem
outra ação. Um ataque que erra não cria essa exigência.

O PDF também define Esforço Extra como uma ação livre, limitada a uma vez por
turno, e lista Retry como um benefício distinto de Action. Portanto, a
operação de retry consome o benefício `nullify-retry` e executa uma nova ação
padrão do próprio Nulificar; não transforma o retry em uma ação extra.

## Contrato

`executePowerNullify` continua resolvendo uma tentativa individual e expõe o
grau da falha em `counter.first.degree`. A nova operação
`executePowerNullifyRetry` recebe:

- a tentativa anterior;
- uma nova solicitação válida de Nulificar;
- `participantId` e `turnKey` para autorizar o Esforço Extra no turno atual;
- `EncounterState` e `SessionState` imutáveis.

O retry só é autorizado quando:

1. a tentativa anterior tem resultado `not-nullified`;
2. o ataque anterior atingiu e o primeiro lado do teste oposto tem grau `<= -2`;
3. encontro, ator e sujeito (`targetId`) são os mesmos;
4. a nova solicitação continua usando Nulificar e ação padrão à distância;
5. o turno informado é o turno ativo;
6. `SessionState` aceita o benefício uma única vez.

Após a autorização, a tentativa nova passa pelo executor normal, incluindo
ataque, resistência e validação de descritor/Inato. Se a ação não estiver
disponível, nenhuma sessão ou rolagem é exposta como consumida.

## Limites

O domínio não registra histórico de cenas fora de `EncounterState`, nem
infere se dois sujeitos narrativos são equivalentes. O ID do encontro é a
fronteira técnica de cena e o `targetId` é a identidade do sujeito fornecida
pelo caller. `Effortless`, `Concentration`, Área, Broad, Simultaneous,
contra-ataque, ponto heroico e mutação do efeito continuam fora desta fatia.

## TDD

Casos obrigatórios:

- miss não oferece retry;
- falha por um grau não oferece retry;
- falha por dois graus oferece retry;
- retry válido consome Esforço Extra e uma ação padrão;
- retry de outro sujeito ou encontro é rejeitado antes de rolar;
- retry duplicado no mesmo turno é rejeitado antes de rolar;
- resultado da nova tentativa continua sendo o resultado normal de Nulificar.

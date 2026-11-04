# Power Nullify Concentration Design

## Objetivo

Fechar o gap do extra `Concentration` de Nulificar sem transformar um
resultado de resolução em mutação implícita de efeitos ou em um relógio global
que o motor ainda não possui.

## Autoridade e evidência

- Fonte primária: PDF em inglês fornecido pelo usuário, _Mutants & Masterminds
  Deluxe Hero's Handbook_, Capítulo 6, p. 173.
- A regra diz que qualquer efeito contra-atacado fica suprimido e não pode ser
  reativado enquanto o usuário de Nulificar se concentra. O usuário do efeito
  pode usar Esforço Extra para obter outro teste oposto; se vencer, pode
  reativar o efeito. O extra custa `+1 por graduação`.
- O código já tem ação padrão, Esforço Extra, teste oposto e o precedente de
  manutenção explícita em `Concentration Weaken`, mas não tem um ledger geral
  de efeitos ativos.

## Decisão SDD

1. Criar o modifier específico `concentracao-nulificar` como extra de
   Nulificar. O modifier genérico `concentracao` continua sendo a falha de
   duração existente e não terá sua semântica alterada.
2. Um Nulificar bem-sucedido com esse extra retorna um
   `PowerNullifyConcentration` serializável. O token registra cena, anulador,
   alvo, usuário do efeito, efeito, resistência efetiva, os modifiers usados
   na oposição e a próxima chave de manutenção.
3. `executePowerNullifyConcentrationMaintenance` consome uma ação padrão do
   anulador somente na próxima chave de turno esperada e devolve o token
   atualizado. A aplicação chama essa operação de forma explícita; não há
   scheduler ou interrupção automática por dano nesta fatia. Um token cujo
   próximo turno já passou é rejeitado, em vez de manter uma concentração
   vencida.
4. `executePowerNullifyConcentrationReactivation` exige que o usuário do
   efeito esteja no turno atual, consome o benefício de Esforço Extra
   `nullify-reactivation` e resolve uma nova oposição com os dados congelados
   no token. Vitória do segundo lado representa o usuário do efeito vencendo e
   reativando-o; isso é uma adaptação do resultado genérico de oposição, pois o
   livro não prescreve a ordenação interna de `first`/`second`.
5. Alvo `user` deriva o usuário do efeito do `targetId`. Alvo `subject` precisa
   fornecer `effectUserId` quando a concentração for aplicada; isso evita
   afirmar que o sujeito é necessariamente o usuário do efeito.
6. Em uso `Simultaneous`, cada efeito nulificado recebe seu próprio token.
   Misses e efeitos não nulificados não criam concentração.

## Invariantes

- A concentração só nasce após hit e vitória do lado de Nulificar.
- A manutenção não rola ataque nem novo teste de resistência.
- A reativação não cria novo ataque e não gasta ação; somente usa Esforço
  Extra e rola a oposição prevista pela regra.
- Requests inválidas falham antes de rolar, gastar ação ou consumir Esforço
  Extra.
- Sessão e encontro continuam imutáveis para o chamador; cada executor retorna
  seus novos estados.
- A combinação com `Progressive`, Área, geometria, persistência, replay e
  catálogo automático de efeitos permanece fora desta fatia.

## Critérios de aceite

- Catálogo expõe `concentracao-nulificar` como extra `+1` aplicável a
  `nulificar`.
- Usos singular e Simultaneous expõem ledger somente para efeitos
  nulificados.
- Manutenção exige o anulador ativo e uma ação padrão nova.
- Reativação exige participante/turno/cena coerentes, consome o benefício
  correto e distingue `reactivated` de `suppressed`.
- Testes RED/GREEN, regressão, typecheck, lint, build, Prettier e diff check
  passam antes da publicação.

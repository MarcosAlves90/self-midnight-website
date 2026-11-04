# Nova tentativa com ponto heroico — Design

## Objetivo

Conectar a nova tentativa de um teste ao saldo de pontos heroicos da sessão, consumindo exatamente um ponto somente quando a nova resolução for concluída.

## Regra e evidência

- `LIVRO — Cap. 1, pp. 20–22:` pontos heroicos são recurso de sessão e podem permitir uma nova tentativa. O gasto deve ser separado do build permanente.
- O resolvedor genérico `rerollCheck` já repete o contexto mecânico; esta fatia compõe o evento de gasto com a nova resolução.

## Escopo

- receber `SessionState`, participante e resultado anterior;
- exigir participante existente e saldo heroico positivo antes de rolar;
- executar o reroll genérico;
- aplicar `spend-hero-point` com propósito `reroll` somente após a nova resolução;
- retornar resolução, estado atualizado e evento auditável.

## Fora de escopo

- pontos heroicos para inspiração, edição de cena, repelir efeito ou recuperação;
- limites de uso por cena/campanha, autorização, sincronização ou persistência;
- substituição automática do resultado anterior;
- UI, Firebase e histórico append-only.

## Invariantes

- saldo insuficiente ou participante ausente falha antes de consultar aleatoriedade;
- sucesso consome exatamente um ponto e registra propósito `reroll`;
- erro de contexto, roller ou nova resolução não expõe estado parcialmente consumido;
- estado recebido, evento, request e resultado anterior não são mutados;
- a nova resolução conserva `kind`, modificadores e alvo do resultado anterior.

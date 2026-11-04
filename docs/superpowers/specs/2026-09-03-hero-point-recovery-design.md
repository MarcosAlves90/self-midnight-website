# Recuperação com ponto heroico — Design

## Objetivo

Representar a recuperação imediata de uma condição removível usando um ponto heroico, sem editar o build permanente ou depender de uma ação do encontro.

## Regra e evidência

- `LIVRO — Cap. 1, pp. 20–22:` um ponto heroico pode remover, sem ação, as condições tonto, fatigado ou atordoado.
- A conversão de exausto para fatigado também existe no livro, mas fica fora desta fatia até o modelo persistido de componentes suportar a transformação sem inventar dados.

## Escopo

- receber participante e `conditionInstanceId` explicitamente;
- exigir que a condição alvo seja uma das três removíveis;
- gastar exatamente um ponto com propósito `recovery`;
- remover a condição pela transição existente de sessão;
- retornar estado final e eventos ordenados.

## Fora de escopo

- converter `exausto` em `fatigado`;
- recuperar dano, fadiga numérica ou condições não listadas;
- teste de recuperação, ação de tratamento, UI, autorização e persistência;
- alterar `CharacterDocument` ou `EncounterState`.

## Invariantes

- participante, saldo e condição são validados antes de publicar resultado;
- condição inexistente, não removível ou saldo vazio não consome ponto no estado observável;
- sucesso retorna eventos `spend-hero-point` e `remove-condition` nessa ordem;
- estado, request, condição e eventos de entrada permanecem imutáveis;
- a remoção usa a transição central de `session-state`.

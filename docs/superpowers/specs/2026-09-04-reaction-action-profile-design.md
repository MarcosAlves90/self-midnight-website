# Especificação: ação efetiva de Reaction

## Contexto

O PDF primário em inglês descreve `Reaction` como o extra que muda a ação
normal do efeito para uma reação automática quando a circunstância configurada
ocorre. O motor já exige um gatilho registrado e compatível, mas os executores
de poder recebem `actionType` manualmente e não conferem o perfil efetivo do
efeito. Assim, um efeito configurado como Reaction ainda pode ser executado
como ação padrão ou livre.

Fonte: [Mutants & Masterminds Deluxe Hero's Handbook — PDF em inglês](https://drive.google.com/file/d/1cYcomJq3UV_Mszjf7L-CgR9prU2bvcM0/view?usp=drive_link), Cap. 6, p. 195 (folha física 196).

## Decisão

- Criar uma guarda de domínio compartilhada que compare `PowerEffectProfile.action`
  com `PowerAttackRule.actionType`/`PowerSavingThrowRule.actionType` somente para
  a ação `reacao`.
- Um efeito efetivo `reacao` exige `actionType: "reaction"`.
- Um request com `actionType: "reaction"` exige efeito efetivo `reacao`.
- Ações padrão, movimento, livre e full de efeitos não-Reaction continuam
  explícitas; isso preserva Homing e chamadas legadas que não devem inferir a
  ação a partir do catálogo.

## Fora de escopo

Descoberta automática de ocorrências, prioridade, interrupção, janela,
expiração, custo variável do extra, autorização, UI, persistência e replay.
Esses comportamentos exigem contratos próprios.

## Critérios de aceite

- Ataque e Salvamento rejeitam mismatch de ação antes de rolar ou consumir.
- Reaction válida continua funcionando fora do turno e sem consumir slot normal.
- Efeitos não-Reaction mantêm a ação explícita atual.
- Testes cobrem ambos os sentidos do mismatch, hit válido e ausência de efeitos
  colaterais quando a guarda falha.

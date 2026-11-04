# Especificação: ação efetiva derivada de Reaction

## Contexto

O extra `Reaction` já tinha custo contextual, filtro e diagnóstico, mas o
perfil do efeito ainda retornava apenas a ação catalogada/configurada. Assim,
um efeito de ação padrão ou livre com o extra continuava parecendo uma ação
comum para os executores.

Fonte primária: [Mutants & Masterminds Deluxe Hero's Handbook — PDF em inglês](https://drive.google.com/file/d/1cYcomJq3UV_Mszjf7L-CgR9prU2bvcM0/view?usp=drive_link), Cap. 6, p. 195 (folha física 196). Reaction muda a ação padrão ou livre para uma reação automática; o custo é +3 por graduação para padrão e +1 para livre.

## Decisão

- Derivar `PowerEffectProfile.action` como `reacao` quando houver uma
  instância de Reaction aplicável ao efeito cuja ação original seja `padrao` ou
  `livre`.
- Preservar a ação configurada antes da conversão para o cálculo de custo e
  para detectar Reaction aplicada a uma ação não suportada.
- Não converter ações `movimento`, `nenhuma` ou `reacao`; elas continuam sendo
  configurações inválidas quando recebem o extra Reaction.
- Compartilhar o mesmo predicado puro entre domínio e UI.
- Fazer o construtor e o card exibirem a ação efetiva e mostrar o editor de
  gatilho quando Reaction estiver selecionada.
- Não implementar ainda descoberta de eventos, prioridade, interrupção,
  expiração, dispatch automático, persistência ou replay.

## Critérios de aceite

- Ação padrão + Reaction produz perfil efetivo `reacao`.
- Ação livre + Reaction produz perfil efetivo `reacao`.
- Sem Reaction, o perfil mantém a ação original/configurada.
- Ação inválida para conversão continua diagnosticada.
- O custo continua usando a ação original (+3/+1), sem regressão.
- UI e card refletem a mesma derivação do domínio.
- Testes cobrem derivação, preservação, incompatibilidade e renderização.

## Fora de escopo

Execução automática fora do turno, registro/descoberta de ocorrências,
prioridade entre efeitos, Selective, Multiattack/Área, autorização, janela,
expiração, persistência remota, replay e remoção automática de dados legados.

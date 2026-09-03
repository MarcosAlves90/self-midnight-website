# CD de salvamento derivada do poder — Design

## Objetivo

Derivar a classe de dificuldade de um salvamento de poder a partir da graduação efetiva do efeito, reduzindo divergência entre a ficha do poder e a execução.

## Regra e evidência

- `LIVRO — Cap. 1, pp. 9–15; Cap. 11, pp. 207–214:` a CD de um efeito que exige salvamento usa a graduação do efeito somada a 10.
- O perfil efetivo já centraliza a graduação proveniente do poder e de `effectOptions`; a execução deve consumi-lo em vez de reler a ficha.

## Escopo

- oferecer função pura para `CD = 10 + rank`;
- aceitar rótulo opcional, com `CD` como padrão;
- permitir que `executePowerSavingThrow` derive a dificuldade quando o request não informar override;
- preservar requests legadas que já enviam `difficulty` explícita.

## Fora de escopo

- inferir salvamento, alcance, ação ou alvo a partir da descrição textual do efeito;
- calcular modificadores de resistência do alvo;
- definir consequências por grau, resistência, contra-ataque ou UI;
- alterar `CharacterDocument`, custo do poder ou persistência.

## Invariantes

- a derivação usa o rank do `PowerEffectProfile` validado;
- rank inválido ou rótulo vazio falha antes da rolagem;
- o valor derivado é finito, inteiro e tem `kind: "cd"`;
- override explícito continua sendo validado pelo resolvedor de salvamento;
- nenhum `Power` ou request recebido é mutado.

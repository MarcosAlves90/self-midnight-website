# Manobras de combate no Encontro

Inventário do #155 para a história #154. Fonte: _Mutants & Masterminds Deluxe Hero's Handbook_, capítulo 8, pp. 246–250 impressas. A tabela distingue ações dedicadas de rolagens que o mestre pode fazer manualmente. Não substitui Ataque, Aid, Team Attack, Delay, salvamentos, recuperação ou Stand.

| Manobra | Cobertura atual | O que falta |
| --- | --- | --- |
| Mirar (Aim, p. 246) | Sem comando dedicado. Mira Aprimorada existe no catálogo, sem aplicação em Encontro. | Ação padrão, estado Vulnerável durante a mira, manutenção livre e cancelamento por uma ação diferente. O próximo ataque elegível recebe +5 circunstancial se for corpo a corpo ou à distância contra um alvo adjacente, senão +2. Mira Aprimorada lista valores explícitos de +10 e +5, respectivamente (p. 136); o +5 distante não é +4. Área e Percepção sem teste de ataque não recebem bônus. |
| Investida (Charge, p. 246) | #225: Dano direto corpo a corpo, deslocamento reto a pé e ataque com −2 circunstancial na mesma ação padrão. Movimento permanece no erro. | Outros modos de deslocamento e efeitos elegíveis fora de Dano direto. |
| Desarmar (Disarm, p. 247) | #237: desarme desarmado contra item empunhado; ataque, oposição de Dano a Força, queda ou tomada imediata, sem causar Dano ao defensor. | Desarme armado corpo a corpo ou à distância, reação de contra-desarmar após perder a oposição com arma corpo a corpo. |
| Fintar (Feint, pp. 119, 249) | O teste genérico de Enganação não registra vulnerabilidade por atacante. Desmoralizar é uma ação diferente (#233). | Oposição à melhor entre Enganação e Intuição do alvo; no sucesso, Vulnerável somente contra o próximo ataque do autor, com expiração no fim da próxima rodada dele. |
| Agarrar (Grab, p. 248) | Condições genéricas não vinculam quem agarrou quem. | Ataque e resistência pelo melhor entre Força e Esquiva; graus de imobilização, manutenção, soltura e interação com fontes independentes de condições. |
| Escapar (Escape, pp. 247–248) | Sem vínculo de agarrão para determinar o oponente. | Ação de movimento: Atletismo ou Acrobacia contra o teste de rotina da Força/efeito de agarrar. No sucesso, solta e permite afastar-se opcionalmente com deslocamento terrestre reduzido em um rank. Depende de Agarrar. |
| Preparar (Ready, p. 248) | Delay e o catálogo de reações são independentes, sem ação preparada. | Guardar uma ação padrão, de movimento ou livre e seu gatilho. Executar como reação antes do próximo turno, realocar iniciativa ou expirar. Não é adiar o turno inteiro. |
| Quebrar (Smash, p. 248) | Dano a objeto empunhado ou vestido (#229): defesa do portador, −5 no caso empunhado, Quebrar Aprimorado já respeitado; Dano recai no objeto. | Reusar o fluxo para objetos; não criar segundo motor. A cobertura atual não representa todo ataque fora do recorte de Dano a objeto. |

### Caminhos existentes e sequência sugerida

- `execute-character-damage-attack.ts`: Investida reutiliza alcance, resistência e consequências do Dano direto. O servidor exige ator ativo, posições persistidas, trajeto reto livre e deslocamento terrestre normal (30 pés; 15 se Impedido no recorte existente). Não presume modos de movimento não suportados.
- `execute-unarmed-disarm.ts`: só aceita empunhado, com resultado e mudança de posse/posição na mesma transação. `execute-inanimate-object-damage-attack.ts`: diferencia empunhado, vestido e sem portador.
- Começar os comandos ausentes por Mirar e Fintar, verificando cancelamento/expiração e o consumo de um único ataque sem transformar Vulnerável direcionado em condição global. Depois Agarrar/Escapar como ciclo pareado e Preparar separado de Delay. Aprofundar Investida e Desarmar apenas nas lacunas desta tabela.
- O inventário não declara a história #154 concluída. Cada nova ação ainda precisa da validação no servidor, persistência, recarga, replay e apresentação que estão em #156 e #157.


### Manobras no painel Ações do turno

As ações de Mirar, Fintar, Agarrar/Escapar e Preparar usam a versão atual do encontro. O jogador do personagem ativo ou o mestre do próprio encontro envia o comando. As jogadas de uma reexecução da mesma transação não mudam. A versão impede aplicar dois comandos concorrentes à mesma ação.

- **Mirar (pp. 136, 246):** consome a ação padrão e deixa o autor Vulnerável enquanto mira. No turno seguinte, Manter mira é livre. O próximo teste de ataque elegível ganha +5 (corpo a corpo ou distância adjacente) ou +2 (distância não adjacente). Com Mira Aprimorada, +10 ou +5. Um Multiataque contra vários alvos faz mais de um teste: só o primeiro recebe o bônus. Em Dividido, um d20 é compartilhado; no alcance misto usa-se o bônus menor. Área/Percepção sem teste de ataque não recebem o modificador.
- **Fintar (pp. 114, 119, 249):** Enganação contra a maior entre Enganação e Intuição do oponente. No sucesso, o alvo fica Vulnerável só contra o próximo ataque do autor, se ocorrer antes do fim do turno seguinte dele. Não altera as condições de sessão do alvo nem apaga Indefeso.
- **Agarrar/Escapar (pp. 136–137, 247–248):** após acertar em corpo a corpo, o oponente resiste com a melhor entre Força e Esquiva. A primeira falha restringe e a segunda amarra; o vínculo pertence ao autor. Manter e soltar são livres. No próximo turno, a manutenção permite Dano de Força como ação padrão sem outro teste de ataque. O alvo pode Escapar com Atletismo/Acrobacia e recuar pelo mapa se conseguir. Arrastar testa a Força de quem está preso e move ambos só se falhar. Agarrar Aprimorado retira Vulnerável do autor, não Impedido; Imobilização Aprimorada dá −5 no teste de Escapar; Agarrar Rápido aproveita o acerto desarmado, com o Dano normal.
- **Preparar (p. 248):** gasta uma ação padrão para declarar uma reação a um gatilho antes do próximo turno. O mestre do encontro confirma que o gatilho ocorreu. Movimento a pé com destino no mapa é validado quando declarado e quando executado. Para outras ações narrativas, o mestre resolve a ação na mesa e registra o resultado; o texto não dispara um ataque, teste ou condição arbitrários. A iniciativa muda para imediatamente antes do participante que acionou o gatilho; não abre um turno extra.

A cobertura de Investida, Desarmar e Quebrar reaproveita os fluxos citados no inventário acima. Isso não torna todo efeito de poder ou modalidade de equipamento automaticamente elegível.

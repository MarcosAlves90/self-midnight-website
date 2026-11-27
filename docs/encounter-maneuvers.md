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

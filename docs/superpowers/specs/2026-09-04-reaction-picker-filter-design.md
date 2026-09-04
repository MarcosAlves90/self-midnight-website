# Especificação: filtro de Reaction no picker

## Contexto

O relatório de construção já rejeita Reaction em ações incompatíveis, mas o
editor ainda oferecia o extra para seleção nesses efeitos. Isso permitia criar
novas configurações inválidas mesmo com o diagnóstico correto para fichas
importadas.

Fonte: [Mutants & Masterminds Deluxe Hero's Handbook — PDF em inglês](https://drive.google.com/file/d/1cYcomJq3UV_Mszjf7L-CgR9prU2bvcM0/view?usp=drive_link), Cap. 6, p. 195 (folha física 196).

## Decisão

- Filtrar `reacao` somente no catálogo de Extras do picker por efeito.
- Ações efetivas `padrao` e `livre` mantêm o catálogo original por identidade.
- Ações `movimento`, `nenhuma` e `reacao` ocultam apenas `reacao`, sem esconder
  extras comuns ou específicos válidos.
- Reutilizar o mesmo predicado de compatibilidade do domínio.
- Manter instâncias já selecionadas no bloco de modificadores ativos, para que
  fichas antigas/importadas possam ser revisadas e removidas.
- Usar a ação efetiva de `effectOptions.action` também nos arranjos alternativos.

## Fora de escopo

Remoção automática de dados legados, bloqueio do salvamento, validação de
gatilhos, prioridade, interrupção, janela, expiração, persistência, replay,
autorização e UI de runtime.

## Critérios de aceite

- Picker em ação incompatível não mostra Reaction.
- Picker em ação padrão/livre continua mostrando Reaction e os demais extras.
- Fichas legadas continuam exibindo a instância ativa e o diagnóstico.
- O filtro é puro, não muta o catálogo e é compartilhado pelos fluxos principal
  e alternativo.

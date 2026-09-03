# Recuperação heroica de exausto — Design

## Objetivo

Completar a recuperação por ponto heroico para a condição `exausto`, convertendo-a em `fatigado` sem perder a identidade ou os metadados da instância.

## Regra e evidência

- `LIVRO — Cap. 1, pp. 20–22:` um ponto heroico pode converter a condição exausto em fatigado.
- A instância persistida já separa `conditionId`, rótulo, componentes, origem e duração; a transição deve preservar os campos não semânticos da condição.

## Escopo

- aceitar `exausto` como alvo da recuperação;
- gerar uma condição `fatigado` com o mesmo `id`, origem, duração, estágio e componentes;
- retornar modo `downgraded`, condição de substituição e eventos ordenados;
- manter remoção direta de `tonto`, `fatigado` e `atordoado`.

## Fora de escopo

- recalcular os componentes mecânicos da condição;
- recuperar dano/fadiga numéricos;
- tratar condições compostas, catálogo de condições ou UI;
- persistência remota, autorização e histórico append-only.

## Invariantes

- saldo é gasto uma vez e somente em sucesso;
- conversão mantém o ID da instância e troca apenas `conditionId` para `fatigado` e o rótulo para `Fatigado`;
- remoção e reaplicação são realizadas por transições centrais de sessão;
- falhas deixam o estado original intacto;
- nenhuma entrada é mutada.

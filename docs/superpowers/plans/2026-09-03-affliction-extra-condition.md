# Plano: Condição Extra em Aflição

**Spec:** `docs/superpowers/specs/2026-09-03-affliction-extra-condition-design.md`

## Tarefas

- [x] Escrever testes vermelhos para múltiplas condições, contagem por
      aplicação e interação com Cumulativa.
- [x] Ampliar o estágio de Aflição para aplicar condições adicionais na ordem
      declarada sem quebrar o contrato de condição principal.
- [x] Derivar e validar as condições adicionais a partir das instâncias do
      modificador com escopo correto.
- [x] Expor a configuração na UI e manter as opções sincronizadas quando a
      quantidade de aplicações mudar.
- [x] Preservar poderes legados sem arrays por grau usando defaults do catálogo,
      sem aceitar arrays explicitamente inválidos.
- [ ] Rodar gates completos, atualizar o ledger SDD e as notas Obsidian.

## Critérios de aceite

- Uma instância de `condicao-extra` aplica duas condições no grau selecionado.
- Duas instâncias aplicam três condições no grau selecionado.
- A opção de cada grau exige exatamente uma condição por instância.
- Um poder legado sem a opção de um grau recebe o primeiro item do catálogo por
      aplicação, sem quebrar na execução.
- Cumulativa não transforma duas condições da mesma aplicação em dois graus.
- O usuário consegue editar cada condição adicional no construtor de Aflição.
- Poderes legados sem o modificador continuam sem arrays de extras e sem
      alteração observável.

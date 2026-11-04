# Nova tentativa de teste — Design

## Objetivo

Permitir repetir um teste já resolvido com uma nova rolagem de d20, preservando o contexto mecânico original e mantendo o resultado anterior disponível para auditoria.

## Regra e evidência

- `LIVRO — Cap. 1, pp. 20–22:` pontos heroicos podem permitir uma nova tentativa; a aplicação deve conservar o teste original e a nova resolução para que a decisão seja explicável.
- A regra do recurso e o gasto de ponto heroico pertencem ao estado de sessão. Esta fatia implementa somente a operação mecânica reutilizável.

## Escopo

- receber um `ResolutionResult` anterior;
- validar o contexto anterior antes de consultar aleatoriedade;
- reutilizar `kind`, modificadores e alvo do teste original;
- executar exatamente uma nova rolagem de d20;
- retornar resultado anterior na request e novo `ResolutionResult` separado.

## Fora de escopo

- gastar ou validar ponto heroico;
- limitar quantidade de novas tentativas;
- substituir automaticamente o resultado anterior;
- regras de esforço extra, vantagem/desvantagem ou UI;
- persistência, histórico append-only e Firebase.

## Invariantes

- o novo teste conserva o contexto do original, exceto pelo d20;
- o resultado anterior não é mutado nem descartado;
- roller inválido, resultado anterior inválido ou d20 fora de 1–20 falham antes de publicar resolução parcial;
- o roller é chamado uma única vez depois da validação;
- ataques, salvamentos e perícias continuam usando o mesmo `resolveCheck`.

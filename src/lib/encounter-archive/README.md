# Arquivo privado de Encontro, versão 1

A exportação de um Encontro é um arquivo separado. Não modifica a exportação
de fichas ou assets. O arquivo não dá permissões, não grava fichas/campanhas e
sua reabertura é somente para consulta. O titular deve ser a conta de origem.
A importação verifica a assinatura, versão, autoria, referências, sequência
de revisões e encadeamento de hashes antes de devolver a prévia.

O pacote preserva um checkpoint do estado persistido (incluindo a sessão,
quando disponível) e, quando houver retenção, uma sequência de resultados
resolvidos. A autoria do checkpoint identifica o titular que arquivou o
estado, não atribui ações que ocorreram antes dele. O timestamp dos resultados
é o timestamp da revisão persistida. A ordem usa a revisão, não o relógio.
Não são refeitos lançamentos ou chamadas de ação durante a importação.

Limites: Firebase autenticado, somente conta administradora titular, máximo de
256 KiB e 128 resultados. Encontros com membros externos, vínculos de campanha
ou fichas não encontradas na conta são recusados, não filtrados silenciosamente.
Os arquivos são assinados, não criptografados: guarde-os de forma privada.

A captura prospectiva cobre as mutações transacionais da API Firebase feitas
pelo titular, incluindo eventos gerais, ações especializadas de combate,
recuperação, complicações e concessão de Hero Points. O modo local e o estado
anterior à captura não possuem histórico autenticado de eventos. Quando a
sequência não termina na revisão atual, o checkpoint exportado é apenas a
revisão salva atual. Se a captura voltar após uma lacuna, a nova sequência
começa no checkpoint imediatamente anterior. As lacunas nunca são
preenchidas por eventos inventados.

Configure `ENCOUNTER_ARCHIVE_SECRET` no servidor com pelo menos 32 bytes de
segredo aleatório estável e sem prefixo público. A troca da chave invalida
arquivos assinados com a chave anterior. Sem chave, as rotas retornam 503 e as
mutações normais não tentam capturar histórico.

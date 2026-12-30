# Oração mental

App para a oração feita por escrito. Abre direto numa folha em branco — a do
turno de agora — e o que se digita fica guardado sozinho, sem botão de salvar.
A **oração da manhã** vai da meia-noite ao meio-dia; a **oração da tarde**, do
meio-dia à meia-noite. Ao virar o turno, a folha se recolhe para o arquivo e
outra se abre em branco.

São quatro telas: a folha do turno, o **arquivo** (o botão de linhas no alto),
o **mês** aberto e a **leitura** de uma oração guardada. Toda tela secundária
tem o voltar no alto, à esquerda; o botão de voltar do aparelho fecha a tela de
cima e, na folha, não faz nada — nunca sai do app.

## O arquivo

O botão de linhas abre a lista dos meses do ano corrente, do atual descendo até
janeiro. Abaixo de janeiro vêm os anos anteriores, um por linha: tocar no ano
abre os meses dele. Tocar num mês mostra os dias que têm oração, do mais
recente para o mais antigo; tocar num dia abre ali mesmo as orações daquele
dia, inteiras, uma debaixo da outra — não há turno a escolher. Cada uma tem o
seu **Editar**, que abre a tela de leitura: ali **Editar** libera a escrita e
**Pronto** fecha e guarda.

## Linhas em branco no fim

Abaixo do texto há sempre oito linhas de folga (o `padding-bottom` da folha).
Tocar numa delas, ou descer com a seta, põe ali o cursor, com as quebras de linha
que faltam (`porLinhas` em `app.js`); as que sobram no fim não se guardam.

## A folha segue o cursor

A meta é o cursor a um terço da altura da tela. Acima dessa linha nada se mexe:
escrevendo no alto da folha, a página fica quieta. Abaixo dela, a página sobe
um passo curto de cada vez — um nono de entrelinha, `PASSO_DO_CURSOR` em
`app.js` —, um passo por tecla, até que o cursor alcance a marca; e ali fica.
O passo é curto de propósito: quando a linha vira, o texto teria de saltar uma
entrelinha inteira de uma vez, e assim esse salto se reparte pelas teclas
seguintes — a página escorrega até o lugar em vez de pular para ele. Nunca dois
passos na mesma piscada (`PISCADA`): no celular, uma tecla só dispara vários
`input` seguidos, porque o corretor escreve, apaga e reescreve a palavra, e
cada um deles adiantaria o seu passo.

Um terço **da janela**, e não da fresta que sobra acima do teclado: é a tela
inteira que se tem diante dos olhos, e a fresta muda de tamanho conforme o
teclado aparece e some. Da fresta se toma só o pé, para o caso de ela ser tão
rasa — o celular deitado, por exemplo — que a marca caia debaixo do teclado:
nesse caso a marca sobe para o que couber.

O navegador tem a sua própria ideia de rolagem: ao crescer a folha com o que
se digitou, ele arrasta a página para pôr o cursor à vista, e o arranco é
grande — medidos 86 px de uma vez, contra os 4 do passo daqui. Era esse arranco
que aparecia como pulo. Ele acontece entre a tecla e o nosso código, então se
guarda no `beforeinput` onde a página estava e se repõe ali depois — mas só
quando o cursor já estava à vista, caso em que o arranco não servia para nada.
Se estava escondido, o empurrão do navegador fica: melhor ele do que escrever
às cegas, e o passo daqui segue dali em diante. Pelo mesmo motivo o `body` leva
`overflow-anchor: none`, senão o navegador ainda corrige a rolagem por conta
própria a cada mudança de altura.

Para a última linha poder subir até lá, abre-se um vão embaixo da folha
enquanto ela tem o foco (`.folha-caixa:focus-within` em `estilo.css`); sem ele a
página acabaria junto com o texto e faltaria para onde rolar. Ao sair da folha o
vão se fecha, e quem só lê não vê espaço sobrando. A altura da tela, com o
teclado aberto, é o que a `visualViewport` diz que sobrou acima dele.

## As cores dos parágrafos

O texto alterna de cor a cada parágrafo: o primeiro em pergaminho, o segundo na
cor da rubrica do turno — a mesma de "Oração da manhã" no alto —, o terceiro em
pergaminho, e assim por diante. Linha em branco não conta como parágrafo, de
modo que separar os parágrafos com uma linha vazia ou escrevê-los um debaixo do
outro dá o mesmo resultado.

Uma caixa de texto não sabe dar duas cores ao mesmo texto. Então a letra dela
fica invisível — restam o cursor e a seleção — e quem se vê é um espelho logo
atrás, com o mesmo texto repartido em parágrafos coloridos (`pintarParagrafos`
em `app.js`, `.folha, .espelho` em `estilo.css`). Para as duas camadas casarem
linha por linha, **tudo o que mede o texto tem de ser idêntico nas duas**:
fonte, corpo, entrelinha, recuo e o modo de quebrar as linhas. Ao mexer numa,
mexa na outra.

## Publicar

1. Envie todos os arquivos desta pasta para a raiz do repositório.
2. Settings → Pages → Deploy from a branch → `main` / `root`.
3. Abra o endereço no celular e use "Adicionar à Tela de Início".

Funciona offline depois da primeira abertura (service worker). **A cada
mudança nos arquivos, suba o número da versão em `sw.js`** (`CACHE`), senão o
aparelho continua servindo a versão antiga do cache.

## A sincronia

As orações ficam no aparelho (`localStorage`) e, com a sincronia ligada, também
no repositório privado `gereneto/oracao-mental-dados` — **um arquivo de texto
por turno**:

```
oracoes/2026/09/2026-09-24-manha.txt
oracoes/2026/09/2026-09-24-tarde.txt
```

São arquivos de texto puro: dá para lê-los no site do GitHub, baixá-los em bloco
ou levá-los para qualquer outro lugar sem passar por aqui.

Para ligar: **Ajustes → Configurar**, e cole um token pessoal do GitHub com
permissão de leitura e escrita em *Contents* nesse repositório. O token fica só
naquele aparelho. O repositório de dados precisa já ter o ramo `main` criado —
ao criá-lo, marque "Add a README file".

Como funciona a gravação: o app guarda o `sha` do arquivo que leu por último e
envia cerca de oito segundos depois da última tecla, e também ao sair do app.
Se o GitHub recusar a gravação porque o arquivo mudou lá (o outro aparelho
escreveu no mesmo turno), o app lê o texto de lá e o mescla com o daqui antes
de tentar de novo: se um contém o outro, fica o maior; se não, ficam os dois,
separados por `— outra versão deste turno —`. O que se escreveu não se perde.

Sem sincronia o app funciona igual, só que as orações não saem do aparelho.

## Duas cópias do app abertas ao mesmo tempo

O app na tela de início e a página no navegador são duas cópias, cada uma com
o seu estado na memória, e ambas gravam no mesmo `localStorage`. Gravando o seu
estado por inteiro, a última a gravar apagaria o que a outra tivesse escrito —
e bastava a cópia velha perder o foco para levar consigo a oração do dia.

Por isso `salvar()` chama antes `juntarDoAparelho()`: lê o que está guardado e
junta ao que está na memória. De cada turno fica a versão mexida por último, o
turno que só existe numa das cópias continua existindo, e se as duas mexeram no
mesmo turno os textos se juntam pela mesma regra do conflito com o GitHub —
quando um contém o outro fica o maior, quando divergem ficam os dois. O evento
`storage` traz para cá, na hora, o que a outra cópia acabou de gravar.

Ao sair do app — quando a aba some da tela — além de guardar, tenta-se enviar o
que estiver pendente, para o texto não ficar esperando os oito segundos numa
página que talvez não volte.

## Detalhes que talvez você queira mudar

Estão no alto de `app.js`:

- `DONO`, `REPO`, `RAMO`, `PASTA` — onde ficam os arquivos das orações;
- `GUARDAR_NA_MEMORIA` — quantos turnos ficam no aparelho quando a memória
  aperta. O que já está no GitHub é podado primeiro e volta a ser buscado de lá
  quando se abre; o que ainda não subiu nunca é podado.

O turno vira em `turnoDe()`, uma linha só: `d.getHours() < 12`.

# National Pokédex Binder

Controle do meu binder de Pokédex nacional: 100 páginas de 16 slots (1600 cartas).
O site mostra cada página como ela é no binder físico.

- **Binder**: toque para marcar, segure para ver os detalhes, deslize para virar a página. Os botões −5 e +5 pulam cinco páginas.
- **List**: busca e lista de cartas que faltam.
- **Progress**: progresso por geração e por página.
- **Backup** (botão no topo): sincronização, exportar e importar. Arquivos exportados da versão antiga também funcionam.

## Ligar a sincronização (Firebase)

Sem isso o site funciona normalmente, mas salva só no navegador. O plano gratuito (Spark) é suficiente.
Os nomes dos menus no console do Firebase podem mudar um pouco.

1. Em <https://console.firebase.google.com>, crie um projeto. O Google Analytics não é necessário.
2. Em **Authentication**, na aba **Sign-in method**, ative o **Google**.
3. Ainda em **Authentication**, em **Settings > Authorized domains**, adicione o domínio do site (`zekavm.github.io`).
4. Em **Firestore Database**, crie um banco no modo de produção.
5. Na aba **Rules** do Firestore, cole o conteúdo de [`firestore.rules`](firestore.rules) e publique.
   Para permitir só a sua conta, siga o comentário dentro do arquivo.
6. Nas configurações do projeto, registre um app da **Web** e copie os valores de `firebaseConfig`.
7. Cole esses valores em [`firebase-config.js`](firebase-config.js), no lugar de `null`, e faça o commit.
8. Abra o site, toque em **Sign in** e entre com a mesma conta em cada dispositivo.

Os valores de `firebaseConfig` podem ficar públicos. Quem protege os dados são as regras do passo 5.

O arquivo [`initial-progress.js`](initial-progress.js) pode trazer uma coleção inicial para navegadores novos. Ele está
vazio, porque a coleção fica na nuvem.

No primeiro login, o que já está marcado no navegador é somado ao que está na nuvem. Depois disso,
vale sempre a alteração mais recente de cada carta.

## Usar sem internet

Depois de abrir o site uma vez com internet, ele guarda uma cópia no navegador e passa a abrir sem conexão. O botão do
topo mostra quando está pronto ("Ready to use without internet"). O que for marcado sem internet sobe quando a conexão
voltar. Sem conexão, só aparecem as fotos das cartas já escolhidas.

[`offline.js`](offline.js) escolhe o que guardar e [`sw.js`](sw.js) entrega a cópia. Ao trocar uma imagem que já existe
em `sprites/`, aumente o número `DRAWINGS` no `offline.js`.

## Catálogo de cartas

Ao segurar um slot, o site lista as cartas em inglês e português daquele Pokémon. Cada carta aparece uma vez, sem
separar reverse holo, carimbos e outras versões. Os dados ficam em [`catalog.json`](catalog.json).

Quando sair uma coleção nova, gere o arquivo de novo seguindo o comentário no topo de
[`tools/build-catalog.js`](tools/build-catalog.js) e aumente o número em `catalog.json?v=` no `catalog.js`.

Alguns slots usam cartas que não entram nessa lista: itens (Rotom Bike, Power Memory com o Zygarde Core) e cartas que
só saíram em japonês (Spiky-eared Pichu, Cosplay Pikachu). Elas são escritas à mão em
[`special-cards.js`](special-cards.js). As fotos das japonesas vêm do
TCGplayer, porque as bases abertas não têm essas imagens.

A foto de cada carta vem da TCGdex; se ela não tiver, do Pokémon TCG Data ou do TCGplayer. Para ver quais cartas de uma
coleção estão sem foto, abra `tools/check-pictures.html?set=mep` no site, trocando `mep` pelo código da coleção.

## Adicionar uma carta nova

As posições são fixas, então uma carta nova nunca empurra as outras.

1. Coloque a imagem em `sprites/`.
2. Acrescente uma linha no fim de [`cards.js`](cards.js), em um slot livre (as páginas 96 a 100 estão vazias):
   `[página, slot, geração, dex, "sprite", "Nome"],`
3. Confira com `node tools/check-cards.js`.

## Créditos

Dados das cartas: [TCGdex](https://tcgdex.dev) (licença MIT) e [Pokémon TCG Data](https://github.com/PokemonTCG/pokemon-tcg-data).
As imagens pertencem aos seus donos e são carregadas direto desses serviços.

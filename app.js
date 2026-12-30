/* Oração mental — uma folha por turno.
   A folha aberta é sempre a do turno de agora: da meia-noite ao meio-dia, a
   oração da manhã; do meio-dia à meia-noite, a da tarde. O que se digita fica
   guardado sozinho, sem botão de salvar, e — quando a sincronia está ligada —
   sobe para um repositório privado do GitHub, um arquivo de texto por turno.
   O arquivo antigo se percorre por mês, dia e turno. */

(function () {
  "use strict";

  const $ = s => document.querySelector(s);

  /* ─────────────────────────── Datas e turnos ─────────────────────────── */

  const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho",
                 "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  const DIAS_SEMANA = ["domingo", "segunda-feira", "terça-feira", "quarta-feira",
                       "quinta-feira", "sexta-feira", "sábado"];

  function doisDigitos(n) { return n < 10 ? "0" + n : String(n); }

  function dataIso(d) {
    return d.getFullYear() + "-" + doisDigitos(d.getMonth() + 1) + "-" + doisDigitos(d.getDate());
  }

  /* o turno vira ao meio-dia e à meia-noite */
  function turnoDe(d) { return d.getHours() < 12 ? "manha" : "tarde"; }

  function chaveAgora() { const d = new Date(); return dataIso(d) + "|" + turnoDe(d); }

  function partes(chave) {
    const corte = String(chave).split("|");
    const data = corte[0] || "", turno = corte[1] === "tarde" ? "tarde" : "manha";
    const p = data.split("-");
    return { data: data, ano: p[0] || "", mes: p[1] || "", dia: p[2] || "", turno: turno,
             anoMes: (p[0] || "") + "-" + (p[1] || "") };
  }

  function chaveDe(data, turno) { return data + "|" + turno; }

  function rotuloTurno(t) { return t === "tarde" ? "Oração da tarde" : "Oração da manhã"; }

  function rotuloData(data) {
    const p = data.split("-");
    const d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    if (isNaN(d.getTime())) return data;
    return DIAS_SEMANA[d.getDay()] + ", " + Number(p[2]) + " de " + MESES[Number(p[1]) - 1] +
           " de " + p[0];
  }

  function rotuloMes(anoMes) {
    const p = anoMes.split("-");
    return MESES[Number(p[1]) - 1] + " de " + p[0];
  }

  function palavras(txt) {
    const achado = String(txt || "").trim().match(/\S+/g);
    return achado ? achado.length : 0;
  }

  /* ──────────────────────── O que fica no aparelho ────────────────────────
     Uma entrada por turno: o texto, quando foi mexido pela última vez (em),
     até onde já foi enviado (env) e o sha do arquivo lá no GitHub. Pendente
     é toda entrada com em > env.                                          */

  const CHAVE = "oracaoMental.v1";
  const CHAVE_SINC = "oracaoMental.sinc.v1";
  const CHAVE_INDICE = "oracaoMental.indice.v1";
  const GUARDAR_NA_MEMORIA = 60;      // turnos mantidos no aparelho ao podar

  let estado = carregarEstado();
  let salvarTimer = null;

  function normalizarEntrada(e) {
    e = e || {};
    return {
      t: String(e.t == null ? "" : e.t),
      em: Math.max(0, Number(e.em) || 0),
      env: Math.max(0, Number(e.env) || 0),
      sha: e.sha ? String(e.sha) : null
    };
  }

  function lerDoAparelho() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(CHAVE) || "null"); } catch (e) { d = null; }
    const saida = {};
    if (d && d.textos && typeof d.textos === "object") {
      Object.keys(d.textos).forEach(function (k) { saida[k] = normalizarEntrada(d.textos[k]); });
    }
    return saida;
  }

  function carregarEstado() { return { textos: lerDoAparelho() }; }

  /* Duas abas do app — ou o app na tela de início e a página no navegador —
     têm cada uma o seu estado na memória. Gravando o seu por inteiro, a
     última a gravar apagava o que a outra tinha escrito, e bastava a aba
     velha perder o foco para levar consigo a oração do dia. Por isso, antes
     de gravar, lê-se o que está no aparelho e junta-se ao que está aqui: de
     cada turno fica a versão mexida por último, e o turno que só existe lá
     continua existindo. */
  function juntarDoAparelho() {
    const la = lerDoAparelho();
    let mudou = false;
    Object.keys(la).forEach(function (k) {
      const dela = la[k], nossa = estado.textos[k];
      if (!nossa) { estado.textos[k] = dela; mudou = true; return; }

      if (dela.t === nossa.t) {
        // o mesmo texto dos dois lados: fica o que souber mais sobre o envio
        if (dela.env > nossa.env) { nossa.env = dela.env; nossa.sha = dela.sha; mudou = true; }
        else if (!nossa.sha && dela.sha) { nossa.sha = dela.sha; mudou = true; }
        if (dela.em > nossa.em) nossa.em = dela.em;
        return;
      }

      /* Textos diferentes no mesmo turno. Manda o mexido por último, mas o
         outro não se perde: se um já contém o outro — o caso comum, de quem
         continuou o mesmo turno —, fica o maior; se divergiram de verdade,
         ficam os dois, como no conflito com o GitHub. */
      const novo = dela.em > nossa.em ? dela : nossa;
      const velho = dela.em > nossa.em ? nossa : dela;
      const juntos = mesclar(novo.t, velho.t);
      estado.textos[k] = {
        t: juntos,
        em: juntos === novo.t ? novo.em : Date.now(),
        env: juntos === novo.t ? novo.env : 0,      // texto novo: falta enviar
        sha: novo.sha || velho.sha
      };
      mudou = true;
    });
    return mudou;
  }

  function salvar() {
    juntarDoAparelho();
    for (let tentativa = 0; tentativa < 4; tentativa++) {
      try { localStorage.setItem(CHAVE, JSON.stringify(estado)); return true; }
      catch (e) { if (!podar()) break; }
    }
    avisar("A memória deste aparelho encheu");
    return false;
  }

  function salvarLogo() { clearTimeout(salvarTimer); salvar(); }

  function salvarDaquiAPouco() {
    clearTimeout(salvarTimer);
    salvarTimer = setTimeout(salvar, 500);
  }

  /* Só sai da memória o que já está guardado no GitHub e não está aberto:
     de lá se busca de novo quando for preciso. Sem sincronia nada é podado. */
  function podar() {
    const podaveis = Object.keys(estado.textos).filter(function (k) {
      return estado.textos[k].sha && !pendente(k) && k !== chaveAberta && k !== chaveLeitura;
    }).sort();                                   // a chave começa pela data
    if (podaveis.length <= GUARDAR_NA_MEMORIA) return false;
    podaveis.slice(0, podaveis.length - GUARDAR_NA_MEMORIA).forEach(function (k) {
      delete estado.textos[k];
    });
    return true;
  }

  function entrada(chave) { return estado.textos[chave] || null; }
  function texto(chave) { const e = entrada(chave); return e ? e.t : ""; }
  function temTexto(chave) { return !!texto(chave).trim(); }
  function pendente(chave) {
    const e = entrada(chave);
    return !!e && (e.em || 0) > (e.env || 0);
  }

  function escrever(chave, txt) {
    let e = estado.textos[chave];
    if (!e) e = estado.textos[chave] = { t: "", em: 0, env: 0, sha: null };
    if (e.t === txt) return;
    e.t = txt;
    e.em = Date.now();
    salvarDaquiAPouco();
  }

  /* ────────────────────────────── Avisos ────────────────────────────── */

  let avisoTimer = null;
  function avisar(txt) {
    const el = $("#aviso");
    el.textContent = txt;
    el.classList.add("visivel");
    clearTimeout(avisoTimer);
    avisoTimer = setTimeout(() => el.classList.remove("visivel"), 2800);
  }

  /* ───────────────────── Telas e o botão voltar ─────────────────────
     Cada tela aberta empurra um degrau no histórico. O voltar do aparelho
     consome o degrau e fecha a tela de cima; na folha do turno o degrau é
     reposto — o botão nunca sai do app.                                */

  const pilha = [];
  const rolagens = {};                     // onde cada tela estava quando saiu de cena

  function degrau() {
    try { history.pushState({ app: "oracaoMental" }, ""); } catch (e) { /* sem histórico */ }
  }

  function telaVisivel() { return pilha.length ? pilha[pilha.length - 1] : "#tela-folha"; }

  /* Uma tela por vez: quem rola é a página, e uma tela escondida não tem
     altura para medir a folha de texto. */
  function mostrar(id) {
    const tela = $(id);
    tela.hidden = false;
    const campo = tela.querySelector(".folha");
    if (campo) ajustarAltura(campo);
  }

  /* ── as cores dos parágrafos ──────────────────────────────────────────
     Os parágrafos vão de cor alternada: o primeiro em pergaminho, o segundo
     na rubrica do turno, e assim por diante. Linha em branco não conta como
     parágrafo — quem separa os seus com uma linha vazia alterna as cores do
     mesmo modo que quem escreve um debaixo do outro. Na folha, quem mostra
     as cores é o espelho de trás (veja o estilo da folha); no arquivo, o
     mesmo desenho serve para o texto das orações antigas.               */
  function escapar(txt) {
    return txt.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function htmlDosParagrafos(txt) {
    let n = 0;
    return String(txt).split("\n").map(function (linha) {
      if (!linha.trim()) return escapar(linha);
      const classe = (n++ % 2) ? " class=\"rubricado\"" : "";
      return "<span" + classe + ">" + escapar(linha) + "</span>";
    }).join("\n");
  }

  function pintarParagrafos(campo) {
    const espelho = campo.parentNode.querySelector(".espelho");
    if (!espelho) return;
    espelho.innerHTML = htmlDosParagrafos(campo.value) + "\n";
  }

  /* Para saber de que altura a folha precisa é preciso soltá-la um instante
     (height: auto). Nesse instante a página inteira encolhe para uma tela, e o
     navegador, vendo que a rolagem passou do fim, joga-a para o começo — era o
     que fazia o texto pular para o alto a cada tecla. Nada disso chega a ser
     pintado, porque tudo acontece de uma vez só; basta guardar onde a página
     estava e repô-la depois de a altura voltar.

     A marca é tomada no começo, portanto já inclui a rolagem que o navegador
     tenha feito para mostrar o cursor: repô-la não desfaz esse trabalho. */
  function ajustarAltura(campo) {
    const tela = campo.closest(".tela");
    if (!tela || tela.hidden) return;
    pintarParagrafos(campo);
    const rolagem = rolagemNaTecla != null ? rolagemNaTecla : window.scrollY;
    campo.style.height = "auto";
    const alta = (campo.scrollHeight + 2) + "px";
    if (campo.style.height !== alta) campo.style.height = alta;
    if (window.scrollY !== rolagem) window.scrollTo(0, rolagem);
    /* A folha tem a altura do seu texto e não deveria rolar por dentro, mas o
       Safari às vezes a rola assim mesmo para mostrar o cursor. Se rolasse, a
       letra sairia de cima da sua cor, que está no espelho, parado atrás. */
    if (campo.scrollTop) campo.scrollTop = 0;
  }

  /* Onde está o cursor na tela. A caixa de texto não sabe dizer, mas o
     espelho sabe: tem o mesmo texto quebrado nas mesmas linhas, então basta
     achar nele o ponto do cursor e medi-lo. */
  function ondeEstaOCursor(campo) {
    const espelho = campo.parentNode.querySelector(".espelho");
    if (!espelho) return null;
    let resta = campo.selectionEnd;
    const passeio = document.createTreeWalker(espelho, NodeFilter.SHOW_TEXT);
    let no = null, achado = null;
    while ((no = passeio.nextNode())) {
      if (resta <= no.nodeValue.length) { achado = no; break; }
      resta -= no.nodeValue.length;
    }
    if (!achado) return null;

    /* O caractere de trás do cursor é o que dá a linha dele. Se for o "\n",
       porém, ele mede o fim da linha de cima: nesse caso vale o da frente,
       que é o primeiro desta linha. */
    let alvo = achado, onde = resta;
    if (onde > 0 && achado.nodeValue.charAt(onde - 1) === "\n") {
      const seguinte = passeio.nextNode();
      if (seguinte && seguinte.nodeValue.length) { alvo = seguinte; onde = 1; }
    }

    /* Uma faixa vazia nem sempre tem medida — o Safari costuma devolver zero.
       Uma que abrace um caractere sempre tem. */
    const faixa = document.createRange();
    try {
      if (onde > 0) { faixa.setStart(alvo, onde - 1); faixa.setEnd(alvo, onde); }
      else if (alvo.nodeValue.length) { faixa.setStart(alvo, 0); faixa.setEnd(alvo, 1); }
      else return null;
    } catch (e) { return null; }
    const r = faixa.getBoundingClientRect();
    return (r && r.height) ? r : null;
  }

  /* A folha não rola por dentro — é toda de uma altura só — e o navegador não
     sai atrás do cursor: quem cuida disso é aqui.

     A meta é o cursor a um terço da altura da tela do aparelho. Acima dessa
     linha nada se mexe: escrevendo no alto da folha, a página fica quieta.
     Abaixo dela, a página sobe uma entrelinha de cada vez, no ritmo de quem
     digita, até o cursor alcançar a marca — e ali fica.

     Um terço da janela, e não da fresta que sobra acima do teclado: é a tela
     inteira que se tem diante dos olhos, e a fresta muda de tamanho conforme
     o teclado. Da fresta só se toma o pé, para o caso de ela ser tão rasa que
     a marca caia debaixo do teclado — aí a marca sobe para o que couber.

     O passo é curto — um nono de entrelinha —, um por tecla. Assim, quando a
     linha vira e o texto inteiro teria de saltar uma entrelinha de uma vez, o
     salto se reparte pelas teclas seguintes: a página escorrega até o lugar
     em vez de pular para ele. Nunca dois passos na mesma piscada: no celular
     uma tecla só dispara vários "input" seguidos — o corretor escreve, apaga
     e reescreve a palavra — e cada um deles adiantaria o seu passo. */
  const META_DO_CURSOR = 1 / 3;
  const PASSO_DO_CURSOR = 1 / 9;       // de entrelinha, a cada tecla
  const PISCADA = 50;                  // ms; menos do que isto é a mesma tecla
  let ultimoPasso = 0;

  /* O navegador tem a sua própria ideia de rolagem: ao crescer a folha com o
     que se digitou, ele arrasta a página para pôr o cursor à vista, e o
     arranco é grande — medidos 86 px de uma vez, contra os 4 do nosso passo.
     É esse arranco que aparecia como pulo, e ele acontece entre a tecla e o
     nosso código, de modo que só se desfaz depois: guarda-se no "beforeinput"
     onde a página estava e repõe-se ali.

     Só se desfaz, porém, quando o cursor já estava à vista — aí o arranco não
     servia para nada. Se estava escondido, o empurrão do navegador é
     bem-vindo: melhor ele do que escrever às cegas, e o nosso passo segue
     dali em diante. */
  let rolagemNaTecla = null;

  function cursorAVista(campo) {
    const onde = ondeEstaOCursor(campo);
    if (!onde) return false;
    const vv = window.visualViewport;
    const topo = vv ? vv.offsetTop : 0;
    const pe = topo + (vv ? vv.height : window.innerHeight);
    return onde.top >= topo && onde.bottom <= pe;
  }

  function marcarRolagem(campo) {
    rolagemNaTecla = cursorAVista(campo) ? window.scrollY : null;
  }

  function seguirCursor(campo) {
    const agora = Date.now();
    if (agora - ultimoPasso < PISCADA) return;
    ultimoPasso = agora;
    darUmPasso(campo);
  }

  function darUmPasso(campo) {
    const tela = campo.closest(".tela");
    if (!tela || tela.hidden) return;

    const estilo = getComputedStyle(campo);
    const linha = parseFloat(estilo.lineHeight) || 30;
    const rodape = tela.querySelector(".rodape-eco");
    const vv = window.visualViewport;
    const topo = vv ? vv.offsetTop : 0;
    const pe = topo + (vv ? vv.height : window.innerHeight) -
               (rodape ? rodape.offsetHeight : 0) - 6;

    let meta = topo + window.innerHeight * META_DO_CURSOR;
    if (meta > pe - linha) meta = pe - linha;

    const onde = ondeEstaOCursor(campo);
    let fim;
    if (onde) {
      fim = onde.bottom;
    } else if (campo.selectionEnd === campo.value.length) {
      // sem medida do cursor, vale o fim do texto — é onde ele está
      fim = campo.getBoundingClientRect().bottom - parseFloat(estilo.paddingBottom);
    } else {
      return;
    }

    const excesso = fim - meta;
    if (excesso <= 0) return;
    window.scrollBy(0, Math.min(excesso, Math.max(2, linha * PASSO_DO_CURSOR)));
  }

  /* ── linhas em branco no fim ──────────────────────────────────────────
     Abaixo do texto há sempre oito linhas de folga (o padding-bottom da folha,
     no estilo). Tocar numa delas põe ali o cursor, com as quebras de linha que
     faltam; as que sobrarem no fim não se guardam (semSobra). As quebras só
     entram na hora do toque: completar o texto enquanto se digita atrapalharia
     o teclado do celular e o desfazer. */
  let pondoLinhas = false;

  function semSobra(txt) { return txt.replace(/\s+$/, ""); }

  function porLinhas(campo, n) {
    campo.setSelectionRange(campo.value.length, campo.value.length);
    pondoLinhas = true;                  // só linha em branco: ainda não é edição
    try { document.execCommand("insertText", false, "\n".repeat(n)); } finally { pondoLinhas = false; }
  }

  /* Quantas linhas abaixo da última está o ponto y da tela: mede-se numa cópia
     da folha, para não mexer na rolagem. */
  function linhasAbaixo(campo, y) {
    const copia = campo.cloneNode();
    copia.removeAttribute("id");
    copia.value = campo.value;
    copia.style.cssText = "position:absolute;visibility:hidden;flex:none;height:0;min-height:0;width:" +
                          campo.offsetWidth + "px";
    campo.after(copia);
    const estilo = getComputedStyle(copia);
    const fim = copia.scrollHeight - parseFloat(estilo.paddingBottom);
    const linha = parseFloat(estilo.lineHeight);
    copia.remove();
    return Math.ceil((y - campo.getBoundingClientRect().top - fim) / linha);
  }

  document.addEventListener("click", function (ev) {
    const campo = ev.target;
    if (!campo.matches("textarea.folha") || campo.readOnly || ev.detail > 1) return;
    if (campo.selectionStart !== campo.selectionEnd || !campo.value.trim()) return;
    const n = linhasAbaixo(campo, ev.clientY);
    if (n > 0) porLinhas(campo, n);
  });

  document.addEventListener("keydown", function (ev) {
    const campo = ev.target;
    if (ev.key !== "ArrowDown" || ev.shiftKey || ev.ctrlKey || ev.altKey || ev.isComposing) return;
    if (!campo.matches("textarea.folha") || campo.readOnly) return;
    if (campo.selectionStart !== campo.value.length || !campo.value.trim() || /\n{8}$/.test(campo.value)) return;
    ev.preventDefault();
    porLinhas(campo, 1);
  });

  function abrirTela(id) {
    if (pilha.indexOf(id) >= 0) return;
    const antiga = telaVisivel();
    rolagens[antiga] = window.scrollY;
    $(antiga).hidden = true;
    pilha.push(id);
    mostrar(id);
    window.scrollTo(0, 0);
    degrau();
  }

  function fecharTopo() {
    if (!pilha.length) return false;
    const id = pilha.pop();
    if (id === "#tela-leitura") largarLeitura();
    $(id).hidden = true;
    const volta = telaVisivel();
    mostrar(volta);
    window.scrollTo(0, rolagens[volta] || 0);
    return true;
  }

  window.addEventListener("resize", function () {
    const campo = $(telaVisivel()).querySelector(".folha");
    if (campo) ajustarAltura(campo);
  });

  window.addEventListener("popstate", function () {
    if (!fecharTopo()) degrau();
  });
  try { history.replaceState({ app: "oracaoMental", raiz: true }, ""); } catch (e) { /* idem */ }

  document.addEventListener("click", function (ev) {
    const alvo = ev.target.closest("[data-voltar]");
    if (alvo) history.back();
  });

  /* ──────────────────────── A folha do turno ──────────────────────── */

  let chaveAberta = chaveAgora();
  let chaveLeitura = "";

  function pintarCabeca() {
    const p = partes(chaveAberta);
    $("#rot-turno").textContent = rotuloTurno(p.turno);
    $("#rot-data").textContent = rotuloData(p.data);
  }

  function pintarEco() {
    const n = palavras($("#folha").value);
    const conta = n === 0 ? "" : n === 1 ? "1 palavra" : n + " palavras";
    $("#eco").innerHTML = "<span>" + estadoDaFolha() + "</span><span>" + conta + "</span>";
    $("#sinc-alerta").hidden = !(sincLigada() && sincErro);
  }

  function estadoDaFolha() { return estadoDe(chaveAberta); }

  function estadoDe(chave) {
    if (!sincLigada()) return temTexto(chave) ? "só neste aparelho" : "";
    if (sincronizando) return "enviando…";
    if (sincErro) return "<span class=\"erro\">não subiu: " + sincErro + "</span>";
    if (pendente(chave)) return "<span class=\"sujo\">por enviar</span>";
    return temTexto(chave) ? "guardado" : "";
  }

  function abrirFolhaAtual(avisando) {
    chaveAberta = chaveAgora();
    const campo = $("#folha");
    campo.value = texto(chaveAberta);
    ajustarAltura(campo);
    pintarCabeca();
    pintarEco();
    if (avisando) avisar("Virou o turno — a folha recomeça");
  }

  /* a folha aberta troca sozinha ao meio-dia e à meia-noite */
  function conferirTurno() {
    if (chaveAgora() === chaveAberta) return false;
    salvarLogo();
    sincronizar(false);
    abrirFolhaAtual(true);
    return true;
  }

  $("#folha").addEventListener("beforeinput", function () { marcarRolagem($("#folha")); });

  $("#folha").addEventListener("input", function () {
    if (pondoLinhas) { ajustarAltura($("#folha")); rolagemNaTecla = null; return; }
    escrever(chaveAberta, semSobra($("#folha").value));
    ajustarAltura($("#folha"));
    seguirCursor($("#folha"));
    rolagemNaTecla = null;
    if (conferirTurno()) return;           // digitou no minuto exato da virada
    pintarEco();
    agendarEnvio();
  });

  /* ─────────────────── O arquivo: meses, dias, turnos ───────────────────
     A lista da tela do arquivo é montada com o que há no aparelho e com o
     que o GitHub responde ao ser perguntado que pastas existem. Sem rede,
     resta o que está no aparelho — e é o bastante para os dias recentes. */

  let indice = carregarIndice();
  const anoAtual = new Date().getFullYear();
  const anosAbertos = {};
  let mesAberto = "";
  const diasAbertos = {};

  function carregarIndice() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(CHAVE_INDICE) || "null"); } catch (e) { d = null; }
    d = d || {};
    return {
      anos: Array.isArray(d.anos) ? d.anos.map(String) : [],
      anosEm: Number(d.anosEm) || 0,
      meses: (d.meses && typeof d.meses === "object") ? d.meses : {},
      dias: (d.dias && typeof d.dias === "object") ? d.dias : {}
    };
  }

  function salvarIndice() {
    try { localStorage.setItem(CHAVE_INDICE, JSON.stringify(indice)); } catch (e) { /* paciência */ }
  }

  function chavesLocais() {
    return Object.keys(estado.textos).filter(k => estado.textos[k].t.trim());
  }

  function anosComAlgo() {
    const vistos = {};
    indice.anos.forEach(a => { vistos[a] = 1; });
    chavesLocais().forEach(k => { vistos[partes(k).ano] = 1; });
    return Object.keys(vistos).filter(a => /^\d{4}$/.test(a)).sort().reverse();
  }

  function mesesComAlgo(ano) {
    const vistos = {};
    (indice.meses[ano] || []).forEach(m => { vistos[m] = 1; });
    chavesLocais().forEach(k => { const p = partes(k); if (p.ano === ano) vistos[p.mes] = 1; });
    return Object.keys(vistos).sort().reverse();
  }

  /* { "03": ["manha","tarde"] } */
  function diasDoMes(anoMes) {
    const mapa = {};
    const guardado = indice.dias[anoMes] || {};
    Object.keys(guardado).forEach(function (dia) {
      mapa[dia] = {};
      (guardado[dia] || []).forEach(t => { mapa[dia][t] = 1; });
    });
    chavesLocais().forEach(function (k) {
      const p = partes(k);
      if (p.anoMes !== anoMes) return;
      if (!mapa[p.dia]) mapa[p.dia] = {};
      mapa[p.dia][p.turno] = 1;
    });
    const saida = {};
    Object.keys(mapa).sort().forEach(function (dia) {
      saida[dia] = ["manha", "tarde"].filter(t => mapa[dia][t]);
    });
    return saida;
  }

  /* ── a tela do arquivo ── */
  function pintarArquivo() {
    const alvo = $("#lista-meses");
    alvo.innerHTML = "";
    const hoje = new Date();

    for (let m = hoje.getMonth() + 1; m >= 1; m--) {
      alvo.appendChild(linhaMes(anoAtual + "-" + doisDigitos(m), MESES[m - 1], false));
    }

    anosComAlgo().filter(a => Number(a) < anoAtual).forEach(function (ano) {
      alvo.appendChild(linhaAno(ano));
      if (anosAbertos[ano]) {
        mesesComAlgo(ano).forEach(function (mes) {
          alvo.appendChild(linhaMes(ano + "-" + mes, MESES[Number(mes) - 1], true));
        });
      }
    });
  }

  /* A conta de orações do mês só aparece depois de o mês ter sido aberto uma
     vez — é ali que se pergunta ao GitHub quais dias existem. O mês apagado é
     o que se sabe vazio: o ano já foi lido e a pasta dele não está lá.     */
  function linhaMes(anoMes, nome, recuado) {
    const ano = anoMes.split("-")[0], mes = anoMes.split("-")[1];
    const b = document.createElement("button");
    b.type = "button";
    b.className = "linha-lista" + (recuado ? " mes-de-ano" : "");
    const quantos = contarNoMes(anoMes);
    const temPasta = (indice.meses[ano] || []).indexOf(mes) >= 0;
    if (indice.meses[ano] && !temPasta && !quantos) b.classList.add("vazia");
    const contado = !sincLigada() || !!indice.dias[anoMes];
    b.innerHTML = "<span class=\"nome\"></span><span class=\"conta\"></span>";
    b.querySelector(".nome").textContent = nome;
    b.querySelector(".conta").textContent =
      (contado && quantos) ? (quantos === 1 ? "1 oração" : quantos + " orações") : "";
    b.addEventListener("click", () => abrirMes(anoMes));
    return b;
  }

  function contarNoMes(anoMes) {
    const dias = diasDoMes(anoMes);
    return Object.keys(dias).reduce((s, d) => s + dias[d].length, 0);
  }

  function linhaAno(ano) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "linha-lista linha-ano" + (anosAbertos[ano] ? " aberto" : "");
    b.innerHTML = "<span class=\"nome\"></span><span class=\"seta\"></span>";
    b.querySelector(".nome").textContent = ano;
    b.querySelector(".seta").textContent = anosAbertos[ano] ? "▾" : "▸";
    b.addEventListener("click", function () {
      anosAbertos[ano] = !anosAbertos[ano];
      pintarArquivo();
      if (anosAbertos[ano]) buscarMeses(ano);
    });
    return b;
  }

  function abrirArquivo() {
    pintarArquivo();
    abrirTela("#tela-arquivo");
    buscarAnos();
    buscarMeses(String(anoAtual));
  }

  /* ── a tela de um mês ── */
  function abrirMes(anoMes) {
    mesAberto = anoMes;
    Object.keys(diasAbertos).forEach(k => delete diasAbertos[k]);
    $("#rot-mes").textContent = rotuloMes(anoMes);
    pintarDias();
    abrirTela("#tela-mes");
    buscarDias(anoMes);
  }

  function pintarDias() {
    const alvo = $("#lista-dias");
    alvo.innerHTML = "";
    const dias = diasDoMes(mesAberto);
    const lista = Object.keys(dias).sort().reverse();

    if (!lista.length) {
      const p = document.createElement("p");
      p.className = "aviso-lista";
      p.textContent = buscando ? "Buscando…" : "Nenhuma oração neste mês.";
      alvo.appendChild(p);
      return;
    }

    lista.forEach(function (dia) {
      const caixa = document.createElement("div");
      caixa.className = "linha-dia";

      const cabeca = document.createElement("button");
      cabeca.type = "button";
      cabeca.className = "dia-cabeca";
      cabeca.innerHTML = "<span class=\"nome\"></span><span class=\"conta\"></span>";
      const data = mesAberto + "-" + dia;
      cabeca.querySelector(".nome").textContent =
        Number(dia) + " · " + DIAS_SEMANA[new Date(data + "T12:00:00").getDay()];
      cabeca.querySelector(".conta").textContent =
        dias[dia].map(t => t === "tarde" ? "tarde" : "manhã").join(" · ");
      cabeca.addEventListener("click", function () {
        diasAbertos[dia] = !diasAbertos[dia];
        pintarDias();
        if (diasAbertos[dia]) dias[dia].forEach(t => buscarTexto(chaveDe(data, t)));
      });
      caixa.appendChild(cabeca);

      /* Aberto o dia, as orações dele aparecem inteiras, uma debaixo da
         outra — não há o que escolher. Cada uma tem o seu "Editar", que é
         quem leva à tela de leitura, onde se pode mexer no texto. */
      if (diasAbertos[dia]) {
        const oracoes = document.createElement("div");
        oracoes.className = "oracoes-do-dia";
        dias[dia].forEach(function (t) {
          const chave = chaveDe(data, t);

          const bloco = document.createElement("article");
          bloco.className = "oracao-antiga";

          const alto = document.createElement("div");
          alto.className = "oracao-cabeca";
          const titulo = document.createElement("span");
          titulo.className = "titulo";
          titulo.textContent = rotuloTurno(t);
          const editar = document.createElement("button");
          editar.type = "button";
          editar.className = "botao-fino";
          editar.textContent = "Editar";
          editar.addEventListener("click", () => abrirLeitura(chave));
          alto.appendChild(titulo);
          alto.appendChild(editar);

          const corpo = document.createElement("div");
          corpo.className = "corpo-oracao";
          if (temTexto(chave)) {
            corpo.innerHTML = htmlDosParagrafos(texto(chave));
          } else {
            corpo.classList.add("esperando");
            corpo.textContent = buscando ? "Buscando…" : "Não foi possível buscar esta oração.";
          }

          bloco.appendChild(alto);
          bloco.appendChild(corpo);
          oracoes.appendChild(bloco);
        });
        caixa.appendChild(oracoes);
      }
      alvo.appendChild(caixa);
    });
  }

  /* ── a tela de leitura ── */
  function abrirLeitura(chave) {
    chaveLeitura = chave;
    const p = partes(chave);
    $("#leitura-turno").textContent = rotuloTurno(p.turno);
    $("#leitura-data").textContent = rotuloData(p.data);
    const campo = $("#leitura");
    campo.value = texto(chave);
    campo.readOnly = true;
    $("#btn-editar").textContent = "Editar";
    $("#btn-editar").classList.remove("aceso");
    pintarEcoLeitura();
    abrirTela("#tela-leitura");
    if (!temTexto(chave)) {
      buscarTexto(chave).then(function () {
        if (chaveLeitura !== chave) return;
        if (campo.readOnly) { campo.value = texto(chave); ajustarAltura(campo); }
        pintarEcoLeitura();
      });
    }
  }

  function pintarEcoLeitura() {
    const n = palavras($("#leitura").value);
    const dir = n === 0 ? "" : n === 1 ? "1 palavra" : n + " palavras";
    let esq = "";
    if (!$("#leitura").readOnly) esq = estadoDe(chaveLeitura);
    else if (!texto(chaveLeitura)) esq = buscando ? "buscando…" : "";
    $("#eco-leitura").innerHTML = "<span>" + esq + "</span><span>" + dir + "</span>";
  }

  function largarLeitura() {
    if (!$("#leitura").readOnly) salvarLogo();
    chaveLeitura = "";
    if (mesAberto) pintarDias();
    pintarEco();
  }

  $("#btn-editar").addEventListener("click", function () {
    const campo = $("#leitura");
    if (campo.readOnly) {
      campo.readOnly = false;
      campo.spellcheck = true;
      ajustarAltura(campo);                      // abre as linhas em branco do fim
      $("#btn-editar").textContent = "Pronto";
      $("#btn-editar").classList.add("aceso");
      campo.focus();
      const fim = campo.value.length;
      try { campo.setSelectionRange(fim, fim); } catch (e) { /* nada */ }
    } else {
      campo.readOnly = true;
      $("#btn-editar").textContent = "Editar";
      $("#btn-editar").classList.remove("aceso");
      campo.blur();
      ajustarAltura(campo);
      salvarLogo();
      sincronizar(false);
    }
    pintarEcoLeitura();
  });

  $("#leitura").addEventListener("beforeinput", function () { marcarRolagem($("#leitura")); });

  $("#leitura").addEventListener("input", function () {
    if ($("#leitura").readOnly || !chaveLeitura) { rolagemNaTecla = null; return; }
    if (pondoLinhas) { ajustarAltura($("#leitura")); rolagemNaTecla = null; return; }
    escrever(chaveLeitura, semSobra($("#leitura").value));
    ajustarAltura($("#leitura"));
    seguirCursor($("#leitura"));
    rolagemNaTecla = null;
    if (chaveLeitura === chaveAberta) $("#folha").value = $("#leitura").value;
    pintarEcoLeitura();
    agendarEnvio();
  });

  /* ─────────────────────── Sincronia com o GitHub ───────────────────────
     Um arquivo de texto por turno, em oracoes/AAAA/MM/AAAA-MM-DD-turno.txt.
     Cada aparelho guarda o sha do que leu por último: se o GitHub recusa a
     gravação porque o arquivo mudou, o texto de lá é lido e mesclado com o
     daqui antes de tentar de novo — o que se escreveu nunca se perde.    */

  const DONO = "gereneto";
  const REPO = "oracao-mental-dados";
  const RAMO = "main";
  const PASTA = "oracoes";
  const ALVO = DONO + "/" + REPO;

  let sinc = carregarSinc();
  let sincronizando = false;
  let sincPendente = false;
  let sincTimer = null;
  let sincErro = "";
  let buscando = false;

  function carregarSinc() {
    let s = null;
    try { s = JSON.parse(localStorage.getItem(CHAVE_SINC) || "null"); } catch (e) { s = null; }
    s = s || {};
    return { token: String(s.token || "").trim(), em: Number(s.em) || 0 };
  }

  function salvarSinc() {
    try { localStorage.setItem(CHAVE_SINC, JSON.stringify(sinc)); }
    catch (e) { avisar("Não foi possível guardar a configuração"); }
  }

  function sincLigada() { return !!sinc.token; }

  /* base64 que aguenta acento */
  function paraBase64(txt) {
    const bytes = new TextEncoder().encode(txt);
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    }
    return btoa(bin);
  }

  function deBase64(b64) {
    const bin = atob(String(b64).replace(/\s+/g, ""));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  function caminhoDe(chave) {
    const p = partes(chave);
    return PASTA + "/" + p.ano + "/" + p.mes + "/" + p.data + "-" + p.turno + ".txt";
  }

  function chaveDoArquivo(nome) {
    const m = /^(\d{4}-\d{2}-\d{2})-(manha|tarde)\.txt$/.exec(nome || "");
    return m ? chaveDe(m[1], m[2]) : null;
  }

  function urlDe(caminho) {
    return "https://api.github.com/repos/" +
           encodeURIComponent(DONO) + "/" + encodeURIComponent(REPO) +
           "/contents/" + caminho.split("/").map(encodeURIComponent).join("/");
  }

  function cabecalhos() {
    return {
      "Authorization": "Bearer " + sinc.token,
      "Accept": "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28"
    };
  }

  function recado(status) {
    if (status === 401) return "o token foi recusado";
    if (status === 403) return "o token não tem permissão de escrita";
    if (status === 404) return "repositório não encontrado para este token";
    if (status >= 500) return "o GitHub não respondeu";
    return "erro " + status;
  }

  async function listar(caminho) {
    const r = await fetch(urlDe(caminho) + "?ref=" + encodeURIComponent(RAMO) + "&_=" + Date.now(),
                          { headers: cabecalhos(), cache: "no-store" });
    if (r.status === 404) return [];
    if (!r.ok) throw new Error(recado(r.status));
    const j = await r.json();
    return Array.isArray(j) ? j : [];
  }

  async function lerRemoto(chave) {
    const r = await fetch(urlDe(caminhoDe(chave)) + "?ref=" + encodeURIComponent(RAMO) + "&_=" + Date.now(),
                          { headers: cabecalhos(), cache: "no-store" });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(recado(r.status));
    const j = await r.json();
    let txt = "";
    try { txt = deBase64(j.content || ""); } catch (e) { txt = ""; }
    return { texto: txt, sha: j.sha };
  }

  /* devolve o sha novo, ou "conflito" quando o arquivo mudou lá */
  async function gravarRemoto(chave, txt, sha) {
    const p = partes(chave);
    const corpo = {
      message: "Oração — " + p.data + " " + (p.turno === "tarde" ? "tarde" : "manhã"),
      content: paraBase64(txt),
      branch: RAMO
    };
    if (sha) corpo.sha = sha;
    const r = await fetch(urlDe(caminhoDe(chave)), {
      method: "PUT",
      headers: Object.assign({ "Content-Type": "application/json" }, cabecalhos()),
      body: JSON.stringify(corpo)
    });
    if (r.status === 409 || r.status === 422) return "conflito";
    if (!r.ok) throw new Error(recado(r.status));
    const j = await r.json();
    return (j && j.content && j.content.sha) || null;
  }

  async function apagarRemoto(chave, sha) {
    const p = partes(chave);
    const r = await fetch(urlDe(caminhoDe(chave)), {
      method: "DELETE",
      headers: Object.assign({ "Content-Type": "application/json" }, cabecalhos()),
      body: JSON.stringify({ message: "Apagada — " + p.data + " " + p.turno, sha: sha, branch: RAMO })
    });
    if (r.status === 404) return "sumiu";
    if (r.status === 409 || r.status === 422) return "conflito";
    if (!r.ok) throw new Error(recado(r.status));
    return "apagado";
  }

  /* Duas versões do mesmo turno: se uma contém a outra, fica a maior; se não,
     ficam as duas, uma depois da outra. Nada do que se rezou se perde. */
  const RUBRICA_DE_MESCLA = "— outra versão deste turno —";
  const SEPARADOR = "\n\n" + RUBRICA_DE_MESCLA + "\n\n";

  function mesclar(daqui, dela) {
    const nu = s => String(s || "").replace(/\s+/g, " ").trim();
    const a = nu(daqui), b = nu(dela);
    if (!b) return daqui;
    if (!a) return dela;
    if (a.indexOf(b) >= 0) return daqui;
    if (b.indexOf(a) >= 0) return dela;
    /* Divergiram: ficam os dois. O texto de lá pode já trazer versões
       grudadas de antes, e por isso vem repartido — cada pedaço entra só se
       ainda não estiver aqui, para uma mescla não empilhar o que a outra já
       tinha juntado. */
    const restos = String(dela).split(RUBRICA_DE_MESCLA)
      .map(p => p.trim())
      .filter(p => p && a.indexOf(nu(p)) < 0);
    if (!restos.length) return daqui;
    return daqui.replace(/\s+$/, "") + SEPARADOR + restos.join(SEPARADOR);
  }

  async function reconciliar(chave) {
    const lido = await lerRemoto(chave);
    const e = estado.textos[chave];
    if (!e) return;
    if (!lido) { e.sha = null; return; }
    const juntos = mesclar(e.t, lido.texto);
    if (juntos !== e.t) {
      e.t = juntos;
      e.em = Date.now();
      if (chave === chaveAberta) { $("#folha").value = juntos; ajustarAltura($("#folha")); }
      if (chave === chaveLeitura && $("#leitura").readOnly) {
        $("#leitura").value = juntos; ajustarAltura($("#leitura"));
      }
    }
    e.sha = lido.sha;
    salvar();
  }

  async function enviarUm(chave) {
    for (let tentativa = 0; tentativa < 3; tentativa++) {
      const e = estado.textos[chave];
      if (!e) return;
      const alvo = e.t;
      const marca = e.em;                       // o que se escreveu depois vai na próxima

      if (!alvo.trim()) {
        if (e.sha) {
          const r = await apagarRemoto(chave, e.sha);
          if (r === "conflito") { await reconciliar(chave); continue; }
          e.sha = null;
        }
      } else {
        const r = await gravarRemoto(chave, alvo, e.sha);
        if (r === "conflito") { await reconciliar(chave); continue; }
        e.sha = r;
        lembrarNoIndice(chave);
      }
      e.env = Math.max(e.env || 0, marca);
      salvar();
      return;
    }
    throw new Error("houve gravação simultânea");
  }

  /* Traz o texto de lá. Se o daqui tem coisa por enviar, não mexe: a mescla
     acontece na hora de gravar. */
  async function puxar(chave) {
    if (pendente(chave)) return false;
    const lido = await lerRemoto(chave);
    const e = estado.textos[chave];
    if (!lido) {
      if (e && e.sha) { e.sha = null; salvar(); }
      return false;
    }
    if (e && e.t === lido.texto) { e.sha = lido.sha; salvar(); return false; }
    estado.textos[chave] = { t: lido.texto, em: 0, env: Date.now(), sha: lido.sha };
    salvar();
    if (chave === chaveAberta) {
      const campo = $("#folha");
      const foco = document.activeElement === campo;
      campo.value = lido.texto;
      ajustarAltura(campo);
      if (foco) { const f = campo.value.length; try { campo.setSelectionRange(f, f); } catch (er) { /* nada */ } }
      pintarEco();
    }
    if (chave === chaveLeitura && $("#leitura").readOnly) {
      $("#leitura").value = lido.texto;
      ajustarAltura($("#leitura"));
      pintarEcoLeitura();
    }
    return true;
  }

  async function buscarTexto(chave) {
    if (temTexto(chave) || !sincLigada()) return false;
    buscando = true;
    try { return await puxar(chave); }
    catch (e) { sincErro = e && e.message ? e.message : "falhou"; return false; }
    finally {
      buscando = false;
      if (!$("#tela-mes").hidden) pintarDias();
      if (!$("#tela-leitura").hidden) pintarEcoLeitura();
    }
  }

  function lembrarNoIndice(chave) {
    const p = partes(chave);
    if (indice.anos.indexOf(p.ano) < 0) indice.anos.push(p.ano);
    const meses = indice.meses[p.ano];
    if (meses && meses.indexOf(p.mes) < 0) meses.push(p.mes);
    const dias = indice.dias[p.anoMes];
    if (dias) {
      if (!dias[p.dia]) dias[p.dia] = [];
      if (dias[p.dia].indexOf(p.turno) < 0) dias[p.dia].push(p.turno);
    }
    salvarIndice();
  }

  /* ── perguntar ao GitHub que pastas existem ── */
  async function buscarAnos() {
    if (!sincLigada()) return;
    try {
      const itens = await listar(PASTA);
      indice.anos = itens.filter(i => i.type === "dir" && /^\d{4}$/.test(i.name)).map(i => i.name);
      indice.anosEm = Date.now();
      salvarIndice();
      if (!$("#tela-arquivo").hidden) pintarArquivo();
    } catch (e) { /* sem rede: fica o que há no aparelho */ }
  }

  async function buscarMeses(ano) {
    if (!sincLigada()) return;
    try {
      const itens = await listar(PASTA + "/" + ano);
      indice.meses[ano] = itens.filter(i => i.type === "dir" && /^\d{2}$/.test(i.name)).map(i => i.name);
      salvarIndice();
      if (!$("#tela-arquivo").hidden) pintarArquivo();
    } catch (e) { /* idem */ }
  }

  async function buscarDias(anoMes) {
    if (!sincLigada()) return;
    const p = anoMes.split("-");
    buscando = true;
    if (!$("#tela-mes").hidden) pintarDias();
    try {
      const itens = await listar(PASTA + "/" + p[0] + "/" + p[1]);
      const mapa = {};
      itens.forEach(function (i) {
        if (i.type !== "file") return;
        const chave = chaveDoArquivo(i.name);
        if (!chave) return;
        const q = partes(chave);
        if (!mapa[q.dia]) mapa[q.dia] = [];
        if (mapa[q.dia].indexOf(q.turno) < 0) mapa[q.dia].push(q.turno);
      });
      indice.dias[anoMes] = mapa;
      salvarIndice();
    } catch (e) { /* idem */ }
    finally {
      buscando = false;
      if (mesAberto === anoMes && !$("#tela-mes").hidden) pintarDias();
    }
  }

  /* ── a rodada de sincronia ── */
  async function sincronizar(porOrdem) {
    if (!sincLigada()) { if (porOrdem) avisar("A sincronia não está configurada"); return; }
    if (sincronizando) { sincPendente = true; return; }
    sincronizando = true;
    sincErro = "";
    pintarEco();
    pintarSinc();

    try {
      const fila = Object.keys(estado.textos).filter(pendente).sort();
      for (let i = 0; i < fila.length; i++) await enviarUm(fila[i]);
      await puxar(chaveAberta);
      sinc.em = Date.now();
      salvarSinc();
      if (porOrdem) avisar("Sincronizado");
    } catch (e) {
      sincErro = e && e.message ? e.message : "falhou";
      if (porOrdem) avisar("Não sincronizou: " + sincErro);
    } finally {
      sincronizando = false;
      pintarEco();
      pintarSinc();
      if (!$("#tela-leitura").hidden) pintarEcoLeitura();
      if (sincPendente) { sincPendente = false; agendarEnvio(3000); }
    }
  }

  function agendarEnvio(atraso) {
    if (!sincLigada()) return;
    clearTimeout(sincTimer);
    sincTimer = setTimeout(() => sincronizar(false), atraso == null ? 8000 : atraso);
  }

  /* ─────────────────────────── Tela de ajustes ─────────────────────────── */

  function quandoFoi(ms) {
    if (!ms) return "ainda não sincronizou";
    const s = Math.round((Date.now() - ms) / 1000);
    if (s < 90) return "agora há pouco";
    const m = Math.round(s / 60);
    if (m < 60) return "há " + m + " min";
    const h = Math.round(m / 60);
    if (h < 24) return "há " + h + (h === 1 ? " hora" : " horas");
    return "há " + Math.round(h / 24) + " dias";
  }

  function pintarSinc() {
    const eco = $("#sinc-estado");
    if (!eco) return;
    const porEnviar = Object.keys(estado.textos).filter(pendente).length;
    let txt;
    if (!sincLigada()) {
      txt = "Desligada. As orações ficam só neste aparelho.";
    } else if (sincronizando) {
      txt = "Sincronizando…";
    } else if (sincErro) {
      txt = "A última tentativa falhou: " + sincErro + ".";
    } else {
      txt = "Ligada em " + ALVO + "  ·  " + quandoFoi(sinc.em) +
            (porEnviar ? "  ·  " + porEnviar + (porEnviar === 1 ? " turno" : " turnos") + " por enviar" : "");
    }
    eco.textContent = txt;
    eco.classList.toggle("sinc-erro", !!sincErro);
    $("#btn-sinc-desligar").hidden = !sincLigada();
    $("#btn-sinc-agora").hidden = !sincLigada();
    $("#btn-sinc-config").textContent = sincLigada() ? "Trocar o token" : "Configurar";
  }

  $("#btn-sinc-config").addEventListener("click", function () {
    const campos = $("#sinc-campos");
    campos.hidden = !campos.hidden;
    if (campos.hidden) return;
    $("#sinc-alvo").textContent = ALVO;
    $("#sinc-token").value = "";
    $("#sinc-token").placeholder = sinc.token ? "token guardado — preencha só para trocar" : "github_pat_…";
    setTimeout(() => $("#sinc-token").focus(), 60);
  });

  $("#btn-sinc-guardar").addEventListener("click", function () {
    const token = $("#sinc-token").value.trim();
    if (!token) { avisar("Falta o token"); return; }
    sinc.token = token;
    salvarSinc();
    $("#sinc-token").value = "";
    $("#sinc-campos").hidden = true;
    pintarSinc();
    sincronizar(true);
    buscarAnos();
    buscarMeses(String(anoAtual));
  });

  $("#btn-sinc-agora").addEventListener("click", () => sincronizar(true));

  $("#btn-sinc-desligar").addEventListener("click", function () {
    if (!confirm("Desligar a sincronia e apagar o token deste aparelho?")) return;
    sinc.token = ""; sinc.em = 0;
    salvarSinc();
    pintarSinc();
    pintarEco();
    avisar("Sincronia desligada");
  });

  /* ─────────────────────────── Ligações ─────────────────────────── */

  $("#btn-arquivo").addEventListener("click", abrirArquivo);
  $("#btn-ajustes").addEventListener("click", function () {
    pintarSinc();
    $("#sinc-campos").hidden = true;
    abrirTela("#tela-ajustes");
  });
  $("#sinc-alerta").addEventListener("click", function () {
    pintarSinc();
    abrirTela("#tela-ajustes");
  });

  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "hidden") {
      salvarLogo();
      /* sair do app não pode ser motivo para o texto ficar só aqui: se ainda
         há o que enviar, tenta-se agora, sem esperar os oito segundos */
      if (sincLigada() && Object.keys(estado.textos).some(pendente)) sincronizar(false);
      return;
    }
    conferirTurno();
    pintarEco();
    if (sincLigada()) sincronizar(false);
  });

  /* outra aba gravou: o que ela escreveu entra aqui na hora */
  window.addEventListener("storage", function (ev) {
    if (ev.key && ev.key !== CHAVE) return;
    if (!juntarDoAparelho()) return;
    const campo = $("#folha");
    if (!pendente(chaveAberta) && document.activeElement !== campo &&
        campo.value !== texto(chaveAberta)) {
      campo.value = texto(chaveAberta);
      ajustarAltura(campo);
    }
    pintarEco();
    if (mesAberto && !$("#tela-mes").hidden) pintarDias();
  });

  window.addEventListener("pagehide", salvarLogo);
  window.addEventListener("blur", salvarLogo);

  setInterval(function () {
    conferirTurno();
    if (sincLigada() && Object.keys(estado.textos).some(pendente)) agendarEnvio(1500);
  }, 20000);

  /* ─────────────────────────── Arranque ─────────────────────────── */

  abrirFolhaAtual(false);
  pintarSinc();
  if (sincLigada()) sincronizar(false);

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("sw.js").catch(() => { /* sem cache offline */ });
    });
  }
})();

/* =====================================================
   VITRINE
   Gera uma página separada (vitrine-tfardas.html) para os clientes da loja.
   Ela leva só nome, foto, descrição e valor de venda — nunca custo ou estoque.
   O cliente escolhe os produtos e as quantidades e envia o pedido pelo WhatsApp.
   ===================================================== */

// Deixa o número no formato do wa.me: 55 + DDD + número, só dígitos
function numeroWhats(txt) {
  let n = String(txt || '').replace(/\D/g, '').replace(/^0+/, '');
  if (n.length === 10 || n.length === 11) n = '55' + n;
  return /^55\d{10,11}$/.test(n) ? n : '';
}

function produtosVitrine() {
  const comEsgotados = db.config.esgotados !== false;
  return db.produtos.filter(p => comEsgotados || p.qtd > 0);
}

function telaVitrine() {
  const c = db.config;
  const total = produtosVitrine().length;
  main.innerHTML = `
    <header class="topo"><div><h1>Vitrine</h1><p>Página para seus clientes escolherem os produtos e pedirem pelo WhatsApp</p></div></header>
    <div class="duas">
      <section class="painel">
        <h2>Configurar vitrine</h2>
        <form id="fv">
          <label>WhatsApp que recebe os pedidos (com DDD)<input name="whats" required inputmode="tel" placeholder="(34) 99999-9999" value="${esc(c.whatsapp || WHATS_LOJA)}"></label>
          <label>Frase de apresentação (opcional)<input name="frase" maxlength="120" placeholder="Ex: Fardamentos e artigos militares" value="${esc(c.frase || '')}"></label>
          <label class="check"><input type="checkbox" name="esgotados" ${c.esgotados !== false ? 'checked' : ''}> Mostrar também produtos sem estoque</label>
          <p class="custo" id="vTotal" style="margin-bottom:12px"><b>${total}</b> produto(s) vão aparecer na vitrine. Só nome, foto, descrição e valor de venda.</p>
          <div class="mbtns" style="flex-wrap:wrap">
            <button type="button" class="sec" id="vPrev">${ico('ver')} Visualizar</button>
            <button class="btn">${ico('baixar')} Baixar vitrine</button>
          </div>
        </form>
      </section>
      <section class="painel">
        <h2>Como enviar para os clientes</h2>
        <ol class="passos">
          <li>Clique em <b>Baixar vitrine</b>. Vai ser salvo o arquivo <b>vitrine-tfardas.html</b>.</li>
          <li>Publique o arquivo para ter um link: entre em <b>app.netlify.com/drop</b> e arraste o arquivo para lá (é grátis).</li>
          <li>Mande o link para os clientes no WhatsApp, Instagram ou status.</li>
          <li>O cliente escolhe os produtos, as quantidades e toca em <b>Enviar pedido</b>. O pedido chega no seu WhatsApp, pronto para você fechar a venda.</li>
        </ol>
        <p class="custo" style="margin-top:12px">${ico('alerta')} Mudou preço ou cadastrou produto novo? Baixe a vitrine de novo e publique outra vez para o link ficar atualizado.</p>
      </section>
    </div>`;

  const f = $('#fv');
  const ler = () => {
    db.config.whatsapp = f.whats.value.trim();
    db.config.frase = f.frase.value.trim();
    db.config.esgotados = f.esgotados.checked;
    salvar();
    $('#vTotal').innerHTML = `<b>${produtosVitrine().length}</b> produto(s) vão aparecer na vitrine. Só nome, foto, descrição e valor de venda.`;
  };
  const validar = () => {
    ler();
    if (!numeroWhats(db.config.whatsapp)) { toast('Digite o WhatsApp com DDD. Ex: (34) 99999-9999', 'erro'); f.whats.focus(); return false; }
    if (!produtosVitrine().length) { toast('Nenhum produto para mostrar. Cadastre produtos primeiro.', 'erro'); return false; }
    return true;
  };
  f.esgotados.onchange = ler;
  f.onsubmit = e => {
    e.preventDefault();
    if (!validar()) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([htmlVitrine()], { type:'text/html' }));
    a.download = `vitrine-${LOJA.toLowerCase()}.html`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast('Vitrine baixada. Agora publique o arquivo para ter o link.');
  };
  $('#vPrev').onclick = () => {
    if (!validar()) return;
    window.open(URL.createObjectURL(new Blob([htmlVitrine()], { type:'text/html' })), '_blank');
  };
}

// Monta o arquivo HTML completo da vitrine, com os produtos dentro dele
function htmlVitrine() {
  const c = db.config;
  const dados = {
    loja: LOJA, whats: numeroWhats(c.whatsapp || WHATS_LOJA), frase: c.frase || '', logo: MARCA, atualizado: fmtDia(hoje()),
    semFoto: ico('produtos'),
    produtos: produtosVitrine().map(p => ({ id:p.id, n:p.nome, d:p.descricao, v:p.venda, img:p.img || '' })),
  };
  const json = JSON.stringify(dados).replace(/</g, '\\u003c');
  return '<!DOCTYPE html>\n<html lang="pt-BR"><head><meta charset="UTF-8">'
    + '<meta name="viewport" content="width=device-width, initial-scale=1.0">'
    + `<title>${esc(LOJA)} · Vitrine</title>`
    + '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;500;600&family=Oswald:wght@500&display=swap">'
    + '<style>' + VITRINE_CSS + '</style></head><body>'
    + '<header class="topo"><div class="faixa"><div class="marca" role="img" aria-label="' + esc(LOJA) + '"></div><div><h1 id="loja"></h1><p id="frase"></p></div></div></header>'
    + '<div class="busca"><label class="sr" for="busca">Buscar produto</label><input id="busca" type="search" placeholder="Buscar produto"></div>'
    + '<main id="grid"></main>'
    + '<footer id="rodape"></footer>'
    + '<div id="barra" hidden><div class="faixa"><div><b id="bQtd"></b><span id="bTotal"></span></div><button id="bVer">Ver pedido</button></div></div>'
    + '<div id="fundo" hidden><div class="pedido" role="dialog" aria-modal="true" aria-labelledby="pTit"><div class="pcab"><div><h2 id="pTit">Seu pedido</h2><p class="pmeta" id="pMeta"></p></div><button id="fechar" aria-label="Fechar">' + ico('fechar') + '</button></div>'
    + '<div id="itens"></div><div class="ptotal"><span>Total</span><b id="pTotal"></b></div>'
    + '<form id="fp"><label>Seu nome<input name="nome" required autocomplete="name" placeholder="Nome e sobrenome"></label>'
    + '<label>Observação (opcional)<textarea name="obs" rows="2" placeholder="Tamanho, cor e forma de entrega"></textarea></label>'
    + '<button class="enviar">' + ico('zap') + ' Enviar pedido pelo WhatsApp</button></form></div></div>'
    + '<script>var D=' + json + ';(' + vitrineApp.toString() + ')();</' + 'script></body></html>';
}

// Código que roda dentro da página da vitrine (é copiado para o arquivo gerado)
function vitrineApp() {
  const $ = s => document.querySelector(s);
  const brl = v => Number(v || 0).toLocaleString('pt-BR', { style:'currency', currency:'BRL' });
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
  const porId = Object.fromEntries(D.produtos.map(p => [p.id, p]));
  const qtd = {};   // id do produto -> quantidade escolhida

  document.documentElement.style.setProperty('--marca', 'url(' + D.logo + ')');
  $('#loja').textContent = D.loja;
  $('#frase').textContent = D.frase; $('#frase').hidden = !D.frase;
  $('#rodape').textContent = 'Valores atualizados em ' + D.atualizado + '. O pedido é confirmado pela loja no WhatsApp.';

  function render(filtro) {
    const f = filtro.toLowerCase();
    const lista = D.produtos.filter(p => (p.n + ' ' + p.d).toLowerCase().includes(f));
    $('#grid').innerHTML = lista.length ? lista.map(p => `
      <div class="card${qtd[p.id] ? ' sel' : ''}" data-id="${p.id}">
        <div class="img">${p.img ? `<img src="${p.img}" alt="" loading="lazy">` : `<span class="sem-foto">${D.semFoto}<small>Sem foto</small></span>`}</div>
        <div class="info">
          <h3>${esc(p.n)}</h3>
          ${p.d ? `<p class="desc">${esc(p.d)}</p>` : ''}
          <div class="preco">${brl(p.v)}</div>
          <div class="qtd">
            <button type="button" data-d="-1" aria-label="Diminuir">−</button>
            <input type="number" min="0" step="1" inputmode="numeric" value="${qtd[p.id] || 0}" aria-label="Quantidade">
            <button type="button" data-d="1" aria-label="Aumentar">+</button>
          </div>
        </div>
      </div>`).join('') : '<p class="vazio">Nenhum produto encontrado.</p>';
  }

  function setQtd(id, n) {
    n = Math.max(0, Math.floor(Number(n)) || 0);
    if (n) qtd[id] = n; else delete qtd[id];
    const card = document.querySelector(`.card[data-id="${id}"]`);
    if (card) { card.classList.toggle('sel', !!n); const i = card.querySelector('input'); if (document.activeElement !== i) i.value = n; }
    atualizar();
  }

  const escolhidos = () => Object.keys(qtd).map(id => ({ p:porId[id], q:qtd[id] }));
  const totalPedido = () => escolhidos().reduce((s, x) => s + x.p.v * x.q, 0);

  function atualizar() {
    const itens = escolhidos(), un = itens.reduce((s, x) => s + x.q, 0);
    $('#barra').hidden = !itens.length;
    $('#bQtd').textContent = un + (un === 1 ? ' item' : ' itens');
    $('#bTotal').textContent = brl(totalPedido());
    if (!$('#fundo').hidden) renderPedido();
  }

  function renderPedido() {
    const itens = escolhidos();
    if (!itens.length) { $('#fundo').hidden = true; return; }
    const un = itens.reduce((s, x) => s + x.q, 0);
    $('#pMeta').textContent = D.loja + ' · ' + un + (un === 1 ? ' item' : ' itens');
    $('#itens').innerHTML = itens.map((x, i) => `
      <div class="item" data-id="${x.p.id}">
        <span class="n">${String(i + 1).padStart(2, '0')}</span>
        <div><b>${esc(x.p.n)}</b><small>${x.q} × ${brl(x.p.v)}</small></div>
        <div class="dir"><b>${brl(x.p.v * x.q)}</b><button type="button" class="rem">Remover</button></div>
      </div>`).join('');
    $('#pTotal').textContent = brl(totalPedido());
  }

  $('#grid').addEventListener('click', e => {
    const b = e.target.closest('button[data-d]'); if (!b) return;
    const id = b.closest('.card').dataset.id;
    setQtd(id, (qtd[id] || 0) + Number(b.dataset.d));
  });
  $('#grid').addEventListener('input', e => {
    if (e.target.matches('.qtd input')) setQtd(e.target.closest('.card').dataset.id, e.target.value);
  });
  $('#grid').addEventListener('focusout', e => {
    if (e.target.matches('.qtd input')) e.target.value = qtd[e.target.closest('.card').dataset.id] || 0;
  });
  $('#itens').addEventListener('click', e => {
    if (e.target.matches('.rem')) setQtd(e.target.closest('.item').dataset.id, 0);
  });
  $('#busca').oninput = e => render(e.target.value);
  const fechar = () => { $('#fundo').hidden = true; $('#bVer').focus(); };
  $('#bVer').onclick = () => { renderPedido(); $('#fundo').hidden = false; $('#fechar').focus(); };
  $('#fechar').onclick = fechar;
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#fundo').hidden) fechar(); });
  $('#fundo').addEventListener('mousedown', e => { if (e.target.id === 'fundo') $('#fundo').hidden = true; });

  $('#fp').onsubmit = e => {
    e.preventDefault();
    const nome = e.target.nome.value.trim(), obs = e.target.obs.value.trim();
    const linhas = escolhidos().map(x => `• ${x.q}x ${x.p.n} (${brl(x.p.v)} cada) = ${brl(x.p.v * x.q)}`);
    const msg = `Olá! Quero fazer um pedido pela vitrine da ${D.loja}:\n\n${linhas.join('\n')}\n\n*Total: ${brl(totalPedido())}*\n\nNome: ${nome}` + (obs ? `\nObservação: ${obs}` : '');
    window.open('https://wa.me/' + D.whats + '?text=' + encodeURIComponent(msg), '_blank');
  };

  render('');
}

const VITRINE_CSS = `
/* Visual da vitrine: o mesmo do sistema (almoxarifado / intendência). Unslop por Damir Sokolovsky (@heydamir), CC BY 4.0.
   Assinatura: preços, quantidades e itens do pedido em fonte mono, como ficha de requisição. */
:root{--lona:#f6f4f0;--ficha:#fffefc;--campo:#fff;--almox:#efece6;--almox-hover:#e5e0d7;
--costura:rgba(31,27,22,.1);--costura-forte:rgba(31,27,22,.16);
--tinta:#1f1b16;--tinta-2:#5e554a;--tinta-3:#7b7266;
--coturno:#16130f;--menu-texto:#c9bca8;--menu-claro:#f3eee6;
--coyote:#b08d63;--coyote-claro:#d8c3a0;--coyote-escuro:#7a5c38;
--zap:#1f7a47;--zap-hover:#18653a;--erro:#b3261e;
--raio:0;--raio-ctrl:0;
--titulo:'Oswald','Arial Narrow',sans-serif;
--fonte:'IBM Plex Sans',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;
--mono:'IBM Plex Mono',ui-monospace,Consolas,monospace;
--curva:cubic-bezier(.22,1,.36,1)}
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:var(--fonte);background:var(--lona);color:var(--tinta);font-size:15px;line-height:1.45;padding-bottom:96px;-webkit-font-smoothing:antialiased}
button{font:inherit;color:inherit;cursor:pointer;border:none;background:none;transition:background-color .15s var(--curva),color .15s var(--curva)}
button:focus-visible{outline:2px solid var(--coyote-escuro);outline-offset:2px}
input,textarea{font:inherit;width:100%;min-height:44px;padding:8px 12px;border:1px solid var(--costura-forte);border-radius:0;background:var(--campo);color:var(--tinta);transition:border-color .15s var(--curva),box-shadow .15s var(--curva)}
textarea{min-height:0;resize:vertical}
input:focus,textarea:focus{outline:none;border-color:var(--coyote-escuro);box-shadow:0 0 0 3px rgba(176,141,99,.25)}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
h1,h2{font-family:var(--titulo);font-weight:500;line-height:1.15;text-wrap:balance}
.i{width:18px;height:18px;flex-shrink:0}
.faixa{max-width:1120px;margin:0 auto;padding:0 24px}
.topo{background:var(--coturno);color:var(--menu-claro);padding:20px 0}
.topo .faixa{display:flex;align-items:center;gap:16px}
.topo .marca{width:56px;aspect-ratio:520/473;background:var(--coyote);flex-shrink:0;-webkit-mask:var(--marca) center/contain no-repeat;mask:var(--marca) center/contain no-repeat}
.topo h1{font-size:24px}
.topo p{color:var(--menu-texto);font-size:14px;margin-top:4px;text-wrap:pretty}
.busca{max-width:1120px;margin:24px auto 0;padding:0 24px}
#busca{padding-left:40px;background:var(--campo) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%237b7266' stroke-width='1.5' stroke-linecap='round'%3E%3Ccircle cx='11' cy='11' r='7'/%3E%3Cpath d='m20 20-4-4'/%3E%3C/svg%3E") no-repeat 12px center/18px}
#grid{max-width:1120px;margin:16px auto 24px;padding:0 24px;display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:16px}
.card{background:var(--ficha);border-radius:0;overflow:hidden;display:flex;flex-direction:column;box-shadow:0 0 0 1px var(--costura),0 1px 2px rgba(31,27,22,.04);transition:box-shadow .15s var(--curva)}
.card.sel{box-shadow:0 0 0 2px var(--coyote-escuro),0 1px 2px rgba(31,27,22,.04)}
.img{aspect-ratio:1;background:var(--almox);display:flex;align-items:center;justify-content:center}
.img img{width:100%;height:100%;object-fit:cover;outline:1px solid rgba(31,27,22,.06);outline-offset:-1px}
.sem-foto{display:flex;flex-direction:column;align-items:center;gap:8px;color:var(--tinta-3);font-size:13px}
.sem-foto .i{width:24px;height:24px}
.info{padding:12px 16px 16px;display:flex;flex-direction:column;gap:8px;flex:1}
.info h3{font-size:15px;font-weight:500;line-height:1.3;text-wrap:balance}
.desc{font-size:13px;color:var(--tinta-2);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;text-wrap:pretty}
.preco{font-family:var(--mono);font-size:17px;font-weight:500;font-variant-numeric:tabular-nums;margin-top:auto;padding-top:4px}
.qtd{display:flex;align-items:center;gap:8px}
.qtd button{width:40px;height:40px;border-radius:0;background:var(--almox);color:var(--tinta);font-size:20px;line-height:1;flex-shrink:0}
.qtd button:hover{background:var(--almox-hover)}
.qtd input{text-align:center;padding:8px 4px;min-height:40px;min-width:0;font-family:var(--mono);font-variant-numeric:tabular-nums;-moz-appearance:textfield}
.qtd input::-webkit-outer-spin-button,.qtd input::-webkit-inner-spin-button{-webkit-appearance:none;margin:0}
.vazio{grid-column:1/-1;text-align:center;color:var(--tinta-2);padding:48px 16px}
#rodape{max-width:1120px;margin:0 auto;padding:0 24px;font-size:13px;color:var(--tinta-3);text-align:center;text-wrap:pretty}
#barra{position:fixed;left:0;right:0;bottom:0;background:var(--coturno);color:var(--menu-claro);padding:12px 0;box-shadow:0 -4px 16px rgba(22,19,15,.16)}
#barra .faixa{display:flex;align-items:center;justify-content:space-between;gap:12px}
#barra[hidden],#fundo[hidden]{display:none}
#barra .faixa>div{display:flex;flex-direction:column}
#barra b{color:var(--menu-texto);font-size:13px;font-weight:400}
#barra span{font-family:var(--mono);font-size:18px;font-weight:500;font-variant-numeric:tabular-nums}
#barra button{background:var(--coyote);color:var(--coturno);height:44px;padding:0 20px;border-radius:0;font-weight:500}
#barra button:hover{background:var(--coyote-claro)}
#fundo{position:fixed;inset:0;background:rgba(22,19,15,.5);display:flex;align-items:flex-end;justify-content:center;z-index:10}
.pedido{background:var(--ficha);width:100%;max-width:520px;max-height:92vh;overflow:auto;border-radius:0;padding:20px 20px 24px}
.pcab{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;margin-bottom:8px}
.pcab h2{font-size:20px}
.pmeta{font-family:var(--mono);font-size:12px;color:var(--tinta-3);margin-top:4px}
.pcab button{width:40px;height:40px;border-radius:0;color:var(--tinta-2);display:flex;align-items:center;justify-content:center;flex-shrink:0}
.pcab button:hover{background:var(--almox)}
.item{display:grid;grid-template-columns:24px 1fr auto;gap:12px;padding:12px 0;border-bottom:1px solid var(--costura)}
.item .n{font-family:var(--mono);font-size:12px;color:var(--tinta-3);padding-top:2px}
.item b{font-weight:500}
.item small{display:block;font-family:var(--mono);font-size:13px;color:var(--tinta-2);margin-top:4px;font-variant-numeric:tabular-nums}
.item .dir{text-align:right}
.item .dir b{font-family:var(--mono);font-variant-numeric:tabular-nums}
.rem{color:var(--erro);font-size:13px;margin-top:4px;display:block;margin-left:auto}
.rem:hover{text-decoration:underline}
.ptotal{display:flex;justify-content:space-between;align-items:baseline;padding:16px 0}
.ptotal b{font-family:var(--mono);font-size:20px;font-weight:500;font-variant-numeric:tabular-nums}
label{display:flex;flex-direction:column;gap:4px;font-size:13px;font-weight:500;color:var(--tinta-2);margin-bottom:12px}
.enviar{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;height:48px;background:var(--zap);color:#fff;border-radius:0;font-weight:500}
.enviar:hover{background:var(--zap-hover)}
@media (min-width:700px){#fundo{align-items:center}.pedido{border-radius:0}}
@media (max-width:480px){.faixa,.busca,#grid,#rodape{padding-left:16px;padding-right:16px}.topo{padding:16px 0}.topo .marca{width:48px}.topo h1{font-size:20px}.busca{margin-top:16px}#grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.info{padding:12px}.info h3{font-size:14px}.preco{font-size:15px}.qtd{gap:4px}.qtd button{width:36px;height:36px}}
@media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
`;

/* ================= CONFIGURAÇÃO ================= */
const LOJA = 'T-Fardas';            // nome que aparece no sistema e no PDF
const KEY  = 'tfardas_estoque_v1';  // chave do localStorage
const WHATS_LOJA = '(34) 99973-8747'; // WhatsApp padrão que recebe os pedidos da vitrine
const PAGTOS = { credito:'Cartão de Crédito', debito:'Cartão de Débito', dinheiro:'Dinheiro', pix:'PIX', carne:'Carnê' };

/* ================= UTILITÁRIOS ================= */
const $ = s => document.querySelector(s);
const main = $('#main');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const brl = v => Number(v || 0).toLocaleString('pt-BR', { style:'currency', currency:'BRL' });
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const diaLocal = d => { const x = new Date(d); return new Date(x - x.getTimezoneOffset()*6e4).toISOString().slice(0,10); };
const hoje = () => diaLocal(new Date());
const fmtDia = iso => iso ? iso.slice(0,10).split('-').reverse().join('/') : '';
const fmtDataHora = iso => new Date(iso).toLocaleString('pt-BR', { dateStyle:'short', timeStyle:'short' });
// Soma meses sem "pular" mês: 31/01 + 1 mês = 28/02 (e não 03/03)
const addMes = (iso, n) => {
  const [y,m,d] = iso.split('-').map(Number);
  const ultimo = new Date(y, m-1+n+1, 0).getDate();
  return diaLocal(new Date(y, m-1+n, Math.min(d, ultimo)));
};
const chaveCli = n => n.trim().toLowerCase();

function toast(msg, tipo = '') {
  const el = document.createElement('div');
  el.className = 't ' + tipo;
  el.innerHTML = ico(tipo ? 'alerta' : 'ok');
  el.append(msg);   // mensagem entra como texto puro
  $('#toast').appendChild(el);
  setTimeout(() => { el.classList.add('sai'); setTimeout(() => el.remove(), 200); }, 3500);
}
let focoAntes = null;
const focaveis = () => [...$('#modal').querySelectorAll('button:not([disabled]),input:not([disabled]):not([type=hidden]),select,textarea,a[href]')].filter(e => e.offsetParent || e.type === 'file');
function modal(html, classe = '') {
  const m = $('#modal');
  if (!m.classList.contains('aberto')) focoAntes = document.activeElement;
  m.innerHTML = `<div class="caixa-modal ${classe}">${html}</div>`;
  const h = m.querySelector('h2');
  if (h) { h.id = 'modalTitulo'; m.setAttribute('aria-labelledby', 'modalTitulo'); } else m.removeAttribute('aria-labelledby');
  m.classList.add('aberto');
  (m.querySelector('[autofocus]') || m.querySelector('input:not([type=file]):not([type=radio]),select,textarea') || focaveis()[0])?.focus();
}
function fecharModal() {
  $('#modal').classList.remove('aberto');
  if (focoAntes && document.contains(focoAntes)) focoAntes.focus();
  focoAntes = null;
}
// Tab não sai da janela aberta
$('#modal').addEventListener('keydown', e => {
  if (e.key !== 'Tab') return;
  const f = focaveis(); if (!f.length) return;
  const [pri, ult] = [f[0], f[f.length - 1]];
  if (e.shiftKey && document.activeElement === pri) { e.preventDefault(); ult.focus(); }
  else if (!e.shiftKey && document.activeElement === ult) { e.preventDefault(); pri.focus(); }
});
// Clique fora fecha o modal, menos quando há formulário (para não perder o que foi digitado)
$('#modal').addEventListener('mousedown', e => { if (e.target.id === 'modal' && !$('#modal form')) fecharModal(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#modal').classList.contains('aberto')) fecharModal(); });

/* ================= BANCO DE DADOS (localStorage) ================= */
const vazio = () => ({ produtos:[], vendas:[], movimentos:[], clientes:[], config:{} });
let db = (() => { try { return { ...vazio(), ...JSON.parse(localStorage.getItem(KEY)) }; } catch { return vazio(); } })();

// Versões antigas guardavam só o nome do cliente na venda: cria o cadastro (incompleto) e liga as vendas a ele
function migrarClientes() {
  let mudou = false;
  db.vendas.forEach(v => {
    if (v.clienteId || !(v.cliente || '').trim()) return;
    let c = db.clientes.find(x => chaveCli(x.nome) === chaveCli(v.cliente));
    if (!c) {
      c = { id:uid(), nome:v.cliente.trim(), cpf:'', policia:'', telefone:v.telefone || '', cep:'', endereco:'', bairro:'', cidade:'', criado:v.data };
      db.clientes.push(c);
    } else if (!c.telefone && v.telefone) c.telefone = v.telefone;
    v.clienteId = c.id; mudou = true;
  });
  return mudou;
}

function salvar() {
  try { localStorage.setItem(KEY, JSON.stringify(db)); }
  catch { toast('Armazenamento cheio. Salve um backup e use fotos menores', 'erro'); }
}
// Registra entradas e saídas de estoque
function mov(p, tipo, qtd, obs) {
  db.movimentos.push({ id:uid(), data:new Date().toISOString(), produtoId:p.id, nome:p.nome, tipo, qtd, obs });
}
const estoqueBaixo = () => db.produtos.filter(p => p.qtd <= p.minimo);
const parcelasAtrasadas = () => db.vendas.flatMap(v => v.parcelas || []).filter(p => !p.pago && p.venc < hoje());


/* ================= NAVEGAÇÃO ================= */
const telas = { painel:telaPainel, clientes:telaClientes, produtos:telaProdutos, vitrine:telaVitrine, vendas:telaVendas, caixa:telaCaixa };
function ir(t) {
  if (!telas[t]) t = 'painel';
  history.replaceState(null, '', '#' + t);   // guarda a tela no endereço: ao atualizar, continua nela
  document.querySelectorAll('.nav button').forEach(b => { b.classList.toggle('ativo', b.dataset.tela === t); b.toggleAttribute('aria-current', b.dataset.tela === t); if (b.dataset.tela === t) b.setAttribute('aria-current', 'page'); });
  telas[t]();
  window.scrollTo(0, 0);
}
document.querySelectorAll('.nav button').forEach(b => b.onclick = () => ir(b.dataset.tela));

/* =====================================================
   PAINEL INICIAL
   ===================================================== */
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const maiuscula = t => t.charAt(0).toUpperCase() + t.slice(1);

// Vendas de cada dia do mês atual (o gráfico do painel)
function vendasPorDia() {
  const h = hoje(), [y, m] = h.split('-').map(Number);
  const dias = new Date(y, m, 0).getDate(), hojeN = +h.slice(8);
  const lista = Array.from({ length:dias }, (_, i) => ({ dia:i + 1, total:0, qtd:0, futuro:i + 1 > hojeN, hoje:i + 1 === hojeN }));
  db.vendas.forEach(v => {
    const d = diaLocal(v.data);
    if (d.slice(0, 7) === h.slice(0, 7)) { const x = lista[+d.slice(8) - 1]; x.total += v.total; x.qtd++; }
  });
  return lista;
}

function graficoMes() {
  const dias = vendasPorDia(), max = Math.max(...dias.map(d => d.total), 1);
  const mesAbrev = new Date().toLocaleDateString('pt-BR', { month:'short' }).replace('.', '');
  return `
    <div class="graf" role="img" aria-label="Vendas por dia no mês: ${(() => { const c = dias.filter(d => d.qtd); if (!c.length) return 'nenhuma venda ainda'; const m = c.reduce((a, b) => b.total > a.total ? b : a); return `vendas em ${plural(c.length, 'dia', 'dias')}, melhor dia ${m.dia} com ${brl(m.total)}`; })()}">
      <div class="graf-barras">${dias.map(d => `
        <div class="graf-col ${d.hoje ? 'hoje' : ''} ${d.futuro ? 'futuro' : ''}"
          title="${d.dia} ${mesAbrev}: ${d.qtd ? `${plural(d.qtd, 'venda', 'vendas')} · ${brl(d.total)}` : 'sem vendas'}">
          <span style="height:${d.total ? Math.max(4, d.total / max * 100) : 0}%"></span></div>`).join('')}
      </div>
      <div class="graf-eixo"><span>1 ${mesAbrev}</span><span>15</span><span>${dias.length}</span></div>
    </div>`;
}

function telaPainel() {
  const h = hoje(), ini = h.slice(0, 8) + '01';
  const M = dadosPeriodo(ini, h);   // mês atual
  const H = dadosPeriodo(h, h);     // hoje
  const mes = maiuscula(new Date().toLocaleDateString('pt-BR', { month:'long', year:'numeric' }));
  const baixos = estoqueBaixo().length, atras = parcelasAtrasadas().length;
  const ultimas = db.vendas.slice(-5).reverse();

  main.innerHTML = `
    <header class="topo"><div><h1>${mes}</h1>
      <p>${maiuscula(new Date().toLocaleDateString('pt-BR', { weekday:'long', day:'numeric', month:'long' }))}</p></div></header>
    ${!db.produtos.length && !db.vendas.length && !db.clientes.length ? `
    <div class="exemplo">
      <p>O sistema está vazio. Carregue uma loja de exemplo para ver o painel, o caixa e os carnês funcionando.</p>
      <button class="btn" onclick="carregarExemplo()">Carregar dados de exemplo</button>
    </div>` : ''}

    <section class="hero">
      <div class="hero-topo">
        <div>
          <div class="rot">Vendas no mês</div>
          <div class="grande num-tab">${M.vendas.length}<small>${M.vendas.length === 1 ? 'venda' : 'vendas'}</small></div>
        </div>
        <div class="lado">
          <div><span>Vendido no mês</span><b class="num-tab">${brl(M.fat)}</b></div>
          <div><span>Entrou no caixa</span><b class="num-tab">${brl(M.entrou)}</b></div>
          <div><span>Hoje</span><b class="num-tab">${brl(H.fat)}</b><small>${plural(H.vendas.length, 'venda', 'vendas')}</small></div>
        </div>
      </div>
      ${graficoMes()}
    </section>

    <div class="kpis">
      <button class="kpi atalho" onclick="ir('produtos')"><span>Produtos cadastrados</span><b>${db.produtos.length}</b></button>
      <button class="kpi atalho" onclick="ir('produtos')"><span>Estoque baixo</span><b class="${baixos ? 'neg' : ''}">${baixos}</b></button>
      <button class="kpi atalho" onclick="ir('clientes')"><span>Parcelas atrasadas</span><b class="${atras ? 'neg' : ''}">${atras}</b></button>
      <button class="kpi atalho" onclick="ir('clientes')"><span>Carnê a receber</span><b>${brl(M.aReceber)}</b></button>
    </div>

    <section class="painel">
      <h2>Últimas vendas</h2>
      ${ultimas.length ? ultimas.map(v => `
        <div class="vitem">
          <div><b>${esc(v.cliente) || 'Cliente não informado'}</b>
            <div class="meta">${fmtDataHora(v.data)} · ${v.itens.map(i => `${i.qtd}× ${esc(i.nome)}`).join(', ')}</div></div>
          <div class="val"><b>${brl(v.total)}</b><span class="pill ${v.pagamento}">${PAGTOS[v.pagamento]}</span></div>
        </div>`).join('') : '<p class="custo">Nenhuma venda ainda. Vá em <b>Vendas</b> para lançar a primeira.</p>'}
    </section>`;
}

/* =====================================================
   PRODUTOS
   ===================================================== */
function telaProdutos() {
  main.innerHTML = `
    <header class="topo">
      <div><h1>Produtos</h1><p>${plural(db.produtos.length, 'produto cadastrado', 'produtos cadastrados')}</p></div>
      <div class="acoes">
        <input id="busca" class="busca" type="search" placeholder="Buscar produto" aria-label="Buscar produto">
        <button class="btn" onclick="formProduto()">+ Novo produto</button>
      </div>
    </header>
    <div class="grid" id="grid"></div>`;
  $('#busca').oninput = e => renderGrid(e.target.value);
  renderGrid('');
}

function renderGrid(filtro) {
  const f = filtro.toLowerCase();
  const lista = db.produtos.filter(p => p.nome.toLowerCase().includes(f) || p.descricao.toLowerCase().includes(f));
  $('#grid').innerHTML = lista.length ? lista.map(cardProduto).join('')
    : `<div class="vazio">${db.produtos.length ? 'Nenhum produto encontrado.' : 'Nenhum produto ainda. Clique em <b>+ Novo produto</b> para começar.'}</div>`;
}

function cardProduto(p) {
  const baixo = p.qtd <= p.minimo;
  return `
  <div class="card ${baixo ? 'baixo' : ''}">
    <div class="img">
      ${p.img ? `<img src="${esc(p.img)}" alt="">` : `<span class="sem-foto">${ico('produtos')}<small>Sem foto</small></span>`}
      ${baixo ? `<span class="tag">${p.qtd === 0 ? 'Esgotado' : 'Estoque baixo'}</span>` : ''}
    </div>
    <div class="info">
      <h2>${esc(p.nome)}</h2>
      <p class="desc">${esc(p.descricao) || '&nbsp;'}</p>
      <div class="precos"><span class="venda">${brl(p.venda)}</span><span class="custo">Custo ${brl(p.custo)}</span></div>
      <div class="estoque">Estoque <b>${p.qtd}</b> un. <span class="custo">· mínimo ${p.minimo}</span></div>
      <div class="cbtns">
        <button onclick="entradaEstoque('${p.id}')">+ Entrada</button>
        <button onclick="formProduto('${p.id}')">Editar</button>
        <button class="del" onclick="excluirProduto('${p.id}')">Excluir</button>
      </div>
    </div>
  </div>`;
}

let imgTemp = null;
function formProduto(id) {
  const p = db.produtos.find(x => x.id === id) || { nome:'', descricao:'', qtd:0, minimo:3, custo:'', venda:'', img:null };
  imgTemp = p.img;
  modal(`
    <h2>${id ? 'Editar produto' : 'Novo produto'}</h2>
    <form id="fp">
      <div class="grade4">
        <label class="upload"><span id="prev">${p.img ? `<img src="${esc(p.img)}" alt="Foto do produto">` : ico('foto') + ' Adicionar foto'}</span>
          <input type="file" accept="image/*" id="fimg" class="sr" aria-label="Foto do produto"></label>
        <label class="c3">Nome do produto<input name="nome" required value="${esc(p.nome)}" placeholder="Ex: Camisa polo azul M"></label>
        <label class="c3">Descrição<textarea name="descricao" rows="2" placeholder="Detalhes, tamanho e cor">${esc(p.descricao)}</textarea></label>
        <label>Quantidade<input name="qtd" type="number" min="0" required value="${p.qtd}"></label>
        <label>Avisar quando chegar a<input name="minimo" type="number" min="0" required value="${p.minimo}"></label>
        <label>Valor de custo (R$)<input name="custo" type="number" step="0.01" min="0" required value="${p.custo}"></label>
        <label>Valor de venda (R$)<input name="venda" type="number" step="0.01" min="0" required value="${p.venda}"></label>
      </div>
      <div class="mbtns"><button type="button" class="sec" onclick="fecharModal()">Cancelar</button><button class="btn">Salvar produto</button></div>
    </form>`, 'larga');

  $('#fimg').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    imgTemp = await reduzirImagem(f);
    $('#prev').innerHTML = `<img src="${imgTemp}" alt="Foto do produto">`;
  };

  $('#fp').onsubmit = e => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.target));
    const dados = { nome:d.nome.trim(), descricao:d.descricao.trim(), qtd:+d.qtd, minimo:+d.minimo, custo:+d.custo, venda:+d.venda, img:imgTemp };
    if (id) {
      const p = db.produtos.find(x => x.id === id);
      const dif = dados.qtd - p.qtd;
      Object.assign(p, dados);
      if (dif) mov(p, dif > 0 ? 'entrada' : 'saida', Math.abs(dif), 'Ajuste manual');
    } else {
      const novo = { id:uid(), ...dados };
      db.produtos.push(novo);
      if (novo.qtd) mov(novo, 'entrada', novo.qtd, 'Cadastro inicial');
    }
    salvar(); fecharModal(); toast('Produto salvo'); telaProdutos();
  };
}

// Reduz a foto para no máx. 500px e JPEG: economiza espaço no navegador
function reduzirImagem(file, max = 500) {
  return new Promise(res => {
    const r = new FileReader();
    r.onload = () => {
      const im = new Image();
      im.onload = () => {
        const s = Math.min(1, max / Math.max(im.width, im.height));
        const c = document.createElement('canvas');
        c.width = Math.round(im.width * s); c.height = Math.round(im.height * s);
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(im, 0, 0, c.width, c.height);
        res(c.toDataURL('image/jpeg', 0.75));
      };
      im.src = r.result;
    };
    r.readAsDataURL(file);
  });
}

function entradaEstoque(id) {
  const p = db.produtos.find(x => x.id === id);
  modal(`
    <h2>Entrada de estoque</h2>
    <p class="m-intro">${esc(p.nome)} — estoque atual: <b>${p.qtd}</b></p>
    <form id="fe">
      <label>Quantidade recebida<input name="q" type="number" min="1" required autofocus></label>
      <label>Observação<input name="obs" placeholder="Ex: fornecedor, nota fiscal"></label>
      <div class="mbtns"><button type="button" class="sec" onclick="fecharModal()">Cancelar</button><button class="btn">Adicionar</button></div>
    </form>`);
  $('#fe').onsubmit = e => {
    e.preventDefault();
    const q = +e.target.q.value;
    p.qtd += q;
    mov(p, 'entrada', q, e.target.obs.value.trim() || 'Entrada de mercadoria');
    salvar(); fecharModal(); toast(`+${q} un. de ${p.nome}`); telaProdutos();
  };
}

function excluirProduto(id) {
  const p = db.produtos.find(x => x.id === id);
  if (!confirm(`Excluir "${p.nome}"? As vendas já lançadas continuam no histórico.`)) return;
  db.produtos = db.produtos.filter(x => x.id !== id);
  salvar(); toast('Produto excluído'); telaProdutos();
}

/* =====================================================
   VENDAS
   ===================================================== */
let carrinho = [], cliSel = null;
function telaVendas() {
  carrinho = []; cliSel = null;
  const disp = db.produtos.filter(p => p.qtd > 0);
  main.innerHTML = `
    <header class="topo"><div><h1>Nova venda</h1><p>Toda venda fica registrada no cadastro do cliente</p></div></header>
    <form id="fv" class="venda-grid">
      <div class="venda-col">
        <section class="painel">
          <h2><span class="num">1</span> Cliente</h2>
          <div id="cliBox"></div>
        </section>

        <section class="painel">
          <h2><span class="num">2</span> Produtos</h2>
          <div class="linha">
            <label>Produto
              <select id="selp">${disp.length
                ? disp.map(p => `<option value="${p.id}">${esc(p.nome)} — ${brl(p.venda)} (${p.qtd} em estoque)</option>`).join('')
                : '<option value="">Nenhum produto com estoque</option>'}</select>
            </label>
            <label class="peq">Qtd<input id="qtdp" type="number" min="1" step="1" value="1"></label>
            <button type="button" class="btn" id="addp">Adicionar</button>
          </div>
          <div id="carrinho" class="carr"></div>
        </section>
      </div>

      <section class="painel resumo">
        <h2><span class="num">3</span> Pagamento</h2>
        <div class="lbl">Forma de pagamento</div>
        <div class="pagtos">${Object.entries(PAGTOS).map(([k, v], i) =>
          `<label class="chip"><input type="radio" name="pagamento" value="${k}" ${i === 0 ? 'checked' : ''}><span>${v}</span></label>`).join('')}</div>

        <div id="carneBox" hidden>
          <div class="linha">
            <label class="peq">Parcelas<input name="nparc" type="number" min="1" max="24" step="1" value="3" required disabled></label>
            <label>1º vencimento<input name="venc" type="date" value="${addMes(hoje(), 1)}" required disabled></label>
          </div>
        </div>

        <label>Valor da compra (R$)
          <input name="total" id="total" class="valor-grande" type="number" step="0.01" min="0.01" aria-describedby="descInfo"></label>
        <p class="custo" id="descInfo" aria-live="polite">Calculado pelos produtos. Pode alterar para dar desconto.</p>

        <button class="btn grande">${ico('ok')} Finalizar venda</button>
      </section>
    </form>`;

  $('#addp').onclick = adicionarItem;
  $('#qtdp').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); adicionarItem(); } };
  $('#total').oninput = infoDesconto;
  document.querySelectorAll('[name=pagamento]').forEach(r => r.onchange = () => {
    const carne = $('[name=pagamento]:checked').value === 'carne';
    $('#carneBox').hidden = !carne;
    // campos escondidos ficam desativados: senão um valor inválido neles trava o "Finalizar venda" sem aviso
    $('#carneBox').querySelectorAll('input').forEach(i => i.disabled = !carne);
  });
  $('#fv').onsubmit = finalizarVenda;
  renderCliVenda(); renderCarrinho();
}

/* ---------- Cliente da venda: busca no cadastro ---------- */
function renderCliVenda() {
  const c = db.clientes.find(x => x.id === cliSel);
  if (c) {
    $('#cliBox').innerHTML = `
      <div class="cli-sel">
        <div class="avatar">${esc(c.nome[0].toUpperCase())}</div>
        <div class="nome"><b>${esc(c.nome)}</b>
          <small>CPF <span class="id">${esc(c.cpf) || '—'}</span> · Nº Polícia <span class="id">${esc(c.policia) || '—'}</span> · ${esc(c.telefone) || 'sem telefone'}</small>
          ${cadastroIncompleto(c) ? `<small class="aviso-inc">${ico('alerta')} Cadastro incompleto — <a href="#" onclick="event.preventDefault();formCliente('${c.id}', x => { cliSel = x.id; renderCliVenda(); })">completar agora</a></small>` : ''}
        </div>
        <button type="button" class="sec" onclick="cliSel=null;renderCliVenda();$('#bcli').focus()">Trocar</button>
      </div>`;
    return;
  }
  $('#cliBox').innerHTML = `
    <div class="linha">
      <label>Buscar cliente cadastrado
        <input id="bcli" class="busca" type="search" autocomplete="off" placeholder="Nome, CPF ou nº de polícia"></label>
      <button type="button" class="sec" id="novoCli">+ Novo cliente</button>
    </div>
    <div id="sugCli" class="sug" aria-live="polite"></div>`;
  const escolher = c => { cliSel = c.id; renderCliVenda(); };
  const mostrar = () => {
    const q = $('#bcli').value, achados = buscarClientes(q).slice(0, 8);
    $('#sugCli').innerHTML = !q.trim() ? '' : achados.length
      ? achados.map(c => `<button type="button" class="sug-item" data-id="${c.id}">
          <span class="avatar">${esc(c.nome[0].toUpperCase())}</span>
          <span><b>${esc(c.nome)}</b><small>CPF <span class="id">${esc(c.cpf) || '—'}</span> · Nº Polícia <span class="id">${esc(c.policia) || '—'}</span></small></span></button>`).join('')
      : `<p class="custo sug-vazio">Nenhum cliente encontrado. <button type="button" class="link-acc" id="cadQ">Cadastrar "${esc(q.trim())}"</button></p>`;
    $('#sugCli').querySelectorAll('.sug-item').forEach(b => b.onclick = () => escolher(db.clientes.find(x => x.id === b.dataset.id)));
    if ($('#cadQ')) $('#cadQ').onclick = () => formCliente(null, escolher, /\d/.test(q) ? '' : q.trim());
  };
  $('#bcli').oninput = mostrar;
  // Enter escolhe o primeiro da lista (e não finaliza a venda sem querer)
  $('#bcli').onkeydown = e => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const c = buscarClientes($('#bcli').value)[0];
    if (c) escolher(c);
  };
  $('#novoCli').onclick = () => formCliente(null, escolher);
}

function adicionarItem() {
  const p = db.produtos.find(x => x.id === $('#selp').value);
  const q = Number($('#qtdp').value);
  if (!p) return toast('Nenhum produto com estoque para vender', 'erro');
  if (!Number.isInteger(q) || q < 1) return toast('Quantidade inválida: use um número inteiro a partir de 1', 'erro');
  const item = carrinho.find(i => i.produtoId === p.id);
  const jaNoCarrinho = item ? item.qtd : 0;
  if (jaNoCarrinho + q > p.qtd) return toast(`Só tem ${p.qtd} un. de ${p.nome} em estoque`, 'erro');
  if (item) item.qtd += q;
  else carrinho.push({ produtoId:p.id, nome:p.nome, qtd:q, preco:p.venda, custo:p.custo });
  $('#qtdp').value = 1;
  renderCarrinho();
}

const somaCarrinho = () => carrinho.reduce((s, i) => s + i.qtd * i.preco, 0);
function renderCarrinho() {
  const soma = somaCarrinho();
  $('#carrinho').innerHTML = carrinho.length ? `
    <table>
      <tr><th>Produto</th><th>Qtd</th><th>Preço</th><th>Subtotal</th><th></th></tr>
      ${carrinho.map((i, n) => `<tr><td>${esc(i.nome)}</td><td>${i.qtd}</td><td>${brl(i.preco)}</td><td>${brl(i.qtd * i.preco)}</td>
        <td><button type="button" class="rm" aria-label="Remover ${esc(i.nome)}" onclick="carrinho.splice(${n},1);renderCarrinho()">${ico('fechar')}</button></td></tr>`).join('')}
    </table>
    <div class="total-linha"><span>Total dos produtos</span><span>${brl(soma)}</span></div>`
    : '<p class="custo carr-vazio">Nenhum produto adicionado.</p>';
  $('#total').value = soma ? soma.toFixed(2) : '';
  infoDesconto();
}

function infoDesconto() {
  const soma = somaCarrinho(), t = Number($('#total').value);
  $('#descInfo').textContent = soma && t && t < soma
    ? `Desconto de ${brl(soma - t)} sobre ${brl(soma)}`
    : 'Calculado pelos produtos. Pode alterar para dar desconto.';
}

function finalizarVenda(e) {
  e.preventDefault();
  const d = Object.fromEntries(new FormData(e.target));
  const c = db.clientes.find(x => x.id === cliSel);
  if (!c) { toast('Escolha o cliente da venda (ou cadastre um novo)', 'erro'); $('#bcli')?.focus(); return; }
  if (!carrinho.length) return toast('Adicione pelo menos um produto', 'erro');
  for (const i of carrinho) {
    const p = db.produtos.find(x => x.id === i.produtoId);
    if (!p || p.qtd < i.qtd) return toast(`Estoque insuficiente: ${i.nome}`, 'erro');
  }

  const total = Math.round(Number(d.total) * 100) / 100;
  if (!(total > 0)) return toast('Informe o valor da compra', 'erro');
  const venda = { id:uid(), data:new Date().toISOString(), clienteId:c.id, cliente:c.nome, itens:carrinho, total, pagamento:d.pagamento };

  if (d.pagamento === 'carne') {
    const n = Math.min(24, Math.max(1, Math.floor(+d.nparc) || 1));
    // conta em centavos inteiros para não perder/sobrar centavo no arredondamento
    const cent = Math.round(total * 100), base = Math.floor(cent / n);
    venda.parcelas = Array.from({ length:n }, (_, k) => ({
      n: k + 1,
      valor: (k === n - 1 ? cent - base * (n - 1) : base) / 100, // última parcela acerta os centavos
      venc: addMes(d.venc || addMes(hoje(), 1), k),
      pago: false, dataPgto: null
    }));
  }

  // Baixa no estoque
  carrinho.forEach(i => {
    const p = db.produtos.find(x => x.id === i.produtoId);
    p.qtd -= i.qtd;
    mov(p, 'saida', i.qtd, 'Venda — ' + c.nome);
    if (p.qtd <= p.minimo) toast(`${p.nome}: estoque baixo (${p.qtd} un.)`, 'alerta');
  });

  db.vendas.push(venda);
  salvar(); telaVendas();
  perguntarComprovante(venda);
}

/* ---------- Comprovante ---------- */
function perguntarComprovante(v) {
  modal(`
    <div class="pergunta">
      <div class="ok-circ">${ico('ok')}</div>
      <h2>Venda lançada</h2>
      <p>${esc(v.cliente)} · <b>${brl(v.total)}</b> · ${PAGTOS[v.pagamento]}${v.parcelas ? ` ${v.parcelas.length}x` : ''}</p>
      <p class="perg">Enviar comprovante para o cliente?</p>
      <div class="mbtns centro">
        <button class="sec" onclick="fecharModal();ir('painel')">Não</button>
        <button class="btn" onclick="enviarComprovante('${v.id}', true)">${ico('pdf')} Sim</button>
      </div>
    </div>`);
}

function pdfComprovante(v) {
  const c = db.clientes.find(x => x.id === v.clienteId) || { nome:v.cliente };
  const doc = new window.jspdf.jsPDF({ format:'a5' });
  const cor = [22, 19, 15];
  const tab = (head, body, extra = {}) => doc.autoTable({
    startY:doc.lastAutoTable.finalY + 6, head:[head], body, margin:{ left:12, right:12 },
    headStyles:{ fillColor:cor, textColor:[216, 195, 160] }, styles:{ fontSize:9 }, ...extra });

  doc.addImage(MARCA, 'PNG', 12, 8, 18, 16);
  doc.setFontSize(15); doc.text(`${LOJA} — Comprovante de compra`, 34, 15);
  doc.setFontSize(9); doc.setTextColor(100);
  doc.text(`Nº ${v.id.toUpperCase()}   ·   ${fmtDataHora(v.data)}`, 34, 21);
  doc.setTextColor(0);

  doc.autoTable({ startY:30, margin:{ left:12, right:12 }, head:[['Cliente', '']], body:[
      ['Nome', c.nome || '-'], ['CPF', c.cpf || '-'], ['Nº de Polícia', c.policia || '-'], ['Telefone', c.telefone || '-']],
    headStyles:{ fillColor:cor, textColor:[216, 195, 160] }, styles:{ fontSize:9 }, columnStyles:{ 0:{ cellWidth:32, fontStyle:'bold' } } });

  const soma = v.itens.reduce((s, i) => s + i.qtd * i.preco, 0);
  tab(['Produto', 'Qtd', 'Preço', 'Subtotal'], v.itens.map(i => [i.nome, i.qtd, brl(i.preco), brl(i.qtd * i.preco)]),
    { columnStyles:{ 1:{ halign:'center' }, 2:{ halign:'right' }, 3:{ halign:'right' } } });

  const resumo = [];
  if (Math.abs(soma - v.total) > 0.004) resumo.push(['Subtotal', brl(soma)], ['Desconto', '- ' + brl(soma - v.total)]);
  resumo.push(['Total', brl(v.total)], ['Forma de pagamento', PAGTOS[v.pagamento] + (v.parcelas ? ` em ${v.parcelas.length}x` : '')]);
  tab(['Pagamento', ''], resumo, { columnStyles:{ 0:{ cellWidth:50, fontStyle:'bold' }, 1:{ halign:'right' } } });

  if (v.parcelas) tab(['Parcela', 'Vencimento', 'Valor'],
    v.parcelas.map(p => [`${p.n}/${v.parcelas.length}`, fmtDia(p.venc), brl(p.valor)]), { columnStyles:{ 2:{ halign:'right' } } });

  doc.setFontSize(9); doc.setTextColor(100);
  doc.text('Obrigado pela preferência', doc.internal.pageSize.getWidth() / 2, doc.lastAutoTable.finalY + 12, { align:'center' });
  return doc;
}

async function enviarComprovante(id, voltarPainel) {
  const v = db.vendas.find(x => x.id === id);
  if (!v) return;
  if (!window.jspdf) {
    toast('Sem internet: o gerador de PDF não carregou. Tente de novo pela tela de Clientes.', 'erro');
  } else {
    const c = db.clientes.find(x => x.id === v.clienteId) || {};
    const doc = pdfComprovante(v);
    const nomeArq = `comprovante_${slug(v.cliente)}_${diaLocal(v.data)}.pdf`;
    const msg = `Olá, ${v.cliente}! Segue o comprovante da sua compra na ${LOJA}: ${brl(v.total)} no ${PAGTOS[v.pagamento]}.`;
    const fone = numeroWhats(c.telefone);
    const arq = new File([doc.output('blob')], nomeArq, { type:'application/pdf' });
    // No celular: abre o "Compartilhar" com o PDF anexado (escolhe o WhatsApp do cliente)
    if (matchMedia('(pointer:coarse)').matches && navigator.canShare && navigator.canShare({ files:[arq] })) {
      try { await navigator.share({ files:[arq], title:'Comprovante ' + LOJA, text:msg }); } catch { /* cancelou */ }
    } else {
      // No computador: baixa o PDF e abre a conversa do cliente no WhatsApp para anexar
      doc.save(nomeArq);
      if (fone) {
        window.open(`https://wa.me/${fone}?text=${encodeURIComponent(msg)}`, '_blank');
        toast('PDF baixado. Anexe o arquivo na conversa do WhatsApp que abriu.');
      } else toast('PDF do comprovante baixado');
    }
  }
  fecharModal();
  if (voltarPainel) ir('painel');
}

function cancelarVenda(id) {
  const v = db.vendas.find(x => x.id === id);
  const pagas = (v.parcelas || []).filter(p => p.pago);
  const aviso = pagas.length
    ? `\n\nATENÇÃO: ${pagas.length} parcela(s) desse carnê já foram recebidas (${brl(soma(pagas, p => p.valor))}). Esses recebimentos também vão sair do caixa e dos relatórios.`
    : '';
  if (!confirm(`Cancelar a venda de ${brl(v.total)} para ${v.cliente || 'cliente não informado'}? Os produtos voltam para o estoque.${aviso}`)) return;
  v.itens.forEach(i => {
    const p = db.produtos.find(x => x.id === i.produtoId);
    if (p) { p.qtd += i.qtd; mov(p, 'entrada', i.qtd, 'Venda cancelada'); }
  });
  db.vendas = db.vendas.filter(x => x.id !== id);
  salvar(); toast('Venda cancelada'); renderClientes($('#bc') ? $('#bc').value : '');
}


/* =====================================================
   CAIXA (dashboard + PDF)
   ===================================================== */
let periodo = { de: hoje().slice(0, 8) + '01', ate: hoje() };

const FORMAS_CAIXA = ['dinheiro', 'pix', 'debito', 'credito']; // formas que colocam dinheiro no caixa
const soma = (arr, f) => arr.reduce((s, x) => s + f(x), 0);

function dadosPeriodo(de = periodo.de, ate = periodo.ate) {
  const noPeriodo = iso => { const d = diaLocal(iso); return d >= de && d <= ate; };
  const vendas = db.vendas.filter(v => noPeriodo(v.data));
  const fat = soma(vendas, v => v.total);
  const custo = soma(vendas, v => soma(v.itens, i => i.qtd * i.custo));
  const itens = soma(vendas, v => soma(v.itens, i => i.qtd));
  const porPag = Object.keys(PAGTOS).map(k => {
    const vs = vendas.filter(v => v.pagamento === k);
    return { k, nome:PAGTOS[k], qtd:vs.length, total:soma(vs, v => v.total) };
  });

  // Parcelas de carnê pagas no período (entram no caixa no dia do pagamento)
  const recebimentos = db.vendas.flatMap(v => (v.parcelas || [])
      .filter(p => p.pago && noPeriodo(p.dataPgto))
      .map(p => ({ ...p, cliente:v.cliente, de:v.parcelas.length, forma:p.forma || 'dinheiro' })))
    .sort((a, b) => b.dataPgto.localeCompare(a.dataPgto));

  // Entradas no caixa = vendas à vista + parcelas recebidas, por forma
  const caixa = FORMAS_CAIXA.map(k => {
    const avista = soma(vendas.filter(v => v.pagamento === k), v => v.total);
    const carne = soma(recebimentos.filter(p => p.forma === k), p => p.valor);
    return { k, nome:PAGTOS[k], avista, carne, total:avista + carne };
  });
  const entrou = soma(caixa, c => c.total);
  const recebidoCarne = soma(recebimentos, p => p.valor);
  const aReceber = soma(db.vendas.flatMap(v => v.parcelas || []).filter(p => !p.pago), p => p.valor);

  const ranking = {};
  vendas.forEach(v => v.itens.forEach(i => {
    ranking[i.nome] ??= { nome:i.nome, qtd:0, total:0 };
    ranking[i.nome].qtd += i.qtd; ranking[i.nome].total += i.qtd * i.preco;
  }));
  const top = Object.values(ranking).sort((a, b) => b.qtd - a.qtd).slice(0, 5);
  const movs = db.movimentos.filter(m => noPeriodo(m.data)).reverse();
  return { vendas, fat, custo, lucro:fat - custo, itens, porPag, recebimentos, caixa, entrou, recebidoCarne, aReceber, top, movs };
}

function telaCaixa() {
  const D = dadosPeriodo();
  const baixos = estoqueBaixo();
  main.innerHTML = `
    <header class="topo">
      <div><h1>Caixa</h1><p>${fmtDia(periodo.de)} até ${fmtDia(periodo.ate)}</p></div>
      <div class="filtros">
        <button class="sec" onclick="setPeriodo('hoje')">Hoje</button>
        <button class="sec" onclick="setPeriodo('mes')">Este mês</button>
        <button class="sec" onclick="setPeriodo('tudo')">Tudo</button>
        <label>De<input type="date" id="pde" value="${periodo.de}"></label>
        <label>Até<input type="date" id="pate" value="${periodo.ate}"></label>
        <button class="btn" onclick="gerarPDF()">${ico('pdf')} Gerar PDF</button>
      </div>
    </header>

    <div class="kpis kpis-caixa">
      <div class="kpi destaque"><span>Entrou no caixa</span><b>${brl(D.entrou)}</b></div>
      <div class="kpi"><span>Vendido (faturamento)</span><b>${brl(D.fat)}</b></div>
      <div class="kpi"><span>Lucro bruto</span><b>${brl(D.lucro)}</b></div>
      <div class="kpi"><span>Vendas</span><b>${D.vendas.length}</b></div>
      <div class="kpi"><span>Ticket médio</span><b>${brl(D.vendas.length ? D.fat / D.vendas.length : 0)}</b></div>
      <div class="kpi"><span>Carnê a receber (total)</span><b>${brl(D.aReceber)}</b></div>
    </div>

    <div class="grid2">
      <section class="painel">
        <h2>Entradas no caixa</h2>
        <table>
          <tr><th>Forma</th><th>Vendas à vista</th><th>Parcelas de carnê</th><th>Total</th></tr>
          ${D.caixa.map(c => `<tr><td>${c.nome}</td><td>${brl(c.avista)}</td><td>${brl(c.carne)}</td><td><b>${brl(c.total)}</b></td></tr>`).join('')}
          <tr><td><b>Total</b></td><td><b>${brl(D.entrou - D.recebidoCarne)}</b></td><td><b>${brl(D.recebidoCarne)}</b></td><td><b>${brl(D.entrou)}</b></td></tr>
        </table>
        <p class="custo nota">Vendas no carnê não entram aqui na hora: cada parcela entra no dia em que é paga.</p>
      </section>
      <section class="painel">
        <h2>Vendas por forma de pagamento</h2>
        ${D.porPag.map(p => `
          <div class="barra ${p.total && p.total === Math.max(...D.porPag.map(x => x.total)) ? 'lider' : ''}">
            <span>${p.nome}<small>${plural(p.qtd, 'venda', 'vendas')}</small></span>
            <div class="trilho"><div class="enche" style="width:${D.fat ? p.total / D.fat * 100 : 0}%"></div></div>
            <span class="v">${brl(p.total)}</span>
          </div>`).join('')}
      </section>
    </div>

    <div class="grid2">
      <section class="painel">
        <h2>Parcelas de carnê recebidas</h2>
        ${D.recebimentos.length ? `<div class="listaScroll curta"><table>
          <tr><th>Data</th><th>Cliente</th><th>Parcela</th><th>Forma</th><th>Valor</th></tr>
          ${D.recebimentos.map(p => `<tr><td>${fmtDataHora(p.dataPgto)}</td><td>${esc(p.cliente)}</td><td>${p.n}/${p.de}</td>
            <td>${PAGTOS[p.forma]}</td><td>${brl(p.valor)}</td></tr>`).join('')}
        </table></div>` : '<p class="custo">Nenhuma parcela recebida no período.</p>'}
      </section>
      <section class="painel">
        <h2>Mais vendidos</h2>
        ${D.top.length ? `<table><tr><th>Produto</th><th>Qtd</th><th>Total</th></tr>
          ${D.top.map(t => `<tr><td>${esc(t.nome)}</td><td>${t.qtd}</td><td>${brl(t.total)}</td></tr>`).join('')}</table>`
          : '<p class="custo">Sem vendas no período.</p>'}
        <h2 class="h2-sep">Estoque baixo</h2>
        ${baixos.length ? `<table><tr><th>Produto</th><th>Estoque</th><th>Mínimo</th></tr>
          ${baixos.map(p => `<tr><td>${esc(p.nome)}</td><td class="sai">${p.qtd}</td><td>${p.minimo}</td></tr>`).join('')}</table>`
          : '<p class="custo">Tudo certo com o estoque.</p>'}
      </section>
    </div>

    <section class="painel">
      <h2>Entradas e saídas de estoque</h2>
      ${D.movs.length ? `<div class="listaScroll media"><table>
        <tr><th>Data</th><th>Produto</th><th>Tipo</th><th>Qtd</th><th>Obs.</th></tr>
        ${D.movs.map(m => `<tr><td>${fmtDataHora(m.data)}</td><td>${esc(m.nome)}</td>
          <td class="${m.tipo === 'entrada' ? 'ent' : 'sai'}">${m.tipo === 'entrada' ? ico('sobe') + ' Entrada' : ico('desce') + ' Saída'}</td>
          <td>${m.qtd}</td><td>${esc(m.obs)}</td></tr>`).join('')}
      </table></div>` : '<p class="custo">Nenhuma movimentação no período.</p>'}
    </section>`;

  // data apagada ou "De" depois do "Até" deixava o caixa zerado: corrige sozinho
  const mudar = () => {
    let de = $('#pde').value || periodo.de, ate = $('#pate').value || periodo.ate;
    if (de > ate) [de, ate] = [ate, de];
    periodo = { de, ate }; telaCaixa();
  };
  $('#pde').onchange = mudar; $('#pate').onchange = mudar;
}

function setPeriodo(t) {
  const h = hoje();
  if (t === 'hoje') periodo = { de:h, ate:h };
  if (t === 'mes')  periodo = { de:h.slice(0, 8) + '01', ate:h };
  if (t === 'tudo') periodo = { de:'2000-01-01', ate:h };
  telaCaixa();
}

function gerarPDF() {
  if (!window.jspdf) { toast('Sem internet, o gerador de PDF não carregou. Use "Salvar como PDF" na impressão', 'alerta'); return window.print(); }
  const D = dadosPeriodo();
  const doc = new window.jspdf.jsPDF();
  const cor = [22, 19, 15];
  const tab = (head, body, extra = {}) => doc.autoTable({
    startY:(doc.lastAutoTable ? doc.lastAutoTable.finalY : 32) + 8, head:[head], body,
    headStyles:{ fillColor:cor, textColor:[216, 195, 160] }, styles:{ fontSize:9 }, ...extra });

  doc.addImage(MARCA, 'PNG', 14, 8, 22, 20);
  doc.setFontSize(18); doc.text(`${LOJA} — Relatório de Caixa`, 40, 18);
  doc.setFontSize(10); doc.setTextColor(100);
  doc.text(`Período: ${fmtDia(periodo.de)} a ${fmtDia(periodo.ate)}     Emitido em: ${new Date().toLocaleString('pt-BR')}`, 40, 25);
  doc.setTextColor(0);

  tab(['Resumo', 'Valor'], [
    ['Entrou no caixa', brl(D.entrou)], ['Vendido (faturamento)', brl(D.fat)], ['Quantidade de vendas', D.vendas.length],
    ['Itens vendidos', D.itens], ['Custo das mercadorias', brl(D.custo)], ['Lucro bruto', brl(D.lucro)],
    ['Ticket médio', brl(D.vendas.length ? D.fat / D.vendas.length : 0)], ['Carnê a receber (total em aberto)', brl(D.aReceber)]
  ], { startY:32 });
  tab(['Entradas no caixa', 'Vendas à vista', 'Parcelas de carnê', 'Total'],
    [...D.caixa.map(c => [c.nome, brl(c.avista), brl(c.carne), brl(c.total)]),
     ['TOTAL', brl(D.entrou - D.recebidoCarne), brl(D.recebidoCarne), brl(D.entrou)]],
    { didParseCell: d => { if (d.section === 'body' && d.row.index === D.caixa.length) d.cell.styles.fontStyle = 'bold'; } });
  tab(['Vendas por forma de pagamento', 'Vendas', 'Total'], D.porPag.map(p => [p.nome, p.qtd, brl(p.total)]));
  tab(['Data', 'Cliente', 'Produtos', 'Pagamento', 'Valor'], D.vendas.map(v => [
    fmtDataHora(v.data), v.cliente || '-', v.itens.map(i => `${i.qtd}x ${i.nome}`).join(', '),
    PAGTOS[v.pagamento] + (v.parcelas ? ` ${v.parcelas.length}x` : ''), brl(v.total)]),
    { columnStyles:{ 2:{ cellWidth:70 } } });
  if (D.recebimentos.length) tab(['Recebido em', 'Cliente (carnê)', 'Parcela', 'Forma', 'Valor'],
    D.recebimentos.map(p => [fmtDataHora(p.dataPgto), p.cliente, `${p.n}/${p.de}`, PAGTOS[p.forma], brl(p.valor)]));
  if (D.movs.length) tab(['Data', 'Produto', 'Tipo', 'Qtd', 'Obs.'],
    D.movs.map(m => [fmtDataHora(m.data), m.nome, m.tipo === 'entrada' ? 'Entrada' : 'Saída', m.qtd, m.obs]));
  const baixos = estoqueBaixo();
  if (baixos.length) tab(['Produto com estoque baixo', 'Estoque', 'Mínimo'], baixos.map(p => [p.nome, p.qtd, p.minimo]),
    { headStyles:{ fillColor:[220, 38, 38] } });

  doc.save(`relatorio-caixa_${periodo.de}_a_${periodo.ate}.pdf`);
}

/* =====================================================
   CLIENTES (cadastro dos militares + compras + carnê)
   ===================================================== */
const soDig = s => String(s ?? '').replace(/\D/g, '');
const norm  = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const slug  = s => norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'cliente';
function mascara(v, tipo) {
  const d = soDig(v);
  if (tipo === 'cpf') return d.slice(0, 11).replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2');
  if (tipo === 'cep') return d.slice(0, 8).replace(/(\d{5})(\d)/, '$1-$2');
  const t = d.slice(0, 11);   // telefone
  if (t.length > 10) return t.replace(/(\d{2})(\d{5})(\d{4})/, '($1) $2-$3');
  if (t.length > 6)  return t.replace(/(\d{2})(\d{4})(\d{0,4})/, '($1) $2-$3');
  if (t.length > 2)  return t.replace(/(\d{2})(\d{0,5})/, '($1) $2');
  return t;
}
function cpfValido(cpf) {
  const d = soDig(cpf);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const dv = n => { let s = 0; for (let i = 0; i < n; i++) s += +d[i] * (n + 1 - i); const r = s * 10 % 11; return r === 10 ? 0 : r; };
  return dv(9) === +d[9] && dv(10) === +d[10];
}
const cadastroIncompleto = c => !c.cpf || !c.policia || !c.telefone || !c.cep || !c.endereco;
const enderecoCompleto = c => [c.endereco, c.bairro, c.cidade, c.cep && 'CEP ' + c.cep].filter(Boolean).join(' · ') || '—';

// Busca por nome, CPF ou nº de polícia (sem ligar para acento ou pontuação)
function combina(c, q) {
  const t = norm(q.trim()), dig = soDig(q);
  if (!t) return true;
  return norm(c.nome).includes(t) || norm(c.policia).includes(t)
    || (dig.length >= 3 && (soDig(c.cpf).includes(dig) || soDig(c.policia).includes(dig)));
}
const buscarClientes = q => q.trim() ? db.clientes.filter(c => combina(c, q)).sort((a, b) => a.nome.localeCompare(b.nome)) : [];

let soEmAberto = false;
function telaClientes() {
  main.innerHTML = `
    <header class="topo">
      <div><h1>Clientes</h1><p>${plural(db.clientes.length, 'cliente cadastrado', 'clientes cadastrados')}</p></div>
      <div class="acoes">
        <label class="chip"><input type="checkbox" id="soAb" ${soEmAberto ? 'checked' : ''}><span>Só com saldo em aberto</span></label>
        <input id="bc" class="busca" type="search" placeholder="Nome, CPF ou nº de polícia" aria-label="Buscar cliente por nome, CPF ou nº de polícia">
        <button class="sec" onclick="pdfClientes()">${ico('pdf')} Lista em PDF</button>
        <button class="btn" onclick="formCliente()">+ Novo cliente</button>
      </div>
    </header>
    <div id="listaC"></div>`;
  $('#soAb').onchange = e => { soEmAberto = e.target.checked; renderClientes($('#bc').value); };
  $('#bc').oninput = e => renderClientes(e.target.value);
  renderClientes('');
}

function dadosClientes() {
  return db.clientes.map(c => {
    const vendas = db.vendas.filter(v => v.clienteId === c.id);
    const parc = vendas.flatMap(v => v.parcelas || []);
    const saldo = +soma(parc.filter(p => !p.pago), p => p.valor).toFixed(2);
    const atrasadas = parc.filter(p => !p.pago && p.venc < hoje()).length;
    return { c, vendas, saldo, atrasadas };
  }).sort((a, b) => b.atrasadas - a.atrasadas || b.saldo - a.saldo || a.c.nome.localeCompare(b.c.nome));
}

function compraHTML(v) {
  return `
  <div class="compra">
    <div class="compra-topo">
      <div><b>${fmtDataHora(v.data)}</b> — ${brl(v.total)} <span class="id custo">Nº ${v.id.toUpperCase()}</span>
        <span class="pill ${v.pagamento}">${PAGTOS[v.pagamento]}${v.parcelas ? ` ${v.parcelas.length}x` : ''}</span>
        <div class="custo">${v.itens.map(i => `${i.qtd}× ${esc(i.nome)}`).join(', ')}</div></div>
      <div class="compra-acoes">
        <button class="bmini" onclick="enviarComprovante('${v.id}')">${ico('pdf')} Comprovante</button>
        <button class="link" onclick="cancelarVenda('${v.id}')">Cancelar venda</button>
      </div>
    </div>
    ${v.parcelas ? `<table>
      <tr><th>Parcela</th><th>Vencimento</th><th>Valor</th><th>Situação</th><th></th></tr>
      ${v.parcelas.map(p => {
        const st = p.pago ? 'pago' : p.venc < hoje() ? 'atrasado' : 'aberto';
        return `<tr><td>${p.n}/${v.parcelas.length}</td><td>${fmtDia(p.venc)}</td><td>${brl(p.valor)}</td>
          <td><span class="st ${st}">${st === 'pago' ? 'Pago em ' + fmtDia(diaLocal(p.dataPgto)) + (p.forma ? ' · ' + PAGTOS[p.forma] : '') : st === 'atrasado' ? 'Atrasada' : 'Em aberto'}</span></td>
          <td>${p.pago
            ? `<button class="bpg desf" onclick="pagarParcela('${v.id}',${p.n})">Desfazer</button>`
            : `<button class="bpg" onclick="pagarParcela('${v.id}',${p.n})">Receber</button>`}</td></tr>`;
      }).join('')}
    </table>` : ''}
  </div>`;
}

function alternarCliente(el) { el.setAttribute('aria-expanded', el.parentElement.classList.toggle('aberto')); }

function renderClientes(filtro) {
  if (!$('#listaC')) return;
  const abertos = new Set([...document.querySelectorAll('.cli.aberto')].map(e => e.dataset.k));
  const lista = dadosClientes().filter(x => combina(x.c, filtro) && (!soEmAberto || x.saldo > 0));
  $('#listaC').innerHTML = lista.length ? lista.map(({ c, vendas, saldo, atrasadas }) => `
    <div class="cli ${abertos.has(c.id) ? 'aberto' : ''}" data-k="${c.id}">
      <div class="cli-topo" role="button" tabindex="0" aria-expanded="${abertos.has(c.id)}" aria-controls="cc-${c.id}" onclick="alternarCliente(this)" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();alternarCliente(this)}">
        <div class="avatar">${esc(c.nome[0].toUpperCase())}</div>
        <div class="nome"><b>${esc(c.nome)}</b>
          <small>CPF <span class="id">${esc(c.cpf) || '—'}</span> · Nº Polícia <span class="id">${esc(c.policia) || '—'}</span> · ${plural(vendas.length, 'compra', 'compras')}</small></div>
        ${cadastroIncompleto(c) ? '<span class="st incompleto">Cadastro incompleto</span>' : ''}
        ${atrasadas ? `<span class="st atrasado">${plural(atrasadas, 'parcela atrasada', 'parcelas atrasadas')}</span>` : ''}
        <div class="saldo"><small class="custo">Saldo devedor</small><b class="${saldo > 0 ? 'neg' : 'zero'}">${brl(saldo)}</b></div>
      </div>
      <div class="cli-corpo" id="cc-${c.id}">
        <div class="dados-cli">
          <div><small>CPF</small><span class="id">${esc(c.cpf) || '—'}</span></div>
          <div><small>Nº de Polícia</small><span class="id">${esc(c.policia) || '—'}</span></div>
          <div><small>Telefone</small>${esc(c.telefone) || '—'}</div>
          <div class="largo"><small>Endereço</small>${esc(enderecoCompleto(c))}</div>
        </div>
        <div class="cli-acoes">
          <button class="bmini" onclick="formCliente('${c.id}')">Editar cadastro</button>
          <button class="bmini del" onclick="excluirCliente('${c.id}')">Excluir cliente</button>
        </div>
        <h2 class="sub">Compras</h2>
        ${vendas.length ? vendas.slice().reverse().map(compraHTML).join('') : '<p class="custo">Nenhuma compra ainda.</p>'}
      </div>
    </div>`).join('')
    : `<div class="vazio">${db.clientes.length ? 'Nenhum cliente encontrado.' : 'Nenhum cliente cadastrado. Clique em <b>+ Novo cliente</b> para começar.'}</div>`;
}

// aoSalvar: o que fazer depois de salvar (na venda, já escolhe o cliente)
function formCliente(id, aoSalvar, nomeIni = '') {
  const c = db.clientes.find(x => x.id === id) || { nome:nomeIni, cpf:'', policia:'', telefone:'', cep:'', endereco:'', bairro:'', cidade:'' };
  modal(`
    <h2>${id ? 'Editar cliente' : 'Novo cliente'}</h2>
    <form id="fc">
      <div class="grade4">
        <label class="c2">Nome completo<input name="nome" required value="${esc(c.nome)}" placeholder="Nome e sobrenome"></label>
        <label>CPF<input name="cpf" required inputmode="numeric" value="${esc(c.cpf)}" placeholder="000.000.000-00"></label>
        <label>Nº de Polícia<input name="policia" required value="${esc(c.policia)}"></label>
        <label>Telefone<input name="telefone" required inputmode="tel" value="${esc(c.telefone)}" placeholder="(34) 99999-9999"></label>
        <label>CEP<input name="cep" required inputmode="numeric" value="${esc(c.cep)}" placeholder="00000-000" aria-describedby="cepInfo"></label>
        <label class="c2">Cidade / UF<input name="cidade" value="${esc(c.cidade)}"></label>
        <label class="c3">Endereço<input name="endereco" required value="${esc(c.endereco)}" placeholder="Rua, número, complemento"></label>
        <label>Bairro<input name="bairro" value="${esc(c.bairro)}"></label>
      </div>
      <p class="custo" id="cepInfo" aria-live="polite"></p>
      <div class="mbtns"><button type="button" class="sec" onclick="fecharModal()">Cancelar</button><button class="btn">Salvar cliente</button></div>
    </form>`, 'larga');
  const f = $('#fc');
  ['cpf', 'telefone', 'cep'].forEach(n => f[n].oninput = () => { f[n].value = mascara(f[n].value, n); if (n === 'cep') buscarCep(f); });
  f.nome.focus();

  f.onsubmit = e => {
    e.preventDefault();
    const d = Object.fromEntries([...new FormData(f)].map(([k, v]) => [k, v.trim().replace(/\s+/g, ' ')]));
    const erro = (msg, campo) => { toast(msg, 'erro'); f[campo].setAttribute('aria-invalid', 'true'); f[campo].addEventListener('input', () => f[campo].removeAttribute('aria-invalid'), { once:true }); f[campo].focus(); };
    if (d.nome.split(' ').length < 2) return erro('Digite o nome completo (nome e sobrenome)', 'nome');
    if (!cpfValido(d.cpf)) return erro('CPF inválido. Confira os números.', 'cpf');
    const outro = db.clientes.find(x => x.id !== id && soDig(x.cpf) === soDig(d.cpf));
    if (outro) return erro(`Esse CPF já está cadastrado para ${outro.nome}`, 'cpf');
    if (soDig(d.telefone).length < 10) return erro('Digite o telefone com DDD', 'telefone');
    if (soDig(d.cep).length !== 8) return erro('CEP inválido: são 8 números', 'cep');

    let cli;
    if (id) {
      cli = Object.assign(c, d);
      db.vendas.forEach(v => { if (v.clienteId === id) v.cliente = cli.nome; });   // mantém o nome igual no caixa e nos relatórios
    } else {
      cli = { id:uid(), ...d, criado:new Date().toISOString() };
      db.clientes.push(cli);
    }
    salvar(); fecharModal(); toast('Cliente salvo');
    if (aoSalvar) aoSalvar(cli); else telaClientes();
  };
}

// Preenche rua, bairro e cidade pelo CEP (ViaCEP). Sem internet, preenche à mão.
async function buscarCep(f) {
  const cep = soDig(f.cep.value);
  if (cep.length !== 8) return;
  try {
    const r = await (await fetch(`https://viacep.com.br/ws/${cep}/json/`)).json();
    if (!$('#fc') || soDig(f.cep.value) !== cep) return;   // formulário fechou ou o CEP mudou
    if (r.erro) { $('#cepInfo').textContent = 'CEP não encontrado. Preencha o endereço à mão.'; return; }
    $('#cepInfo').textContent = '';
    if (r.bairro) f.bairro.value = r.bairro;
    if (r.localidade) f.cidade.value = `${r.localidade}/${r.uf}`;
    if (!f.endereco.value.trim() && r.logradouro) { f.endereco.value = r.logradouro + ', '; f.endereco.focus(); }
  } catch { /* sem internet: segue manual */ }
}

function excluirCliente(id) {
  const c = db.clientes.find(x => x.id === id);
  const n = db.vendas.filter(v => v.clienteId === id).length;
  if (n) return toast(`${c.nome} tem ${plural(n, 'compra registrada', 'compras registradas')}. Para excluir, cancele as compras antes`, 'erro');
  if (!confirm(`Excluir o cadastro de ${c.nome}?`)) return;
  db.clientes = db.clientes.filter(x => x.id !== id);
  salvar(); toast('Cliente excluído'); telaClientes();
}

function pdfClientes() {
  if (!window.jspdf) return toast('Sem internet: o gerador de PDF não carregou', 'erro');
  if (!db.clientes.length) return toast('Nenhum cliente cadastrado', 'erro');
  const doc = new window.jspdf.jsPDF({ orientation:'landscape' });
  doc.addImage(MARCA, 'PNG', 14, 8, 20, 18);
  doc.setFontSize(17); doc.text(`${LOJA} — Clientes cadastrados`, 38, 17);
  doc.setFontSize(10); doc.setTextColor(100);
  doc.text(`${db.clientes.length} cliente(s)   ·   Emitido em: ${new Date().toLocaleString('pt-BR')}`, 38, 23);
  doc.setTextColor(0);
  doc.autoTable({ startY:32, head:[['Nome completo', 'CPF', 'Nº de Polícia', 'Telefone', 'Endereço', 'Compras']],
    body:db.clientes.slice().sort((a, b) => a.nome.localeCompare(b.nome)).map(c => [
      c.nome, c.cpf || '-', c.policia || '-', c.telefone || '-', enderecoCompleto(c).replace('—', '-'),
      db.vendas.filter(v => v.clienteId === c.id).length]),
    headStyles:{ fillColor:[22, 19, 15], textColor:[216, 195, 160] }, styles:{ fontSize:9 }, columnStyles:{ 4:{ cellWidth:90 } } });
  doc.save(`clientes_${hoje()}.pdf`);
}

function pagarParcela(vendaId, n) {
  const v = db.vendas.find(x => x.id === vendaId);
  const p = v.parcelas.find(x => x.n === n);
  if (p.pago) {
    if (!confirm('Desfazer o recebimento desta parcela? O valor sai do caixa do dia em que foi recebido.')) return;
    p.pago = false; p.dataPgto = null; p.forma = null;
    salvar(); return renderClientes($('#bc').value);
  }
  modal(`
    <h2>Receber parcela</h2>
    <p class="m-intro">${esc(v.cliente)} — parcela <b>${n}/${v.parcelas.length}</b> de <b>${brl(p.valor)}</b> (venc. ${fmtDia(p.venc)})</p>
    <form id="frec">
      <div class="lbl">Como o cliente pagou?</div>
      <div class="pagtos">${FORMAS_CAIXA.map((k, i) =>
        `<label class="chip"><input type="radio" name="forma" value="${k}" ${i === 0 ? 'checked' : ''}><span>${PAGTOS[k]}</span></label>`).join('')}</div>
      <label>Data do pagamento<input type="date" name="dia" value="${hoje()}" max="${hoje()}" required></label>
      <div class="mbtns"><button type="button" class="sec" onclick="fecharModal()">Cancelar</button><button class="btn">Confirmar recebimento</button></div>
    </form>`);
  $('#frec').onsubmit = e => {
    e.preventDefault();
    const dia = e.target.dia.value;
    p.pago = true;
    p.forma = e.target.forma.value;
    // hoje: hora atual | data passada: meio-dia local (evita cair no dia anterior pelo fuso)
    p.dataPgto = (dia === hoje() ? new Date() : new Date(dia + 'T12:00:00')).toISOString();
    salvar(); fecharModal(); renderClientes($('#bc').value);
    toast(`Parcela ${n} recebida no ${PAGTOS[p.forma]}: ${brl(p.valor)}`);
  };
}


/* ================= CONFIGURAÇÕES ================= */
// Backup e limpeza ficam aqui dentro, e não expostos no menu
function configuracoes() {
  modal(`
    <h2>${ico('config')} Configurações</h2>
    <div class="cfg-lista">
      <button class="cfg-item" onclick="exportarBackup()">${ico('baixar')}
        <span><b>Salvar backup</b><small>Baixa um arquivo com todos os dados do sistema</small></span></button>
      <button class="cfg-item" onclick="fecharModal();$('#fileBackup').click()">${ico('enviar')}
        <span><b>Restaurar backup</b><small>Volta os dados a partir de um arquivo de backup</small></span></button>
      <button class="cfg-item" onclick="carregarExemplo()">${ico('painel')}
        <span><b>Carregar dados de exemplo</b><small>Preenche o sistema com produtos, clientes e vendas fictícios</small></span></button>
      <button class="cfg-item perigo" onclick="limparSistema()">${ico('lixo')}
        <span><b>Limpar sistema</b><small>Apaga todos os dados. Não pode ser desfeito</small></span></button>
    </div>
    <div class="mbtns"><button class="sec" onclick="fecharModal()">Fechar</button></div>`);
}

/* ================= DADOS DE EXEMPLO ================= */
// Preenche o sistema com uma loja fictícia para demonstração (produtos, clientes militares, vendas e carnês).
// As datas são calculadas a partir de hoje, então o Painel sempre mostra o mês atual com movimento.
function dadosExemplo() {
  const agora = new Date(), diaMes = agora.getDate();
  const atras = (dias, hora) => { const d = new Date(agora); d.setDate(d.getDate() - dias); d.setHours(hora, (dias * 17) % 60, 0, 0); return d.toISOString(); };
  const diaMais = (iso, dias) => { const d = new Date(iso); d.setDate(d.getDate() + dias); return diaLocal(d); };

  const produtos = [
    ['Gandola camuflada multicam', 'Rip-stop, tamanhos P ao GG', 20, 4, 95, 189.9],
    ['Calça tática rip-stop', 'Bolsos laterais, cor coyote', 16, 4, 70, 149.9],
    ['Coturno tático cano alto', 'Couro com solado antiderrapante', 10, 3, 180, 349],
    ['Camiseta operacional', 'Algodão, verde-oliva', 30, 6, 22, 49.9],
    ['Tarjeta de nome bordada', 'Linha preta em fundo verde-oliva, com velcro', 60, 10, 8, 25],
    ['Cinto tático', 'Nylon com fivela de engate rápido', 12, 3, 35, 79.9],
    ['Boné operacional', 'Ajuste por velcro', 5, 3, 25, 59.9],
    ['Luva tática meio dedo', 'Palma reforçada', 8, 2, 30, 69.9],
  ].map(([nome, descricao, qtd, minimo, custo, venda]) => ({ id:uid(), nome, descricao, qtd, minimo, custo, venda, img:null }));

  const clientes = [
    ['Rafael Moreira Lima', '111.222.333-96', '152341-7', '(34) 99900-0101', '38400-100', 'Rua das Acácias, 120', 'Centro', 'Uberlândia / MG'],
    ['Juliana Castro Alves', '222.333.444-05', '160872-3', '(34) 99900-0102', '38405-024', 'Avenida Rondon Pacheco, 845', 'Tibery', 'Uberlândia / MG'],
    ['Marcos Vinícius Rocha', '333.444.555-14', '148209-1', '(34) 99900-0103', '38408-200', 'Rua Goiás, 77', 'Brasil', 'Uberlândia / MG'],
    ['Thiago Henrique Souza', '444.555.666-23', '171450-9', '(34) 99900-0104', '38440-000', 'Rua Minas Gerais, 310', 'Centro', 'Araguari / MG'],
    ['Patrícia Mendes Costa', '555.666.777-32', '139984-5', '(34) 99900-0105', '38411-118', 'Rua Platina, 56', 'Santa Mônica', 'Uberlândia / MG'],
    ['Eduardo Ramos Pereira', '666.777.888-41', '165327-2', '(34) 99900-0106', '38702-000', 'Rua Tiradentes, 1.204', 'Centro', 'Patos de Minas / MG'],
  ].map(([nome, cpf, policia, telefone, cep, endereco, bairro, cidade]) =>
    ({ id:uid(), nome, cpf, policia, telefone, cep, endereco, bairro, cidade, criado:atras(60, 9) }));

  // Estoque inicial
  const movimentos = produtos.map(p => ({ id:uid(), data:atras(60, 8), produtoId:p.id, nome:p.nome, tipo:'entrada', qtd:p.qtd, obs:'Cadastro inicial' }));

  // 6 vendas no mês atual (espalhadas do dia 1 até hoje) e 6 no mês anterior
  const noMes = [0, 1, 2, 3, 4, 5].map(i => Math.round(i * (diaMes - 1) / 5));
  const antes = [2, 5, 9, 13, 18, 24].map(n => diaMes + n);
  const roteiro = [
    [0, [[0, 1], [4, 2]], 'pix'], [1, [[2, 1]], 'credito'], [2, [[3, 3]], 'dinheiro'],
    [3, [[6, 2], [7, 1]], 'debito'], [4, [[1, 1], [5, 1]], 'pix'], [5, [[4, 3]], 'dinheiro'],
    [1, [[0, 2]], 'credito'], [0, [[3, 2], [6, 1]], 'pix'], [2, [[7, 1], [5, 1]], 'debito'],
    [3, [[4, 4], [3, 1]], 'dinheiro'], [4, [[2, 1], [0, 1]], 'carne', 2], [5, [[1, 2], [2, 1]], 'carne', 3],
  ];
  const dias = [...noMes, ...antes];
  const vendas = roteiro.map(([ci, itens, pagamento, nparc], k) => {
    const c = clientes[ci], data = atras(dias[k], 9 + (k * 3) % 9);
    const lista = itens.map(([pi, qtd]) => { const p = produtos[pi]; return { produtoId:p.id, nome:p.nome, qtd, preco:p.venda, custo:p.custo }; });
    const total = Math.round(lista.reduce((s, i) => s + i.preco * i.qtd, 0) * 100) / 100;
    const venda = { id:uid(), data, clienteId:c.id, cliente:c.nome, itens:lista, total, pagamento };
    if (nparc) {
      const cent = Math.round(total * 100), base = Math.floor(cent / nparc);
      const primeira = diaMais(data, nparc === 2 ? 10 : 15);   // o carnê de 3x fica com a 1ª parcela atrasada
      venda.parcelas = Array.from({ length:nparc }, (_, n) => ({
        n: n + 1, valor: (n === nparc - 1 ? cent - base * (nparc - 1) : base) / 100,
        venc: addMes(primeira, n), pago: false, dataPgto: null,
      }));
      if (nparc === 2) Object.assign(venda.parcelas[0], { pago:true, dataPgto:new Date(primeira + 'T15:00:00').toISOString(), forma:'pix' });
    }
    lista.forEach(i => {
      const p = produtos.find(x => x.id === i.produtoId);
      p.qtd -= i.qtd;
      movimentos.push({ id:uid(), data, produtoId:p.id, nome:p.nome, tipo:'saida', qtd:i.qtd, obs:'Venda — ' + c.nome });
    });
    return venda;
  });
  vendas.sort((a, b) => a.data.localeCompare(b.data));
  movimentos.sort((a, b) => a.data.localeCompare(b.data));
  return { produtos, clientes, vendas, movimentos };
}

function carregarExemplo(confirmado) {
  const temDados = db.produtos.length || db.vendas.length || db.clientes.length;
  if (temDados && !confirmado) {
    modal(`
      <h2>Trocar os dados atuais pelos de exemplo?</h2>
      <div class="aviso-del">
        Os dados atuais (<b>${plural(db.produtos.length, 'produto', 'produtos')}</b>, <b>${plural(db.vendas.length, 'venda', 'vendas')}</b>
        e <b>${plural(db.clientes.length, 'cliente', 'clientes')}</b>) serão substituídos por uma loja fictícia.
      </div>
      <p class="custo m-intro">Dica: salve um backup antes, assim dá para recuperar depois.</p>
      <div class="mbtns quebra">
        <button class="sec" onclick="exportarBackup()">${ico('baixar')} Salvar backup antes</button>
        <button class="sec" onclick="fecharModal()">Cancelar</button>
        <button class="btn-perigo" onclick="carregarExemplo(true)">Sim, trocar pelos de exemplo</button>
      </div>`);
    return;
  }
  db = { ...vazio(), ...dadosExemplo(), config: db.config };   // mantém as configurações (ex: WhatsApp da vitrine)
  salvar(); fecharModal();
  toast('Dados de exemplo carregados');
  ir('painel');
}

/* ================= LIMPAR SISTEMA ================= */
function limparSistema() {
  modal(`
    <h2 class="h2-perigo">${ico('alerta')} Você quer mesmo apagar todo o sistema?</h2>
    <div class="aviso-del">
      Serão apagados <b>${plural(db.produtos.length, 'produto', 'produtos')}</b>, <b>${plural(db.vendas.length, 'venda', 'vendas')}</b>,
      <b>${plural(db.clientes.length, 'cliente', 'clientes')}</b> e o histórico de estoque.<br><b>Essa ação não pode ser desfeita.</b>
    </div>
    <p class="custo m-intro">Dica: salve um backup antes, assim dá para recuperar depois.</p>
    <div class="mbtns quebra">
      <button class="sec" onclick="exportarBackup()">${ico('baixar')} Salvar backup antes</button>
      <button class="sec" onclick="fecharModal()">Cancelar</button>
      <button class="btn-perigo" onclick="confirmarLimpeza()">Sim, apagar tudo</button>
    </div>`);
}
function confirmarLimpeza() {
  db = { ...vazio(), config: db.config }; salvar(); fecharModal();   // mantém as configurações (ex: WhatsApp da vitrine)
  toast('Sistema limpo. Todos os dados foram apagados.', 'alerta');
  ir('painel');
}

/* ================= BACKUP ================= */
function exportarBackup() {
  const blob = new Blob([JSON.stringify(db)], { type:'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = `backup-${LOJA.toLowerCase()}_${hoje()}.json`; a.click();
  URL.revokeObjectURL(a.href);
}
$('#fileBackup').onchange = e => {
  const f = e.target.files[0]; if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    try {
      const dados = JSON.parse(r.result);
      if (!dados || !Array.isArray(dados.produtos) || ['vendas', 'movimentos', 'clientes'].some(k => dados[k] !== undefined && !Array.isArray(dados[k]))) throw 0;
      if (!confirm('Restaurar este backup? Os dados atuais serão substituídos.')) return;
      db = { ...vazio(), ...dados }; migrarClientes(); salvar(); toast('Backup restaurado'); ir('produtos');
    } catch { toast('Arquivo de backup inválido', 'erro'); }
  };
  r.readAsText(f); e.target.value = '';
};

/* ================= INICIALIZAÇÃO ================= */
document.documentElement.style.setProperty('--marca', `url(${MARCA})`);
document.querySelectorAll('[data-i]').forEach(e => e.innerHTML = ico(e.dataset.i));
if (migrarClientes()) salvar();
ir(location.hash.slice(1));   // abre na tela em que estava (ou no painel)
const nb = estoqueBaixo().length, na = parcelasAtrasadas().length;
if (nb) toast(`${plural(nb, 'produto', 'produtos')} com estoque baixo`, 'alerta');
if (na) toast(na === 1 ? '1 parcela de carnê atrasada' : `${na} parcelas de carnê atrasadas`, 'alerta');

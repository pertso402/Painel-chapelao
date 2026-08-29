/* ═══════════════════════════════════════════════════════════════════════
   RESTAURANTE CHAPELÃO — ADESIVOS DA ROLETA

   Gera a folha de adesivos que vai na tampa da marmita. O nome do cliente
   é escrito à mão na expedição; o resto (copy + QR) sai impresso.

   Todos os adesivos de um lote apontam pro MESMO endereço — quem identifica
   a pessoa é o telefone que ela digita na roleta, não o QR. O `lote` na
   querystring é o que separa uma leva impressa da outra na hora de medir.
   ═══════════════════════════════════════════════════════════════════════ */

const CHAVE_STORAGE = 'roleta_adesivos_config'

/* A4 menos as margens de impressão declaradas no @page (8mm de cada lado). */
const FOLHA_W = 210, FOLHA_H = 297, MARGEM = 8
const AREA_W = FOLHA_W - MARGEM * 2   // 194mm
const AREA_H = FOLHA_H - MARGEM * 2   // 281mm

/* Tamanho do módulo (o quadradinho do QR) em mm — é ele, e não o tamanho do
   QR, que decide se lê. Um QR grande com muitos módulos lê pior que um QR
   pequeno com poucos.
   Este QR é lido em condição ruim: tampa de marmita, possivelmente com
   gordura ou vapor, por um celular que pode ser velho. Por isso o limiar de
   alerta é 0,65mm e não os 0,5mm que se usaria pra um cartaz de parede. */
const MODULO_RUIM = 0.65
const MODULO_CRITICO = 0.45

const el = (id) => document.getElementById(id)

/* ─── QR ──────────────────────────────────────────────────────────────── */

/* Constrói o QR como SVG (e não canvas) porque a impressora rasteriza no DPI
   dela: canvas sairia com a serrilha da tela, SVG sai na resolução do papel.
   As faixas horizontais de módulos escuros viram um retângulo só — com 24
   adesivos na folha, um <rect> por módulo passaria de 20 mil nós. */
function qrSvg(texto, nivel) {
  const qr = qrcode(0, nivel)
  qr.addData(texto)
  qr.make()

  const n = qr.getModuleCount()
  const QUIET = 4                    // zona de silêncio exigida pela norma
  const lado = n + QUIET * 2

  let d = ''
  for (let linha = 0; linha < n; linha++) {
    let inicio = -1
    for (let col = 0; col <= n; col++) {
      const escuro = col < n && qr.isDark(linha, col)
      if (escuro && inicio < 0) inicio = col
      if (!escuro && inicio >= 0) {
        d += `M${inicio + QUIET} ${linha + QUIET}h${col - inicio}v1h-${col - inicio}z`
        inicio = -1
      }
    }
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${lado} ${lado}" `
    + `width="100%" height="100%" shape-rendering="crispEdges">`
    + `<rect width="${lado}" height="${lado}" fill="#fff"/>`
    + `<path d="${d}" fill="#000"/></svg>`

  return { svg, modulos: n, lado }
}

/* ─── SOMBRERO ────────────────────────────────────────────────────────── */

const SOMBRERO = `<svg viewBox="0 0 120 78" xmlns="http://www.w3.org/2000/svg">
  <ellipse cx="60" cy="52" rx="55" ry="22" fill="#F5C518" stroke="#1E1710" stroke-width="4"/>
  <path d="M60 6c11 0 19 20 21 38-7 4-13 5-21 5s-14-1-21-5C41 26 49 6 60 6z" fill="#F5C518" stroke="#1E1710" stroke-width="4"/>
  <path d="M39.5 38c6.5 3 13 4 20.5 4s14-1 20.5-4l1.2 7c-6.8 3-14 4.2-21.7 4.2S45.1 48 38.3 45z" fill="#C8102E"/>
</svg>`

/* ─── CONFIGURAÇÃO ────────────────────────────────────────────────────── */

function lerConfig() {
  const formato = el('f-formato').value
  let cols, rows
  if (formato === 'custom') {
    cols = Math.max(1, Math.min(8, Number(el('f-cols').value) || 3))
    rows = Math.max(1, Math.min(10, Number(el('f-rows').value) || 5))
  } else {
    ;[cols, rows] = formato.split('x').map(Number)
  }

  return {
    url: el('f-url').value.trim(),
    origem: el('f-origem').value,
    lote: el('f-lote').value.trim(),
    formato, cols, rows,
    qtd: Math.max(1, Math.min(600, Number(el('f-qtd').value) || 1)),
    ec: el('f-ec').value,
    fatorQr: Number(el('f-qr').value) || 0.55,
    corte: el('f-corte').checked,
  }
}

function salvarConfig(c) {
  try { localStorage.setItem(CHAVE_STORAGE, JSON.stringify(c)) } catch {}
}

function restaurarConfig() {
  let c
  try { c = JSON.parse(localStorage.getItem(CHAVE_STORAGE) || 'null') } catch { c = null }
  if (!c) return
  if (c.url)     el('f-url').value = c.url
  if (c.origem)  el('f-origem').value = c.origem
  if (c.lote)    el('f-lote').value = c.lote
  if (c.formato) el('f-formato').value = c.formato
  if (c.cols)    el('f-cols').value = c.cols
  if (c.rows)    el('f-rows').value = c.rows
  if (c.qtd)     el('f-qtd').value = c.qtd
  if (c.ec)      el('f-ec').value = c.ec
  if (c.fatorQr) el('f-qr').value = String(c.fatorQr)
  if (typeof c.corte === 'boolean') el('f-corte').checked = c.corte
}

/* Monta o endereço que vai dentro do QR. A roleta lê origem/lote/utm da
   querystring e grava nas sessões e nos resgates — é o que permite comparar
   canal e lote depois, sem nada específico de iFood no código dela. */
function montarUrl(c) {
  if (!c.url) return null
  let base
  try { base = new URL(c.url) } catch { return null }
  if (!/^https?:$/.test(base.protocol)) return null

  base.searchParams.set('origem', c.origem)
  if (c.lote) base.searchParams.set('lote', c.lote)
  return base.toString()
}

/* ─── RENDER ──────────────────────────────────────────────────────────── */

/* `font-size` em mm é a escala mestra da peça: todo o interior do adesivo é
   medido em `em`, então este número sozinho encolhe ou cresce a arte inteira
   sem quebrar proporção. 5,5% da altura foi o valor em que a copy ocupa bem
   o espaço sem encostar na borda no formato pequeno. */
// Endereço curto e digitável, sem protocolo nem querystring. É a saída de
// emergência de quem aponta a câmera e nada acontece — a câmera nativa de
// muito Android não detecta QR sozinha (precisa do Lens ou de ter a opção
// ligada), e sem isso essa pessoa some do funil na primeira etapa.
// Perde-se o `lote` de quem digita, mas lead sem lote vale mais que lead
// nenhum.
function enderecoDigitavel(url) {
  try {
    const u = new URL(url);
    return (u.host + u.pathname).replace(/\/$/, '');
  } catch { return ''; }
}

function adesivoHtml(c, svgQr, qrMm, celH, semQr = false, urlLimpa = '') {
  const base = (celH * 0.055).toFixed(2)

  // Sem endereço da roleta não existe QR pra gerar. Em vez de deixar a prévia
  // vazia — que foi lida como "a página não abre" —, mostra o adesivo com o
  // lugar do QR marcado. Assim dá pra escolher formato e conferir a arte antes
  // de ter o endereço, e fica óbvio o que falta.
  const areaQr = semQr
    ? `<div class="qr-vazio" style="width:${qrMm}mm;height:${qrMm}mm">QR<br>aqui</div>`
    : `<div style="width:${qrMm}mm;height:${qrMm}mm">${svgQr}</div>`

  return `
    <div class="adesivo${c.corte ? ' corte' : ''}${semQr ? ' sem-qr' : ''}" style="font-size:${base}mm">
      <div class="ad-faixa"></div>
      <div class="ad-topo">
        ${SOMBRERO}
        <span class="ad-marca">Clube do Chapelão</span>
      </div>
      <div class="ad-nome">
        <span class="ad-nome-linha"></span><span class="ad-nome-virgula">,</span>
      </div>
      <div class="ad-corpo">
        <div class="ad-texto">
          <div class="ad-frase">tem um presente seu esperando.</div>
          <div class="ad-cta">Gira e descobre.</div>
        </div>
        <div class="ad-qr">
          ${areaQr}
          <div class="ad-qr-legenda">Aponte a câmera</div>
        </div>
      </div>
      ${urlLimpa ? `<div class="ad-endereco">não abriu? entre em <b>${urlLimpa}</b></div>` : ''}
    </div>`
}

function render() {
  const c = lerConfig()
  salvarConfig(c)

  el('box-custom').style.display = c.formato === 'custom' ? 'grid' : 'none'

  const url = montarUrl(c)
  const celW = AREA_W / c.cols
  const celH = AREA_H / c.rows

  /* Tamanho do QR.
     Antes havia um teto fixo de 34mm que travava o QR justamente no formato
     grande — o adesivo crescia e o QR não. Agora o limite é a largura da
     coluna de texto ao lado (46% da largura do adesivo), que é o que de fato
     restringe, e o fator escolhido pelo usuário manda no resto.
     O módulo (o quadradinho) é o que decide se lê: QR maior = módulo maior. */
  // Dois tetos, os dois medidos e não chutados:
  //   altura — acima de ~0,60 da altura do adesivo o QR empurra a copy pra
  //            fora da peça (verificado: 0,68 transborda no formato 2x4);
  //   largura — 0,55 da largura é o que sobra ao lado da coluna de texto.
  // Quem quer módulo maior de verdade troca o FORMATO, não este fator: menos
  // adesivos por folha é o que realmente aumenta o quadradinho.
  // 0,55 e não 0,60 na altura: o rodapé com o endereço digitável passou a
  // ocupar uma faixa embaixo, então o QR tem menos espaço vertical.
  const qrMm = Math.round(
    Math.max(15, Math.min(celH * Math.min(c.fatorQr, 0.62), celW * 0.55)) * 10,
  ) / 10

  const avisos = []
  let medidas = ''
  let podeImprimir = false

  if (!url) {
    avisos.push(['erro', c.url
      ? 'Endereço inválido. Precisa começar com <b>https://</b>.'
      : 'Preencha o <b>endereço da roleta</b> aí em cima. Sem ele o QR não leva a lugar nenhum — e uma folha impressa assim é folha perdida.'])

    // Mostra a arte mesmo assim, em modo demonstração. Antes a prévia ficava
    // com altura zero e a página parecia não ter aberto.
    medidas = `
      <div class="linha"><span>Adesivo</span><b>${celW.toFixed(1)} × ${celH.toFixed(1)} mm</b></div>
      <div class="linha"><span>Por folha</span><b>${c.cols * c.rows}</b></div>
      <div class="linha" style="color:var(--text-3)">QR entra quando o endereço for preenchido.</div>`

    montarFolhas(c, null, qrMm, 1, celH, true)
  } else {
    const { svg, modulos, lado } = qrSvg(url, c.ec)
    const moduloMm = qrMm / lado
    const folhas = Math.ceil(c.qtd / (c.cols * c.rows))

    medidas = `
      <div class="linha"><span>Adesivo</span><b>${celW.toFixed(1)} × ${celH.toFixed(1)} mm</b></div>
      <div class="linha"><span>QR</span><b>${qrMm} mm · ${modulos}×${modulos} módulos</b></div>
      <div class="linha"><span>Cada módulo</span><b>${moduloMm.toFixed(2)} mm</b></div>
      <div class="linha"><span>Por folha</span><b>${c.cols * c.rows}</b></div>
      <div class="linha"><span>Folhas</span><b>${folhas}</b></div>
      <div class="ad-url-final">${url.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</div>`

    if (moduloMm < MODULO_CRITICO) {
      avisos.push(['erro', `Módulo de <b>${moduloMm.toFixed(2)} mm</b> — pequeno demais, vai falhar na leitura. Use menos adesivos por folha ou baixe a correção de erro.`])
    } else if (moduloMm < MODULO_RUIM) {
      avisos.push(['aviso', `Módulo de <b>${moduloMm.toFixed(2)} mm</b> — no limite. Teste num celular antigo antes de rodar o lote inteiro.`])
    } else {
      avisos.push(['ok', `Módulo de <b>${moduloMm.toFixed(2)} mm</b> — bom tamanho. Ainda assim, teste o QR impresso num celular antes do lote.`])
    }

    podeImprimir = moduloMm >= MODULO_CRITICO
    montarFolhas(c, svg, qrMm, folhas, celH, false, enderecoDigitavel(url))
  }

  el('medidas').innerHTML = medidas
  el('avisos').innerHTML = avisos
    .map(([t, m]) => `<div class="ad-alerta ${t}">${m}</div>`).join('')
  el('btn-imprimir').disabled = !podeImprimir

  // A classe no body é o que a regra de @media print usa pra trocar a folha
  // pelo aviso, caso alguém tente Ctrl+P sem endereço preenchido.
  document.body.classList.toggle('sem-endereco', !url)

  el('previa-titulo').textContent = url
    ? `Prévia · ${c.qtd} adesivo${c.qtd > 1 ? 's' : ''}`
    : 'Prévia — exemplo, o QR entra depois'
}

function montarFolhas(c, svg, qrMm, folhas, celH, semQr = false, urlLimpa = '') {
  const porFolha = c.cols * c.rows
  const html = adesivoHtml(c, svg, qrMm, celH, semQr, urlLimpa)
  const partes = []

  for (let f = 0; f < folhas; f++) {
    const nesta = semQr ? porFolha : Math.min(porFolha, c.qtd - f * porFolha)
    partes.push(
      `<div class="folha${semQr ? ' sem-qr' : ''}" style="grid-template-columns:repeat(${c.cols},1fr);`
      + `grid-auto-rows:${(AREA_H / c.rows).toFixed(2)}mm;`
      + `${f < folhas - 1 ? 'break-after:page;page-break-after:always;' : ''}">`
      + html.repeat(nesta)
      + '</div>',
    )
  }

  el('folha-escala').innerHTML = partes.join('')
  escalarPrevia()
}

/* A folha tem 210mm de largura (~794px). Na tela quase nunca cabe, então é
   reduzida por transform — que não altera o layout de impressão, só a
   visualização. Sem isso a prévia sairia cortada e ninguém conferiria nada. */
function escalarPrevia() {
  const caixa = el('folha-escala')
  const folhas = caixa.querySelectorAll('.folha')
  if (!folhas.length) return

  const larguraFolha = folhas[0].offsetWidth
  if (!larguraFolha) return

  const escala = Math.min(1, (caixa.clientWidth - 4) / larguraFolha)
  let alturaTotal = 0

  folhas.forEach((f) => {
    f.style.transform = `scale(${escala})`
    alturaTotal += f.offsetHeight * escala + 16
  })

  caixa.style.height = escala < 1 ? `${alturaTotal}px` : 'auto'
}

/* ─── INIT ────────────────────────────────────────────────────────────── */

function iniciar() {
  restaurarConfig()

  const campos = ['f-url', 'f-origem', 'f-lote', 'f-formato', 'f-cols',
    'f-rows', 'f-qtd', 'f-ec', 'f-qr', 'f-corte']
  campos.forEach((id) => {
    el(id).addEventListener('input', render)
    el(id).addEventListener('change', render)
  })

  window.addEventListener('resize', escalarPrevia)
  render()
}

document.addEventListener('DOMContentLoaded', iniciar)

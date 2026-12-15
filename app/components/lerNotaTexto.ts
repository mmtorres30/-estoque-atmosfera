// Interpreta o texto de uma nota fiscal (DANFE) lido por OCR e devolve os dados no mesmo formato da leitura paga.
export type NotaLida = {
  empresa: { nome: string; documento: string }
  nf_numero: string
  data: string
  _texto?: string
  itens: { codigo: string; descricao: string; quantidade: number; unidade: string; valor_unitario: number; valor_total: number }[]
}

const num = (s: string) => parseFloat(s.replace(/\./g, '').replace(',', '.')) || 0
const UN = 'UN|UND|UNID|CX|FD|LT|GF|GRF|PC|PCT|KG|CJ|BR'

export function interpretarNota(texto: string): NotaLida {
  const linhas = texto.split(/\r?\n/).map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean)
  const todo = linhas.join('\n')

  const cnpj = /\b(\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2})\b/.exec(todo)
  const documento = cnpj ? cnpj[1].replace(/\D/g, '') : ''

  let nome = ''
  for (const l of linhas.slice(0, 15)) {
    if (/(LTDA|S\/?A\b|EIRELI|ME\b|EPP|COM[ÉE]RCIO|DISTRIBUIDORA|BEBIDAS)/i.test(l) && l.length > 5 && !/DESTINAT/i.test(l)) { nome = l.replace(/[^\p{L}\p{N} .&-]/gu, '').trim(); break }
  }

  let nf = ''
  const nfRx = [/N[F-]*[-\s]?E?\s*(?:N[º°o.]*|NUMERO|NÚMERO)\s*[:.]?\s*0*(\d{1,3}(?:\.\d{3})+|\d{3,9})/i, /\bN[º°o]\.?\s*[:.]?\s*0*(\d{1,3}(?:\.\d{3})+|\d{3,9})/i]
  for (const rx of nfRx) { const m = rx.exec(todo); if (m) { nf = m[1].replace(/\./g, '').replace(/^0+/, ''); break } }

  let data = ''
  const dm = /EMISS[ÃA]O[^\d]{0,20}(\d{2})\/(\d{2})\/(\d{4})/i.exec(todo) || /\b(\d{2})\/(\d{2})\/(20\d{2})\b/.exec(todo)
  if (dm) data = `${dm[3]}-${dm[2]}-${dm[1]}`

  const itens: NotaLida['itens'] = []
  const rx = new RegExp(`\\s(${UN})\\s+(\\d[\\d.]*,\\d+)\\s+(\\d[\\d.]*,\\d+)\\s+(\\d[\\d.]*,\\d+)`, 'i')
  for (const l of linhas) {
    const m = rx.exec(l)
    if (!m) continue
    let antes = l.slice(0, m.index).split(' ')
    while (antes.length > 1 && /^\d{3,8}$/.test(antes[antes.length - 1])) antes.pop()
    let codigo = ''
    if (antes.length > 1 && /^[A-Z0-9-]{3,}$/i.test(antes[0]) && /\d/.test(antes[0])) codigo = antes.shift() as string
    const descricao = antes.join(' ').trim()
    if (!descricao) continue
    itens.push({ codigo, descricao, quantidade: num(m[2]), unidade: m[1].toUpperCase(), valor_unitario: num(m[3]), valor_total: num(m[4]) })
  }
  return { empresa: { nome, documento }, nf_numero: nf, data, itens }
}

// Roda o OCR gratuito dentro do próprio navegador (a primeira vez baixa o idioma português).
export async function lerNotaLocal(imagem: string): Promise<NotaLida> {
  const { createWorker } = await import('tesseract.js')
  const worker = await createWorker('por')
  try {
    const { data } = await worker.recognize(imagem)
    const nota = interpretarNota(data.text || '')
    nota._texto = data.text || ''
    return nota
  } finally {
    await worker.terminate()
  }
}

// ---- Código de barras da nota (chave de acesso de 44 números) ----
export type ChaveNfe = { chave: string; cnpj: string; numero: string; serie: string; ano: number; mes: string; uf: string }

export function chaveNfe(code: string): ChaveNfe | null {
  const d = (code || '').replace(/\D/g, '')
  if (d.length !== 44) return null
  let soma = 0, peso = 2
  for (let i = 42; i >= 0; i--) { soma += parseInt(d[i], 10) * peso; peso = peso === 9 ? 2 : peso + 1 }
  const resto = soma % 11
  const dv = resto < 2 ? 0 : 11 - resto
  if (dv !== parseInt(d[43], 10)) return null
  return { chave: d, uf: d.slice(0, 2), ano: 2000 + parseInt(d.slice(2, 4), 10), mes: d.slice(4, 6), cnpj: d.slice(6, 20), serie: d.slice(22, 25), numero: String(parseInt(d.slice(25, 34), 10)) }
}

// Procura o código de barras da nota (DANFE) dentro da foto.
export async function acharChaveNaImagem(imagem: string): Promise<ChaveNfe | null> {
  try {
    const { BrowserMultiFormatReader } = await import('@zxing/browser')
    const { BarcodeFormat, DecodeHintType } = await import('@zxing/library')
    const hints = new Map<any, any>()
    hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.CODE_128])
    hints.set(DecodeHintType.TRY_HARDER, true)
    const r = await new BrowserMultiFormatReader(hints).decodeFromImageUrl(imagem)
    return chaveNfe(r.getText())
  } catch { return null }
}

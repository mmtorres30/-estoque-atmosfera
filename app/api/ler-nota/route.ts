import { NextRequest, NextResponse } from 'next/server'

export const maxDuration = 60

const PROMPT = `Você está lendo a foto de uma nota fiscal (DANFE, cupom ou pedido) de um fornecedor brasileiro de bebidas e insumos.
Extraia os dados e responda SOMENTE com um JSON válido, sem texto antes ou depois, neste formato:
{
  "empresa": { "nome": "razão social ou nome fantasia do EMITENTE (fornecedor)", "documento": "CNPJ do emitente, só números" },
  "nf_numero": "número da nota, sem zeros à esquerda",
  "data": "data de emissão em AAAA-MM-DD",
  "itens": [
    { "codigo": "código do produto se existir", "descricao": "descrição do produto", "quantidade": 0, "unidade": "UN, CX, FD, LT, GF, etc", "valor_unitario": 0, "valor_total": 0 }
  ]
}
Regras: use ponto decimal nos números (ex: 12.5). Se um campo não estiver legível, use null (ou "" para texto). Não invente itens. Não inclua totais da nota, frete ou impostos como itens.`

export async function POST(req: NextRequest) {
  const key = process.env.ANTHROPIC_API_KEY
  if (!key) {
    return NextResponse.json({ error: 'Leitura de nota ainda não configurada (falta a chave ANTHROPIC_API_KEY no Vercel).' }, { status: 503 })
  }
  const { imagem } = await req.json()
  const m = /^data:([\w/+.-]+);base64,(.+)$/.exec(imagem || '')
  if (!m) return NextResponse.json({ error: 'Imagem inválida' }, { status: 400 })
  const [, mediaType, data] = m
  const bloco = mediaType === 'application/pdf'
    ? { type: 'document', source: { type: 'base64', media_type: mediaType, data } }
    : { type: 'image', source: { type: 'base64', media_type: mediaType, data } }

  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({
      model: 'claude-sonnet-5-5',
      max_tokens: 4000,
      messages: [{ role: 'user', content: [bloco, { type: 'text', text: PROMPT }] }],
    }),
  })
  const j = await r.json()
  if (!r.ok) {
    return NextResponse.json({ error: 'Não foi possível ler a nota: ' + (j?.error?.message || r.status) }, { status: 502 })
  }
  const texto: string = (j.content || []).map((c: any) => c.text || '').join('')
  const ini = texto.indexOf('{'), fim = texto.lastIndexOf('}')
  try {
    const nota = JSON.parse(texto.slice(ini, fim + 1))
    return NextResponse.json(nota)
  } catch {
    return NextResponse.json({ error: 'A foto não ficou legível. Tente de novo com mais luz e a nota inteira no enquadramento.' }, { status: 422 })
  }
}

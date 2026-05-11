import { downloadMediaMessage } from '@whiskeysockets/baileys'
import Groq from 'groq-sdk'

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY })

const VISION_MODEL = 'meta-llama/llama-4-scout-17b-16e-instruct'
const AUDIO_MODEL  = 'whisper-large-v3-turbo'
const URL_REGEX    = /https?:\/\/[^\s]+/gi

async function downloadBuffer(msg, sock) {
  return downloadMediaMessage(
    msg, 'buffer', {},
    { reuploadRequest: sock.updateMediaMessage }
  )
}

function extractQuotedContext(m) {
  const q = m.extendedTextMessage?.contextInfo?.quotedMessage
  if (!q) return ''

  const text = q.conversation ||
               q.extendedTextMessage?.text ||
               q.imageMessage?.caption ||
               q.videoMessage?.caption

  if (text)              return `[em resposta a: "${text}"] `
  if (q.imageMessage)    return '[em resposta a uma imagem] '
  if (q.audioMessage || q.pttMessage) return '[em resposta a um audio] '
  if (q.videoMessage)    return '[em resposta a um video] '
  return ''
}

function stripHtml(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

async function fetchSite(url) {
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; bot)' },
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) return null
    const contentType = res.headers.get('content-type') || ''
    if (!contentType.includes('text/html') && !contentType.includes('text/plain')) return null
    const html = await res.text()
    const text = stripHtml(html)
    // Limita a 2500 chars para nao explodir o contexto da IA
    return text.slice(0, 2500)
  } catch {
    return null
  }
}

async function resolveUrls(text, matchedUrl) {
  // Prioriza a URL detectada pelo WhatsApp, depois busca no texto
  const urls = matchedUrl
    ? [matchedUrl, ...(text.match(URL_REGEX) || [])]
    : (text.match(URL_REGEX) || [])

  const unique = [...new Set(urls)].slice(0, 2) // max 2 sites por mensagem

  const results = []
  for (const url of unique) {
    const content = await fetchSite(url)
    if (content) results.push(`[site ${url}: ${content}]`)
  }

  return results.join('\n')
}

export async function getMessageContent(msg, sock) {
  const m = msg.message
  if (!m) return null

  const quoted = extractQuotedContext(m)

  // Imagem
  if (m.imageMessage) {
    const caption = m.imageMessage.caption || ''
    try {
      const buf  = await downloadBuffer(msg, sock)
      const b64  = buf.toString('base64')
      const mime = m.imageMessage.mimetype || 'image/jpeg'
      const resp = await groq.chat.completions.create({
        model: VISION_MODEL,
        messages: [{
          role: 'user',
          content: [
            { type: 'text', text: 'Descreva o que esta nessa imagem de forma objetiva e curta.' },
            { type: 'image_url', image_url: { url: `data:${mime};base64,${b64}` } },
          ],
        }],
        max_tokens: 200,
      })
      const desc = resp.choices[0].message.content.trim()
      return quoted + (caption ? `${caption} [imagem: ${desc}]` : `[imagem: ${desc}]`)
    } catch {
      return quoted + (caption || '[imagem]')
    }
  }

  // Audio / mensagem de voz
  if (m.audioMessage || m.pttMessage) {
    try {
      const buf  = await downloadBuffer(msg, sock)
      const blob = new Blob([buf], { type: 'audio/ogg; codecs=opus' })
      const file = new File([blob], 'audio.ogg', { type: 'audio/ogg; codecs=opus' })
      const result = await groq.audio.transcriptions.create({
        file,
        model: AUDIO_MODEL,
        language: 'pt',
        response_format: 'text',
      })
      return quoted + `[audio: "${result}"]`
    } catch {
      return quoted + '[audio]'
    }
  }

  // Video
  if (m.videoMessage) {
    const caption = m.videoMessage.caption || ''
    return quoted + (caption ? `[video: "${caption}"]` : '[video]')
  }

  // Texto — detecta URLs
  const text = m.conversation || m.extendedTextMessage?.text || ''
  if (!text) return null

  const matchedUrl = m.extendedTextMessage?.matchedText || null
  const hasUrl = matchedUrl || URL_REGEX.test(text)
  URL_REGEX.lastIndex = 0

  if (hasUrl) {
    const siteContent = await resolveUrls(text, matchedUrl)
    if (siteContent) return quoted + text + '\n' + siteContent
  }

  return quoted + text
}

import makeWASocket, {
  DisconnectReason,
  useMultiFileAuthState,
  fetchLatestBaileysVersion,
} from '@whiskeysockets/baileys'
import { Boom } from '@hapi/boom'
import qrcode from 'qrcode-terminal'
import pino from 'pino'
import { rmSync, existsSync, readFileSync, watch } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { generateReply } from './ai.js'
import { setContactName } from './conversation.js'
import { getMessageContent } from './media.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ENV_FILE = join(__dirname, '..', '.env')

const logger = pino({ level: 'silent' })

const NOISE = ['Bad MAC', 'Failed to decrypt', 'Closing open session', 'Session error', 'SessionEntry', '_chains', 'registrationId', 'currentRatchet', 'indexInfo']
const _error = console.error
const _log = console.log
console.error = (...a) => { if (!NOISE.some(n => String(a[0]).includes(n))) _error(...a) }
console.log   = (...a) => { if (!NOISE.some(n => String(a[0]).includes(n))) _log(...a) }

let botName = 'Eu'

let allowedPhones = []

function loadAllowedNumbers() {
  try {
    const content = readFileSync(ENV_FILE, 'utf8')
    const match = content.match(/^ALLOWED_NUMBERS=(.+)$/m)
    if (match) {
      allowedPhones = match[1].split(',').map(n => n.trim().replace(/\D/g, '')).filter(Boolean)
      _log(`[allowed] ${allowedPhones.length} numero(s): ${allowedPhones.join(', ')}`)
    } else {
      allowedPhones = []
      _log('[allowed] ALLOWED_NUMBERS nao encontrado no .env')
    }
  } catch {
    allowedPhones = []
  }
}

loadAllowedNumbers()

let reloadTimeout = null
watch(ENV_FILE, () => {
  clearTimeout(reloadTimeout)
  reloadTimeout = setTimeout(loadAllowedNumbers, 200)
})

// lid@lid -> numero | @s.whatsapp.net -> numero
const lidMap = new Map()

// Mensagens recebidas antes do sync de contatos terminar
const pendingQueue = []
let contactsSynced = false

function formatPhone(phone) {
  if (phone.startsWith('55') && phone.length === 13)
    return `+55 (${phone.slice(2, 4)}) ${phone.slice(4, 9)}-${phone.slice(9)}`
  if (phone.startsWith('55') && phone.length === 12)
    return `+55 (${phone.slice(2, 4)}) ${phone.slice(4, 8)}-${phone.slice(8)}`
  return `+${phone}`
}

// Numeros BR podem ter 8 ou 9 digitos apos DDD
function brVariants(phone) {
  const variants = new Set([phone])
  if (phone.startsWith('55') && phone.length === 13)
    variants.add(phone.slice(0, 4) + phone.slice(5))
  if (phone.startsWith('55') && phone.length === 12)
    variants.add(phone.slice(0, 4) + '9' + phone.slice(4))
  return variants
}

function registerContact(lid, id) {
  if (!lid || !id) return
  const lidJid = lid.includes('@') ? lid : `${lid}@lid`
  lidMap.set(lidJid, id)
}

function resolvePhone(jid) {
  if (!jid) return null
  if (jid.endsWith('@lid') && lidMap.has(jid))
    return lidMap.get(jid).split('@')[0]
  return jid.split('@')[0]
}

function isAllowed(jid) {
  if (allowedPhones.length === 0) return true
  const phone = resolvePhone(jid)
  const phoneVariants = brVariants(phone)
  return allowedPhones.some(allowed => {
    const allowedVariants = brVariants(allowed)
    return [...phoneVariants].some(v => allowedVariants.has(v))
  })
}

function typingDelay(text) {
  const ms = Math.min(Math.max(text.length * 35, 800), 4500)
  return new Promise(res => setTimeout(res, ms))
}

export async function startBot() {
  const { state, saveCreds } = await useMultiFileAuthState('auth_info')
  const { version } = await fetchLatestBaileysVersion()

  const sock = makeWASocket({
    version,
    auth: state,
    logger,
    printQRInTerminal: false,
    browser: ['Chrome (Linux)', '', ''],
    getMessage: async () => ({ conversation: '' }),
  })

  sock.ev.on('creds.update', saveCreds)

  sock.ev.on('contacts.upsert', async contacts => {
    for (const c of contacts) registerContact(c.lid, c.id)

    // Processa mensagens que chegaram antes do sync terminar
    if (!contactsSynced && pendingQueue.length > 0) {
      contactsSynced = true
      for (const fn of pendingQueue) await fn()
      pendingQueue.length = 0
    }
  })

  sock.ev.on('contacts.update', contacts => {
    for (const c of contacts) registerContact(c.lid, c.id)
  })

  sock.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
    if (qr) {
      _log('\nEscaneie o QR Code abaixo com seu WhatsApp:\n')
      qrcode.generate(qr, { small: true })
    }

    if (connection === 'open') {
      botName = sock.user?.name || sock.user?.verifiedName || 'Eu'
      const botPhone = sock.user?.id?.split(':')[0] || sock.user?.id?.split('@')[0] || ''
      _log(`\nConectado como: ${botName}${botPhone ? ` (${botPhone})` : ''}`)

      // Tenta resolver o JID atual de cada numero permitido
      for (const phone of allowedPhones) {
        try {
          const [result] = await sock.onWhatsApp(phone)
          if (result?.exists && result.jid) {
            lidMap.set(result.jid, `${phone}@s.whatsapp.net`)
            _log(`Numero ${phone} → ${result.jid}`)
          }
        } catch (_) {}
      }

      // Aguarda 3s para contacts.upsert sincronizar antes de liberar mensagens pendentes
      setTimeout(() => {
        if (!contactsSynced) {
          contactsSynced = true
          pendingQueue.forEach(fn => fn())
          pendingQueue.length = 0
        }
      }, 3000)

      _log('Aguardando mensagens...\n')
    }

    if (connection === 'close') {
      const code = new Boom(lastDisconnect?.error)?.output?.statusCode

      if (code === DisconnectReason.loggedOut) {
        _log('Sessao encerrada. Apagando login e gerando novo QR Code...')
        if (existsSync('auth_info')) {
          rmSync('auth_info', { recursive: true, force: true })
        }
        contactsSynced = false
        pendingQueue.length = 0
        startBot()
      } else {
        _log(`Conexao encerrada (${code}). Reconectando...`)
        startBot()
      }
    }
  })

  async function processMessage(msg) {
    const userId = msg.key.remoteJid

    if (!isAllowed(userId)) {
      const phone = resolvePhone(userId)
      _log(`[bloqueado] ${msg.pushName || userId} | ${formatPhone(phone)} | ALLOWED_NUMBERS: ${phone}`)
      return
    }

    const contactName = msg.pushName || 'Desconhecido'
    setContactName(userId, contactName)

    const text = await getMessageContent(msg, sock)
    if (!text?.trim()) return

    const time = new Date().toLocaleTimeString('pt-BR')
    _log(`[${time}] ${contactName}: ${text}`)

    try {
      await sock.sendPresenceUpdate('composing', userId)
      const reply = await generateReply(userId, text, botName)
      await typingDelay(reply)
      await sock.sendPresenceUpdate('paused', userId)
      await sock.sendMessage(userId, { text: reply })
      _log(`[${time}] ${botName} → ${reply}\n`)
    } catch (err) {
      _error(`Erro ao responder ${contactName}:`, err.message)
    }
  }

  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify') return

    for (const msg of messages) {
      if (msg.key.fromMe) continue
      if (msg.key.remoteJid?.endsWith('@g.us')) continue
      if (msg.key.remoteJid === 'status@broadcast') continue

      const userId = msg.key.remoteJid

      // Se for @lid ainda nao resolvido e contacts nao sincronizou, enfileira
      if (userId.endsWith('@lid') && !lidMap.has(userId) && !contactsSynced) {
        pendingQueue.push(() => processMessage(msg))
        continue
      }

      await processMessage(msg)
    }
  })
}

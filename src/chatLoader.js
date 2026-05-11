import { readFileSync, readdirSync, existsSync } from 'fs'
import { join, basename } from 'path'
import { preloadStyle, setContactName } from './conversation.js'

// Formato exportado pelo WhatsApp:
// [07/05/2025, 14:32:15] Nome: mensagem
// [07/05/2025 14:32] Nome: mensagem
const LINE_REGEX = /^\[[\d\/,\s:]+\]\s([^:]+):\s(.+)$/

function parseChat(filePath) {
  const raw = readFileSync(filePath, 'utf-8')
  const lines = raw.split('\n')

  const senders = {}

  for (const line of lines) {
    const match = LINE_REGEX.exec(line.trim())
    if (!match) continue
    const sender = match[1].trim()
    const text = match[2].trim()
    if (!text || text === '<Midia omitida>' || text === '<Media omitted>') continue
    if (!senders[sender]) senders[sender] = []
    senders[sender].push(text)
  }

  const names = Object.keys(senders)
  if (names.length === 0) return null

  // Pega quem tem mais mensagens — normalmente o contato
  const contactName = names.reduce((a, b) => senders[a].length >= senders[b].length ? a : b)

  return { contactName, messages: senders[contactName] }
}

export function loadAllChats(chatsDir) {
  if (!existsSync(chatsDir)) return

  const files = readdirSync(chatsDir).filter(f => f.endsWith('.txt'))

  for (const file of files) {
    const number = basename(file, '.txt').replace(/\D/g, '')
    const userId = `${number}@s.whatsapp.net`
    const filePath = join(chatsDir, file)

    const result = parseChat(filePath, null)
    if (!result || result.messages.length === 0) continue

    setContactName(userId, result.contactName)
    preloadStyle(userId, result.messages)

    console.log(`Chat carregado: ${result.contactName} (${result.messages.length} mensagens de estilo)`)
  }
}

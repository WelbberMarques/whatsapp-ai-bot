import 'dotenv/config'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { existsSync } from 'fs'
import { startBot } from './src/bot.js'
import { loadAllChats } from './src/chatLoader.js'

const __dirname = dirname(fileURLToPath(import.meta.url))

if (!process.env.GROQ_API_KEY) {
  console.error('GROQ_API_KEY nao definida. Copie .env.example para .env e adicione sua chave.')
  process.exit(1)
}

loadAllChats(join(__dirname, 'chats'))

const temSessao = existsSync(join(__dirname, 'auth_info', 'creds.json'))
if (temSessao) {
  console.log('Sessao encontrada — conectando sem QR Code...')
} else {
  console.log('Nenhuma sessao salva — aguarde o QR Code para escanear.')
}

startBot().catch(console.error)

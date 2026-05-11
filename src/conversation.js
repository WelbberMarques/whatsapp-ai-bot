const sessions = new Map()

const HISTORY_LIMIT = parseInt(process.env.HISTORY_LIMIT || '500')
const STYLE_SAMPLES = 50

function getSession(userId) {
  if (!sessions.has(userId)) {
    sessions.set(userId, {
      name: null,           // nome do contato (pushName do WhatsApp)
      history: [],          // histórico full de conversa
      userMessages: [],     // apenas mensagens do usuário (para análise de estilo)
    })
  }
  return sessions.get(userId)
}

export function setContactName(userId, name) {
  getSession(userId).name = name
}

export function getContactName(userId) {
  return getSession(userId).name
}

export function addMessage(userId, role, content) {
  const session = getSession(userId)

  session.history.push({ role, content })
  if (session.history.length > HISTORY_LIMIT) {
    session.history.splice(0, session.history.length - HISTORY_LIMIT)
  }

  if (role === 'user') {
    session.userMessages.push(content)
    if (session.userMessages.length > STYLE_SAMPLES) {
      session.userMessages.shift()
    }
  }
}

export function getHistory(userId) {
  return getSession(userId).history
}

// Retorna as mensagens do usuário para análise de estilo
export function getStyleSamples(userId) {
  return getSession(userId).userMessages
}

// Carrega mensagens de um chat exportado como base de estilo
export function preloadStyle(userId, messages) {
  const session = getSession(userId)
  for (const msg of messages) {
    session.userMessages.push(msg)
    if (session.userMessages.length > STYLE_SAMPLES) {
      session.userMessages.shift()
    }
  }
}

export function clearHistory(userId) {
  sessions.delete(userId)
}

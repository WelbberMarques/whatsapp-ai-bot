import Groq from 'groq-sdk'
import { buildSystemPrompt } from './persona.js'
import { addMessage, getHistory, getContactName, getStyleSamples } from './conversation.js'

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY })
const MODEL = process.env.AI_MODEL || 'llama-3.3-70b-versatile'

export async function generateReply(userId, userMessage, botName) {
  addMessage(userId, 'user', userMessage)

  const contactName = getContactName(userId) || 'você'
  const styleSamples = getStyleSamples(userId)

  const messages = [
    { role: 'system', content: buildSystemPrompt(botName, contactName, styleSamples) },
    ...getHistory(userId),
  ]

  const response = await groq.chat.completions.create({
    model: MODEL,
    messages,
    temperature: 1.0,
    max_tokens: 180,
    top_p: 0.95,
    frequency_penalty: 0.7,
    presence_penalty: 0.4,
  })

  const raw = response.choices[0].message.content.trim()

  const reply = raw
    .replace(/[\p{Emoji_Presentation}\p{Extended_Pictographic}]/gu, '')
    // Remove palavras duplicadas consecutivas (ex: "cara cara", "que que")
    .replace(/\b(\w+)\s+\1\b/gi, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim()

  addMessage(userId, 'assistant', reply)

  return reply
}

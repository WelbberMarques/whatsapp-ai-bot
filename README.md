# whatsapp-bot

![platform](https://img.shields.io/badge/platform-Windows%2010%2F11-blue)
![node](https://img.shields.io/badge/Node.js-18%2B-blue)
![license](https://img.shields.io/badge/license-MIT-brightgreen)
![version](https://img.shields.io/badge/version-2.0-red)
![author](https://img.shields.io/badge/author-Welbber%20Marques-orange)

Responde mensagens no WhatsApp aprendendo o estilo de escrita de cada contato. Suporta texto, imagens, audio, video e links.

---

## O que faz

- Aprende como cada contato escreve e replica o estilo nas respostas
- Le e interpreta imagens, audios, mensagens de voz, videos e links
- Entende mensagens citadas (reply)
- So responde para numeros que voce autorizar
- Reconecta sozinho e gera novo QR Code se for deslogado

---

## Antes de comecar

Voce vai precisar de:

1. **Node.js 18 ou superior** — [nodejs.org](https://nodejs.org)
2. **Git** — [git-scm.com](https://git-scm.com)
3. **Chave da API Groq** (gratuita) — acesse [console.groq.com](https://console.groq.com), crie uma conta e gere uma chave em *API Keys*

---

## Instalacao

### 1. Clone o repositorio

```bash
git clone https://github.com/welbbermarques/whatsapp-bot.git
cd whatsapp-bot
```

### 2. Instale as dependencias

```bash
npm install
```

### 3. Configure o arquivo .env

Copie o arquivo de exemplo:

```bash
cp .env.example .env
```

Abra o `.env` e preencha:

```env
GROQ_API_KEY=sua_chave_aqui        # chave obtida no console.groq.com
ALLOWED_NUMBERS=5511999999999      # numero(s) que podem usar, separados por virgula
AI_MODEL=llama-3.3-70b-versatile   # modelo usado (pode deixar como esta)
HISTORY_LIMIT=500                  # quantidade de mensagens mantidas por conversa
```

> Para liberar mais de um numero: `ALLOWED_NUMBERS=5511999999999,5521988887777`

---

## Como usar

### Iniciando

```bash
npm start
```

Na **primeira execucao** aparece um QR Code no terminal. Escaneie com o WhatsApp:

**Configuracoes > Aparelhos conectados > Conectar um aparelho**

Apos escanear, a sessao fica salva. Nas proximas vezes que iniciar, o QR Code nao aparece mais.

### Modo desenvolvimento (reinicia automaticamente ao salvar arquivos)

```bash
npm run dev
```

---

## Adicionando numeros em tempo real

Voce pode editar `ALLOWED_NUMBERS` no `.env` enquanto o programa esta rodando — ele recarrega automaticamente sem precisar reiniciar.

---

## Responder para todo mundo

Por padrao o bot so responde os numeros listados em `ALLOWED_NUMBERS`. Para responder qualquer pessoa que mandar mensagem:

**1. Deixe `ALLOWED_NUMBERS` vazio no `.env`:**

```env
ALLOWED_NUMBERS=
```

**2. Em `src/bot.js`, na funcao `isAllowed`, troque `false` por `true`:**

```js
// antes
if (allowedPhones.length === 0) return false

// depois
if (allowedPhones.length === 0) return true
```

Pronto. Com a lista vazia e essa linha alterada, o bot responde todo mundo. Para restringir de volta, basta adicionar os numeros no `.env`.

---

## Numero bloqueado

Se aparecer no terminal:

```
[bloqueado] Nome | +55 (11) 99999-0000 | ALLOWED_NUMBERS: 5511999990000
```

Significa que aquele numero tentou enviar mensagem mas nao esta na lista. Copie o valor apos `ALLOWED_NUMBERS:` e adicione ao `.env`.

> O WhatsApp usa IDs internos em alguns casos, entao o numero exibido pode ser diferente do numero real formatado — use sempre o valor que aparece apos `ALLOWED_NUMBERS:`.

---

## Estrutura do projeto

```
whatsapp-bot/
├── src/
│   ├── bot.js          # conexao com WhatsApp e logica de mensagens
│   ├── ai.js           # integracao com a API de linguagem
│   ├── persona.js      # instrucoes de comportamento e estilo
│   ├── conversation.js # historico e estilo por contato
│   ├── chatLoader.js   # carrega conversas salvas para aprender o estilo
│   └── media.js        # leitura de imagens, audios e videos
├── chats/              # coloque aqui arquivos .txt de conversas exportadas
├── auth_info/          # sessao do WhatsApp (gerado automaticamente)
├── .env                # suas configuracoes (nao vai para o GitHub)
├── .env.example        # modelo de configuracao
└── index.js            # ponto de entrada
```

---

## Autor

Welbber Marques

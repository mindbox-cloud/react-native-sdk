export const clientGateConfiguration = {
  clickUrl: '',
  token: '',
}

const MAX_ATTEMPTS = 3
const RETRY_DELAY_MS = 2000
const REQUEST_TIMEOUT_MS = 10000
const RETRYABLE_STATUSES = [408, 429]

const handledMessageIds = new Set<string>()

const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

export const readClientGateMessageId = (data?: { [key: string]: unknown }): string | undefined => {
  const messageId = data?.messageId
  return typeof messageId === 'string' && messageId.length > 0 ? messageId : undefined
}

const postClick = async (clickUrl: string, token: string, body: string): Promise<Response> => {
  const abortController = new AbortController()
  const timeout = setTimeout(() => abortController.abort(), REQUEST_TIMEOUT_MS)
  try {
    return await fetch(clickUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body,
      signal: abortController.signal,
    })
  } finally {
    clearTimeout(timeout)
  }
}

const postClickWithRetries = async (clickUrl: string, token: string, body: string): Promise<boolean> => {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const response = await postClick(clickUrl, token, body)
      if (response.ok) {
        console.log(`Click sent to client gate, response ${response.status}: ${body}`)
        return true
      }
      if (response.status < 500 && !RETRYABLE_STATUSES.includes(response.status)) {
        console.error(`Client gate rejected the click with ${response.status}: ${body}`)
        return false
      }
      console.warn(`Client gate answered ${response.status}, attempt ${attempt}/${MAX_ATTEMPTS}: ${body}`)
    } catch (error) {
      console.warn(`Click to client gate failed, attempt ${attempt}/${MAX_ATTEMPTS}: ${body}`, error)
    }
    if (attempt < MAX_ATTEMPTS) {
      await delay(RETRY_DELAY_MS * attempt)
    }
  }
  console.error(`Click is lost after ${MAX_ATTEMPTS} attempts: ${body}`)
  return false
}

export const sendClickToClientGate = async (
  messageId: string,
  occurredAtUtc: string = new Date().toISOString()
): Promise<void> => {
  if (handledMessageIds.has(messageId)) {
    return
  }
  const { clickUrl, token } = clientGateConfiguration
  if (!clickUrl || !token) {
    console.warn(`clientGateConfiguration is empty, click is not sent: ${messageId}`)
    return
  }

  handledMessageIds.add(messageId)
  const isSent = await postClickWithRetries(clickUrl, token, JSON.stringify({ messageId, occurredAtUtc }))
  if (!isSent) {
    handledMessageIds.delete(messageId)
  }
}

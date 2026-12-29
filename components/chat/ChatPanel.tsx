'use client'

import {
  FormEvent,
  useEffect,
  useRef,
  useState,
} from 'react'
import { Loader2, Send } from 'lucide-react'
import type ReactMarkdown from 'react-markdown'

import { enrichMarkdownLinks } from '@/lib/chat/markdown-links'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { CHAT_SCOPES } from '@/lib/chatbot/scopes'
import type { ChatApiResponse, ChatScope, Citation } from '@/lib/chatbot/types'

type ChatRole = 'user' | 'assistant'
type DisplayCitation = Citation & { url?: string }

type Message = {
  id: string
  role: ChatRole
  content: string
  citations?: DisplayCitation[]
}

const createId = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

const citationLabels: Record<Citation['type'], string> = {
  doc: 'Doc',
  bigquery: 'BigQuery',
  supabase: 'Supabase',
  web: 'Web',
  model: 'Model',
}

type ChatPanelProps = {
  scope: ChatScope
  welcomeMessage: string
  title: string
  subtitle: string
  placeholder?: string
  variant: 'inline' | 'floating'
  /** When false, omit the title block (e.g. floating widget supplies its own header). */
  showHeader?: boolean
  /** Called when the user sends a message or clicks a starter prompt (expand compact → expanded). */
  onExpand?: () => void
}

function ChatParagraph({ children }: { children?: React.ReactNode }) {
  return <p className="mb-2 last:mb-0 leading-relaxed">{children}</p>
}

const markdownComponents = {
  p: ChatParagraph,
  ul: ({ children }: { children?: React.ReactNode }) => (
    <ul className="mb-2 list-disc pl-4">{children}</ul>
  ),
  ol: ({ children }: { children?: React.ReactNode }) => (
    <ol className="mb-2 list-decimal pl-4">{children}</ol>
  ),
  li: ({ children }: { children?: React.ReactNode }) => (
    <li className="mb-1">{children}</li>
  ),
  strong: ({ children }: { children?: React.ReactNode }) => (
    <strong className="font-bold text-foreground">{children}</strong>
  ),
  a: ({ href, children }: { href?: string; children?: React.ReactNode }) => (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="font-medium text-primary underline underline-offset-2 hover:text-primary/80"
    >
      {children}
    </a>
  ),
  code: ({ children }: { children?: React.ReactNode }) => (
    <code className="rounded bg-muted-foreground/20 px-1 py-0.5 font-mono text-xs">
      {children}
    </code>
  ),
  pre: ({ children }: { children?: React.ReactNode }) => (
    <pre tabIndex={0} className="my-2 overflow-x-auto rounded bg-muted-foreground/10 p-2 font-mono text-xs">
      {children}
    </pre>
  ),
}

export function ChatPanel({
  scope,
  welcomeMessage,
  title,
  subtitle,
  placeholder,
  variant,
  showHeader = true,
  onExpand,
}: ChatPanelProps) {
  const starterPrompts = CHAT_SCOPES[scope].starterPrompts
  const [Markdown, setMarkdown] = useState<typeof ReactMarkdown | null>(null)
  const [messages, setMessages] = useState<Message[]>(() => [
    {
      id: createId(),
      role: 'assistant',
      content: welcomeMessage,
    },
  ])
  const [input, setInput] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const messageListRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const hasConversation = messages.length > 1

  const scrollAreaClasses =
    variant === 'floating'
      ? 'min-h-0 flex-1 overflow-y-auto'
      : 'max-h-[440px] overflow-y-auto'

  useEffect(() => {
    const list = messageListRef.current
    if (hasConversation && list) list.scrollTop = list.scrollHeight
  }, [hasConversation, messages, isLoading, Markdown])

  const submitMessage = async (rawMessage: string) => {
    const message = rawMessage.trim()
    if (!message || isLoading) return

    onExpand?.()
    inputRef.current?.focus()

    const userMessage: Message = {
      id: createId(),
      role: 'user',
      content: message,
    }

    const nextMessages = [...messages, userMessage]
    setMessages(nextMessages)
    setInput('')
    setError(null)
    setIsLoading(true)

    // Greetings are plain text. Load formatting alongside the first chat request.
    if (!Markdown) {
      void import('react-markdown')
        .then(({ default: renderer }) => setMarkdown(() => renderer))
        .catch(() => {
          // Keep replies readable as text if the chunk fails to load.
        })
    }

    try {
      const history = nextMessages.slice(-8).map((entry) => ({
        role: entry.role,
        content: entry.content,
      }))

      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message,
          history,
          scope,
        }),
      })

      const payload = (await response.json()) as ChatApiResponse

      if (!response.ok || payload.error) {
        throw new Error(payload.error || 'Failed to get chat response.')
      }

      const assistantMessage: Message = {
        id: createId(),
        role: 'assistant',
        content: payload.answer,
        citations: payload.citations,
      }

      setMessages((prev) => [...prev, assistantMessage])
    } catch (requestError) {
      const requestMessage =
        requestError instanceof Error ? requestError.message : 'Unexpected error.'
      setError(requestMessage)
      setMessages((prev) => [
        ...prev,
        {
          id: createId(),
          role: 'assistant',
          content:
            'I could not complete that request. Please try again or ask a narrower question.',
        },
      ])
    } finally {
      setIsLoading(false)
    }
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    await submitMessage(input)
  }

  const inner = (
    <>
      {showHeader && (
        <header className="shrink-0 space-y-2">
          <h2 className="text-2xl font-bold">{title}</h2>
          <p className="text-sm text-muted-foreground">{subtitle}</p>
        </header>
      )}

      {!hasConversation && (
        <div className="flex max-h-[24dvh] shrink-0 flex-wrap gap-2 overflow-y-auto px-1 py-1 md:max-h-none">
          {starterPrompts.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => void submitMessage(prompt)}
              className="min-h-11 rounded-md border border-border bg-background px-3 py-2 text-left text-sm text-foreground hover:bg-muted"
              disabled={isLoading}
            >
              {prompt}
            </button>
          ))}
        </div>
      )}

      <div
        ref={messageListRef}
        role="log"
        aria-label="Chat messages"
        tabIndex={hasConversation ? 0 : undefined}
        className={`space-y-3 rounded-lg border border-border/70 bg-background/40 p-3 ${scrollAreaClasses}`}
      >
        {messages.map((message) => (
          <article
            key={message.id}
            className={`rounded-lg p-3 text-sm ${
              message.role === 'user'
                ? 'ml-8 bg-primary text-primary-foreground'
                : 'mr-8 bg-muted text-foreground'
            }`}
          >
            <span className="sr-only">{message.role === 'user' ? 'You' : 'Assistant'}</span>
            <div
              className={
                message.role === 'assistant'
                  ? 'prose prose-sm dark:prose-invert max-w-none break-words'
                  : 'whitespace-pre-wrap break-words leading-relaxed'
              }
            >
              {message.role === 'user' ? (
                message.content
              ) : Markdown ? (
                <Markdown components={markdownComponents}>
                  {enrichMarkdownLinks(message.content)}
                </Markdown>
              ) : (
                <ChatParagraph>{message.content}</ChatParagraph>
              )}
            </div>
            {message.role === 'assistant' &&
              message.citations &&
              message.citations.length > 0 && (
                <div className="mt-3 border-t border-border pt-2 text-sm">
                  <p className="font-semibold">Sources</p>
                  <ul className="list-none space-y-1">
                    {message.citations.slice(0, 3).map(({ type, title, source, url }) => (
                      <li key={`${type}-${source}-${title}`} className="break-words">
                        {url && /^https?:\/\//i.test(url) ? (
                          <a href={url} className="inline-block py-2 font-medium underline underline-offset-2">
                            {title}
                          </a>
                        ) : (
                          <span className="font-medium">{title}</span>
                        )}
                        <span className="block text-xs text-muted-foreground">
                          {url ? citationLabels[type] : `${citationLabels[type]}: ${source.replace(/^docs\/(project-knowledge\/)?/, '')}`}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
          </article>
        ))}

        <div role="status">
          {isLoading && (
            <div className="flex items-center gap-2 px-1 text-sm text-muted-foreground">
              <Loader2 aria-hidden="true" className="h-4 w-4 motion-safe:animate-spin" />
              Waiting for a response…
            </div>
          )}
        </div>
      </div>

      {error && <p role="alert" className="shrink-0 text-sm text-red-700 dark:text-red-300">{error}</p>}

      <form
        onSubmit={handleSubmit}
        className="flex shrink-0 items-center gap-2"
      >
        <Input
          ref={inputRef}
          aria-label="Your question"
          maxLength={4000}
          className="h-11 min-w-0 flex-1 text-base"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder={placeholder}
        />
        <Button type="submit" aria-label="Send message" className="h-11 w-11 p-0" disabled={isLoading || !input.trim()}>
          <Send className="h-4 w-4" />
        </Button>
      </form>
    </>
  )

  if (variant === 'floating') {
    return (
      <div className="flex min-h-0 flex-1 flex-col gap-3">
        {inner}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {inner}
    </div>
  )
}

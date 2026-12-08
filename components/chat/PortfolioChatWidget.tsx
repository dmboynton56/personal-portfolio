'use client'

import { useRef, useState } from 'react'
import { Maximize2, MessageSquareText, Minimize2, X } from 'lucide-react'

import { ChatPanel } from '@/components/chat/ChatPanel'
import { getScopeUICopy } from '@/components/chat/scope-copy'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export function PortfolioChatWidget() {
  const [expanded, setExpanded] = useState(false)
  const panelRef = useRef<HTMLDialogElement>(null)
  const copy = getScopeUICopy('default')

  return (
    <>
      <Button
        type="button"
        className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-4 z-30 h-12 rounded-full px-4 shadow-md md:bottom-6 md:right-6"
        onClick={() => panelRef.current?.showModal()}
        aria-haspopup="dialog"
        aria-controls="portfolio-chat"
      >
        <MessageSquareText aria-hidden="true" />
        Ask about my work
      </Button>

      <dialog
        ref={panelRef}
        id="portfolio-chat"
        aria-labelledby="portfolio-chat-title"
        onClose={() => setExpanded(false)}
        onClick={(event) => {
          if (event.target === event.currentTarget) panelRef.current?.close()
        }}
        className={cn(
          'fixed inset-auto bottom-[max(1rem,env(safe-area-inset-bottom))] right-4 m-0 max-h-[calc(100dvh-2rem-env(safe-area-inset-bottom))] max-w-[calc(100%-2rem)] overflow-hidden rounded-2xl border border-border bg-card p-0 text-card-foreground shadow-xl backdrop:bg-black/40 md:bottom-6 md:right-6',
          expanded ? 'h-[44rem] w-[40rem]' : 'h-[34rem] w-[26rem]',
        )}
      >
        <div className="flex h-full flex-col">
          <header className="flex shrink-0 items-center justify-between gap-1 border-b border-border px-3 py-1">
            <h2 id="portfolio-chat-title" className="px-1 text-sm font-semibold">{copy.title}</h2>
            <div className="flex">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="hidden h-11 w-11 md:inline-flex"
                aria-label={expanded ? 'Shrink chat' : 'Expand chat'}
                onClick={() => setExpanded(!expanded)}
              >
                {expanded ? <Minimize2 /> : <Maximize2 />}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-11 w-11"
                aria-label="Close chat"
                onClick={() => panelRef.current?.close()}
              >
                <X />
              </Button>
            </div>
          </header>

          <div className="flex min-h-0 flex-1 flex-col p-3">
            <ChatPanel
              scope="default"
              variant="floating"
              showHeader={false}
              title={copy.title}
              subtitle={copy.subtitle}
              welcomeMessage={copy.welcomeMessage}
              placeholder={copy.placeholder}
              onExpand={() => setExpanded(true)}
            />
          </div>
        </div>
      </dialog>
    </>
  )
}

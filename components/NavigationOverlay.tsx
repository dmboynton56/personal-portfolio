'use client'

import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { flagshipProjectLinks } from '@/lib/flagshipProjects'

const sections = [
  { name: 'Home', id: 'home' },
  { name: 'Work', id: 'work' },
  { name: 'Contact', id: 'contact' },
]

const socialLinks = [
  { name: 'LinkedIn', href: 'https://www.linkedin.com/in/drew-boynton-1bba16180/' },
  { name: 'GitHub', href: 'https://github.com/dmboynton56' },
]

interface NavigationOverlayProps {
  isOpen: boolean
  onClose: () => void
  isHome: boolean
}

export function NavigationOverlay({ isOpen, onClose, isHome }: NavigationOverlayProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (isOpen && dialog && !dialog.open) dialog.showModal()
  }, [isOpen])

  const dismiss = () => dialogRef.current?.close()

  return (
    <dialog
      ref={dialogRef}
      id="site-menu"
      aria-label="Site menu"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) dismiss()
      }}
      className="fixed inset-y-0 left-auto right-0 m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto border-l border-border bg-card text-foreground backdrop:bg-black/50 md:w-96"
    >
      <div className="flex min-h-full flex-col px-6 pb-6 pt-4 md:px-8">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="mb-6 h-11 w-11 self-end"
          aria-label="Close menu"
          onClick={dismiss}
        >
          <X />
        </Button>

        <nav aria-label="Portfolio">
          <ul className="space-y-2">
            {sections.map(({ name, id }) => (
              <li key={id}>
                <a
                  href={isHome ? `#${id}` : `/#${id}`}
                  onClick={dismiss}
                  className="inline-flex min-h-11 items-center rounded-sm text-3xl font-bold hover:underline"
                >
                  {name}
                </a>
              </li>
            ))}
          </ul>

          <div className="mt-8 border-t border-border pt-6">
            <p className="mb-2 text-sm font-semibold text-muted-foreground">Project sites</p>
            <ul>
              {flagshipProjectLinks.map((project) => (
                <li key={project.id}>
                  <a
                    href={project.liveUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={dismiss}
                    className="inline-flex min-h-11 items-center rounded-sm font-medium hover:underline"
                  >
                    {project.shortTitle}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </nav>

        <ul className="mt-8 flex gap-5 border-t border-border pt-3 text-sm text-muted-foreground">
          {socialLinks.map(({ name, href }) => (
            <li key={name}>
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center rounded-sm hover:text-foreground hover:underline"
              >
                {name}
              </a>
            </li>
          ))}
        </ul>
      </div>
    </dialog>
  )
}

import { ExternalLink, Github } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type ProjectActionButtonsProps = {
  caseStudyUrl?: string
  liveUrl?: string
  liveUrlLabel?: string
  repoUrl?: string
  className?: string
  deepDiveLabel?: string
  onLiveClick?: () => void
  onRepoClick?: () => void
}

export function ProjectActionButtons({
  caseStudyUrl,
  liveUrl,
  liveUrlLabel = 'View Live',
  repoUrl,
  className,
  deepDiveLabel = 'Read case study',
  onLiveClick,
  onRepoClick,
}: ProjectActionButtonsProps) {
  if (!caseStudyUrl && !liveUrl && !repoUrl) return null

  const externalLiveUrl = liveUrl?.startsWith('https://') || liveUrl?.startsWith('http://')

  return (
    <div className={cn('flex flex-wrap gap-3', className)}>
      {caseStudyUrl && (
        <Button asChild size="lg" className="h-12 px-5 font-semibold">
          <a href={caseStudyUrl} className="flex items-center">
            {deepDiveLabel}
          </a>
        </Button>
      )}
      {liveUrl && (
        <Button asChild size="lg" variant="outline" className="h-12 px-5 font-semibold">
          <a
            href={liveUrl}
            target={externalLiveUrl ? '_blank' : undefined}
            rel={externalLiveUrl ? 'noopener noreferrer' : undefined}
            className="flex items-center"
            onClick={onLiveClick}
          >
            {externalLiveUrl && <ExternalLink aria-hidden="true" />}
            {liveUrlLabel}
          </a>
        </Button>
      )}
      {repoUrl && (
        <Button
          asChild
          size="lg"
          variant="outline"
          className="h-12 border-2 border-border px-6 font-semibold hover:bg-secondary/50"
        >
          <a
            href={repoUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center"
            onClick={onRepoClick}
          >
            <Github aria-hidden="true" />
            View Code
          </a>
        </Button>
      )}
    </div>
  )
}

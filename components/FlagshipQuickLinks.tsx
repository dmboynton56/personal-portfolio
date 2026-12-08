import Image from 'next/image'
import Link from 'next/link'
import { flagshipProjectLinks } from '@/lib/flagshipProjects'

export function FlagshipQuickLinks() {
  return (
    <section
      id="work"
      aria-label="Selected work"
      className="border-t border-border bg-background-alt py-10 md:py-14"
    >
      <div className="mx-auto max-w-6xl px-4 md:px-8">
        <h2 className="mb-6 text-3xl font-bold text-foreground md:text-4xl">
          Selected Work
        </h2>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-3 sm:gap-6">
          {flagshipProjectLinks.map((project) => (
            <Link
              key={project.id}
              href={project.caseStudyUrl}
              className="group block rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <div className="relative aspect-[16/10] w-full overflow-hidden rounded-lg border border-border bg-zinc-900">
                <Image
                  src={project.image}
                  alt=""
                  fill
                  sizes="(max-width: 640px) 100vw, 380px"
                  className="object-cover object-top"
                />
              </div>
              <span className="mt-2 block min-h-11 text-base font-semibold text-foreground group-hover:underline">
                {project.shortTitle}
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  )
}

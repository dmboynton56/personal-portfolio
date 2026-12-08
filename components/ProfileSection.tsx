import Image from 'next/image'
import { TechBadges } from './TechBadges'

export function ProfileSection() {
  return (
    <section id="home" className="bg-background px-4 pb-14 pt-28 text-center md:pb-20 md:pt-36">
      <div className="max-w-4xl mx-auto">
        <div className="mb-7 relative size-36 md:size-44 mx-auto">
          <Image
            src="/images/general/profile-picture.jpg"
            alt="Drew Boynton"
            fill
            sizes="(max-width: 767px) 144px, 176px"
            className="rounded-full object-cover"
            priority
          />
        </div>
        <h1 className="mb-3 text-4xl font-bold tracking-tight text-foreground md:text-5xl">Drew Boynton</h1>
        <p className="mb-5 text-xl text-foreground md:text-2xl">Software and ML Engineer</p>
        <p className="mx-auto max-w-xl text-pretty leading-relaxed text-muted-foreground">
          I build machine learning and data products, from the pipelines that feed models to the apps
          people use and the monitoring that keeps them running.
        </p>
        <TechBadges />
      </div>
    </section>
  )
}

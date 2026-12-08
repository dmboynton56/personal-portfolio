import {
  SiPython,
  SiTypescript,
  SiNextdotjs,
  SiReact,
  SiSupabase,
  SiGooglebigquery,
  SiTailwindcss,
} from 'react-icons/si'

const technologies = [
  { name: 'Python', icon: SiPython },
  { name: 'TypeScript', icon: SiTypescript },
  { name: 'Next.js', icon: SiNextdotjs },
  { name: 'React', icon: SiReact },
  { name: 'Supabase', icon: SiSupabase },
  { name: 'BigQuery', icon: SiGooglebigquery },
  { name: 'Tailwind', icon: SiTailwindcss },
]

export function TechBadges() {
  return (
    <ul aria-label="Technologies" className="mt-7 flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
      {technologies.map(({ name, icon: Icon }) => (
        <li key={name} className="flex items-center gap-1.5">
          <Icon className="h-4 w-4" aria-hidden="true" />
          {name}
        </li>
      ))}
    </ul>
  )
}

'use client'

import { useRef, useEffect, useState, useCallback } from 'react'
import dynamic from 'next/dynamic'
import Image from 'next/image'
import Link from 'next/link'
import { Search } from 'lucide-react'
import { DeviceFrameset } from 'react-device-frameset'
import '@/styles/device-frames.css'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ProjectActionButtons } from '@/components/ProjectActionButtons'
import { useVisibleProjects } from '@/hooks/useVisibleProjects'

const ProjectCarousel = dynamic(
  () => import('./ProjectCarousel').then((mod) => ({ default: mod.ProjectCarousel })),
  { ssr: false }
)

const MancalaGame = dynamic(() => import('./MancalaGame'), { ssr: false })
const NBAHofDisplay = dynamic(
  () => import('./NBAHofDisplay').then((mod) => ({ default: mod.NBAHofDisplay })),
  { ssr: false }
)

const STATS_SCREEN_PROJECT_IDS = new Set(['sports-edge', 'llm-advisor', 'matchpoint'])

/** Responsive hint for lazy previews and carousel-friendly fills */
const PROJECT_IMAGE_SIZES = '(max-width: 768px) min(100vw, 896px), min(896px, 75vw)'
const DESKTOP_DEVICE_PREVIEW_CLASS =
  'device-scale device-scale--macbook device-scale--desktop-home'
const MOBILE_DEVICE_PREVIEW_CLASS =
  'device-scale device-scale--iphone device-scale--mobile-home'

function DevicePreview({
  className,
  children,
}: {
  className: string
  children: React.ReactNode
}) {
  return (
    <div className={className}>
      <div className="device-scale-content">{children}</div>
    </div>
  )
}

interface Project {
  id: string
  title: string
  description: string
  category: 'flagship' | 'additional'
  type: 'desktop' | 'mobile'
  image: string
  images?: string[]
  technologies: string[]
  proofPoints?: string[]
  isInteractive?: boolean
  caseStudyUrl?: string
  liveUrl?: string
  liveUrlLabel?: string
  cardOnly?: boolean
}

interface PlayerPrediction {
  player: string
  hofProbability: number
  confidence: 'Very High' | 'High' | 'Medium' | 'Low' | 'Very Low'
  keyStats: {
    allStarSelections: number
    careerPoints: number
    careerRebounds: number
    careerAssists: number
    careerBlocks: number
    seasons: number
    peakVORP: number
    peakPER: number
    peakBPM: number
    peakWinShares: number
    careerVORP: number
    careerWinShares: number
    allNBATeams: number
    firstTeamAllNBA: number
    allDefenseTeams: number
    mvpAwards: number
    dpoyAwards: number
  }
  lastSeason: number
  isActive: boolean
  isHOF: boolean
  reasoning: string[]
}

const projects: Project[] = [
  {
    id: 'sports-edge',
    title: 'Sports Edge',
    description:
      'A sports modeling system for NBA, NFL, MLB, PGA, college basketball, and World Cup matches. Its public dashboard shows graded predictions and data quality, and withholds sportsbook prices that fail freshness checks.',
    category: 'flagship',
    type: 'desktop',
    image: '/images/projects/sports-edge/dashboard-screenshot.png',
    images: [
      '/images/projects/sports-edge/dashboard-screenshot.png',
      '/images/projects/sports-edge/sports-edge-week-outputs.png',
      '/images/projects/sports-edge/model_spreads_vs_book.png',
    ],
    technologies: ['Python', 'Scikit-learn', 'LightGBM', 'Supabase', 'Next.js', 'Sports Analytics'],
    proofPoints: [
      'BigQuery stores historical data and evaluations. Supabase serves the public dashboard.',
      'Cloud Run serves the APIs and GitHub Actions runs the data pipelines.',
    ],
    isInteractive: false,
    caseStudyUrl: '/projects/sports-edge',
    liveUrl: 'https://sports-edge.drewboynton.com',
    liveUrlLabel: 'Ops Dashboard',
  },
  {
    id: 'llm-advisor',
    title: 'LLM Advisor',
    description:
      'A paper-trading system that uses OpenAI gpt-5.4-nano to interpret market conditions and adjust thresholds. A rules engine enforces risk limits and sends simulated orders through Alpaca.',
    category: 'flagship',
    type: 'desktop',
    image: '/images/projects/llm-advisor/dashboard-screenshot.png',
    images: [
      '/images/projects/llm-advisor/dashboard-screenshot.png',
      '/images/projects/llm-advisor/spy-feature-importances.png',
      '/images/projects/llm-advisor/qqq-feature-importances.png',
      '/images/projects/llm-advisor/iwm-feature-importances.png',
    ],
    technologies: ['Python', 'OpenAI API', 'Alpaca', 'Pandas', 'Backtesting'],
    proofPoints: [
      'The dashboard records trade decisions, including LLM vetoes.',
      'Supabase telemetry tracks paper equity, trade outcomes, and agent health.',
    ],
    isInteractive: false,
    caseStudyUrl: '/projects/llm-advisor',
    liveUrl: 'https://llm-advisor.drewboynton.com',
    liveUrlLabel: 'Ops Dashboard',
  },
  {
    id: 'matchpoint',
    title: 'MatchPoint',
    description:
      'Matches resumes against jobs collected daily from Greenhouse boards. Vector search retrieves candidates and an LLM scores fit against the job description.',
    category: 'flagship',
    type: 'desktop',
    image: '/images/projects/matchpoint/dashboard-screenshot.png',
    images: [
      '/images/projects/matchpoint/dashboard-screenshot.png',
      '/images/projects/matchpoint/upload-flow.png',
      '/images/projects/matchpoint/match-detail.png',
      '/images/projects/matchpoint/architecture.png',
    ],
    technologies: ['React 19', 'FastAPI', 'OpenAI', 'Turso', 'Supabase', 'Vercel'],
    proofPoints: [
      'The July 2, 2026 snapshot counted 5,867 jobs from 70 Greenhouse boards.',
      'Fit scores cover eight dimensions and cite details from the job listing.',
      'A precomputed embedding matrix supports vector retrieval.'
    ],
    isInteractive: false,
    caseStudyUrl: '/projects/matchpoint',
    liveUrl: 'https://matchpoint-web-gamma.vercel.app',
    liveUrlLabel: 'Try MatchPoint',
  },
  {
    id: 'nba-hof-predictor',
    title: 'NBA Hall of Fame Predictor',
    description:
      'An XGBoost model estimates Hall of Fame probability from career production, peak impact, longevity, and awards. Look up a player in the dataset to see their estimate and top factors.',
    category: 'flagship',
    type: 'desktop',
    image: '/images/projects/nba-hof-top-20.png',
    images: [
      '/images/projects/nba-hof-top-20.png',
      '/images/projects/nba-hof-roc-curves.png',
      '/images/projects/nba-hof-career-ws.png',
      '/images/projects/nba-hof-hold-out-prob.png',
      '/images/projects/nba-hof-mvp-chart.png'
    ],
    technologies: ['Python', 'XGBoost', 'Next.js', 'TypeScript', 'Basketball Analytics'],
    proofPoints: [
      '5,250+ historical player careers',
      'Player lookup with feature-level explanations',
    ],
    isInteractive: true,
    caseStudyUrl: '/projects/nba-hof'
  },
  {
    id: 'personal-portfolio',
    title: 'Personal Portfolio',
    description:
      'This Next.js site brings together case studies, interactive demos, and project metrics from Supabase and BigQuery. The portfolio chat uses Gemini on Vertex AI to answer questions with project sources.',
    category: 'flagship',
    type: 'desktop',
    image: '/images/projects/personal-portfolio-hero.png',
    images: ['/images/projects/personal-portfolio-hero.png'],
    technologies: ['TypeScript', 'Next.js', 'React', 'Tailwind', 'Supabase', 'BigQuery', 'Gemini / Vertex AI', 'RAG'],
    isInteractive: true,
    caseStudyUrl: '/projects/personal-portfolio',
    cardOnly: true
  },
  {
    id: 'mancala-ai',
    title: 'Mancala AI',
    description:
      'Play Mancala against an AI that searches up to eight plies using minimax with alpha-beta pruning. Each ply is one move. The original class project explored a shallower five-ply search and used Monte Carlo simulation to evaluate strategy.',
    category: 'additional',
    type: 'desktop',
    image: '/images/projects/Mancala-Output.png',
    images: [
      '/images/projects/Mancala-Output.png',
      '/images/projects/Mancala-Workflow.JPG',
      '/images/projects/mancala-4.JPG',
      '/images/projects/Mancala-1.JPG',
      '/images/projects/Mancala-2.JPG',
      '/images/projects/Mancala-3.JPG'
    ],
    technologies: ['Minimax Algorithm', 'Alpha-Beta Pruning', 'Game Theory'],
    isInteractive: true
  },
  {
    id: 'houseclusters',
    title: 'Advanced Data Cluster Sorting',
    description:
      'An Advanced Data Science class project that groups similar records with Gaussian mixture models.',
    category: 'additional',
    type: 'desktop',
    image: '/images/projects/project3-1.JPG',
    images: ['/images/projects/project3-1.JPG', '/images/projects/project3-2.JPG'],
    technologies: ['Python', 'Pandas', 'Gaussian Mixture Models']
  },
  {
    id: 'project1',
    title: 'CU Boulder Police Department Heatmap',
    description:
      'A heatmap showing where incidents in CU Boulder Police Department data were most frequently reported.',
    category: 'additional',
    type: 'desktop',
    image: '/images/projects/project1-1.JPG',
    images: ['/images/projects/project1-1.JPG', '/images/projects/project1-2.JPG'],
    technologies: ['React', 'Next.js', 'TypeScript', 'Tailwind CSS']
  },
  {
    id: 'simplefitness',
    title: 'Simple Fitness',
    description:
      'A native iOS app for logging strength and cardio workouts, built with Swift and Core Data.',
    category: 'additional',
    type: 'mobile',
    image: '/images/projects/simplefitness-1.png',
    images: [
      '/images/projects/simplefitness-1.png',
      '/images/projects/simplefitness-2.png',
      '/images/projects/simplefitness-3.png',
      '/images/projects/simplefitness-4.png'
    ],
    technologies: ['Xcode', 'Swift', 'Core Data']
  }
]

const flagshipProjects = projects.filter((project) => project.category === 'flagship')
const additionalProjects = projects.filter((project) => project.category === 'additional')
const orderedProjects = [...flagshipProjects, ...additionalProjects]

export function WorkSection() {
  const { visibleProjectIds, observeProjectEl } = useVisibleProjects()
  const [selectedProject, setSelectedProject] = useState<Project | null>(null)

  const [nbaInput, setNbaInput] = useState('')
  const [nbaIsLoading, setNbaIsLoading] = useState(false)
  const [nbaCurrentPrediction, setNbaCurrentPrediction] = useState<PlayerPrediction | null>(null)
  const [nbaNoResults, setNbaNoResults] = useState(false)
  const [nbaSearchSuggestions, setNbaSearchSuggestions] = useState<string[]>([])
  const [nbaPredictions, setNbaPredictions] = useState<Record<string, PlayerPrediction>>({})
  const [nbaDataLoading, setNbaDataLoading] = useState(false)
  const [nbaDataError, setNbaDataError] = useState(false)
  const nbaPredictionsRef = useRef<Record<string, PlayerPrediction> | null>(null)
  const nbaLoadPromiseRef = useRef<Promise<Record<string, PlayerPrediction> | null> | null>(null)

  const ensureNbaPredictionsLoaded = useCallback(async () => {
    if (nbaPredictionsRef.current) return nbaPredictionsRef.current
    if (nbaLoadPromiseRef.current) return nbaLoadPromiseRef.current

    setNbaDataLoading(true)
    setNbaDataError(false)
    const request = (async () => {
      try {
        const response = await fetch('/data/nba_hof_predictions.json')
        if (!response.ok) throw new Error(`Player dataset returned ${response.status}`)
        const data: Record<string, PlayerPrediction> = await response.json()
        nbaPredictionsRef.current = data
        setNbaPredictions(data)
        return data
      } catch {
        setNbaDataError(true)
        return null
      } finally {
        setNbaDataLoading(false)
        nbaLoadPromiseRef.current = null
      }
    })()
    nbaLoadPromiseRef.current = request
    return request
  }, [])

  useEffect(() => {
    if (!visibleProjectIds.has('nba-hof-predictor')) return
    void ensureNbaPredictionsLoaded()
  }, [visibleProjectIds, ensureNbaPredictionsLoaded])

  const handleImageClick = (project: Project) => {
    setSelectedProject(project)
  }

  const getNbaSearchSuggestions = (query: string) => {
    if (!query.trim() || query.length < 2) {
      setNbaSearchSuggestions([])
      return
    }

    const normalizedQuery = query.toLowerCase().trim()
    const matches = Object.keys(nbaPredictions)
      .filter(
        (key) =>
          key.includes(normalizedQuery) || nbaPredictions[key].player.toLowerCase().includes(normalizedQuery)
      )
      .slice(0, 5)
      .map((key) => nbaPredictions[key].player)

    setNbaSearchSuggestions(matches)
  }

  const handleNbaInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value
    setNbaInput(value)
    getNbaSearchSuggestions(value)
  }

  const handleNbaSubmit = async (playerName?: string) => {
    const searchQuery = playerName || nbaInput.trim()
    if (!searchQuery || nbaIsLoading) return

    setNbaInput(playerName || nbaInput)
    setNbaSearchSuggestions([])
    setNbaIsLoading(true)
    setNbaNoResults(false)
    setNbaCurrentPrediction(null)

    const predictions = await ensureNbaPredictionsLoaded()
    if (!predictions) {
      setNbaIsLoading(false)
      return
    }

    const playerKey = searchQuery.toLowerCase().trim()
    let prediction = predictions[playerKey]

    if (!prediction) {
      const fuzzyMatch = Object.keys(predictions).find(
        (key) =>
          key.includes(playerKey) || predictions[key].player.toLowerCase().includes(playerKey)
      )
      if (fuzzyMatch) {
        prediction = predictions[fuzzyMatch]
      }
    }

    if (prediction) {
      setNbaCurrentPrediction(prediction)
      setNbaNoResults(false)
    } else {
      setNbaCurrentPrediction(null)
      setNbaNoResults(true)
    }

    setNbaIsLoading(false)
  }

  const renderStatsScreen = (project: Project) => (
    <Link
      href={project.caseStudyUrl!}
      aria-label={`Read the ${project.title} case study`}
      className="relative block aspect-video w-full overflow-hidden rounded-lg border border-border bg-zinc-900"
    >
      <Image
        src={project.image}
        alt=""
        fill
        sizes={PROJECT_IMAGE_SIZES}
        className="object-contain object-top"
      />
    </Link>
  )

  const renderInteractivePlaceholder = (project: Project) => (
    <div
      className={`relative mx-auto w-full flex items-center justify-center ${
        project.type === 'desktop' ? 'aspect-video max-w-3xl' : 'h-[34rem]'
      }`}
    >
      <button
        type="button"
        onClick={() => handleImageClick(project)}
        className="relative h-full w-full max-w-3xl rounded-xl border border-border/60 bg-muted/10 transition-transform hover:scale-[1.02] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <Image
          src={project.image}
          alt={project.title}
          fill
          sizes={PROJECT_IMAGE_SIZES}
          className="object-contain p-6"
        />
        <span className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-background/90 px-4 py-1.5 text-xs font-medium text-muted-foreground shadow">
          View project images
        </span>
      </button>
    </div>
  )

  return (
    <>
      <section id="work-detail" aria-labelledby="work-detail-title" className="bg-background py-12 md:py-16">
        <div className="mx-auto max-w-6xl px-4 md:px-8">
          <h2 id="work-detail-title" className="text-3xl font-bold tracking-tight md:text-4xl">Project notes</h2>
          <div className="divide-y divide-border">
            {orderedProjects.map((project) => (
              <article
                key={project.id}
                id={project.id}
                data-rag-card={project.id}
                ref={(el) => observeProjectEl(project.id, el)}
                className="py-10 md:py-14"
              >
                <div className="grid min-w-0 grid-cols-1 gap-6">
                  <div className="max-w-3xl">
                    <div data-rag-description>
                      <h3 className="mb-3 text-2xl font-bold text-foreground">{project.title}</h3>
                      <p className="text-pretty leading-relaxed text-muted-foreground">{project.description}</p>
                      {project.proofPoints && project.proofPoints.length > 0 && (
                        <ul className="mt-4 list-disc space-y-1 pl-5 text-sm leading-relaxed">
                          {project.proofPoints.map((point) => <li key={point}>{point}</li>)}
                        </ul>
                      )}
                      <ul aria-label="Technologies" className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                        {project.technologies.map((tech) => <li key={tech}>{tech}</li>)}
                      </ul>
                    </div>

                    <ProjectActionButtons
                      caseStudyUrl={project.caseStudyUrl}
                      liveUrl={project.liveUrl}
                      liveUrlLabel={project.liveUrlLabel}
                      className="mt-5"
                    />
                  </div>

                  {!project.cardOnly && (
                    <div className="relative mx-auto flex w-full items-center justify-center">
                      {project.isInteractive && project.id === 'mancala-ai' ? (
                        visibleProjectIds.has('mancala-ai') ? (
                          <MancalaGame />
                        ) : (
                          renderInteractivePlaceholder(project)
                        )
                      ) : project.isInteractive && project.id === 'nba-hof-predictor' ? (
                        visibleProjectIds.has('nba-hof-predictor') ? (
                          <button
                            type="button"
                            aria-label={`View images for ${project.title}`}
                            onClick={() => handleImageClick(project)}
                            className="relative flex w-full items-center justify-center rounded-xl hover:bg-muted/50"
                          >
                            <DevicePreview className={DESKTOP_DEVICE_PREVIEW_CLASS}>
                              <DeviceFrameset device="MacBook Pro" color="silver">
                                <div className="relative w-[1280px] h-[800px] bg-background">
                                  <div className="absolute inset-[8px] overflow-hidden">
                                    <NBAHofDisplay
                                      prediction={nbaCurrentPrediction || undefined}
                                      isLoading={nbaIsLoading}
                                      searchQuery={nbaInput}
                                      noResults={nbaNoResults}
                                    />
                                  </div>
                                </div>
                                <div className="bottom-bar" />
                              </DeviceFrameset>
                            </DevicePreview>
                          </button>
                        ) : (
                          renderInteractivePlaceholder(project)
                        )
                      ) : STATS_SCREEN_PROJECT_IDS.has(project.id) ? (
                        renderStatsScreen(project)
                      ) : (
                        <button
                          type="button"
                          aria-label={`View images for ${project.title}`}
                          onClick={() => handleImageClick(project)}
                          className="relative flex w-full items-center justify-center rounded-xl hover:bg-muted/50"
                        >
                          {project.type === 'mobile' ? (
                            <DevicePreview className={MOBILE_DEVICE_PREVIEW_CLASS}>
                              <DeviceFrameset device="iPhone X" color="black" landscape={false}>
                                <Image
                                  src={project.image}
                                  alt={project.title}
                                  fill
                                  sizes={PROJECT_IMAGE_SIZES}
                                  className="object-contain"
                                />
                              </DeviceFrameset>
                            </DevicePreview>
                          ) : (
                            <DevicePreview className={DESKTOP_DEVICE_PREVIEW_CLASS}>
                              <DeviceFrameset device="MacBook Pro" color="silver">
                                <div className="relative w-[1280px] h-[800px] bg-background">
                                  <div className="absolute inset-0 flex items-center justify-center">
                                    <Image
                                      src={project.image}
                                      alt={project.title}
                                      fill
                                      sizes={PROJECT_IMAGE_SIZES}
                                      className="object-contain"
                                      style={{ padding: '2px' }}
                                    />
                                  </div>
                                </div>
                                <div className="bottom-bar" />
                              </DeviceFrameset>
                            </DevicePreview>
                          )}
                        </button>
                      )}
                    </div>
                  )}

                  {project.isInteractive && project.id === 'nba-hof-predictor' && (
                    <div className="relative w-full max-w-2xl">
                      {nbaSearchSuggestions.length > 0 && (
                        <div className="absolute bottom-full left-0 right-0 mb-2 bg-background border border-border rounded-lg shadow-lg max-h-32 overflow-y-auto z-10">
                          {nbaSearchSuggestions.map((suggestion, suggestionIndex) => (
                            <button
                              key={suggestionIndex}
                              type="button"
                              onClick={() => handleNbaSubmit(suggestion)}
                              className="w-full px-4 py-2 text-left text-sm hover:bg-muted transition-colors border-b border-border last:border-b-0"
                            >
                              {suggestion}
                            </button>
                          ))}
                        </div>
                      )}

                      <form
                        onSubmit={(e) => {
                          e.preventDefault()
                          void handleNbaSubmit()
                        }}
                        className="flex gap-3"
                      >
                        <div className="relative min-w-0 flex-1">
                          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground w-4 h-4" />
                          <Input
                            value={nbaInput}
                            onChange={handleNbaInputChange}
                            aria-label="NBA player name"
                            placeholder="Search by player name"
                            className="pl-9 h-12 text-base"
                            disabled={nbaIsLoading || nbaDataLoading}
                          />
                        </div>
                        <Button
                          type="submit"
                          disabled={!nbaInput.trim() || nbaIsLoading || nbaDataLoading}
                          size="lg"
                          className="h-12 px-6"
                        >
                          Predict
                        </Button>
                      </form>

                      <p role="status" className="mt-3 text-sm text-muted-foreground">
                        {nbaDataLoading && 'Loading the player dataset…'}
                        {nbaDataError && 'The player dataset could not be loaded. Submit a name to retry.'}
                        {nbaNoResults && 'No player found. Check the spelling or try another name.'}
                        {nbaCurrentPrediction &&
                          `${nbaCurrentPrediction.player}: ${(nbaCurrentPrediction.hofProbability * 100).toFixed(1)}% estimated Hall of Fame probability.`}
                      </p>
                    </div>
                  )}

                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {selectedProject && (
        <ProjectCarousel
          title={selectedProject.title}
          images={selectedProject.images || [selectedProject.image]}
          projectType={selectedProject.type}
          initialImage={selectedProject.image}
          onClose={() => setSelectedProject(null)}
        />
      )}
    </>
  )
}

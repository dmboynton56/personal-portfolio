import fs from 'node:fs/promises'
import path from 'node:path'
import { siteSections } from './rag-site.mjs'
import { hash } from './rag-artifacts.mjs'

const siteOwnerSources = new Set([
  'docs/project-knowledge/site-profile.md',
  'docs/project-knowledge/drew-resume.md'
])

const sourceMatchesScope = (source, project, content) => {
  const normalizedContent = content.toLowerCase()

  if (siteOwnerSources.has(source)) return true

  if (project === 'sports-edge') {
    if (source === 'docs/project-knowledge/evidence-register.md') {
      return normalizedContent.includes('sports edge') || normalizedContent.includes('sports-edge')
    }
    if (source === 'docs/metric-definitions.txt') {
      return !normalizedContent.includes('nba hall of fame')
    }

    return (
      source.startsWith('docs/project-knowledge/sports-edge/') ||
      source.startsWith('docs/model-cards/sports-edge-') ||
      source === 'docs/data-dictionary.txt' ||
      source === 'docs/warehouse-schema.txt' ||
      source === 'docs/metric-definitions.txt' ||
      source === 'docs/limitations-and-risk.txt' ||
      source === 'docs/faq.txt'
    )
  }

  if (project === 'llm-advisor') {
    if (source === 'docs/project-knowledge/evidence-register.md') {
      return (
        normalizedContent.includes('llm advisor') ||
        normalizedContent.includes('llm-advisor')
      )
    }

    return (
      source.startsWith('docs/project-knowledge/llm-advisor/')
    )
  }

  if (project === 'nba-hof') {
    if (source === 'docs/project-knowledge/evidence-register.md') {
      return normalizedContent.includes('nba') || normalizedContent.includes('hof')
    }

    return (
      source === 'docs/model-cards/nba-hof-xgboost.txt' ||
      source.includes('nba-hof')
    )
  }

  if (project === 'matchpoint') {
    if (source === 'docs/project-knowledge/evidence-register.md') {
      return normalizedContent.includes('matchpoint')
    }

    return source.startsWith('docs/project-knowledge/matchpoint/')
  }

  return (
    source.startsWith('docs/project-knowledge/') ||
    source.startsWith('docs/model-cards/') ||
    source.startsWith('docs/project-postmortems/') ||
    source === 'docs/faq.txt' ||
    source === 'docs/metric-definitions.txt' ||
    source === 'docs/limitations-and-risk.txt' ||
    source === 'docs/data-dictionary.txt' ||
    source === 'docs/warehouse-schema.txt'
  )
}

function splitPassages(section) {
  const passages = []
  let start = 0
  while (start < section.length) {
    let end = Math.min(start + 2800, section.length)
    if (end < section.length) {
      const window = section.slice(start, end)
      const cut = Math.max(window.lastIndexOf('\n\n'), window.lastIndexOf('. '), window.lastIndexOf('\n'))
      if (cut > 1120) end = start + cut + 1
    }
    const passage = section.slice(start, end).trim()
    if (passage) passages.push(passage)
    if (end === section.length) break
    start = end - 400
    const space = section.slice(start, start + 80).search(/\s/)
    if (space >= 0) start += space + 1
  }
  return passages
}

export async function readCorpus(root) {
  const docs = path.join(root, 'docs')
  const sections = []
  async function collect(dir, prefix = 'docs/') {
    for (const entry of (await fs.readdir(dir, { withFileTypes: true })).sort((a,b) => a.name < b.name ? -1 : 1)) {
      if (entry.name.startsWith('.') || /^(private|internal|drafts?)([.-]|$)/i.test(entry.name)) continue
      const source = prefix + entry.name
      const file = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        if (prefix !== 'docs/' || ['model-cards', 'project-knowledge', 'project-postmortems'].includes(entry.name)) {
          await collect(file, source + '/')
        }
        continue
      }
      if (!entry.isFile() || !/\.(md|txt)$/.test(source) || !sourceMatchesScope(source, undefined, '')) continue
      // Fully replaced by the rendered project inventory and cards, or live data tools.
      if (['docs/project-knowledge/portfolio-overview.md',
        'docs/project-knowledge/maintenance-checklist.md'].includes(source)) continue
      const raw = (await fs.readFile(file, 'utf8')).replace(/\r\n/g, '\n')
      const text = raw.replace(/^---\n[\s\S]*?\n---(?:\n|$)/, '')
        .replace(/<!-- BEGIN SYNC:sports-edge-derived -->[\s\S]*?<!-- END SYNC:sports-edge-derived -->/g, '')
      for (const value of text.split(/\n(?=##\s+)/g)) {
        const body = value.trim()
        const title = body.match(/^#{1,6}\s+(.+)$/m)?.[1]?.trim() || entry.name
        if (source === 'docs/project-knowledge/sports-edge/sync-state.md' &&
          !['Ops dashboard', 'Sync metadata'].includes(title)) continue
        const scopes = ['default', 'sports-edge', 'llm-advisor', 'nba-hof', 'matchpoint']
          .filter(scope => sourceMatchesScope(source, scope === 'default' ? undefined : scope, body))
        sections.push({ source, title, scopes, body })
      }
    }
  }
  await collect(docs)
  sections.push(...await siteSections(root))
  const counts = new Map()
  const chunks = []
  for (const { source, title, scopes, body } of sections) {
    const section = counts.get(source) || 0
    counts.set(source, section + 1)
    for (const [part, content] of splitPassages(body).entries()) {
      chunks.push({ id: `${source}#${section}.${part}`, source, title, section, part, scopes,
        content, contentHash: hash(content) })
    }
  }
  return chunks
}

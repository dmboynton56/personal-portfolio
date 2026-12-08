// Read only published HTML and public document uploads. Never index RSC payloads,
// browser state, form fields, API responses, or whole implementation files.
import fs from 'node:fs/promises'
import path from 'node:path'
import { parse } from 'node-html-parser'

const projectScopes = new Set(['matchpoint', 'llm-advisor', 'sports-edge', 'nba-hof'])
const clean = text => text.replace(/\s+/g, ' ').trim()
function renderedText(node) {
  if (!node.tagName) return clean(node.text || '')
  if (['SCRIPT', 'STYLE', 'SVG', 'BUTTON', 'FORM', 'TEMPLATE', 'NOSCRIPT'].includes(node.tagName) ||
      node.hasAttribute('hidden') || node.getAttribute('aria-hidden') === 'true') return ''
  const label = clean(node.childNodes.map(renderedText).join(' '))
  const href = node.getAttribute('href')
  return node.tagName === 'A' && href && /^(https?:\/\/|\/(?!\/)|mailto:|tel:)/.test(href)
    ? label + ' (' + href + ')' : label
}

export async function siteSections(root) {
  const origin = 'https://' + (await fs.readFile(path.join(root, 'CNAME'), 'utf8')).trim()
  const built = path.join(root, '.next/server/app')
  const home = parse(await fs.readFile(path.join(built, 'index.html'), 'utf8'))
  const sections = []
  function add(route, title, content, project) {
    if (!title || !content) return
    sections.push({ source: origin + route, title, body: content,
      scopes: projectScopes.has(project) ? ['default', project] : ['default'] })
  }
  for (const id of ['home', 'work', 'contact']) {
    const el = home.querySelector('#' + id)
    if (el) add('/#' + id, {home: 'Drew Boynton', work: 'Selected flagship projects', contact: 'Contact Drew'}[id], renderedText(el))
  }

  const marked = home.querySelectorAll('[data-rag-card]')
  // Existing deployments use a title and its following description in #work-detail.
  const cards = marked.length ? marked : home.querySelectorAll('#work-detail h3 + p')
    .map(el => el.parentNode).filter(el => el.querySelector('ul, a, span'))
  const titles = []
  for (const card of cards) {
    const copy = marked.length ? card.querySelector('[data-rag-description]') : card
    const title = copy?.querySelector('h2,h3,h4')?.text.trim()
    if (!title) throw new Error('A rendered project card is missing its description or title')
    titles.push(title)
    const id = card.id || 'work-detail'
    const route = '/#' + encodeURIComponent(id)
    const scope = card.querySelector('a[href^="/projects/"]')?.getAttribute('href')?.split('/')[2]
    let body = renderedText(copy)
    if (card.getAttribute('data-rag-card') === 'mancala-ai' || /mancala/i.test(title)) {
      const game = await fs.readFile(path.join(root, 'components/MancalaGame.tsx'), 'utf8')
      const depth = game.match(/\bconst aiDepth\s*=\s*(\d+)\s*;/)?.[1]
      if (!depth || !/new MancalaAI\(aiDepth\)/.test(game)) throw new Error('Review the playable Mancala depth source')
      // Keep any discrepancy explicitly attributed to the display copy.
      body = 'Playable Mancala AI search depth: ' + depth + ' plies. Implementation: https://github.com/dmboynton56/personal-portfolio/blob/main/components/MancalaGame.tsx . Project card text: ' + body
    }
    add(route, title, body, scope)
  }
  if (!titles.length) throw new Error('No rendered homepage project cards found')
  add('/#work-detail', 'Portfolio projects on the homepage', 'Projects in display order: ' + titles.join(' · '))

  const { routes } = JSON.parse(await fs.readFile(path.join(root, '.next/prerender-manifest.json'), 'utf8'))
  for (const route of Object.keys(routes).filter(r => /^\/projects\/[a-z0-9-]+$/.test(r)).sort()) {
    const html = parse(await fs.readFile(path.join(built, route.slice(1) + '.html'), 'utf8'))
    if (html.querySelector('meta[http-equiv="refresh"]')) continue
    const main = html.querySelector('main')
    const heading = main?.querySelector('h1')
    if (!heading) {
      const { status } = JSON.parse(await fs.readFile(path.join(built, route.slice(1) + '.meta'), 'utf8'))
      if (status >= 300 && status < 400) continue
      throw new Error('Expected a rendered case study at ' + route)
    }
    const project = route.split('/')[2]
    const url = route + '/'
    add(url, heading.text, renderedText(heading.parentNode), project)
    for (const section of main.querySelectorAll('section')) {
      const subtitle = section.querySelector('h2')?.text.trim()
      if (!subtitle || /^(Ask the |Live Monitoring Dashboard|Live System Metrics|Season Metrics)/i.test(subtitle)) continue
      const sectionUrl = section.id ? url + '#' + encodeURIComponent(section.id) : url
      const title = heading.text + ' — ' + subtitle
      add(sectionUrl, title, renderedText(section), project)
      if (project === 'personal-portfolio' && subtitle === 'Changelog' && !section.querySelector('ol')) {
        // On the client-rendered version the component fetches this public JSON after hydration.
        const page = await fs.readFile(path.join(root, 'app/projects/personal-portfolio/page.tsx'), 'utf8')
        const limit = page.match(/<ChangelogList\s+limit=\{(\d+)\}/)?.[1]
        if (!limit) throw new Error('Review the number of changelog entries displayed on this page')
        const data = JSON.parse(await fs.readFile(path.join(root, 'public/data/changelog.json'), 'utf8'))
        for (const e of data.entries.slice(0, Number(limit))) {
          add(sectionUrl, title + ' ' + e.version, [e.title, e.version, e.date,
            ...e.groups.flatMap(g => [g.type, ...g.items])].filter(Boolean).join('\n'), project)
        }
      }
    }
  }
  for (const file of await publicFiles(path.join(root, 'public/docs'))) {
    const url = '/docs/' + file.split(path.sep).map(encodeURIComponent).join('/')
    const bytes = await fs.readFile(path.join(root, 'public/docs', file))
    if (/\.pdf$/i.test(file)) {
      const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs')
      const pdf = await getDocument({ data: Uint8Array.from(bytes), isEvalSupported: false, useSystemFonts: false }).promise
      try {
        for (let i = 1; i <= pdf.numPages; i++) {
          const page = await pdf.getPage(i)
          const { items } = await page.getTextContent()
          add(url + '#page=' + i, file + ' page ' + i, clean(items.map(item => item.str).join(' ')))
        }
      } finally { await pdf.destroy() }
    } else add(url, file, bytes.toString('utf8').trim())
  }
  return sections
}

async function publicFiles(dir, prefix = '') {
  const files = []
  const entries = await fs.readdir(dir, { withFileTypes: true }).catch(error => {
    if (error.code === 'ENOENT' && !prefix) return []
    throw error
  })
  for (const e of entries) {
    if (e.name.startsWith('.') || /^(private|internal|drafts?)([.-]|$)/i.test(e.name)) continue
    const name = path.join(prefix, e.name)
    if (e.isDirectory()) files.push(...await publicFiles(path.join(dir, e.name), name))
    else if (e.isFile() && /\.(md|txt|pdf)$/i.test(name)) files.push(name)
  }
  return files.sort()
}

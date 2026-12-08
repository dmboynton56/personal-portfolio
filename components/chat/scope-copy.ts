import type { ChatScope } from '@/lib/chatbot/types'

export type ScopeUICopy = {
  title: string
  subtitle: string
  welcomeMessage: string
  placeholder: string
}

const COPY = {
  default: {
    title: 'Portfolio chat',
    subtitle: 'Answers draw on portfolio sources.',
    welcomeMessage: 'Ask about Drew’s projects, experience, or how to get in touch.',
    placeholder: 'Ask about Drew or his work',
  },
  'sports-edge': {
    title: 'Sports Edge chat',
    subtitle: 'Answers draw on project documentation and available results data.',
    welcomeMessage: 'Ask how a model was built or how it performed.',
    placeholder: 'Ask about Sports Edge',
  },
  'llm-advisor': {
    title: 'LLM Advisor chat',
    subtitle: 'Answers draw on project documentation and available telemetry.',
    welcomeMessage: 'Ask how the paper-trading system makes decisions or how a recent run went.',
    placeholder: 'Ask about LLM Advisor',
  },
  'nba-hof': {
    title: 'Hall of Fame model chat',
    subtitle: 'Answers draw on project documentation. The player search is on the homepage.',
    welcomeMessage: 'Ask about training data, features, or model limitations.',
    placeholder: 'Ask about the Hall of Fame model',
  },
  matchpoint: {
    title: 'MatchPoint chat',
    subtitle: 'Answers draw on project documentation.',
    welcomeMessage: 'Ask how MatchPoint collects jobs, processes resumes, or scores fit.',
    placeholder: 'Ask about MatchPoint',
  },
} satisfies Record<ChatScope, ScopeUICopy>

export function getScopeUICopy(scope: ChatScope): ScopeUICopy {
  return COPY[scope]
}

import { Header } from '@/components/Header'
import { ProfileSection } from '@/components/ProfileSection'
import { FlagshipQuickLinks } from '@/components/FlagshipQuickLinks'
import { WorkSection } from '@/components/WorkSection'
import { ContactSection } from '@/components/ContactSection'
import { PortfolioChatWidget } from '@/components/chat/PortfolioChatWidget'

export default function Page() {
  return (
    <>
      <Header />
      <main>
        <ProfileSection />
        <FlagshipQuickLinks />
        <WorkSection />
        <ContactSection />
      </main>
      <PortfolioChatWidget />
    </>
  )
}

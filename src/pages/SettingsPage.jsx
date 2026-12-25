import { ScoutingTeamCard } from '../components/ScoutingTeamCard'
import { PageHeader } from '../components/ui/PageHeader'
import { AppearanceCard } from '../components/settings/AppearanceCard'
import { DuelsTokensCard } from '../components/settings/DuelsTokensCard'
import { MetafyCard } from '../components/settings/MetafyCard'
import { PlayHubCard } from '../components/settings/PlayHubCard'

export function SettingsPage() {
  return (
    <div className="w-full px-6 py-8">
      <PageHeader title="Settings" description="Configure appearance, integrations, and API tokens." />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-1 lg:order-2 flex flex-col gap-6">
          <AppearanceCard />
          <PlayHubCard />
          <ScoutingTeamCard />
          <MetafyCard />
        </div>
        <DuelsTokensCard className="lg:col-span-2 lg:order-1" />
      </div>
    </div>
  )
}

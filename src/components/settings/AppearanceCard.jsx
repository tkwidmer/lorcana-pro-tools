import { useTheme } from '../../hooks/useTheme'
import { Card } from '../ui/Card'

const THEME_CHOICES = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' },
]

export function AppearanceCard() {
  const { theme, resolvedTheme, setTheme } = useTheme()

  return (
    <Card
      className="p-6"
      title="Appearance"
      description="Choose a color theme. It applies to every page and is remembered on this device."
    >

      <div role="radiogroup" aria-label="Color theme" className="flex flex-wrap gap-2">
        {THEME_CHOICES.map(choice => {
          const isSelected = theme === choice.value
          return (
            <button
              key={choice.value}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => setTheme(choice.value)}
              className={`text-sm font-medium px-4 py-2 rounded border transition-colors ${
                isSelected
                  ? 'border-gray-900 bg-gray-900 text-white'
                  : 'border-gray-300 text-gray-700 hover:border-gray-900'
              }`}
            >
              {choice.label}
            </button>
          )
        })}
      </div>

      {theme === 'system' && (
        <p className="text-xs text-gray-400 mt-3">
          Following your device setting, currently {resolvedTheme}.
        </p>
      )}
    </Card>
  )
}

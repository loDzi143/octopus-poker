import { Check, Monitor, Moon, Sun } from 'lucide-react'
import { useTheme, type ThemePreference } from '../hooks/useTheme'
import Button from './ui/Button'
import { Dropdown, DropdownItem, DropdownLabel } from './ui/Dropdown'

const OPTIONS: { value: ThemePreference; label: string; icon: typeof Sun }[] = [
  { value: 'light', label: 'Светлая', icon: Sun },
  { value: 'dark', label: 'Тёмная', icon: Moon },
  { value: 'system', label: 'Как в системе', icon: Monitor },
]

export default function ThemeToggle() {
  const { theme, preference, setPreference } = useTheme()
  return (
    <Dropdown
      className="min-w-48"
      trigger={
        <Button variant="ghost" size="icon" aria-label="Тема оформления" title="Тема оформления">
          {theme === 'dark' ? <Moon className="h-[18px] w-[18px]" /> : <Sun className="h-[18px] w-[18px]" />}
        </Button>
      }
    >
      <DropdownLabel>Тема</DropdownLabel>
      {OPTIONS.map((o) => (
        <DropdownItem key={o.value} icon={<o.icon />} onSelect={() => setPreference(o.value)} hint={preference === o.value ? <Check className="h-4 w-4 text-primary" /> : undefined}>
          {o.label}
        </DropdownItem>
      ))}
    </Dropdown>
  )
}

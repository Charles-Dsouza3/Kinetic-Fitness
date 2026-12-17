import { Monitor, Moon, Sun } from 'lucide-react'
import { appearanceOptions } from './useAppearance.js'

const icons = { light: Sun, system: Monitor, dark: Moon }

export default function Appearance({ preference, change }) {
  const position = appearanceOptions.findIndex(option => option.value === preference)
  return <fieldset className="appearance">
    <legend className="sr-only">Appearance</legend>
    <span className="appearance-caption" aria-hidden="true">Appearance</span>
    <div className="appearance-options" style={{ '--mode': position }}>
      {appearanceOptions.map(({value, label}) => {
        const Icon = icons[value]
        return <label key={value} title={label}>
          <input type="radio" name="appearance" value={value} checked={preference === value} onChange={event => change(value, event.currentTarget)} aria-label={label} />
          <Icon size={16} strokeWidth={1.8} aria-hidden="true" />
        </label>
      })}
    </div>
  </fieldset>
}

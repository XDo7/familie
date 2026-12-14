import { ChevronDown } from 'lucide-react'

export default function SettingsSection({ title, children }) {
  return <details className="settings-section">
    <summary><h3>{title}</h3><ChevronDown size={20} aria-hidden="true" /></summary>
    <div className="settings-section-content">{children}</div>
  </details>
}

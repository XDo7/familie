import { ChevronDown } from 'lucide-react'

export default function SettingsSection({ title, icon: Icon, children }) {
  return <details className="settings-section">
    <summary><h3>{Icon && <Icon className="section-icon" size={19} aria-hidden="true" />}{title}</h3><ChevronDown size={20} aria-hidden="true" /></summary>
    <div className="settings-section-content">{children}</div>
  </details>
}

import { useTheme } from '../context/ThemeContext.jsx';

export function ThemeToggle({ compact = false }) {
  const { preference, setPreference } = useTheme();
  return (
    <label className={`theme-toggle ${compact ? 'theme-toggle-compact' : ''}`}>
      <span className="theme-toggle-label">Theme</span>
      <select
        aria-label="Color theme"
        value={preference}
        onChange={(event) => setPreference(event.target.value)}
      >
        <option value="system">System</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </label>
  );
}

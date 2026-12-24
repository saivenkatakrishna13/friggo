import { Moon, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useTheme } from '@/theme/useTheme';
import { cn } from '@/lib/utils';

export default function ThemeToggle({ className, showLabel = false }) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';
  const label = isDark ? 'Switch to light theme' : 'Switch to dark theme';

  return (
    <Button
      type="button"
      variant="ghost"
      size={showLabel ? 'sm' : 'icon'}
      onClick={toggleTheme}
      aria-label={label}
      title={label}
      className={cn(
        'group text-muted-foreground transition-colors hover:text-foreground',
        showLabel && 'justify-start',
        className
      )}
    >
      <span
        key={theme}
        className="theme-icon-enter relative inline-flex size-4 items-center justify-center"
        aria-hidden="true"
      >
        {isDark ? (
          <Sun className="size-4 transition-transform duration-200 group-hover:rotate-45" />
        ) : (
          <Moon className="size-4 transition-transform duration-200 group-hover:-rotate-12" />
        )}
      </span>
      {showLabel ? <span>{isDark ? 'Light mode' : 'Dark mode'}</span> : null}
    </Button>
  );
}

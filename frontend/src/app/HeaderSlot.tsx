import { LogOut, Moon, Sun } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button, IconButton } from '@/components/ui';
import { useLocale } from '@/i18n';
import { useSessionStore, useThemeStore } from '@/store';
import { LanguageMenu } from './LanguageMenu';

/** Language switcher, light/dark toggle + sign out, shown in every layout's top bar. */
export function HeaderSlot() {
  const { t } = useLocale();
  const signOut = useSessionStore((s) => s.signOut);
  const user = useSessionStore((s) => s.user);
  const navigate = useNavigate();
  const theme = useThemeStore((s) => s.theme);
  const toggleTheme = useThemeStore((s) => s.toggleTheme);
  const dark = theme === 'dark';
  const leave = async () => {
    try {
      await signOut();
    } finally {
      // Always leave the signed-in area, even if the service call fails
      // (shared school devices must not stay signed in).
      useSessionStore.setState({ user: null, role: null });
      navigate('/login', { replace: true });
    }
  };
  return (
    <div className="flex shrink-0 items-center gap-1 sm:gap-2">
      <LanguageMenu />
      <IconButton
        label={t(dark ? 'a11y.theme.toLight' : 'a11y.theme.toDark')}
        onClick={toggleTheme}
        icon={dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
      />
      {user && (
        <>
          {/* Phones: icon only, so the top bar fits on one line in every language. */}
          <IconButton className="md:hidden" label={t('nav.account.signOut')} icon={<LogOut className="h-5 w-5" />} onClick={leave} />
          <Button variant="ghost" className="hidden md:inline-flex" leftIcon={<LogOut aria-hidden className="h-4 w-4" />} onClick={leave}>
            {t('nav.account.signOut')}
          </Button>
        </>
      )}
    </div>
  );
}

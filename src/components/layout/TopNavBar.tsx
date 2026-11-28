import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import { BrandMark } from '../ui/BrandMark';

export interface NavItem {
  id: string;
  label: string;
}

interface TopNavBarProps {
  navItems: NavItem[];
  activeNavId: string;
  onSelectNav: (id: string) => void;
  onSwitchPortal: () => void;
}

export function TopNavBar({
  navItems,
  activeNavId,
  onSelectNav,
  onSwitchPortal,
}: TopNavBarProps) {
  const { t } = useI18n();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-30 bg-surface/95 backdrop-blur-xs border-b border-line">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-6">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => onSelectNav(navItems[0]?.id ?? 'workspace')}
          className="inline-flex items-center gap-2.5 text-ink hover:text-burgundy transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <BrandMark className="w-6 h-6 text-burgundy shrink-0" />
          <span className="font-display-serif text-xl font-semibold tracking-tight whitespace-nowrap shrink-0">
            {t('brandName')}
          </span>
        </button>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav aria-label="Primary" className="hidden md:flex items-center gap-6">
          {navItems.map((item) => {
            const isActive = item.id === activeNavId;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectNav(item.id)}
                className={`relative py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'text-burgundy'
                    : 'text-muted hover:text-ink'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[17px] h-[2px] bg-burgundy"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onSwitchPortal}
            className="hidden sm:inline-flex items-center justify-center px-4 py-2 min-h-[40px] text-xs font-medium text-ink border border-line bg-canvas hover:border-burgundy hover:text-burgundy rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t('switchPortal')}
          </button>

          <button
            type="button"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="md:hidden inline-flex items-center justify-center w-11 h-11 text-ink hover:text-burgundy rounded-lg cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Responsive Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden bg-surface border-b border-line px-4 py-3 space-y-1">
          {navItems.map((item) => {
            const isActive = item.id === activeNavId;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectNav(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full text-left px-3 py-2.5 min-h-[44px] rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-parchment-card text-burgundy'
                    : 'text-ink hover:bg-canvas'
                }`}
              >
                {item.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onSwitchPortal();
            }}
            className="w-full text-left px-3 py-2.5 min-h-[44px] rounded-lg text-sm font-medium text-burgundy border border-line bg-canvas mt-2 cursor-pointer"
          >
            {t('switchPortal')}
          </button>
        </div>
      )}
    </header>
  );
}

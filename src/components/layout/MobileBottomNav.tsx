import type { ComponentType } from 'react';

export interface MobileBottomNavItem {
  id: string;
  label: string;
  icon: ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
}

interface MobileBottomNavProps {
  items: MobileBottomNavItem[];
  activeId: string;
  onSelect: (id: string) => void;
}

export function MobileBottomNav({ items, activeId, onSelect }: MobileBottomNavProps) {
  if (items.length === 0) return null;

  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-surface/95 backdrop-blur-md border-t border-line"
    >
      <div
        className="grid items-center h-14 px-1"
        style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
      >
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = item.id === activeId;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`flex flex-col items-center justify-center h-full min-h-[44px] px-1 transition-colors cursor-pointer ${
                isActive ? 'text-burgundy' : 'text-muted hover:text-ink'
              }`}
            >
              <Icon className="w-5 h-5 shrink-0" aria-hidden={true} />
              <span className="text-[10px] font-medium tracking-tight mt-0.5 truncate max-w-full">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

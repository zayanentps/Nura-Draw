import React, { useLayoutEffect, useRef } from 'react';

interface ViewportMenuProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  anchorDirection?: 'down' | 'up';
}

/**
 * Scrollable dropdown container that automatically constrains its max-height
 * (and right-edge fit) to the current viewport so tall checklist/dropdown menus
 * can always scroll if they do not fit on screen.
 */
export const ViewportDropdown = React.forwardRef<HTMLDivElement, ViewportMenuProps>(
  ({ children, className = '', style, anchorDirection = 'down', ...rest }, forwardedRef) => {
    const innerRef = useRef<HTMLDivElement | null>(null);

    const setRefs = (node: HTMLDivElement | null) => {
      innerRef.current = node;
      if (typeof forwardedRef === 'function') {
        forwardedRef(node);
      } else if (forwardedRef) {
        (forwardedRef as React.MutableRefObject<HTMLDivElement | null>).current = node;
      }
    };

    useLayoutEffect(() => {
      const el = innerRef.current;
      if (!el) return;

      const updateBounds = () => {
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        // Clear temporary horizontal inline overrides before measuring natural rect
        el.style.right = '';
        const rect = el.getBoundingClientRect();

        const availableH =
          anchorDirection === 'up'
            ? Math.max(140, rect.bottom - 8)
            : Math.max(140, vh - Math.max(8, rect.top) - 8);
        el.style.maxHeight = `${Math.floor(availableH)}px`;
        el.style.overflowY = 'auto';
        el.style.overscrollBehavior = 'contain';

        if (rect.right > vw - 8) {
          if (getComputedStyle(el).position === 'fixed') {
            el.style.left = `${Math.max(8, vw - rect.width - 8)}px`;
          } else {
            el.style.left = 'auto';
            el.style.right = '0px';
          }
        }
      };

      updateBounds();
      window.addEventListener('resize', updateBounds);
      return () => window.removeEventListener('resize', updateBounds);
    }, [anchorDirection]);

    return (
      <div
        ref={setRefs}
        data-viewport-dropdown="true"
        className={className}
        style={{
          maxHeight: 'calc(100vh - 48px)',
          overflowY: 'auto',
          overscrollBehavior: 'contain',
          ...style,
        }}
        {...rest}
      >
        {children}
      </div>
    );
  }
);
ViewportDropdown.displayName = 'ViewportDropdown';

/**
 * Nested flyout submenu rendered with fixed viewport-clamped positioning so it
 * is never clipped by a scrollable parent dropdown and scrolls cleanly when tall.
 */
export const ViewportSubmenu: React.FC<ViewportMenuProps> = ({
  children,
  className = '',
  style,
  ...rest
}) => {
  const elRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    const el = elRef.current;
    if (!el) return;

    const positionSubmenu = () => {
      const anchor = el.parentElement;
      if (!anchor) return;
      const anchorRect = anchor.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const maxH = Math.max(140, vh - 16);

      el.style.position = 'fixed';
      el.style.margin = '0';
      el.style.right = 'auto';
      el.style.bottom = 'auto';
      el.style.maxHeight = `${maxH}px`;
      el.style.overflowY = 'auto';
      el.style.overscrollBehavior = 'contain';
      el.style.zIndex = '999';

      const w = el.offsetWidth || 200;
      const naturalH = Math.min(el.scrollHeight || el.offsetHeight || 200, maxH);

      // Prefer opening to the right edge of the hovered item (0px gap so hover persists)
      let left = anchorRect.right;
      if (left + w > vw - 8) {
        const flippedLeft = anchorRect.left - w;
        left = flippedLeft >= 8 ? flippedLeft : Math.max(8, vw - w - 8);
      }

      let top = anchorRect.top;
      if (top + naturalH > vh - 8) {
        top = Math.max(8, vh - naturalH - 8);
      }

      el.style.left = `${Math.round(left)}px`;
      el.style.top = `${Math.round(top)}px`;
    };

    positionSubmenu();
    const scrollParent = el.parentElement?.closest('[data-viewport-dropdown="true"]');
    scrollParent?.addEventListener('scroll', positionSubmenu, { passive: true });
    window.addEventListener('resize', positionSubmenu);
    return () => {
      scrollParent?.removeEventListener('scroll', positionSubmenu);
      window.removeEventListener('resize', positionSubmenu);
    };
  }, []);

  // Strip absolute/top/bottom/left-full/ml-* placement classes from passed className so
  // fixed viewport-clamped coordinates take precedence without CSS collisions.
  const cleanedClassName = className
    .replace(/\b(absolute|left-full|top-0|bottom-0|ml-0\.5|ml-1|z-50)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return (
    <div
      ref={elRef}
      className={cleanedClassName}
      style={{
        position: 'fixed',
        maxHeight: 'calc(100vh - 16px)',
        overflowY: 'auto',
        overscrollBehavior: 'contain',
        zIndex: 999,
        ...style,
      }}
      {...rest}
    >
      {children}
    </div>
  );
};

import {BRAND_NAME} from '../config/brand';
import {systemText} from "../i18n/core";
import { useSiteLanguage } from "../i18n/react";
import { tx } from "../i18n/core";
import type { MouseEvent } from 'react';

export type SalonBookLogoVariant = 'full' | 'mark';
export type SalonBookLogoTone = 'dark' | 'light';
export type SalonBookLogoSize = 'xs' | 'sm' | 'md' | 'lg';

export interface SalonBookLogoProps {
  /** 'full' renders symbol + "brand" serif wordmark; 'mark' renders only the symbol */
  variant?: SalonBookLogoVariant;
  /** 'dark' (default) uses dark espresso for light backgrounds; 'light' uses warm cream for dark backgrounds */
  tone?: SalonBookLogoTone;
  /** Preset size scale with explicit pixel dimensions to prevent layout shift (CLS) */
  size?: SalonBookLogoSize;
  /** Optional click handler to navigate to the home page; renders an accessible interactive link */
  onNavigateHome?: () => void;
  /** Accessible label for interactive logo or standalone non-decorative mark */
  ariaLabel?: string;
  /** Marks standalone symbol as decorative when adjacent to a heading */
  decorative?: boolean;
  /** Optional subtitle shown below the wordmark on desktop/drawer headers */
  subtitle?: string;
  /** Additional classes for outer wrapper */
  className?: string;
  /** Eager loading by default for navbar/header brand elements */
  loading?: 'eager' | 'lazy';
  /** Optional aria-current attribute for active home link */
  ariaCurrent?: 'page' | undefined;
}

const SIZE_CONFIG: Record<
  SalonBookLogoSize,
  {
    px: number;
    markClass: string;
    gapClass: string;
    textClass: string;
  }
> = {
  xs: {
    px: 22,
    markClass: 'w-[22px] h-[22px]',
    gapClass: 'gap-2',
    textClass: 'text-lg',
  },
  sm: {
    px: 28,
    markClass:'w-7 h-7',
    gapClass: 'gap-2.5',
    textClass: 'text-xl sm:text-2xl',
  },
  md: {
    px: 34,
    markClass: 'w-[30px] h-[30px] sm:w-[34px] h-[30px] sm:h-[34px]',
    gapClass: 'gap-2.5 sm:gap-3',
    textClass: 'text-2xl sm:text-[1.75rem]',
  },
  lg: {
    px: 44,
    markClass: 'w-10 h-10 sm:w-11 sm:h-11',
    gapClass: 'gap-3',
    textClass: 'text-2xl sm:text-3xl',
  },
};

export const SALONBOOK_LOGO_ASSETS: Record<SalonBookLogoTone, string> = {
  dark: '/brand/tirmo-mark.svg',
  light: '/brand/tirmo-mark-light.svg',
};

export const SALONBOOK_HOME_ARIA_LABEL = tx("salon.mf747fd19ef");

export function SalonBookLogo({
  variant = 'full',
  tone = 'dark',
  size = 'md',
  onNavigateHome,
  ariaLabel,
  decorative = false,
  subtitle,
  className = '',
  loading = 'eager',
  ariaCurrent,
}: SalonBookLogoProps) {
  useSiteLanguage();
  const sizeSpec = SIZE_CONFIG[size];
  const src = SALONBOOK_LOGO_ASSETS[tone];
  const isInteractive = typeof onNavigateHome === 'function';
  const hasWordmark = variant === 'full';

  // When rendered alongside the "brand" text, inside an interactive link with aria-label,
  // or explicitly marked decorative, hide the image from screen readers so it is not read twice.
  const isMarkDecorative = hasWordmark || isInteractive || decorative;

  const textColorClass =
    tone === 'light' ? 'text-[color:var(--sb-on-dark)]' : 'text-[color:var(--sb-black)]';
  
  const subtitleColorClass =
    tone === 'light' ? 'text-[color:var(--sb-on-dark)]/75' : 'text-[color:var(--text-muted)]';

  const content = (
    <>
      <img
        src={src}
        alt={isMarkDecorative ? '' : (ariaLabel ?? BRAND_NAME)}
        aria-hidden={isMarkDecorative ? 'true' : undefined}
        width={sizeSpec.px}
        height={Math.round(sizeSpec.px*564/480)}
        loading={loading}
        decoding="async"
        draggable={false}
        data-logo-tone={tone} className="tirmo-logo-mark" style={{width:sizeSpec.px,height:Math.round(sizeSpec.px*564/480)}}
      />
      {hasWordmark && (
        <span className="inline-flex items-baseline gap-2.5 min-w-0">
          <span
            style={{color:tone==='light'?'#F6F3EC':'#1F1E1C'}}
            className={`tirmo-wordmark ${sizeSpec.textClass} font-semibold tracking-tight leading-none ${textColorClass} shrink-0 whitespace-nowrap`}
          >
            {BRAND_NAME.toLowerCase()}
          </span>
          {subtitle && (
            <span
              className={`hidden xl:inline-block text-xs font-medium tracking-wide ${subtitleColorClass} border-l ${
                tone === 'light'
                  ? 'border-[color:var(--sb-border)]'
                  : 'border-[color:var(--sb-border)]'
              } pl-3 truncate`}
            >
              {systemText(subtitle)}
            </span>
          )}
        </span>
      )}
    </>
  );

  if (isInteractive) {
    const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
      if (event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey) return;
      event.preventDefault();
      onNavigateHome();
    };

    return (
      <a
        href="#ana-sehife"
        onClick={handleClick}
        aria-label={ariaLabel ?? tx("salon.mf747fd19ef")}
        aria-current={ariaCurrent}
        className={`sb-logo-link inline-flex items-center ${sizeSpec.gapClass} min-w-0 cursor-pointer ${className}`.trim()}
      >
        {content}
      </a>
    );
  }

  return (
    <span
      className={`inline-flex items-center ${sizeSpec.gapClass} min-w-0 ${className}`.trim()}
    >
      {content}
    </span>
  );
}

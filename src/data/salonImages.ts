import heroSalon640 from '../assets/images/hero_salon_atelier_1794518656277-640.webp';
import heroSalon960 from '../assets/images/hero_salon_atelier_1794518656277-960.webp';
import heroSalon1280 from '../assets/images/hero_salon_atelier_1794518656277-1280.webp';
import heroSalon1376 from '../assets/images/hero_salon_atelier_1794518656277-1376.webp';

import barberLounge640 from '../assets/images/salon_barber_lounge_1794518657158-640.webp';
import barberLounge960 from '../assets/images/salon_barber_lounge_1794518657158-960.webp';
import barberLounge1200 from '../assets/images/salon_barber_lounge_1794518657158-1200.webp';

import beautyStudio640 from '../assets/images/salon_beauty_studio_1794518658754-640.webp';
import beautyStudio960 from '../assets/images/salon_beauty_studio_1794518658754-960.webp';
import beautyStudio1200 from '../assets/images/salon_beauty_studio_1794518658754-1200.webp';

import nailAtelier640 from '../assets/images/salon_nail_atelier_1794518658715-640.webp';
import nailAtelier960 from '../assets/images/salon_nail_atelier_1794518658715-960.webp';
import nailAtelier1200 from '../assets/images/salon_nail_atelier_1794518658715-1200.webp';

import spaSanctuary640 from '../assets/images/salon_spa_sanctuary_1794518657998-640.webp';
import spaSanctuary960 from '../assets/images/salon_spa_sanctuary_1794518657998-960.webp';
import spaSanctuary1200 from '../assets/images/salon_spa_sanctuary_1794518657998-1200.webp';

import type { CoverImageKey } from '../types/salon';

export const SALON_IMAGES: Record<CoverImageKey, string> = {
  heroAtelier: heroSalon960,
  barberLounge: barberLounge960,
  beautyStudio: beautyStudio960,
  nailAtelier: nailAtelier960,
  spaSanctuary: spaSanctuary960,
};

export function getGalleryForCoverKey(key: CoverImageKey): string[] {
  const primary = SALON_IMAGES[key] ?? SALON_IMAGES.heroAtelier;
  const secondary =
    key === 'heroAtelier' ? SALON_IMAGES.beautyStudio : SALON_IMAGES.heroAtelier;
  const tertiary =
    key === 'spaSanctuary' ? SALON_IMAGES.nailAtelier : SALON_IMAGES.spaSanctuary;
  return [primary, secondary, tertiary];
}

const HERO_SRCSET = `${heroSalon640} 640w, ${heroSalon960} 960w, ${heroSalon1280} 1280w, ${heroSalon1376} 1376w`;
const BARBER_SRCSET = `${barberLounge640} 640w, ${barberLounge960} 960w, ${barberLounge1200} 1200w`;
const BEAUTY_SRCSET = `${beautyStudio640} 640w, ${beautyStudio960} 960w, ${beautyStudio1200} 1200w`;
const NAIL_SRCSET = `${nailAtelier640} 640w, ${nailAtelier960} 960w, ${nailAtelier1200} 1200w`;
const SPA_SRCSET = `${spaSanctuary640} 640w, ${spaSanctuary960} 960w, ${spaSanctuary1200} 1200w`;

export const LOCAL_IMAGE_SRCSETS: Record<string, string> = {
  [heroSalon640]: HERO_SRCSET,
  [heroSalon960]: HERO_SRCSET,
  [heroSalon1280]: HERO_SRCSET,
  [heroSalon1376]: HERO_SRCSET,
  [barberLounge640]: BARBER_SRCSET,
  [barberLounge960]: BARBER_SRCSET,
  [barberLounge1200]: BARBER_SRCSET,
  [beautyStudio640]: BEAUTY_SRCSET,
  [beautyStudio960]: BEAUTY_SRCSET,
  [beautyStudio1200]: BEAUTY_SRCSET,
  [nailAtelier640]: NAIL_SRCSET,
  [nailAtelier960]: NAIL_SRCSET,
  [nailAtelier1200]: NAIL_SRCSET,
  [spaSanctuary640]: SPA_SRCSET,
  [spaSanctuary960]: SPA_SRCSET,
  [spaSanctuary1200]: SPA_SRCSET,
};

export const LOCAL_IMAGE_DIMENSIONS: Record<string, { width: number; height: number }> = {
  [heroSalon640]: { width: 1376, height: 768 },
  [heroSalon960]: { width: 1376, height: 768 },
  [heroSalon1280]: { width: 1376, height: 768 },
  [heroSalon1376]: { width: 1376, height: 768 },
  [barberLounge640]: { width: 1200, height: 896 },
  [barberLounge960]: { width: 1200, height: 896 },
  [barberLounge1200]: { width: 1200, height: 896 },
  [beautyStudio640]: { width: 1200, height: 896 },
  [beautyStudio960]: { width: 1200, height: 896 },
  [beautyStudio1200]: { width: 1200, height: 896 },
  [nailAtelier640]: { width: 1200, height: 896 },
  [nailAtelier960]: { width: 1200, height: 896 },
  [nailAtelier1200]: { width: 1200, height: 896 },
  [spaSanctuary640]: { width: 1200, height: 896 },
  [spaSanctuary960]: { width: 1200, height: 896 },
  [spaSanctuary1200]: { width: 1200, height: 896 },
};

export const IMAGE_SIZES = {
  hero: '(max-width: 639px) calc(100vw - 3rem), (max-width: 1023px) calc(100vw - 5rem), (max-width: 1279px) calc((100vw - 8.5rem) / 2), 490px',
  categoryShowcase: '(max-width: 1023px) 90vw, 1000px',
  salonCard: '(max-width: 767px) calc(100vw - 3rem), (max-width: 1023px) calc((100vw - 7rem) / 2), 405px',
  profileMainGallery: '(max-width: 639px) calc(100vw - 2rem), (max-width: 1023px) calc(100vw - 3rem), 960px',
  profileThumbGallery: '(max-width: 1023px) calc((100vw - 3.5rem) / 3), 295px',
  staffPortrait: '48px',
  registrationOption: '(max-width: 639px) calc(100vw - 4rem), (max-width: 1023px) 30vw, 220px',
  photoManagerPreview: '112px',
} as const;



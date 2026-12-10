import {LanguageProvider} from './i18n/react';
import 'lenis/dist/lenis.css';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import './styles/forest.css';
import './styles/sketch.css';
import './styles/discovery-refresh.css';
import './styles/liquid-buttons.css';
import './styles/dark-theme.css';
import {installSiteTheme} from './utils/siteTheme';
import { installLiquidButtons } from './utils/liquidButtons';

const removeSiteTheme=installSiteTheme();
if(import.meta.hot)import.meta.hot.dispose(removeSiteTheme);

createRoot(document.getElementById('root')!).render(<LanguageProvider><App /></LanguageProvider>);
const removeLiquidButtons = installLiquidButtons();
if (import.meta.hot) import.meta.hot.dispose(removeLiquidButtons);

// Load brand fonts without blocking the first visible page on a slow connection.
const brandFonts = document.querySelector<HTMLLinkElement>('link[data-sb-fonts]');
if (brandFonts) {
  const enable = () => {
    brandFonts.media = 'all';
  };
  brandFonts.addEventListener('load', enable, {once: true});
  if (brandFonts.sheet) enable();
}

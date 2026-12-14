import {useSiteLanguage} from '../i18n/react';
import {tx} from '../i18n/core';
/** Suspense owns the lifetime: this disappears as soon as the page is ready. */
export function RoutePageLoader(){
 useSiteLanguage();
 return <section className="sk-route-loader" role="status" aria-live="polite" aria-busy="true">
  <div className="sk-route-loader-content">
   <div className="sk-route-loader-symbol" aria-hidden="true">
    <span className="sk-route-loader-ring"/>
    <span className="sk-route-loader-mark">
     <span className="sk-route-loader-door is-left"/>
     <span className="sk-route-loader-door is-right"/>
    </span>
   </div>
   <p>{tx('common.mdf0e06e774')}</p>
  </div>
 </section>;
}

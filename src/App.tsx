import {TirmoEntrance} from './components/TirmoEntrance';
import {OwnerWelcomePage} from './components/OwnerWelcomePage';
import {FavoriteSalonsPage} from './components/FavoriteSalonsPage';
import {Button} from './components/ui/Button.jsx';
import { i18n } from './i18n/core';
import { useSiteLanguage } from "./i18n/react";
import { tx } from "./i18n/core";
import { ChatWidgetLauncher } from './components/ChatWidgetLauncher';
import { SmoothScroll } from './components/SmoothScroll';
import { RouteTransition } from './components/RouteTransition';
import { RouteScrollReset } from './components/RouteScrollReset';
import { PageLoadBoundary } from './components/PageLoadBoundary';
import { MotionEnhancer } from './components/MotionEnhancer';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { publicCatalogSalons } from './utils/publicCatalog';
import { Footer } from './components/Footer';
import { HomePage } from './components/HomePage';
import {CustomerNavigation} from './components/CustomerNavigation';
import { Navbar } from './components/Navbar';
import {RoutePageLoader} from './components/RoutePageLoader';
import {SalonBookLogo} from './components/SalonBookLogo';
import { FirebaseProvider, useFirebase } from './context/FirebaseContext';
import type { AppView, SalonFilterState } from './types/salon';
import { appViewToHash, parseHashToAppView } from './utils/customerProfile';
import { extractLocationOptions } from './utils/salonFilters';

const UiKitPage=lazy(()=>import('./components/UiKitPage').then(module=>({default:module.UiKitPage})));
const AboutPage = lazy(() => import('./components/AboutPage').then(module => ({ default: module.AboutPage })));
const SalonOwnersPage = lazy(() => import('./components/SalonOwnersPage').then(module => ({ default: module.SalonOwnersPage })));
const AdminDashboardPage = lazy(() => import('./components/AdminDashboardPage').then(module => ({ default: module.AdminDashboardPage })));
const CustomerProfilePage = lazy(() => import('./components/CustomerProfilePage').then(module => ({ default: module.CustomerProfilePage })));
const DirectoryPage = lazy(() => import('./components/DirectoryPage').then(module => ({ default: module.DirectoryPage })));
const LoginPage = lazy(() => import('./components/LoginPage').then(module => ({ default: module.LoginPage })));
const OwnerDashboardPage=lazy(()=>import('./components/OwnerDashboardPage').then(module=>({default:module.OwnerDashboardPage})));
const MySalonsPage = lazy(() => import('./components/MySalonsPage').then(module => ({ default: module.MySalonsPage })));
const StaffProfilePage = lazy(() => import('./components/StaffProfilePage').then(module => ({ default: module.StaffProfilePage })));
const SalonProfilePage = lazy(() => import('./components/SalonProfilePage').then(module => ({ default: module.SalonProfilePage })));
const SalonRegistrationPage = lazy(() => import('./components/SalonRegistrationPage').then(module => ({ default: module.SalonRegistrationPage })));

const DEFAULT_FILTERS: SalonFilterState = {
  query: '',
  category: 'all',
  unisexOnly: false,
  location: 'all',
  onlyOpenNow: false,
  sortBy: 'recommended',
};

function SalonBookShell() {
  useSiteLanguage();
  const {
    user,authReady,customerProfile,profileLoading,profileError,isAdmin,adminCheckLoading,ownerSalons,
    approvedSalons,
    approvedSalonsLoading,
    approvedSalonsError,
  } = useFirebase();
  const [currentView, setCurrentView] = useState<AppView>(() =>
    typeof window !== 'undefined'
      ? parseHashToAppView(window.location.hash)
      : { name: 'home' }
  );
  const [entrancePending, setEntrancePending] = useState(() => currentView.name === 'home');
  const showEntrance = entrancePending && currentView.name === 'home';
  const [navigationEpoch, setNavigationEpoch] = useState(0);
  const [filters, setFilters] = useState<SalonFilterState>(DEFAULT_FILTERS);

  useEffect(() => {
    const previous = window.history.scrollRestoration;
    window.history.scrollRestoration = 'manual';
    return () => {
      window.history.scrollRestoration = previous;
    };
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      setEntrancePending(false);
      setCurrentView(parseHashToAppView(window.location.hash));
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const publicSalons = useMemo(() => publicCatalogSalons(approvedSalons), [i18n.language, approvedSalons]);

  const locationOptions = useMemo(
    () => extractLocationOptions(publicSalons),
    [i18n.language, publicSalons]
  );

  const pendingSignInRoute = useRef(false);
  const handleNavigate = useCallback((view: AppView) => {
    pendingSignInRoute.current = false;
    if (view.name === 'directory') {
      setFilters({
        ...DEFAULT_FILTERS,
        category: view.initialCategory ?? 'all',
        query: view.initialQuery ?? '',
        location: view.initialLocation ?? 'all',
      });
    }
    setNavigationEpoch(value => value + 1);
    setCurrentView(view);
    const nextHash = appViewToHash(view);
    if (window.location.hash !== nextHash) {
      window.history.pushState(null, '', nextHash);
    }
  }, []);

  const routedAccount=useRef<string|null>(null);
  useEffect(()=>{
    if(!user){routedAccount.current=null;return;}
    if(!authReady||profileLoading||profileError||adminCheckLoading||customerProfile?.uid!==user.uid||routedAccount.current===user.uid)return;
    routedAccount.current=user.uid;
    if(pendingSignInRoute.current||currentView.name==='login')handleNavigate({name:isAdmin?'admin':customerProfile.role==='salon_owner'?'ownerDashboard':customerProfile.age===undefined?'customerProfile':'directory'});
  },[user,authReady,profileLoading,profileError,adminCheckLoading,customerProfile,isAdmin,currentView.name,handleNavigate,navigationEpoch]);
  const handleAuthComplete=useCallback(()=>{
    if(user&&customerProfile?.uid===user.uid&&!profileLoading&&!profileError&&!adminCheckLoading){routedAccount.current=user.uid;handleNavigate({name:isAdmin?'admin':customerProfile.role==='salon_owner'?'ownerDashboard':customerProfile.age===undefined?'customerProfile':'directory'});}
    else{routedAccount.current=null;handleNavigate({name:'home'});pendingSignInRoute.current=true;}
  },[user,customerProfile,profileLoading,profileError,adminCheckLoading,isAdmin,handleNavigate]);
  const showOwner=Boolean(user&&authReady&&(
    (!profileLoading&&!profileError&&customerProfile?.uid===user.uid&&customerProfile?.role==='salon_owner')||
    ownerSalons.some(salon=>salon.ownerUid===user.uid&&!salon.isDemo)
  ));
  // Guests get the same always-visible bottom navigation as signed-in customers,
  // so no core destination is hidden behind the hamburger menu.
  const customerWorkspace=!showOwner&&!isAdmin&&['home','directory','profile','favorites','customerProfile','account','about','login'].includes(currentView.name);

  const handleOpenSalon = useCallback((slug: string) => {
    handleNavigate({ name: 'profile', salonSlug: slug });
  }, [handleNavigate]);

  const isSalonView = currentView.name === 'profile' || currentView.name === 'staffProfile';
  const matchedSalon =
    isSalonView
      ? publicSalons.find((s) => s.slug === currentView.salonSlug) ?? null
      : null;
  const isWaitingForApprovedProfile =
    isSalonView && !matchedSalon && approvedSalonsLoading;
  const activeSalon = matchedSalon;

  return (
    <div data-design="forest" data-layout="sketch" data-view={showEntrance ? 'directory' : currentView.name} data-customer-navigation={customerWorkspace} className="sb-app-shell min-h-screen flex flex-col">
      <SmoothScroll />
      <MotionEnhancer />
      {showEntrance && <TirmoEntrance onDismiss={() => setEntrancePending(false)}
        name={user ? (customerProfile?.uid === user.uid ? customerProfile.displayName.trim() : '') || user.displayName?.trim() : undefined}
        onBrowse={() => handleNavigate({name: 'directory'})}
        onLogin={authReady && !user ? () => handleNavigate({name: 'login'}) : undefined} />}
      <Navbar showOwner={showOwner} currentView={currentView} onNavigate={handleNavigate} />

      <main className="flex-1 sb-page-transition" key={appViewToHash(currentView)}>
        <PageLoadBoundary key={appViewToHash(currentView)}>
        <Suspense
          fallback={<RoutePageLoader/>}
        >
        <RouteScrollReset routeKey={appViewToHash(currentView) + ':' + navigationEpoch} />
        <RouteTransition key={appViewToHash(currentView)} />
        {currentView.name === 'uiKit' && <UiKitPage/>}
        {currentView.name === 'home' && !showEntrance && (
          <HomePage showOwner={showOwner}
            approvedSalonsLoading={approvedSalonsLoading}
            approvedSalonsError={approvedSalonsError}
            approvedSalons={publicSalons}
            locationOptions={locationOptions}
            onNavigate={handleNavigate}
            onOpenSalon={handleOpenSalon}
            onLoginSuccess={handleAuthComplete}
          />
        )}

        {(showEntrance || currentView.name === 'directory') && (
          <DirectoryPage
            backdropOnly={showEntrance}
            approvedSalons={publicSalons}
            approvedSalonsLoading={approvedSalonsLoading}
            approvedSalonsError={approvedSalonsError}
            locationOptions={locationOptions}
            filters={filters}
            onFiltersChange={setFilters}
            onResetFilters={() => setFilters(DEFAULT_FILTERS)}
            onOpenSalon={handleOpenSalon}
            onNavigate={handleNavigate}
          />
        )}

        {isWaitingForApprovedProfile && (
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
            <div
              role="status"
              aria-live="polite"
              className="bg-[#FDFBF7] border border-[#392B26]/12 rounded-md p-10 text-center space-y-3"
            >
              <SalonBookLogo
                variant="mark"
                tone="dark"
                size="md"
                decorative
                className="justify-center"
              />
              <p className="text-sm font-semibold text-[#392B26]">
                {tx("common.m12614bc0f7")}</p>
              <p className="text-xs text-[#65554F]">
                {tx("common.mac8c1e2424")}</p>
            </div>
          </div>
        )}

        {isSalonView && !isWaitingForApprovedProfile && !activeSalon && (
          <section className="sb-container py-16 space-y-5">
            <h1 className="sb-display text-4xl">{tx("common.m05ed230c70")}</h1>
            <p role={approvedSalonsError ? 'alert' : undefined} className="text-sm text-[#65554F]">{approvedSalonsError ?? tx("common.m189e063a99")}</p>
            <Button type="button" className="sb-button-primary" onClick={() => handleNavigate({ name: 'directory' })}>{tx("common.mfb51dccd4b")}</Button>
          </section>
        )}

        {currentView.name==='staffProfile' && activeSalon && (
          <StaffProfilePage salon={activeSalon} staffId={currentView.staffId} onNavigate={handleNavigate}/>
        )}

        {currentView.name === 'profile' && activeSalon && (
          <SalonProfilePage
            key={JSON.stringify([activeSalon.id,currentView.repeat?.id,currentView.initialDateIso,currentView.initialTime,currentView.initialStaffId,currentView.initialServiceId])}
            salon={activeSalon}
            repeat={currentView.repeat}
            initialDateIso={currentView.initialDateIso}
            initialTime={currentView.initialTime}
            initialStaffId={currentView.initialStaffId}
            initialServiceId={currentView.initialServiceId}
            approvedSalons={publicSalons}
            onSelectSalon={handleOpenSalon}
            onBackToDirectory={() => handleNavigate({ name: 'directory' })}
            onNavigate={handleNavigate}
          />
        )}

        {currentView.name==='favorites'&&<FavoriteSalonsPage salons={publicSalons} loading={approvedSalonsLoading} error={approvedSalonsError}
          onOpenSalon={handleOpenSalon} onBrowse={()=>handleNavigate({name:'directory'})}/>}

        {currentView.name === 'forSalonOwners' && <SalonOwnersPage />}
        {currentView.name === 'registerSalon' && (
          <SalonRegistrationPage onNavigate={handleNavigate} />
        )}

        {currentView.name==='ownerWelcome'&&<OwnerWelcomePage submission={currentView.submission} onNavigate={handleNavigate}/>}

        {currentView.name === 'ownerDashboard' && <OwnerDashboardPage onNavigate={handleNavigate}/>}

        {currentView.name === 'mySalons' && (
          <MySalonsPage onNavigate={handleNavigate} />
        )}

        {currentView.name === 'admin' && (
          <AdminDashboardPage onNavigate={handleNavigate} />
        )}

        {currentView.name === 'login' && (
          <LoginPage
            onNavigate={handleNavigate}
            onLoginSuccess={handleAuthComplete}
          />
        )}

        {(currentView.name === 'customerProfile' ||
          currentView.name === 'account') && (
          <CustomerProfilePage onNavigate={handleNavigate} viewTab={currentView.name==='customerProfile'&&currentView.tab==='bookings'?'bookings':'profile'}/>
        )}

        {currentView.name === 'about' && (
          <AboutPage showOwner={showOwner} onNavigate={handleNavigate} />
        )}
        </Suspense>
        </PageLoadBoundary>
      </main>

      <Footer showOwner={showOwner} onNavigate={handleNavigate} />
      {customerWorkspace&&<CustomerNavigation currentView={currentView} onNavigate={handleNavigate} guest={!user}/>}
      <ChatWidgetLauncher showOwner={showOwner} currentView={currentView} onNavigate={handleNavigate} scope={user?.uid ?? 'guest'} />
    </div>
  );
}

export default function App() {
  useSiteLanguage();
  return (
    <FirebaseProvider>
      <SalonBookShell />
    </FirebaseProvider>
  );
}


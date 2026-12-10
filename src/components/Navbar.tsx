import {SiteThemeButton} from './SiteThemeButton';
import {memo,useEffect,useRef,useState,type ReactNode,type Ref} from 'react';
import {createPortal} from 'react-dom';
import {AnimatePresence,motion,useIsPresent} from 'motion/react';
import {MOTION_EASE,MOTION_SMALL,MOTION_OFFSET} from '../config/motion';
import {ArrowRight,ShieldCheck,Home,Search,CalendarDays,Store,UserRound,Info,MessageCircle,ChevronDown,Scissors} from 'lucide-react';
import {FOOTER_LINKS} from '../config/footerLinks';
import {Button} from './ui/Button.jsx';
import {LanguageSwitcher} from './LanguageSwitcher';
import {SalonBookLogo} from './SalonBookLogo';
import {CustomerNavigation} from './CustomerNavigation';
import {useFirebase} from '../context/FirebaseContext';
import {canShowAdminNavButton} from '../utils/adminDashboard';
import {useSiteLanguage} from '../i18n/react';
import {tx} from '../i18n/core';
import {useModalScrollLock} from '../hooks/useModalScrollLock';
import {useMotionPreference} from '../hooks/useMotionPreference';
import {scrollPageTo} from '../utils/scrollController';
import type {AppView} from '../types/salon';
import {SALON_CATEGORY_OPTIONS} from '../utils/salonCategories';
const sections=[{id:'featured-salons',key:'navHero.salons'},{id:'how-it-works',key:'navHero.how'},{id:'salon-owners',key:'navHero.owners'},{id:'faq',key:'navHero.faq'}];

function MegaNavigation({mobile=false,showOwner=false,active,onNavigate,onSection}:{
 mobile?:boolean;
 showOwner?:boolean;
 active?:string;
 onNavigate:(view:AppView)=>void;
 onSection:(id:string)=>void;
}){
 const root=useRef<HTMLDivElement>(null);
 function close(except?:HTMLDetailsElement){
  root.current?.querySelectorAll<HTMLDetailsElement>('details[open]').forEach(item=>{if(item!==except)item.open=false;});
 }
 useEffect(()=>{
  const outside=(event:PointerEvent)=>{if(event.target instanceof Node&&!root.current?.contains(event.target))close();};
  document.addEventListener('pointerdown',outside);
  return()=>document.removeEventListener('pointerdown',outside);
 },[]);
 function action(run:()=>void){close();run();}
 const groups=[
  {id:'salons',label:tx('navHero.salons'),active:['featured-salons'],content:<>
   <Button variant="ghost" iconLeft={Search} onClick={()=>action(()=>onNavigate({name:'directory'}))}>{tx('sketch.showSalons')}</Button>
   {SALON_CATEGORY_OPTIONS.map(category=><Button key={category.value} variant="ghost" iconLeft={Scissors} onClick={()=>action(()=>onNavigate({name:'directory',initialCategory:category.value}))}>{category.label}</Button>)}
  </>},
  {id:'owners',label:tx('navHero.owners'),active:['salon-owners'],content:<>
   <Button variant="ghost" iconLeft={Info} onClick={()=>action(()=>onSection('salon-owners'))}>{tx('navHero.owners')}</Button>
   <Button variant="ghost" iconLeft={Store} onClick={()=>action(()=>onNavigate({name:'registerSalon'}))}>{tx('nav.m776d1595ef')}</Button>
  </>},
  {id:'faq',label:tx('navHero.faq'),active:['how-it-works','faq'],content:<>
   <Button variant="ghost" iconLeft={Info} onClick={()=>action(()=>onSection('how-it-works'))}>{tx('navHero.how')}</Button>
   <Button variant="ghost" iconLeft={Info} onClick={()=>action(()=>onSection('faq'))}>{tx('navHero.faq')}</Button>
   <Button as="a" variant="ghost" iconLeft={MessageCircle} href={FOOTER_LINKS.whatsapp} target="_blank" rel="noopener noreferrer" onClick={()=>close()}>{tx('whatsappContact')}</Button>
  </>},
 ];
 return <div ref={root} className={`tirmo-mega-nav${mobile?' is-mobile':''}`} onBlur={event=>{
  if(!event.currentTarget.contains(event.relatedTarget))close();
 }} onKeyDown={event=>{
  if(event.key!=='Escape')return;
  const current=root.current?.querySelector<HTMLDetailsElement>('details[open]');
  if(!current)return;
  event.preventDefault();
  event.stopPropagation();
  close();
  current.querySelector('summary')?.focus();
 }}>
  {groups.filter(group=>showOwner||group.id!=='owners').map(group=><details key={group.id} onToggle={event=>{if(event.currentTarget.open)close(event.currentTarget);}}>
   <summary data-current={Boolean(active&&group.active.includes(active)) || undefined}>{group.label}<ChevronDown size={15} aria-hidden="true"/></summary>
   <div className="tirmo-mega-panel">{group.content}</div>
  </details>)}
 </div>;
}
function NavigationPanel({children,panelRef,reduced,label}:{children:ReactNode;panelRef:Ref<HTMLElement>;reduced:boolean;label:string}){
 const present=useIsPresent();
 return <motion.nav ref={panelRef} id="navhero-menu" className="sb-navhero-menu sb-container" aria-label={label} aria-hidden={!present} inert={!present} data-lenis-prevent initial={{opacity:0,y:reduced?0:-MOTION_OFFSET}} animate={{opacity:1,y:0}} exit={{opacity:0,y:reduced?0:-MOTION_OFFSET}} transition={{duration:reduced?0:MOTION_SMALL,ease:MOTION_EASE}}>{children}</motion.nav>;
}
export const Navbar=memo(function Navbar({currentView,onNavigate,showOwner=false}:{showOwner?:boolean;currentView:AppView;onNavigate:(view:AppView)=>void}){
 useSiteLanguage();const reduced=useMotionPreference();const {user,authReady,isAdmin,adminCheckLoading,customerProfile,profileLoading,profileError}=useFirebase();
 const [scrolled,setScrolled]=useState(false);
 const [menuHost,setMenuHost]=useState<HTMLElement|null>(null);
 useEffect(()=>{setMenuHost(document.querySelector<HTMLElement>('.sb-app-shell')??document.body);},[]);
 const [open,setOpen]=useState(false),[active,setActive]=useState(''),[pending,setPending]=useState<string|null>(null);const menuRef=useRef<HTMLButtonElement>(null);const panelRef=useRef<HTMLElement>(null);
 useModalScrollLock(open);
 const authTarget:AppView=user?{name:'customerProfile'}:{name:'login'};const authLabel=user?tx('common.m6f229e7ae2'):tx('nav.m2e157a51ec');
 const avatarUid = user?.emailVerified ? user.uid : undefined;
 const [avatar, setAvatar] = useState<{uid:string;src:string}|null>(null);
 useEffect(() => {
  if (!avatarUid) return;
  return subscribeProfilePhoto(avatarUid, src => setAvatar(src ? {uid:avatarUid,src} : null), () => setAvatar(null));
 }, [avatarUid]);
 const admin=canShowAdminNavButton({authReady,isAuthenticated:Boolean(user),isAdmin,adminCheckLoading});
 // Display only existing verified context data; this never grants permissions.
 const profileMatches=Boolean(user&&customerProfile?.uid===user.uid);
 const roleKey=!user||!authReady||adminCheckLoading?null:admin?'admin':!profileLoading&&!profileError&&profileMatches&&(customerProfile?.role==='salon_owner'||customerProfile?.role==='customer')?customerProfile.role:null;
 const canOpenOwnerPanel=Boolean(user&&authReady&&!profileLoading&&!profileError&&profileMatches&&customerProfile?.role==='salon_owner');
 const customerNavigation=Boolean(profileMatches&&!profileLoading&&!profileError&&customerProfile?.role==='customer'&&!admin);
 const roleBadge=()=>roleKey?<span className="sb-account-role-badge" data-account-role={roleKey}>{tx('accountRole.'+roleKey)}</span>:null;
 useEffect(()=>{setOpen(false);},[currentView.name]);
 useEffect(()=>{let frame=0;const update=()=>{frame=0;setScrolled(window.scrollY>24);};const scroll=()=>{if(!frame)frame=requestAnimationFrame(update);};update();window.addEventListener('scroll',scroll,{passive:true});return()=>{window.removeEventListener('scroll',scroll);cancelAnimationFrame(frame);};},[]);
 useEffect(()=>{
  if(!open)return;
  const frame=requestAnimationFrame(()=>panelRef.current?.querySelector<HTMLElement>('a[href],button:not(:disabled)')?.focus());
  const outside=(event:PointerEvent)=>{const target=event.target;if(target instanceof Node&&!panelRef.current?.contains(target)&&!menuRef.current?.contains(target)){setOpen(false);if(target instanceof Element&&target.closest('.sb-navhero-backdrop')){event.preventDefault();menuRef.current?.focus();}}};
  const focusOutside=(event:FocusEvent)=>{const target=event.target;if(target instanceof Node&&!panelRef.current?.contains(target)&&!menuRef.current?.contains(target))setOpen(false);};
  const close=(event:KeyboardEvent)=>{if(event.key==='Escape'){event.preventDefault();setOpen(false);menuRef.current?.focus();}};
  document.addEventListener('pointerdown',outside);document.addEventListener('focusin',focusOutside);window.addEventListener('keydown',close);
  return()=>{cancelAnimationFrame(frame);document.removeEventListener('pointerdown',outside);document.removeEventListener('focusin',focusOutside);window.removeEventListener('keydown',close);};
 },[open]);
 useEffect(()=>{
  if(currentView.name!=='home'){setActive('');return;}
  let frame=0;
  const update=()=>{frame=0;const line=(document.querySelector('header.sb-navhero')?.getBoundingClientRect().height??72)+32;
   const targets=sections.map(section=>document.getElementById(section.id)).filter((el):el is HTMLElement=>Boolean(el));
   const current=targets.find(el=>{const rect=el.getBoundingClientRect();return rect.top<=line&&rect.bottom>line;});
   setActive(current?.id??'');
  };
  const schedule=()=>{if(!frame)frame=requestAnimationFrame(update);};
  const mutations=new MutationObserver(schedule);const root=document.querySelector('main');if(root)mutations.observe(root,{childList:true,subtree:true});
  window.addEventListener('scroll',schedule,{passive:true});window.addEventListener('resize',schedule);schedule();
  return()=>{cancelAnimationFrame(frame);mutations.disconnect();window.removeEventListener('scroll',schedule);window.removeEventListener('resize',schedule);};
 },[currentView.name]);
 useEffect(()=>{const desktop=window.matchMedia('(min-width: 1025px)');const close=()=>{if(desktop.matches)setOpen(false);};desktop.addEventListener('change',close);return()=>desktop.removeEventListener('change',close);},[]);
 useEffect(()=>{if(!pending||!['home','about'].includes(currentView.name))return;window.dispatchEvent(new CustomEvent('sb-home-section',{detail:pending}));let frame=0,done=false;const root=document.querySelector('main')??document.body;
 const go=()=>{const el=document.getElementById(pending);if(!el||done)return;const waiting=Array.from(root.querySelectorAll('[data-home-section]')).some(section=>Boolean(section.compareDocumentPosition(el)&Node.DOCUMENT_POSITION_FOLLOWING)&&section.querySelector('.sb-section-placeholder'));if(waiting)return;done=true;observer.disconnect();frame=requestAnimationFrame(()=>{frame=requestAnimationFrame(()=>{const header=document.querySelector('header.sb-navhero');const offset=(header?.getBoundingClientRect().height??72)+16;el.style.scrollMarginTop=offset+'px';el.setAttribute('tabindex','-1');el.focus({preventScroll:true});scrollPageTo(Math.max(0,el.getBoundingClientRect().top+window.scrollY-offset),!reduced);setActive(pending);setPending(null);});});};const observer=new MutationObserver(go);observer.observe(root,{childList:true,subtree:true});go();const timeout=setTimeout(()=>setPending(null),10000);return()=>{clearTimeout(timeout);cancelAnimationFrame(frame);observer.disconnect();};},[pending,currentView.name,reduced]);
 const navigate=(view:AppView)=>{setOpen(false);setPending(null);onNavigate(view);};
 const sectionLink=(id:string)=>{if(id==='featured-salons'){navigate({name:'directory'});return;}setOpen(false);setPending(id);if(currentView.name!=='about')onNavigate({name:'about'});};
 return <header data-scroll-owned="react" className={'sb-navhero'+(scrolled?' sb-nav-scrolled':'')}><div className="sb-container sb-navhero-row"><a href="#ana-sehife" onClick={e=>{e.preventDefault();navigate({name:'home'});}} aria-label={tx('salon.mf747fd19ef')} className="sb-navhero-brand"><SalonBookLogo size="sm"/></a><div className="sb-navhero-links">{customerNavigation?<CustomerNavigation mobileOnly={false} currentView={currentView} onNavigate={navigate}/>:<nav className="sb-public-desktop-nav" aria-label={tx('nav.m717b9aad81')}><MegaNavigation showOwner={showOwner} active={['directory','profile'].includes(currentView.name)?'featured-salons':active} onNavigate={navigate} onSection={sectionLink}/></nav>}</div><div className="sb-navhero-actions"><Button as="a" variant="secondary" iconOnly iconLeft={MessageCircle} className="tirmo-nav-whatsapp" href={FOOTER_LINKS.whatsapp} target="_blank" rel="noopener noreferrer" title={tx("whatsappContact")} aria-label={tx("whatsappContact")}/><LanguageSwitcher/>{user?<Button variant="ghost" className="sb-account-profile-link" aria-label={authLabel} onClick={()=>navigate(authTarget)}><span className="sb-nav-avatar" aria-hidden="true">{avatar && avatar.uid===avatarUid?<img src={avatar.src} alt="" width={34} height={34}/>:<UserRound size={19}/>}</span></Button>:<span className="sb-desktop-login"><Button flip variant="secondary" onClick={()=>navigate({name:'login'})}>{tx('nav.m2e157a51ec')}</Button></span>}<Button variant="primary" iconRight={ArrowRight} className="sb-navhero-book" onClick={()=>navigate({name:'directory'})}>{tx('nav.mf08cd23e06')}</Button>{admin&&<Button variant="ghost" iconOnly iconLeft={ShieldCheck} aria-label={tx('nav.mfccea7edda')} onClick={()=>navigate({name:'admin'})}/>}<Button ref={menuRef} variant="ghost" iconOnly className="sb-navhero-toggle" aria-label={open?tx('nav.mb34dcf6d0e'):tx('nav.m15822b4448')} aria-expanded={open} aria-controls="navhero-menu" onClick={()=>setOpen(v=>!v)}><span className={open?'sb-hamburger is-open':'sb-hamburger'} aria-hidden="true"><i/><i/><i/></span></Button></div></div>{menuHost&&createPortal(<AnimatePresence initial={false}>{open&&<motion.div key="nav-backdrop" className="sb-navhero-backdrop" aria-hidden="true" data-lenis-prevent initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} transition={{duration:reduced?0:MOTION_SMALL,ease:MOTION_EASE}}/>}{open&&<NavigationPanel key="nav-panel" panelRef={panelRef} reduced={reduced} label={tx('nav.md49ac620f7')}>
 <div className="sb-restored-menu-heading"><SalonBookLogo variant="full" tone="dark" size="sm" loading="eager" onNavigateHome={()=>navigate({name:'home'})}/><span>{tx('nav.mda3241b7f1')}</span></div>
 <div onClick={event=>{if(event.target instanceof Element&&event.target.closest('button[lang]')){setOpen(false);menuRef.current?.focus();}}}><LanguageSwitcher variant="row"/></div>
 <div className="sb-restored-menu-pages">
 <Button variant="ghost" iconLeft={Home} aria-current={currentView.name==='home'?'page':undefined} onClick={()=>navigate({name:'home'})}>{tx('nav.m611a0409e7')}</Button>
 <Button variant="ghost" iconLeft={Search} aria-current={currentView.name==='directory'||currentView.name==='profile'?'page':undefined} onClick={()=>navigate({name:'directory'})}>{tx('nav.m89034ad216')}</Button>
 <Button variant="ghost" aria-current={currentView.name==='favorites'?'page':undefined} onClick={()=>navigate({name:'favorites'})}>{tx('salonBrowse.favorites')}</Button>
 <Button variant="ghost" iconLeft={CalendarDays} onClick={()=>navigate({name:'customerProfile',tab:'bookings'})}>{tx('account.mfe1e63ffb9')}</Button>
 {showOwner&&<Button variant="ghost" iconLeft={Store} aria-current={currentView.name==='mySalons'?'page':undefined} onClick={()=>navigate({name:'mySalons'})}>{tx('nav.mf5a3917218')}</Button>}
 <Button variant="ghost" iconLeft={UserRound} aria-current={['customerProfile','account','login'].includes(currentView.name)?'page':undefined} onClick={()=>navigate(authTarget)}><span>{authLabel}</span>{roleBadge()}</Button>
 <Button variant="ghost" iconLeft={Info} aria-current={currentView.name==='about'?'page':undefined} onClick={()=>navigate({name:'about'})}>{tx('nav.m4b63cc5b24')}</Button>
 </div>
 <SiteThemeButton/>
 <MegaNavigation showOwner={showOwner} mobile onNavigate={navigate} onSection={sectionLink}/>
 <div className="sb-navhero-menu-extra">
 {canOpenOwnerPanel&&<Button variant="secondary" onClick={()=>navigate({name:'ownerDashboard'})}>{tx('ownerPanel.title')}</Button>}
 {admin&&<Button variant="secondary" iconLeft={ShieldCheck} aria-current={currentView.name==='admin'?'page':undefined} onClick={()=>navigate({name:'admin'})}>{tx('nav.mfccea7edda')}</Button>}
 {showOwner&&<Button variant="secondary" onClick={()=>navigate({name:'registerSalon'})}>{tx('nav.m776d1595ef')}</Button>}
 <Button variant="primary" iconRight={ArrowRight} onClick={()=>navigate({name:'directory'})}>{tx('nav.mf08cd23e06')}</Button>
 </div></NavigationPanel>}</AnimatePresence>,menuHost)}</header>;
});
import {subscribeProfilePhoto} from '../services/profilePhotoService';

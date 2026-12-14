import {BookingNotificationsPanel} from './BookingNotificationsPanel';
import {SiteThemeButton} from './SiteThemeButton';
import {SalonReadinessChecklist,type ReadinessSection} from './SalonReadinessChecklist';
import {SalonSubscriptionPanel} from './SalonSubscriptionPanel';
import {SalonSharePanel} from './SalonSharePanel';
import {WeeklySalonReport} from './WeeklySalonReport';
import {SalonBookLogo} from './SalonBookLogo';
import {useEffect,useMemo,useRef,useState} from 'react';
import {LayoutDashboard,CalendarDays,Scissors,Users,Wallet,Store,Menu,X,ArrowRight,Plus,LogOut,UserRound,Search,ChevronLeft,ChevronRight,Star,Settings2,CalendarCheck2} from 'lucide-react';
import {LanguageSwitcher} from './LanguageSwitcher';
import {SketchRevenueChart} from './SketchRevenueChart';
import {SketchOwnerBookings} from './SketchOwnerBookings';
import {useModalScrollLock} from '../hooks/useModalScrollLock';
import {addDaysToIsoDate} from '../utils/availability';
import {useFirebase} from '../context/FirebaseContext';
import {subscribeToOwnerBookings,updateBookingStatusInFirestore} from '../services/salonService';
import {useSiteLanguage} from '../i18n/react';
import {tx,formatDate,formatNumber,systemText} from '../i18n/core';
import {Button} from './ui/Button.jsx';
import {OwnerBookingAgenda} from './OwnerBookingAgenda';
import {SalonSchedulingManager} from './SalonSchedulingManager';
import {ManualBookingPanel} from './ManualBookingPanel';
import {OwnerTimeBlock} from './OwnerTimeBlock';
import {SalonPhotoManager} from './SalonPhotoManager';
import {OwnerSalonDetailsForm} from './OwnerSalonDetailsForm';
import {businessCustomers} from '../utils/ownerBusiness';
import {canEnterOwnerDashboard,ownedDashboardSalons,ownedDashboardBookings,ownerDashboardSummary,completedFinance,financeRange,type FinancePeriod} from '../utils/ownerDashboard';
import {getBakuClock} from '../utils/availability';
import {scrollPageTo} from '../utils/scrollController';
import {formatPriceAzn} from '../utils/salonFilters';
import {BOOKING_STATUS_META} from '../utils/bookingEngine';
import type {AppView,BookingRecord,BookingStatus} from '../types/salon';
const sections=[{key:'bookings',Icon:CalendarDays},{key:'overview',Icon:LayoutDashboard},{key:'services',Icon:Scissors},{key:'staff',Icon:Users},{key:'customers',Icon:Users},{key:'finance',Icon:Wallet},{key:'salonInfo',Icon:Store}] as const;
type Section=typeof sections[number]['key'];
function Loading(){return <div className="sb-owner-loading" role="status" aria-label={tx('ownerPanel.loading')}>{[0,1,2,3].map(i=><div className="sb-skeleton" key={i} aria-hidden="true"/>)}</div>;}
function Empty({text}:{text:string}){return <div className="sb-owner-empty"><CalendarDays size={28} aria-hidden="true"/><p>{text}</p></div>;}
function dateLabel(iso:string){const date=new Date(iso+'T12:00:00+04:00');return Number.isFinite(date.getTime())?formatDate(date,{day:'numeric',month:'long',year:'numeric'}):'—';}
export function OwnerDashboardPage({onNavigate}:{onNavigate:(view:AppView)=>void}){
 useSiteLanguage();
 const {user,authReady,customerProfile,profileLoading,profileError,ownerSalons,ownerSalonsLoading,ownerSalonsError,refreshApprovedSalons,signOut}=useFirebase();
 const allowed=authReady&&!profileLoading&&!profileError&&canEnterOwnerDashboard(user?.uid,customerProfile);
 const uid=allowed?user!.uid:'';
 const [section,setSection]=useState<Section>('bookings'),[mobileOpen,setMobileOpen]=useState(false),[selectedId,setSelectedId]=useState('');
 const [clock,setClock]=useState(getBakuClock),[period,setPeriod]=useState<FinancePeriod>('month'),[anchor,setAnchor]=useState(()=>getBakuClock().dateIso),[search,setSearch]=useState('');
 const [pendingOnly,setPendingOnly]=useState(false);
 const [staffFilter,setStaffFilter]=useState<{salonId:string;staffId:string}|null>(null);
 const [state,setState]=useState<{uid:string;rows:BookingRecord[];loading:boolean;error:string|null}>({uid:'',rows:[],loading:true,error:null});
 const [managerOpen,setManagerOpen]=useState<'services'|'staff'|null>(null),[manualOpen,setManualOpen]=useState(false),[selectedDay,setSelectedDay]=useState(()=>getBakuClock().dateIso),[weekView,setWeekView]=useState(false),[selectedClient,setSelectedClient]=useState<string|null>(null);
 useModalScrollLock(Boolean(managerOpen||manualOpen));
 const [updating,setUpdating]=useState<string|null>(null),[actionError,setActionError]=useState<string|null>(null);
 const sidebar=useRef<HTMLElement>(null),sideButton=useRef<HTMLButtonElement>(null),heading=useRef<HTMLHeadingElement>(null);
 useEffect(()=>{if(authReady&&!profileLoading&&!profileError&&!allowed)onNavigate({name:user?'home':'login'});},[authReady,profileLoading,profileError,allowed,user,onNavigate]);
 useEffect(()=>{if(!uid){setState({uid:'',rows:[],loading:false,error:null});return;}let live=true;setState({uid,rows:[],loading:true,error:null});
  const unsubscribe=subscribeToOwnerBookings(uid,rows=>{if(live)setState({uid,rows,loading:false,error:null});},()=>{if(live)setState({uid,rows:[],loading:false,error:tx('ownerPanel.loadError')});});
  return()=>{live=false;unsubscribe();};
 },[uid]);
 useEffect(()=>{const tick=()=>setClock(getBakuClock());const timer=setInterval(tick,60000);window.addEventListener('focus',tick);return()=>{clearInterval(timer);window.removeEventListener('focus',tick);};},[]);
 useEffect(()=>{if(!mobileOpen)return;const frame=requestAnimationFrame(()=>sidebar.current?.querySelector<HTMLElement>('button')?.focus());const outside=(e:PointerEvent)=>{if(e.target instanceof Node&&!sidebar.current?.contains(e.target)&&!sideButton.current?.contains(e.target))setMobileOpen(false);};document.addEventListener('pointerdown',outside);const close=(e:KeyboardEvent)=>{if(e.key==='Escape'){setMobileOpen(false);sideButton.current?.focus();}};window.addEventListener('keydown',close);return()=>{cancelAnimationFrame(frame);document.removeEventListener('pointerdown',outside);window.removeEventListener('keydown',close);};},[mobileOpen]);
 useEffect(()=>{if(!managerOpen&&!manualOpen)return;const previous=document.activeElement;const frame=requestAnimationFrame(()=>document.querySelector<HTMLElement>('.sk-editor-dialog button')?.focus());const key=(event:KeyboardEvent)=>{if(event.key==='Escape'){event.preventDefault();setManagerOpen(null);setManualOpen(false);}if(event.key==='Tab'){const dialog=document.querySelector('.sk-editor-dialog');const focusable=Array.from(dialog?.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href]')??[]).filter(element=>element.getClientRects().length>0);const first=focusable[0],last=focusable[focusable.length-1];if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}}};window.addEventListener('keydown',key);return()=>{cancelAnimationFrame(frame);window.removeEventListener('keydown',key);if(previous instanceof HTMLElement&&previous.isConnected)previous.focus();};},[managerOpen,manualOpen]);
 const salons=useMemo(()=>ownedDashboardSalons(ownerSalons,uid),[ownerSalons,uid]);
 const salon=salons.find(s=>s.id===selectedId)??salons[0];
 const allBookings=useMemo(()=>ownedDashboardBookings(state.uid===uid?state.rows:[],salons,uid),[state.uid,state.rows,uid,salons]);
 const bookings=useMemo(()=>allBookings.filter(b=>b.salonId===salon?.id),[allBookings,salon?.id]);
 const loading=state.uid!==uid||state.loading,error=state.uid===uid?state.error:null;
 const summary=useMemo(()=>ownerDashboardSummary(bookings,clock.dateIso),[bookings,clock.dateIso]);
 const clients=useMemo(()=>businessCustomers(bookings),[bookings]);
 const filteredClients=clients.filter(c=>(c.name+' '+c.phone).toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
 const range=financeRange(anchor,period),finance=range?completedFinance(bookings,range.from,range.to):null;
 const upcoming=bookings.filter(b=>(b.status==='pending'||b.status==='confirmed')&&(b.appointmentDate>clock.dateIso||(b.appointmentDate===clock.dateIso&&Number(b.appointmentTime.slice(0,2))*60+Number(b.appointmentTime.slice(3))>=clock.minutesFromMidnight))).sort((a,b)=>(a.appointmentDate+a.appointmentTime).localeCompare(b.appointmentDate+b.appointmentTime)).slice(0,5);
 function choose(next:Section){setSection(next);setMobileOpen(false);setActionError(null);requestAnimationFrame(()=>{const target=heading.current;if(target){const header=document.querySelector('.sk-owner-topbar');const tabs=document.querySelector('.sk-owner-tabs');scrollPageTo(Math.max(0,target.getBoundingClientRect().top+window.scrollY-(header?.getBoundingClientRect().height??72)-(tabs?.getBoundingClientRect().height??0)-24),false);target.focus({preventScroll:true});}});}
 function openSalonInfoAt(id:string){
  choose('salonInfo');
  requestAnimationFrame(()=>{
   const target=document.getElementById(id);
   if(!target)return;
   const header=document.querySelector('.sk-owner-topbar');
   scrollPageTo(Math.max(0,target.getBoundingClientRect().top+window.scrollY-(header?.getBoundingClientRect().height??72)-16),false);
   target.focus({preventScroll:true});
  });
 }
 function openReadiness(next:ReadinessSection){
  if(next==='services'||next==='staff'){
   choose(next);
   if(salon?.approvalStatus==='approved')setManagerOpen(next);
   return;
  }
  openSalonInfoAt(next==='photos'?'owner-salon-photos':'owner-salon-hours');
 }
 async function statusChange(booking:BookingRecord,status:BookingStatus){
  if(!uid||!bookings.some(b=>b.id===booking.id&&b.salonOwnerId===uid)){setActionError(tx('ownerPanel.denied'));return;}
  setUpdating(booking.id);setActionError(null);try{await updateBookingStatusInFirestore(booking,status);}catch(cause){setActionError(cause instanceof Error?systemText(cause.message):tx('ownerPanel.saveError'));}finally{setUpdating(null);}
 }
 if(!authReady||profileLoading)return <section className="sb-container py-12"><Loading/></section>;
 if(profileError)return <section className="sb-container py-12"><p role="alert">{systemText(profileError)}</p><Button onClick={()=>onNavigate({name:'home'})}>{tx('ownerPanel.backHome')}</Button></section>;
 if(!allowed)return null;
 const dataSections=section==='overview'||section==='bookings'||section==='customers'||section==='finance';
 const selectedCustomer=clients.find(client=>client.key===selectedClient)??clients[0];
 const activeStaffFilter=staffFilter?.salonId===salon?.id?staffFilter?.staffId:undefined;
 const pendingToday=pendingOnly&&!weekView&&selectedDay===clock.dateIso;
 const todayView=!weekView&&selectedDay===clock.dateIso&&!activeStaffFilter;
 const agenda=bookings.filter(booking=>(!pendingToday||booking.status==='pending')&&(!activeStaffFilter||booking.staffId===activeStaffFilter)&&(weekView?booking.appointmentDate>=selectedDay&&booking.appointmentDate<=addDaysToIsoDate(selectedDay,6):booking.appointmentDate===selectedDay)).sort((a,b)=>(a.appointmentDate+a.appointmentTime).localeCompare(b.appointmentDate+b.appointmentTime));
 const todayFinance=completedFinance(bookings,clock.dateIso,clock.dateIso);
 const weekly=financeRange(clock.dateIso,'week')!;
 function selectAgendaDate(date:string,week=false){
  setSelectedDay(date);
  setWeekView(week);
  setPendingOnly(false);
 }
 function showToday(onlyPending:boolean){
  selectAgendaDate(clock.dateIso);
  setStaffFilter(null);
  setPendingOnly(onlyPending);
 }
 return <div className="sk-owner-shell">
 <aside ref={sidebar} id="owner-panel-sidebar" className={'sk-owner-sidebar'+(mobileOpen?' is-open':'')}><SalonBookLogo size="sm" className="sk-brand" onNavigateHome={()=>onNavigate({name:'home'})}/><nav aria-label={tx('ownerPanel.navigation')}>{sections.map(({key,Icon})=><Button variant="ghost" key={key} aria-current={section===key?'page':undefined} onClick={()=>choose(key)}><Icon size={18}/>{tx('ownerPanel.'+key)}</Button>)}</nav><div className="sk-owner-sidebar-bottom"><SiteThemeButton/><Button variant="ghost" iconLeft={UserRound} onClick={()=>onNavigate({name:'customerProfile'})}>{tx('common.m6f229e7ae2')}</Button><Button variant="ghost" iconLeft={Search} onClick={()=>onNavigate({name:'directory'})}>{tx('nav.m89034ad216')}</Button><Button variant="ghost" onClick={()=>onNavigate({name:'mySalons'})}>{tx('ownerPanel.legacy')}</Button><Button variant="ghost" onClick={()=>onNavigate({name:'about'})}>{tx('sketch.help')}</Button><Button variant="ghost" iconLeft={LogOut} onClick={()=>void signOut().then(()=>onNavigate({name:'login'}))}>{tx('account.m778a7ba29f')}</Button></div></aside>
 {mobileOpen&&<button className="sk-owner-mask" aria-label={tx('ownerPanel.closeMenu')} onClick={()=>setMobileOpen(false)}/>}
 <div className="sk-owner-body"><header className="sk-owner-topbar"><Button ref={sideButton} variant="ghost" iconOnly className="sk-owner-menu-toggle" aria-expanded={mobileOpen} aria-controls="owner-panel-sidebar" aria-label={tx('ownerPanel.openMenu')} onClick={()=>setMobileOpen(v=>!v)}>{mobileOpen?<X/>:<Menu/>}</Button><SalonBookLogo size="xs" className="sk-owner-mobile-brand" onNavigateHome={()=>onNavigate({name:'home'})}/><label className="sk-owner-salon-picker"><Store size={17}/><select aria-label={tx('ownerPanel.selectedSalon')} value={salon?.id??''} onChange={event=>{setSelectedId(event.target.value);setPendingOnly(false);setSearch('');setSelectedClient(null);}}>{salons.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label><div><span className="sk-owner-role"><UserRound size={16}/>{tx('accountRole.salon_owner')}</span><LanguageSwitcher/><BookingNotificationsPanel key={uid} uid={uid} scope="owner" launcher bookings={allBookings} loading={loading} error={error}/></div></header>
 <nav className="sk-owner-tabs" aria-label={tx('ownerPanel.navigation')}>{sections.map(({key,Icon})=><button type="button" key={key} aria-current={section===key?'page':undefined} onClick={()=>choose(key)}><Icon size={16} aria-hidden="true"/><span>{tx('ownerPanel.'+key)}</span></button>)}</nav>
 <div className="sk-owner-content"><div className="sk-page-heading"><div><h1 ref={heading} id="owner-panel-heading" tabIndex={-1}>{tx('ownerPanel.'+section)}</h1><p className="sk-owner-page-description">{tx('design.ownerSection_'+section)}</p></div>{section==='bookings'&&salon?.approvalStatus==='approved'&&<Button variant="primary" className="sk-new-booking" aria-label={tx('sketch.newBooking')} iconLeft={Plus} onClick={()=>setManualOpen(true)}><span className="sk-new-booking-label">{tx('sketch.newBooking')}</span></Button>}{(section==='services'||section==='staff')&&<Button variant="primary" iconLeft={Settings2} onClick={()=>setManagerOpen(section)}>{tx(section==='services'?'design.manageServices':'design.manageStaff')}</Button>}</div>
 {ownerSalonsLoading?<Loading/>:ownerSalonsError?<p role="alert" className="sk-alert">{systemText(ownerSalonsError)}</p>:!salon?<div className="sk-empty"><Store size={32}/><p>{tx('ownerPanel.noSalon')}</p><Button variant="primary" onClick={()=>onNavigate({name:'registerSalon'})}>{tx('ownerPanel.addSalon')}</Button></div>:<>
 {salon.approvalStatus!=='approved'&&<div className="sk-owner-pending"><Store size={34}/><div><h2>{tx(salon.approvalStatus==='rejected'?'forest.rejectedSalonTitle':'forest.pendingSalonTitle')}</h2><p>{tx(salon.approvalStatus==='rejected'?'forest.rejectedSalonHint':'emailAccount.pendingHint')}</p><Button variant="primary" onClick={()=>choose('salonInfo')}>{tx('sketch.editSalon')}</Button></div></div>}
 {section!=='salonInfo'&&salon.approvalStatus==='approved'&&
   <SalonSubscriptionPanel key={salon.id} salonId={salon.id} onManage={()=>openSalonInfoAt('owner-salon-subscription')}/>}
 {(section==='overview'||section==='salonInfo')&&<SalonReadinessChecklist key={salon.id} salon={salon} onOpen={openReadiness}/>}
 {actionError&&<p role="alert" className="sk-alert">{systemText(actionError)}</p>}
 {dataSections&&(loading?<Loading/>:error?<p role="alert" className="sk-alert">{systemText(error)}</p>:<>
 {section==='bookings'&&<>
 <div className="tirmo-owner-today">
  <Button variant="secondary" aria-pressed={todayView&&!pendingToday} aria-controls="owner-booking-results" onClick={()=>showToday(false)}>
   <span>{tx('ownerPanel.todayBookings')}</span><strong>{formatNumber(summary.todayCount)}</strong>
  </Button>
  <Button variant="secondary" aria-pressed={todayView&&pendingToday} aria-controls="owner-booking-results" onClick={()=>showToday(true)}>
   <span>{tx('ownerPanel.todayPending')}</span><strong>{formatNumber(summary.todayPendingCount)}</strong>
  </Button>
 </div>
 <div className="sk-owner-bookings-toolbar">{salon.approvalStatus==='approved'&&<OwnerTimeBlock key={salon.id} salon={salon} date={selectedDay} onSaved={refreshApprovedSalons}/>}<div className="sk-day-tabs">{[[-1,'yesterday'],[0,'today'],[1,'tomorrow'],[7,'nextWeek']].map(([offset,key])=>{const date=addDaysToIsoDate(clock.dateIso,Number(offset));return <button type="button" key={key} aria-pressed={selectedDay===date&&weekView===(key==='nextWeek')} onClick={()=>selectAgendaDate(date,key==='nextWeek')}>{tx('forest.'+key)}</button>;})}</div><label className="tirmo-owner-staff-filter"><span>{tx('sketch.specialist')}</span><select value={staffFilter?.salonId===salon.id?staffFilter.staffId:''} onChange={event=>{setPendingOnly(false);setStaffFilter({salonId:salon.id,staffId:event.target.value});}}><option value="">{tx('salon.m7e250a0a9c')}</option>{salon.staff.map(member=><option key={member.id} value={member.id}>{member.fullName}</option>)}</select></label><div className="sk-owner-date-navigation"><Button variant="ghost" iconOnly iconLeft={ChevronLeft} aria-label={tx('booking.mf2bf21c72e')} onClick={()=>selectAgendaDate(addDaysToIsoDate(selectedDay,-1),weekView)}/><label className="sk-owner-date-field"><span>{weekView?dateLabel(selectedDay)+' — '+dateLabel(addDaysToIsoDate(selectedDay,6)):formatDate(new Date(selectedDay+'T12:00:00+04:00'),{day:'numeric',month:'long',year:'numeric',weekday:'long'})}</span><input aria-label={tx('design.selectDate')} type="date" value={selectedDay} onChange={event=>{if(event.target.value&&event.target.validity.valid){selectAgendaDate(event.target.value);}}}/></label><Button variant="ghost" iconOnly iconLeft={ChevronRight} aria-label={tx('booking.m7ed91a820a')} onClick={()=>selectAgendaDate(addDaysToIsoDate(selectedDay,1),weekView)}/></div></div><section id="owner-booking-results" className="sk-white-panel sk-daily-bookings"><header><h2>{tx(pendingToday?'ownerPanel.todayPending':'design.dailySchedule')}</h2>{agenda.length>0&&<span className="sk-agenda-count">{tx('design.appointmentCount',{count:agenda.length})}</span>}</header>{agenda.length?<SketchOwnerBookings rows={agenda} updating={updating} onStatus={statusChange} showDate={weekView}/>:<Empty text={tx(pendingToday?'ownerPanel.noTodayPending':'booking.m396526a267')}/>}</section><dl className="tirmo-owner-day-stats"><div><dt>{tx('ownerPanel.completedBookings')}</dt><dd>{formatNumber(todayFinance.count)}</dd></div><div><dt>{tx('ownerPanel.revenueNote')}</dt><dd>{formatPriceAzn(todayFinance.total)}</dd></div></dl><details className="sk-advanced-agenda"><summary>{tx('sketch.extendedCalendar')}</summary><OwnerBookingAgenda ownerSalons={[salon]} ownerBookings={bookings} ownerBookingsLoading={loading} ownerBookingsError={error} bookingActionError={actionError} updatingBookingId={updating} handleOwnerBookingStatusChange={statusChange}/></details></>}
 {section==='overview'&&<><WeeklySalonReport bookings={bookings} week={weekly}/><dl className="sk-owner-stats">{[[CalendarDays,'today',summary.todayCount],[CalendarCheck2,'completedBookings',completedFinance(bookings,clock.dateIso,clock.dateIso).count],[Users,'customers',clients.length],[Wallet,'monthRevenue',formatPriceAzn(summary.monthRevenue.total)]].map(([Icon,key,value],index)=>{const StatIcon=Icon as typeof CalendarDays;return <div className={index===0?'is-primary':undefined} key={String(key)}><span><StatIcon size={20}/></span><dt>{tx('ownerPanel.'+key)}</dt><dd>{typeof value==='number'?formatNumber(value):String(value)}</dd></div>;})}</dl><div className="sk-overview-panels"><section className="sk-white-panel"><header className="sk-panel-heading"><div><span>{tx('design.todayPriority')}</span><h2>{tx('ownerPanel.upcoming')}</h2></div><Button variant="ghost" iconRight={ArrowRight} onClick={()=>choose('bookings')}>{tx('design.viewSchedule')}</Button></header>{upcoming.length?<ul className="sk-upcoming-list">{upcoming.map(booking=><li key={booking.id}><time>{booking.appointmentTime}</time><div><strong>{booking.customerName}</strong><small>{booking.serviceNames.join(' · ')} · {booking.staffName}</small></div><span className={'sk-status '+booking.status}>{systemText(BOOKING_STATUS_META[booking.status].label)}</span></li>)}</ul>:<Empty text={tx('ownerPanel.noUpcoming')}/>}</section><section className="sk-white-panel"><SketchRevenueChart bookings={bookings} from={weekly.from} to={weekly.to}/></section></div></>}
 {section==='customers'&&<div className="sk-customers-split"><section className="sk-white-panel"><label className="sk-table-search"><Search size={17}/><input placeholder={tx('ownerPanel.searchCustomers')} value={search} onChange={event=>setSearch(event.target.value)}/></label>{filteredClients.length?<div className="sk-table-scroll"><table className="sk-customer-table"><thead><tr>{['customerName','phone','visits','lastBooking'].map(key=><th key={key}>{tx('ownerPanel.'+key)}</th>)}</tr></thead><tbody>{filteredClients.map(client=><tr key={client.key} data-selected={selectedCustomer?.key===client.key} onClick={()=>setSelectedClient(client.key)}><th><button type="button" onClick={()=>setSelectedClient(client.key)}>{client.name}</button></th><td><a href={'tel:'+client.phone.replace(/[^+\d]/g,'')}>{client.phone}</a></td><td>{formatNumber(client.completed)}</td><td>{dateLabel(client.bookings[0].appointmentDate)}</td></tr>)}</tbody></table></div>:<Empty text={tx('ownerPanel.noCustomers')}/>}</section>{selectedCustomer&&<aside className="sk-white-panel sk-client-detail"><h2>{selectedCustomer.name}</h2><a href={'tel:'+selectedCustomer.phone.replace(/[^+\d]/g,'')}>{selectedCustomer.phone}</a><p>{tx('ownerPanel.visits')}: {formatNumber(selectedCustomer.completed)}</p><h3>{tx('sketch.lastServices')}</h3><ul>{selectedCustomer.bookings.slice(0,5).map(booking=><li key={booking.id}><span>{booking.serviceNames.join(' · ')}</span><small>{dateLabel(booking.appointmentDate)}</small></li>)}</ul><Button variant="primary" disabled={salon.approvalStatus!=='approved'} onClick={()=>setManualOpen(true)}>{tx('sketch.newBooking')}</Button></aside>}</div>}
 {section==='finance'&&<><div className="sk-finance-toolbar"><div className="sk-booking-tabs">{(['day','week','month'] as const).map(item=><button type="button" key={item} aria-pressed={period===item} onClick={()=>setPeriod(item)}>{tx('ownerPanel.'+item)}</button>)}</div><input type="date" aria-label={tx('ownerPanel.anchorDate')} value={anchor} onChange={event=>setAnchor(event.target.value)}/></div>{range&&finance?<><div className="sk-finance-overview"><section className="sk-white-panel"><Wallet size={24}/><p>{tx('ownerPanel.revenueNote')}</p><strong className="sk-finance-total">{formatPriceAzn(finance.total)}</strong><small>{dateLabel(range.from)} — {dateLabel(range.to)}</small></section><section className="sk-white-panel"><SketchRevenueChart bookings={bookings} from={range.from} to={range.to}/></section></div><section className="sk-white-panel"><h2>{tx('ownerPanel.serviceRevenue')}</h2><p className="sk-muted">{tx('ownerPanel.bundleNote')}</p>{finance.groups.length?<div className="sk-table-scroll"><table className="sk-finance-table"><thead><tr><th>{tx('sketch.service')}</th><th>{tx('ownerPanel.completedBookings')}</th><th>{tx('sketch.income')}</th></tr></thead><tbody>{finance.groups.map(group=><tr key={group.key}><td>{group.names.join(' + ')}</td><td>{group.count}</td><td>{formatPriceAzn(group.total)}</td></tr>)}</tbody></table></div>:<Empty text={tx('ownerPanel.noRevenue')}/>}</section></>:<p className="sk-alert">{tx('ownerPanel.validDate')}</p>}</>}
 </>)}
 {section==='services'&&<section className="sk-white-panel"><div className="sk-table-scroll"><table className="sk-service-table"><thead><tr><th>{tx('sketch.service')}</th><th>{tx('sketch.duration')}</th><th>{tx('sketch.price')}</th><th>{tx('design.availability')}</th></tr></thead><tbody>{salon.services.map(service=><tr key={service.id}><th>{service.name}</th><td>{service.durationMinutes} {tx('sketch.minutes')}</td><td>{formatPriceAzn(service.priceAzn)}</td><td><span className={'sk-availability '+(service.isActive===false?'is-inactive':'is-active')}>{tx(service.isActive===false?'sketch.inactive':'sketch.active')}</span></td></tr>)}</tbody></table></div></section>}
 {section==='staff'&&<div className="sk-staff-management">{salon.staff.length?salon.staff.map(member=><article key={member.id}><div className="sk-staff-card-head"><span className="sk-staff-avatar">{member.fullName.charAt(0)}</span><span className={'sk-availability '+(member.isActive===false?'is-inactive':'is-active')}>{tx(member.isActive===false?'sketch.inactive':'sketch.active')}</span></div><h2>{member.fullName}</h2><p>{member.role}</p><span className="sk-staff-rating"><Star size={14}/>{member.rating>0?formatNumber(member.rating,{maximumFractionDigits:1}):'—'}</span><Button variant="secondary" iconLeft={Settings2} onClick={()=>setManagerOpen('staff')}>{tx('design.manageStaff')}</Button></article>):<Empty text={tx('sketch.noSpecialists')}/>}</div>}
 {section==='salonInfo'&&<>
   {salon.approvalStatus==='approved'&&<div id="owner-salon-subscription" tabIndex={-1}><SalonSubscriptionPanel key={salon.id} salonId={salon.id}/></div>}
   <SalonSharePanel key={salon.id} salon={salon}/><section className="sk-white-panel"><OwnerSalonDetailsForm key={salon.id} salon={salon} onSaved={refreshApprovedSalons}/></section>
 </>}
 {(managerOpen||manualOpen)&&<div className="sk-dialog-backdrop" role="presentation" onClick={()=>{setManagerOpen(null);setManualOpen(false);}}><section role="dialog" aria-modal="true" aria-label={tx(managerOpen?'sketch.edit':'sketch.newBooking')} className="sk-editor-dialog" onClick={event=>event.stopPropagation()}><Button variant="ghost" iconOnly iconLeft={X} aria-label={tx('ownerPanel.closeMenu')} onClick={()=>{setManagerOpen(null);setManualOpen(false);}}/>{managerOpen?<SalonSchedulingManager key={salon.id} initialTab={managerOpen} salon={salon} bookings={bookings} bookingsLoading={loading} bookingsError={error} onClose={()=>setManagerOpen(null)} onSaved={refreshApprovedSalons}/>:<ManualBookingPanel salons={[salon]} initialOpen/>}</section></div>}
 </>}
 </div></div></div>;
}

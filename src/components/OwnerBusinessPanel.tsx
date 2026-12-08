import {useMemo,useState} from 'react';
import {Download} from 'lucide-react';
import {Button} from './ui/Button.jsx';
import {useSiteLanguage} from '../i18n/react';
import {tx,formatDate} from '../i18n/core';
import {BRAND_NAME} from '../config/brand';
import type {BookingRecord,Salon} from '../types/salon';
import {businessBookings,businessCustomers,businessStaff,bookingSummary,businessCsv} from '../utils/ownerBusiness';
import {getBakuClock} from '../utils/availability';
import {formatPriceAzn} from '../utils/salonFilters';
import {BOOKING_STATUS_META} from '../utils/bookingEngine';
export function OwnerBusinessPanel({salons,bookings,loading,error}:{salons:Salon[];bookings:BookingRecord[];loading:boolean;error:string|null}){
 useSiteLanguage();const today=getBakuClock().dateIso;
 const [salon,setSalon]=useState('all'),[from,setFrom]=useState(today.slice(0,7)+'-01'),[to,setTo]=useState(today),[search,setSearch]=useState(''),[exportError,setExportError]=useState('');
 const invalid=!!from&&!!to&&from>to;
 const rows=useMemo(()=>businessBookings(bookings,salons.map(s=>s.id),salon,from,to),[bookings,salons,salon,from,to]);
 const exportSalonIds=useMemo(()=>new Set(salons.filter(s=>s.requestedPlan!=='lite').map(s=>s.id)),[salons]);
 const canExport=salon==='all'?exportSalonIds.size>0:exportSalonIds.has(salon);
 const exportRows=rows.filter(b=>exportSalonIds.has(b.salonId));
 const summary=useMemo(()=>bookingSummary(rows),[rows]);
 const customers=useMemo(()=>businessCustomers(rows),[rows]);
 const staff=useMemo(()=>businessStaff(rows),[rows]);
 const matches=customers.filter(c=>(c.name+' '+c.phone).toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
 const date=(iso:string)=>formatDate(new Date(iso+'T12:00:00+04:00'),{day:'numeric',month:'long',year:'numeric'});
 function download(){if(!exportRows.length)return;setExportError('');try{const csv=businessCsv(['salon','customer','phone','date','start','end','staff','services','status','appointment_value_azn'],exportRows.map(b=>[b.salonName,b.customerName,b.customerPhone,b.appointmentDate,b.appointmentTime,b.endTime??'',b.staffName,b.serviceNames.join(' / '),b.status,b.totalPriceAzn]));const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8;'}));const a=document.createElement('a');a.href=url;a.download=BRAND_NAME+'-bookings-'+today+'.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch{setExportError(tx('business.exportError'));}}
 const field='min-h-11 rounded-[var(--radius-inner)] border border-[var(--sb-border)] bg-[var(--card)] px-3 py-2 text-base min-w-0 w-full';
 return <section aria-labelledby="business-title" className="mt-12 rounded-[var(--radius-card)] border border-[var(--sb-border)] bg-[var(--card)] p-4 sm:p-6">
 <h2 id="business-title" className="sb-display text-3xl">{tx('business.title')}</h2><p className="mt-2 text-sm text-[var(--text-muted)]">{tx('business.note')}</p>
 <div className="mt-5 grid gap-3 sm:grid-cols-3"><label>{tx('business.salon')}<select className={field} value={salon} onChange={e=>setSalon(e.target.value)}><option value="all">{tx('business.all')}</option>{salons.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label><label>{tx('business.from')}<input className={field} type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label><label>{tx('business.to')}<input className={field} type="date" value={to} onChange={e=>setTo(e.target.value)}/></label></div>
 {invalid?<p role="alert" className="mt-4 text-[var(--danger)]">{tx('business.invalid')}</p>:loading?<p role="status" className="mt-4">{tx('business.loading')}</p>:error?<p role="alert" className="mt-4 text-[var(--danger)]">{error}</p>:<>
 <dl className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">{[['total',summary.total],['completed',summary.completed],['repeat',customers.filter(c=>c.completed>1).length],['value',formatPriceAzn(summary.completedValue)]].map(([key,value])=><div key={key} className="rounded-[var(--radius-inner)] border border-[var(--sb-border)] p-4 min-w-0"><dt className="text-sm text-[var(--text-muted)]">{tx('business.'+key)}</dt><dd className="mt-2 text-xl font-semibold tabular-nums break-words">{value}</dd></div>)}</dl>
 <p className="mt-3 text-sm text-[var(--text-muted)]">{tx('business.pending')}: {summary.pending} · {tx('business.cancelled')}: {summary.cancelled} · {tx('business.noShow')}: {summary.noShow}</p>
 <div className="mt-5">{canExport?<Button variant="secondary" iconLeft={Download} disabled={!exportRows.length} onClick={download}>{tx('business.export')}</Button>:<p className="text-sm">{tx('ownerPlans.exportProOnly')}</p>}{exportError&&<p role="alert">{exportError}</p>}</div>
 <h3 className="mt-8 text-xl font-semibold">{tx('business.customers')}</h3><label className="mt-3 block">{tx('business.search')}<input type="search" className={field} value={search} onChange={e=>setSearch(e.target.value)}/></label>
 {!matches.length?<p className="mt-4 text-[var(--text-muted)]">{tx('business.empty')}</p>:<div className="mt-4 max-h-[32rem] overflow-y-auto space-y-3">{matches.map(c=><details key={c.key} className="rounded-[var(--radius-inner)] border border-[var(--sb-border)] p-3"><summary className="min-h-11 cursor-pointer break-words"><strong>{c.name}</strong> · {c.phone} <span className="text-[var(--text-muted)]">— {c.salonName} · {tx('business.completed')}: {c.completed}</span></summary><ul className="mt-3 space-y-3">{c.bookings.map(b=><li key={b.id} className="border-t border-[var(--sb-border)] pt-3 text-sm break-words">{date(b.appointmentDate)} · {b.appointmentTime}{b.endTime?'–'+b.endTime:''}<br/>{b.staffName} · {b.serviceNames.join(', ')}<br/>{BOOKING_STATUS_META[b.status].label} · {formatPriceAzn(b.totalPriceAzn)}</li>)}</ul></details>)}</div>}
 <h3 className="mt-8 text-xl font-semibold">{tx('business.staff')}</h3><div className="mt-3 grid gap-3 sm:grid-cols-2">{staff.map(s=><div key={s.key} className="rounded-[var(--radius-inner)] border border-[var(--sb-border)] p-3 min-w-0 break-words"><strong>{s.name}</strong><p className="text-sm text-[var(--text-muted)]">{s.salonName}</p><p>{tx('business.completed')}: {s.completed} · {formatPriceAzn(s.completedValue)}</p></div>)}</div>
 </>}
 </section>;
}

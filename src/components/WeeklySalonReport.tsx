import {formatIsoDateAz} from '../utils/availability';
import {formatNumber,tx} from '../i18n/core';
import type {BookingRecord} from '../types/salon';

export function WeeklySalonReport({bookings,week}:{bookings:BookingRecord[];week:{from:string;to:string}}) {
  const rows=bookings.filter(row=>row.appointmentDate>=week.from&&row.appointmentDate<=week.to);
  const services=new Map<string,{name:string;count:number}>();
  for(const row of rows){
    if(row.status==='cancelled'||row.status==='no_show')continue;
    const seen=new Set<string>();
    row.serviceNames.forEach((name,index)=>{
      const key=row.serviceIds[index]||name;
      if(!name||seen.has(key))return;
      seen.add(key);
      const item=services.get(key)??{name,count:0};
      item.count++;
      services.set(key,item);
    });
  }
  const top=[...services.values()].sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name))[0];
  return <section className="sk-white-panel tirmo-weekly-report" aria-labelledby="tirmo-weekly-report-title">
    <h2 id="tirmo-weekly-report-title">{tx('bookingExtras.weeklyReport')}</h2>
    <p>{formatIsoDateAz(week.from).shortLabel} – {formatIsoDateAz(week.to).shortLabel}</p>
    <dl>
      {[
        ['weeklyAll',rows.length],
        ['weeklyCompleted',rows.filter(row=>row.status==='completed').length],
        ['weeklyCancelled',rows.filter(row=>row.status==='cancelled').length],
      ].map(([label,value])=><div key={label}><dt>{tx('bookingExtras.'+label)}</dt><dd>{formatNumber(Number(value))}</dd></div>)}
      <div><dt>{tx('bookingExtras.topService')}</dt><dd>{top?tx('bookingExtras.serviceCount',{name:top.name,count:formatNumber(top.count)}):'—'}</dd></div>
    </dl>
  </section>;
}

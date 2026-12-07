import {completedFinance} from '../utils/ownerDashboard';
import {addDaysToIsoDate} from '../utils/availability';
import {formatMoney,tx} from '../i18n/core';
import type {BookingRecord} from '../types/salon';
export function SketchRevenueChart({bookings,from,to}:{bookings:BookingRecord[];from:string;to:string}){
 const days:{date:string;amount:number}[]=[];for(let date=from;date<=to&&days.length<32;date=addDaysToIsoDate(date,1))days.push({date,amount:completedFinance(bookings,date,date).total});
 const maximum=Math.max(1,...days.map(d=>d.amount));
 const ticks=[maximum,maximum*.75,maximum*.5,maximum*.25,0];
 return <figure className="sk-revenue-chart"><figcaption><span>{tx('sketch.revenueChart')}</span><small>{tx('design.completedRevenue')}</small></figcaption><div className="sk-chart-plot"><div className="sk-chart-axis" aria-hidden="true">{ticks.map((value,index)=><span key={index}>{formatMoney(value)}</span>)}</div><div className="sk-chart-bars">{days.map((day,index)=><div key={day.date} title={day.date+' · '+formatMoney(day.amount)}><div><span style={{transform:`scaleY(${day.amount/maximum})`}}/>{days.length<=4&&day.amount>0?<b>{formatMoney(day.amount)}</b>:null}</div><small>{days.length<=7?day.date.slice(-2):index%5===0?day.date.slice(-2):''}</small><span className="sr-only">{day.date}: {formatMoney(day.amount)}</span></div>)}</div></div></figure>;
}

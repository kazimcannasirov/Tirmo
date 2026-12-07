import type {BookingRecord} from '../types/salon';
export function businessBookings(bookings:BookingRecord[],salonIds:readonly string[],salonId:string,from:string,to:string){
 const allowed=new Set(salonIds);
 return bookings.filter(b=>allowed.has(b.salonId)&&(salonId==='all'||b.salonId===salonId)&&(!from||b.appointmentDate>=from)&&(!to||b.appointmentDate<=to));
}
export function bookingSummary(bookings:BookingRecord[]){
 const completed=bookings.filter(b=>b.status==='completed');
 return {total:bookings.length,pending:bookings.filter(b=>b.status==='pending').length,completed:completed.length,cancelled:bookings.filter(b=>b.status==='cancelled').length,noShow:bookings.filter(b=>b.status==='no_show').length,completedValue:completed.reduce((n,b)=>n+(Number.isFinite(b.totalPriceAzn)?b.totalPriceAzn:0),0)};
}
function customerKey(b:BookingRecord){
 let phone=(b.customerPhone??'').replace(/\D/g,'');
 if(/^0\d{9}$/.test(phone))phone='994'+phone.slice(1);
 if(phone)return 'phone:'+phone;
 return b.bookingSource!=='manual'&&b.customerUid?'uid:'+b.customerUid:'booking:'+b.id;
}
export function businessCustomers(bookings:BookingRecord[]){
 const groups=new Map<string,BookingRecord[]>();
 for(const b of bookings){const key=b.salonId+':'+customerKey(b);const rows=groups.get(key)??[];rows.push(b);groups.set(key,rows);}
 return [...groups].map(([key,rows])=>{rows.sort((a,b)=>(b.appointmentDate+b.appointmentTime).localeCompare(a.appointmentDate+a.appointmentTime));return {key,name:rows[0].customerName,phone:rows[0].customerPhone,salonName:rows[0].salonName,bookings:rows,...bookingSummary(rows)};}).sort((a,b)=>b.bookings[0].appointmentDate.localeCompare(a.bookings[0].appointmentDate));
}
export function businessStaff(bookings:BookingRecord[]){
 const groups=new Map<string,BookingRecord[]>();for(const b of bookings){const key=b.salonId+':'+b.staffId;const rows=groups.get(key)??[];rows.push(b);groups.set(key,rows);}
 return [...groups].map(([key,rows])=>({key,name:rows[0].staffName,salonName:rows[0].salonName,...bookingSummary(rows)}));
}
/** Neutralize spreadsheet formulas, including prefixes after whitespace/control characters. */
export function csvCell(value:unknown){let s=String(value??'');if(/^[\s\u0000-\u001f]*[=+@-]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';}
export function businessCsv(headers:string[],rows:unknown[][]){return '\uFEFF'+[headers,...rows].map(row=>row.map(csvCell).join(',')).join('\r\n');}

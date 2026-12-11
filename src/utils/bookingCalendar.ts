import type { BookingRecord } from '../types/salon';

const escapeText=(value:string)=>value.replace(/\\/g,'\\\\').replace(/\r\n|[\r\n]/g,'\\n').replace(/[;,]/g,'\\$&');
const utcStamp=(value:Date)=>value.toISOString().replace(/[-:]|\.\d{3}/g,'');

function foldLine(line:string) {
  const encoder=new TextEncoder();
  const parts:string[]=[];
  let part='', bytes=0;
  for(const letter of line){
    const size=encoder.encode(letter).length;
    if(bytes+size>75){parts.push(part);part=' ';bytes=1;}
    part+=letter;
    bytes+=size;
  }
  return [...parts,part].join('\r\n');
}

export function bookingCalendarEvent(booking:BookingRecord,address:string,now=new Date()) {
  if(booking.status!=='pending'&&booking.status!=='confirmed')return null;
  const start=new Date(booking.appointmentDate+'T'+booking.appointmentTime+':00+04:00');
  const end=booking.endTime
    ? new Date(booking.appointmentDate+'T'+booking.endTime+':00+04:00')
    : new Date(start.getTime()+booking.totalDurationMinutes*60_000);
  if(!Number.isFinite(start.getTime())||!Number.isFinite(end.getTime())||end<=start)return null;

  return [
    'BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Tirmo//Appointments//EN',
    'BEGIN:VEVENT','UID:'+escapeText(booking.id)+'@tirmo',
    'DTSTAMP:'+utcStamp(now),'DTSTART:'+utcStamp(start),'DTEND:'+utcStamp(end),
    'SUMMARY:'+escapeText(booking.salonName+' — '+booking.serviceNames.join(' · ')),
    'LOCATION:'+escapeText(address),'STATUS:'+(booking.status==='pending'?'TENTATIVE':'CONFIRMED'),
    'END:VEVENT','END:VCALENDAR','',
  ].map(foldLine).join('\r\n');
}

export function downloadBookingCalendarEvent(calendar: string) {
  const url = URL.createObjectURL(new Blob([calendar], {type: 'text/calendar;charset=utf-8'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'tirmo-randevu.ics';
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

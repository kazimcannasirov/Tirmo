import {ArrowRight,CalendarDays,Link2,LockKeyhole} from 'lucide-react';
import {useSiteLanguage} from '../i18n/react';
import {tx} from '../i18n/core';
import {TRIAL_DAYS} from '../utils/subscriptionPolicy';
import {appViewToHash} from '../utils/customerProfile';
import {AccessPreview} from './AccessPreview';
import {Button} from './ui/Button.jsx';
import './salon-owners-page.css';

const schedule = [
  {time:'10:00', label:'reserved'},
  {time:'11:30', label:'available'},
  {time:'14:00', label:'blocked'},
] as const;

export function SalonOwnersPage() {
  useSiteLanguage();

  return <div className="sk-page tirmo-owner-sales">
    <header className="tirmo-owner-sales-intro">
      <p className="tirmo-owner-sales-kicker">{tx('landing.ownerLabel')}</p>
      <h1>{tx('ownerSales.title')}</h1>
      <p>{tx('ownerSales.description')}</p>
      <Button as="a" href={appViewToHash({name:'registerSalon'})} variant="primary" iconRight={ArrowRight}>
        {tx('ownerSales.startTrial',{days:TRIAL_DAYS})}
      </Button>
    </header>

    <section className="tirmo-owner-sales-previews" aria-label={tx('ownerSales.previews')}>
      <AccessPreview wide/>
      <figure className="tirmo-owner-sales-schedule">
        <header>
          <CalendarDays size={21} aria-hidden="true"/>
          <h2>{tx('ownerSales.schedule')}</h2>
        </header>
        <ul>{schedule.map(({time,label})=><li key={time}>
          <time>{time}</time>
          <span data-state={label}>{tx('ownerSales.'+label)}</span>
        </li>)}</ul>
        <figcaption>{tx('ownerSales.scheduleCaption')}</figcaption>
      </figure>
    </section>

    <ul className="tirmo-owner-sales-benefits">
      <li><Link2 size={20} aria-hidden="true"/><span>{tx('ownerSales.share')}</span></li>
      <li><LockKeyhole size={20} aria-hidden="true"/><span>{tx('ownerSales.block')}</span></li>
    </ul>
  </div>;
}

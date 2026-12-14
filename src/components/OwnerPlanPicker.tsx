import { useState } from 'react';
import { Check, CreditCard, Sparkles } from 'lucide-react';
import { SalonBookLogo } from './SalonBookLogo';
import { Button } from './ui/Button.jsx';
import { formatPriceAzn } from '../utils/salonFilters';
import { OWNER_PLANS, TRIAL_DAYS, ownerStaffLimit, type OwnerPlan } from '../utils/subscriptionPolicy';
import { tx } from '../i18n/core';
import { useSiteLanguage } from '../i18n/react';
import './owner-plan-picker.css';

const setupSteps = ['planStep','accountStep','salonStep','reviewStep'] as const;

export function OwnerSetupProgress({step}:{step:typeof setupSteps[number]}) {
  return <ol className="tirmo-owner-setup-progress" aria-label={tx('bookingExperience.ownerSteps')}>
    {setupSteps.map(key=><li key={key} aria-current={step===key?'step':undefined}>{tx('bookingExperience.'+key)}</li>)}
  </ol>;
}

export function OwnerPlanPicker({onSelect,onBack}:{onSelect:(plan:OwnerPlan)=>void;onBack:()=>void}) {
  useSiteLanguage();
  const cardDemoEnabled=import.meta.env.DEV || import.meta.env.VITE_ENABLE_CARD_DEMO==='true';
  const [plan,setPlan] = useState<OwnerPlan|null>(null);
  const [testCardFilled,setTestCardFilled] = useState(false);
  const [testPaymentComplete,setTestPaymentComplete] = useState(false);

  return (
    <section className="sk-page owner-plan-picker mx-auto space-y-5" aria-labelledby="owner-plan-title">
      <OwnerSetupProgress step="planStep"/>
      <h1 id="owner-plan-title">{tx('ownerPlans.title')}</h1>
      <p>{tx('ownerPlans.trial',{days:TRIAL_DAYS})}</p>
      <div className="owner-plan-layout">
        <fieldset className="grid gap-4 sm:grid-cols-2" aria-label={tx('ownerPlans.title')}>
          {(Object.keys(OWNER_PLANS) as OwnerPlan[]).map(id => (
            <label key={id} className="owner-plan-card" data-tier={id}>
              <span className="owner-plan-heading">
                <input type="radio" name="owner-plan" checked={plan===id} onChange={()=>{setPlan(id);setTestCardFilled(false);setTestPaymentComplete(false);}}/>
                <strong>Salonum {id==='pro'?'Pro':'Lite'}</strong>
              </span>
              {id==='pro'&&<span className="owner-plan-badge"><Sparkles size={15} aria-hidden="true"/>{tx('ownerPlans.proBadge')}</span>}
              <span className="owner-plan-price">{tx('ownerPlans.plannedPrice',{price:formatPriceAzn(OWNER_PLANS[id])})}</span>
              <span className="owner-plan-feature"><Check size={16} aria-hidden="true"/>{tx('ownerPlans.staffCapacity',{count:ownerStaffLimit(id)})}</span>
              <span className="owner-plan-feature"><Check size={16} aria-hidden="true"/>{tx('ownerPlans.booking')}</span>
              {id==='pro'&&<span className="owner-plan-feature"><Check size={16} aria-hidden="true"/>{tx('ownerPlans.csv')}</span>}
            </label>
          ))}
        </fieldset>
        <aside className="owner-payment-preview" aria-labelledby="owner-payment-title">
          <SalonBookLogo size="sm" />
          <h2 id="owner-payment-title">{tx('ownerPlans.paymentSummary')}</h2>
          <div aria-live="polite" aria-atomic="true">
            {plan ? (
              <dl>
                <div><dt>{tx('ownerPlans.selectedPlan')}</dt><dd>Salonum {plan === 'pro' ? 'Pro' : 'Lite'}</dd></div>
                <div><dt>{tx('ownerPlans.dueToday')}</dt><dd>{formatPriceAzn(0)}</dd></div>
                <div><dt>{tx('ownerPlans.afterTrial')}</dt><dd>{tx('ownerPlans.plannedPrice',{price:formatPriceAzn(OWNER_PLANS[plan])})}</dd></div>
              </dl>
            ) : <p>{tx('ownerPlans.selectForSummary')}</p>}
          </div>
          <p>{tx('ownerPlans.billingNote')}</p>
          {plan && cardDemoEnabled && (
            <form className="owner-payment-method" onSubmit={event=>{
              event.preventDefault();
              if(testCardFilled)setTestPaymentComplete(true);
            }}>
              <p className="owner-payment-test-note">{tx('ownerPlans.testCardNote')}</p>
              <label>
                {tx('ownerPlans.cardNumber')}
                <input readOnly autoComplete="off" value={testCardFilled?'4242 4242 4242 4242':''} placeholder="0000 0000 0000 0000"/>
              </label>
              <div className="owner-payment-card-details">
                <label>
                  {tx('ownerPlans.cardExpiry')}
                  <input readOnly autoComplete="off" value={testCardFilled?'12/30':''} placeholder={tx('ownerPlans.cardExpiryPlaceholder')}/>
                </label>
                <label>
                  CVV
                  <input readOnly autoComplete="off" value={testCardFilled?'123':''} placeholder="000"/>
                </label>
              </div>
              <Button variant="secondary" onClick={()=>setTestCardFilled(true)}>{tx('ownerPlans.fillTestCard')}</Button>
              <Button type="submit" variant="primary" iconLeft={CreditCard} disabled={!testCardFilled || testPaymentComplete}>{tx('ownerPlans.submitTestCard')}</Button>
              <p role="status">{testPaymentComplete?tx('ownerPlans.testPaymentComplete'):null}</p>
            </form>
          )}
        </aside>
      </div>
      <div className="flex flex-wrap gap-3">
        <Button variant="secondary" onClick={onBack}>{tx('emailAccount.back')}</Button>
        <Button flip variant="primary" disabled={!plan} onClick={()=>{if(plan)onSelect(plan);}}>{tx('ownerPlans.continue')}</Button>
      </div>
    </section>
  );
}

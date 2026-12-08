import { useState } from 'react';
import { Check, Sparkles } from 'lucide-react';
import { Button } from './ui/Button.jsx';
import { formatPriceAzn } from '../utils/salonFilters';
import { OWNER_PLANS, TRIAL_DAYS, ownerStaffLimit, type OwnerPlan } from '../utils/subscriptionPolicy';
import { tx } from '../i18n/core';
import { useSiteLanguage } from '../i18n/react';
import './owner-plan-picker.css';

export function OwnerPlanPicker({onSelect,onBack}:{onSelect:(plan:OwnerPlan)=>void;onBack:()=>void}) {
  useSiteLanguage();
  const [plan,setPlan] = useState<OwnerPlan|null>(null);

  return (
    <section className="sk-page owner-plan-picker mx-auto max-w-3xl space-y-5" aria-labelledby="owner-plan-title">
      <h1 id="owner-plan-title">{tx('ownerPlans.title')}</h1>
      <p>{tx('ownerPlans.trial',{days:TRIAL_DAYS})}</p>
      <fieldset className="grid gap-4 sm:grid-cols-2" aria-label={tx('ownerPlans.title')}>
        {(Object.keys(OWNER_PLANS) as OwnerPlan[]).map(id => (
          <label key={id} className="owner-plan-card" data-tier={id}>
            <span className="owner-plan-heading">
              <input type="radio" name="owner-plan" checked={plan===id} onChange={()=>setPlan(id)}/>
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
      <p className="sk-muted">{tx('ownerPlans.billingNote')}</p>
      <div className="flex flex-wrap gap-3">
        <Button variant="secondary" onClick={onBack}>{tx('emailAccount.back')}</Button>
        <Button variant="primary" disabled={!plan} onClick={()=>{if(plan)onSelect(plan);}}>{tx('ownerPlans.continue')}</Button>
      </div>
    </section>
  );
}

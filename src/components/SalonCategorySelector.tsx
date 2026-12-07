import {systemText} from "../i18n/core";
import { useSiteLanguage } from "../i18n/react";
import { tx } from "../i18n/core";
import type { SalonCategory } from '../types/salon';
import {CategoryChoices} from './CategoryChoices';
interface Props {
  categories: SalonCategory[]; unisex: boolean; error?: string;
  onChange: (value: { categories: SalonCategory[]; unisex: boolean }) => void;
}
export function SalonCategorySelector({categories, unisex, error, onChange}: Props) {
  useSiteLanguage();
  return <fieldset className="min-w-0 space-y-3">
    <legend className="text-xs font-semibold text-[color:var(--sb-ink)]">{tx("salon.m7140847d4d")}</legend>
    <p className="sb-copy text-xs text-[color:var(--sb-muted)]">{tx("salon.m9e3f5989aa")}</p>
    <CategoryChoices categories={categories} onChange={next=>onChange({categories:next,unisex})}/>
    <label className="inline-flex items-center gap-3 min-h-11 text-sm cursor-pointer"><input type="checkbox" checked={unisex} onChange={event => onChange({categories, unisex:event.target.checked})} className="accent-[#392B26]" />{tx("salon.m5a18af6b5d")}</label>
    {error && <p role="alert" className="text-xs text-[color:var(--sb-error)]">{systemText(error)}</p>}
  </fieldset>;
}

import {Container,Card,Section,Badge,Input} from './ui/Primitives';
import {useState,forwardRef,type ComponentPropsWithoutRef} from 'react';
import {ArrowRight,Plus,Trash2,Check,LogOut} from 'lucide-react';
import {Button} from './ui/Button.jsx';
import {tx} from '../i18n/core';
import {useSiteLanguage} from '../i18n/react';
const ExampleLink=forwardRef<HTMLAnchorElement,ComponentPropsWithoutRef<'a'>>((props,ref)=><a {...props} ref={ref}/>);
const variants=['primary','secondary','ghost','danger','danger-ghost','success'];
const sizes=['sm','md','lg'];
export function UiKitPage(){
 useSiteLanguage();const [clicks,setClicks]=useState(0),[loading,setLoading]=useState(false);
 return <div className="sb-container sb-ui-kit">
  <h1 className="sb-page-title">{tx('uiKit.title')}</h1>
  <div className="sb-ui-kit-grid">{variants.flatMap(variant=>sizes.map(size=><section className="sb-ui-kit-cell" key={variant+size} data-kit-variant={variant} data-kit-size={size}>
   <h2 className="text-lg">{variant} · {size}</h2>
   <div className="sb-ui-kit-row"><Button variant={variant} size={size} iconRight={ArrowRight} onClick={()=>setClicks(value=>value+1)}>{tx('uiKit.example')}</Button><span>{tx('uiKit.normal')}</span></div>
   <div className="sb-ui-kit-row"><Button variant={variant} size={size} disabled iconLeft={Plus} onClick={()=>setClicks(value=>value+1)}>{tx('uiKit.example')}</Button><span>{tx('uiKit.disabled')}</span></div>
   <div className="sb-ui-kit-row"><Button variant={variant} size={size} loading iconRight={ArrowRight} onClick={()=>setClicks(value=>value+1)}>{tx('uiKit.example')}</Button><span>{tx('uiKit.loading')}</span></div>
  </section>))}</div>
  <section className="sb-ui-kit-cell sb-ui-kit-dark mt-6"><h2>{tx('uiKit.inverse')}</h2><div className="sb-ui-kit-row">{['primary','secondary','ghost'].map(variant=><Button key={variant} variant={variant} inverse size="lg" iconRight={ArrowRight}>{variant}</Button>)}</div></section>
  <section className="sb-ui-kit-cell mt-6"><h2>{tx('uiKit.link')}</h2><div className="sb-ui-kit-row"><Button as="a" href="#ana-sehife" variant="secondary" iconRight={ArrowRight}>{tx('uiKit.link')}</Button><Button as={ExampleLink} href="#ui-kit" variant="ghost" iconRight={ArrowRight}>{tx('uiKit.link')}</Button><Button as="a" href="#ana-sehife" disabled>{tx('uiKit.disabled')}</Button><Button variant="ghost" iconOnly iconLeft={Trash2} aria-label={tx('common.mf698e9b40f')}/><Button variant="success" iconLeft={Check}>{tx('uiKit.example')}</Button><Button variant="secondary" iconLeft={LogOut}>{tx('uiKit.example')}</Button><Button data-testid="kit-loading-toggle" variant="primary" loading={loading} iconRight={ArrowRight} onClick={()=>{setLoading(true);setTimeout(()=>setLoading(false),1500);}}>{loading?tx('uiKit.loading'):tx('uiKit.example')}</Button></div></section>
  <Section title={tx("uiKit.example")}><Container><Card><Badge>{tx("uiKit.example")}</Badge><Input label={tx("hero.m6ba29e82ff")} placeholder={tx("hero.mdcead3a1b0")}/><Input label={tx("hero.m6ba29e82ff")} error={tx("business.invalid")}/></Card></Container></Section>
  <p role="status" className="mt-6">{tx('uiKit.clicked')}: {clicks}</p>
 </div>;
}

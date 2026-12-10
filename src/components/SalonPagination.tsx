import {useState} from 'react';
import {ArrowLeft,ArrowRight,CircleEllipsis} from 'lucide-react';
import {Button} from './ui/Button.jsx';
import {formatNumber,tx} from '../i18n/core';

export function useSalonPage(total:number,pageSize:number,scope=''){
  const [state,setState]=useState({scope,page:1});
  const pages=Math.max(1,Math.ceil(total/pageSize));
  const page=state.scope===scope?Math.min(state.page,pages):1;
  return {page,pages,offset:(page-1)*pageSize,setPage:(next:number)=>setState({scope,page:next})};
}

export function SalonPagination({page,pages,onPage}:{page:number;pages:number;onPage:(page:number)=>void}){
  if(pages<2)return null;
  const visible=[...new Set([1,page-1,page,page+1,pages])].filter(n=>n>=1&&n<=pages).sort((a,b)=>a-b);
  return <nav className="tirmo-pagination" aria-label={tx('salonBrowse.pagination')}>
    <ul>
      <li><Button variant="ghost" className="tirmo-pagination-direction" iconLeft={ArrowLeft} disabled={page===1}
        aria-label={tx('salonBrowse.previous')} onClick={()=>onPage(page-1)}>
        <span className="tirmo-pagination-label">{tx('salonBrowse.previous')}</span>
      </Button></li>
      {visible.flatMap((n,i)=>[
        ...(i>0&&n-visible[i-1]>1?[<li key={'gap-'+n} className="tirmo-pagination-gap" aria-hidden="true"><CircleEllipsis size={17}/></li>]:[]),
        <li key={n}><Button variant={n===page?'secondary':'ghost'} aria-current={n===page?'page':undefined}
          aria-label={tx('salonBrowse.page',{page:formatNumber(n)})} onClick={()=>onPage(n)}>{formatNumber(n)}</Button></li>,
      ])}
      <li><Button variant="ghost" className="tirmo-pagination-direction" iconRight={ArrowRight} disabled={page===pages}
        aria-label={tx('salonBrowse.next')} onClick={()=>onPage(page+1)}>
        <span className="tirmo-pagination-label">{tx('salonBrowse.next')}</span>
      </Button></li>
    </ul>
  </nav>;
}

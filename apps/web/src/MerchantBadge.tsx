import {useState,type CSSProperties,type ReactNode} from 'react';
import {logoFor} from './logos';

type Props={t:Parameters<typeof logoFor>[0];className:string;style?:CSSProperties;children:ReactNode};
export function MerchantBadge(props:Props){
 const src=logoFor(props.t);
 return <Badge key={src} {...props} src={src}/>;
}
function Badge({src,className,style,children}:Props&{src?:string}){
 const [failed,setFailed]=useState(false);
 if(!src||failed)return <span className={className} style={style}>{children}</span>;
 return <span className={'round-icon merchant-logo '+className.replace('round-icon','').trim()}><img src={src} alt="" width={132} height={132} loading="lazy" decoding="async" draggable={false} onError={()=>setFailed(true)}/></span>;
}

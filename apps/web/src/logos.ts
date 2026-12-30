import type {Transaction} from './domain';
import {normalizeText} from './merchants';

const simple=(key:string):[RegExp,string]=>[new RegExp('\\b'+key+'\\b'),key];
export const logoRules:[RegExp,string][]=[
 [/^bizum\b/,'bizum'],[/\buber ?eats\b/,'ubereats'],[/\bprime ?video\b/,'primevideo'],[/\byou ?tube\b/,'youtube'],
 [/^(?:[a-z0-9]+ *\*+ *)?dia\b(?! del? )|\bsupermercados? dia\b/,'dia'],
 [/\b(?:amazon|amzn)\b/,'amazon'],[/\b(?:apple|itunes)\b/,'apple'],
 [/\b(?:chat ?gpt|open ?(?:ai|ia))\b/,'chatgpt'],[/\b(?:anthropic|claude)\b/,'claude'],
 [/\b(?:umh|universidad miguel her(?:nandez)?)\b/,'umh'],
 [/\b(?:corte ?ingles|hipercor)\b/,'corteingles'],[/\b(?:cepsa|moeve)\b/,'cepsa'],[/\b(?:repsol|waylet)\b/,'repsol'],
 [/\bpull *(?:and|&) *bear\b/,'pullandbear'],[/\bh ?& ?m\b|^hm\b/,'hm'],[/\bnorth ?face\b/,'northface'],
 [/\bmc ?donald['’]?s\b/,'mcdonalds'],[/\bdomino['’]?s\b/,'dominos'],[/\bburger ?king\b/,'burgerking'],
 [/\bhbo ?max\b/,'hbomax'],[/\bjust ?eat\b/,'justeat'],[/\bleroy(?: ?merlin)?\b/,'leroy'],
 [/\bmas ?y ?mas\b/,'masymas'],[/\bmedia ?markt\b/,'mediamarkt'],[/\btrade ?republic\b/,'traderepublic'],
 [/\bcaixa ?bank\b/,'caixabank'],[/\bbla ?bla ?car\b/,'blablacar'],
 ...[
  'adidas','airbnb','alcampo','aldi','aliexpress','alsa','ballenoil','bankinter','bbva','bershka','bolt','booking','bp',
  'cabify','carrefour','consum','correos','decathlon','disney','druni','ebay','eroski','fnac','galp','glovo','google',
  'iberia','ikea','ing','kfc','lidl','mango','mercadona','microsoft','movistar','n26','netflix','nike','norauto',
  'openbank','orange','paypal','petroprix','playstation','plenergy','primark','primor','renfe','revolut','ryanair',
  'sabadell','santander','shein','shell','spotify','springfield','starbucks','steam','stradivarius','telepizza','temu',
  'tiendanimal','uber','unicaja','vinted','vodafone','vueling','wallapop','zara',
 ].map(simple),
];
function match(value:string){
 const text=normalizeText(value.replace(/_/g,' '));
 return logoRules.find(([re])=>re.test(text))?.[1];
}
export function logoFor(t:Pick<Transaction,'type'|'merchant'|'toAccount'>):string|undefined{
 const key=(t.type==='transfer'&&t.toAccount?match(t.toAccount):undefined)??match(t.merchant);
 return key?'/logos/'+key+'.webp':undefined;
}

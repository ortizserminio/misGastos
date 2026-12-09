import {it,expect} from 'vitest';
import {isTradeRepublicPdf,parseTradeRepublicPdf} from './trPdf';
const w=(x:number,y:number,str:string)=>({x,y,str});
const head=[w(74,733,'TRADE REPUBLIC BANK GMBH, SUCURSAL EN ESPAÑA'),w(389,697,'FECHA'),w(435,697,'01 dic 2026 - 08 dic 2026'),w(389,688,'IBAN'),w(417,688,'ES0000000000000000000001'),w(469,679,'TRBKESM2XXX'),
 w(74,580,'Cuenta corriente'),w(175,580,'5.901,20 €'),w(258,580,'7,21 €'),w(357,580,'565,53 €'),w(485,580,'5.342,88 €'),w(74,520,'TRANSACCIONES DE CUENTA'),
 w(74,492,'FECHA'),w(102,492,'TIPO'),w(154,492,'DESCRIPCIÓN'),w(412,495,'ENTRADA DE'),w(412,489,'DINERO'),w(450,495,'SALIDA DE'),w(450,489,'DINERO'),w(495,492,'BALANCE')];
const rows=[w(74,473,'01 dic'),w(74,465,'2026'),w(102,469,'Interés'),w(154,469,'Interest payment'),w(412,469,'7,21 €'),w(483,469,'5.908,41 €'),
 w(74,441,'02 dic'),w(74,433,'2026'),w(102,437,'Operar'),w(154,441,'Savings plan execution IE00B5BMR087 iShares VII plc - iShares Core S&P 500'),w(154,433,'UCITS ETF USD (Acc), quantity: 0.135593'),w(450,437,'100,00 €'),w(483,437,'5.808,41 €'),
 w(74,409,'04 dic'),w(74,402,'2026'),w(102,409,'Transacción'),w(102,402,'con tarjeta'),w(154,406,'RENFE AVE 62002'),w(450,406,'10,00 €'),w(483,406,'5.798,41 €'),
 w(74,283,'06 dic'),w(74,275,'2026'),w(102,279,'Transferencia'),w(154,279,'Outgoing transfer for Ana Prueba (ES0000000000000000000002)'),w(450,279,'80,00 €'),w(483,279,'5.718,41 €'),
 w(74,128,'RESUMEN DEL BALANCE'),w(74,28,'Creado en 2026-12-09 09:08:58 Europe/Madrid (UTC+01:00)')];
it('reads trade republic pdf statements',()=>{const p=[[...head,...rows]];expect(isTradeRepublicPdf(p)).toBe(true);const st=parseTradeRepublicPdf(p);
 expect(st.ownIban).toBe('ES0000000000000000000001');expect(st.opening).toEqual({date:'2026-12-01',valueCents:590120});
 expect(st.rows.map(r=>[r.date,r.amountCents,r.kind,r.description])).toEqual([['2026-12-01',721,'interest','Intereses Trade Republic'],['2026-12-02',-10000,'trade','iShares VII plc - iShares Core S&P 500 UCITS ETF USD (Acc)'],['2026-12-04',-1000,'card','RENFE AVE 62002'],['2026-12-06',-8000,'transfer','Ana Prueba']]);
 expect(st.rows[3]).toMatchObject({counterpartyName:'Ana Prueba',counterpartyIban:'ES0000000000000000000002'});});

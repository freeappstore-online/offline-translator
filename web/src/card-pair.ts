import {isCardLanguage,type Language} from './languages'
import type {Phrase} from './phrases'
import type {PersonalCard} from './personal-cards'
export type PairCardRow={key:string;original:string;text:string;source:Language;target:Language;personal?:PersonalCard;phrase?:Phrase}
export function cardsForPair(cards:readonly Phrase[],personalCards:readonly PersonalCard[],from:Language,to:Language):PairCardRow[]{
 if(from===to)return []
 const shared:PairCardRow[]=isCardLanguage(from)&&isCardLanguage(to)?cards.map(phrase=>({key:'shared:'+phrase.id,original:phrase[from],text:phrase[to],source:from,target:to,phrase})):[]
 const personal=personalCards.flatMap(card=>{
  const original=from===card.source?card.original:card.translations[from]?.text
  const text=to===card.source?card.original:card.translations[to]?.text
  return original&&text?[{key:'personal:'+card.id,original,text,source:from,target:to,personal:card}]:[]
 })
 return [...shared,...personal]
}

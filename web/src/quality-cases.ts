import seed from '../../dataset/evaluation/quality-seeds-v1.json'
import smoke from '../../dataset/evaluation/smoke-v1.json'
import type {Language} from './languages'
export const qualityTestSet=seed.id+'@'+seed.revision
export function qualityCases(from:Language,to:Language){return [{id:'station',original:smoke.phrases[from],reference:smoke.phrases[to],referenceStatus:smoke.referenceStatus},...seed.caseIds.map((id,index)=>({id,original:seed.phrases[from][index],reference:seed.phrases[to][index],referenceStatus:seed.referenceStatus}))]}

export const qualityPolicyVersion: string
export function screenTranslation(entry: { original:string;translation?:string|null;from:string;to:string;error?:string }): {policyVersion:string;status:string;flags:string[];meaning:'not-assessed'}
export function releaseReadiness(rows: {entry:Parameters<typeof screenTranslation>[0];judgments?:unknown[];human?:{action:string}}[]): {total:number;technicalFailures:number;flagged:number;agentAssessed:number;humanAccepted:number;status:string;policyVersion:string}

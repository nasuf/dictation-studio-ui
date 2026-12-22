export type Evidence = { channelId:string; videoId:string; index:number; transcriptVersion:string; word?:string; typed?:string };
export type Ability = {key:string; total:number; errors:number; score:number|null; videos:number; previous?:number|null};
export type Focus = {key:string; errors:number; total:number; videos:number; evidence:Evidence[]; note?:string};
export type MistakeWord = {word:string; errors:number; videos:number; status:"recovered"|"improving"|"review"; evidence:Evidence[]};
export type TrainingDay = {day:number; minutes:number; skill:string|null; kind:"review"|"transfer"|"test"|"mixed"};
export type Trend = {date:string; accuracy:number|null; sentences:number; review:number|null; semantic:number|null};
export type StageContent = {
  summary:string; strengths:string[]; tips:string[]; ai:boolean;
  videos:number; sentences:number; accuracy:number|null; reviewAccuracy:number|null; semanticCount:number;
  abilities:Ability[]; focus:Focus[]; words:MistakeWord[]; plan:TrainingDay[];
  comparison:{current:number;previous:number;level:number;sentences:number;previousSentences:number}|null;
  recovered:number; repeated:number;
  trends:Trend[];
};
export type StageMeta = {id:number; language:string; milestone:number; explanationLanguage:string; trial:boolean; createdAt:string; unread:boolean};
export type StageReport = StageMeta & {content:StageContent; completedDays:number[]};
export type LanguageProgress = {language:string; practiceVideos?:number; practiceSentences?:number; videos:number; sentences:number; next:number; accuracy:number|null; minutes:number|null};
export type ListeningOverview = {
  full:boolean; trialUsed:boolean; languages:LanguageProgress[]; history:StageMeta[]; pending:string[];
  exhausted?:string[]; retryAfterSeconds?:Record<string,number>;
  failed:string[]; minSentences:number; minPerVideo:number; interval:number;
};

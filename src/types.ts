export type VoiceWorkflow = {projectId:string;status:'running'|'stopping'|'stopped'|'failed'|'needs_setup'|'complete';step:number;steps:string[];provider:string;filename:string;startedAt:number;finishedAt?:number;message:string};
export type VoiceCatalog = {voices:{id:string;name:string;previewUrl:string}[];models:{id:string;name:string;description:string}[]};
export type PropAttachment = { holderId:string; hand:'left'|'right'; releaseAt:number; flightDuration:number; offset:[number,number,number]; rotationOffset:[number,number,number]; pickup?:{holderId:string;hand:'left'|'right';startAt:number;duration:number;offset:[number,number,number];rotationOffset:[number,number,number]} };
export type CodeCharacterPreset = 'teal-friend'|'stripe-friend'|'sash-friend'|'77-skier'|'dew'|'ren';
export type CharacterControl = {
  at:number;
  mood?:string;
  gaze?:[number,number,number];
  bodyRotation?:[number,number,number];
  headRotation?:[number,number,number];
  leftHand?:[number,number,number];
  rightHand?:[number,number,number];
  leftFoot?:[number,number,number];
  rightFoot?:[number,number,number];
  rootOffset?:[number,number,number];
};
export type Element3D = {
  id:string;
  type:'box'|'sphere'|'cylinder'|'tapered-cylinder'|'capsule'|'cone'|'mug'|'text'|'model'|'sprite-character'|'code-character';
  position:[number,number,number];
  scale:[number,number,number];
  color:string;
  skin?:string;
  hair?:string;
  mood?:string;
  facing?:number;
  characterPreset?:'patrol-soldier'|CodeCharacterPreset;
  controls?:CharacterControl[];
  headTextureDataUrl?:string;
  bodyTextureDataUrl?:string;
  text?:string;
  labelOffset?:[number,number,number];
  labelScale?:[number,number];
  texture?:'brick'|'wood'|'stone'|'fabric'|'snow';
  rotation?:[number,number,number];
  motionStart?:number;
  motion?:'none'|'spin'|'bob'|'slide'|'float'|'walk-bob'|'walk-leg-left'|'walk-leg-right'|'walk-arm-left'|'walk-arm-right'|'sit-body'|'sit-head'|'sit-limb'|'jolt'|'blink';
  asset?:string;
  action?:string;
  actionAt?:number;
  travel?:{to:[number,number,number];startAt:number;duration:number};
  attachment?:PropAttachment;
};
export type CameraPathKey = { at:number; position:[number,number,number]; target:[number,number,number] };
export type Shot = { id:string; title:string; duration:number; background:string; floorColor?:string; floorTexture?:'brick'|'wood'|'stone'|'snow'; lighting?:string; camera?:{position?:[number,number,number];target?:[number,number,number];move?:[number,number,number]|'push'|'truck'|'static';push?:number;lens?:number;path?:CameraPathKey[]}; elements:Element3D[]; narration?:string; modelAssetId?:string };
export type Scene = { shots:Shot[]; kit?:string; style?:string; renderEngine?:string; flow_prompt_path?:string; plan?:unknown; format?:string; html?:string; files?:Record<string,string>; preview_path?:string; uss?:Record<string,unknown>; modelAssets?:{id:string;name:string;dataUrl:string}[] };
export type Job = { id:number; stage:string; status:string; log:string; error:string; started_at:string; options?:Record<string,unknown> };
export type Project = { id:string; title:string; topic:string; style:string; quality:string; duration:number; channel:string; directions:string; script:string; scene_json:string; scene:Scene; voice_path:string; audio_cleaned?:boolean; sound_mixed?:boolean; music_path?:string; timing?:{source:string;duration:number;words:{text:string;start:number;end:number}[]}|null; verification?:{summary:string;issues:{shotId:string;severity:string;description:string}[]}|null; export_path?:string; thumbnail_path?:string; youtube_id?:string; scheduled_at?:string; status:string; thumbnail_prompt:string; created_at:string; updated_at:string; jobs:Job[] };
export type CreateInput = { autoMode?:boolean; generateScript?:boolean; voiceFile?:string; format?:'vertical'|'wide'; title:string; topic:string; style:string; quality:string; duration:number; channel:string; directions:string; script:string };
export type DocumentarySource={id:string;url:string;title:string;creator:string;license:string;accessedAt:string;licenseUrl?:string;creatorUrl?:string;attribution?:string};
export type DocumentaryClaim={id:string;text:string;sourceIds:string[];shotId?:string};
export type DocumentaryAsset={id:string;path:string;sourceId:string;license:string;shotId:string;title:string};
export type DocumentaryResearch={sources:DocumentarySource[];claims:DocumentaryClaim[];assets:DocumentaryAsset[]};
export type OpenverseImage={id:string;url:string;thumbnail:string;title:string;creator:string;creatorUrl:string;landingUrl:string;license:string;licenseVersion:string;licenseUrl:string;attribution:string};
export type MemoryRule = { id:number; scope:'global'|'project'; project_id:string|null; rule:string; created_at:string };
export type RoutineRun = {id:number;project_id:string;status:string;stage_index:number;options:{voiceProvider?:string;auto?:boolean};error:string;started_at:string;updated_at:string};
export type LibraryAsset = {id:string;name:string;source:string;pack:string;kind:'character'|'environment'|'prop';format:string;skinned:boolean;KB:number;clips:number;file:string};
export type LibraryIndex = {root:string;exists:boolean;generated:string;licenses:Record<string,string>;counts:{assets:number;characters:number;environments:number;props:number;packs:number;clips:number};assets:LibraryAsset[]};
export type AIProvider='claude'|'codex'|'opencode';
export type YouTubeChannel={id:string;title:string;viewCount:number;subscriberCount:number|null;videoCount:number};
export type YouTubeChannelAnalytics={
  startDate:string;endDate:string;
  summary:{views:number;watchMinutes:number;averageViewSeconds:number;subscribersGained:number;subscribersLost:number};
  daily:{date:string;views:number;subscribersGained:number;subscribersLost:number}[];
  topVideos:{id:string;title:string;views:number;watchMinutes:number}[];
};
export type ReviewFrameApi = { reviewFrames(id:string):Promise<{shotId:string;time:number;dataUrl:string}[]> };
export type DesktopApi = { libraryList():Promise<LibraryIndex>; libraryRefresh():Promise<LibraryIndex>; importBlockbenchModel(id:string,shotId:string):Promise<Project|null>; voiceStatus(id:string):Promise<VoiceWorkflow|null>; startVoice(id:string,options:Record<string,unknown>):Promise<VoiceWorkflow|null>; resumeVoice(id:string):Promise<VoiceWorkflow|null>; stopVoice(id:string):Promise<VoiceWorkflow|null>; voiceCatalog():Promise<VoiceCatalog>; list():Promise<Project[]>; pickAudio():Promise<{path:string;name:string}|null>; pathForFile?(file:File):string; chapters(id:string):Promise<string>; youtubeText(id:string):Promise<unknown>; create(input:CreateInput):Promise<Project>; update(id:string,patch:Partial<Project>):Promise<Project>; readResearch(id:string):Promise<DocumentaryResearch>; saveResearch(id:string,research:DocumentaryResearch):Promise<DocumentaryResearch>; searchOpenverseImages(query:string):Promise<OpenverseImage[]>; addDocumentaryImage(id:string,sourceId:string,shotId:string):Promise<DocumentaryResearch>; runStage(id:string,stage:string,options?:Record<string,unknown>):Promise<Project>; listRoutines():Promise<RoutineRun[]>; routineResearch(id:string):Promise<{query:string;checkedAt:string;videos:{title:string;channel:string;views:number;viewsPerDay:number;url:string}[];concept:{title:string;angle:string}}|null>; startRoutine(projectId:string,options?:Record<string,unknown>):Promise<RoutineRun>; resumeRoutine(id:number):Promise<RoutineRun>; chooseAudio(id:string):Promise<Project|null>; chooseMusic(id:string):Promise<Project|null>; readAudio(id:string):Promise<number[]|null>; readThumbnail(id:string):Promise<string|null>; thumbnailFrame(id:string,time:number):Promise<string>; saveThumbnail(id:string,bytes:number[]):Promise<Project>; generateImage?(id:string,prompt:string):Promise<{file:string;dataUrl:string}|null>; undoSceneEdit?(id:string):Promise<Project>; sceneEditHistory?(id:string):Promise<{id:number;instruction:string;created_at:string}[]>; videoUrl(id:string,preview?:boolean):Promise<string|null>; exportVideo(id:string,bytes:number[]):Promise<string|null>; getStatus():Promise<{ffmpeg?:boolean;whisper?:boolean;blender?:boolean;modern_gl?:boolean;claude:boolean;codex:boolean;opencode:boolean;provider:string;workspace:string;platform:string}>; getSettings():Promise<Record<string,string|boolean>>; setSetting(key:string,value:string):Promise<Record<string,string|boolean>>; testAIProvider(provider:AIProvider):Promise<{provider:AIProvider;reply:string}>; openGoogleFlow?():Promise<void>; importFlowImages?(id:string):Promise<Project|null>; connectYouTube():Promise<YouTubeChannel[]>; youtubeChannels():Promise<YouTubeChannel[]>; youtubeChannelAnalytics(channelId:string):Promise<YouTubeChannelAnalytics>; youtubeInsights(id:string):Promise<{comments:{id:string;text:string;likes:number;publishedAt:string}[];analytics:{summary:unknown[]|null;retention:number[][]}}>; findTopics(channelUrl:string):Promise<{channel:{id:string;title:string};videos:{id:string;title:string;views:number;thumbnail:string}[];topics:{title:string;angle:string;reason:string}[]}>; listMemory():Promise<MemoryRule[]>; addMemory(scope:string,projectId:string|null,rule:string):Promise<MemoryRule[]>; deleteMemory(id:number):Promise<MemoryRule[]>; openProject(id:string):Promise<void>; importDocumentary?(id:string):Promise<{title:string}|null>; documentaryPreview?(filmDir:string):Promise<string>;deleteProject(id:string):Promise<void>; onChange(cb:(event:{type:string;workflow?:VoiceWorkflow;project?:Project;projectId?:string;stage?:string;text?:string;value?:number;remaining?:number|null})=>void):()=>void };
declare global { interface Window { creatorize?:(DesktopApi & ReviewFrameApi) } }




function createVoiceWorkflow({getProject,runStage,canTime,broadcast}){
  const states=new Map(),controllers=new Map(),savedOptions=new Map();
  const emit=state=>{states.set(state.projectId,state);broadcast({type:'voice-workflow',projectId:state.projectId,workflow:{...state,steps:[...state.steps]}});};
  async function execute(state,options,controller){
    const signal=controller.signal;
    try{
      for(let index=0;index<(options.prepare===false?1:3);index++){
        signal.throwIfAborted();state.step=index;state.steps[index]='running';emit(state);
        let project=getProject(state.projectId);
        if(index===0){
          if(!['recording','existing'].includes(options.provider))await runStage(state.projectId,'voice',options,signal);
          else if(!project.voice_path)throw new Error('Choose a recording first.');
          project=getProject(state.projectId);state.filename=project.voice_path.split(/[\\/]/).pop();
        }else if(index===1){
          if(!project.audio_cleaned)await runStage(state.projectId,'sound',{},signal);
        }else if(!project.timing?.words?.length){
          if(!canTime()){
            state.steps[index]='needs_setup';state.status='needs_setup';state.message='Audio is cleaned. Configure Whisper in Settings to time the words, then resume here. You can also continue without word-timed captions.';return;
          }
          await runStage(state.projectId,'align',{},signal);
        }
        signal.throwIfAborted();state.steps[index]='complete';emit(state);
      }
      state.status='complete';state.message=options.prepare===false?'Voiceover added.':'Voiceover ready. Audio cleaned and words timed.';
      if(options.prepare===false)state.steps.splice(1,2,'not_requested','not_requested');
    }catch(error){
      state.status=signal.aborted?'stopped':'failed';state.steps[state.step]=state.status;
      state.message=signal.aborted?'Stopped. Completed audio steps are saved.':String(error.message||error);
    }finally{state.finishedAt=Date.now();controllers.delete(state.projectId);emit(state);}
  }
  const api={
    get:id=>states.get(id)||null,
    start(id,options={}){
      if(controllers.has(id))throw new Error('Voiceover preparation is already running.');
      savedOptions.set(id,{...options});
      const state={projectId:id,status:'running',step:0,steps:['pending','pending','pending'],provider:options.provider||'existing',filename:'Voiceover',startedAt:Date.now(),message:''};
      const controller=new AbortController();controllers.set(id,controller);emit(state);
      void execute(state,{...options,provider:state.provider},controller);
      return {...state,steps:[...state.steps]};
    },
    resume(id){
      const previous=states.get(id);if(!previous)throw new Error('No voiceover preparation to resume.');
      const options={...savedOptions.get(id)};
      if(previous.steps[0]==='complete')options.provider='existing';
      return api.start(id,options);
    },
    stop(id){const state=states.get(id);if(controllers.has(id)){state.status='stopping';emit(state);controllers.get(id).abort();}return state;},
    active:id=>controllers.has(id)
  };
  return api;
}
module.exports={createVoiceWorkflow};

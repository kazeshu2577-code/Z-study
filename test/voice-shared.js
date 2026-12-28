(async()=>{
  const stats = await window.qj.runtimeStats(true)
  const voice = await window.qj.voiceCloneStatus()
  const has = key => stats.components.find(c=>c.key===key)?.ok
  if (!has('moodModel') || has('prosody')!==false || has('voiceClone')!==false || has('voicePacks')!==false || voice.refReady || voice.trained.length) throw Error('Unexpected state for new user')
  return 'bundled MiniLM detected without engine, voice packs or private reference'
})();
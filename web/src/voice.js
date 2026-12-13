// Called first by a user gesture so mobile browsers can unlock speech.
export function speech(setMessage){
  let current=null,timer,pending=null
  function cancel(){
    pending=null
    clearTimeout(timer)
    if(current){
      current.onstart=current.onend=current.onerror=null
      current=null
      window.speechSynthesis?.cancel()
    }
  }
  function say(text,priority=false){
    const synth=window.speechSynthesis
    if(!synth||!window.SpeechSynthesisUtterance){
      setMessage('Voice unavailable. Try a browser with speech synthesis.')
      return
    }
    if(current&&!priority)return
    // Let a spoken number finish. Keep only the newest pending count.
    const counting=/^\d+$/.test(text)
    if(counting&&current&&/^\d+$/.test(current.text)){pending=text;return}
    cancel()
    const phrase=new SpeechSynthesisUtterance(text)
    current=phrase
    phrase.lang='en-US'
    phrase.rate=counting?1.35:1.1
    const voices=synth.getVoices().filter(v=>/^en[-_]/i.test(v.lang))
    phrase.voice=voices.find(v=>v.localService)??voices[0]??null
    phrase.onstart=()=>{clearTimeout(timer);setMessage('');timer=setTimeout(cancel,counting?2500:8500)}
    phrase.onend=()=>{
      clearTimeout(timer);current=null
      if(pending)say(pending,true)
    }
    phrase.onerror=()=>{
      clearTimeout(timer);current=null
      setMessage('Voice could not play. Check your English speech voice and site audio, then test again.')
    }
    timer=setTimeout(()=>{
      cancel()
      setMessage('Speech did not start. Check site audio and tap Test voice.')
    },3500)
    try{synth.resume();synth.speak(phrase)}catch{phrase.onerror()}
  }
  return {say,cancel}
}

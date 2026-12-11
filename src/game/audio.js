// Small synthesized effects: no external assets, and audio starts only after a user gesture.
let context;
export function unlockAudio() {
  try {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    context ||= new Audio();
    if (context.state === 'suspended') context.resume().catch(()=>{});
  } catch { /* Audio is optional. */ }
}
export function playEffect(kind) {
  if (!context || context.state !== 'running') return;
  const config={shot:[115,.08,'square',.025],punch:[95,.07,'sine',.04],pickup:[620,.22,'sine',.04],enter:[170,.1,'triangle',.025]}[kind];
  if (!config) return;
  const [frequency,duration,type,volume]=config;
  const oscillator=context.createOscillator(), gain=context.createGain(), now=context.currentTime;
  oscillator.type=type; oscillator.frequency.setValueAtTime(frequency,now);
  oscillator.frequency.exponentialRampToValueAtTime(kind==='pickup'?frequency*1.5:frequency*.55,now+duration);
  gain.gain.setValueAtTime(volume,now);gain.gain.exponentialRampToValueAtTime(.0001,now+duration);
  oscillator.connect(gain);gain.connect(context.destination);oscillator.start(now);oscillator.stop(now+duration);
}

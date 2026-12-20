/* Mono, pre-rendered PCM. Each cue plays through one short-lived source. */
const rate = 22050;
const tau = Math.PI * 2;
const sin = Math.sin;
const ping = (hz, t, decay) => sin(tau * hz * t) * Math.exp(-decay * t);
const drop = (t, base, sweep, decay) =>
  sin(tau * base * t + sweep * (1 - Math.exp(-24 * t))) * Math.exp(-decay * t);

const cues = {
  jab: [.13, (t, n) => .7 * drop(t, 92, 30, 32) + n * Math.exp(-90*t)],
  kick: [.26, (t, n) => drop(t, 65, 49, 15) + .5*n*Math.exp(-50*t)],
  slam: [.46, (t, n, low) => drop(t, 46, 38, 8) + 2*low*Math.exp(-9*t)],
  block: [.23, t => .5*ping(920,t,28) + .3*ping(1477,t,19) + .2*ping(2381,t,32)],
  whiff: [.16, (t, n, low) => 3*low*sin(Math.PI*t/.16)**2],
  start: [.46, t => t < .15 ? .6*ping(392,t,15) : .7*ping(587,t-.15,9)],
  ko: [.64, t => drop(t, 57, 87, 5) + .3*ping(117,t,4)],
  beep: [.09, t => .55*ping(880,t,28)],
};
const elements = {
  inferno: (t,n,low) => 2.5*low + .7*n*(sin(137*t + 3*sin(39*t))>.83),
  frost: (t,n) => .35*n*Math.exp(-24*t) + .4*ping(1568,t,6) + .3*ping(2321,t,9) + .2*ping(3119,t,12),
  volt: (t,n) => .56*sin(tau*480*t + 14*sin(tau*87*t))*Math.sign(sin(80*t)) + .22*n,
  terra: (t,n,low) => .77*drop(t,49,42,5) + 2*low*(.6+.4*sin(39*t)),
  zephyr: (t,n,low) => 2.8*low*sin(Math.PI*Math.min(1,t/.44)) + .14*sin(tau*580*t + 12*sin(14*t)),
  umbra: t => .55*ping(69,t,2) + .35*ping(73,t,2) + .55*drop(t,40,39,7),
};
for (const [name, wave] of Object.entries(elements)) {
  cues[name] = [.48, (t,n,low) => wave(t,n,low)*Math.exp(-4*t)];
  cues[name+'Ultimate'] = [.85, (t,n,low) => wave(t*.8,n,low)*Math.exp(-2.7*t)
    + (t>.16 ? .55*drop(t-.16,48,35,8) : 0)];
}

export const settings = {master:.75, music:.32, effects:.82, muted:false, quality:'auto'};
try {
  const saved = JSON.parse(localStorage.getItem('ec:mixer')) || {};
  for (const key of ['master','music','effects'])
    if (Number.isFinite(saved[key])) settings[key] = Math.max(0,Math.min(1,saved[key]));
  settings.muted = saved.muted === true;
  if (/^(auto|[0-5])$/.test(saved.quality)) settings.quality = String(saved.quality);
} catch {}

let context, master, effects, music, active = false;
const buffers = new Map(), voices = new Set();
let drone;
function levels() {
  if (!context) return;
  for (const [gain,value] of [[master,settings.muted?0:settings.master],[effects,settings.effects],[music,settings.music]])
    gain.gain.setTargetAtTime(value,context.currentTime,.012);
  const audible = active && !settings.muted && settings.master>0 && settings.music>0;
  if (audible && !drone) {
    drone=context.createBufferSource();
    drone.buffer=buffers.get('ambience');
    drone.loop=true;
    drone.connect(music);
    drone.start();
  } else if (!audible && drone) {
    drone.stop(); drone.disconnect(); drone=null;
  }
}
export function saveSetting(key,value) {
  settings[key]=value;
  try {localStorage.setItem('ec:mixer',JSON.stringify(settings));} catch {}
  levels();
}
export async function unlock() {
  const Audio=window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  if (!context) {
    context=new Audio();
    master=context.createGain(); effects=context.createGain(); music=context.createGain();
    effects.connect(master); music.connect(master); master.connect(context.destination);
    for (const [key,[duration,wave]] of Object.entries({...cues,
      ambience:[2,t=>.023*(sin(tau*55*t)+.45*sin(tau*82.5*t))*(.8+.2*sin(Math.PI*t))]})) {
      const buf=context.createBuffer(1,Math.ceil(rate*duration),rate), data=buf.getChannelData(0);
      let low=0;
      for (let i=0;i<data.length;i++) {
        const t=i/rate,n=Math.random()*2-1;
        low+=.13*(n-low);
        const edge=key==='ambience'?1:Math.min(1,t/.003,(duration-t)/.025);
        data[i]=.54*edge*wave(t,n,low);
      }
      buffers.set(key,buf);
    }
    levels();
  }
  if (context.state!=='running') await context.resume();
  return context.state==='running';
}
export function ambience(on) {
  if (active===on) return;
  active=on; levels();
}
export function play(key) {
  if (!context || settings.muted || !settings.master || !settings.effects || voices.size>=16) return;
  const buffer=buffers.get(key);
  if (!buffer) return;
  const source=context.createBufferSource();
  source.buffer=buffer;
  source.connect(effects); voices.add(source);
  source.onended=()=>{voices.delete(source); source.disconnect();};
  source.start();
}

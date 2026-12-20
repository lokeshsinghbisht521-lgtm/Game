import {play} from './fight-audio.js';

let previous, lastContact;
export function resetFightSound() {
  previous=null;
  lastContact=-1;
}
resetFightSound();

export function soundFrame(view, quiet=false) {
  if (previous && view.tick<previous.tick) resetFightSound();
  const emit=quiet ? silent : play;
  if (!previous && view.phase==='fight') emit('start');
  let newest=lastContact;
  for (const event of view.effects) {
    if (!(event.frame>lastContact)) continue;
    newest=Math.max(newest,event.frame);
    if (event.kind==='block') {emit('block');continue;}
    const [a,b]=view.fighters;
    const distance=f=>Math.hypot(f.x-event.x,f.z-event.z);
    const attacker=distance(a)<distance(b)?1:0;
    const move=view.fighters[attacker].move ?? previous?.fighters[attacker].move;
    const key=move?.key || '';
    emit(key.startsWith('throw')?'slam':event.strong || /kick|heavy|[34]$/.test(key)?'kick':'jab');
  }
  for (const [i,f] of view.fighters.entries()) {
    const m=f.move, old=previous?.fighters[i].move;
    if (m) {
      const same=old?.key===m.key && old.age<=m.age;
      if (m.key==='skill' && m.connected && !(same && old.connected)) emit(f.element);
      if (m.key==='ultimate' && m.phase!=='startup' && !(same && old.phase!=='startup')) emit(f.element+'Ultimate');
      if (!m.connected && m.phase==='recovery' && !(same && old.phase==='recovery')) emit('whiff');
    }
  }
  // Missed projectiles leave the arena or expire. Landed bolts already emitted contact.
  for (const p of previous?.projectiles ?? []) {
    if (!view.projectiles.some(q=>q.owner===p.owner) &&
        !view.effects.some(e=>e.frame>lastContact && e.element===p.element)) emit('whiff');
  }
  const seconds=99-Math.floor(view.tick/20);
  if (view.phase==='fight' && seconds>=1 && seconds<=10 && previous &&
      Math.floor(previous.tick/20)!==Math.floor(view.tick/20)) emit('beep');
  if (view.phase==='over' && previous?.phase==='fight' && view.fighters.some(f=>f.hp<=0)) emit('ko');
  previous=view;
  lastContact=newest;
}
function silent() {}

// Each lesson reads the same inputs that the local simulation consumed.
export const lessons = [
  ['move','Move','Press A or D to walk.'],
  ['dash','Dash','Tap Left Shift to dash.'],
  ['step','Sidestep','Tap W or E to sidestep.'],
  ['crouch','Crouch','Hold S to crouch.'],
  ['jump','Jump','Press Space to jump.'],
  ['guard','Guard','Hold H to raise your guard.'],
  ['light','Left punch','Press 1 to land a jab.'],
  ['right','Right punch','Press 2 to land a right punch.'],
  ['kick','Left kick','Press 3 to land a left kick.'],
  ['heavy','Right kick','Press 4 to land a heavy kick.'],
  ['low1','Low attack','Hold S and press 1 to hit below the standing guard.'],
  ['throw1','Throw','Press 1 and 3 together to grab and slam the dummy.'],
  ['break','Throw break','Wait for the grab, then tap 1 to break it.'],
  ['combo','Two-hit combo','Land 1, then immediately tap 2 to chain a right punch.'],
  ['skill','Elemental skill','Press G to cast. A skill spends 18 energy.'],
  ['ultimate','Ultimate','Press R to unleash your ultimate. Attacks build energy; the ultimate spends a full 100.'],
];
const buttons = ['dash','ssl','ssr','down','jump','guard','attack','right','kick','heavy','skill','ultimate'];
const strikeButton = {light:'attack',right:'right',kick:'kick',heavy:'heavy',low1:'attack'};
export function lessonAttempt() {
  return {log:[],held:{},chained:false,frame:0};
}
export function checkLesson(id, attempt, input, before, after) {
  const tick=++attempt.frame;
  const log=attempt.log;
  for (const key of buttons) {
    if (input[key] && !attempt.held[key]) log.push({key,tick});
  }
  if (input.mx && !attempt.held.mx) log.push({key:'move',tick});
  if (log.length>32) log.splice(0,log.length-32);
  attempt.held=input;
  const used=(key,within=60)=>log.some(e=>e.key===key && tick-e.tick<=within);
  const move=after.move;
  if (strikeButton[id])
    return used(strikeButton[id]) && move?.key===id && move.contact==='hit' &&
      (id!=='low1' || input.down || used('down'));
  switch(id) {
    case 'move': return used('move') && Math.hypot(after.x-before.x,after.z-before.z)>.0001;
    case 'dash': return used('dash') && after.dashCd>before.dashCd;
    case 'step': return (used('ssl') || used('ssr')) && after.step>before.step;
    case 'crouch': return used('down') && after.crouch;
    case 'jump': return used('jump') && before.grounded && !after.grounded;
    case 'guard': return used('guard') && after.guard;
    case 'throw1': return used('attack') && used('kick') && before.grabbing==='throw1' && !after.grabbing && move?.key==='throw1';
    case 'break': return used('attack',14) && before.grabbed==='throw1' && !after.grabbed && after.hp===before.hp;
    case 'combo':
      if (before.move?.key==='light' && move?.key==='right')
        attempt.chained=before.move.contact==='hit' && used('attack') && used('right');
      else if (move?.key!=='right') attempt.chained=false;
      return attempt.chained && move?.contact==='hit';
    case 'skill': return used('skill') && move?.key==='skill' && move.connected;
    case 'ultimate': return used('ultimate') && move?.key==='ultimate' && move.phase==='active';
    default: return false;
  }
}

import { expect, it } from 'vitest';
import { setup, applyAction } from '../src/logic.js';
import { checkLesson, lessonAttempt } from '../public/tutorial.js';

function practise(id, inputForFrame, dummyInput = {}) {
  let state = setup(['a','b']);
  state.fighters[0].x = -.9;
  state.fighters[1].x = .9;
  const attempt = lessonAttempt();
  for (let i=0; i<75; i++) {
    const before = state.fighters[0];
    const input = inputForFrame(before,i);
    state = applyAction(state,'a',{type:'input',input});
    state = applyAction(state,'b',{type:'input',input:dummyInput});
    state = applyAction(state,null,{type:'tick',frames:1});
    if (checkLesson(id,attempt,input,before,state.fighters[0])) return true;
  }
  return false;
}
it('awards a throw break only on a successful matching input',()=>{
  const grab = {attack:true,kick:true};
  expect(practise('break',f=>({attack:!!f.grabbed}),grab)).toBe(true);
  expect(practise('break',f=>({right:!!f.grabbed}),grab)).toBe(false);
});
it('requires a landed jab cancel for the combo lesson',()=>{
  expect(practise('combo',(f,i)=>({attack:i===0,right:f.move?.contact==='hit'}))).toBe(true);
  expect(practise('combo',(_,i)=>({attack:i===0,right:i===45}))).toBe(false);
});

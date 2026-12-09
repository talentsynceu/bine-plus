const fs=require('node:fs'), vm=require('node:vm'), assert=require('node:assert/strict'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const data=html.match(/id="catalog">([\s\S]*?)<\/script>/)[1];
const code=html.match(/<script>([\s\S]*?)<\/script>/)[1];
const nodes=new Map(),handlers={},windowEvents={};
function node(key){
 if(!nodes.has(key))nodes.set(key,{textContent:'',value:'',innerHTML:'',hidden:false,style:{},dataset:{},classList:{toggle(){}},focus(){},querySelectorAll(){return []},setAttribute(){},addEventListener(name,fn){handlers[key+':'+name]=fn},querySelector(selector){return node(key+selector)}});
 return nodes.get(key);
}
node('catalog').textContent=data;
const location={hash:'',href:'http://local/#acasa'};
const history={state:null,replaceState(marker,title,href){this.state=marker;if(href)location.hash=href;},pushState(marker,title,href){this.state=marker;location.hash=href;},back(){}};
const storage=new Map(),localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),get length(){return storage.size},key:n=>[...storage.keys()][n]};
const document={documentElement:{},getElementById:node,querySelector:node,body:node('body'),addEventListener:(k,fn)=>handlers[k]=fn};
const context=vm.createContext({window:{addEventListener:(e,fn)=>windowEvents[e]=fn,scrollTo(){}},document,location,history,localStorage,URL,console,setTimeout:()=>0,clearTimeout(){},assert});
vm.runInContext(code,context);
const checks = `
const profiles=[{who:'adult',gender:'F'},{who:'adult',gender:'M'},...Array.from({length:12},(_,age)=>({who:'kid',unit:'months',age})),...Array.from({length:17},(_,i)=>({who:'kid',unit:'years',age:i+1}))];
let cases=0, edges=0, categoryCases=0, breastfeedingCases=0;
function atIdentity(profile,slug=profile.who==='kid'?'copii':'somn',sub=null){
 state.quiz=blankQuiz(null);state.profile=null;
 assert.equal(state.quiz.step,'category');assert(!canContinueQuiz(state.quiz));
 advance('next');assert.equal(state.quiz.step,'category');
 chooseQuizCategory(slug);assert(canContinueQuiz(state.quiz));
 assert(!app.innerHTML.includes('class="pc"'));
 advance('next');assert.equal(state.quiz.step,'subcategory');assert(!canContinueQuiz(state.quiz));
 advance('next');assert.equal(state.quiz.step,'subcategory');
 chooseQuizSubcategory(sub??[...quizSubgroups(state.quiz).keys()][0]);
 assert(canContinueQuiz(state.quiz));assert(!app.innerHTML.includes('class="pc"'));
 advance('next');assert.equal(state.quiz.step,'who');assert(!canContinueQuiz(state.quiz));
 if(profile.who==='adult')advance(profile.gender);
 else Object.assign(state.quiz,profile);
 assert(canContinueQuiz(state.quiz));
}
function atAllergy(profile){
 atIdentity(profile);advance('next');
 if(profile.gender==='F'&&profile.who==='adult'){
  assert.equal(state.quiz.step,'breastfeeding');advance('no');advance('next');
 }
 assert.equal(state.quiz.step,'allergy');
}
for(const profile of profiles){
 for(const stop of [0,1,2,3]){
  atAllergy(profile);
  for(let i=0;i<stop;i++){
    const step=state.quiz.step;
    advance('next');assert.equal(state.quiz.step,step);
    advance('yes');advance('no');assert.equal(state.quiz.step,step);
    assert(app.innerHTML.includes('data-qa="no" aria-pressed="true"'));
    advance('next');
  }
  if(stop<3){
   advance('yes');assert.equal(state.quiz.step,screeningQuestions[stop]);
   if(stop===0){advance('next');assert.equal(state.quiz.step,'allergy');chooseAllergy('unknown',true);}
   advance('next');assert.equal(state.quiz.step,'pharm');assert.equal(state.quiz.reason,screeningQuestions[stop]);
   assert.equal(state.profile,null);assert(!app.innerHTML.includes('class="pc"'));
   assert(app.innerHTML.includes(esc(quizSelectionRows(state.quiz)[1][1])));
   advance('back');assert.equal(state.quiz.step,screeningQuestions[stop]);
  }else{
   assert.equal(state.quiz.step,'results');
   const shown=selectedQuizProducts(state.quiz);
   assert.equal((app.innerHTML.match(/class="pc"/g)||[]).length,shown.length);
   assert(app.innerHTML.includes('<span>'+quantity(shown.length)+'</span>'));
   for(const p of shown){
    assert(eligible(p,state.profile));assert(app.innerHTML.includes('href="#produs-'+p.id+'"'));
    assert(related(p).every(q=>eligible(q,state.profile)));assert(associated(p).every(q=>eligible(q,state.profile)));
   }
  }cases++;
 }
}
// Every category/subcategory retains its exact scope after the questions.
for(const profile of profiles){
 for(const cat of profile.who==='kid'?[catBySlug.copii]:categories.filter(c=>c[0]!=='copii')){
  const groups=quizSubgroups({category:cat[0]});
  for(const [sub] of groups){
   atIdentity(profile,cat[0],sub);advance('next');
   if(profile.who==='adult'&&profile.gender==='F'){advance('no');advance('next');}
   for(const step of screeningQuestions){assert.equal(state.quiz.step,step);advance('no');advance('next');}
   assert.equal(state.quiz.step,'results');
   const expected=inShelf(cat[0],state.profile).filter(p=>(cat[0]==='copii'?String(p.ks):p.s)===sub);
   assert.deepEqual(selectedQuizProducts(state.quiz),expected);
   assert.equal((app.innerHTML.match(/class="pc"/g)||[]).length,expected.length);
   if(!expected.length)assert(app.innerHTML.includes('class="empty"'));
   assert(!app.innerHTML.includes('data-result-choice'));
   advance('subcategory');assert.equal(state.quiz.step,'subcategory');assert.equal(state.profile,null);
   assert(canContinueQuiz(state.quiz));
   advance('back');assert.equal(state.quiz.step,'category');
   chooseQuizCategory(cat[0]==='copii'?'vitamine':'copii');
   assert.equal(state.quiz.subcategory,null);assert.equal(state.quiz.gender,null);assert.equal(state.quiz.age,null);
   assert.deepEqual(state.quiz.answers,{});categoryCases++;
  }
 }
}
// Only the adult female route includes breastfeeding; back/change clears stale answers.
for(const lang of ['ro','ru','en']){
 state.lang=lang;atIdentity({who:'adult',gender:'F'});
 assert.equal(quizSteps(state.quiz).length,7);advance('next');assert.equal(state.quiz.step,'breastfeeding');
 advance('next');assert.equal(state.quiz.step,'breastfeeding');
 advance('yes');assert.equal(state.quiz.step,'breastfeeding');advance('next');
 assert.equal(state.quiz.step,'pharm');assert.equal(state.quiz.reason,'breastfeeding');assert.equal(state.profile,null);
 assert(app.innerHTML.includes(tr('Alăptare','Грудное вскармливание','Breastfeeding')));
 assert(!app.innerHTML.includes('class="pc"'));
 advance('back');assert.equal(state.quiz.step,'breastfeeding');advance('back');assert.equal(state.quiz.step,'who');
 advance('M');assert.equal(quizSteps(state.quiz).length,6);assert.deepEqual(state.quiz.answers,{});
 advance('next');assert.equal(state.quiz.step,'allergy');breastfeedingCases++;
}
// Allergy details must never bypass referral or leak into saved statistics.
let allergyCases=0;
for(const lang of ['ro','ru','en']){
 state.lang=lang;
 for(const profile of [{who:'adult',gender:'F'},{who:'kid',age:6,unit:'years'}]){
  for(const [id,...labels] of allergyOptions){
   atAllergy(profile);advance('yes');assert(!canContinueQuiz(state.quiz));
   chooseAllergy(id,true);assert(canContinueQuiz(state.quiz));
   state.quiz.allergyDetails=id==='unknown'?'':'private_allergy_note <img src=x> & "quoted"';
   advance('next');assert.equal(state.quiz.step,'pharm');assert.equal(state.profile,null);
   assert(app.innerHTML.includes(esc(tr(...labels))));assert(!app.innerHTML.includes('<img src=x>'));
   assert(!Array.from({length:localStorage.length},(_,i)=>localStorage.getItem(localStorage.key(i))).some(value=>value.includes('private_allergy_note')||value.includes('breastfeeding')));
   advance('back');assert.equal(state.quiz.step,'allergy');assert(state.quiz.allergies.includes(id));
   advance('no');assert.deepEqual(state.quiz.allergies,[]);assert.equal(state.quiz.allergyDetails,'');
   assert(app.innerHTML.includes('class="qbox allergy-panel" hidden'));
   advance('next');assert.equal(state.quiz.step,'chronic');allergyCases++;
  }
 }
}
atAllergy({who:'adult',gender:'M'});advance('yes');
chooseAllergy('honey',true);chooseAllergy('fish',true);assert.deepEqual(state.quiz.allergies,['honey','fish']);
chooseAllergy('honey',true);assert.equal(state.quiz.allergies.length,2);
state.quiz.allergyDetails='private_allergy_note';chooseAllergy('unknown',true);
assert.deepEqual(state.quiz.allergies,['unknown']);assert.equal(state.quiz.allergyDetails,'');
chooseAllergy('other',true);assert.deepEqual(state.quiz.allergies,['other']);
chooseAllergy('other',false);assert.deepEqual(state.quiz.allergies,[]);assert(!canContinueQuiz(state.quiz));
chooseAllergy('not-an-option',true);assert.deepEqual(state.quiz.allergies,[]);
chooseAllergy('propolis',true);state.quiz.allergyDetails='private_allergy_note';advance('back');advance('F');
assert.deepEqual(state.quiz.allergies,[]);assert.equal(state.quiz.allergyDetails,'');
console.log(JSON.stringify({profiles:profiles.length,terminalCases:cases,categoryCases,breastfeedingCases,allergyCases}));
`;
vm.runInContext(checks,context);

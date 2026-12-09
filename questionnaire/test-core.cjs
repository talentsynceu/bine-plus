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
for(const lang of ['ro','ru','en']){
 state.lang=lang;startQuiz(null);chooseQuizCategory('vitamine');advance('next');chooseQuizSubcategory('Magneziu');advance('next');
 advance('F');assert.equal(state.quiz.step,'who');assert(app.innerHTML.includes('id="breastfeeding-panel"'));assert(!canContinueQuiz(state.quiz));assert.equal(quizSteps(state.quiz).length,6);
 advance('next');assert.equal(state.quiz.step,'who');advance('breastfeeding-yes');assert(canContinueQuiz(state.quiz));advance('next');assert.equal(state.quiz.step,'pharm');advance('back');assert.equal(state.quiz.step,'who');
 advance('breastfeeding-no');advance('next');assert.equal(state.quiz.step,'allergy');
 for(const question of screeningQuestions){assert.equal(state.quiz.step,question);advance('no');advance('next');}
 assert.equal(state.quiz.step,'results');assert(selectedQuizProducts(state.quiz).length>0);
 advance('restart');advance('next');advance('next');advance('M');assert(!app.innerHTML.includes('id="breastfeeding-panel"'));assert.equal(state.quiz.answers.breastfeeding,undefined);advance('next');assert.equal(state.quiz.step,'allergy');
}
for(const lang of ['ro','ru','en'])for(const slug of ['barbati','femei'])for(const origin of [null,slug]){
 state.lang=lang;startQuiz(origin);chooseQuizCategory(slug);advance('next');chooseQuizSubcategory([...quizSubgroups(state.quiz).keys()][0]);advance('next');
 assert.equal(state.quiz.gender,slug==='barbati'?'M':'F');
 assert(!app.innerHTML.includes('data-qa="M"'));assert(!app.innerHTML.includes('data-qa="F"'));
 if(slug==='barbati'){assert.equal(state.quiz.step,'allergy');assert.equal(quizSteps(state.quiz).length,5);advance('back');assert.equal(state.quiz.step,'subcategory');advance('next');}
 else{assert.equal(state.quiz.step,'who');assert(!canContinueQuiz(state.quiz));advance('breastfeeding-yes');advance('next');assert.equal(state.quiz.step,'pharm');advance('back');advance('breastfeeding-no');advance('next');assert.equal(state.quiz.step,'allergy');}
 for(const step of screeningQuestions){advance('no');advance('next');}
 assert.equal(state.quiz.step,'results');assert(selectedQuizProducts(state.quiz).every(p=>eligible(p,state.profile)));
 advance('restart');chooseQuizCategory('vitamine');assert.equal(state.quiz.gender,null);assert.deepEqual(state.quiz.answers,{});
}
console.log('Inline breastfeeding: RO/RU/EN, required answer, referral, return, results and gender reset passed');
`;
vm.runInContext(checks,context);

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
let cases=0;
for(const lang of ['ro','ru','en'])for(const identity of ['M','F','kid'])for(const stop of ['none','allergy','chronic','supp',...(identity==='F'?['breastfeeding']:[])]){
 state.lang=lang;startQuiz('barbati');assert.equal(state.quiz.step,'who');assert.equal(state.quiz.gender,null);advance(identity);if(identity==='kid')state.quiz.age=6;
 if(identity==='F'){assert(app.innerHTML.includes('id="breastfeeding-panel"'));assert(!canContinueQuiz(state.quiz));advance('breastfeeding-'+(stop==='breastfeeding'?'yes':'no'));}
 advance('next');
 if(stop==='breastfeeding'){assert.equal(state.quiz.step,'pharm');advance('back');assert.equal(state.quiz.step,'who');cases++;continue;}
 for(const question of screeningQuestions){assert.equal(state.quiz.step,question);advance(stop===question?'yes':'no');if(stop===question&&question==='allergy')chooseAllergy('unknown',true);advance('next');if(stop===question)break;}
 if(stop!=='none'){assert.equal(state.quiz.step,'pharm');assert.equal(state.profile,null);cases++;continue;}
 assert.equal(state.quiz.step,'category');assert(!app.innerHTML.includes('class="pc"'));assert.equal(state.profile.who,identity==='kid'?'kid':'adult');
 if(identity==='M')assert(!app.innerHTML.includes('data-quiz-category="femei"'));
 if(identity==='F')assert(!app.innerHTML.includes('data-quiz-category="barbati"'));
 for(const cat of availableCats().filter(c=>inShelf(c[0]).length)){
  chooseQuizCategory(cat[0]);advance('next');assert.equal(state.quiz.step,'subcategory');assert(!app.innerHTML.includes('class="pc"'));
  for(const [key,list] of quizSubgroups(state.quiz)){
   chooseQuizSubcategory(key);advance('next');assert.equal(state.quiz.step,'results');assert.deepEqual(selectedQuizProducts(state.quiz),list);assert.equal((app.innerHTML.match(/class="pc"/g)||[]).length,list.length);advance('subcategory');assert(state.profile);cases++;
  }
  advance('back');assert.equal(state.quiz.step,'category');assert(state.profile);
 }
 advance('back');assert.equal(state.quiz.step,'supp');advance('next');assert.equal(state.quiz.step,'category');assert(state.profile);
 chooseQuizCategory(availableCats().find(c=>inShelf(c[0]).length)[0]);advance('next');chooseQuizSubcategory([...quizSubgroups(state.quiz).keys()][0]);advance('next');advance('restart');assert.equal(state.quiz.step,'who');assert.equal(state.profile,null);assert.equal(state.quiz.category,null);
}
console.log(JSON.stringify({cases,languages:3,order:'identity, screening, category, subcategory, products'}));
`;
vm.runInContext(checks,context);

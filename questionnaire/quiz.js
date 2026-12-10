const screeningQuestions=['allergy','chronic','supp'];
function quizSteps(q){return ['who',...screeningQuestions,'category','subcategory'];}
// Source: Chestionar_BINE+_varianta adaptata.xlsx, Întrebări actuale, row 8;
// aspirin is also listed in Întrebări pe situații, S02. These are declared
// allergies for the pharmacist, not a product-allergen compatibility filter.
const allergyOptions=[
 ['honey','Miere','Мёд','Honey'],
 ['propolis','Propolis','Прополис','Propolis'],
 ['pollen','Polen','Пыльца','Pollen'],
 ['fish','Pește','Рыба','Fish'],
 ['shellfish','Crustacee','Ракообразные','Crustaceans'],
 ['soy','Soia','Соя','Soy'],
 ['egg','Ou','Яйца','Eggs'],
 ['chamomile','Mușețel','Ромашка','Chamomile'],
 ['echinacea','Echinacea','Эхинацея','Echinacea'],
 ['pineapple','Ananas','Ананас','Pineapple'],
 ['medicine','Medicamente (ex. aspirină)','Лекарства (например, аспирин)','Medicines (e.g. aspirin)'],
 ['other','Altă alergie','Другая аллергия','Other allergy'],
 ['unknown','Nu știu exact','Точно не знаю','I’m not sure']
];
const blankQuiz=origin=>({step:'who',category:null,subcategory:null,answers:{},allergies:[],allergyDetails:'',who:'adult',gender:null,unit:'years',age:null,reason:null,origin,finished:false,referred:false});
const selectedAllergies=q=>allergyOptions.filter(([id])=>q.allergies.includes(id));
function quizSubgroups(q,profile=state.profile){
 const list=inShelf(q.category,profile);
 const groups=grouped(list,p=>q.category==='copii'?String(p.ks):p.s);
 return q.category==='copii'?new Map([...groups].sort(([a],[b])=>Number(a)-Number(b))):groups;
}
function selectedQuizProducts(q,profile=state.profile){return quizSubgroups(q,profile).get(q.subcategory)||[];}
function quizSelectionRows(q){
 const selected=selectedQuizProducts(q,null);
 return [[tr('Categoria','Категория','Category'),catBySlug[q.category]?categoryName(catBySlug[q.category]):'—'],[tr('Subcategoria','Подкатегория','Subcategory'),selected.length?subName(selected[0]):'—']];
}
function clearQuizAnswers(q,resetIdentity=false){
 q.answers={};q.allergies=[];q.allergyDetails='';q.reason=null;q.category=null;q.subcategory=null;
 state.profile=null;state.selected=null;state.expanded.clear();
 if(resetIdentity){q.who=q.category==='copii'?'kid':'adult';q.gender=null;q.age=null;q.unit='years';}
}
function chooseQuizCategory(slug){
 const q=state.quiz;if(!q||q.step!=='category'||!availableCats().some(c=>c[0]===slug))return;
 if(q.category!==slug){q.category=slug;q.subcategory=null;}
 state.origin=slug;quizView();titleText();
 app.querySelector('[data-quiz-category="'+slug+'"]').focus({preventScroll:true});
}
function chooseQuizSubcategory(key){
 const q=state.quiz;if(!q||q.step!=='subcategory'||!quizSubgroups(q).has(key))return;
 if(q.subcategory!==key){q.subcategory=key;}
 quizView();titleText();
 [...app.querySelectorAll('[data-quiz-subcategory]')].find(el=>el.dataset.quizSubcategory===key)?.focus({preventScroll:true});
}
function canContinueQuiz(q){
 if(q.step==='category')return Object.hasOwn(catBySlug,q.category);
 if(q.step==='subcategory')return quizSubgroups(q).has(q.subcategory);
 if(q.step==='who')return completeIdentity(q)&&(q.gender!=='F'||q.who!=='adult'||['yes','no'].includes(q.answers.breastfeeding));
 if(q.step==='allergy'&&q.answers.allergy==='yes')return selectedAllergies(q).length>0;
 return ['yes','no'].includes(q.answers[q.step]);
}
function allergyPanel(q){
 const open=q.answers.allergy==='yes';
 return '<section id="allergy-details" class="qbox allergy-panel" '+(open?'':'hidden')+'><h2 id="allergy-title">'+(q.who==='kid'?tr('La ce are copilul alergie?','На что у ребёнка аллергия?','What is the child allergic to?'):tr('La ce aveți alergie?','На что у вас аллергия?','What are you allergic to?'))+'</h2><p class="hint" id="allergy-hint">'+tr('Puteți bifa mai multe variante. Dacă nu cunoașteți cauza, alegeți „Nu știu exact”.','Можно выбрать несколько вариантов. Если причина неизвестна, выберите «Точно не знаю».','You can select more than one option. If you don’t know the cause, choose “I’m not sure”.')+'</p><div class="allergy-options" role="group" aria-labelledby="allergy-title" aria-describedby="allergy-hint">'+allergyOptions.map(([id,...labels])=>'<label class="allergy-choice'+(q.allergies.includes(id)?' on':'')+'"><input type="checkbox" data-allergy="'+id+'" '+(q.allergies.includes(id)?'checked':'')+'><span>'+esc(tr(...labels))+'</span></label>').join('')+'</div>'+(!q.allergies.includes('unknown')?'<label class="allergy-notes" for="allergy-notes">'+tr('Detalii (opțional)','Подробности (необязательно)','Details (optional)')+'<input id="allergy-notes" type="text" maxlength="250" autocomplete="off" value="'+esc(q.allergyDetails)+'" placeholder="'+esc(tr('De exemplu, numele medicamentului sau altă alergie','Например, название лекарства или другая аллергия','For example, the medicine name or another allergy'))+'"></label>':'')+'</section>';
}
function chooseAllergy(id,checked){
 const q=state.quiz;
 if(!q||q.step!=='allergy'||q.answers.allergy!=='yes'||!allergyOptions.some(option=>option[0]===id))return;
 if(id==='unknown'){q.allergies=checked?['unknown']:[];q.allergyDetails='';}
 else{q.allergies=q.allergies.filter(value=>value!==id&&value!=='unknown');if(checked)q.allergies.push(id);}
 quizView();app.querySelector('[data-allergy="'+id+'"]').focus({preventScroll:true});
}
function allergySummary(q){
 if(q.answers.allergy!=='yes')return '';
 return '<div class="allergy-summary"><span>'+tr('Alergii selectate','Выбранные аллергии','Selected allergies')+'</span><ul>'+selectedAllergies(q).map(([, ...labels])=>'<li>'+esc(tr(...labels))+'</li>').join('')+'</ul>'+(q.allergyDetails.trim()?'<p><strong>'+tr('Detalii','Подробности','Details')+':</strong> '+esc(q.allergyDetails.trim())+'</p>':'')+'</div>';
}
function ageText(q){
 if(q.unit==='months')return q.age+' '+tr(q.age===1?'lună':'luni',pluralRu(q.age,'месяц','месяца','месяцев'),q.age===1?'month':'months');
 return q.age+' '+tr(q.age===1?'an':'ani',pluralRu(q.age,'год','года','лет'),q.age===1?'year':'years');
}
function profileText(q){return q.who==='kid'?tr('Copil','Ребёнок','Child')+' · '+ageText(q):(q.gender==='F'?tr('Femeie','Женщина','Woman'):tr('Bărbat','Мужчина','Man'));}
function completeIdentity(q){return q.who==='adult'?['M','F'].includes(q.gender):q.who==='kid'&&Number.isInteger(q.age)&&q.age>=(q.unit==='years'?1:0)&&q.age<=(q.unit==='years'?17:11);}
function startQuiz(origin){
 state.quiz=blankQuiz(origin);state.profile=null;state.selected=null;state.expanded.clear();lastTouch=0;touch();tick('starts');
}
function quizView(){
 const q=state.quiz;if(!q)return;
 bar('quiz');
 if(q.step==='pharm')return pharmacistView(q);
 if(q.step==='results')return resultsView(q);
 const steps=quizSteps(q),index=steps.indexOf(q.step),kid=q.who==='kid';
 const titles={
 category:tr('Alege categoria','Выберите категорию','Choose a category'),
 subcategory:tr('Alege subcategoria','Выберите подкатегорию','Choose a subcategory'),
 who:kid?tr('Ce vârstă are copilul?','Сколько лет ребёнку?','How old is the child?'):tr('Pentru cine este produsul?','Для кого подбираете товар?','Who is the product for?'),
 breastfeeding:tr('Alăptați?','Вы кормите грудью?','Are you breastfeeding?'),
 allergy:kid?tr('Copilul are vreo alergie?','У ребёнка есть аллергия?','Does the child have any allergies?'):tr('Aveți vreo alergie?','У вас есть аллергия?','Do you have any allergies?'),
 chronic:kid?tr('Copilul are boli cronice?','У ребёнка есть хронические заболевания?','Does the child have any chronic conditions?'):tr('Aveți boli cronice?','У вас есть хронические заболевания?','Do you have any chronic conditions?'),
 supp:kid?tr('Copilul ia alte suplimente sau medicamente?','Ребёнок принимает добавки или лекарства?','Is the child taking any other supplements or medicines?'):tr('Luați alte suplimente sau medicamente?','Вы принимаете другие добавки или лекарства?','Are you taking any other supplements or medicines?')
 };
 const opt=(act,label,selected,hint='')=>'<button class="opt'+(selected?' on':'')+'" data-qa="'+act+'" aria-pressed="'+!!selected+'"'+(act==='yes'&&q.step==='allergy'?' aria-expanded="'+(q.answers.allergy==='yes')+'" aria-controls="allergy-details"':'')+'><b>'+label+'</b>'+(hint?'<span>'+hint+'</span>':'')+'</button>';
 let controls='';
 if(q.step==='category'){
   const choices=availableCats().filter(c=>inShelf(c[0]).length);
   controls='<div class="result-choices category-choices quiz-category-choices">'+choices.map(c=>'<button class="result-choice category-card quiz-choice'+(q.category===c[0]?' on':'')+'" data-quiz-category="'+c[0]+'" aria-pressed="'+(q.category===c[0])+'">'+categoryTileContent(c[0],categoryName(c),inShelf(c[0]).length)+(q.category===c[0]?'<span class="quiz-check" aria-hidden="true"></span>':'')+'</button>').join('')+'</div>';
 }else if(q.step==='subcategory'){
   controls='<div class="result-choices quiz-subcategory-choices">'+[...quizSubgroups(q)].map(([key,list])=>'<button class="result-choice quiz-choice'+(q.subcategory===key?' on':'')+'" data-quiz-subcategory="'+esc(key)+'" aria-pressed="'+(q.subcategory===key)+'"><b>'+esc(subName(list[0]))+'</b><span>'+quantity(list.length)+'</span></button>').join('')+'</div>';
 }else if(q.step==='who'){
   if(kid){
     const months=q.unit==='months', min=months?0:1, max=months?11:17;
     const opts=Array.from({length:max-min+1},(_,i)=>{const n=i+min;return '<option value="'+n+'" '+(q.age===n?'selected':'')+'>'+((months&&n===0)?tr('0 luni (sub o lună)','0 месяцев (младше месяца)','0 months (under 1 month)'):ageText({...q,age:n}))+'</option>';}).join('');
     controls+='<section class="qbox"><h3>'+tr('Vârsta copilului','Возраст ребёнка','Child’s age')+'</h3><div class="chips">'+[['months',tr('Sub un an','До года','Under 1 year')],['years',tr('1–17 ani','1–17 лет','1–17 years')]].map(([id,txt])=>'<button class="chip" data-unit="'+id+'" aria-pressed="'+(q.unit===id)+'">'+txt+'</button>').join('')+'</div><label for="age">'+(months?tr('Luni împlinite','Полных месяцев','Age in months'):tr('Ani împliniți','Полных лет','Age in years'))+'</label><select class="age-select" id="age"><option disabled value="" '+(q.age===null?'selected':'')+'>'+tr('Alege vârsta','Выберите возраст','Select an age')+'</option>'+opts+'</select></section>';
   }
   controls='<div class="opts">'+opt('F',tr('Femeie','Женщина','Woman'),q.who==='adult'&&q.gender==='F')+opt('M',tr('Bărbat','Мужчина','Man'),q.who==='adult'&&q.gender==='M')+opt('kid',tr('Copil','Ребёнок','Child'),kid)+'</div>'+controls;

   if(q.who==='adult'&&q.gender==='F')controls+='<section class="qbox" id="breastfeeding-panel">'+('<h2>'+titles.breastfeeding+'</h2>')+'<div class="opts">'+opt('breastfeeding-yes',tr('Da','Да','Yes'),q.answers.breastfeeding==='yes')+opt('breastfeeding-no',tr('Nu','Нет','No'),q.answers.breastfeeding==='no')+'</div></section>';
 }else{
   controls='<div class="opts">'+opt('yes',tr('Da','Да','Yes'),q.answers[q.step]==='yes',q.step==='allergy'?tr('Alegeți alergiile din listă','Укажите аллергии в списке','Select allergies from the list'):tr('Vă îndrumăm la farmacist','Обратитесь к фармацевту','We’ll direct you to a pharmacist'))+opt('no',tr('Nu','Нет','No'),q.answers[q.step]==='no',q.step==='supp'?tr('Vedeți produsele','Посмотреть товары','See products'):tr('Mergem mai departe','Дальше','Go to the next question'))+'</div>';
   if(q.step==='allergy')controls+=allergyPanel(q);
 }
 const context=q.step!=='category'&&catBySlug[q.category]?'<p class="quiz-context">'+quizSelectionRows(q).filter((_,i)=>i===0||q.step!=='subcategory').map(([,name])=>esc(name)).join(' <span aria-hidden="true">›</span> ')+'</p>':'';
 app.innerHTML='<section class="q"><div class="stage"><strong>'+tr('Pasul','Шаг','Step')+' '+(index+1)+tr(' din ',' из ',' of ')+steps.length+'</strong><a class="btn quiz-exit" href="#acasa" data-exit>'+tr('Ieși din chestionar','Выйти из анкеты','Exit questionnaire')+'</a></div><div class="prog" style="--quiz-steps:'+steps.length+'">'+steps.map((_,i)=>'<i class="'+(i<=index?'on':'')+'"></i>').join('')+'</div>'+context+'<h1>'+titles[q.step]+'</h1>'+controls+'<div class="qnav">'+(index?'<button class="btn" data-qa="back">'+tr('Înapoi','Назад','Back')+'</button>':'<span></span>')+'<button class="next" data-qa="next" '+(canContinueQuiz(q)?'':'disabled')+'>'+tr('Continuă','Продолжить','Continue')+'</button></div></section>';
}
function pharmacistView(q){
 const kind={...(q.who==='adult'&&q.gender==='F'?{breastfeeding:tr('Alăptare','Грудное вскармливание','Breastfeeding')} : {}),allergy:tr('Alergii','Аллергия','Allergies'),chronic:tr('Boli cronice','Хронические заболевания','Chronic conditions'),supp:tr('Alte suplimente sau medicamente','Другие добавки или лекарства','Other supplements or medicines')};
 const rows=[...(q.category?quizSelectionRows(q):[]),[tr('Pentru cine','Для кого','Who the product is for'),profileText(q)],...Object.entries(kind).map(([key,label])=>[label,q.answers[key]==='yes'?tr('Da','Да','Yes'):q.answers[key]==='no'?tr('Nu','Нет','No'):'—'])];
 app.innerHTML='<section class="q"><h1>'+tr('Vă rugăm să discutați cu farmacistul','Пожалуйста, обратитесь к фармацевту','Please speak to a pharmacist')+'</h1><p class="farmtxt">'+showExpertScreen()+'.'+'</p><section class="box sum">'+rows.map(([a,b])=>'<div><span>'+esc(a)+'</span><b>'+esc(b)+'</b></div>').join('')+allergySummary(q)+'</section><div class="btnwrap"><button class="btn" data-qa="back">'+tr('Modific răspunsul','Изменить ответ','Change my answer')+'</button><button class="btn pri" data-browse-all>'+browseAllLabel()+'</button></div></section>';
}
function resultsView(q){
 bar('none');
 const list=selectedQuizProducts(q),selection=quizSelectionRows(q);
 const content=list.length?'<div class="grid">'+list.map(card).join('')+'</div>':'<div class="empty"><h2>'+tr('Niciun produs pentru profilul ales','Нет товаров для выбранного профиля','No products for the selected profile')+'</h2><p>'+tr('În această subcategorie nu sunt produse disponibile pentru profilul ales. Poți schimba subcategoria sau discuta cu expertul.','В этой подкатегории нет товаров для выбранного профиля. Выберите другую подкатегорию или обратитесь к эксперту.','This subcategory has no products for the selected profile. Choose another subcategory or speak to the expert.')+'</p></div>';
 app.innerHTML='<section class="res"><div><span>'+tr('Produse pentru','Товары для','Products for')+'</span><h1>'+esc(profileText(q))+'</h1><span>'+quantity(list.length)+'</span></div><div class="btnwrap"><button class="btn" data-qa="restart">'+tr('Modifică răspunsurile','Изменить ответы','Edit answers')+'</button><button class="btn" data-browse-all>'+browseAllLabel()+'</button></div></section><section class="sec"><div class="ref-group"><button class="btn" data-qa="subcategory">'+tr('Schimbă subcategoria','Изменить подкатегорию','Change subcategory')+'</button><button class="btn" data-qa="category">'+tr('Schimbă categoria','Изменить категорию','Change category')+'</button><span>'+esc(selection[0][1])+'</span></div><h2>'+esc(selection[1][1])+'</h2>'+content+'</section>';
}
function advance(action){
 const q=state.quiz;if(!q)return;
 if(['breastfeeding-yes','breastfeeding-no'].includes(action)&&q.step==='who'&&q.who==='adult'&&q.gender==='F'){
   const answer=action.slice(14);if(q.answers.breastfeeding!==answer){clearQuizAnswers(q);q.answers.breastfeeding=answer;}
   quizView();titleText();app.querySelector('[data-qa="'+action+'"]').focus({preventScroll:true});return;
 }else if(['M','F','kid'].includes(action) && q.step==='who'){
   if(q.gender!==action||action==='kid'){clearQuizAnswers(q);q.who=action==='kid'?'kid':'adult';q.gender=action==='kid'?null:action;q.age=null;}
 }else if(action==='back'){
   const steps=quizSteps(q);q.step=q.step==='pharm'?q.reason:steps[Math.max(0,steps.indexOf(q.step)-1)];
   if(!['category','subcategory'].includes(q.step))state.profile=null;
 }else if(['restart','category','subcategory'].includes(action)&&q.step==='results'){
   q.step=action==='restart'?'who':action;if(action==='restart'){clearQuizAnswers(q);}state.selected=null;state.expanded.clear();
 }else if(['yes','no'].includes(action)&&['breastfeeding',...screeningQuestions].includes(q.step)){
   if(q.answers[q.step]!==action){
     for(const step of quizSteps(q).slice(quizSteps(q).indexOf(q.step)+1))delete q.answers[step];
     if(q.step==='breastfeeding'){q.allergies=[];q.allergyDetails='';}
     q.reason=null;state.profile=null;
   }
   q.answers[q.step]=action;
   if(q.step==='allergy'&&action==='no'){q.allergies=[];q.allergyDetails='';}
   quizView();
   app.querySelector('[data-qa="'+action+'"]').focus({preventScroll:true});
   if(q.step==='allergy'&&action==='yes')app.querySelector('#allergy-title').scrollIntoView?.({block:'nearest'});
   return;
 }
 else if(action==='next'&&canContinueQuiz(q)){
   if(q.answers[q.step]==='yes'||(q.step==='who'&&q.gender==='F'&&q.answers.breastfeeding==='yes')){
     q.reason=q.step;q.step='pharm';state.profile=null;
     if(!q.referred){tick('referrals');q.referred=true;}tick('pages','farmacist');
   }else{
     const steps=quizSteps(q),i=steps.indexOf(q.step);
     if(q.step==='category')tick('pages',q.category);
     if(q.step==='supp'){state.profile={who:q.who,gender:q.gender,months:q.who==='kid'?q.age*(q.unit==='months'?1:12):null};if(!q.finished){tick('finished');q.finished=true;}}
     q.step=steps[i+1]||'results';
   }
   if(q.step==='results'){
     state.profile={who:q.who,gender:q.gender,months:q.who==='kid'?q.age*(q.unit==='months'?1:12):null};
     state.origin=q.category;
     if(!q.finished){tick('finished');q.finished=true;}tick('pages','rezultate');
   }
 }else return;
 quizView();titleText();
 if(['M','F','kid'].includes(action))app.querySelector('[data-qa="'+action+'"]').focus({preventScroll:true});
 else focusHeading();
 window.scrollTo(0,0);
}

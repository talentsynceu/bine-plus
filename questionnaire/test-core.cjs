'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

// Load the shipped catalog and inline application, without a network or a DOM dependency.
const html = fs.readFileSync(process.argv[2] || path.join(__dirname, '..', 'index.html'), 'utf8');
const catalog = html.match(/<script\b[^>]*\bid="catalog"[^>]*>([\s\S]*?)<\/script>/);
const application = html.match(/<script>('use strict';[\s\S]*?)<\/script>/);
assert.ok(catalog && application, 'The production catalog and application script must be present');
const nodes = new Map();
function node(id) {
  if (!nodes.has(id)) {
    nodes.set(id, {
      value: '', style: {}, classList: { toggle() {} },
      querySelector: node, querySelectorAll: () => [],
      setAttribute() {}, addEventListener() {}, focus() {},
    });
  }
  return nodes.get(id);
}
node('catalog').textContent = catalog[1];
const context = vm.createContext({
  document: { getElementById: node, querySelector: node, body: node('body'), documentElement: {}, addEventListener() {} },
  location: { hash: '', href: 'https://bine.test/' },
  history: { replaceState() {} },
  window: { addEventListener() {}, scrollTo() {} },
  localStorage: { getItem: () => null },
  URL, clearTimeout() {}, setTimeout() { return 0; },
});
vm.runInContext(application[1], context, { filename: 'index.html' });
const app = vm.runInContext('({state, byId, data, quizGoals, blankQuiz, goalGender, canContinueQuiz, restoreQuizStep, recommendationGroups, needsPharmacist, planAdministration})', context);

function run(goal, options = {}) {
  const definition = app.quizGoals.find(entry => entry[0] === goal);
  assert.ok(definition, goal);
  const quiz = {
    ...app.blankQuiz(), category: definition[1], goal, who: 'adult', gender: 'M',
    ageBand: '18–50', conditions: ['none'], clinical: {}, allergies: [],
    ...options,
    answers: { allergy: 'no', pregnancy: 'no', breastfeeding: 'no', ...options.answers },
  };
  app.state.quiz = quiz;
  app.restoreQuizStep(quiz, 'results');
  const groups = quiz.step === 'results' ? app.recommendationGroups(quiz) : { all: [], consult: [] };
  assert.ok(groups.all.every(product => !app.needsPharmacist(product)), 'Consult-only product in automatic plan');
  const ids = new Set(groups.all.map(product => product.id));
  assert.equal(ids.size, groups.all.length, 'Duplicate recommendation');
  return { quiz, ids, consult: new Set(groups.consult.map(product => product.id)) };
}

test('gender-specific objectives and completion of the female profile', () => {
  assert.equal(app.goalGender('ciclu'), 'F');
  assert.equal(app.goalGender('prostata'), 'M');
  const { quiz } = run('ciclu', { gender: 'F' });
  quiz.step = 'who';
  assert.ok(app.canContinueQuiz(quiz));
  delete quiz.answers.pregnancy;
  assert.equal(app.canContinueQuiz(quiz), false);
});

test('chronic and allergy exclusions outrank additional recommendations', () => {
  for (const lang of ['ro', 'ru', 'en']) {
    app.state.lang = lang;
    const combined = { conditions: ['diabetes', 'joints'] };
    const { ids } = run('digestie', combined);
    assert.ok(ids.has('109468'));
    for (const id of ['104291', '104581', '104356']) assert.ok(!ids.has(id), id);
    assert.ok(!run('digestie', { ...combined, answers: { allergy: 'yes' }, allergies: ['propolis'] }).ids.has('109468'));
    const sleep = run('somn', { answers: { allergy: 'yes' }, allergies: ['soy'] });
    assert.ok(sleep.ids.size > 0);
    assert.ok(!sleep.ids.has('107120'));
    for (const [goal, forbidden] of [['energie', ['107119', '104356']], ['imunitate', ['104772']]]) {
      const result = run(goal, { conditions: ['pressure'], clinical: { sodium: 'no' } });
      for (const id of forbidden) assert.ok(!result.ids.has(id), id);
    }
    for (const [goal, id] of [['articulatii', '103576'], ['circulatie', '94679']]) {
      for (const anticoagulant of ['yes', 'unsure']) {
        assert.ok(!run(goal, { conditions: ['bones'], clinical: { anticoagulant, boneAdvice: 'neither' } }).ids.has(id), id);
      }
    }
  }
});

test('retired glasses answers cannot trigger recommendations or count as a health answer', () => {
  const retired = run('somn', { conditions: ['vision'] });
  assert.equal(retired.quiz.step, 'chronic');
  assert.equal(retired.quiz.conditions.length, 0);
  const mixed = run('digestie', { conditions: ['vision', 'diabetes'] });
  assert.ok(mixed.ids.has('109468'));
  const eyes = run('vedere');
  for (const id of ['107117', '104775', '109848', '109439', '109438']) {
    assert.ok(!mixed.ids.has(id), id);
    assert.ok(eyes.ids.has(id), id);
  }
});

test('referral paths, consult-only products and product directions', () => {
  for (const reason of ['kidney', 'heart', 'liver']) assert.equal(run('digestie', { conditions: [reason, 'diabetes'] }).quiz.step, 'pharm');
  assert.equal(run('ciclu', { gender: 'F', answers: { pregnancy: 'yes' } }).quiz.step, 'pharm');
  // A restored answer from the old three-choice question must be answered again.
  assert.equal(run('ciclu', { gender: 'F', answers: { pregnancy: 'unsure' } }).quiz.step, 'who');
  assert.equal(run('imunitate', { gender: 'F', answers: { breastfeeding: 'yes' } }).quiz.step, 'pharm');
  const nasal = run('respiratie');
  assert.ok(nasal.consult.has('91386'));
  assert.ok(!nasal.ids.has('91386'));
  for (const lang of ['ro', 'ru', 'en']) {
    app.state.lang = lang;
    const p = app.byId.get('109369');
    const record = lang === 'ro' ? p : app.data[lang][p.id];
    assert.match(app.planAdministration(p), /500\s*(?:ml|мл)/iu);
    assert.match(record.comp.find(([name]) => /zinc|цинк/i.test(name))[1], /1[.,]5\s*(?:mg|мг)/iu);
  }
});

from pathlib import Path
from playwright.sync_api import sync_playwright
import json
html=(Path(__file__).resolve().parents[1]/'index.html').read_text()
with sync_playwright() as p:
 b=p.webkit.launch()
 page=b.new_page(viewport={'width':1366,'height':1024})
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.route('**/*',lambda r:r.fulfill(status=200,content_type='text/html' if 'qa.bine.test' in r.request.url else 'text/css',body=html if 'qa.bine.test' in r.request.url else ''))
 page.goto('https://qa.bine.test/')
 page.locator('.hero[data-start]').click()
 assert page.evaluate('state.quiz.step')=='who'
 page.locator('[data-qa="F"]').click()
 assert page.locator('#breastfeeding-panel').is_visible()
 page.locator('[data-qa="breastfeeding-no"]').click()
 page.locator('[data-qa="next"]').click()
 for step in ['allergy','chronic','supp']:
  assert page.evaluate('state.quiz.step')==step
  page.locator('[data-qa="no"]').click()
  page.locator('[data-qa="next"]').click()
 assert page.evaluate('state.quiz.step')=='category'
 assert page.locator('main .pc').count()==0
 page.locator('[data-quiz-category="vitamine"]').click()
 page.locator('[data-qa="next"]').click()
 assert page.locator('main .pc').count()==0
 page.locator('[data-quiz-subcategory="Magneziu"]').click()
 page.locator('[data-qa="next"]').click()
 assert page.evaluate('state.quiz.step')=='results'
 assert page.locator('main .pc').count()==len(page.evaluate('selectedQuizProducts(state.quiz)'))
 assert not errors,errors
 print(json.dumps({'publishedBundle':'verified','browser':'webkit','identityFirst':'pass','selectedSubcategoryResults':'pass','errors':errors}))
 b.close()

"""Exercise the published-style bundle locally; all external requests are blocked.

Run: python test-questionnaire.py [chromium|webkit]
Set BINE_QA_CHROMIUM to a Chromium executable when using a portable browser.
"""
import json
import os
import sys
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent
if not (ROOT / 'index.html').exists():
    ROOT = ROOT.parent
HTML = (ROOT / 'index.html').read_text()
ORIGIN = 'https://qa.bine.test/'
OUT = Path(os.environ.get('BINE_QA_OUTPUT', str(Path(tempfile.gettempdir()) / 'bine-quiz-flow')))


def run(engine):
    checks = 0
    errors = []

    def check(value, message):
        nonlocal checks
        assert value, message
        checks += 1

    with sync_playwright() as pw:
        kwargs = {}
        if engine == 'chromium':
            kwargs = dict(args=['--no-sandbox', '--disable-dev-shm-usage', '--no-zygote', '--single-process', '--disable-gpu', '--disable-webgl'])
            if os.environ.get('BINE_QA_CHROMIUM'):
                kwargs['executable_path'] = os.environ['BINE_QA_CHROMIUM']
        browser = getattr(pw, engine).launch(**kwargs)
        context = browser.new_context(viewport={'width':1366, 'height':1024})
        context.route('**/*', lambda route: route.fulfill(status=200,
            content_type='text/html' if route.request.url.startswith(ORIGIN) else 'text/css',
            body=HTML if route.request.url.startswith(ORIGIN) else ''))
        page = context.new_page()
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(ORIGIN)

        def step(expected):
            check(page.evaluate('state.quiz.step') == expected, 'step: ' + expected)
            check(page.locator('main h1').is_visible(), 'visible step heading')
            if expected not in ['results', 'pharm']:
                check(page.locator('.prog i').count() == page.evaluate('quizSteps(state.quiz).length'), 'dynamic progress count')
            if expected != 'results':
                check(page.locator('main .pc').count() == 0, 'no products before questionnaire completion')
            check(page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'), 'no horizontal overflow')

        def next_():
            page.locator('[data-qa="next"]').click()

        def no():
            page.locator('[data-qa="no"]').click()
            check(page.locator('[data-qa="no"]').get_attribute('aria-pressed') == 'true', 'answer selected')
            next_()

        def start(lang, category='vitamine', sub='Magneziu'):
            page.evaluate('(lang)=>{endCustomer();state.lang=lang;render(false)}', lang)
            page.locator('.hero[data-start]').click()
            step('category')
            check(page.locator('[data-qa="next"]').is_disabled(), 'category is required')
            page.locator('[data-quiz-category="'+category+'"]').click()
            check(page.locator('[data-quiz-category="'+category+'"]').get_attribute('aria-pressed') == 'true', 'category selected')
            step('category')
            next_()
            step('subcategory')
            check(page.locator('[data-qa="next"]').is_disabled(), 'subcategory is required')
            page.locator('[data-quiz-subcategory="'+sub+'"]').click()
            check(page.locator('[data-quiz-subcategory="'+sub+'"]').get_attribute('aria-pressed') == 'true', 'subcategory selected')
            check(page.locator('[data-quiz-subcategory="'+sub+'"]').evaluate('(el)=>getComputedStyle(el).backgroundColor') == 'rgb(227, 244, 245)', 'subcategory has green fill')
            next_()
            step('who')
            check(page.locator('[data-qa="next"]').is_disabled(), 'identity is required')

        for width in [375, 768, 1366]:
            page.set_viewport_size({'width':width, 'height':1024})
            for lang in ['ro', 'ru', 'en']:
                for gender in ['M', 'F']:
                    start(lang)
                    check(page.locator('[data-qa="M"]').count() == 1 and page.locator('[data-qa="F"]').count() == 1, 'both genders available')
                    page.locator('[data-qa="'+gender+'"]').click()
                    check(page.locator('.prog i').count() == (7 if gender == 'F' else 6), 'gender-specific step count')
                    next_()
                    if gender == 'F':
                        step('breastfeeding')
                        check(page.locator('[data-qa="next"]').is_disabled(), 'breastfeeding answer required')
                        no()
                    for question in ['allergy', 'chronic', 'supp']:
                        step(question)
                        no()
                    step('results')
                    expected = page.evaluate('selectedQuizProducts(state.quiz).map(p=>p.id)')
                    shown = page.locator('main .pc').evaluate_all('(els)=>els.map(el=>el.hash.slice(8))')
                    check(shown == expected and len(shown) > 0, 'only chosen subcategory products are rendered')
                    check(page.evaluate('visit.starts===1 && visit.finished===1 && visit.referrals===0'), 'one start and one completion')
                    page.locator('main .pc').first.click()
                    check('#produs-' in page.url, 'product opens')
                    page.locator('[data-back]').click()
                    page.wait_for_url('**/#chestionar')
                    step('results')
                    check(page.locator('main .pc').count() == len(expected), 'back restores the selected results')
                    page.locator('[data-qa="subcategory"]').click()
                    step('subcategory')
                    page.locator('[data-qa="back"]').click()
                    page.locator('[data-quiz-category="copii"]').click()
                    check(page.evaluate('state.quiz.subcategory===null && state.quiz.gender===null && Object.keys(state.quiz.answers).length===0'), 'changing category resets dependent answers')
                    next_()
                    check(page.locator('[data-qa="next"]').is_disabled(), 'new category requires a new subcategory')

                start(lang, 'copii', '0')
                check(page.locator('[data-qa="F"]').count() == 0, 'child route asks age instead of adult gender')
                page.locator('#age').select_option('6')
                next_()
                for question in ['allergy', 'chronic', 'supp']:
                    step(question)
                    no()
                step('results')
                check(page.evaluate('state.profile.months===72 && selectedQuizProducts(state.quiz).every(p=>eligible(p,state.profile))'), 'child age filtering is retained')

        page.set_viewport_size({'width':1366, 'height':1024})
        start('ro')
        page.locator('[data-qa="F"]').click()
        next_()
        step('breastfeeding')
        page.screenshot(path=str(OUT / (engine+'-breastfeeding.png')))
        page.locator('[data-qa="yes"]').click()
        next_()
        step('pharm')
        check(page.evaluate('state.quiz.reason==="breastfeeding" && state.profile===null && visit.referrals===1'), 'breastfeeding refers to an expert')
        check('Magneziu' in page.locator('.sum').inner_text() and 'Alăptare' in page.locator('.sum').inner_text(), 'expert summary includes the choice and breastfeeding answer')
        page.locator('[data-qa="back"]').click()
        next_()
        check(page.evaluate('visit.referrals===1'), 'returning does not duplicate the referral metric')
        page.locator('[data-qa="back"]').click()
        page.locator('[data-qa="back"]').click()
        page.locator('[data-qa="M"]').click()
        next_()
        step('allergy')
        check(page.evaluate('state.quiz.answers.breastfeeding===undefined'), 'changing gender clears breastfeeding')
        page.locator('[data-qa="yes"]').click()
        check(page.locator('#allergy-details').is_visible(), 'allergy choices expand automatically')
        page.locator('[data-allergy="other"]').check()
        page.locator('#allergy-notes').fill('PRIVATE TEST ALLERGY')
        next_()
        step('pharm')
        check('PRIVATE TEST ALLERGY' in page.locator('.sum').inner_text(), 'expert receives the allergy detail')
        check(page.evaluate('Object.values(localStorage).every(v=>!v.includes("PRIVATE TEST ALLERGY")&&!v.includes("breastfeeding"))'), 'medical answers never enter persistent storage')
        page.locator('main [data-browse-all]').click()
        check(page.evaluate('state.quiz===null && state.profile===null'), 'exiting clears private answers and filters')

        page.locator('.hero[data-start]').click()
        page.locator('[data-quiz-category="somn"]').click()
        page.screenshot(path=str(OUT / (engine+'-categories.png')))
        check(page.locator('[data-qa="next"]').bounding_box()['y'] < 1024, 'category continue button fits the tablet viewport')
        next_()
        page.locator('[data-quiz-subcategory="Magneziu"]').click()
        page.screenshot(path=str(OUT / (engine+'-subcategories.png')))
        check(not errors, 'no JavaScript errors: '+repr(errors))
        browser.close()
    print(json.dumps({'browser':engine, 'assertions':checks, 'languages':['ro','ru','en'], 'widths':[375,768,1366]}))


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    run(sys.argv[1] if len(sys.argv)>1 else 'chromium')

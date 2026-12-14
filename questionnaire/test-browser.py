"""Exercise the published HTML through the same controls a customer uses."""
import argparse
import os
from pathlib import Path
from urllib.parse import unquote

from playwright.sync_api import expect, sync_playwright


def next_step(page):
    page.locator('[data-qa="next"]').first.click()


def check_navigation(page):
    back = page.locator("main [data-back]")
    exit_link = page.locator("main .flow-footer [data-exit]")
    expect(back).to_have_count(1)
    expect(exit_link).to_have_count(1)
    page.mouse.move(0, 0)
    profile = page.locator(".profile-screen").count()
    expect(back).to_have_css("background-color", "rgb(225, 247, 234)" if profile else "rgb(206, 240, 216)")
    expect(exit_link).to_have_css("background-color", "rgb(255, 243, 242)" if profile else "rgb(180, 35, 50)")
    assert back.bounding_box()["y"] < exit_link.bounding_box()["y"]


def start_adult(page, goal, gender, allergy=None, pregnancy="no"):
    page.locator(f'.featured [data-goal="{goal}"]').click()
    expect(page.locator(".quiz-step")).to_have_text("Pasul 1 din 2")
    expect(page.locator('[data-qa="next"]').first).to_be_disabled()
    check_navigation(page)
    expect(page.locator(".profile-content h1")).to_have_text("Pentru cine e produsul?")
    if goal in ("ciclu", "prostata"):
        expect(page.locator(".profile-fixed")).to_have_text("Femeie" if gender == "F" else "Bărbat")
    else:
        page.locator(f'[data-qa="{gender}"]').click()
    page.locator('[data-adult-band="18–50"]').click()
    if gender == "F":
        choices = page.locator("#pregnancy-panel button")
        expect(choices).to_have_text(["Da", "Nu"])
        expect(page.locator('#pregnancy-panel [aria-pressed="true"]')).to_have_count(0)
        page.locator(f'[data-qa="pregnancy-{pregnancy}"]').click()
        page.locator('[data-qa="breastfeeding-no"]').click()
    choice = "yes" if allergy else "no"
    page.locator(f'[data-qa="allergy-{choice}"]').click()
    if allergy:
        page.locator(f'[data-allergy="{allergy}"]').check()
    next_step(page)
    expect(page.locator(".quiz-step")).to_have_text("Pasul 2 din 2")


def select_condition(page, condition):
    choice = page.locator(f'[data-condition="{condition}"]')
    if not choice.is_visible():
        panel = page.locator(".condition-panel").filter(has=choice).get_attribute("id")
        page.locator(f'[aria-controls="{panel}"]').click()
    choice.check()


def test_health_groups(page):
    start_adult(page, "somn", "M")
    groups = page.locator("[data-condition-group]")
    expect(groups).to_have_count(5)
    expect(page.locator('[data-condition="vision"]')).to_have_count(0)
    expect(page.locator('[data-condition]:visible')).to_have_count(2)
    expect(page.locator('[data-qa="next"]').first).to_be_disabled()
    for group in groups.all():
        group.click()
        expect(page.locator(".condition-panel:visible")).to_have_count(1)
        assert page.locator(".condition-panel:visible input").count() in (2, 3)
    expect(page.locator('[data-qa="next"]').first).to_be_disabled()
    select_condition(page, "pressure")
    expect(page.locator('[data-qa="next"]').first).to_be_disabled()
    page.locator('[data-clinical="sodium"][data-value="no"]').click()
    select_condition(page, "diabetes")
    page.reload()
    expect(page.locator('#group-cardio')).to_contain_text("Hipertensiune arterială")
    expect(page.locator('#group-metabolic')).to_have_attribute("aria-expanded", "true")
    expect(page.locator('[data-condition="diabetes"]')).to_be_checked()
    expect(page.locator('[data-clinical="sodium"][aria-pressed="true"]')).to_have_count(1)
    select_condition(page, "none")
    expect(page.locator(".condition-panel:visible, .clinical-question, .condition-card.on")).to_have_count(0)
    expect(page.locator('[data-condition]:checked')).to_have_count(1)
    expect(page.locator('[data-qa="next"]').first).to_be_enabled()
    select_condition(page, "other")
    expect(page.locator('[data-condition="none"]')).not_to_be_checked()
    expect(page.locator('.referral-notice')).to_be_visible()
    page.locator('[data-condition="other"]').uncheck()
    select_condition(page, "pressure")
    expect(page.locator('[data-qa="next"]').first).to_be_disabled()


def test_inline_questions(page):
    start_adult(page, "somn", "M")
    page.set_viewport_size({"width": 375, "height": 667})
    select_condition(page, "urinary")
    panel = page.locator("#conditions-renal")
    question = panel.locator(".clinical-question").first
    expect(question).to_contain_text("Există simptome urinare în prezent?")
    answers = question.get_by_role("button")
    expect(answers).to_have_text(["Da", "Nu"])
    for button in answers.all():
        expect(button).to_be_in_viewport(ratio=1)
        assert button.bounding_box()["height"] >= 48
    assert question.bounding_box()["y"] < page.locator(".condition-none").bounding_box()["y"]
    answers.last.click()
    expect(answers.last).to_have_attribute("aria-pressed", "true")
    expect(answers.last).to_have_css("background-color", "rgb(206, 240, 216)")
    prevention = panel.locator('[data-clinical="prevention"][data-value="no"]')
    expect(prevention).to_be_in_viewport(ratio=1)
    page.locator("#group-cardio").click()
    expect(page.locator("#group-renal .pending-answer")).to_be_visible()
    expect(page.locator('[data-qa="next"]').first).to_be_disabled()
    page.locator("#group-renal").click()
    prevention.click()
    expect(page.locator('[data-qa="next"]').first).to_be_enabled()
    answers.first.click()
    expect(prevention).to_have_count(0)
    expect(panel.locator('[data-clinical="fever"]').first).to_be_in_viewport(ratio=1)
    expect(page.locator('[data-qa="next"]').first).to_be_disabled()
    page.locator('[data-condition="urinary"]').uncheck()
    expect(panel.locator(".clinical-question")).to_have_count(0)


def test_recommendations(page):
    start_adult(page, "digestie", "M")
    for condition in ("diabetes", "joints"):
        select_condition(page, condition)
    next_step(page)
    products = page.locator('input[name="recommendation"]')
    ids = set(products.evaluate_all("(radios) => radios.map(radio => radio.value)"))
    assert "109468" in ids
    assert ids.isdisjoint({"107117", "104775", "109848", "109439", "109438"})
    assert "104291" not in ids
    expect(page.locator('[data-qa="next"]').first).to_be_disabled()
    selected = page.locator('input[value="109468"]')
    selected.check()
    next_step(page)
    expect(page.locator(".plan-product")).to_be_visible()
    expect(page.locator("#plan-date, #plan-calendar, #plan-days, #plan-directions")).to_have_count(0)
    warning = page.locator(".plan-product .plan-warning")
    expect(warning).to_be_visible()
    expect(warning).to_have_css("border-top-color", "rgb(204, 112, 36)")
    for button in page.locator(".plan-actions .btn:visible").all():
        expect(button).to_have_css("background-color", "rgb(46, 165, 175)")
    duration = page.locator("#plan-duration").inner_text()
    warning_text = warning.inner_text().split("\n", 1)[1].strip()
    assert duration and warning_text
    for selector in ("#plan-viber", "#plan-email"):
        shared = unquote(page.locator(selector).get_attribute("href"))
        assert duration in shared and warning_text in shared
    sheet = page.locator(".plan-print-sheet").text_content()
    assert duration in sheet and warning_text in sheet
    page.go_back()
    expect(selected).to_be_checked()
    page.go_back()
    expect(page.locator('[data-condition="diabetes"]')).to_be_checked()
    page.go_forward()
    page.go_forward()
    expect(page.locator(".plan-product")).to_be_visible()
    page.locator('.plan-page [data-browse-all]').click()
    expect(page.locator(".cards-home")).to_be_visible()
    expect(page.locator('main a[href="#categorie-copii"],main a[href="#categorie-femei"]')).to_have_count(0)
    page.go_back()
    expect(page.locator(".plan-product")).to_be_visible()
    page.go_back()
    page.go_back()
    select_condition(page, "kidney")
    next_step(page)
    expect(page.locator('input[name="recommendation"]')).to_have_count(0)
    outcomes = page.evaluate("() => metricsFor(readVisits())")
    assert outcomes["finished"] == 1 and outcomes["referrals"] == 0


def test_refresh_and_product_links(page):
    page.locator('.featured [data-goal="somn"]').click()
    page.reload()
    expect(page.locator(".quiz-context")).to_contain_text("Somn mai bun")
    page.locator('[data-qa="M"]').click()
    page.locator('[data-adult-band="51–70"]').click()
    page.reload()
    expect(page.locator('[data-adult-band="51–70"]')).to_have_attribute("aria-pressed", "true")
    expect(page.locator('[data-qa="next"]').first).to_be_disabled()
    page.locator('[data-qa="allergy-no"]').click()
    next_step(page)
    condition = page.locator('[data-condition="none"]')
    condition.check()
    page.reload()
    expect(condition).to_be_checked()
    next_step(page)
    item = "107120"
    choice = page.locator(f'input[value="{item}"]')
    choice.check()
    page.reload()
    expect(choice).to_be_checked()
    next_step(page)
    title = page.locator(".plan-product h2").inner_text()
    page.reload()
    expect(page.locator(".plan-product h2")).to_have_text(title)
    link = f"#produs-{item}"
    expect(page.locator(".plan-product a")).to_have_attribute("href", link)
    expect(page.locator(".plan-card .plan-source")).to_have_attribute("href", link)
    for selector in ("#plan-viber", "#plan-email"):
        text = unquote(page.locator(selector).get_attribute("href"))
        assert item in text and link not in text
    assert item in page.locator(".plan-print-sheet").text_content()
    page.locator(".plan-card .plan-source").click()
    page.reload()
    expect(page.locator(".pinfo h1")).to_have_text(title)
    expect(page.locator('main a[href*="felicia.md/product/"]')).to_have_count(0)
    page.locator(f'main a[href="#tejghea-{item}"]').click()
    page.reload()
    expect(page.locator(".ref-number")).to_have_text(item)
    for expected in (link, "#plan", "#chestionar"):
        check_navigation(page)
        page.locator("main [data-back]").click()
        expect(page).to_have_url(page.url.split("#")[0] + expected)
    expect(choice).to_be_checked()
    page.go_forward()
    expect(page.locator(".plan-product h2")).to_have_text(title)
    page.locator("#q").fill(item)
    page.reload()
    expect(page.locator("#q")).to_have_value(item)
    expect(page.locator(f'main a[href="{link}"]').first).to_be_visible()


def test_urgent_and_allergy(page):
    start_adult(page, "ciclu", "F", pregnancy="yes")
    select_condition(page, "urinary")
    for key in ("symptoms", "fever"):
        page.locator(f'[data-clinical="{key}"][data-value="yes"]').click()
    next_step(page)
    page.reload()
    check_navigation(page)
    expect(page.locator('[role="alert"]')).to_be_visible()
    expect(page.locator('input[name="recommendation"]')).to_have_count(0)
    page.locator('[data-exit]').first.click()
    start_adult(page, "somn", "M", allergy="soy")
    page.locator('[data-condition="none"]').check()
    next_step(page)
    expect(page.locator('input[name="recommendation"]').first).to_be_visible()
    expect(page.locator('input[value="107120"]')).to_have_count(0)


def test_direct_expert_and_steps(page):
    item = "105760"
    url = page.url.split("#")[0]
    for route in ("tejghea-" + item, "produs-" + item, "categorie-imunitate",
                  "categorii", "cautare", "plan", "chestionar"):
        page.goto("about:blank")
        page.goto(url + "#" + route)
        expect(page.locator(".featured .category-card")).to_have_count(15)
        expect(page.locator(".pinfo, .ref-number, .pc, .plan-product, .cards-home")).to_have_count(0)
    start_adult(page, "somn", "M")
    check_navigation(page)
    page.locator("main [data-back]").click()
    expect(page.locator('[data-adult-band="18–50"]')).to_have_attribute("aria-pressed", "true")
    check_navigation(page)
    page.locator("main [data-back]").click()
    expect(page.locator(".hero .go")).to_be_visible()
    page.go_forward()
    expect(page.locator(".featured .category-card")).to_have_count(15)


def test_special_search(page):
    start_adult(page, "somn", "M")
    select_condition(page, "joints")
    next_step(page)
    page.locator('input[value="107502"]').check()
    next_step(page)
    page.locator("#q").fill("107502")
    expect(page.locator('main a[href="#produs-107502"]')).to_be_visible()
    page.go_back()
    expect(page.locator(".plan-product")).to_be_visible()
    expect(page.locator(".plan-page .flow-footer [data-exit]")).to_be_visible()
    page.locator(".plan-page > .quiz-actions").get_by_role("button", name="Înapoi", exact=True).click()
    expect(page.locator('input[value="107502"]')).to_be_checked()
    page.locator('[data-exit]').first.click()
    page.locator("#q").fill("107502")
    expect(page.locator('main a[href="#produs-107502"]')).to_be_visible()
    expect(page.locator('.plan-product, input[name="recommendation"]')).to_have_count(0)
    page.clock.fast_forward(301_000)
    expect(page.locator(".hero .go")).to_be_visible()
    expect(page.locator("#q")).to_have_value("")


def test_landing(page):
    cards = page.locator(".featured .category-card")
    expect(cards).to_have_count(15)
    expect(page.locator(".welcome [data-goal], .hero small")).to_have_count(0)
    expect(page.locator(".welcome button")).to_have_count(1)
    expect(page.locator(".featured-head")).to_have_css("text-align", "center")
    expect(page.locator('.bar, .home-shelf, .pc, a[href^="#produs-"], a[href^="#categorie-"]')).to_have_count(0)
    expect(page.locator("#browseAll")).to_be_hidden()
    assert page.locator(".featured .category-photo").evaluate_all(
        "async images => { await Promise.all(images.map(i => i.decode())); return images.every(i => i.naturalWidth > 0) }"
    )
    for width, height in [(1366, 1024), (1366, 768), (1024, 768), (390, 844), (320, 568)]:
        page.set_viewport_size({"width": width, "height": height})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        rows = cards.evaluate_all("cards => cards.map(card => card.offsetTop)")
        assert [rows.count(y) for y in sorted(set(rows))] == [2] * 7 + [1], rows
        last = cards.last.bounding_box()
        assert abs(last["x"] + last["width"] / 2 - page.evaluate("document.documentElement.clientWidth") / 2) < 1, last
        if width >= 1024:
            expect(cards.first).to_be_in_viewport(ratio=1)
    page.locator(".hero .go").click()
    expect(page.locator(".featured h2")).to_be_focused()
    page.locator("#q").fill("articulatii")
    expect(page.locator(".featured .category-card:visible")).to_have_text(["Articulații și oase"])
    page.locator("#q").fill("105760")
    expect(page.locator(".featured .category-card:visible, .pc")).to_have_count(0)
    page.locator('.lookup-row[href="#produs-105760"]').click()
    page.reload()
    expect(page.locator(".pinfo h1")).to_have_text("Wellvalens Triple Defense efervescent")
    expect(page.locator('main a[href^="#produs-"], .plan-product, input[name="recommendation"]')).to_have_count(0)
    page.locator('main [data-back]').click()
    expect(page.locator("#q")).to_have_value("105760")
    page.locator("#q").fill("melatonina")
    for code in ("107120", "103583"):
        expect(page.locator(f'.lookup-row[href="#produs-{code}"]')).to_be_visible()
    page.locator("#q").fill("Nutreov Optinuit")
    expect(page.locator('.lookup-row[href="#produs-101184"]')).to_be_visible()
    page.locator("#q").fill("")
    expect(page.locator(".featured .category-card:visible")).to_have_count(15)
    for goal, name in [("somn", "Somn mai bun"), ("energie", "Energie și tonus")]:
        page.locator(f'.featured [data-goal="{goal}"]').click()
        expect(page.locator(".quiz-context")).to_contain_text(name)
        expect(page.locator('[data-qa="M"]')).to_be_visible()
        page.reload()
        expect(page.locator(".quiz-context")).to_contain_text(name)
        page.locator("main [data-back]").click()
        expect(page.locator(".hero .go")).to_be_visible()
    for i, title in enumerate(cards.all_inner_texts()):
        cards.nth(i).click()
        expect(page.locator(".quiz-context")).to_contain_text(title.strip())
        expect(page.locator(".quiz-step")).to_have_text("Pasul 1 din 2")
        expect(page.locator(".pc, .plan-product, .pinfo")).to_have_count(0)
        page.locator("main [data-exit]").click()
        expect(cards).to_have_count(15)


def test_profile_lookup(page):
    page.locator('[data-goal="articulatii"]').click()
    page.locator('[data-qa="F"]').click()
    page.locator('[data-adult-band="18–50"]').click()
    page.locator('[data-qa="pregnancy-no"]').click()
    page.locator("#q").fill("Nr. articol 105760")
    page.locator("#q").press("Enter")
    expect(page.locator(".pinfo h1")).to_have_text("Wellvalens Triple Defense efervescent")
    page.reload()
    page.locator('main [data-back]').click()
    expect(page.locator("#q")).to_have_value("Nr. articol 105760")
    page.locator('main [data-back]').click()
    for selector in ('[data-qa="F"]', '[data-adult-band="18–50"]', '[data-qa="pregnancy-no"]'):
        expect(page.locator(selector)).to_have_attribute("aria-pressed", "true")
    page.locator('[data-qa="kid"]').click()
    expect(page.locator('#pregnancy-panel')).to_have_count(0)
    page.locator('[data-unit="months"]').click()
    page.locator('#age').select_option("6")
    expect(page.locator('[data-qa="allergy-no"]')).to_be_visible()
    page.reload()
    expect(page.locator('#age')).to_have_value("6")
    expect(page.locator('[data-unit="months"]')).to_have_attribute("aria-pressed", "true")


def test_catalogue_appearance(page):
    white = "rgb(255, 255, 255)"
    expect(page.locator(".hero .go")).to_have_css("background-color", white)
    language = page.locator("#switchLang")
    language.hover()
    expect(language).to_have_css("background-color", "rgb(46, 165, 175)")
    language.click()
    for option in page.locator(".lang-options label").all():
        expect(option).to_have_css("background-color", white)
    page.locator("#lang-en").check()
    expect(language).to_contain_text("EN")
    language.click()
    expect(page.locator('.lang-options label:has(:checked)')).to_have_css("background-color", white)
    page.locator("#lang-ro").check()

    card = page.locator(".category-card").first
    expect(card.locator(".category-caption")).to_have_css("color", white)
    expect(card.locator(".category-arrow")).to_have_css("color", white)
    card.click()
    expect(page.locator(".quiz-context")).to_contain_text("Energie și tonus")
    check_navigation(page)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("html", nargs="?", type=Path, default=Path(__file__).resolve().parents[1] / "index.html")
    parser.add_argument("--browser", choices=("chromium", "webkit", "firefox"), default="chromium")
    parser.add_argument("--executable", default=os.environ.get("PLAYWRIGHT_EXECUTABLE_PATH"))
    args = parser.parse_args()
    html = args.html.read_bytes()
    url = "https://bine.test/"
    with sync_playwright() as playwright:
        browser = getattr(playwright, args.browser).launch(executable_path=args.executable)
        for scenario in (test_landing, test_profile_lookup, test_catalogue_appearance, test_health_groups, test_inline_questions, test_recommendations, test_refresh_and_product_links, test_urgent_and_allergy, test_special_search, test_direct_expert_and_steps):
            page = browser.new_page(viewport={"width": 1366, "height": 768})
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.context.route("**/*", lambda route: route.fulfill(body=html, content_type="text/html; charset=utf-8")
                               if route.request.url == url else route.abort())
            if scenario is test_special_search:
                page.clock.install()
            try:
                page.goto(url)
                scenario(page)
                assert not errors, errors
                print(f"PASS {scenario.__name__}")
            finally:
                page.context.close()
        browser.close()


if __name__ == "__main__":
    main()

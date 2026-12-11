"""Exercise the published HTML through the same controls a customer uses."""
import argparse
import os
from pathlib import Path
from urllib.parse import unquote

from playwright.sync_api import expect, sync_playwright


def next_step(page):
    page.locator('[data-qa="next"]').first.click()


def start_adult(page, goal, gender, allergy=None, pregnancy="no"):
    page.locator('.hero[data-start]').click()
    expect(page.locator('[data-qa="next"]').first).to_be_disabled()
    page.locator(f'[data-quiz-category="{goal}"]').click()
    next_step(page)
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


def test_recommendations(page):
    start_adult(page, "digestie", "M")
    for condition in ("diabetes", "vision", "joints"):
        page.locator(f'[data-condition="{condition}"]').check()
    next_step(page)
    products = page.locator('input[name="recommendation"]')
    ids = set(products.evaluate_all("(radios) => radios.map(radio => radio.value)"))
    assert {"109468", "107117", "104775"} <= ids
    assert "104291" not in ids
    expect(page.locator('[data-qa="next"]').first).to_be_disabled()
    selected = page.locator('input[value="107117"]')
    selected.check()
    next_step(page)
    expect(page.locator(".plan-product")).to_be_visible()
    expect(page.locator("#plan-date, #plan-calendar, #plan-days, #plan-directions")).to_have_count(0)
    warning = page.locator(".plan-product .plan-warning")
    expect(warning).to_be_visible()
    expect(warning).to_have_css("border-top-color", "rgb(204, 112, 36)")
    for button in page.locator(".plan-actions .btn:visible").all():
        expect(button).to_have_css("background-color", "rgb(33, 121, 74)")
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
    expect(page.get_by_role("dialog")).to_be_visible()
    page.keyboard.press("Escape")
    expect(page.locator(".plan-product")).to_be_visible()
    expect(page.get_by_role("dialog")).to_have_count(0)
    page.go_back()
    page.go_back()
    page.locator('[data-condition="kidney"]').check()
    next_step(page)
    expect(page.locator('input[name="recommendation"]')).to_have_count(0)
    outcomes = page.evaluate("() => metricsFor(readVisits())")
    assert outcomes["finished"] == 1 and outcomes["referrals"] == 0


def test_urgent_and_allergy(page):
    start_adult(page, "ciclu", "F", pregnancy="yes")
    page.locator('[data-condition="urinary"]').check()
    for key in ("symptoms", "fever"):
        page.locator(f'[data-clinical="{key}"][data-value="yes"]').click()
    next_step(page)
    expect(page.locator('[role="alert"]')).to_be_visible()
    expect(page.locator('input[name="recommendation"]')).to_have_count(0)
    page.locator('[data-exit]').first.click()
    start_adult(page, "somn", "M", allergy="soy")
    page.locator('[data-condition="none"]').check()
    next_step(page)
    expect(page.locator('input[name="recommendation"]').first).to_be_visible()
    expect(page.locator('input[value="107120"]')).to_have_count(0)


def test_special_search(page):
    start_adult(page, "somn", "M")
    page.locator('[data-condition="joints"]').check()
    next_step(page)
    page.locator('input[value="107502"]').check()
    next_step(page)
    page.locator("#q").fill("107502")
    expect(page.locator('main a[href="#produs-107502"]')).to_be_visible()
    page.go_back()
    expect(page.locator(".plan-product")).to_be_visible()
    expect(page.locator(".plan-page [data-exit]")).to_have_count(0)
    page.locator(".plan-page > .quiz-actions").get_by_role("button", name="Înapoi", exact=True).click()
    expect(page.locator('input[value="107502"]')).to_be_checked()
    page.locator('[data-exit]').first.click()
    page.locator("#q").fill("107502")
    expect(page.locator("main .empty")).to_be_visible()
    expect(page.locator('main a[href="#produs-107502"]')).to_have_count(0)
    page.clock.fast_forward(301_000)
    expect(page.locator(".hero[data-start]")).to_be_visible()
    expect(page.locator("#q")).to_have_value("")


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
        for scenario in (test_recommendations, test_urgent_and_allergy, test_special_search):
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

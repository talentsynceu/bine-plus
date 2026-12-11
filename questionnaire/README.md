# Chestionarul BINE+

Versiunea publicată pe GitHub Pages folosește catalogul, regulile și interfața din `index.html`, aflat la rădăcina proiectului. `questionnaire/quiz.js` este o versiune veche păstrată pentru referință.

Chestionarul are trei pași. Clientul alege obiectivul, completează profilul și răspunde la întrebările despre sănătate. În funcție de răspunsuri, aplicația afișează produse eligibile sau îndrumarea către specialist. Selectarea unui produs eligibil deschide planul.

## Testare

Din rădăcina proiectului, rulează testele pentru reguli cu Node.js 18 sau mai nou.

```sh
node questionnaire/test-core.cjs
```

Testele de interfață folosesc Python, Playwright și un browser instalat pentru Playwright. Acestea rulează pe copia locală a paginii, cu solicitările externe blocate.

```sh
python -m pip install playwright
python -m playwright install chromium
python questionnaire/test-browser.py
```

Ambele comenzi de test acceptă ca argument calea către o altă copie de `index.html`. Pentru WebKit sau Firefox, indică motorul cu `--browser`. Pentru un executabil local compatibil, folosește `--executable /cale/catre/browser` sau variabila `PLAYWRIGHT_EXECUTABLE_PATH`.

# Chestionarul BINE+

Ordinea pașilor:

1. Categoria (se afișează doar categoriile).
2. Subcategoria (se afișează doar subcategoriile categoriei selectate).
3. Femeie / Bărbat. În „Copii & Bebeluși”: vârsta copilului, în luni sau ani.
4. „Alăptați?” — doar pentru femei adulte.
5. Întrebările existente: alergii, boli cronice, alte suplimente sau medicamente.
6. Produsele eligibile din subcategoria selectată, după toate răspunsurile „Nu”.

Sunt 6 pași pentru bărbați și copii, respectiv 7 pentru femei. Indicatorul de progres se adaptează profilului. Răspunsurile se selectează vizual și se confirmă prin „Continuă”.

Un răspuns „Da” păstrează logica de îndrumare la expert. La alergii trebuie selectată cel puțin o variantă înainte de continuare. Alăptarea nu este tratată ca un filtru de compatibilitate a produselor: catalogul nu conține o validare per produs pentru acest caz.

Schimbarea categoriei sau subcategoriei șterge răspunsurile dependente. Schimbarea genului sau vârstei șterge răspunsurile medicale anterioare. Ieșirea din chestionar șterge profilul și răspunsurile din memorie. Răspunsurile medicale nu sunt salvate în browser și nu sunt trimise în statisticile Google Sheets.

## Sursă și teste

Site-ul public este fișierul `../index.html`. În acest director, `quiz.js` este o copie lizibilă a logicii incluse în bundle, iar `test-browser.py` verifică interfața din acel bundle.

```sh
node questionnaire/test-core.cjs
python questionnaire/test-browser.py chromium
python questionnaire/test-browser.py webkit
```

Necesită Python, Playwright și browserul corespunzător. Pentru Chromium portabil se poate seta `BINE_QA_CHROMIUM`; altfel se folosește browserul instalat de Playwright. Directorul capturilor se poate seta prin `BINE_QA_OUTPUT`. Toate cererile de rețea sunt interceptate de teste: nu se trimit date către statisticile reale.

Testul Node verifică 401 combinații de categorie, subcategorie și profil, 124 de trasee terminale, 78 de cazuri de alergii și cele trei versiuni lingvistice ale întrebării despre alăptare. Testele de browser verifică cele trei limbi, trei dimensiuni de ecran, fluxurile pentru bărbat/femeie/copil, răspunsurile obligatorii, alăptarea, alergiile, revenirea din pagina produsului, schimbarea categoriei, lipsa persistenței răspunsurilor medicale și contoarele chestionarului.

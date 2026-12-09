# Chestionarul BINE+

Ordinea pașilor:

1. Categoria (se afișează doar categoriile).
2. Subcategoria (se afișează doar subcategoriile categoriei selectate).
3. Femeie / Bărbat. În „Copii & Bebeluși”: vârsta copilului, în luni sau ani.
4. „Alăptați?” — doar pentru femei adulte.
5. Întrebările existente: alergii, boli cronice, alte suplimente sau medicamente.
6. Produsele eligibile din subcategoria selectată, după toate răspunsurile „Nu”.

În „Pentru bărbați”, profilul este automat Bărbat și alegerea genului este omisă (5 pași). În „Pentru femei”, profilul este automat Femeie și apare direct „Alăptați?”. În celelalte categorii sunt 6 pași. Întrebarea „Alăptați?” apare automat sub alegerea „Femeie”, în același pas; răspunsul este obligatoriu înainte de „Continuă”. Răspunsurile se selectează vizual și se confirmă prin „Continuă”.

Un răspuns „Da” păstrează logica de îndrumare la expert. La alergii trebuie selectată cel puțin o variantă înainte de continuare. Alăptarea nu este tratată ca un filtru de compatibilitate a produselor: catalogul nu conține o validare per produs pentru acest caz.

Schimbarea categoriei sau subcategoriei șterge răspunsurile dependente. Schimbarea genului sau vârstei șterge răspunsurile medicale anterioare. Ieșirea din chestionar șterge profilul și răspunsurile din memorie. Răspunsurile medicale nu sunt salvate în browser și nu sunt trimise în statisticile Google Sheets.

## Sursă și teste

`quiz.js` este copia logicii din `../index.html`.

```sh
node questionnaire/test-core.cjs
python questionnaire/test-browser.py
```

Testul browser necesită Python, Playwright și WebKit. Cererile externe sunt interceptate. Verificările acoperă afișarea automată, răspunsul obligatoriu, îndrumarea la expert, revenirea la întrebare și produsele subcategoriei. Testul Node verifică și cele trei limbi și schimbarea genului.

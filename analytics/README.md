# Statistici BINE+ — 7 filiale

Filiale: F43, F31, F9, F4, F8, Bălți 1, Hîncești 1.

## Pornirea colectării pe tabletă

1. În tabelul privat Google Sheets, fila **Filiale**, deschideți linkul de configurare corespunzător filialei, în browserul folosit pe tabletă.
2. Verificați numele filialei și mesajul **Ultima transmitere confirmată** din pagina Statistică.
3. Reveniți la catalog și folosiți permanent același browser. Configurarea rămâne salvată. Dacă ștergeți datele browserului sau schimbați dispozitivul, repetați configurarea.

Linkurile de configurare sunt private și se folosesc numai pe tabletele filialelor. Conțin cheia de trimitere a filialei. Nu se publică în repository, nu se distribuie clienților și nu se deschid pe dispozitive personale pentru verificare.

Simpla scriere a codului filialei pe pagina Statistică NU configurează legătura Google Sheets. Folosiți linkul din tabel. Site-ul public, fără o tabletă configurată, nu transmite statistici către acest raport.

## Tabelul Google Sheets

- **Sinteză**: comparație între cele 7 filiale pentru data selectată în D5.
- **Zilnic**: câte un rând per zi și filială, inclusiv filialele fără date.
- **Produse** și **Categorii**: deschideri pe zi și filială.
- **Filiale**: linkuri de configurare, ultima transmitere și numărul de dispozitive conectate.
- **Date primite**: agregate cumulative pe zi, filială și dispozitiv; sursa rapoartelor.
- **Catalog**: codurile și denumirile folosite la validarea produselor și categoriilor.

Raportul pentru ziua curentă se actualizează de la **21:00, Europe/Chisinau**, printr-un declanșator Google care rulează la fiecare 5 minute. Ora de vară este gestionată automat. Google poate întârzia câteva minute execuția. Datele întârziate refac ziua căreia îi aparțin, fără rânduri duplicate.

Transmiterea are loc pe parcursul utilizării și la fiecare 5 minute cât timp pagina este activă. Tableta nu trebuie să rămână deschisă la 21:00 dacă datele au fost deja transmise. Datele rămase offline se retransmit când site-ul este deschis din nou cu internet, pentru ultimele 90 de zile. Browserul închis sau suspendat nu poate trimite în fundal.

**Fără date** înseamnă că nu s-a primit nicio transmitere pentru ziua respectivă. Nu înseamnă zero utilizări. O tabletă conectată care transmite un raport gol apare cu zero. Datele după ora 21:00 pot actualiza în continuare ziua curentă.

## Ce măsoară raportul

- Utilizări: grupuri de interacțiuni pe o tabletă, separate de minimum 5 minute de inactivitate; nu persoane unice.
- Chestionare începute, ajunse la rezultate și trimise către expert.
- Deschideri de fișe de produs și de ecran pentru expert; nu vânzări.
- Numărul căutărilor, fără textul căutat.
- Timpul până la prima fișă: total secunde împărțit la numărul utilizărilor care au deschis un produs.

Nu se transmit nume, contacte, răspunsuri medicale, alergii sau texte libere. Dispozitivul primește un identificator aleatoriu pentru prevenirea dublării transmiterilor.

## Implementare și întreținere

`Code.gs` este scriptul legat de tabelul privat, cu permisiunea `@OnlyCurrentDoc` și execuție programată. Aplicația web rulează ca proprietarul și permite primirea de cereri fără autentificare Google; fiecare cerere de scriere trebuie să conțină cheia filialei. Tabelul în sine rămâne privat.

Receptorul public validează codurile și contoarele, apoi păstrează temporar agregatele în Script Properties. Declanșatorul proprietarului scrie în tabel. Nu există un endpoint public de citire a statisticilor. Confirmarea JSONP expune doar acceptarea unei cereri aleatoare și expiră după 30 de minute.

La reinstalare: importați structura tabelului, legați `Code.gs` din Extensions → Apps Script, publicați Web app, setați `BP_ENDPOINT_` la URL-ul `/exec` și rulați `configureazaBinePlus`. Actualizați aceeași adresă în `STATS_ENDPOINT` din client și publicați site-ul. La schimbarea codului receptorului, actualizați versiunea deployment-ului existent pentru a păstra URL-ul.

`configureazaBinePlus` este repetabilă: păstrează cheile existente și nu creează declanșatoare duplicate. `actualizeazaAcum` actualizează raportul manual. Actualizați fila Catalog când se adaugă produse și rerulați configurarea pentru lista de coduri acceptate. Pentru oprire, eliminați declanșatorul și setați proprietatea `enabled` la `0` în Apps Script.

Nu introduceți cheile filialelor în cod sau în capturi publice. Cheile există doar în proprietățile private ale scriptului, în linkurile tabelului și în browserul tabletelor configurate.

## Verificări

`node analytics/test.cjs` verifică validarea, autentificarea, retransmiterea, mai multe dispozitive, diferența zero/lipsă date, ora 21:00 și datele întârziate.

`python analytics/test-client.py chromium` verifică activarea, eliminarea cheii din URL, confirmarea transmiterii, reluarea după offline, schimbarea filialei, confidențialitatea agregatelor și afișarea RO/RU/EN. Necesită Playwright și un Chromium local; calea se transmite în `BINE_QA_CHROMIUM`. Cererile sunt interceptate local și nu transmit date de test către tabel. Varianta WebKit se rulează cu argumentul `webkit`.

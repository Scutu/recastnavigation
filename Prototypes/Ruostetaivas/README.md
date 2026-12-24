# Ruostetaivas

Selaimessa toimiva prototyyppi: yöjuna, sateinen purkukenttä ja tähtienvälisiä risteilijöitä, joita leikataan vapaalla viivalla. Avaa `index.html`. Käännösvaihetta ei ole.

- `js/solids.js`: leikkausgeometria. Alus on joukko toisiinsa hitsattuja kiinteitä kappaleita. Liekki poistaa materiaalia, joten viillon kohdalle jää oikea rako. Suljettu muoto irtoaa aina: tarvittaessa liekki puree syvemmälle. Pala irtoaa, kun mikään liitos ei enää kanna sitä, ja pysyy sen jälkeen ehjänä.
- `js/hull.js`: alusten omat muodot (`SHIPS`, `buildHull`).
- `js/core.js`: tekstuurit, taivas, usva, runkomateriaali ja kuvan jälkikäsittely.
- `js/world.js`: kenttä, sulatto, juna, taustan hylyt, nostaja-alukset, sade ja salamat.
- `js/devices.js`: laitteiden mallit. `js/data.js`: hinnat, päivitykset, urakat ja tekstit.
- `js/game.js`: leikkuri, fysiikka, työkalut, talous, tallennus. `js/ui.js`: käyttöliittymä ja ohjaus.

`js/three.min.js` on three.js r159 (MIT, `js/three.LICENSE.txt`).

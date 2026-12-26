# Ruostetaivas

Selaimessa toimiva prototyyppi: yöjuna, sateinen purkukenttä ja satojen metrien avaruusaluksia, joita puretaan bottityökaverien kanssa. Moninpeliä ei vielä ole. Avaa `index.html`. Käännösvaihetta ei ole.

- `js/solids.js`: leikkausgeometria. Alus on joukko toisiinsa hitsattuja kiinteitä kappaleita. Liekki poistaa materiaalia, joten viillon kohdalle jää oikea rako. Suljettu muoto irtoaa aina: tarvittaessa liekki puree syvemmälle. Pala irtoaa, kun mikään liitos ei enää kanna sitä, ja pysyy sen jälkeen ehjänä.
- `js/hull.js`: alukset (`SHIPS`, `buildHull`): runko maassa, hangaarit, käytävät, kannet, rampit ja irrotettavat osat (`pt`). `farHull` tekee taustan hylyt.
- `js/crew.js`: terveys, tajuttomuus, putoavan romun vahingot, räjähdykset, happomyrsky, vuorokiintiö ja työkaverit.
- `js/fell.js`: suuri kaato. `Load` laskee, kuinka paino kulkee saumoja pitkin maahan ja mikä pettää missäkin järjestyksessä, `Props` on Tunkin tuet ja `Fell` sireeni, vaara-alue, laukaisu, kaatuminen ja palkkio.
- `js/vehicles.js`: Magneetti 4, Haukka ja leikkausviivan esikatselu (`Trace`).
- `js/core.js`: tekstuurit, taivas, usva, runkomateriaali ja kuvan jälkikäsittely.
- `js/world.js`: kenttä, sulatto, kierrätys, ensiapu, juna, taustan hylyt ja työmaat, nostaja-alukset, sade ja salamat.
- `js/devices.js`: laitteiden mallit. `js/data.js`: hinnat, päivitykset, urakat ja tekstit.
- `js/game.js`: leikkuri, fysiikka, työkalut, talous, tallennus. `js/ui.js`: käyttöliittymä ja ohjaus.

Alus on purettu, kun 95 % sen massasta on viety pois. Irrallaan maassa oleva romu ei laske mukaan.

`js/three.min.js` on three.js r159 (MIT, `js/three.LICENSE.txt`).

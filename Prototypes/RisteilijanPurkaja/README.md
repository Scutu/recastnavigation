# Risteilijän purkaja (prototyyppi)

Ensimmäisen persoonan purkupeli selaimeen, ensisijaisesti kännykälle. Avaa `index.html`; käännösvaihetta ei ole.

| Tiedosto | Sisältö |
|---|---|
| `js/core.js` | kohina, proseduraaliset PBR-tekstuurit, rungon muotoilu varjostimessa |
| `js/ship.js` | levy- ja kalustetyypit, laivageneraattori, lujuuslaskenta (`solve`, `loose`) |
| `js/models.js` | laitteiden ja robottien 3D-mallit |
| `js/world.js` | telakka, taivas, meri, nosturi, hissi, myyntialueet |
| `js/data.js` | tasapainotus: päivitykset, hinnat, urakat, saavutukset, muistoesineet |
| `js/game.js` | pelaaja, työkalut, romun fysiikka, romahdukset, apulaiset, tallennus |
| `js/ui.js`, `js/audio.js` | käyttöliittymä ja ohjaus, syntetisoidut äänet |

**Rakenteiden pettäminen:** jokaiselle levylle lasketaan halvin kuormareitti pölkyille. Levyn päällä seisominen on
ilmaista, sivusta roikkuminen maksaa. Kun reitti on `margin` verran alkuperäistä huonompi tai katkeaa, osa romahtaa.

Kolmannen osapuolen koodi: three.js r159 (MIT, `js/three.LICENSE.txt`).

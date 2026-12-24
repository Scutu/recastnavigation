'use strict';
// Balance tables: upgrades, ranks, contracts, achievements, keepsakes.
const lv = (k) => G.up[k] || 0;
const TOOLS = ['torch', 'punch', 'vac', 'bomb', 'laser', 'hole', 'duck'];
const UP = {
  torch: { cat: 0, img: 'torch', name: 'Polttoleikkuri', max: 12, base: 90, k: 1.72, start: 1, desc: 'Leikkaa hitsaussaumat auki. Pidä pohjassa ja tähtää levyyn, liekki seuraa saumaa.', fx: l => `${stat.torch(l).toFixed(1)} saumapistettä/s` },
  punch: { cat: 0, img: 'punch', name: 'Nyrkki-3000', max: 10, base: 700, k: 1.95, desc: 'Hydraulinen jättinyrkki. Lyö seinät irti ja lennättää romun kohti myyntialuetta.', fx: l => `${stat.punch(l)} saumapistettä/isku${l >= 4 ? `, paineaalto ${(1.5 + l * .35).toFixed(1)} m` : ''}` },
  vac: { cat: 0, img: 'vac', name: 'Romuimuri XL', max: 10, base: 320, k: 1.9, desc: 'Imaisee irtoromun säiliöön ja sylkee sen ulos täydellä paineella.', fx: l => `säiliö ${stat.vac(l)} kpl` },
  bomb: { cat: 0, img: 'bomb', name: 'Leikkuupanokset', max: 8, base: 5200, k: 1.9, desc: 'Kiinnitä panokset pohjaan, peräänny ja paina räjäytä. Kantavat saumat poikki kerralla.', fx: l => `${2 + l} panosta, säde ${(3.4 + l * .45).toFixed(1)} m` },
  laser: { cat: 0, img: 'laser', name: 'Valosaha 9000', max: 9, base: 21000, k: 1.9, desc: 'Leikkaa teräksen kaukaa kuin voin. Ei takuuta naapurin ikkunoille.', fx: l => `${stat.laser(l).toFixed(0)} saumapistettä/s, ${16 + l * 5} m` },
  hole: { cat: 0, img: 'hole', name: 'Musta aukko purkissa', max: 6, base: 75000, k: 2.1, desc: 'Nielaisee irtoromun ja puristaa sen superpaaleiksi suoraan myyntialueelle.', fx: l => `säde ${9 + l * 2} m, arvo +${20 + l * 10} %` },
  duck: { cat: 0, img: 'duck', name: 'Ankkaisku', max: 6, base: 240000, k: 2.2, desc: 'Tilaa kiertoradalta kahdeksan tonnin kumiankan. Osuu melkein aina.', fx: l => `säde ${(5 + l * .9).toFixed(1)} m, ${2 + l} kantta syvälle` },
  hands: { cat: 1, img: 'glove', name: 'Voimahanskat', max: 7, base: 110, k: 2.1, desc: 'Kanna useampi kappale kerralla ja heitä pidemmälle.', fx: l => `kantokyky ${1 + l} kpl` },
  boots: { cat: 1, img: 'boots', name: 'Turbosaappaat', max: 8, base: 160, k: 1.9, desc: 'Nopeampi juoksu ja korkeampi hyppy.', fx: l => `nopeus ${(5.2 + l * .7).toFixed(1)} m/s` },
  jet: { cat: 1, img: 'jet', name: 'Rakettireppu', max: 6, base: 3200, k: 2, desc: 'Pidä hyppy pohjassa ja lennä. Kaksi vanhaa sammutinta ja paljon uskoa.', fx: l => l ? `lentoaika ${(1.2 + l * .9).toFixed(1)} s` : 'avaa lentämisen' },
  scan: { cat: 1, img: 'scan', name: 'Rakenneskanneri', max: 1, base: 900, k: 1, desc: 'Näyttää kuormat väreillä: punainen kohta on lähellä pettämistä.', fx: () => 'kytke yläreunan silmästä' },
  helmet: { cat: 1, img: 'helmet', name: 'Kypärä', max: 5, base: 450, k: 2.2, desc: 'Putoava kansi sattuu vähemmän.', fx: l => `vahinko −${l * 16} %` },
  bot: { cat: 2, img: 'bot', name: 'Rousku-robotti', max: 8, base: 2400, k: 1.75, desc: 'Puskee maassa lojuvan romun myyntialueelle ihan itse.', fx: l => `${l} robottia` },
  crane: { cat: 2, img: 'magnet', name: 'Magneettinosturi', max: 9, base: 9500, k: 1.85, desc: 'Herättää telakan pukkinosturin henkiin. Nostaa romun avoimilta kansilta.', fx: l => l ? `${2 + l * 2} kpl / nosto` : 'nosturi seisoo rikki' },
  drone: { cat: 2, img: 'drone', name: 'Leikkuudrooni', max: 8, base: 14000, k: 1.8, desc: 'Purkaa laivaa ylhäältä alas silloinkin, kun juot kahvia.', fx: l => `${l} droonia` },
  scale: { cat: 2, img: 'scale', name: 'Joustava vaaka', max: 15, base: 380, k: 1.62, desc: 'Romuromuttamon vaaka pyöristää sinun hyväksesi.', fx: l => `myyntihinta +${l * 10} %` },
  till: { cat: 2, img: 'till', name: 'Ahne kassakone', max: 8, base: 1300, k: 1.9, desc: 'Peräkkäiset myynnit kasvattavat kerrointa nopeammin ja pidempään.', fx: l => `putki enintään ×${(1.5 + l * .25).toFixed(2)}` },
  gate: { cat: 2, img: 'gate', name: 'Toinen romumylly', max: 1, base: 3800, k: 1, desc: 'Myyntialue myös laivan toiselle puolelle.', fx: () => 'paapuurin puolelle' },
};
const stat = { torch: l => 5.5 * Math.pow(1.3, l - 1), punch: l => 8 + l * 6, vac: l => Math.round(8 * Math.pow(1.5, l - 1)), laser: l => 34 * Math.pow(1.33, l - 1) };
const cost = (k) => { const u = UP[k], l = lv(k) - (u.start || 0); return Math.round(u.base * Math.pow(u.k, l) / 10) * 10; };
const RANKS = ['Harjoittelija', 'Romunkerääjä', 'Hitsarin apulainen', 'Leikkaaja', 'Levyseppä', 'Purkumies', 'Työnjohtaja', 'Purkumestari', 'Telakkamestari', 'Romuparoni', 'Teräskuningas', 'Merten kauhu', 'Laivansyöjä', 'Telakan legenda', 'Purkamisen puolijumala'];
const rankXp = (r) => Math.round(400 * Math.pow(r, 2.35));
const rankName = (r) => r <= RANKS.length ? RANKS[r - 1] : RANKS[RANKS.length - 1] + ' ' + (r - RANKS.length + 1);
const CON = [ // [event, text, base amount, filter]
  ['sell:chair', n => `Myy ${n} ravintolatuolia`, 8], ['sell:bed', n => `Myy ${n} hytin sänkyä`, 5], ['sell:toilet', n => `Myy ${n} vakuumivessaa`, 4], ['sell:hull', n => `Myy ${n} kylkilevyä`, 8], ['sell:port', n => `Myy ${n} ikkunalevyä`, 8], ['sell:fteak', n => `Myy ${n} teak-kantta`, 8],
  ['sell:deckchair', n => `Myy ${n} aurinkotuolia`, 6], ['sell:barrel', n => `Myy ${n} öljytynnyriä`, 4], ['sell:sofa', n => `Myy ${n} sohvaa`, 4], ['sell:lifeboat', n => `Myy ${n} pelastusvenettä`, 2], ['sell:keel', n => `Myy ${n} pohjalevyä`, 6],
  ['any', n => `Myy ${n} kappaletta mitä tahansa`, 30], ['seam', n => `Leikkaa ${n} saumapistettä`, 240], ['collapse', n => `Romahduta ${n} palaa yhdellä kertaa`, 10], ['combo', n => `Tee ${n} myynnin putki`, 12], ['fly', n => `Heitä romua ilmassa myyntiin ${n} kertaa`, 6], ['tonne', n => `Myy ${n} tonnia romua`, 12],
];
const ACH = [
  ['first', 'Ensimmäinen palanen', 'Myy ensimmäinen kappale', g => g.st.sold >= 1], ['s100', 'Satanen', 'Myy 100 kappaletta', g => g.st.sold >= 100], ['s1000', 'Tuhannen romun kerho', 'Myy 1 000 kappaletta', g => g.st.sold >= 1000], ['s5000', 'Kiertotalouden kirous', 'Myy 5 000 kappaletta', g => g.st.sold >= 5000],
  ['t100', 'Sata tonnia', 'Myy 100 tonnia', g => g.st.mass >= 1e5], ['t1000', 'Tuhat tonnia', 'Myy 1 000 tonnia', g => g.st.mass >= 1e6],
  ['c10', 'Hups', 'Romahduta 10 palaa kerralla', g => g.st.maxCol >= 10], ['c60', 'Kansi kansalta', 'Romahduta 60 palaa kerralla', g => g.st.maxCol >= 60], ['c250', 'Painovoima tekee työt', 'Romahduta 250 palaa kerralla', g => g.st.maxCol >= 250], ['c800', 'Kerralla poikki', 'Romahduta 800 palaa kerralla', g => g.st.maxCol >= 800],
  ['m10k', 'Kymppitonni', 'Tienaa yhteensä 10 000 €', g => g.earned >= 1e4], ['m100k', 'Kuusinumeroinen', 'Tienaa yhteensä 100 000 €', g => g.earned >= 1e5], ['m1m', 'Romumiljonääri', 'Tienaa yhteensä 1 000 000 €', g => g.earned >= 1e6], ['m10m', 'Varustamo ostotarjouksen kohteena', 'Tienaa yhteensä 10 000 000 €', g => g.earned >= 1e7],
  ['ship1', 'Yksi pois', 'Pura ensimmäinen risteilijä', g => g.shipsDone >= 1], ['ship3', 'Laivasto', 'Pura kolme risteilijää', g => g.shipsDone >= 3], ['ship5', 'Kolossin kaataja', 'Pura viisi risteilijää', g => g.shipsDone >= 5], ['full', 'Ei ruuviakaan', 'Pura risteilijä 100-prosenttisesti', g => g.st.full >= 1],
  ['piano', 'Viimeinen konsertti', 'Myy flyygeli', g => g.st.kinds.piano >= 1], ['wc', 'Istuntokausi', 'Myy 50 vakuumivessaa', g => g.st.kinds.toilet >= 50], ['gold', 'Kapteeni käskee', 'Myy kultainen kapteeni', g => g.st.kinds.statue >= 1], ['funnel', 'Savut loppu', 'Myy savupiippu', g => g.st.kinds.funnel >= 1],
  ['duck', 'Kvaak', 'Tilaa ankkaisku', g => g.st.duck >= 1], ['hole', 'Tapahtumahorisontti', 'Avaa purkki', g => g.st.hole >= 1], ['hosp', 'Työtapaturma', 'Käy sairaalassa', g => g.st.hosp >= 1], ['combo40', 'Liukuhihna', '40 myynnin putki', g => g.st.maxCombo >= 40], ['bots', 'Toimitusjohtaja', 'Omista 5 robottia', g => (g.up.bot || 0) >= 5], ['mem8', 'Muistojen keräilijä', 'Löydä 8 muistoesinettä', g => Object.keys(g.mem).length >= 8],
];
const MEMS = [
  ['Tanssikengät', 'Pari jäi ravintolan lattialle juhannuksena 1981. Kumpikaan ei hakenut.'], ['Kapteenin pullo', 'Pullossa on tarkka pienoismalli tästä laivasta. Ja tyhjää.'], ['Karaokelista', 'Sama nimi 14 kertaa peräkkäin. Kaikki samaa kappaletta.'], ['Hytin 307 avain', 'Laivassa ei ole koskaan ollut hyttiä 307.'],
  ['Kokin reseptikirja', 'Lohikeitto kolmellesadalle. Viimeisellä sivulla: "lisää tilliä, aina".'], ['Voittamaton arpa', 'Raaputettu huolella. Taakse on kirjoitettu "ensi kerralla".'], ['Lasten piirustus', 'Laiva, aurinko ja hyvin suuri lokki.'], ['Radistin lokikirja', 'Viimeinen merkintä: "Kuulen ankan."'],
  ['Pokeripöydän ässä', 'Viides ässä samasta pakasta.'], ['Kultahammas', 'Pantattu kasinon kassalla, ei lunastettu.'], ['Rahalaatikon pohja', 'Kaksoispohjan alla on kolmas pohja.'], ['Häävalssi kasetilla', 'Nauha toimii yhä. Taustalla kuuluu meri.'],
  ['Pysähtynyt kello', 'Pysähtyi, kun miehistö lähti. Käy taas telakalla.'], ['Miehistöluettelo', 'Kaikki nimet on yliviivattu. Paitsi yksi.'], ['Sumutorvi', 'Vastaa, jos siihen puhaltaa.'], ['Vihreä lyhty', 'Ei paristoja. Ei johtoa. Palaa silti.'],
  ['Neitsytmatkan samppanja', 'Pullo ei särkynyt kasteessa. Ei vieläkään.'], ['Allasbaarin kyltti', '"Happy hour päättyy laivan mukana."'], ['Kolossin nimikilpi', 'Kolmesataa kiloa messinkiä ja ylpeyttä.'], ['Valokuva telakalta', 'Vuodelta 1988. Taustalla seisot sinä.'],
];

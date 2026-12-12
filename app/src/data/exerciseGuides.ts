// How to do the starter exercises: short steps written fresh for this app (the movements themselves are
// common knowledge). The last line of each guide, when it starts with "Tip:", is shown as a tip.
// Keyed by the starter exercise's stored name; custom exercises have no guide.

const G: Record<string, string[]> = {
  'Tlak na rovnej lavičke': [
    'Ľahni si na lavičku, chodidlá pevne na zem, lopatky stiahni k sebe a dole.',
    'Chyť tyč o niečo širšie ako ramená, zlož ju zo stojanov a drž ju nad hrudníkom s natiahnutými rukami.',
    'Pomaly spusť tyč na stred hrudníka, lakte drž mierne pri tele.',
    'Zatlač ju späť hore po rovnakej dráhe a na konci chvíľu zovri prsia.',
    'Tip: spúšťaj približne dvakrát pomalšie, než tlačíš.',
  ],
  'Tlak na šikmej lavičke': [
    'Nastav lavičku do mierneho sklonu (asi 30 stupňov), ľahni si a stiahni lopatky.',
    'Chyť tyč o niečo širšie ako ramená a drž ju nad hornou časťou hrudníka.',
    'Pomaly ju spusť k hornej časti hrudníka.',
    'Zatlač ju späť hore bez odrazu.',
    'Tip: príliš strmý sklon preberá viac ramená než prsia.',
  ],
  'Tlak s jednoručkami na rovnej lavičke': [
    'Sadni si na lavičku s jednoručkami na stehnách a ľahni si, jednoručky pomôž vyniesť kolenami.',
    'Drž ich nad hrudníkom s natiahnutými rukami, dlane smerom od seba.',
    'Spusť ich do strán k hrudníku, kým lakte nebudú tesne pod úrovňou lavičky.',
    'Zatlač ich hore a na konci ich k sebe mierne priblíž.',
  ],
  'Tlak s jednoručkami na šikmej lavičke': [
    'Nastav lavičku do mierneho sklonu a ľahni si s jednoručkami pri ramenách.',
    'Zatlač ich nad hornú časť hrudníka, kým ruky nie sú takmer natiahnuté.',
    'Pomaly ich spusť späť na úroveň hrudníka.',
    'Tip: na konci polohy nechaj lakte mierne pokrčené.',
  ],
  'Rozpažovanie s jednoručkami': [
    'Ľahni si na lavičku, jednoručky drž nad hrudníkom, dlane k sebe, lakte mierne pokrčené.',
    'Rozlož ruky do strán v širokom oblúku, kým nepocítiš natiahnutie v prsiach.',
    'Vráť ich oblúkom späť a zovri prsia.',
    'Tip: lakte držia stále rovnaký uhol, pohyb je len v ramene. Nevolaj veľkú váhu.',
  ],
  'Rozpažovanie na kladke': [
    'Nastav kladky vysoko, chyť rukoväte a postav sa krok pred čiaru medzi kladkami, trup mierne predkloň.',
    'S mierne pokrčenými lakťami rozpaž do strán, kým nepocítiš natiahnutie v prsiach.',
    'Oblúkom priveď ruky pred seba a zovri prsia.',
  ],
  'Tlak na prsnom stroji': [
    'Nastav sedadlo tak, aby rukoväte boli vo výške stredu hrudníka, chrbát opri o opierku.',
    'Chyť rukoväte a zatlač ich dopredu až do takmer natiahnutých rúk.',
    'Pomaly ich vráť, kým nepocítiš natiahnutie v prsiach.',
  ],
  'Peck deck': [
    'Sadni si, chrbát opri o opierku, nastav sedadlo tak, aby lakte boli vo výške ramien.',
    'Priveď ramená stroja pred seba a na chvíľu zovri prsia.',
    'Pomaly sa vráť späť, kým nepocítiš natiahnutie.',
    'Tip: ramená nechaj dole, nestiahni ich k ušiam.',
  ],
  Kliky: [
    'Dlane polož mierne širšie ako ramená, telo drž v jednej línii od hlavy po päty.',
    'Spusť sa, kým hrudník nie je tesne nad zemou, lakte smerujú šikmo dozadu.',
    'Zatlač sa späť hore a pevne drž brucho aj zadok.',
    'Tip: ak je to ťažké, začni na kolenách alebo s rukami na lavičke.',
  ],
  'Dipy na bradlách': [
    'Zvis sa na bradlách s natiahnutými rukami, trup mierne predkloň, ak chceš zapojiť prsia.',
    'Spusti sa, kým nie sú lakte približne v pravom uhle.',
    'Zatlač sa späť hore bez hojdania.',
    'Tip: pri bolesti ramena nechoď príliš hlboko.',
  ],
  'Mŕtvy ťah': [
    'Postav sa k tyči tak, aby bola nad strednou časťou chodidiel, chodidlá na šírku bokov.',
    'Predkloň sa v bedrách, chyť tyč a stiahni lopatky, chrbát rovný.',
    'Zatlač nohami do zeme a postav sa, tyč drž stále tesne pri tele.',
    'Rovnakou dráhou ju spusť späť, najprv bokmi dozadu.',
    'Tip: chrbát sa nikdy nezaguľatí.',
  ],
  'Rumunský mŕtvy ťah': [
    'Drž tyč pred stehnami, kolená len mierne pokrčené, chrbát rovný.',
    'Posuň boky dozadu a spúšťaj tyč pozdĺž nôh, kým nepocítiš natiahnutie v zadných stehnách.',
    'Boky zatlač dopredu a vráť sa do stoja.',
    'Tip: tyč sa nezastaví na zemi, vrátiš sa v polovici lýtok.',
  ],
  'Veslovanie s činkou': [
    'Predkloň sa v bedrách do polohy takmer rovnobežnej so zemou, kolená mierne pokrčené, chrbát rovný.',
    'Priťahuj tyč k spodnej časti brucha a stiahni lopatky.',
    'Pomaly ju spusť s natiahnutými rukami.',
    'Tip: trup sa nehojdá, pohyb vychádza z chrbta.',
  ],
  'Veslovanie s jednoručkou': [
    'Jednou rukou a kolenom sa oprí o lavičku, chrbát rovný, druhá ruka drží jednoručku.',
    'Priťahuj jednoručku k boku, lakeť ide pri tele dozadu.',
    'Pomaly ju spusť a nechaj lopatku natiahnuť.',
    'Potom zopakuj na druhú stranu.',
  ],
  'Veslovanie na kladke v sede': [
    'Sadni si, chodidlá opri o podstavec, kolená mierne pokrčené, chyť rukoväť.',
    'Priťahuj rukoväť k brušku a stiahni lopatky.',
    'Pomaly ju vráť a nechaj ramená mierne predísť.',
    'Tip: nepredkláňaj sa a nehojdaj sa trupom.',
  ],
  'Veslovanie na stroji': [
    'Nastav sedadlo tak, aby si dosiahol na rukoväte bez zaguľatenia chrbta, hrudník opri o podložku.',
    'Priťahuj rukoväte k trupu a stiahni lopatky.',
    'Pomaly sa vráť do natiahnutia.',
  ],
  'Stiahnutie kladky k hrudníku': [
    'Sadni si, stehná zaisti pod valčekmi a chyť tyč o niečo širšie ako ramená.',
    'Trup mierne zakloň a stiahni tyč k hornej časti hrudníka, lakte idú dole k bokom.',
    'Pomaly ju vráť nad hlavu.',
    'Tip: ťahaj lakťami, nie rukami.',
  ],
  'Stiahnutie kladky širokým úchopom': [
    'Chyť tyč výrazne širšie ako ramená, stehná zaisti pod valčekmi.',
    'Stiahni tyč k hrudníku, lopatky idú dole a k sebe.',
    'Kontrolovane ju vráť nahor.',
  ],
  'Zhyby nadhmatom': [
    'Chyť hrazdu nadhmatom o niečo širšie ako ramená a zvis sa s natiahnutými rukami.',
    'Stiahni lopatky a priťahuj sa, kým brada nie je nad hrazdou.',
    'Pomaly sa spusť do plného zvisu.',
    'Tip: ak to ide ťažko, použi gumu alebo stroj na pomoc.',
  ],
  'Zhyby podhmatom': [
    'Chyť hrazdu podhmatom na šírku ramien a zvis sa.',
    'Priťahuj sa, kým brada nie je nad hrazdou, lakte idú dole k telu.',
    'Pomaly sa spusť do plného zvisu.',
  ],
  'Predkopávanie ramien na kladke': [
    'Postav sa pred vysokú kladku, chyť tyč alebo lano, trup mierne predkloň.',
    'S takmer natiahnutými rukami stiahni tyč k stehnám v širokom oblúku.',
    'Pomaly ju vráť do výšky hlavy.',
    'Tip: lakte zostanú takmer natiahnuté po celý čas.',
  ],
  Hyperextenzie: [
    'Nastav lavicu tak, aby boky boli len za podložkou, členky zaisti.',
    'Spusť trup dolu s rovným chrbtom.',
    'Zdvihni sa do jednej línie s nohami, bez prehnutia v driekovej časti.',
  ],
  'Shrugy s činkou': [
    'Postav sa s tyčou pred stehnami, ruky natiahnuté.',
    'Vyšvihni ramená priamo hore k ušiam a na chvíľu zastav.',
    'Pomaly ich spusť dolu.',
    'Tip: bez krúženia ramien.',
  ],
  'Shrugy s jednoručkami': [
    'Postav sa s jednoručkami po bokoch, ruky natiahnuté.',
    'Vyšvihni ramená priamo hore k ušiam a na chvíľu zastav.',
    'Pomaly ich spusť.',
  ],
  'Tlak nad hlavu s činkou': [
    'Tyč drž na prednej časti ramien, chyť ju o niečo širšie ako ramená, zovri zadok aj brucho.',
    'Zatlač ju priamo nad hlavu, hlavu mierne predsuň, keď tyč prejde.',
    'Pomaly ju spusť späť k ramenám.',
    'Tip: chrbát sa neprehýba, drž pevný trup.',
  ],
  'Tlak nad hlavu s jednoručkami': [
    'Drž jednoručky vo výške ramien, dlane dopredu, sedíš alebo stojíš pevne.',
    'Zatlač ich nad hlavu, kým ruky nie sú takmer natiahnuté.',
    'Pomaly ich spusť späť k ramenám.',
  ],
  'Tlak na ramenovom stroji': [
    'Nastav sedadlo tak, aby rukoväte boli vo výške ramien, chrbát opri o opierku.',
    'Zatlač rukoväte nad hlavu do takmer natiahnutých rúk.',
    'Kontrolovane ich vráť do výšky ramien.',
  ],
  'Upažovanie s jednoručkami': [
    'Postav sa s jednoručkami pri bokoch, lakte mierne pokrčené.',
    'Zdvihni ruky do strán až do výšky ramien, malíčky mierne vyššie.',
    'Pomaly ich spusť.',
    'Tip: bez hojdania, radšej ľahšia váha.',
  ],
  'Upažovanie na kladke': [
    'Postav sa bokom ku kladke, rukoväť chyť vzdialenejšou rukou cez telo.',
    'Zdvihni ruku do strany do výšky ramena.',
    'Pomaly ju spusť. Potom zopakuj na druhú stranu.',
  ],
  'Predpažovanie s jednoručkami': [
    'Postav sa s jednoručkami pred stehnami, ruky takmer natiahnuté.',
    'Zdvihni ruku pred seba do výšky ramena.',
    'Pomaly ju spusť. Môžeš striedať ruky.',
  ],
  'Zadné ramená na stroji': [
    'Sadni si tvárou k opierke, hrudník oprený, rukoväte chyť rukami vo výške ramien.',
    'Roztiahni ruky dozadu a zovri lopatky.',
    'Pomaly sa vráť.',
  ],
  'Face pull': [
    'Nastav kladku do výšky tváre, chyť lano a cúvni krok dozadu.',
    'Priťahuj lano k tvári, ruky idú popri hlave do strán, lakte vysoko.',
    'Na chvíľu zovri zadné ramená a pomaly sa vráť.',
  ],
  'Arnoldov tlak': [
    'Drž jednoručky pred hrudníkom, dlane k sebe, lakte pred telom.',
    'Pri tlaku nahor otáčaj dlane smerom dopredu.',
    'Pri spúšťaní otáčaj dlane späť k sebe.',
  ],
  'Bicepsový zdvih s činkou': [
    'Postav sa, tyč drž podhmatom na šírku ramien, lakte pri tele.',
    'Zdvihni tyč k ramenám bez hojdania trupu.',
    'Pomaly ju spusť do plného natiahnutia.',
  ],
  'Bicepsový zdvih s jednoručkami': [
    'Postav sa alebo sa posaď s jednoručkami, lakte pri tele, dlane dopredu.',
    'Zdvihni jednoručky k ramenám, lakte sa nehýbu.',
    'Pomaly ich spusť.',
  ],
  'Kladivový zdvih': [
    'Drž jednoručky s dlaňami k sebe (úchop ako pri kladive).',
    'Zdvihni ich k ramenám, lakte zostanú pri tele.',
    'Pomaly ich spusť.',
  ],
  'Scott curl': [
    'Sadni si k lavičke so šikmou podložkou, ramená a lakte opri o podložku.',
    'Zdvihni tyč k ramenám.',
    'Pomaly ju spusť až do takmer natiahnutých rúk.',
    'Tip: dole sa nezastavuj tvrdo, chráň lakte.',
  ],
  'Bicepsový zdvih na kladke': [
    'Postav sa k nízkej kladke, chyť rovnú tyč alebo lano podhmatom, lakte pri tele.',
    'Zdvihni rukoväť k ramenám.',
    'Pomaly ju vráť, lano drží stály odpor.',
  ],
  'Koncentračný zdvih': [
    'Sadni si, lakeť jednej ruky opri o vnútornú stranu stehna, jednoručka visí.',
    'Zdvihni ju k ramenu a na chvíľu zovri biceps.',
    'Pomaly ju spusť, potom zopakuj druhou rukou.',
  ],
  'Francúzsky tlak': [
    'Ľahni si na lavičku, tyč drž nad hrudníkom s rukami na šírku ramien.',
    'Pokrč lakte a spusť tyč k čelu alebo za hlavu, lakte smerujú hore.',
    'Natiahni ruky a vráť tyč nad hrudník.',
    'Tip: lakte sa nerozchádzajú do strán.',
  ],
  'Tlak úzkym úchopom': [
    'Ľahni si na lavičku, chyť tyč o niečo užšie ako ramená.',
    'Spusť tyč k dolnej časti hrudníka, lakte pri tele.',
    'Zatlač ju späť hore.',
  ],
  'Stláčanie kladky nadol': [
    'Postav sa pred vysokú kladku, chyť tyč alebo lano, lakte pri bokoch.',
    'Stlač rukoväť dolu do natiahnutých rúk a zovri triceps.',
    'Pomaly ju vráť do výšky hrudníka.',
    'Tip: len predlaktia sa hýbu.',
  ],
  'Tricepsový zdvih nad hlavou': [
    'Drž jednu jednoručku oboma rukami nad hlavou s natiahnutými rukami.',
    'Pokrč lakte a spusť jednoručku za hlavu, lakte ostávajú smerom hore.',
    'Natiahni ruky späť nad hlavu.',
  ],
  'Tricepsový kickback': [
    'Predkloň sa, jednou rukou sa opri o lavičku, lakeť druhej ruky drž pri tele zdvihnutý.',
    'Natiahni predlaktie dozadu do plného natiahnutia a zovri triceps.',
    'Pomaly sa vráť.',
  ],
  'Dipy na lavičke': [
    'Opri sa rukami o lavičku za chrbtom, nohy natiahni pred seba.',
    'Pokrč lakte a spusť sa dolu, kým nie sú v pravom uhle.',
    'Zatlač sa späť hore.',
    'Tip: boky držia blízko lavičky.',
  ],
  'Drep s činkou': [
    'Tyč polož na horné chrbtové svaly, chodidlá na šírku ramien, špičky mierne von.',
    'Posuň boky dozadu a pokrč kolená, hrudník ostáva hore a chrbát rovný.',
    'Spusti sa aspoň do paralelnej polohy, kolená idú v smere špičiek.',
    'Zatlač cez celé chodidlá hore.',
    'Tip: päty zostávajú na zemi.',
  ],
  'Predný drep': [
    'Tyč drž na prednej časti ramien, lakte vysoko.',
    'Spusti sa do podrepu s rovným trupom.',
    'Zatlač sa hore bez poklesnutia lakťov.',
  ],
  'Goblet drep': [
    'Drž jednu činku (jednoručku alebo kettlebell) pri hrudníku oboma rukami.',
    'Spusti sa do podrepu, lakte idú medzi kolená.',
    'Zatlač sa hore.',
  ],
  'Bulharský drep': [
    'Zadnú nohu polož chodidlom na lavičku za sebou, predná je pred ňou.',
    'Spusť sa dolu, predné koleno ide v smere špičky.',
    'Zatlač sa hore cez prednú nohu.',
    'Potom zopakuj s druhou nohou.',
  ],
  'Výpady s jednoručkami': [
    'Drž jednoručky pri bokoch, urob veľký krok dopredu.',
    'Spusti sa, kým nie sú obe kolená približne v pravom uhle.',
    'Odrazi sa prednou nohou späť a striedaj nohy.',
  ],
  'Chôdza vo výpade': [
    'Drž jednoručky pri bokoch a urob výpad dopredu.',
    'Zatlač sa cez prednú nohu a prenes zadnú dopredu do ďalšieho výpadu.',
    'Pokračuj v chôdzi, trup drž vzpriamený.',
  ],
  'Leg press': [
    'Sadni si, chrbát a zadok opri o opierku, chodidlá polož na plošinu na šírku ramien.',
    'Uvoľni zámky a spusť plošinu, kým kolená nie sú pokrčené približne do pravého uhla.',
    'Zatlač plošinu späť bez úplného zamknutia kolien.',
  ],
  'Hack drep': [
    'Postav sa na stroj s chrbtom opri o opierku, chodidlá na platforme.',
    'Spusti sa do hlbokého podrepu.',
    'Zatlač sa hore cez celé chodidlá.',
  ],
  'Predkopávanie na stroji': [
    'Sadni si, valček opri o členky, kolená v osi stroja.',
    'Natiahni nohy a zovri stehná.',
    'Pomaly ich spusť.',
  ],
  'Zakopávanie v ľahu': [
    'Ľahni si na brucho, valček opri o zadnú časť členkov.',
    'Pokrč kolená a priťahuj päty k zadku.',
    'Pomaly ich spusť.',
  ],
  'Zakopávanie v sede': [
    'Sadni si, valček opri o zadnú časť členkov, stehná zaisti.',
    'Pokrč kolená a stiahni päty pod sedadlo.',
    'Pomaly sa vráť.',
  ],
  'Dobré ráno': [
    'Tyč polož na chrbát, kolená mierne pokrčené, chrbát rovný.',
    'Posuň boky dozadu a predkláňaj sa, kým nepocítiš natiahnutie v zadných stehnách.',
    'Zatlač boky dopredu a vráť sa do stoja.',
    'Tip: začni s malou váhou.',
  ],
  'Hip thrust s činkou': [
    'Opri horné chrbtové svaly o lavičku, tyč na bedrách (použi podložku).',
    'Zatlač cez päty a zdvihni boky do jednej línie od ramien po kolená.',
    'Zovri zadok a pomaly sa spusť.',
  ],
  'Mostík na zadok': [
    'Ľahni si na chrbát, kolená pokrčené, chodidlá pri zadku.',
    'Zatlač cez päty a zdvihni boky, kým telo nie je v rovnej línii.',
    'Zovri zadok a pomaly sa spusť.',
  ],
  'Zášvihy na kladke': [
    'Pripevni remienok k členku a postav sa k nízkej kladke, opri sa rukami.',
    'Natiahni nohu dozadu bez prehnutia chrbta a zovri zadok.',
    'Pomaly ju vráť.',
  ],
  'Abdukcia na stroji': [
    'Sadni si, chrbát opri o opierku, vonkajšie strany kolien opri o vankúše.',
    'Roztiahni nohy do strán a zovri bočný zadok.',
    'Pomaly ich vráť.',
  ],
  'Výpony v stoji': [
    'Postav sa na stroj s ramenami pod vankúšmi a špičkami na hrane platformy.',
    'Vyšvihni sa na špičky čo najvyššie.',
    'Pomaly sa spusť do plného natiahnutia lýtok.',
  ],
  'Výpony v sede': [
    'Sadni si na stroj, vankúš opri o kolená, špičky na platforme.',
    'Zdvihni päty čo najvyššie.',
    'Pomaly ich spusť do natiahnutia.',
  ],
  'Výpony s činkou': [
    'Tyč polož na chrbát, postav sa s predkolenými na vyvýšenom podstavci.',
    'Vyšvihni sa na špičky.',
    'Pomaly sa spusť do plného natiahnutia.',
  ],
  Sklapovačky: [
    'Ľahni si na chrbát, kolená pokrčené, ruky pri hlave alebo na hrudi.',
    'Zdvihni lopatky zo zeme a stlač brucho.',
    'Pomaly sa spusť.',
    'Tip: neťahaj sa za krk.',
  ],
  'Zdvihy nôh vo visu': [
    'Zvis sa na hrazde, lopatky stiahni.',
    'Zdvihni nohy natiahnuté dopredu do výšky bokov alebo vyššie.',
    'Pomaly ich spusť bez hojdania.',
    'Tip: ak je to ťažké, začni s pokrčenými kolenami.',
  ],
  'Zdvihy kolien vo visu': [
    'Zvis sa na hrazde, lopatky stiahni.',
    'Priťahuj kolená k hrudníku a zakloň panvu.',
    'Pomaly ich spusť bez hojdania.',
  ],
  'Brušné kľuky na kladke': [
    'Pokľakni si pred vysokú kladku, lano drž pri hlave.',
    'Zrolovaním chrbta priťahuj lakte k stehnám.',
    'Pomaly sa vráť.',
    'Tip: pohyb robí brucho, nie ruky.',
  ],
  'Ruské twisty': [
    'Posaď sa, kolená pokrčené, trup mierne zakloň, nohy môžu byť zdvihnuté.',
    'Otáčaj trup zľava doprava a dotkni sa zeme vedľa boku.',
    'Striedaj strany plynulo.',
  ],
  'Koliesko na brucho': [
    'Pokľakni si, chyť koliesko oboma rukami.',
    'Rolovaj dopredu a drž brucho pevné, chrbát nie je prehnutý.',
    'Vráť sa späť zo sily brucha.',
    'Tip: nechoď príliš ďaleko, kým to zvládaš.',
  ],
  'Zápästný zdvih': [
    'Sadni si, predlaktia opri o stehná alebo lavičku, dlane hore, drž tyč.',
    'Skrúť zápästia hore.',
    'Pomaly ich spusť do natiahnutia.',
  ],
  'Reverzný bicepsový zdvih': [
    'Tyč drž nadhmatom na šírku ramien, lakte pri tele.',
    'Zdvihni ju k ramenám.',
    'Pomaly ju spusť.',
  ],
  'Farmárska chôdza': [
    'Zdvihni ťažké jednoručky a postav sa vzpriamene, ramená dole a dozadu.',
    'Choď krátkymi pevnými krokmi vopred stanovenú vzdialenosť alebo čas.',
    'Drž trup pevný a chrbát rovný.',
  ],
  'Kettlebell swing': [
    'Postav sa na šírku ramien, kettlebell mierne pred sebou, chyť ho oboma rukami.',
    'Zhoď ho medzi nohy a hneď boky silno vystri.',
    'Nechaj ho vyletieť do výšky hrudníka, nezdvíhaj ho rukami.',
    'Tip: pohyb vychádza z bokov, nie z chrbta.',
  ],
  'Nadhod s činkou': [
    'Chyť tyč zo zeme, chrbát rovný, ramená nad tyčou.',
    'Výbušne vystri nohy aj boky a vytiahni tyč vysoko.',
    'Rýchlo podlez pod tyč a zachyť ju na ramenách.',
    'Tip: je to technický cvik, nauč sa ho s trénerom.',
  ],
  'Trhy s činkou': [
    'Chyť tyč zo zeme širokým úchopom, chrbát rovný.',
    'Výbušne vystri nohy aj boky a vytiahni tyč vysoko.',
    'Podlez pod tyč a zachyť ju nad hlavou s natiahnutými rukami.',
    'Tip: je to technický cvik, nauč sa ho s trénerom.',
  ],
  Thruster: [
    'Drž tyč na ramenách (alebo jednoručky), chodidlá na šírku ramien.',
    'Spusti sa do hlbokého podrepu.',
    'Vystreľ sa hore a plynule zatlač tyč nad hlavu.',
    'Vráť tyč na ramená a opakuj.',
  ],
  Burpees: [
    'Z postoja drepni a opri sa rukami o zem.',
    'Hoď nohy dozadu do polohy na kliky, urob kľuk.',
    'Prisuň nohy späť k rukám a vyskoč s rukami nad hlavou.',
  ],
  Plank: [
    'Opri sa o predlaktia a špičky, lakte pod ramenami.',
    'Drž telo v rovnej línii od hlavy po päty, brucho aj zadok pevné.',
    'Dýchaj pokojne a vydrž čas.',
    'Tip: nezvyšuj boky ani neprepadaj v driekovej časti.',
  ],
  'Bočný plank': [
    'Ľahni si na bok, opri sa o predlaktie, lakeť pod ramenom.',
    'Zdvihni boky do rovnej línie od hlavy po päty.',
    'Vydrž čas a potom zopakuj na druhú stranu.',
  ],
  'Visenie na hrazde': [
    'Chyť hrazdu nadhmatom a zvis sa s natiahnutými rukami.',
    'Stiahni ramená mierne dole, telo pokojné.',
    'Vydrž čas.',
  ],
  'Skákanie cez švihadlo': [
    'Drž rukoväte pri bokoch, švihaj zápästiami.',
    'Skáč nízko na prednej časti chodidla.',
    'Udrž stály rytmus.',
  ],
  'Beh na páse': [
    'Začni pomalým rozbehom a postupne zvyš tempo.',
    'Drž vzpriamený trup a uvoľnené ramená.',
    'Na konci spomaľ a nechaj telo vychladnúť.',
  ],
  'Veslovací trenažér': [
    'Sadni si, chodidlá zaisti, chyť rukoväť.',
    'Zatlač nohami, potom sa zakloň a priťahuj rukoväť k hrudníku.',
    'Vráť sa opačným poradím: ruky, trup, kolená.',
    'Tip: sila ide z nôh, potom chrbát, potom ruky.',
  ],
}

export interface Guide {
  steps: string[]
  tip?: string
}

/** The how-to of a starter exercise by its stored name, or null for a custom one. */
export function exerciseGuide(name: string | undefined): Guide | null {
  const lines = name ? G[name] : undefined
  if (!lines) return null
  const last = lines[lines.length - 1]
  if (last.startsWith('Tip: ')) return { steps: lines.slice(0, -1), tip: last.charAt(5).toUpperCase() + last.slice(6) }
  return { steps: lines }
}

export const GUIDED_EXERCISES = Object.keys(G)

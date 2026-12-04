"use strict";
// Rebuild with STOCKFISH set to a local UCI executable; study comments are not copied.
const fs = require("fs");
const path = require("path");
const Chess = require("../assets/web/chess.js");
const Pgn = require("../assets/web/pgn.js");
const Engine = require("../assets/web/engine.js");
const {createClient} = require("./stockfish-client.js");
const entries = [];
function add(id, familyIds, chapter, ru, en, san, bad, ideaRu, ideaEn) {
  entries.push({id,familyIds,source:"https://lichess.org/study/" + chapter,
    name:{ru,en},san,bad,idea:{ru:ideaRu,en:ideaEn}});
}
add("blackburne-shilling",["italian"],"7f5JGoVJ/RK3rUd4k","Ловушка Блэкберна","Blackburne Shilling trap",
  "e4 e5 Nf3 Nc6 Bc4 Nd4 Nxe5 Qg5 Nxf7 Qxg2 Rf1 Qxe4+ Be2 Nf3#","Nxe5",
  "Конь на d4 отвлекает от защиты короля. Ферзь идёт через g5 и g2 на e4, а конь ставит спёртый мат на f3.",
  "The knight on d4 tempts White away from king safety. Black's queen travels through g5 and g2 to e4, setting up a smothered mate on f3.");
add("giuoco-rook-bait",["italian"],"RpEe1WrQ/1Z05wWXd","Погоня за ладьёй в итальянской","Rook bait in the Italian",
  "e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+ Nc3 Nxe4 O-O Nxc3 bxc3 Bxc3 Qb3 Bxa1 Bxf7+ Kf8 Bg5 Ne7 Ne5 Bxd4 Bg6 d5 Qf3+ Bf5 Bxf5 Bxe5 Be6+ Bf6 Bxf6 gxf6 Qxf6+ Ke8 Qf7#","Bxa1",
  "Взятие ладьи на a1 уводит слона от королевского фланга. Белые открывают линии шахами и не дают королю уйти от атаки.",
  "Taking the a1 rook sends the bishop away from the kingside. White opens attacking lines with checks and keeps the black king exposed.");
add("legal-mate",["philidor","bishops-opening","italian"],"RpEe1WrQ/OKSDLyEc","Мат Легаля","Légal's mate",
  "e4 e5 Nf3 d6 Bc4 Bg4 Nc3 g6 Nxe5 Bxd1 Bxf7+ Ke7 Nd5#","Bxd1",
  "Мнимая связка коня не защищает от матовой сети. После взятия ферзя слон на f7 и конь на d5 отнимают у короля поля.",
  "The apparent pin does not stop a mating attack. After Black takes the queen, Bxf7+ and Nd5# cut off the king's escape squares.");
add("fishing-pole",["ruy-lopez"],"RpEe1WrQ/q6ylYuiR","Ловушка «Удочка»","Fishing Pole trap",
  "e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Ng4 h3 h5 hxg4 hxg4 Ne1 Qh4 f4 g3 Qh5 Qxh5 fxe5 Qh1#","hxg4",
  "Жертва коня открывает вертикаль h. Пешка на g3 закрывает королю выход, а ферзь входит на h1 с матом.",
  "The knight offer opens the h-file. A pawn on g3 cuts off the king while the queen reaches h1 with mate.");
add("noahs-ark",["ruy-lopez"],"7f5JGoVJ/DhPyhxu5","Ноев ковчег","Noah's Ark trap",
  "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 d6 d4 b5 Bb3 Nxd4 Nxd4 exd4 Qxd4 c5 Qd5 Be6 Qc6+ Bd7 Qd5 c4","Qxd4",
  "Чёрные выигрывают темпы на ферзя ходами ...c5 и ...Be6. Продвижение ...c4 запирает слона b3 за собственными пешками.",
  "Black gains tempi against the queen with ...c5 and ...Be6. The push ...c4 traps the b3 bishop behind its own pawns.");
add("qgd-elephant",["qgd"],"RpEe1WrQ/l5is3diO","Слоновая ловушка в ферзевом гамбите","Elephant trap in the Queen's Gambit",
  "d4 d5 c4 e6 Nc3 Nf6 Bg5 Nbd7 cxd5 exd5 Nxd5 Nxd5 Bxd8 Bb4+ Qd2 Bxd2+ Kxd2 Kxd8","Nxd5",
  "Взятие на d5 игнорирует промежуточный шах ...Bb4+. После размена ферзей у чёрных остаётся лишняя лёгкая фигура.",
  "Taking on d5 overlooks the intermediate check ...Bb4+. Once the queens are exchanged, Black has an extra minor piece.");
add("albin-lasker",["albin","qgd"],"RpEe1WrQ/LOB5lGhr","Ловушка Ласкера","Lasker trap",
  "d4 d5 c4 e5 dxe5 d4 e3 Bb4+ Bd2 dxe3 Bxb4 exf2+ Ke2 fxg1=N+ Ke1 Qh4+ Kd2 Nc6 Kc3 Bg4","e3",
  "Раннее e3 даёт проходной пешке удар с темпом. Превращение в коня на g1 идёт с шахом и сохраняет атаку.",
  "An early e3 lets Black's passed pawn advance with tempo. Promoting to a knight on g1 gives check and keeps the attack going.");
add("englund-queen-mate",["englund"],"RpEe1WrQ/T7SrceDv","Ферзь на c1 в гамбите Энглунда","The c1 queen mate in the Englund",
  "d4 e5 dxe5 Nc6 Nf3 Qe7 Bf4 Qb4+ Bd2 Qxb2 Bc3 Bb4 Qd2 Bxc3 Qxc3 Qc1#","Bc3",
  "Слон на c3 попадает под связку после ...Bb4. Размен на c3 освобождает ферзю путь на c1 с матом по первой горизонтали.",
  "The bishop on c3 becomes pinned after ...Bb4. Exchanges on c3 clear the queen's route to a back-rank mate on c1.");
add("budapest-kieninger",["budapest"],"7f5JGoVJ/lG2T9beY","Ловушка Кинингера","Kieninger trap",
  "d4 Nf6 c4 e5 dxe5 Ng4 Bf4 Nc6 Nf3 Bb4+ Nbd2 Qe7 a3 Ngxe5 axb4 Nd3#","axb4",
  "Слон b4 служит приманкой. Взятие не отвечает на угрозу ...Nd3#: пешка e2 связана ферзём e7, а свои фигуры закрывают королю выход.",
  "The b4 bishop is bait. Capturing it ignores ...Nd3#: the e2 pawn is pinned by the e7 queen and White's own pieces block the king's escape.");
add("stafford-discovery",["stafford","petrov"],"RpEe1WrQ/7hWDxkLe","Открытая линия на ферзя в Стаффорде","Opening the queen's file in the Stafford",
  "e4 e5 Nf3 Nf6 Nxe5 Nc6 Nxc6 dxc6 e5 Ne4 d3 Bc5 dxe4 Bxf2+ Kxf2 Qxd1","dxe4",
  "После dxe4 белая пешка покидает вертикаль d. Шах ...Bxf2+ отвлекает короля, и ферзь забирает незащищённого ферзя на d1.",
  "After dxe4, White's pawn leaves the d-file. The check ...Bxf2+ draws the king away and allows ...Qxd1.");
add("morra-siberian",["smith-morra","sicilian"],"7f5JGoVJ/4UiQ123S","Сибирская ловушка","Siberian trap",
  "e4 c5 d4 cxd4 c3 dxc3 Nxc3 Nc6 Nf3 e6 Bc4 Qc7 O-O Nf6 Qe2 Ng4 h3 Nd4 Nxd4 Qh2#","Nxd4",
  "Конь на d4 отвлекает защитника h2. После Nxd4 ферзь с c7 проходит на h2, где его поддерживает конь g4.",
  "The knight on d4 distracts the defender of h2. After Nxd4, the queen reaches h2 from c7, supported by the g4 knight.");
add("evans-f2-battery",["evans","italian"],"eIdEEVcs/V2AUD4BJ","Батарея против f2 в гамбите Эванса","The f2 battery in the Evans Gambit",
  "e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3 Bc5 d4 exd4 cxd4 Bb6 d5 Qf6 e5 Nxe5 Nxe5 Qxf2#",["Nxe5",2],
  "Белые забирают коня e5 вместо защиты от мата на f2. Ферзь на f6 и слон b6 образуют батарею против короля в центре.",
  "White takes the e5 knight instead of defending against mate on f2. The queen on f6 and bishop on b6 form a battery against the uncastled king.");
add("danish-king-fork",["danish","center-game"],"cfHwTB2P/3QPsUsPe","Отвлечение короля в датском гамбите","Drawing out the king in the Danish Gambit",
  "e4 e5 d4 exd4 c3 dxc3 Bc4 cxb2 Bxb2 d6 e5 dxe5 Bxf7+ Ke7 Ba3+ Kxf7 Qxd8","dxe5",
  "Взятие e5 открывает вертикаль d. Слон f7 отвлекает короля, а второй слон с a3 не даёт ему закрыть дорогу к ферзю d8.",
  "Taking e5 opens the d-file. The bishop on f7 draws out the king, while the other bishop's check from a3 clears the way to Black's queen on d8.");
add("blackmar-halosar",["blackmar-diemer"],"eIdEEVcs/Emg4sVvc","Ловушка Халозара","Halosar trap",
  "d4 d5 e4 dxe4 Nc3 Nf6 f3 exf3 Qxf3 Qxd4 Be3 Qb4 O-O-O Bg4 Nb5 Bxf3 Nxc7#","Bxf3",
  "Погоня за ферзём отвлекает чёрных от поля c7. Конь ставит мат, пока ферзь b4 и собственные фигуры мешают королю.",
  "Chasing White's queen distracts Black from c7. The knight delivers mate while Black's queen and pieces obstruct the king.");
add("benko-diagonal",["benko","benoni"],"7f5JGoVJ/hEIQuQmW","Шах с a5 в волжском гамбите","The a5 check in the Benko Gambit",
  "d4 c5 d5 Nf6 c4 b5 b3 bxc4 bxc4 g6 Bb2 Bg7 Nc3 d6 Ne4 Nxe4 Bxg7 Qa5+ Bc3 Qxc3+ Qd2 Qxd2#","Bxg7",
  "Взятие слона на g7 открывает диагональ a5–e1. Ферзь входит с шахом и забирает защитников короля по очереди.",
  "Capturing the g7 bishop opens the a5-e1 diagonal. Black's queen enters with check and removes the king's defenders in sequence.");
add("halloween-king-walk",["halloween","four-knights"],"RpEe1WrQ/eESqLVH9","Выход короля в гамбите Хэллоуин","A king walk in the Halloween Gambit",
  "e4 e5 Nf3 Nc6 Nc3 Nf6 Nxe5 Nxe5 d4 Ng6 e5 Ng8 h4 h5 Bc4 Bb4 Bg5 Be7 Qf3 f6 Qd5 d6 Qf7+ Kd7 e6+ Kc6 d5+ Kc5 Be3+ Kxc4 Qxg6 f5 Qxf5 Kb4 Qf4+ Ka5 Qa4#","f6",
  "Ход ...f6 ослабляет диагональ к королю. Ферзь попадает на f7, а пешки e и d с темпом гонят короля под фигуры.",
  "The move ...f6 weakens the diagonal towards the king. White's queen reaches f7, then the e- and d-pawns drive the king forward with tempo.");
add("wing-queen-check",["sicilian-wing","sicilian"],"eIdEEVcs/cCKWvkZ2","Вилка ферзя во фланговом гамбите","Queen fork in the Wing Gambit",
  "e4 c5 b4 cxb4 a3 d5 exd5 Qxd5 axb4 Qe5+","axb4",
  "После axb4 открыта диагональ e5–a1. Шах ...Qe5+ одновременно нападает на ладью a1: немедленный возврат пешки требует расчёта.",
  "After axb4 the e5-a1 diagonal is open. The check ...Qe5+ also attacks the a1 rook, so immediately recovering the pawn is dangerous.");
add("kings-gambit-h-file",["kings-gambit"],"7f5JGoVJ/i0TqBfcg","Ферзевый шах в королевском гамбите","A queen check in the King's Gambit",
  "e4 e5 f4 Bc5 fxe5 Qh4+ g3 Qxe4+ Qe2 Qxh1","fxe5",
  "Взятие e5 оставляет диагональ h4–e1 без защиты. Два шаха позволяют ферзю сменить диагональ и забрать ладью h1.",
  "Taking e5 leaves the h4-e1 diagonal exposed. Two checks let Black's queen switch diagonals and take the h1 rook.");
add("scotch-double-attack",["scotch-gambit","scotch"],"7f5JGoVJ/CIAKf2BH","Двойной удар в шотландском гамбите","Double attack in the Scotch Gambit",
  "e4 e5 Nf3 Nc6 d4 exd4 Bc4 Bc5 c3 dxc3 Bxf7+ Kxf7 Qd5+ Ke8 Qh5+ g6 Qxc5 d6 Qxc3 Nf6 Bg5 Kf7","dxc3",
  "Жадное ...dxc3 разрешает шах на f7. Ферзь с шахами доходит до h5 и забирает слона c5, после чего возвращает пешку c3.",
  "The greedy ...dxc3 allows a check on f7. White's queen reaches h5 with checks, takes the c5 bishop and then recovers the c3 pawn.");
add("vienna-queen-offer",["vienna-gambit","vienna"],"vsfuTXYO/UDoLakow","Ферзь под боем в венском гамбите","A queen offer in the Vienna Gambit",
  "e4 e5 Nc3 Nf6 f4 exf4 e5 Qe7 Qe2 Ng8 Nf3 d6 Nd5 Qd8 exd6+ Be6 Nxc7+ Kd7 Ne5+ Kc8 Nxe6 fxe6 Qc4+ Nc6 Qxc6+ bxc6 Ba6+ Kb8 Nxc6#","Qd8",
  "Конь с d5 прыгает на c7 с шахом. Затем белые используют открытые линии и жертву ферзя на c6 для матовой сети.",
  "The d5 knight jumps to c7 with check. White then uses the open lines and a queen offer on c6 to build a mating net.");
add("latvian-rook-bait",["latvian"],"cKGtOoBm/AViY9gV9","Ладья-приманка в латышском гамбите","Rook bait in the Latvian Gambit",
  "e4 e5 Nf3 f5 Bc4 fxe4 Nxe5 Nf6 Nf7 Qe7 Nxh8 d5 Bb3 Bg4 f3 exf3+ Kf2 Ne4+ Kf1 Qh4 g3 Qh3+ Ke1 f2#","f3",
  "После выигрыша ладьи ход f3 ослабляет короля. Пешка e4 вскрывает вертикаль f и доходит до f2 при поддержке ферзя и коня.",
  "After winning a rook, f3 weakens White's king. The e4 pawn opens the f-file and reaches f2, supported by queen and knight.");
add("elephant-d-file",["elephant"],"Biovb2ms/h50AzTb2","Ладейный мат в слоновом гамбите","Rook mate in the Elephant Gambit",
  "e4 e5 Nf3 d5 Nxe5 Bd6 d4 dxe4 Bc4 Bxe5 dxe5 Qxd1+ Kxd1 Nc6 Bf4 Bg4+ Ke1 O-O-O Nc3 Nd4 Rc1 Bh5 Nxe4 Nxc2+ Rxc2 Rd1#",["Nxe4",1],
  "После размена ферзей белый король остаётся на открытой вертикали d. Жертва коня на c2 отвлекает ладью и освобождает d1 для мата.",
  "After the queens come off, White's king remains exposed on the d-file. A knight offer on c2 distracts the rook and clears d1 for mate.");
add("portuguese-fork",["portuguese","scandinavian"],"9mHPwBWr/AT2wZmzs","Промежуточный шах в португальском","Intermediate check in the Portuguese",
  "e4 d5 exd5 Nf6 d4 Bg4 f3 Bf5 g4 Bg6 c4 e6 dxe6 Nc6 exf7+ Kxf7 Ne2 Nb4 Nbc3 Bc2 Qd2 Nd3+ Qxd3 Bxd3","Qd2",
  "Слон на c2 нападает на ферзя. Отход Qd2 допускает ...Nd3+ с темпом, после чего слон забирает ферзя на d3.",
  "The bishop on c2 attacks the queen. Qd2 allows the intermediate check ...Nd3+, after which the bishop takes the queen on d3.");
add("french-milner-barry",["french"],"RpEe1WrQ/sctrSUum","Ферзь на d4 во французской","The d4 queen in the French",
  "e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6 Bd3 cxd4 cxd4 Nxd4 Nxd4 Qxd4 Bb5+ Bd7 Bxd7+ Kxd7 Qxd4","Qxd4",
  "Пешка на d4 отравлена: шах Bb5+ открывает нападение на ферзя d4. Размен слонов идёт с шахом и не оставляет времени на отход ферзя.",
  "The d4 pawn is poisoned: Bb5+ opens an attack on the queen. Exchanging bishops with check leaves Black no time to save the queen.");
add("caro-smothered",["caro-kann"],"7f5JGoVJ/tRSovpGT","Спёртый мат в Каро-Канн","Smothered mate in the Caro-Kann",
  "e4 c6 Nc3 d5 Qe2 dxe4 Nxe4 Nd7 Nd6#","Nd7",
  "Ферзь e2 связывает пешку e7 по вертикали. После ...Nd7 конь попадает на d6, а собственные фигуры закрывают королю выход.",
  "The queen on e2 pins the e7 pawn along the file. After ...Nd7, Nd6 is mate because Black's pieces block the king's escape squares.");
add("scandinavian-legal",["scandinavian"],"7f5JGoVJ/eM5dx8N7","Ложная связка в скандинавской","A false pin in the Scandinavian",
  "e4 d5 exd5 Qxd5 Nc3 Qd8 Bc4 Nf6 Nf3 Bg4 Ne5 Bxd1 Bxf7#","Bxd1",
  "Ферзь d1 кажется бесплатным, но слон c4 и конь e5 уже закрыли матовую сеть вокруг f7.",
  "The queen on d1 appears free, but White's c4 bishop and e5 knight have already built a mating net around f7.");
add("petrov-copycat",["petrov"],"RpEe1WrQ/0yzFjUp5","Зеркальная ошибка в русской партии","The copycat mistake in the Petrov",
  "e4 e5 Nf3 Nf6 Nxe5 Nxe4 Qe2 Nf6 Nc6+ Be7 Nxd8","Nxe4",
  "Преждевременное ...Nxe4 допускает связку по вертикали e. Прыжок Nc6+ открывает шах ферзя и одновременно нападает на ферзя d8.",
  "The premature ...Nxe4 allows a pin on the e-file. Nc6+ uncovers a queen check and simultaneously attacks Black's queen on d8.");
add("ponziani-passed-pawn",["ponziani"],"7f5JGoVJ/bbmvljVE","Проходная пешка в Понциани","The passed pawn in the Ponziani",
  "e4 e5 Nf3 Nc6 c3 Nf6 d4 Nxe4 d5 Ne7 Nxe5 d6 Bb5+ c6 dxc6 dxe5 cxb7+ Bd7 Bxd7+ Qxd7 bxa8=Q+ Qd8 Qaxd8#","Ne7",
  "Отход ...Ne7 мешает развитию и допускает продвижение пешки d. Взятия на c6 и b7 идут с темпом и заканчиваются превращением на a8.",
  "The retreat ...Ne7 obstructs development and allows the d-pawn to advance. Captures on c6 and b7 gain tempi and end in promotion on a8.");
add("pirc-queen-fork",["pirc","modern"],"RpEe1WrQ/yk74gXly","Вилка на ферзя в защите Пирца","A queen fork in the Pirc",
  "e4 d6 Nc3 Nf6 Nf3 g6 Bc4 Bg7 O-O O-O d3 Nbd7 Be3 Re8 Bxf7+ Kxf7 Ng5+ Kg8 Ne6 c6 Nxd8","Re8",
  "Уход ладьи с f8 разрешает отвлечение короля Bxf7+. Конь входит на e6 с нападением на ферзя d8.",
  "Moving the rook from f8 allows Bxf7+ to draw out the king. White's knight then reaches e6 with an attack on the d8 queen.");
add("slav-queen-cage",["slav"],"RpEe1WrQ/zTPyGSlZ","Запертый ферзь в славянской","A trapped queen in the Slav",
  "d4 d5 c4 c6 e3 Qa5+ Bd2 Qb6 c5 Qxb2 Bc3","Qxb2",
  "Пешка b2 служит приманкой. После Bc3 ферзь лишается безопасных полей: выходы закрыты белыми пешками и фигурами.",
  "The b2 pawn is bait. After Bc3 the queen has no safe escape, as White's pawns and pieces cover its routes out.");
add("reti-queen-fork",["reti","english"],"7f5JGoVJ/u5kK5qVZ","Вилка ферзя в дебюте Рети","Queen fork in the Réti",
  "Nf3 d5 c4 Nf6 g3 Bf5 cxd5 Nxd5 e4 Bxe4 Qa4+ Nd7 Qxe4","Bxe4",
  "Взятие пешки e4 ставит слона на линию ферзевой вилки. Шах Qa4+ выигрывает время для Qxe4.",
  "Taking the e4 pawn places the bishop on a queen-fork line. Qa4+ gains the tempo needed for Qxe4.");
add("dutch-bishop-mate",["dutch"],"RpEe1WrQ/s6vgEUaB","Мат слоном в голландской","Bishop mate in the Dutch",
  "d4 f5 e4 fxe4 Qh5+ g6 Be2 gxh5 Bxh5#","gxh5",
  "Жертва ферзя отвлекает пешку g6. Слон входит на h5 с матом по ослабленной диагонали h5–e8.",
  "The queen offer distracts the g6 pawn. White's bishop reaches h5 with mate along the weakened h5-e8 diagonal.");
add("sicilian-d6-mate",["sicilian"],"7f5JGoVJ/kNMInH4J","Спёртый мат на d6 в сицилианской","Smothered mate on d6 in the Sicilian",
  "e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5 Ndb5 d6 Nd5 Nxd5 exd5 Ne7 c3 a6 Qa4 Bd7 Nxd6#","Bd7",
  "Ход ...Bd7 закрывает королю поле d7. Конь b5 приходит на d6 с матом: фигуры на d8, e7 и f8 мешают чёрному королю уйти.",
  "The move ...Bd7 blocks the king's escape to d7. The b5 knight reaches d6 with mate, as the pieces on d8, e7 and f8 obstruct Black's king.");
add("from-kingside",["bird"],"7f5JGoVJ/w8ePWFA3","Атака в гамбите Фрома","Kingside attack in From's Gambit",
  "f4 e5 fxe5 d6 exd6 Bxd6 Nf3 g5 e4 g4 e5 gxf3 exd6 Qh4+ g3 Qe4+ Kf2 Qd4+ Ke1 f2+ Ke2 Bg4#","e4",
  "Продвижение e4 оставляет коня f3 под пешечным ударом. После ...g4 вскрываются линии к королю, который уже ослаблен ходом f4.",
  "The push e4 leaves the f3 knight exposed to a pawn attack. After ...g4, lines open towards a king already weakened by f4.");
add("alekhine-f7-check",["alekhine"],"eIdEEVcs/lPz4rQR5","Жадное взятие e4 в защите Алехина","The greedy e4 capture in the Alekhine",
  "e4 Nf6 Nc3 d6 Bc4 Nxe4 Bxf7+ Kxf7 Nxe4 e5 Qf3+ Kg8 Ng5 Qf6 Qb3+","Nxe4",
  "Взятие e4 разрешает шах Bxf7+ и возврат фигуры на e4. Белый ферзь затем входит с шахами, пока чёрный король остаётся без рокировки.",
  "Taking e4 allows Bxf7+ and the recovery of the knight on e4. White's queen then enters with checks while Black's king can no longer castle.");
add("fried-liver-rook-bait",["fried-liver","two-knights","italian"],"RpEe1WrQ/MxCP8Quy","Ладья-приманка в Фегателло","Rook bait in the Fried Liver",
  "e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5 Nxf7 Kxf7 Qf3+ Ke6 Nc3 Nb4 O-O Nxc2 Bxd5+ Kd6 Bb3 Nxa1 Qd5+ Ke7 Qxe5+ Kd7 Qe6#","Nxc2",
  "Чёрный конь уходит за ладьёй a1, оставляя короля в центре. Слон и ферзь создают матовую сеть с темпом на каждом ходе.",
  "Black's knight goes after the a1 rook, leaving the king in the centre. White's bishop and queen create a mating net with repeated checks.");
add("traxler-rook-bait",["traxler","two-knights","italian"],"LDCZvBvp/9rebQNSE","Ладья-приманка в Тракслере","Rook bait in the Traxler",
  "e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 Bc5 Nxf7 Bxf2+ Kxf2 Nxe4+ Ke3 Qh4 Nxh8 Qf4+ Ke2 Qf2+ Kd3 Nb4+ Kxe4 Qf4#","Nxh8",
  "Взятие ладьи игнорирует шахи против открытого короля. Ферзь и кони гонят его в центр и завершают атаку на f4.",
  "Taking the rook ignores checks against an exposed king. Black's queen and knights drive it into the centre and finish the attack on f4.");

const pieceRu = {p:"пешка",n:"конь",b:"слон",r:"ладья",q:"ферзь",k:"король"};
const capturedRu = {p:"пешку",n:"коня",b:"слона",r:"ладью",q:"ферзя",k:"короля"};
const pieceEn = {p:"pawn",n:"knight",b:"bishop",r:"rook",q:"queen",k:"king"};
const setup = {
  e4:["Пешка e4 занимает центр и открывает путь слону f1 и ферзю.","The e4 pawn claims central space and opens lines for the f1 bishop and queen."],
  e5:["Пешка e5 занимает центр и открывает диагональ слону f8.","The e5 pawn claims central space and opens the f8 bishop's diagonal."],
  d4:["Пешка d4 занимает центр и открывает диагональ слону c1.","The d4 pawn claims the centre and opens the c1 bishop's diagonal."],
  d5:["Пешка d5 борется за центральные поля e4 и c4.","The d5 pawn contests the central squares e4 and c4."],
  Nf3:["Конь f3 контролирует e5 и d4 и приближает рокировку.","The f3 knight controls e5 and d4 and prepares castling."],
  Nf6:["Конь f6 контролирует e4 и d5 и приближает рокировку.","The f6 knight controls e4 and d5 and prepares castling."],
  Nc3:["Конь c3 поддерживает центр и контролирует d5 и e4.","The c3 knight supports the centre and controls d5 and e4."],
  Nc6:["Конь c6 поддерживает центр и контролирует d4 и e5.","The c6 knight supports the centre and controls d4 and e5."],
  Bc4:["Слон c4 нацелен на поле f7 у чёрного короля.","The bishop on c4 points at f7 beside Black's king."],
  Bc5:["Слон c5 нацелен на поле f2 у белого короля.","The bishop on c5 points at f2 beside White's king."],
  c4:["Пешка c4 нападает на d5 и создаёт пространство на ферзевом фланге.","The c4 pawn controls d5 and gains queenside space."],
  c5:["Пешка c5 нападает на d4 и оспаривает белый центр.","The c5 pawn controls d4 and challenges White's centre."],
  c3:["Пешка c3 поддерживает продвижение d4, но занимает поле коня b1.","The c3 pawn supports d4 but occupies the b1 knight's natural square."],
  f4:["Пешка f4 нападает на e5 и открывает диагональ к белому королю.","The f4 pawn attacks e5 and opens a diagonal towards White's king."],
  f5:["Пешка f5 нападает на e4 и открывает диагональ к чёрному королю.","The f5 pawn attacks e4 and opens a diagonal towards Black's king."],
  "O-O":["Короткая рокировка уводит короля на фланг и вводит ладью в игру.","Kingside castling moves the king to the flank and brings the rook into play."],
  "O-O-O":["Длинная рокировка ставит ладью на вертикаль d.","Queenside castling places the rook on the d-file."]
};
function parse(line) {
  const parsed = Pgn.parse(line);
  if (parsed.errors.length || !parsed.games[0] || !parsed.games[0].ok) throw new Error("Illegal line: " + line + " / " + parsed.errors.join("; "));
  return parsed.games[0];
}
function notesFor(moves) {
  const notes = {ru:[],en:[]};
  moves.forEach(function (move, i) {
    const state = Chess.fromFen(move.fenBefore), from = "abcdefgh".indexOf(move.uci[0]) + (Number(move.uci[1])-1)*8;
    const to = "abcdefgh".indexOf(move.uci[2]) + (Number(move.uci[3])-1)*8;
    const piece = state.board[from].toLowerCase(), victim = state.board[to].toLowerCase();
    const sideRu = move.color === "w" ? "Белые" : "Чёрные", sideEn = move.color === "w" ? "White" : "Black";
    let ru, en;
    if (/#/.test(move.san)) {
      ru = move.san + ": мат. Король под шахом, и легального ответа нет.";
      en = move.san + ": checkmate. The king is in check with no legal reply.";
    } else if (move.uci.length === 5) {
      ru = move.san + ": пешка превращается; выбранная фигура меняет характер угроз.";
      en = move.san + ": the pawn promotes; the chosen piece changes the threats.";
    } else if (/x/.test(move.san)) {
      ru = sideRu + ": " + pieceRu[piece] + " берёт " + (victim === "." ? "пешку на проходе" : capturedRu[victim]) + " на " + move.uci.slice(2,4) + (/\+/.test(move.san) ? " с шахом: соперник должен сначала защитить короля." : ".");
      en = sideEn + "'s " + pieceEn[piece] + " captures " + (victim === "." ? "en passant" : "the " + pieceEn[victim]) + " on " + move.uci.slice(2,4) + (/\+/.test(move.san) ? " with check, forcing a reply to the king threat." : ".");
    } else if (setup[move.san] && (i < 10 || /^O-O/.test(move.san))) {
      ru = setup[move.san][0]; en = setup[move.san][1];
    } else {
      ru = sideRu + ": " + pieceRu[piece] + " идёт с " + move.uci.slice(0,2) + " на " + move.uci.slice(2,4) + (/\+/.test(move.san) ? " с шахом. Ответ должен устранить угрозу королю." : ".");
      en = sideEn + "'s " + pieceEn[piece] + " moves from " + move.uci.slice(0,2) + " to " + move.uci.slice(2,4) + (/\+/.test(move.san) ? " with check, requiring a response to the king threat." : ".");
    }
    const after = Chess.fromFen(move.fenAfter);
    const onlyMoved = after.board.map(function (p,square) {
      if (p === "." || square === to || (p === p.toUpperCase()) !== (move.color === "w")) return p;
      return move.color === "w" ? p.toLowerCase() : p.toUpperCase();
    });
    const targets = [];
    after.board.forEach(function (p,square) {
      if (p === "." || p.toLowerCase() === "p" || (p === p.toUpperCase()) === (move.color === "w")) return;
      if (Chess.attacked(onlyMoved,square,move.color)) targets.push({ru:pieceRu[p.toLowerCase()] + " " + Chess.sqName(square),en:pieceEn[p.toLowerCase()] + " on " + Chess.sqName(square)});
    });
    if (!/#/.test(move.san) && targets.length) {
      ru += (targets.length >= 2 ? " Двойной удар: " : " Под ударом: ") + targets.map(function (t) { return t.ru; }).join(", ") + ".";
      en += (targets.length >= 2 ? " Fork targets: " : " Attacks: ") + targets.map(function (t) { return t.en; }).join(", ") + ".";
    }
    notes.ru.push(ru); notes.en.push(en);
  });
  return notes;
}
function asPgn(moves) {
  return moves.map(function (m,i) { return (i % 2 === 0 ? (Math.floor(i/2)+1)+". " : "") + m.san; }).join(" ") + " *";
}
async function build() {
  if (!process.env.STOCKFISH) throw new Error("Set STOCKFISH to the local engine executable");
  const client = createClient(process.env.STOCKFISH), traps = [];
  await client.init();
  try {
    for (const entry of entries) {
      const game = parse(entry.san + " *"), token = Array.isArray(entry.bad) ? entry.bad[0] : entry.bad;
      const occurrences = game.moves.map(function (m,i) { return m.san === token ? i : -1; }).filter(function (i) { return i >= 0; });
      const pivot = occurrences[Array.isArray(entry.bad) ? entry.bad[1]-1 : 0];
      if (pivot === undefined) throw new Error("No pivot for " + entry.id);
      const before = game.moves[pivot].fenBefore;
      const result = Engine.normalize(await client.search({fen:before,multipv:1,depth:18,movetime:700}));
      if (result.bestmove === game.moves[pivot].uci) throw new Error("Chosen trap error is the engine best move: " + entry.id + " " + token);
      let state = Chess.fromFen(before);
      const alternative = [];
      for (const uci of result.lines[0].pv.slice(0,6)) {
        const move = Chess.legalMoves(state).find(function (m) { return Chess.uci(m) === uci; });
        if (!move) break;
        const san = Pgn.sanOf(state,uci), after = Chess.apply(state,move);
        alternative.push({san,uci,color:state.turn,fenBefore:Chess.toFen(state),fenAfter:Chess.toFen(after)});
        state = after;
      }
      const avoidMoves = game.moves.slice(0,pivot).concat(alternative);
      const notes = notesFor(game.moves), avoidNotes = notesFor(avoidMoves);
      notes.ru[pivot] = token + ": здесь возникает ловушка. " + entry.idea.ru;
      notes.en[pivot] = token + ": this allows the trap. " + entry.idea.en;
      const firstTactic = Math.min(pivot+1,game.moves.length-1);
      notes.ru[firstTactic] = game.moves[firstTactic].san + ": конкретное продолжение тактики. " + entry.idea.ru;
      notes.en[firstTactic] = game.moves[firstTactic].san + ": the tactical continuation. " + entry.idea.en;
      avoidNotes.ru[pivot] = alternative[0].san + ": проверенный движком способ уклониться от показанной ловушки вместо " + token + ". Это один вариант защиты, а не единственный обязательный ход.";
      avoidNotes.en[pivot] = alternative[0].san + ": an engine-checked way to avoid the displayed trap instead of " + token + ". This is one defensive line, not a claim that only one move works.";
      const trap = {id:entry.id,familyIds:entry.familyIds,name:entry.name,idea:entry.idea,line:asPgn(game.moves),notes,
        avoidance:{line:asPgn(avoidMoves),notes:avoidNotes},source:entry.source};
      parse(trap.line); parse(trap.avoidance.line);
      traps.push(trap);
      console.log(entry.id + ": " + token + " -> " + alternative[0].san + " (depth " + result.lines[0].depth + ")");
    }
  } finally { client.quit(); }
  fs.writeFileSync(path.join(__dirname,"../assets/web/opening-traps.json"),JSON.stringify({v:1,traps},null,2)+"\n","utf8");
}
if (require.main === module) build().catch(function (error) { console.error(error); process.exitCode = 1; });
module.exports = {entries,notesFor};

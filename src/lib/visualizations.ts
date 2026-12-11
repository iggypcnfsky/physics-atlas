export type VisualizationScene =
  | "linear-motion"
  | "free-fall"
  | "projectile"
  | "circular-orbit"
  | "force-block"
  | "spring-oscillator"
  | "collision-momentum"
  | "rotating-wheel"
  | "hydrostatic-tank"
  | "hydraulic-press"
  | "pipe-flow"
  | "aerodynamic-drag"
  | "ideal-gas-piston"
  | "heat-transfer"
  | "pendulum"
  | "traveling-wave"
  | "snell-refraction"
  | "thin-lens"
  | "coulomb-charges"
  | "electric-circuit"
  | "capacitor-plates"
  | "magnetic-force";

export interface FormulaVisualizationSpec {
  scene: VisualizationScene;
  realWorld: string;
}

export const FORMULA_VISUALIZATIONS: Record<string, FormulaVisualizationSpec> = {
  // Kinematyka
  "kin-uniform": {
    scene: "linear-motion",
    realWorld: "Statek na spokojnej wodzie lub pociąg na prostej trasie przy stałym tempie.",
  },
  "kin-accel-vel": {
    scene: "linear-motion",
    realWorld: "Rozpędzanie samochodu na pasie startowym lub hamowanie awaryjne.",
  },
  "kin-accel-dist": {
    scene: "linear-motion",
    realWorld: "Droga startowa samolotu na lotniskowcu i droga hamowania przed skrzyżowaniem.",
  },
  "kin-no-time": {
    scene: "linear-motion",
    realWorld: "Obliczanie drogi hamowania auta bez mierzenia czasu ze śladów opon.",
  },
  "kin-free-fall": {
    scene: "free-fall",
    realWorld: "Zrzut zasobnika ratunkowego lub szacowanie głębokości szybu po czasie spadku.",
  },
  "kin-proj-range": {
    scene: "projectile",
    realWorld: "Strumień wody z działka gaśniczego, rzut oszczepem i balistyka bez oporu.",
  },
  "kin-proj-height": {
    scene: "projectile",
    realWorld: "Fontanna miejska i wyznaczanie pułapu lotu rakiety wodnej.",
  },
  "kin-circ-vel": {
    scene: "circular-orbit",
    realWorld: "Prędkość końcówki łopaty turbiny wiatrowej lub punktu na obwodzie koła zębatego.",
  },
  "kin-centripetal-acc": {
    scene: "circular-orbit",
    realWorld: "Przeciążenia działające na pilota w zakręcie i pasażerów na karuzeli.",
  },
  "kin-period-omega": {
    scene: "circular-orbit",
    realWorld: "Przeliczanie obrotów wału silnika (RPM) na cykl czasowy jednego obrotu.",
  },

  // Dynamika i grawitacja
  "dyn-newton2": {
    scene: "force-block",
    realWorld: "Dobór ciągu silników rakiety lub siły hamulców do masy pojazdu.",
  },
  "dyn-weight": {
    scene: "free-fall",
    realWorld: "Obciążenie statyczne lin dźwigu, mostów i nóg platformy wiertniczej.",
  },
  "dyn-friction": {
    scene: "force-block",
    realWorld: "Przyczepność opon na mokrym asfalcie i zsuwanie ładunku na pokładzie.",
  },
  "dyn-hooke": {
    scene: "spring-oscillator",
    realWorld: "Amortyzatory zawieszenia, wagi sprężynowe i belka pomiarowa w czujnikach siły.",
  },
  "dyn-centripetal-force": {
    scene: "circular-orbit",
    realWorld: "Tarcie boczne utrzymujące auto w łuku drogi oraz naciąg liny w wirówce.",
  },
  "dyn-gravity": {
    scene: "circular-orbit",
    realWorld: "Przyciąganie między Ziemią a Księżycem wywołujące pływy morskie.",
  },
  "dyn-grav-field": {
    scene: "circular-orbit",
    realWorld: "Spadek przyspieszenia grawitacyjnego na orbicie satelitów GPS.",
  },
  "dyn-orbital-vel": {
    scene: "circular-orbit",
    realWorld: "Prędkość potrzebna stacji ISS do utrzymania stabilnej orbity kołowej.",
  },
  "dyn-momentum": {
    scene: "collision-momentum",
    realWorld: "Analiza zderzeń wagonów kolejowych i odrzut broni palnej.",
  },
  "dyn-impulse": {
    scene: "collision-momentum",
    realWorld: "Poduszka powietrzna i strefa zgniotu wydłużają czas zderzenia, zmniejszając siłę.",
  },

  // Praca, energia i moc
  "eng-work": {
    scene: "force-block",
    realWorld: "Ciągnięcie skrzyni lub kadłuba holownikiem pod kątem do toru ruchu.",
  },
  "eng-kinetic": {
    scene: "collision-momentum",
    realWorld: "Energia zderzenia pojazdu — rośnie z kwadratem prędkości, stąd limity w mieście.",
  },
  "eng-potential-grav": {
    scene: "free-fall",
    realWorld: "Elektrownie szczytowo-pompowe magazynujące energię wody w górnym zbiorniku.",
  },
  "eng-potential-elastic": {
    scene: "spring-oscillator",
    realWorld: "Naciągnięta cięciwa łuku, odbojnik zderzakowy i zegarek mechaniczny.",
  },
  "eng-power-work": {
    scene: "force-block",
    realWorld: "Dobór mocy wyciągarki portowej podnoszącej ładunek w zadanym czasie.",
  },
  "eng-power-vel": {
    scene: "aerodynamic-drag",
    realWorld: "Moc silnika potrzebna jachtowi lub rowerzyście przy stałej prędkości rejsowej.",
  },
  "eng-efficiency": {
    scene: "heat-transfer",
    realWorld: "Ile energii z paliwa realnie trafia na śrubę napędową zamiast w ciepło.",
  },
  "eng-kinetic-momentum": {
    scene: "collision-momentum",
    realWorld: "Rozdział energii po zderzeniach i odrzucie w fizyce cząstek oraz balistyce.",
  },

  // Bryła sztywna
  "rig-torque": {
    scene: "rotating-wheel",
    realWorld: "Odkręcanie zapieczonej śruby długim kluczem — liczy się ramię prostopadłe.",
  },
  "rig-newton2-rot": {
    scene: "rotating-wheel",
    realWorld: "Rozpędzanie wirnika turbiny lub ciężkiego koła zamachowego przez wał.",
  },
  "rig-kinetic-rot": {
    scene: "rotating-wheel",
    realWorld: "Magazyn energii w rozpędzonym kole zamachowym (KERS w bolidach i autobusach).",
  },
  "rig-ang-momentum": {
    scene: "rotating-wheel",
    realWorld: "Łyżwiarz przyspieszający piruet przez ściągnięcie ramion i żyroskop stabilizujący.",
  },
  "rig-steiner": {
    scene: "rotating-wheel",
    realWorld: "Obliczanie bezwładności skrzydła drzwi lub ramienia robota względem zawiasu.",
  },
  "rig-inertia-disk": {
    scene: "rotating-wheel",
    realWorld: "Tarcza hamulcowa, bęben kablowy i walec drogowy przy toczeniu.",
  },
  "rig-inertia-sphere": {
    scene: "rotating-wheel",
    realWorld: "Tocząca się kula do kręgli i łożyska kulkowe w piastach maszyn.",
  },
  "rig-rot-work": {
    scene: "rotating-wheel",
    realWorld: "Praca klucza dynamometrycznego przy dokręcaniu śruby o zadany kąt.",
  },
  "rig-rot-power": {
    scene: "rotating-wheel",
    realWorld: "Moc oddawana przez wał silnika okrętowego lub wrzeciono tokarki na hamowni.",
  },

  // Mechanika płynów
  "flu-density": {
    scene: "hydrostatic-tank",
    realWorld: "Różnica wyporności między wodą słodką a słoną oraz dobór balastu jachtu.",
  },
  "flu-pressure": {
    scene: "hydraulic-press",
    realWorld: "Dlaczego szerokie narty nie zapadają się w śniegu, a igła przebija materiał.",
  },
  "flu-hydrostatic": {
    scene: "hydrostatic-tank",
    realWorld: "Projektowanie grubości iluminatorów batyskafu i zapór wodnych na dnie.",
  },
  "flu-pascal": {
    scene: "hydraulic-press",
    realWorld: "Podnośnik warsztatowy, hamulce hydrauliczne i sterociągi okrętowe.",
  },
  "flu-buoyancy": {
    scene: "hydrostatic-tank",
    realWorld: "Wyznaczanie zanurzenia statku (linia Plimsolla) i wyporu kamizelki ratunkowej.",
  },
  "flu-continuity": {
    scene: "pipe-flow",
    realWorld: "Zaciśnięcie wylotu węża ogrodowego przyspiesza strumień wody w zwężeniu.",
  },
  "flu-dynamic-press": {
    scene: "pipe-flow",
    realWorld: "Rurka Pitota w samolocie i log hydrodynamiczny mierzący prędkość po ciśnieniu.",
  },
  "flu-bernoulli": {
    scene: "pipe-flow",
    realWorld: "Siła nośna na profilu skrzydła i żagla oraz spadek ciśnienia w zwężce Venturiego.",
  },
  "flu-reynolds": {
    scene: "pipe-flow",
    realWorld: "Przewidywanie czy przepływ wokół kadłuba lub w rurze jest gładki czy burzliwy.",
  },
  "flu-drag": {
    scene: "aerodynamic-drag",
    realWorld: "Opór powietrza auta i opór kadłuba — podwojenie prędkości to 4× większy opór.",
  },

  // Termodynamika
  "thm-ideal-gas": {
    scene: "ideal-gas-piston",
    realWorld: "Ciśnienie w oponie po nagrzaniu na autostradzie oraz butle nurkowe.",
  },
  "thm-specific-heat": {
    scene: "heat-transfer",
    realWorld: "Dlaczego woda w chłodnicy i oceanach nagrzewa się dużo wolniej niż metal.",
  },
  "thm-phase-heat": {
    scene: "heat-transfer",
    realWorld: "Chłodzenie napoju topniejącym lodem i odparowanie potu ze skóry.",
  },
  "thm-first-law": {
    scene: "ideal-gas-piston",
    realWorld: "Bilans energetyczny cylindra silnika spalinowego i pompki rowerowej.",
  },
  "thm-isobaric-work": {
    scene: "ideal-gas-piston",
    realWorld: "Unoszenie tłoka przez rozszerzającą się parę wodną pod stałym ciśnieniem.",
  },
  "thm-kinetic-temp": {
    scene: "ideal-gas-piston",
    realWorld: "Temperatura gazu jako bezpośrednia miara średniej energii ruchu jego cząsteczek.",
  },
  "thm-carnot": {
    scene: "heat-transfer",
    realWorld: "Górny teoretyczny limit sprawności każdej elektrowni cieplnej i silnika.",
  },
  "thm-entropy": {
    scene: "heat-transfer",
    realWorld: "Kierunek nieodwracalnego przepływu ciepła od gorącego obiektu do otoczenia.",
  },
  "thm-fourier": {
    scene: "heat-transfer",
    realWorld: "Dobór grubości izolacji styropianowej ściany i strat ciepła przez szybę.",
  },

  // Drgania, fale i optyka
  "wav-pendulum": {
    scene: "pendulum",
    realWorld: "Zegar wahadłowy oraz szacowanie naturalnego okresu bujania żurawia portowego.",
  },
  "wav-spring-period": {
    scene: "spring-oscillator",
    realWorld: "Częstotliwość drgań własnych zawieszenia samochodu i sejsmografów.",
  },
  "wav-speed": {
    scene: "traveling-wave",
    realWorld: "Projektowanie anten Wi-Fi o długości ułamka fali i strojenie piszczałek.",
  },
  "wav-omega-freq": {
    scene: "traveling-wave",
    realWorld: "Przejście z częstotliwości sieci 50 Hz lub nuty muzycznej na fazy drgań.",
  },
  "wav-shm-vmax": {
    scene: "pendulum",
    realWorld: "Największa prędkość tłoka lub struny przy przejściu przez środek drgań.",
  },
  "wav-sound-level": {
    scene: "traveling-wave",
    realWorld: "Pomiar hałasu silnika decybelomierzem — wzrost o +10 dB to 10× większe natężenie.",
  },
  "opt-snell": {
    scene: "snell-refraction",
    realWorld: "Pozorne załamanie wiosła w wodzie oraz prowadzenie światła w światłowodzie.",
  },
  "opt-lens": {
    scene: "thin-lens",
    realWorld: "Ogniskowanie obrazu w obiektywie aparatu, lupie i okularach korekcyjnych.",
  },
  "opt-magnification": {
    scene: "thin-lens",
    realWorld: "Skala powiększenia rzutnika lub obiektywu makro zależna od odległości.",
  },
  "opt-photon": {
    scene: "traveling-wave",
    realWorld: "Dlaczego światło UV wybija elektrony w ogniwach i opala, a podczerwień tylko grzeje.",
  },

  // Elektryczność i magnetyzm
  "em-coulomb": {
    scene: "coulomb-charges",
    realWorld: "Przyciąganie drobin kurzu do naelektryzowanego ekranu i filtry elektrostatyczne.",
  },
  "em-e-field": {
    scene: "coulomb-charges",
    realWorld: "Przyspieszanie cząstek naładowanych oraz ryzyko przebicia izolatora.",
  },
  "em-voltage-work": {
    scene: "capacitor-plates",
    realWorld: "Ile energii dostarcza bateria lub działo elektronowe przy danym napięciu.",
  },
  "em-ohm": {
    scene: "electric-circuit",
    realWorld: "Dobór rezystora ograniczającego prąd przez diodę LED lub grzałkę.",
  },
  "em-resistance-wire": {
    scene: "electric-circuit",
    realWorld: "Dobór przekroju grubego kabla rozruchowego, żeby nie nagrzewał się pod prądem.",
  },
  "em-power-ui": {
    scene: "electric-circuit",
    realWorld: "Dlaczego szybkie ładowarki podnoszą napięcie, by przesłać dużą moc cienkim kablem.",
  },
  "em-power-i2r": {
    scene: "electric-circuit",
    realWorld: "Straty w liniach wysokiego napięcia i działanie bezpiecznika topikowego.",
  },
  "em-capacitance": {
    scene: "capacitor-plates",
    realWorld: "Kondensatory filtrujące zasilanie oraz ekran dotykowy wykrywający zmianę pojemności.",
  },
  "em-cap-energy": {
    scene: "capacitor-plates",
    realWorld: "Błysk lampy aparatu i impulsowy zastrzyk energii w defibrylatorze.",
  },
  "em-lorentz": {
    scene: "magnetic-force",
    realWorld: "Odchylanie wiązki w spektrometrze mas i powstawanie zórz polarnych.",
  },
  "em-ampere": {
    scene: "magnetic-force",
    realWorld: "Zasada działania silnika elektrycznego, głośnika i szynowego napędu maglev.",
  },
  "em-flux": {
    scene: "magnetic-force",
    realWorld: "Ile linii pola magnetycznego przecina cewkę prądnicy przy obrocie wirnika.",
  },
};

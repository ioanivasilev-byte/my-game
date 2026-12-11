// Български / English. Играта е писана на български; когато е избран английски,
// текстовете на страницата се превеждат в движение (и новопоявилите се също).
// Текстът, рисуван в 3D сцената и в редактора на писти, остава на български.
const KEY = 'tpr-lang';

export function getLang() {
  const saved = localStorage.getItem(KEY);
  if (saved === 'bg' || saved === 'en') return saved;
  // по подразбиране български; английски само ако е избран (или е зададен с ?lang=en)
  return new URLSearchParams(location.search).get('lang') === 'en' ? 'en' : 'bg';
}

// смяна на езика – страницата се презарежда, за да е всичко на новия език
export function setLang(lang) {
  if (lang === getLang() && localStorage.getItem(KEY)) return;
  localStorage.setItem(KEY, lang);
  location.reload();
}

const EN = {
  // общи
  'Играч': 'Player', 'Свързване…': 'Connecting…', 'Запази': 'Save', 'Отказ': 'Cancel', 'Купи': 'Buy', 'ВКЛ': 'ON', 'ИЗКЛ': 'OFF',
  '⬅ Назад': '⬅ Back', '🏠 Начало': '🏠 Home', 'Играчи': 'Players', 'Име': 'Name', 'авто': 'auto',
  'Връзката прекъсна': 'Connection lost', 'Връзката със сървъра прекъсна': 'Lost connection to the server', 'Презареди страницата.': 'Reload the page.',
  'Опитваме да се свържем отново…': 'Trying to reconnect…', 'Презареди страницата или започни нова игра.': 'Reload the page or start a new game.',
  // телефон – вход
  'Твоето име': 'Your name', 'напр. Иван': 'e.g. Alex', 'Код на стаята': 'Room code', 'Карай 🏎️': 'Drive 🏎️', 'Само гледам · 🍿 Публика': 'Just watching · 🍿 Audience',
  'Въведи 4-буквения код от екрана.': 'Enter the 4-letter code from the screen.',
  'Главният екран се затвори': 'The main screen was closed', 'Сканирай новия QR код, за да влезеш отново.': 'Scan the new QR code to join again.',
  'Премахнат си от играта': 'You were removed from the game',
  // гараж и магазин
  'Моите коли': 'My cars', 'Нова кола': 'New car', 'Каросерия': 'Body', 'Цвят': 'Color', 'Гуми': 'Tires', 'Украса': 'Decoration', 'Следа': 'Trail', 'Клаксон': 'Horn',
  '🛒 Магазин': '🛒 Shop', '🔧 Обратно в гаража': '🔧 Back to garage', 'Готов! ✅': 'Ready! ✅', 'Готов си!': 'You are ready!',
  '🔒 Заключените неща се купуват с монети 🪙 от състезанията.': '🔒 Locked items are bought with 🪙 coins won in races.',
  'Скорост': 'Speed', 'Ускорение': 'Acceleration', 'Завиване': 'Handling', 'Тежест': 'Weight',
  '🎤 Запиши своя клаксон': '🎤 Record your own horn', '🎤 Запиши отново': '🎤 Record again',
  'До 2 секунди – викни, пей или мяучи!': 'Up to 2 seconds – shout, sing or meow!',
  'Записът с микрофон работи само в онлайн версията (https).': 'Microphone recording works only in the online (https) version.',
  'Записът е твърде дълъг – опитай по-кратко.': 'The recording is too long – try a shorter one.', 'Няма място за записа.': 'No space to save the recording.',
  '✅ Записано! Избран е „Моят глас“.': '✅ Saved! “My voice” is selected.', '⏺ Записва… (натисни за стоп)': '⏺ Recording… (tap to stop)',
  'Няма достъп до микрофона.': 'No microphone access.',
  'Спортна': 'Sports', 'Картинг': 'Kart', 'Джип': 'Jeep', 'Камион': 'Truck', 'Ракета': 'Rocket', 'Бъги': 'Buggy', 'Автобус': 'Bus', 'НЛО': 'UFO', 'Хотдог': 'Hot dog',
  'Стандартни': 'Standard', 'Балансирани': 'Balanced', 'Офроуд': 'Off-road', 'Състезателни': 'Racing',
  'Калта и маслото ти пречат наполовина': 'Mud and oil hurt you only half as much', '+завиване, но маслото е по-опасно': '+handling, but oil is more dangerous',
  'Нищо': 'None', 'Спойлер': 'Spoiler', 'Корона': 'Crown', 'Рога': 'Horns', 'Флагче': 'Flag', 'Патенце': 'Duck', 'Парти шапка': 'Party hat', 'Цилиндър': 'Top hat',
  'Еднорог': 'Unicorn', 'Антена': 'Antenna', 'Перка': 'Propeller',
  'Без следа': 'No trail', 'Огън': 'Fire', 'Дъга': 'Rainbow', 'Сърца': 'Hearts', 'Звезди': 'Stars', 'Балончета': 'Bubbles',
  'Злато': 'Gold', 'Хром': 'Chrome', 'Неон': 'Neon', 'Неон розово': 'Neon pink', 'Неон синьо': 'Neon blue',
  // чакане и водач
  'Гледай големия екран 👀': 'Watch the big screen 👀', 'Чакаме старта…': 'Waiting for the start…', 'Чакаме…': 'Waiting…',
  '👑 Ти си водачът на стаята': '👑 You are the room leader', 'Избери писта': 'Choose a track', 'СТАРТ 🏁': 'START 🏁',
  'Избери писта и натисни СТАРТ, когато всички са готови.': 'Pick a track and press START when everyone is ready.',
  'Чакаме 👑 водача да стартира…': 'Waiting for the 👑 leader to start…', 'Твоят отбор': 'Your team', 'Червени': 'Red', 'Сини': 'Blue',
  'Събирай по пистата:': 'Collect on the track:', '⚡ Двигател – по-висока скорост': '⚡ Engine – higher top speed',
  '🛞 Гуми – по-бързо ускорение и завиване': '🛞 Tires – faster acceleration and turning', '💨 Турбо – натисни бутона за тласък': '💨 Turbo – press the button for a boost',
  'Внимавай: предметите са пазени от чукове, бутала, масло и кал!': 'Careful: items are guarded by hammers, pistons, oil and mud!',
  '✏️ Нарисувай писта': '✏️ Draw a track', 'Нарисувай с пръст затворен кръг без пресичане. Откъдето започнеш, там е стартът.': 'Draw a closed loop with your finger, without crossing. Where you start is the start line.',
  'Име на пистата': 'Track name', 'Запази на големия екран 📺': 'Save to the big screen 📺',
  // състезание
  'Обиколка': 'Lap', 'ГАЗ': 'GAS', 'АВТО': 'AUTO', 'Спирачка': 'Brake', 'Авто газ': 'Auto gas',
  '+⚡ ДВИГАТЕЛ!': '+⚡ ENGINE!', '+🛞 ГУМИ!': '+🛞 TIRES!', '+💨 ТУРБО!': '+💨 TURBO!', '📺 Ти си на екрана!': '📺 You are on screen!', '⏩ БУУСТ!': '⏩ BOOST!',
  '💥 БАМ!': '💥 BAM!', '🌀 Масло!': '🌀 Oil!', '🛡️ Щитът те спаси!': '🛡️ The shield saved you!', '💀 Отпадна! Сега си призрак 👻': '💀 Eliminated! You are a ghost now 👻',
  '🕳️ Пропадна!': '🕳️ You fell in!', '👻 Призрак те изплаши!': '👻 A ghost scared you!', '🪨 Трасето се промени!': '🪨 The track changed!',
  '🔔 ПОСЛЕДНА ОБИКОЛКА!': '🔔 FINAL LAP!', '🪨 Свлачище! Внимавай – трасето се промени!': '🪨 Rockslide! Careful – the track changed!',
  '🕳️ Пътят пропадна! Заобиколи дупките!': '🕳️ The road collapsed! Avoid the holes!', '🛡️ Щит!': '🛡️ Shield!',
  '👻 Ти си призрак! Минаваш през всичко. Натисни 👻 до кола – БУ!': '👻 You are a ghost! You pass through everything. Press 👻 near a car – BOO!',
  'Двигател': 'Engine', 'Турбо': 'Turbo', 'Кутия': 'Box', 'Бомба': 'Bomb', 'Щит': 'Shield', 'Масло': 'Oil', 'Бъчви': 'Barrels', 'Крава': 'Cow',
  // публика
  '🍿 Публика': '🍿 Audience', 'Публиката хвърля бъчви, масло и крави по пистата!': 'The audience drops barrels, oil and cows on the track!',
  '1. Избери предмет 2. Докосни пистата – пада от небето!': '1. Pick an item 2. Tap the track – it drops from the sky!',
  '🍿 Домакинът изключи хвърлянето този път – гледай и се забавлявай!': '🍿 The host turned off dropping this time – just watch and have fun!',
  '🏁 Ти финишира (или чакаш) – сега си публика. Хвърляй по другите! 😈': '🏁 You finished (or are waiting) – now you are the audience. Drop stuff on the others! 😈',
  'Изненадай пилотите! 😈': 'Surprise the drivers! 😈', 'Чакаме състезанието… Пилотите си правят колите.': 'Waiting for the race… Drivers are building their cars.',
  'Чакаме състезанието…': 'Waiting for the race…', 'Изчакай състезанието да започне!': 'Wait for the race to start!', '⏳ Зарежда се… изчакай малко': '⏳ Recharging… wait a bit',
  'Докосни върху пистата 👆': 'Tap on the track 👆', '🚀 ракета': '🚀 rocket', '💣 бомба': '💣 bomb', '🐄 крава': '🐄 cow', '🛢️ бъчви': '🛢️ barrels', '🌀 масло': '🌀 oil',
  // резултати
  'Повторение': 'Replay', 'Гледай най-яките моменти на големия екран 📺': 'Watch the best moments on the big screen 📺', '⏭ Пропусни': '⏭ Skip',
  'Състезанието свърши': 'The race is over', 'Скоро започва ново!': 'A new one starts soon!', 'Не успя да завършиш навреме': 'You did not finish in time',
  'Още едно! 🔁': 'One more! 🔁', 'Опитай пак': 'Try again', '1-во място!': '1st place!', '📸 Снимка от финала': '📸 Finish photo', '📸 Сподели снимката': '📸 Share the photo',
  'Вижте финала ни! 🏁': 'Check out our finish! 🏁', 'Снимка от финала': 'Finish photo', 'Изпратена е на телефоните – споделете я!': 'Sent to the phones – share it!',
  '⬇ Свали': '⬇ Download', '🏁 Резултати': '🏁 Results', '🏆 Резултати': '🏆 Results', 'не завърши': 'did not finish', '💀 отпадна': '💀 eliminated',
  'Класиране в шампионата': 'Championship standings', 'Нов шампионат 🏆': 'New championship 🏆', 'Следваща писта ▶': 'Next track ▶', 'Към лобито': 'To the lobby',
  '🏆 Шампионатът приключи!': '🏆 The championship is over!', '💀 Последният отпада – резултати': '💀 Last one out – results', 'равенство!': 'a tie!',
  'Следващото състезание започва скоро…': 'The next race starts soon…', 'Интервал – пропусни': 'Space – skip', 'ПОВТОРЕНИЕ': 'REPLAY',
  // профил и настройки
  '👤 Профил': '👤 Profile', 'Профил': 'Profile', 'Аватар': 'Avatar', 'Статистика': 'Stats', 'Значки': 'Badges',
  'Състезания': 'Races', 'Победи': 'Wins', 'На подиума': 'Podiums', 'Попадения': 'Hits', 'Попадения от публиката': 'Audience hits', 'Шампионати': 'Championships', 'Монети': 'Coins', 'Покупки': 'Purchases',
  '⚙️ Настройки': '⚙️ Settings', '🔊 Ефекти': '🔊 Effects', '🎮 Управление': '🎮 Controls', '↔️ Чувствителност': '↔️ Sensitivity', '🔄 Обърни посоката': '🔄 Invert direction',
  '📳 Вибрация': '📳 Vibration', '🖼️ Графика': '🖼️ Graphics', '🌐 Език': '🌐 Language', '◀ ▶ Бутони': '◀ ▶ Buttons', '📱 Накланяне': '📱 Tilt',
  'Ниска': 'Low', 'Средна': 'Medium', 'Висока': 'High', 'Български': 'Български',
  'Този телефон не поддържа накланяне.': 'This phone does not support tilt.', 'Няма разрешение за сензора за движение.': 'No permission for the motion sensor.',
  'На iPhone накланянето работи само в онлайн версията (https).': 'On iPhone tilt works only in the online (https) version.',
  'Дръж телефона като волан и го накланяй наляво-надясно.': 'Hold the phone like a steering wheel and tilt it left and right.',
  'Първо състезание': 'First race', 'Първа победа': 'First win', '10 състезания': '10 races', '5 победи': '5 wins', '3 попадения в едно състезание': '3 hits in one race',
  'Оцеля в „Последният отпада“': 'Survived “Last one out”', 'Шампион': 'Champion', '5 попадения като публика': '5 hits as audience', 'Личен рекорд': 'Personal best',
  '5 покупки от магазина': '5 shop purchases', '1000 монети наведнъж': '1000 coins at once',
  // главен екран
  'Сканирай с телефона: карай или влез в 🍿 публиката!': 'Scan with your phone: drive or join the 🍿 audience!', 'Код на стаята:': 'Room code:',
  '🔇 Кликни за звук': '🔇 Click for sound', '🔇 Звукът е спрян – пусни (M)': '🔇 Sound is off – turn on (M)', '🔊 Звукът е пуснат – спри (M)': '🔊 Sound is on – turn off (M)',
  '🌍 Бърза игра онлайн': '🌍 Quick online game', '📺 Влез в стая с код': '📺 Join a room by code', '🔗 Въведи код на писта': '🔗 Enter a track code',
  '🏁 Едно състезание': '🏁 Single race', '🏆 Шампионат · 3 писти': '🏆 Championship · 3 tracks', '💀 Последният отпада': '💀 Last one out',
  'В края на всяка обиколка последният отпада и става призрак': 'At the end of each lap the last car is out and becomes a ghost',
  '🤖 Добави бот': '🤖 Add bot', 'Чакаме играчи… Сканирай QR кода!': 'Waiting for players… Scan the QR code!',
  'Само ботове? Сканирай QR кода, за да караш и ти!': 'Only bots? Scan the QR code to race too!', 'Всички са готови! Натисни СТАРТ (или 👑 от телефона).': 'Everyone is ready! Press START (or 👑 from the phone).',
  '🍿 Публиката влиза от същия QR код и хвърля изненади по пистата!': '🍿 The audience joins with the same QR code and drops surprises on the track!',
  '🌍 Търсим играчи… Сканирай QR кода с телефона, за да влезеш!': '🌍 Looking for players… Scan the QR code with your phone to join!',
  '✅ готов': '✅ ready', '🔧 гараж': '🔧 garage', 'Премахни': 'Remove', 'Код за споделяне': 'Share code', 'Изтрий': 'Delete',
  'Въведи кода на пистата:': 'Enter the track code:', 'Кодът не е валиден.': 'The code is not valid.', 'Моята писта': 'My track',
  'Двигател: по-висока скорост': 'Engine: higher top speed', 'Гуми: ускорение и завиване': 'Tires: acceleration and handling', 'Турбо: натисни бутона на телефона': 'Turbo: press the button on the phone',
  'Кутия: ракета, бомба, щит или масло': 'Box: rocket, bomb, shield or oil', 'Камера:': 'Camera:', 'смени ·': 'switch ·', 'следи играч ·': 'follow player ·', 'следи ·': 'follow ·', 'трасето ·': 'track ·',
  '● НА ЖИВО': '● LIVE', 'КАМЕРА 1': 'CAMERA 1', 'СТАРТ!': 'GO!', '🏆 ПОБЕДИТЕЛ': '🏆 WINNER', '🏁 ФИНИШ!': '🏁 FINISH!', '💥 УДАР!': '💥 HIT!',
  'ОБЩ ПЛАН': 'WIDE SHOT', 'ИЗГЛЕД НА ТРАСЕТО': 'TRACK VIEW', 'КАМЕРА ЗАД КОЛАТА': 'CHASE CAM', 'ОТ КОЛАТА': 'ONBOARD', 'ХЕЛИКОПТЕР': 'HELICOPTER', 'КАМЕРА НА ПИСТАТА': 'TRACKSIDE CAM', 'СТАРТОВА РЕШЕТКА': 'STARTING GRID',
  '🎥 КАМЕРА ЗАД КОЛАТА': '🎥 CHASE CAM', '🚁 ХЕЛИКОПТЕР': '🚁 HELICOPTER', '🗺️ ИЗГЛЕД НА ТРАСЕТО': '🗺️ TRACK VIEW', 'ПОСЛЕДНИЯТ ОТПАДА': 'LAST ONE OUT', 'ФИНАЛ': 'FINAL',
  '✏️ Нарисувай своя писта': '✏️ Draw your own track', '🧹 Изчисти': '🧹 Clear', 'Запази и карай 🏁': 'Save and race 🏁',
  'Задръж мишката и нарисувай затворен кръг. Посоката на рисуване е посоката на каране, а точката, от която започваш, е стартът.': 'Hold the mouse and draw a closed loop. The drawing direction is the driving direction, and where you start is the start line.',
  'Пистата е твърде къса – нарисувай по-голям кръг.': 'The track is too short – draw a bigger loop.', 'Някои части са твърде близо или се пресичат. Нарисувай без пресичане.': 'Some parts are too close or cross. Draw without crossing.',
  'Нарисувай по-голям затворен кръг.': 'Draw a bigger closed loop.',
  'Зелена долина': 'Green Valley', 'Лесна писта за загрявка': 'Easy warm-up track', 'Пустинен каньон': 'Desert Canyon', 'Много завои и повече капани': 'Lots of turns and more traps',
  'Ледена писта': 'Ice Track', 'Хлъзгаво! Внимавай в завоите': 'Slippery! Careful in the turns', 'Долина': 'Valley', 'Пустиня': 'Desert', 'Сняг': 'Snow', 'Нарисувана от играч': 'Drawn by a player',
  'Слънце': 'Sun', 'Дъжд': 'Rain', 'Мъгла': 'Fog', 'Нощ': 'Night', '😊 Лесни': '😊 Easy', '😐 Нормални': '😐 Normal', '😈 Трудни': '😈 Hard',
  'Сменя се по време на състезанието': 'Changes during the race', 'според колите': 'by number of cars',
  '☀️ Слънцето изгря!': '☀️ The sun is out!', '🌧️ Започна да вали – пистата е хлъзгава!': '🌧️ It started raining – the track is slippery!', '🌫️ Падна гъста мъгла!': '🌫️ Thick fog rolled in!',
  '🌙 Стъмни се – карайте на фарове!': '🌙 Night fell – drive with headlights!', '🪨 Свлачище! Трасето се промени – има и нова рампа 🚀': '🪨 Rockslide! The track changed – and there is a new ramp 🚀',
  '🕳️ Пътят пропадна на две места!': '🕳️ The road collapsed in two places!', '📺 Свърза се още един екран': '📺 Another screen connected',
  // екран на друг компютър
  'Сканирай с телефона си, за да караш!': 'Scan with your phone to race!', '✅ Телефонът ти е вътре! Направи си колата.': '✅ Your phone is in! Build your car.',
  '🌍 Бърза игра': '🌍 Quick game', '📺 Свързан екран': '📺 Connected screen', 'Търсим играчи…': 'Looking for players…', 'Стая:': 'Room:',
  'Не може да влезеш': 'Cannot join', 'Домакинът излезе': 'The host left', 'Компютърът, на който се смяташе състезанието, се изключи.': 'The computer running the race went offline.',
  '🌍 Нова бърза игра': '🌍 New quick game', 'Липсва код на стая': 'Room code missing', 'Отвори главната страница и избери „Влез в стая с код“.': 'Open the main page and choose “Join a room by code”.',
  'Няма такава стая. Провери кода.': 'No such room. Check the code.', 'Публиката е пълна.': 'The audience is full.', 'Стаята е пълна.': 'The room is full.',
  'Пилотите са 8 (максимумът). Влез като 🍿 публика!': '8 drivers already (the maximum). Join as 🍿 audience!',
  'Код на стаята (4 букви), която искаш да гледаш на този екран:': 'Room code (4 letters) to show on this screen:',
  'Класически': 'Classic', 'Патица': 'Duck', 'Клоун': 'Clown', 'Лазер': 'Laser', 'Фанфари': 'Fanfare', 'Моят глас': 'My voice',
  '📺 Приятел от друго място? Да отвори': '📺 Friend somewhere else? Have them open', 'и да сканира QR кода от своя екран.': 'and scan the QR code from their own screen.',
  'Обиколки': 'Laps', 'Време': 'Weather', 'Промени по трасето': 'Track changes', 'Отбори 🔴🔵': 'Teams 🔴🔵', 'Призрак на рекорда 👻': 'Record ghost 👻',
  'Ботове': 'Bots', 'Помощ при управление 🛟': 'Steering assist 🛟', 'Попълни с ботове до': 'Fill with bots up to', 'Без': 'None', 'Оръжия 🎁': 'Weapons 🎁', 'Публика 🍿': 'Audience 🍿', 'Случайно': 'Random', '🎲 Случайно': '🎲 Random',
  '🌳 ЗЕЛЕНА ДОЛИНА': '🌳 GREEN VALLEY', '🌵 ПУСТИНЕН КАНЬОН': '🌵 DESERT CANYON', '❄️ ЛЕДЕНА ПИСТА': '❄️ ICE TRACK',
};

// текстове с числа и имена
const PATTERNS = [
  [/^Обиколка (\d+)\/(\d+)(.*)$/, 'Lap $1/$2$3'],
  [/^Край след (\d+) сек$/, 'Ends in $1 s'],
  [/^(\d+) пилоти? · (\d+) обиколк[аи]$/, '$1 drivers · $2 laps'],
  [/^Бот (.*)$/, (m, n) => `Bot ${translit(n)}`],
  [/^(\d+)-(во|ро|ри|ти|мо) място от (\d+)$/, (m, a, _, b) => `${ordinal(a)} place of ${b}`],
  [/^(\d+)-(во|ро|ри|ти|мо) място!?$/, (m, a) => `${ordinal(a)} place!`],
  [/^Време: (.*)$/, 'Time: $1'],
  [/^Победител: (.*)$/, 'Winner: $1'],
  [/^Твоите попадения: (\d+)$/, 'Your hits: $1'],
  [/^🏆 Нов рекорд на пистата: (.*)!$/, '🏆 New track record: $1!'],
  [/^👻 Нов личен рекорд: (.*)!$/, '👻 New personal best: $1!'],
  [/^🌍 Старт след (\d+) с – свободните места се пълнят с ботове\.$/, '🌍 Starting in $1 s – empty places are filled with bots.'],
  [/^Старт след (\d+) с · пистата: (.*)$/, 'Starting in $1 s · track: $2'],
  [/^Пистата: (.*) · чакаме домакина да стартира$/, 'Track: $1 · waiting for the host to start'],
  [/^(\d+) още си правят колата… 👑 водачът може да стартира от телефона\.$/, '$1 still building their car… 👑 the leader can start from the phone.'],
  [/^🍿 Публика \((\d+)\): (.*)$/, '🍿 Audience ($1): $2'],
  [/^(.*) влезе в играта$/, '$1 joined the game'],
  [/^🍿 (.*) е в публиката$/, '🍿 $1 is in the audience'],
  [/^🏁 (.*) печели!$/, '🏁 $1 wins!'],
  [/^(.*): последна обиколка!$/, '$1: final lap!'],
  [/^🚀 (.*) изстреля ракета!$/, '🚀 $1 fired a rocket!'],
  [/^💥 (.*) отнесе чука!$/, '💥 $1 got hammered!'],
  [/^(.) (.*) взе (.*)!$/, (m, i, n, w) => `${i} ${n} got ${EN[w] || w}!`],
  [/^💀 (.*) отпадна и стана призрак 👻$/, '💀 $1 is out and became a ghost 👻'],
  [/^🏆 (.*) оцеля последен и печели!$/, '🏆 $1 survived to the end and wins!'],
  [/^🎯 Уцели (.*)!$/, '🎯 You hit $1!'],
  [/^(.*): (\d+) 🪙 – трябват ти още (\d+) 🪙$/, (m, a, b, c) => `${EN[a] || a}: ${b} 🪙 – you need ${c} more 🪙`],
  [/^🛒 (.*) за (\d+) 🪙\?$/, (m, a, b) => `🛒 ${EN[a] || a} for ${b} 🪙?`],
  [/^КАМЕРА (\d+) · (.*)$/, (m, a, b) => `CAMERA ${a} · ${EN[b] || b}`],
  [/^✅ Готово! ?Дължина: (\d+) м\.$/, '✅ Done! Length: $1 m.'],
];
const LAT = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sht', ъ: 'a', ь: 'y', ю: 'yu', я: 'ya' };
function translit(t) { return t.replace(/[А-Яа-я]/g, (ch) => { const l = LAT[ch.toLowerCase()] || ch; return ch === ch.toLowerCase() ? l : l[0].toUpperCase() + l.slice(1); }); }
function ordinal(n) { n = +n; return n + (n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'); }

export function tr(text) {
  const t = text.trim();
  if (!t || !/[А-Яа-я]/.test(t)) return text;
  let out = EN[t];
  if (out === undefined) {
    for (const [re, rep] of PATTERNS) {
      if (re.test(t)) { out = t.replace(re, rep); break; }
    }
  }
  if (out === undefined) return text;
  return text.replace(t, out);
}

function walk(node) {
  if (node.nodeType === 3) {
    const v = tr(node.nodeValue);
    if (v !== node.nodeValue) node.nodeValue = v;
    return;
  }
  if (node.nodeType !== 1 || node.tagName === 'SCRIPT' || node.tagName === 'STYLE') return;
  for (const a of ['placeholder', 'title', 'alt']) {
    const v = node.getAttribute?.(a);
    if (v) { const t = tr(v); if (t !== v) node.setAttribute(a, t); }
  }
  for (const c of node.childNodes) walk(c);
}

export function initI18n() {
  const lang = getLang();
  document.documentElement.lang = lang;
  if (lang !== 'en') return lang;
  walk(document.body);
  new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'characterData') walk(m.target);
      else m.addedNodes.forEach(walk);
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
  // диалозите (prompt/alert) също
  const P = window.prompt, A = window.alert;
  window.prompt = (msg, def) => P.call(window, tr(String(msg)), def);
  window.alert = (msg) => A.call(window, tr(String(msg)));
  return lang;
}

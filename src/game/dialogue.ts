// Разговор с пассажиром. Реплики зависят от характера клиента и того, что происходит в дороге.
// Пока клиент не в машине, он говорит только о себе и об ожидании — дороги он не видит.
import type { Order, PaxType, WeatherId } from "./economy";

export interface Message {
  id: number;
  from: "pax" | "me" | "sys";
  text: string;
}

export interface Option {
  label: string;
  mood: number;
  answer?: string;
  next?: Option[];
  request?: RequestKind;
}

export type RequestKind = "radioOff" | "radioOn" | "faster" | "slower";

export type ReactKey =
  | "crash" | "bump" | "brake" | "turn" | "red" | "speed" | "oncoming" | "offroad" | "ped" | "smooth"
  | "rain" | "storm" | "snow" | "fog" | "clear" | "train" | "park" | "bridge" | "night" | "late" | "near" | "honk" | "wrongway"
  | "festival" | "market" | "concert" | "fire" | "accident" | "roadworks" | "wedding" | "rally" | "marathon" | "filming" | "icecream" | "camp" | "yoga" | "carmeet"
  | "parade" | "dogshow" | "flashmob" | "fishing"
  | "jam" | "crash_seen" | "works" | "spill" | "geyser" | "herd" | "dog" | "ball" | "cash" | "ambulance" | "chase" | "ufo";

const pick = <T>(a: T[]) => a[Math.floor(Math.random() * a.length)];

interface Line {
  text: string[];
  by?: Partial<Record<PaxType, string[]>>;
  mood?: number;
  options?: Option[];
  important?: boolean;
  chance?: number;
}

const SORRY: Option[] = [
  { label: "Простите, виноват! 🙏", mood: 7, answer: "Ладно, бывает. Только аккуратнее. 😮‍💨" },
  { label: "Это он сам влез! 😤", mood: -5, answer: "Ага, конечно… 🙄" },
  { label: "Вы целы? 😟", mood: 6, answer: "Цел. Спасибо, что спросили. 🙂" },
];

const LINES: Record<ReactKey, Line> = {
  crash: { text: ["Ой! Вы что творите?! 😱", "Мы во что-то врезались! 💥", "Моя спина!.. 🤕", "Я только что видел всю свою жизнь! 😵"], by: { party: ["Ух! Как на аттракционе… мне плохо. 🤢"], vip: ["Это совершенно недопустимо. 😠"] }, mood: -16, options: SORRY, important: true },
  bump: { text: ["Бордюр передаёт привет. 👋", "Потрясывает, однако. 😬", "Ай, чуть язык не прикусил. 😖", "Это был не «лежачий», это был «стоячий». 🧱"], mood: -4, chance: 0.7 },
  brake: { text: ["Полегче с тормозом! 😳", "Ух, чуть носом в кресло не влетел. 👃", "Мой кофе! ☕💦"], by: { party: ["Не тормозите так… меня мутит. 🤢"], careful: ["Плавнее, прошу вас! 🙏"] }, mood: -6, chance: 0.7 },
  turn: { text: ["Ого, вот это вираж. 🎢", "Держусь, держусь! 😅", "Вы в прошлой жизни не гонщиком были? 🏎️"], by: { party: ["Всё кружится… 🌀"], hurry: ["Во, вот это по-нашему! 🔥"] }, mood: -4, chance: 0.6 },
  red: {
    text: ["Там же красный был! 🚦", "Вы светофор видели? 👀"], by: { hurry: ["Красный? Я ничего не видел. Жмите! 🙈"] }, mood: -10, important: true,
    options: [
      { label: "Задумался, извините 😔", mood: 6, answer: "Думайте, пожалуйста, на парковке. 😐" },
      { label: "Жёлтый был! 🟡", mood: -3, answer: "Очень красный жёлтый. 🔴" },
    ],
  },
  speed: { text: ["Мы не на гонках. 🐢", "Скорость-то приличная… 😬", "Деревья уже сливаются! 🌳💨"], by: { hurry: ["Отлично, так и держите! 🚀"], careful: ["Молодой человек, сбавьте! 🧓☝️"] }, mood: -4, chance: 0.6 },
  oncoming: { text: ["Мы по встречке едем! 😨", "Вернитесь на свою полосу, а? ↩️"], mood: -7 },
  offroad: { text: ["Это точно дорога? 🤨", "Мы по тротуару срезаем? 🚶"], by: { party: ["О, внедорожный тур! 🤠"] }, mood: -3, chance: 0.6 },
  ped: { text: ["Вы человека задели!!! 😱"], mood: -35, options: SORRY, important: true },
  smooth: { text: ["Как плавно вы водите. 😌", "Даже задремать можно. 😴", "Приятно ехать, честно. 👍", "Как на корабле в штиль. ⛵"], by: { vip: ["Достойный уровень вождения. 🎩"] }, mood: 6 },
  rain: { text: ["О, ливануло! Вовремя я сел в такси. 🌧️", "Дождь… Дворники не подведут? ☔"], mood: 1, important: true, options: [{ label: "Поедем аккуратно 🐢", mood: 5, request: "slower", answer: "Это правильно. 👌" }, { label: "Прорвёмся! 💪", mood: 1 }] },
  storm: { text: ["Ничего себе гроза! ⛈️", "Слышали гром? Жуть. ⚡"], mood: 0, important: true },
  snow: { text: ["Снег пошёл! Красота. ❄️", "Крыши уже белые, смотрите. 🏠"], mood: 3, important: true, options: [{ label: "Обожаю зиму ⛄", mood: 4, answer: "И я! Жаль, что скользко. 🧊" }, { label: "Терпеть не могу 🥶", mood: -1, answer: "Ну, зря вы так. 😄" }] },
  fog: { text: ["Туман — хоть глаз выколи. 🌫️", "Ёжика в тумане не встретим? 🦔"], mood: 0, important: true },
  clear: { text: ["Распогодилось, приятно. ☀️"], mood: 2 },
  train: { text: ["О, поезд! Постоим. 🚂", "Обожаю смотреть на поезда. 🚆", "Вечно этот переезд… 😒"], by: { hurry: ["Только не переезд! Я же опаздываю! 😫"] }, mood: 0, important: true, options: [{ label: "Зато отдохнём 😎", mood: 3 }, { label: "Расписание у них хуже моего 😂", mood: 5, answer: "Ха! Это точно. 😆" }] },
  park: { text: ["Как тут зелено. Люблю этот парк. 🌳", "Здесь утки живут, видели? 🦆", "Колесо обозрения! Сто лет не катался. 🎡"], mood: 5 },
  bridge: { text: ["С моста вид отличный. 🌉", "Смотрите, катер идёт! 🚤"], mood: 3, chance: 0.5 },
  night: { text: ["Ночной город — совсем другое дело. 🌙", "Фонари, огоньки… красиво. ✨"], mood: 2 },
  late: { text: ["Мы уже опаздываем… ⏰", "Долго как-то едем. 🥱"], by: { hurry: ["Всё, я опоздал. Спасибо большое. 😤"] }, mood: -10, important: true },
  near: { text: ["Вон там, почти приехали. 📍", "Уже близко — у тротуара остановите. 👉"], mood: 0 },
  honk: { text: ["Зачем сигналить-то? 📢", "Аж вздрогнул. 😳"], mood: -3 },
  wrongway: { text: ["Навигатор вроде в другую сторону показывал… 🧭", "Мы экскурсию заказывали? 🗺️"], mood: -2 },
  festival: { text: ["Фестиваль еды! Чую шашлык. 🍢", "Народу-то на фестивале! 🎪"], mood: 3, options: [{ label: "Были там? 🤔", mood: 4, answer: "Вчера. Объелся пончиками. 🍩" }, { label: "Одни пробки от них 😒", mood: -2 }] },
  market: { text: ["Ярмарка! Надо заехать за мёдом. 🍯"], mood: 2 },
  concert: { text: ["Слышите? Живая музыка! 🎸"], mood: 4, options: [{ label: "Выключить радио, послушаем? 🔇", mood: 6, request: "radioOff", answer: "Да, давайте! 🎶" }, { label: "У меня своя музыка 📻", mood: 0 }] },
  fire: { text: ["Смотрите, пожар! Хоть бы все целы. 🔥", "Ого, как дымит… 🚒"], mood: -1, important: true },
  accident: { text: ["Авария… Давайте без такого. 🚨", "Вот так и бывает, когда гоняют. 😕"], mood: -1, options: [{ label: "Поеду потише 🐢", mood: 6, request: "slower" }, { label: "У меня стаж! 😎", mood: -2 }] },
  roadworks: { text: ["Опять всё перекопали. 🚧", "Ремонт — дело вечное. 👷"], mood: 0 },
  wedding: { text: ["Свадьба! Горько! 💍🥂"], mood: 5 },
  rally: { text: ["Опять митингуют. Интересно, за что? 📣"], mood: 0 },
  marathon: { text: ["Марафон! Я бы и до кухни не добежал. 🏃"], mood: 3 },
  filming: { text: ["Кино снимают! Вдруг мы в кадре? 🎬"], mood: 4 },
  icecream: { text: ["Фургон с мороженым… эх. 🍦"], mood: 2 },
  camp: { text: ["Туристы прямо в городе. Уютно у них. 🏕️"], mood: 2 },
  yoga: { text: ["Йога на траве. Вот у кого нервы в порядке. 🧘"], mood: 2 },
  carmeet: { text: ["Гляньте, сколько машин собралось! 🏎️"], mood: 1 },
  parade: { text: ["Карнавал! Где моя маска? 🎭"], mood: 5 },
  dogshow: { text: ["Выставка собак! Того рыжего бы домой. 🐕"], mood: 5 },
  flashmob: { text: ["Танцуют все! Может, присоединимся? 💃"], mood: 3 },
  fishing: { text: ["Рыбаки! Ставлю на крайнего слева. 🎣"], mood: 2 },
  jam: {
    text: ["Ну всё, встали в пробку. 🚗🚗🚗", "Пробка… Это надолго? 😩"], by: { hurry: ["Пробка?! Только не сейчас! 😫"] }, mood: -3, important: true,
    options: [
      { label: "Это не от меня зависит 🤷", mood: 4, answer: "Понимаю. Не вы её устроили. 🙂" },
      { label: "Расскажите пока что-нибудь 😄", mood: 5, answer: "Легко! У меня тёща завела попугая, и он теперь копирует её. 🦜" },
    ],
  },
  crash_seen: { text: ["Там авария впереди, смотрите. 💥", "Ох, машины всмятку… все живы? 🚓"], mood: -1, important: true },
  works: { text: ["Асфальт кладут. В этом веке успеют? 🚧", "Каток посреди дороги, классика. 👷"], mood: 0, important: true },
  spill: { text: ["Апельсины по всей дороге! 🍊🍊", "Это лучший затор в моей жизни. Пахнет цитрусом! 😆"], mood: 4, important: true },
  geyser: { text: ["Фонтан прямо из асфальта! ⛲", "Трубу прорвало! Осторожно, скользко. 💦"], mood: 2, important: true },
  herd: { text: ["Коровы?! В центре города?! 🐄", "Му-у-у! Уступите дорогу дамам. 🐮"], mood: 5, important: true, options: [{ label: "Подождём 🙂", mood: 4, answer: "Конечно, пусть идут. 🌼" }, { label: "Посигналить? 📢", mood: -2, answer: "Не надо, напугаете! 😟" }] },
  dog: { text: ["Собака! Осторожно! 🐕", "Пёсик выскочил! 😮"], mood: -1, important: true },
  ball: { text: ["Мяч на дороге — жди ребёнка! ⚽"], mood: 0, important: true },
  cash: { text: ["Это что, мешок денег?! 💰 Вам сегодня везёт.", "Я этого не видел. 🙈💸"], mood: 5, important: true },
  ambulance: { text: ["Скорая! Дай бог, всё обойдётся. 🚑"], mood: 0, important: true },
  chase: { text: ["ПОГОНЯ! Как в кино! 🚓💨", "Видали?! Полиция кого-то гонит! 😲"], mood: 2, important: true },
  ufo: {
    text: ["Эм… это НЛО над нами? 🛸", "ВЫ ТОЖЕ ЭТО ВИДИТЕ?! 👽"], mood: 6, important: true,
    options: [{ label: "Постоянный клиент 😎", mood: 6, answer: "Чаевые-то хоть оставляет? 😂" }, { label: "Не смотрите на луч! 😱", mood: 3, answer: "Уже не смотрю! 🫣" }],
  },
};

type Thread = { q: string; options: Option[] };
const t = (q: string, ...options: Option[]): Thread => ({ q, options });
const o = (label: string, mood: number, answer?: string, next?: Option[]): Option => ({ label, mood, answer, next });

/** Темы для болтовни после посадки */
const THREADS: Thread[] = [
  t("Давно таксуете? 🚕",
    o("Первый день! 😅", -2, "Ой. Ну… удачи нам обоим. 🤞", [o("Шучу, всё под контролем 😄", 6, "Фух, напугали! 😮‍💨"), o("Пристегнитесь 😏", -3)]),
    o("Уже много лет 😎", 4, "Значит, город знаете. Где тут кофе хороший? ☕", [o("У площади на Тверской 👌", 6, "Запишу, спасибо! 📝"), o("Только из термоса 🫖", 2, "Экономно. 😄")])),
  t("Можно что-нибудь с музыкой сделать? 🎵",
    { label: "Включу радио 📻", mood: 5, request: "radioOn", answer: "О, давайте! 💃" },
    { label: "Могу выключить 🔇", mood: 3, request: "radioOff", answer: "Тишина — тоже хорошо. 🤫" },
    o("Нет 🙅", -5, "Ну ладно… 😕")),
  t("У меня кот вчера съел фикус. Целиком! 🐈🌿",
    o("И как кот? 😳", 6, "Доволен. А фикус — не очень. 🥲", [o("Купите кактус 🌵", 5, "Гениально. Так и сделаю! 🤝"), o("Заведите второго кота 🐈‍⬛", 2, "Чтобы они съели диван? 🛋️")]),
    o("Бывает 🤷", 0)),
  t("Вы за «Железных Бобров» болеете? 🏒",
    o("Конечно! 🦫", 7, "Наш человек! 🙌"), o("Я за «Речников» 🌊", -2, "Эх. Ну, никто не идеален. 😅"), o("Не смотрю хоккей 📚", 0, "Зря, в этом сезоне огонь. 🔥")),
  t("Говорят, такси скоро будут без водителей. Не боитесь? 🤖",
    o("Робот чаевые не тратит 💸", 5, "Ха-ха, убедили. 😂"),
    o("Открою свой таксопарк 🏢", 6, "Вот это подход! Возьмёте меня бухгалтером? 🧮", [o("Возьму! 🤝", 4, "Договорились. 🎉"), o("Сначала резюме 📄", 1)])),
  t("Что лучше: пельмени или хинкали? 🥟",
    o("Пельмени! 🇷🇺", 4, "Классика. Со сметаной! 🥄"), o("Хинкали! 🏔️", 4, "За хвостик и аккуратно! 😋"), o("Шаурма 🌯", 3, "Неожиданно, но уважаю. 🫡")),
  t("Мне вчера приснилось, что я голубь. 🐦 Это к чему?",
    o("К деньгам 💰", 5, "Отлично, пойду куплю лотерейку! 🎟️"), o("Меньше есть на ночь 🍕", 2, "Пицца в три часа ночи, каюсь. 😬"), o("Курлык? 🕊️", 6, "Курлык! 😂")),
  t("Видели колесо обозрения в парке? 🎡",
    o("Катался, виды шикарные 🌇", 5, "Надо дочку сводить. 👧"), o("Боюсь высоты 🙈", 3, "Я тоже. Будем бояться внизу. 😄")),
  t("А цирк на Западной уже открылся? 🎪",
    o("Вроде да 🤹", 3, "Обожаю жонглёров! ✨"), o("Мой цирк — это пассажиры 🤡", 4, "Эй! …Ладно, справедливо. 😂")),
  t("Я учу испанский. Как сказать «направо»? 🇪🇸",
    o("A la derecha! 💃", 6, "¡Muchas gracias! Вы полиглот! 🤩"), o("Просто покажите рукой 👉", 2, "Универсальный язык. 😄")),
  t("Шаурму возле вокзала пробовали? 🌯",
    o("Каждую смену 😋", 3, "Смелый вы человек. 🫡"), o("Берегу желудок 🩺", 2, "Мудро. Очень мудро. 🧠")),
  t("Как думаете, пончики с того щита настоящие? 🍩",
    o("Три по цене четырёх 🤓", 5, "Погодите… это же дороже! 🤯"), o("Проверим после смены 🕵️", 3, "Отпишитесь потом! 📱")),
  t("У меня сегодня собеседование мечты. Пожелайте чего-нибудь! 💼",
    o("Ни пуха! 🍀", 8, "К чёрту! Спасибо! 🤘"), o("Главное — не опоздать ⏰", -1, "Вот теперь я нервничаю. 😰")),
  t("Какой у вас любимый район? 🏙️",
    o("Набережная 🌉", 4, "Да, на закате там волшебно. 🌅"), o("Тот, где мой дом 🏠", 3, "Логично! 😌"), o("Тот, где платят чаевые 😏", 1, "Тонкий намёк. Понял. 👀")),
  t("Как вам погода сегодня? 🌦️",
    o("Отличная для поездок 🚕", 4, "Оптимист! Люблю таких. 😁"), o("Бывало и лучше ☁️", 2, "Это да. Зато в салоне тепло. 🔥"), o("Я за дорогой слежу 👀", -1, "Понял, не отвлекаю. 🤐")),
];

/** Пока ждёт: только про себя, дороги клиент не видит */
const WAITING = [
  "Я в яркой куртке, не перепутаете 🧥", "Кстати, у меня небольшой пакет, влезет? 🛍️", "Стою, жду, кормлю голубя 🐦",
  "Взял кофе, пока вы едете ☕", "Телефон садится, так что я тут, на месте 🔋", "Машу рукой, как потерпевший кораблекрушение 👋",
  "Спасибо, что взяли заказ 🙏", "Пока жду, досмотрю серию 📺",
];

const HELLO: Record<PaxType, string[]> = {
  normal: ["Здравствуйте! 👋 Нам до «{to}».", "Добрый день. {to}, пожалуйста. 🙂", "Приветик! Поехали: {to}. 🚕"],
  hurry: ["Быстрее, умоляю! {to}! Я жутко опаздываю. ⏰", "Гоните на «{to}»! Там уже начали без меня! 🏃"],
  careful: ["Здравствуйте, милок. До «{to}», только не лихачьте. 🧓", "Добрый день. {to}. И без гонок, у меня торт! 🎂"],
  vip: ["Добрый день. {to}. Рассчитываю на комфорт. 💼", "{to}. У меня звонок, ведите плавно. 📱"],
  party: ["Шеф-ф! Домой! {to}… кажется. 🥳", "Такси-и! «{to}»! А музыку можно? 🎉"],
};

const BYE = [
  ["Это был кошмар. Жалоба уже в пути. 😡", "Больше никогда. 🤬"],
  ["Неприятная поездка. 😒", "Так себе, если честно. 👎"],
  ["Доехали — и ладно. 😐", "Нормально, но есть куда расти. 🌱"],
  ["Хорошая поездка, спасибо! 😊", "Всё понравилось. 👍"],
  ["Лучший водитель в городе! 🏆", "Идеально. Как на облаке. ☁️✨"],
];

const AUTO_KEY = "driver-auto-chat";
const readAuto = () => {
  try {
    return localStorage.getItem(AUTO_KEY) !== "0";
  } catch {
    return true;
  }
};

export class Dialogue {
  messages: Message[] = [];
  options: Option[] = [];
  mood = 60;
  typing = false;
  name = "";
  type: PaxType = "normal";
  /** ответы водителя выбираются сами */
  auto = readAuto();
  private aboard = false;
  private done = false;
  private queue: { text: string; delay: number; options?: Option[] }[] = [];
  private nextId = 1;
  private cooldown = 0;
  private optionsT = 0;
  private threadT = 9;
  private waitT = 0;
  private waited = 0;
  private lines: string[] = [];
  private threads: Thread[] = [];
  private said = new Map<ReactKey, number>();
  private request: { kind: RequestKind; t: number; held: number; changes: number } | null = null;
  private time = 0;
  private onMessage: () => void;
  private onAutoRequest: (kind: RequestKind) => void;

  constructor(onMessage: () => void, onAutoRequest: (kind: RequestKind) => void) {
    this.onMessage = onMessage;
    this.onAutoRequest = onAutoRequest;
  }

  setAuto(v: boolean) {
    this.auto = v;
    try {
      localStorage.setItem(AUTO_KEY, v ? "1" : "0");
    } catch {
      /* хранилище недоступно */
    }
  }

  private push(from: Message["from"], text: string) {
    this.messages = [...this.messages.slice(-7), { id: this.nextId++, from, text }];
    this.onMessage();
  }

  private pax(text: string, delay = 0.7, options?: Option[]) {
    this.queue.push({ text, delay, options });
  }

  start(order: Order, weather: WeatherId) {
    this.clear();
    this.said.clear();
    this.request = null;
    this.aboard = false;
    this.mood = order.type === "party" ? 65 : order.type === "hurry" ? 50 : 60;
    this.name = order.name;
    this.type = order.type;
    this.waitT = 9;
    this.waited = 0;
    this.lines = [...WAITING].sort(() => Math.random() - 0.5);
    // о погоде клиент знает: он стоит на улице
    if (weather === "rain" || weather === "storm") this.lines.push("Мокну под дождём, поторопитесь ☔");
    if (weather === "snow") this.lines.push("Снеговик уже предлагает мне погреться ⛄");
    this.pax(pick([`Здравствуйте! 👋 Жду вас: ${order.pickup.name}.`, `Привет, я у дороги — ${order.pickup.name} 📍`]), 0.5, [
      { label: "Уже еду! 🚕", mood: 4, answer: "Супер, жду. 👍" },
      { label: "Буду через пару минут ⏱️", mood: 2, answer: "Хорошо. 🙂" },
    ]);
  }

  board(order: Order, weather: WeatherId, hour: number) {
    this.queue = [];
    this.options = [];
    this.aboard = true;
    this.cooldown = 5;
    this.threadT = 8;
    this.threads = [...THREADS].sort(() => Math.random() - 0.5);
    let hello = pick(HELLO[order.type]).replace("{to}", order.dropoff.name);
    if (weather === "rain" || weather === "storm") hello += " Ну и льёт! 🌧️";
    else if (weather === "snow") hello += " Бр-р, снег. ❄️";
    else if (hour >= 22 || hour < 5) hello += " Поздно уже… 🌙";
    const opts: Option[] =
      order.type === "hurry"
        ? [
            { label: "Долетим! 🚀", mood: 8, request: "faster", answer: "Вот это разговор. 🔥" },
            { label: "Только по правилам 📘", mood: -2, answer: "Эх… ладно. 😮‍💨" },
          ]
        : [
            { label: "Здравствуйте! Поехали 🙂", mood: 4 },
            { label: "Пристегнитесь, пожалуйста 💺", mood: order.type === "careful" ? 8 : 2, answer: order.type === "careful" ? "Вот это правильно. 👏" : "Уже. 👌" },
            { label: "Угу 😶", mood: -4 },
          ];
    this.pax(hello, 0.3, opts);
  }

  /** гудок у точки посадки */
  honkWaiting() {
    if (this.aboard || !this.name || this.queue.length) return;
    this.pax(pick(["Слышу-слышу, бегу! 🏃", "Не надо так громко, я тут! 🙉"]), 0.4);
  }

  choose(i: number) {
    const o = this.options[i];
    if (!o) return;
    this.options = [];
    this.mood = Math.max(0, Math.min(100, this.mood + o.mood));
    this.push("me", o.label);
    if (o.request) this.ask(o.request);
    if (o.answer) this.pax(o.answer, 1.1, o.next);
  }

  private autoChoose() {
    // без обещаний, которые водителю придётся выполнять вручную (кроме «включить радио»)
    const all = this.options.map((o, i) => ({ o, i }));
    const easy = all.filter(({ o }) => (!o.request || o.request === "radioOn") && o.mood >= 0);
    const list = easy.length ? easy : [...all].sort((a, b) => b.o.mood - a.o.mood).slice(0, 1);
    const c = pick(list);
    this.choose(c.i);
    if (c.o.request) {
      // радио включается само, обещание сразу выполнено
      this.onAutoRequest(c.o.request);
      this.request = null;
      this.mood = Math.min(100, this.mood + 6);
    }
  }

  private ask(kind: RequestKind) {
    this.request = { kind, t: 25, held: 0, changes: -1 };
  }

  react(key: ReactKey) {
    // пока клиента нет в машине, он не знает, что происходит в дороге
    if (!this.aboard) return;
    const line = LINES[key];
    const last = this.said.get(key);
    const wait = key === "crash" || key === "ped" ? 4 : key === "smooth" ? 30 : 45;
    if (last !== undefined && this.time - last < wait) return;
    if (!line.important && this.cooldown > 0) return;
    if (line.chance && Math.random() > line.chance) return;
    this.said.set(key, this.time);
    this.cooldown = 7;
    let mood = line.mood ?? 0;
    if (this.type === "hurry" && (key === "speed" || key === "turn")) mood = 3;
    if ((this.type === "careful" || this.type === "party") && mood < 0) mood *= 1.3;
    this.mood = Math.max(0, Math.min(100, this.mood + mood));
    this.queue = this.queue.filter((q) => !q.options);
    this.options = [];
    this.pax(pick(line.by?.[this.type] ?? line.text), 0.35, line.options);
  }

  finish(stars: number, tip: number) {
    this.queue = [];
    this.options = [];
    this.aboard = false;
    this.done = true;
    this.request = null;
    this.push("pax", pick(BYE[stars - 1]) + (tip > 0 ? " Вот вам на кофе. ☕" : ""));
    if (tip > 0) this.push("sys", `💸 Чаевые: +${tip} ₽`);
  }

  clear() {
    this.messages = [];
    this.options = [];
    this.queue = [];
    this.name = "";
    this.typing = false;
    this.aboard = false;
    this.done = false;
    this.request = null;
  }

  update(dt: number, ctx: { speed: number; radioOn: boolean; radioChanges: number }) {
    this.time += dt;
    this.cooldown -= dt;
    const q = this.queue[0];
    this.typing = !!q;
    if (q && (q.delay -= dt) <= 0) {
      this.queue.shift();
      this.push("pax", q.text);
      if (q.options) {
        this.options = q.options;
        this.optionsT = 16;
      }
    }
    if (this.options.length) {
      this.optionsT -= dt;
      if (this.auto && this.optionsT < 13.8) this.autoChoose();
      else if (this.optionsT <= 0) this.options = [];
    }
    if (!this.name || this.done) return;

    const idle = !this.options.length && !this.queue.length;
    if (!this.aboard) {
      // переписка, пока клиент ждёт машину
      this.waited += dt;
      if ((this.waitT -= dt) <= 0 && idle && this.waited < 120) {
        const long = this.waited > 55;
        this.pax(long ? pick(["Вы скоро? 🥺", "Я всё ещё жду… ⌛", "Вы там не заблудились? 🧭"]) : (this.lines.pop() ?? "Жду 🙂"), 0.8);
        this.waitT = 17 + Math.random() * 10;
      }
      return;
    }

    if ((this.threadT -= dt) <= 0 && idle && this.cooldown <= 0) {
      const th = this.threads.pop();
      if (th) this.pax(th.q, 0.8, th.options);
      this.threadT = 13 + Math.random() * 9;
    }

    const r = this.request;
    if (r) {
      if (r.changes < 0) r.changes = ctx.radioChanges;
      r.t -= dt;
      let ok = false;
      if (r.kind === "radioOff") ok = !ctx.radioOn;
      else if (r.kind === "radioOn") ok = ctx.radioOn && ctx.radioChanges > r.changes;
      else {
        const good = r.kind === "faster" ? ctx.speed > 11 : ctx.speed > 2 && ctx.speed < 11;
        if (good) r.held += dt;
        ok = r.held > 9;
      }
      if (ok) {
        this.request = null;
        this.mood = Math.min(100, this.mood + 12);
        this.pax(pick(["О, вот так хорошо. Спасибо! 😍", "Спасибо, то что надо. 👌"]), 0.8);
      } else if (r.t <= 0) {
        this.request = null;
        this.mood = Math.max(0, this.mood - 6);
        this.pax(pick(["Ну вот, а обещали… 😔", "Ладно, забыли. 🙄"]), 0.3);
      }
    }
  }
}

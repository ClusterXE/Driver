// Разговор с пассажиром. Реплики зависят от характера клиента и того, что происходит в дороге.
// Пока клиент не в машине, он говорит только о себе и об ожидании — дороги он не видит.
import type { Order, PaxType, WeatherId } from "./economy";
import { EXTRA_BYE, EXTRA_LINES } from "./dialogueExtra";
import { MORE_BYE, MORE_LINES } from "./dialogueMore";
import { nextStory, type RideStory } from "./rideStories";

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
  /** реакция игры на выбранный ответ (сюжетные диалоги) */
  action?: () => void;
  /** насколько такой ответ по душе [хорошему, плохому] водителю */
  score?: [number, number];
  /** ответ, который водитель выберет сам (развязка расследования) */
  forced?: boolean;
}

export type RequestKind = "radioOff" | "radioOn" | "faster" | "slower";

export type ReactKey =
  | "crash" | "bump" | "brake" | "turn" | "red" | "speed" | "oncoming" | "offroad" | "ped" | "smooth"
  | "rain" | "storm" | "snow" | "fog" | "clear" | "train" | "park" | "bridge" | "night" | "late" | "near" | "honk" | "wrongway"
  | "festival" | "market" | "concert" | "fire" | "accident" | "roadworks" | "wedding" | "rally" | "marathon" | "filming" | "icecream" | "camp" | "yoga" | "carmeet"
  | "parade" | "dogshow" | "flashmob" | "fishing"
  | "jam" | "crash_seen" | "pileup" | "works" | "spill" | "geyser" | "herd" | "dog" | "ball" | "cash" | "ambulance" | "chase" | "tire" | "cart" | "moose" | "fireworks"
  | "magician" | "skaters" | "premiere" | "pillows" | "robbery" | "drift" | "nitro" | "jump" | "police" | "escaped" | "busted" | "country" | "ufo" | "duck" | "penguins" | "moneytruck" | "marching" | "meteor" | "chickens" | "balloonman" | "ghost" | "monster" | "dino" | "alien";

const pick = <T>(a: T[]) => a[Math.floor(Math.random() * a.length)];

/** эмодзи и смайлики — изредка, а не в каждом сообщении */
const EMOJI = /[\p{Extended_Pictographic}\uFE0F\u200D]/gu;
const strip = (s: string) => s.replace(EMOJI, "").replace(/\s{2,}/g, " ").trim();
function decorate(text: string, mood: number) {
  const clean = strip(text);
  if (Math.random() > 0.3 || /[:;]\)|:D|:\(|:\//.test(clean)) return clean;
  const tail = mood >= 55 ? [":)", ":)", ":D", ";)", "", ""] : mood >= 30 ? [":)", "", ")"] : [":(", ":/", ""];
  return `${clean} ${pick(tail)}`;
}

interface Line {
  text: string[];
  by?: Partial<Record<PaxType, string[]>>;
  mood?: number;
  options?: Option[];
  important?: boolean;
  chance?: number;
}

const SORRY: Option[] = [
  { label: "Простите, виноват!", mood: 7, answer: "Ладно, бывает. Только аккуратнее." },
  { label: "Это он сам влез!", mood: -5, answer: "Ага, конечно…" },
  { label: "Вы целы?", mood: 6, answer: "Цел. Спасибо, что спросили." },
];

const LINES: Record<ReactKey, Line> = {
  ufo: { text: ["Тарелка! Она корову поднимает! Вы это видите?!", "Если нас тоже заберут, поездка бесплатная?"], mood: 4, important: true },
  duck: { text: ["Гигантская резиновая утка. На дороге. Я больше ничему не удивлюсь.", "Крякающая угроза на полосе!"], mood: 6, important: true },
  penguins: { text: ["Пингвины переходят дорогу! Откуда?!", "Пропустите их, они в костюмах, им на работу."], mood: 7, important: true },
  moneytruck: { text: ["Инкассаторы рассыпали деньги! Только подбирать аккуратно.", "Дождь из купюр. Лучший прогноз года."], mood: 5, important: true },
  marching: { text: ["Оркестр прямо на дороге!", "Под такой марш и стоять не скучно."], mood: 4, important: true },
  meteor: { text: ["Это метеорит?! Загадывайте желание, быстро!", "Небо падает. Я предупреждал."], mood: 2, important: true },
  chickens: { text: ["Куры сбежали! Целый отряд!", "Зачем курица перешла дорогу? Вот прямо сейчас и узнаем."], mood: 6, important: true },
  balloonman: { text: ["Продавца шаров уносит ветром!", "Он летит! Кто-нибудь, поймайте его за ботинок!"], mood: 3, important: true },
  ghost: { text: ["Держите ровно, я почти поймал!", "Ещё один в ловушке!", "Луч не скрещивать!"], mood: 3, chance: 0.9 },
  monster: { text: ["Вон он! Белый Великан! Ближе, ещё ближе!", "Он наступил на киоск! Жмите!"], mood: 2, important: true },
  dino: { text: ["Это тираннозавр! Не смотрите ему в глаза!", "Педаль в пол, он голодный!"], mood: 1, important: true },
  alien: { text: ["Они снова светят лучом! Уворачивайтесь!", "Ещё одна батарея, шеф! Мы почти у цели!"], mood: 2, chance: 0.9 },
  crash: { text: ["Мой телефон улетел под сиденье!", "У вас права настоящие?!", "Ой! Вы что творите?!", "Мы во что-то врезались!", "Моя спина!..", "Я только что видел всю свою жизнь!"], by: { party: ["Ух! Как на аттракционе… мне плохо."], vip: ["Это совершенно недопустимо."] }, mood: -16, options: SORRY, important: true },
  bump: { text: ["Кажется, мы познакомились с бордюром.", "Зубы на месте, проверяю.", "Бордюр передаёт привет.", "Потрясывает, однако.", "Ай, чуть язык не прикусил.", "Это был не «лежачий», это был «стоячий»."], mood: -4, chance: 0.7 },
  brake: { text: ["Ремень, я тебя люблю.", "Моя коробка с пирожными уехала вперёд!", "Полегче с тормозом!", "Ух, чуть носом в кресло не влетел.", "Мой кофе!"], by: { party: ["Не тормозите так… меня мутит."], careful: ["Плавнее, прошу вас!"] }, mood: -6, chance: 0.7 },
  turn: { text: ["Центробежная сила передаёт привет!", "Я теперь сижу у другой двери.", "Ого, вот это вираж.", "Держусь, держусь!", "Вы в прошлой жизни не гонщиком были?"], by: { party: ["Всё кружится…"], hurry: ["Во, вот это по-нашему!"] }, mood: -4, chance: 0.6 },
  red: {
    text: ["Там же красный был!", "Вы светофор видели?"], by: { hurry: ["Красный? Я ничего не видел. Жмите!"] }, mood: -10, important: true,
    options: [
      { label: "Задумался, извините", mood: 6, answer: "Думайте, пожалуйста, на парковке." },
      { label: "Жёлтый был!", mood: -3, answer: "Очень красный жёлтый." },
    ],
  },
  speed: { text: ["Бабушка на самокате нас не обгонит, но всё же.", "Камеры тут есть, вы в курсе?", "Мы не на гонках.", "Скорость-то приличная…", "Деревья уже сливаются!"], by: { hurry: ["Отлично, так и держите!"], careful: ["Молодой человек, сбавьте!"] }, mood: -4, chance: 0.6 },
  oncoming: { text: ["Мы по встречке едем!", "Вернитесь на свою полосу, а? ↩"], mood: -7 },
  offroad: { text: ["Это точно дорога?", "Мы по тротуару срезаем?"], by: { party: ["О, внедорожный тур!"] }, mood: -3, chance: 0.6 },
  ped: { text: ["Вы человека задели!!!"], mood: -35, options: SORRY, important: true },
  smooth: { text: ["Я чай мог бы пить, не расплескав.", "Вы точно не бывший машинист?", "Так плавно, что я сочинил стих.", "Как плавно вы водите.", "Даже задремать можно.", "Приятно ехать, честно.", "Как на корабле в штиль."], by: { vip: ["Достойный уровень вождения."] }, mood: 6 },
  rain: { text: ["Люблю, когда по крыше стучит.", "О, ливануло! Вовремя я сел в такси.", "Дождь… Дворники не подведут?"], mood: 1, important: true, options: [{ label: "Поедем аккуратно", mood: 5, request: "slower", answer: "Это правильно." }, { label: "Прорвёмся!", mood: 1 }] },
  storm: { text: ["Ничего себе гроза!", "Слышали гром? Жуть."], mood: 0, important: true },
  snow: { text: ["Всё, лепим снеговика после поездки.", "Снег пошёл! Красота.", "Крыши уже белые, смотрите."], mood: 3, important: true, options: [{ label: "Обожаю зиму", mood: 4, answer: "И я! Жаль, что скользко." }, { label: "Терпеть не могу", mood: -1, answer: "Ну, зря вы так." }] },
  fog: { text: ["Туман — хоть глаз выколи.", "Ёжика в тумане не встретим?"], mood: 0, important: true },
  clear: { text: ["Распогодилось, приятно."], mood: 2 },
  train: { text: ["О, поезд! Постоим.", "Обожаю смотреть на поезда.", "Вечно этот переезд…"], by: { hurry: ["Только не переезд! Я же опаздываю!"] }, mood: 0, important: true, options: [{ label: "Зато отдохнём", mood: 3 }, { label: "Расписание у них хуже моего", mood: 5, answer: "Ха! Это точно." }] },
  park: { text: ["Смотрите, какие ивы у пруда.", "Тут цветы посадили, красота.", "Как тут зелено. Люблю этот парк.", "Здесь утки живут, видели?", "Колесо обозрения! Сто лет не катался."], mood: 5 },
  bridge: { text: ["Ивы вдоль реки, как на открытке.", "С моста вид отличный.", "Смотрите, катер идёт!"], mood: 3, chance: 0.5 },
  night: { text: ["Ночной город — совсем другое дело.", "Фонари, огоньки… красиво."], mood: 2 },
  late: { text: ["Мы уже опаздываем…", "Долго как-то едем."], by: { hurry: ["Всё, я опоздал. Спасибо большое."] }, mood: -10, important: true },
  near: { text: ["Вон там, почти приехали.", "Уже близко — у тротуара остановите."], mood: 0 },
  honk: { text: ["Зачем сигналить-то?", "Аж вздрогнул."], mood: -3 },
  wrongway: { text: ["Навигатор вроде в другую сторону показывал…", "Мы экскурсию заказывали?"], mood: -2 },
  festival: { text: ["Фестиваль еды! Чую шашлык.", "Народу-то на фестивале!"], mood: 3, options: [{ label: "Были там?", mood: 4, answer: "Вчера. Объелся пончиками." }, { label: "Одни пробки от них", mood: -2 }] },
  market: { text: ["Ярмарка! Надо заехать за мёдом."], mood: 2 },
  concert: { text: ["Слышите? Живая музыка!"], mood: 4, options: [{ label: "Выключить радио, послушаем?", mood: 6, request: "radioOff", answer: "Да, давайте!" }, { label: "У меня своя музыка", mood: 0 }] },
  fire: { text: ["Смотрите, пожар! Хоть бы все целы.", "Ого, как дымит…"], mood: -1, important: true },
  accident: { text: ["Авария… Давайте без такого.", "Вот так и бывает, когда гоняют."], mood: -1, options: [{ label: "Поеду потише", mood: 6, request: "slower" }, { label: "У меня стаж!", mood: -2 }] },
  roadworks: { text: ["Опять всё перекопали.", "Ремонт — дело вечное."], mood: 0 },
  wedding: { text: ["Свадьба! Горько!"], mood: 5 },
  rally: { text: ["Опять митингуют. Интересно, за что?"], mood: 0 },
  marathon: { text: ["Марафон! Я бы и до кухни не добежал."], mood: 3 },
  filming: { text: ["Кино снимают! Вдруг мы в кадре?"], mood: 4 },
  icecream: { text: ["Фургон с мороженым… эх."], mood: 2 },
  camp: { text: ["Туристы прямо в городе. Уютно у них."], mood: 2 },
  yoga: { text: ["Йога на траве. Вот у кого нервы в порядке."], mood: 2 },
  carmeet: { text: ["Гляньте, сколько машин собралось!"], mood: 1 },
  parade: { text: ["Карнавал! Где моя маска?"], mood: 5 },
  dogshow: { text: ["Выставка собак! Того рыжего бы домой."], mood: 5 },
  flashmob: { text: ["Танцуют все! Может, присоединимся?"], mood: 3 },
  fishing: { text: ["Рыбаки! Ставлю на крайнего слева."], mood: 2 },
  jam: {
    text: ["Пробка на восемь баллов, не меньше.", "Пойду пешком… шучу.", "Ну всё, встали в пробку.", "Пробка… Это надолго?"], by: { hurry: ["Пробка?! Только не сейчас!"] }, mood: -3, important: true,
    options: [
      { label: "Это не от меня зависит", mood: 4, answer: "Понимаю. Не вы её устроили." },
      { label: "Расскажите пока что-нибудь", mood: 5, answer: "Легко! У меня тёща завела попугая, и он теперь копирует её." },
    ],
  },
  crash_seen: { text: ["Эвакуатор уже едет, смотрите.", "Там авария впереди, смотрите.", "Ох, машины всмятку… все живы?"], mood: -1, important: true },
  works: { text: ["Асфальт кладут. В этом веке успеют?", "Каток посреди дороги, классика."], mood: 0, important: true },
  spill: { text: ["Апельсины по всей дороге!", "Это лучший затор в моей жизни. Пахнет цитрусом!"], mood: 4, important: true },
  geyser: { text: ["Фонтан прямо из асфальта!", "Трубу прорвало! Осторожно, скользко."], mood: 2, important: true },
  herd: { text: ["Коровы?! В центре города?!", "Му-у-у! Уступите дорогу дамам."], mood: 5, important: true, options: [{ label: "Подождём", mood: 4, answer: "Конечно, пусть идут." }, { label: "Посигналить?", mood: -2, answer: "Не надо, напугаете!" }] },
  dog: { text: ["Собака! Осторожно!", "Пёсик выскочил!"], mood: -1, important: true },
  ball: { text: ["Мяч на дороге — жди ребёнка!"], mood: 0, important: true },
  cash: { text: ["Это что, мешок денег?! Вам сегодня везёт.", "Я этого не видел."], mood: 5, important: true },
  ambulance: { text: ["Скорая! Дай бог, всё обойдётся."], mood: 0, important: true },
  chase: { text: ["ПОГОНЯ! Как в кино!", "Видали?! Полиция кого-то гонит!"], mood: 2, important: true },
  tire: { text: ["Колесо! Само по себе катится!", "Кто-то потерял запаску. И, кажется, колесо."], mood: 0, important: true },
  cart: { text: ["Тележка из супермаркета сбежала на волю.", "Осторожно, тележка без водителя!"], mood: 1, important: true },
  moose: { text: ["Лось! Настоящий лось!", "Тормозите, там сохатый. Он главнее."], mood: 2, important: true },
  fireworks: { text: ["Салют! Интересно, в честь кого?", "Ого, красота какая над дорогой."], mood: 4, important: true },
  pileup: { text: ["Там целая куча машин... жесть.", "Массовая авария. Объезжать будем долго."], mood: -2, important: true },
  magician: { text: ["Смотрите, мужик висит в воздухе!", "Фокусник. Пусть так мою зарплату увеличит."], mood: 3 },
  skaters: { text: ["Скейтеры жгут. Я так только падал.", "Видели трюк? Колени хрустнули за него."], mood: 2 },
  premiere: { text: ["Красная дорожка! Может, там звезда?", "Премьера. Говорят, снова про такси."], mood: 3 },
  pillows: { text: ["Взрослые люди дерутся подушками. Хочу к ним.", "Перья по всему кварталу!"], mood: 4 },
  robbery: { text: ["Это ограбление?! Не останавливайтесь!", "Полиция уже там, поехали мимо."], mood: -2, important: true },
  drift: { text: ["Боком! Мы едем боком!", "Это был дрифт? Ещё раз! Нет, не надо.", "Вы это специально, да?"], by: { hurry: ["Красиво вошли! Так быстрее."], party: ["Шеф, меня сейчас вернёт вечеринка..."], careful: ["Молодой человек, колёса надо беречь!"] }, mood: -5 },
  nitro: { text: ["Что за кнопку вы нажали?!", "Меня вдавило в кресло.", "Это такси или ракета?"], by: { hurry: ["Да! Вот за это и плачу!"] }, mood: -3 },
  jump: { text: ["МЫ ЛЕТИМ!", "Сквозь кольцо! Я расскажу внукам.", "Приземлились... все зубы на месте."], by: { careful: ["Вы с ума сошли?! У меня торт!"], vip: ["Трюки в тариф не входили."], party: ["Ещё! Ещё раз!"] }, mood: 5, important: true },
  police: { text: ["За нами полиция! Что вы натворили?", "Мигалки сзади. Мне это не нравится."], by: { hurry: ["Только не сейчас! Уходите от них!"] }, mood: -8, important: true,
    options: [{ label: "Спокойно, сейчас оторвёмся", mood: 2, answer: "Оторвёмся?! Ну... ладно." }, { label: "Остановлюсь и всё объясню", mood: 6, answer: "Вот это разумно." }] },
  escaped: { text: ["Оторвались... Сердце сейчас выпрыгнет.", "Ушли! Только никому не говорите."], mood: 4, important: true },
  busted: { text: ["Приехали. Я тут ни при чём, офицер!", "Ну всё, штраф. Я предупреждал."], mood: -12, important: true },
  country: { text: ["Воздух! Откройте окно.", "Там ветряки крутятся, смотрите.", "Горы с белыми шапками. Хочу туда.", "Кактусы?! Мы что, в вестерне?", "Пшеница, кукуруза… есть захотелось.", "Выехали за город. Дышится-то как!", "Поля, мельницы... красота.", "Давно не был в деревне."], mood: 4, chance: 0.9 },
};

const BYE = [
  ["Это был кошмар. Жалоба уже в пути.", "Больше никогда."],
  ["Неприятная поездка.", "Так себе, если честно."],
  ["Доехали — и ладно.", "Нормально, но есть куда расти."],
  ["Хорошая поездка, спасибо!", "Всё понравилось."],
  ["Лучший водитель в городе!", "Идеально. Как на облаке."],
];

const AUTO_KEY = "driver-auto-chat";
const readAuto = () => {
  try {
    return localStorage.getItem(AUTO_KEY) !== "0";
  } catch {
    return true;
  }
};

/** не даём женщине говорить «я опоздал», а мужчине «я готова» */
const MALE = /(^|[^а-яё])я( [а-яё]+)? ([а-яё]+(ал|ял|ил|ел|ыл|ул|лся)|должен|готов|рад|уверен)(?![а-яё])/i;
const FEMALE = /(^|[^а-яё])я( [а-яё]+)? ([а-яё]+(ала|яла|ила|ела|ыла|ула|лась)|должна|готова|рада|уверена)(?![а-яё])/i;
const byGender = (lines: string[], name: string) => {
  const wrong = roleOf(name) === "woman" ? MALE : FEMALE;
  const fit = lines.filter((l) => !wrong.test(l));
  return fit.length ? fit : lines;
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
  /** говорит персонаж задания */
  story = false;
  private done = false;
  private queue: { text: string; delay: number; options?: Option[]; from?: Message["from"] }[] = [];
  private nextId = 1;
  private announced: object | null = null;
  private cooldown = 0;
  private optionsT = 0;
  private waitT = 0;
  private waited = 0;
  private trip: RideStory | null = null;
  private beat = 0;
  private beatT = 0;
  /** сюжеты, которые уже звучали, и порядочность водителя */
  seenStories: () => string[] = () => [];
  karma: () => number = () => 0;
  private said = new Map<ReactKey, number>();
  private request: { kind: RequestKind; t: number; held: number; changes: number } | null = null;
  private time = 0;
  private onMessage: (from: Message["from"], text: string, speaker: string) => void;
  private onAutoRequest: (kind: RequestKind) => void;

  constructor(onMessage: (from: Message["from"], text: string, speaker: string) => void, onAutoRequest: (kind: RequestKind) => void) {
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

  /** озвучка узнаёт о реплике заранее */
  onUpcoming: (from: Message["from"], text: string, speaker: string) => void = () => {};

  private push(from: Message["from"], text: string) {
    if (from === "pax") text = decorate(text, this.mood);
    else if (from === "me") text = strip(text);
    this.messages = [...this.messages.slice(-7), { id: this.nextId++, from, text }];
    this.onMessage(from, text, this.name);
  }

  private pax(text: string, delay = 0.7, options?: Option[]) {
    this.queue.push({ text, delay: this.pace(text, delay), options });
  }

  private pace(text: string, delay: number) {
    return 1.3 + delay + Math.min(3.2, text.length * 0.028);
  }

  /** клиент сидит в машине — только тогда реплики озвучиваются */
  get inCar() {
    return this.aboard;
  }

  /** реплика из задания: без случайной болтовни */
  narrate(speaker: string, line: string, delay = 0.3, options?: Option[]) {
    if (!this.done || this.name !== speaker) {
      this.messages = [];
      this.options = [];
      this.queue = [];
      this.name = speaker;
      this.type = "normal";
      this.mood = 70;
      this.done = true;
      this.aboard = false;
    }
    this.story = true;
    this.pax(line, delay, options);
  }

  start(order: Order) {
    this.clear();
    this.said.clear();
    this.request = null;
    this.mood = order.type === "party" ? 65 : order.type === "hurry" ? 50 : 60;
    this.name = order.name;
    this.type = order.type;
    this.trip = nextStory(this.seenStories(), roleOf(order.name) === "woman" ? "f" : "m");
    this.beat = 0;
    this.waitT = 24;
    this.waited = 0;
    this.pax(this.trip.wait[0], 0.3, [
      { label: "Уже еду!", mood: 4, answer: "Спасибо, жду." },
      { label: "Буду через пару минут", mood: 2, answer: "Хорошо, не спешите." },
    ]);
  }

  board(order: Order, weather: WeatherId, hour: number) {
    this.queue = [];
    this.options = [];
    this.aboard = true;
    this.cooldown = 12;
    this.beat = 0;
    this.beatT = 9;
    const trip = (this.trip ??= nextStory(this.seenStories(), roleOf(order.name) === "woman" ? "f" : "m"));
    const sky = weather === "rain" || weather === "storm" ? "Ну и льёт! " : weather === "snow" ? "Бр-р, снег. " : hour >= 22 || hour < 5 ? "Доброй ночи. " : "";
    const opts: Option[] = trip.replies.map((q) => ({ label: q.label, answer: q.answer, mood: q.mood }));
    if (order.type === "hurry") opts.push({ label: "Сначала долетим, потом обсудим", mood: 8, request: "faster", answer: "Вот это разговор, я как раз спешу." });
    this.pax(sky + trip.hello, 0.3, opts);
  }

  /** таксист рассказывает пассажиру о прошлом спецзадании */
  tellStory(story: string[]) {
    const believes = Math.random() < 0.5;
    const [first, ...rest] = story;
    this.queue.push({ from: "me", text: first, delay: 6 });
    this.queue.push({ text: pick(["Ну-ка, ну-ка. Рассказывайте.", "Что, правда? И что было?", "Интригуете. Слушаю."]), delay: 3 });
    for (const text of rest) this.queue.push({ from: "me", text, delay: 5 });
    this.queue.push({
      text: believes
        ? pick(["Да ладно?! У меня мурашки! Вы же теперь легенда!", "Офигеть! Я всем расскажу, что ехал с вами!", "Стоп. То есть вот на этом сиденье?! Невероятно!"])
        : pick(["Ага, конечно. И единорог вам чаевые оставил?", "Вы, случайно, не на солнце перегрелись?", "Хорошая байка. Почти поверил. Почти."]),
      delay: 3.5,
      options: believes
        ? [{ label: "Всё так и было!", mood: 8, answer: "Верю! С ума сойти." }, { label: "Это ещё что…", mood: 6, answer: "Нет, хватит, у меня сердце!" }]
        : [{ label: "Клянусь счётчиком!", mood: 5, answer: "Ну раз счётчиком… Ладно, допустим." }, { label: "Не хотите — не верьте", mood: 0, answer: "Не обижайтесь. Звучит слишком круто." }],
    });
    this.beatT = 30;
  }

  /** пассажир видел водителя в новостях */
  fan() {
    this.queue.push({ text: pick(["Постойте… это же вы из новостей! Таксист-герой!", "Я вас по телевизору видел! Можно селфи?", "Соседи не поверят: меня везёт тот самый водитель!"]), delay: 4 });
  }

  /** гудок у точки посадки */
  honkWaiting() {
    if (this.aboard || !this.name || this.queue.length) return;
    this.pax(pick(["Слышу-слышу, бегу!", "Не надо так громко, я тут!"]), 0.4);
  }

  choose(i: number) {
    const o = this.options[i];
    if (!o) return;
    this.options = [];
    this.mood = Math.max(0, Math.min(100, this.mood + o.mood));
    this.push("me", o.label);
    if (o.request) this.ask(o.request);
    if (o.answer) this.queue.unshift({ text: o.answer, delay: this.pace(o.answer, 0.4), options: o.next });
    else if (o.next) this.options = o.next;
    o.action?.();
  }

  /** ответы задания водитель даёт сам; принять или отказаться решает игрок */
  get selfAnswering() {
    return this.story && this.options.some((o) => o.score || o.forced !== undefined);
  }

  private autoChoose() {
    const all = this.options.map((o, i) => ({ o, i }));
    let c;
    if (this.story) {
      // в задании водитель отвечает так, как подсказывает его характер
      const k = this.karma();
      const side: 0 | 1 | null = k >= 12 ? 0 : k <= -12 ? 1 : null;
      const forced = all.find(({ o }) => o.forced);
      c = forced ?? (side === null ? pick(all) : all.reduce((a, b) => ((b.o.score?.[side] ?? 0) > (a.o.score?.[side] ?? 0) ? b : a)));
      this.messages = [...this.messages.slice(-7), { id: this.nextId++, from: "sys", text: side === 0 ? "Вы отвечаете по совести" : side === 1 ? "Вы отвечаете с расчётом на выгоду" : "Вы отвечаете по настроению" }];
    } else {
      // без обещаний, которые водителю придётся выполнять вручную (кроме «включить радио»)
      const easy = all.filter(({ o }) => (!o.request || o.request === "radioOn") && o.mood >= 0);
      const list = easy.length ? easy : [...all].sort((a, b) => b.o.mood - a.o.mood).slice(0, 1);
      c = this.karma() >= 12 ? list.reduce((a, b) => (b.o.mood > a.o.mood ? b : a)) : pick(list);
    }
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
    if (!line.important && (this.cooldown > 0 || this.options.length || this.queue.length || Math.random() > 0.35)) return;
    if (line.chance && Math.random() > line.chance) return;
    this.said.set(key, this.time);
    this.cooldown = 14;
    this.beatT = Math.max(this.beatT, 8);
    let mood = line.mood ?? 0;
    if (this.type === "hurry" && (key === "speed" || key === "turn")) mood = 3;
    if ((this.type === "careful" || this.type === "party") && mood < 0) mood *= 1.3;
    this.mood = Math.max(0, Math.min(100, this.mood + mood));
    this.queue = this.queue.filter((q) => !q.options);
    this.options = [];
    this.pax(pick(byGender(line.by?.[this.type] ?? [...line.text, ...(EXTRA_LINES[key] ?? []), ...(MORE_LINES[key] ?? [])], this.name)), 0.35, line.options);
  }

  finish(stars: number, tip: number) {
    this.queue = [];
    this.options = [];
    this.done = true;
    this.request = null;
    const own = this.trip ? (stars >= 4 ? this.trip.end[0] : stars <= 2 ? this.trip.end[1] : null) : null;
    this.aboard = true;
    this.push("pax", (own ?? pick(byGender([...BYE[stars - 1], ...EXTRA_BYE[stars - 1], ...MORE_BYE[stars - 1]], this.name))) + (tip > 0 ? " Вот вам на кофе." : ""));
    this.aboard = false;
    if (tip > 0) this.push("sys", `Чаевые: +${tip} ₽`);
  }

  clear() {
    this.story = false;
    this.messages = [];
    this.options = [];
    this.queue = [];
    this.name = "";
    this.typing = false;
    this.aboard = false;
    this.done = false;
    this.request = null;
    this.trip = null;
  }

  update(dt: number, ctx: { speed: number; radioOn: boolean; radioChanges: number }) {
    this.time += dt;
    this.cooldown -= dt;
    const q = this.queue[0];
    this.typing = !!q;
    if (q && q !== this.announced) {
      this.announced = q;
      this.onUpcoming(q.from ?? "pax", q.text, this.name);
    }
    if (q && !(q.options && this.options.length) && (q.delay -= dt) <= 0) {
      this.queue.shift();
      this.push(q.from ?? "pax", q.text);
      if (q.options) {
        this.options = q.options;
        this.optionsT = 20;
      }
    }
    if (this.options.length) {
      this.optionsT -= dt;
      if (this.selfAnswering && this.optionsT < 15.5) this.autoChoose();
      else if (this.auto && !this.story && this.optionsT < 15) this.autoChoose();
      else if (this.optionsT <= 0 && !this.story) this.options = [];
    }
    if (!this.name || this.done) return;

    const idle = !this.options.length && !this.queue.length;
    if (!this.aboard) {
      // переписка, пока клиент ждёт машину
      this.waited += dt;
      if (this.trip && (this.waitT -= dt) <= 0 && idle && this.waited < 120) {
        this.pax(this.waited > 55 ? "Вы там не заблудились? Я всё ещё жду." : this.trip.wait[1], 0.8);
        this.waitT = 34;
      }
      return;
    }

    // следующая часть того же сюжета — после паузы, когда прошлая договорена
    const part = this.trip?.beats[this.beat];
    if (part && idle && (this.beatT -= dt) <= 0) {
      this.beat++;
      this.beatT = 8;
      this.pax(part.say, 0.6, part.replies.map((q) => ({ label: q.label, answer: q.answer, mood: q.mood })));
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
        this.pax(pick(["О, вот так хорошо. Спасибо!", "Спасибо, то что надо."]), 0.8);
      } else if (r.t <= 0) {
        this.request = null;
        this.mood = Math.max(0, this.mood - 6);
        this.pax(pick(["Ну вот, а обещали…", "Ладно, забыли."]), 0.3);
      }
    }
  }
}

const WOMEN = /^(Анна|Мария|Елена|Алина|Вера|Галина|Ксения|Зарина|Помощница|Диктор|Ольга|Марина)/;
/** каким голосом говорит персонаж */
export const roleOf = (name: string): "driver" | "man" | "woman" | "villain" =>
  name === "Вы" ? "driver" : WOMEN.test(name) ? "woman" : /Дон|Бэтмен|Великан/.test(name) ? "villain" : "man";

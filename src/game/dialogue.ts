// Разговор с пассажиром. Реплики зависят от характера клиента и того, что происходит в дороге.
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
  | "festival" | "market" | "concert" | "fire" | "accident" | "roadworks" | "wedding" | "rally" | "marathon" | "filming" | "icecream" | "camp" | "yoga" | "carmeet";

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
  { label: "Простите, виноват!", mood: 7, answer: "Ладно, бывает. Только аккуратнее." },
  { label: "Это он сам влез!", mood: -5, answer: "Ага, конечно…" },
  { label: "Вы целы?", mood: 5, answer: "Цел. Спасибо, что спросили." },
];

const LINES: Record<ReactKey, Line> = {
  crash: { text: ["Ой! Вы что творите?!", "Мы во что-то врезались!", "Моя спина!.."], by: { party: ["Ух! Как на аттракционе… мне плохо."], vip: ["Это совершенно недопустимо."] }, mood: -16, options: SORRY, important: true },
  bump: { text: ["Бордюр передаёт привет.", "Потрясывает, однако.", "Ай, чуть язык не прикусил."], mood: -4, chance: 0.7 },
  brake: { text: ["Полегче с тормозом!", "Ух, чуть носом в кресло не влетел."], by: { party: ["Не тормозите так… меня мутит."], careful: ["Плавнее, прошу вас!"] }, mood: -6, chance: 0.7 },
  turn: { text: ["Ого, вот это вираж.", "Держусь, держусь!"], by: { party: ["Всё кружится…"], hurry: ["Во, вот это по-нашему!"] }, mood: -4, chance: 0.6 },
  red: {
    text: ["Там же красный был!", "Вы светофор видели?"], by: { hurry: ["Красный? Я ничего не видел. Жмите!"] }, mood: -10, important: true,
    options: [
      { label: "Задумался, извините", mood: 6, answer: "Думайте, пожалуйста, на парковке." },
      { label: "Жёлтый был!", mood: -3, answer: "Очень красный жёлтый." },
    ],
  },
  speed: { text: ["Мы не на гонках.", "Скорость-то приличная…"], by: { hurry: ["Отлично, так и держите!"], careful: ["Молодой человек, сбавьте!"] }, mood: -4, chance: 0.6 },
  oncoming: { text: ["Мы по встречке едем!", "Вернитесь на свою полосу, а?"], mood: -7 },
  offroad: { text: ["Это точно дорога?", "Мы по тротуару срезаем?"], by: { party: ["О, внедорожный тур!"] }, mood: -3, chance: 0.6 },
  ped: { text: ["Вы человека задели!!!"], mood: -35, options: SORRY, important: true },
  smooth: { text: ["Как плавно вы водите.", "Даже задремать можно.", "Приятно ехать, честно."], by: { vip: ["Достойный уровень вождения."] }, mood: 6 },
  rain: { text: ["О, ливануло! Вовремя я сел в такси.", "Дождь… Дворники не подведут?"], mood: 1, important: true, options: [{ label: "Поедем аккуратно", mood: 5, request: "slower", answer: "Это правильно." }, { label: "Прорвёмся!", mood: 0 }] },
  storm: { text: ["Ничего себе гроза!", "Слышали гром? Жуть."], mood: 0, important: true },
  snow: { text: ["Снег пошёл! Красота.", "Крыши уже белые, смотрите."], mood: 3, important: true, options: [{ label: "Обожаю зиму", mood: 4, answer: "И я! Жаль, что скользко." }, { label: "Терпеть не могу", mood: -1, answer: "Ну, зря вы так." }] },
  fog: { text: ["Туман — хоть глаз выколи."], mood: 0, important: true },
  clear: { text: ["Распогодилось, приятно."], mood: 2 },
  train: { text: ["О, поезд! Постоим.", "Обожаю смотреть на поезда.", "Вечно этот переезд…"], by: { hurry: ["Только не переезд! Я же опаздываю!"] }, mood: 0, important: true, options: [{ label: "Зато отдохнём", mood: 3 }, { label: "Расписание у них хуже моего", mood: 5, answer: "Ха! Это точно." }] },
  park: { text: ["Как тут зелено. Люблю этот парк.", "Здесь утки живут, видели?"], mood: 5 },
  bridge: { text: ["С моста вид отличный.", "Смотрите, катер идёт!"], mood: 3, chance: 0.5 },
  night: { text: ["Ночной город — совсем другое дело."], mood: 2 },
  late: { text: ["Мы уже опаздываем…", "Долго как-то едем."], by: { hurry: ["Всё, я опоздал. Спасибо большое."] }, mood: -10, important: true },
  near: { text: ["Вон там, почти приехали.", "Уже близко — у тротуара остановите."], mood: 0 },
  honk: { text: ["Зачем сигналить-то?", "Аж вздрогнул."], mood: -3 },
  wrongway: { text: ["Навигатор вроде в другую сторону показывал…"], mood: -2 },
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
};

/** Темы для болтовни после посадки */
const THREADS: { q: string; options: Option[] }[] = [
  {
    q: "Давно таксуете?",
    options: [
      { label: "Первый день!", mood: -2, answer: "Ой. Ну… удачи нам обоим.", next: [{ label: "Шучу, всё под контролем", mood: 6, answer: "Фух, напугали!" }, { label: "Пристегнитесь", mood: -3 }] },
      { label: "Уже много лет", mood: 4, answer: "Значит, город знаете. Где тут кофе хороший?", next: [{ label: "У площади на Тверской", mood: 6, answer: "Запишу, спасибо!" }, { label: "Я пью только из термоса", mood: 2, answer: "Экономно." }] },
    ],
  },
  {
    q: "Как вам погода сегодня?",
    options: [
      { label: "Отличная для поездок", mood: 4, answer: "Оптимист! Люблю таких." },
      { label: "Бывало и лучше", mood: 2, answer: "Это да. Зато в салоне тепло." },
      { label: "Я за дорогой слежу", mood: -2, answer: "Понял, не отвлекаю." },
    ],
  },
  {
    q: "Можно что-нибудь с музыкой сделать?",
    options: [
      { label: "Включу радио", mood: 3, request: "radioOn", answer: "О, давайте!" },
      { label: "Могу выключить", mood: 3, request: "radioOff", answer: "Тишина — тоже хорошо." },
      { label: "Нет", mood: -5, answer: "Ну ладно…" },
    ],
  },
  {
    q: "У меня кот вчера съел фикус. Целиком!",
    options: [
      { label: "И как кот?", mood: 6, answer: "Доволен. А фикус — не очень.", next: [{ label: "Купите кактус", mood: 5, answer: "Гениально. Так и сделаю!" }, { label: "Заведите второго кота", mood: 2, answer: "Чтобы они съели диван?" }] },
      { label: "Бывает", mood: 0 },
    ],
  },
  {
    q: "Вы за «Железных Бобров» болеете?",
    options: [
      { label: "Конечно!", mood: 7, answer: "Наш человек!" },
      { label: "Я за «Речников»", mood: -2, answer: "Эх. Ну, никто не идеален." },
      { label: "Не смотрю хоккей", mood: 0, answer: "Зря, в этом сезоне огонь." },
    ],
  },
  {
    q: "Говорят, такси скоро будут ездить без водителей. Не боитесь?",
    options: [
      { label: "Робот чаевые не тратит", mood: 5, answer: "Ха-ха, убедили." },
      { label: "Открою свой таксопарк", mood: 6, answer: "Вот это подход! Возьмёте меня бухгалтером?", next: [{ label: "Возьму!", mood: 4, answer: "Договорились." }, { label: "Сначала резюме", mood: 1 }] },
    ],
  },
];

const HELLO: Record<PaxType, string[]> = {
  normal: ["Здравствуйте! Нам до «{to}».", "Добрый день. {to}, пожалуйста."],
  hurry: ["Быстрее, умоляю! {to}! Я жутко опаздываю."],
  careful: ["Здравствуйте, милок. До «{to}», только не лихачьте."],
  vip: ["Добрый день. {to}. Рассчитываю на комфорт."],
  party: ["Шеф-ф! Домой! {to}… кажется."],
};

const BYE = [
  ["Это был кошмар. Жалоба уже в пути.", "Больше никогда."],
  ["Неприятная поездка.", "Так себе, если честно."],
  ["Доехали — и ладно.", "Нормально, но есть куда расти."],
  ["Хорошая поездка, спасибо!", "Всё понравилось."],
  ["Лучший водитель в городе!", "Идеально. Как на облаке."],
];

export class Dialogue {
  messages: Message[] = [];
  options: Option[] = [];
  mood = 60;
  typing = false;
  name = "";
  type: PaxType = "normal";
  private queue: { text: string; delay: number; options?: Option[] }[] = [];
  private nextId = 1;
  private cooldown = 0;
  private optionsT = 0;
  private threadT = 9;
  private threads = [...THREADS].sort(() => Math.random() - 0.5);
  private said = new Map<ReactKey, number>();
  private request: { kind: RequestKind; t: number; held: number; changes: number } | null = null;
  private time = 0;
  private onMessage: () => void;

  constructor(onMessage: () => void) {
    this.onMessage = onMessage;
  }

  private push(from: Message["from"], text: string) {
    this.messages = [...this.messages.slice(-7), { id: this.nextId++, from, text }];
    this.onMessage();
  }

  private pax(text: string, delay = 0.7, options?: Option[]) {
    this.queue.push({ text, delay, options });
  }

  start(order: Order) {
    this.messages = [];
    this.options = [];
    this.queue = [];
    this.said.clear();
    this.request = null;
    this.mood = order.type === "party" ? 65 : order.type === "hurry" ? 50 : 60;
    this.name = order.name;
    this.type = order.type;
    this.threadT = 8;
    this.threads = [...THREADS].sort(() => Math.random() - 0.5);
    this.pax(pick([`Здравствуйте! Жду вас: ${order.pickup.name}.`, `Привет, я у дороги — ${order.pickup.name}.`]), 0.5, [
      { label: "Уже еду!", mood: 4, answer: "Супер, жду." },
      { label: "Буду через пару минут", mood: 2, answer: "Хорошо." },
    ]);
  }

  board(order: Order, weather: WeatherId, hour: number) {
    this.queue = [];
    this.options = [];
    let hello = pick(HELLO[order.type]).replace("{to}", order.dropoff.name);
    if (weather === "rain" || weather === "storm") hello += " Ну и льёт!";
    else if (weather === "snow") hello += " Бр-р, снег.";
    else if (hour >= 22 || hour < 5) hello += " Поздно уже…";
    const opts: Option[] =
      order.type === "hurry"
        ? [
            { label: "Долетим!", mood: 8, request: "faster", answer: "Вот это разговор." },
            { label: "Только по правилам", mood: -3, answer: "Эх… ладно." },
          ]
        : [
            { label: "Здравствуйте! Поехали", mood: 4 },
            { label: "Пристегнитесь, пожалуйста", mood: order.type === "careful" ? 8 : 1, answer: order.type === "careful" ? "Вот это правильно." : "Уже." },
            { label: "Угу", mood: -4 },
          ];
    this.pax(hello, 0.3, opts);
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

  private ask(kind: RequestKind) {
    this.request = { kind, t: 25, held: 0, changes: -1 };
  }

  react(key: ReactKey) {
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
    this.pax(pick(line.by?.[this.type] ?? line.text), 0.35, line.options);
  }

  finish(stars: number, tip: number) {
    this.queue = [];
    this.options = [];
    this.push("pax", pick(BYE[stars - 1]) + (tip > 0 ? " Вот вам на кофе." : ""));
    if (tip > 0) this.push("sys", `Чаевые: +${tip} ₽`);
  }

  clear() {
    this.messages = [];
    this.options = [];
    this.queue = [];
    this.name = "";
    this.typing = false;
  }

  update(dt: number, ctx: { riding: boolean; speed: number; radioOn: boolean; radioChanges: number }) {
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
    if (this.options.length && (this.optionsT -= dt) <= 0) this.options = [];

    if (ctx.riding && (this.threadT -= dt) <= 0 && !this.options.length && !this.queue.length && this.cooldown <= 0) {
      const th = this.threads.pop();
      if (th) this.pax(th.q, 0.8, th.options);
      this.threadT = 22 + Math.random() * 10;
    }

    const r = this.request;
    if (r && ctx.riding) {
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

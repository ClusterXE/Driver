// Коллекционные находки: 20 предметов по всей карте, над каждым — белый луч в небо.
import * as THREE from "three";
import { makeItem, waveItem, type ItemKind } from "./items";
import { EDGES, height, pointOn } from "./map";
import { project } from "./nav";

export interface RelicDef {
  id: string;
  title: string;
  kind: ItemKind;
  /** желаемая точка; на земле притягивается к обочине ближайшей дороги */
  at: [number, number];
  /** высота крыши, если предмет наверху */
  roof?: number;
  place: string;
  story: string;
}

export const RELICS: RelicDef[] = [
  { id: "meter", title: "Первый таксометр", kind: "receipt", at: [4, 34], place: "Центр", story: "Механический таксометр 1968 года. Его первый хозяин, Аркадий Ильич, крутил ручку «свободен» с таким щелчком, что прохожие оборачивались. Говорят, он ни разу не взял лишней копейки и ни разу не вернул сдачу без шутки." },
  { id: "plate", title: "Номер «001»", kind: "plate", at: [-176, 100], place: "Жилой квартал", story: "Табличка первой машины городского таксопарка. Парк закрылся за одну ночь, а номер кто-то прибил над дверью гаража. Когда дом перекрашивали, маляр аккуратно обошёл его кистью." },
  { id: "duck", title: "Утка диспетчера", kind: "duck", at: [56, -124], place: "Старый город", story: "Диспетчер Зинаида Павловна ставила резиновую утку на пульт: если утка смотрит на водителя, ему достанется хороший заказ. Статистика это не подтверждает. Водители подтверждают все." },
  { id: "flower", title: "Засохший букет", kind: "flower", at: [128, 90], place: "Канальная", story: "Пассажир просил ехать на вокзал как можно медленнее. Он так и не решил, дарить ли цветы, и оставил их на сиденье. Через год пришла открытка: «Спасибо, что не спешили. Мы всё равно встретились»." },
  { id: "suitcase", title: "Чемодан без хозяина", kind: "suitcase", at: [188, -40], place: "Восточная", story: "Внутри три галстука, расписание поездов и фотография пустой скамейки. Чемодан четырежды сдавали в полицию, и четырежды он возвращался в такси." },
  { id: "bone", title: "Кость из котлована", kind: "bone", at: [-226, -150], place: "Холмы", story: "Строители клялись, что это динозавр. Профессор из Института времени посмотрел и сказал: «Пока нет. Но будет». Больше он ничего объяснять не стал." },
  { id: "cup", title: "Кубок ночной смены", kind: "trophy", at: [-64, 176], place: "Южная", story: "Его вручали тому, кто довёз больше всех людей между полуночью и рассветом. Последний обладатель не забрал награду: сказал, что ночью считают не поездки, а тех, кто добрался домой." },
  { id: "book", title: "Книга жалоб", kind: "book", at: [0, -176], place: "Холмовая", story: "Сорок страниц жалоб и одна благодарность на последней: водитель ждал под дождём, пока в окне бабушки не загорится свет. Именно эту страницу читают новичкам." },
  { id: "rocket", title: "Модель ракеты", kind: "rocket", at: [30, -160], roof: 9, place: "Крыша «Вертодром»", story: "Мальчик из этого дома обещал матери, что полетит выше крыши. Теперь он пилот санитарного вертолёта и иногда садится именно здесь." },
  { id: "lotus", title: "Фонарь из сада", kind: "lotus", at: [101, -150], roof: 9, place: "Крыша «Сад»", story: "Садовница с крыши зажигала его, когда расцветало что-то новое. Соседи сверяли по нему весну точнее, чем по календарю." },
  { id: "balloon", title: "Шар с вечеринки", kind: "balloon", at: [103, -95], roof: 9, place: "Крыша «Бассейн»", story: "Остался с праздника, на который гость приехал на такси с опозданием на три часа. Именно тогда все разошлись, и он познакомился с хозяйкой." },
  { id: "battery", title: "Радиолампа", kind: "bulb", at: [-42, -84], roof: 9, place: "Крыша «Антенны»", story: "Из передатчика пиратской радиостанции, которая по ночам объявляла свободные машины. Музыка, что играет в вашем приёмнике, говорят, досталась городу от неё." },
  { id: "parcel", title: "Посылка 1974 года", kind: "parcel", at: [330, -108], place: "Сосновка", story: "Адресована «тому, кто довезёт». Почта не взяла, курьеры не взяли. Внутри, по слухам, семена яблони. Сосновские сады появились подозрительно вовремя." },
  { id: "milk", title: "Молочный бидон", kind: "milk", at: [440, -134], place: "Озёрки", story: "В голодную зиму молочник из Озёрок возил его в город бесплатно. Таксисты подхватывали на тракте и передавали дальше по цепочке, от машины к машине." },
  { id: "jar", title: "Банка светлячков", kind: "jar", at: [566, -106], place: "Дальний хутор", story: "Хуторяне вешали её у ворот вместо фонаря. Светлячков давно отпустили, но банка по вечерам всё равно чуть светится, и никто не проверяет почему." },
  { id: "coin", title: "Заречный пятак", kind: "coin", at: [520, 226], place: "Заречье", story: "Плата за переправу в те времена, когда моста ещё не было. Паромщик не брал его с новобрачных и очень обижался на тех, кто притворялся новобрачными дважды." },
  { id: "pumpkin", title: "Тыква-чемпион", kind: "pumpkin", at: [400, 268], place: "Медовое", story: "Высушенная победительница сельской ярмарки. Её везли в город на заднем сиденье, пристегнув ремнём, и водитель всю дорогу разговаривал с ней вежливо." },
  { id: "extinguisher", title: "Огнетушитель лесника", kind: "extinguisher", at: [272, 216], place: "Лесной кордон", story: "Им лесник в одиночку отстоял опушку, пока с тракта не подъехали три такси с вёдрами. С тех пор в кордон водители ездят без надбавки." },
  { id: "hourglass", title: "Часы паромщика", kind: "hourglass", at: [560, -52], place: "Старый мост", story: "Песок в них пересыпается ровно столько, сколько занимает переезд через реку. С появлением метро часы стали спешить, но паромщик считает, что спешит метро." },
  { id: "map", title: "Карта без города", kind: "map", at: [590, 14], place: "Аэропортовое шоссе", story: "На ней только поля и одна просёлочная дорога с крестиком. Крестик стоит там, где сейчас центральная площадь. Подпись: «Здесь будет кому ехать»." },
];

interface Placed {
  def: RelicDef;
  x: number;
  y: number;
  z: number;
  g: THREE.Group;
  item: THREE.Group;
}

export class Relics {
  private list: Placed[] = [];
  private group = new THREE.Group();

  constructor(scene: THREE.Scene, found: string[]) {
    scene.add(this.group);
    const beamMat = (opacity: number) => new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide });
    const inner = new THREE.CylinderGeometry(0.22, 0.22, 90, 10, 1, true).translate(0, 45, 0);
    const outer = new THREE.CylinderGeometry(0.75, 0.75, 90, 14, 1, true).translate(0, 45, 0);
    const core = beamMat(0.5);
    const halo = beamMat(0.1);
    const ring = new THREE.RingGeometry(0.9, 1.25, 28).rotateX(-Math.PI / 2);
    for (const def of RELICS) {
      if (found.includes(def.id)) continue;
      let [x, z] = def.at;
      let y = def.roof ?? 0;
      if (def.roof === undefined) {
        // у края проезжей части: видно и легко подобрать
        const pr = project({ x, z });
        const e = EDGES[pr.edge];
        const p = pointOn(e, Math.max(10, Math.min(e.len - 10, pr.s)));
        x = p.x - p.dz * 4.2;
        z = p.z + p.dx * 4.2;
        y = height(x, z);
      }
      const g = new THREE.Group();
      g.position.set(x, y, z);
      const item = makeItem(def.kind, 0.7);
      const base = new THREE.Mesh(ring, beamMat(0.7));
      base.position.y = 0.25;
      g.add(new THREE.Mesh(inner, core), new THREE.Mesh(outer, halo), base, item);
      this.group.add(g);
      this.list.push({ def, x, y, z, g, item });
    }
  }

  /** подобранный в этом кадре предмет или null */
  update(t: number, car: { x: number; y: number; z: number } | null): { def: RelicDef; x: number; y: number; z: number } | null {
    for (const r of this.list) waveItem(r.item, t, r.x, 1.5);
    if (!car) return null;
    const i = this.list.findIndex((r) => Math.hypot(r.x - car.x, r.z - car.z) < 3 && Math.abs(r.y - car.y) < 2.5);
    if (i < 0) return null;
    const [r] = this.list.splice(i, 1);
    this.group.remove(r.g);
    return r;
  }

  reset(scene: THREE.Scene, found: string[]) {
    scene.remove(this.group);
    return new Relics(scene, found);
  }
}

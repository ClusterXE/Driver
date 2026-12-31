// Служба поддержки: разбор жалобы после поездки на 3и ниже.

export interface DialogOption {
  label: string;
  pick: () => void;
}

export interface Dialog {
  icon: string;
  title: string;
  lines: { from: "them" | "me" | "sys"; text: string }[];
  options: DialogOption[];
}

export interface Complaint {
  name: string;
  stars: number;
  fare: number;
  money: number;
  /** ключи нарушений из протокола поездки */
  faults: Record<string, unknown>;
}

export interface Verdict {
  /** на сколько звёзд поправить оценку */
  stars: number;
  money: number;
}

const TEXT: [string, string][] = [
  ["ped", "Водитель чуть не переехал человека! Я до сих пор в шоке."],
  ["car", "Мы врезались в другую машину. Это вообще нормально?"],
  ["red", "Он проехал на красный, будто так и надо."],
  ["harsh", "Дёргал, тормозил, крутил — меня укачало."],
  ["oncoming", "Половину пути мы ехали по встречке!"],
  ["offroad", "Вёз меня по газонам и тротуарам."],
  ["speed", "Гнал так, что я держался за ручку обеими руками."],
  ["late", "Я опоздал. Зачем такси, если пешком быстрее?"],
  ["wall", "Он обтёр бортом всё, что стояло вдоль дороги."],
];

/** show(null) — закрыть окно */
export function openSupport(c: Complaint, show: (d: Dialog | null) => void, apply: (v: Verdict) => void) {
  const fault = TEXT.find(([k]) => k in c.faults);
  const complaint = fault?.[1] ?? "Просто неприятная поездка. Ожидал большего.";
  const lines: Dialog["lines"] = [
    { from: "them", text: `Здравствуйте! Это Оля из поддержки Driver. ${c.name} оставил жалобу и оценку ${c.stars} из 5:` },
    { from: "sys", text: `«${complaint}»` },
    { from: "them", text: "Что скажете?" },
  ];
  const step = (options: DialogOption[]) => show({ icon: "", title: "Поддержка Driver", lines: [...lines], options });
  const say = (me: string, them: string) => lines.push({ from: "me", text: me }, { from: "them", text: them });
  const end = (v: Verdict, summary: string) => {
    apply(v);
    lines.push({ from: "sys", text: summary });
    step([{ label: "Закрыть обращение", pick: () => show(null) }]);
  };
  const comp = Math.min(Math.max(0, c.money), Math.round((c.fare * 0.4) / 10) * 10);
  const excuse = () => {
    const fair = !fault || fault[0] === "late";
    step([
      {
        label: "Были пробки и погода, посмотрите трек поездки",
        pick: () => {
          if (fair || Math.random() < 0.45) {
            say("Посмотрите трек: были пробки и погода.", "Вижу, действительно было непросто. Оценку поднимаем :)");
            end({ stars: 1, money: 0 }, "Жалоба частично отклонена: +1 к оценке");
          } else {
            say("Посмотрите трек: были пробки и погода.", "Посмотрела. Трек говорит не в вашу пользу...");
            end({ stars: 0, money: 0 }, "Оценка осталась без изменений");
          }
        },
      },
      {
        label: "Вы правы, это моя ошибка. Буду аккуратнее",
        pick: () => {
          say("Вы правы, это моя ошибка.", "Спасибо за честность. На первый раз смягчим оценку.");
          end({ stars: 1, money: 0 }, "Предупреждение без штрафа: +1 к оценке");
        },
      },
    ]);
  };
  step([
    {
      label: "Мне очень жаль. Можно всё объяснить?",
      pick: () => {
        say("Мне очень жаль. Можно всё объяснить?", "Конечно, слушаю вас.");
        excuse();
      },
    },
    ...(comp > 0
      ? [{
          label: `Вернуть клиенту ${comp} ₽ в качестве извинения`,
          pick: () => {
            say("Давайте вернём часть денег.", "Отличный жест! Клиент уже согласился переписать отзыв.");
            end({ stars: 2, money: -comp }, `Компенсация ${comp} ₽: +2 к оценке`);
          },
        }]
      : []),
    {
      label: "Клиент всё выдумал!",
      pick: () => {
        say("Клиент всё выдумал!", "Хм. У нас есть запись с регистратора. Вы уверены?");
        step([
          {
            label: "Уверен. Проверяйте запись",
            pick: () => {
              const win = !fault || Math.random() < 0.2;
              say("Уверен, проверяйте.", win ? "Проверила: нарушений нет. Извините за беспокойство!" : "Проверила. На записи всё видно...");
              if (win) end({ stars: 2, money: 0 }, "Жалоба отклонена: +2 к оценке");
              else end({ stars: 0, money: -Math.min(300, Math.max(0, c.money)) }, "Штраф за ложную информацию: −300 ₽");
            },
          },
          {
            label: "Ладно, погорячился. Извините",
            pick: () => {
              say("Ладно, погорячился.", "Бывает. Закрываем обращение, оценка остаётся.");
              end({ stars: 0, money: 0 }, "Обращение закрыто");
            },
          },
        ]);
      },
    },
    {
      label: "Не нравится — пусть ходит пешком",
      pick: () => {
        say("Пусть ходит пешком.", "Я передам это руководству. Дословно.");
        end({ stars: 0, money: -Math.min(500, Math.max(0, c.money)) }, "Штраф за грубость: −500 ₽");
      },
    },
  ]);
}

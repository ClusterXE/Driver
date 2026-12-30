# Driver

Такси sim tycoon в изометрии: заказы, навигатор в смартфоне, пассажиры, которые разговаривают,
живой low poly город с погодой и сменой суток, гараж и свой таксопарк.

`npm install && npm run build` → `dist/index.html` (один самодостаточный файл, ~19 МБ).

## Управление
| Клавиши | Действие |
|---|---|
| WASD / стрелки | езда; в режиме «Повороты» — выбор направления (A / W / D) |
| Пробел, H | ручник, сигнал |
| 1 2 3 | ответы пассажиру |
| Q, Tab, Enter | приложения телефона, увеличить телефон, принять / закрыть |
| T, C (или колесо) | режим управления, масштаб |
| M, N, Esc | радио, следующая станция, пауза |
| B | бизнес, прокачка, машины, водители |

## Структура
- `src/game/map.ts` — карта: граф дорог, река, канал, железная дорога, парки, дворы, рельеф, светофоры
- `src/game/nav.ts` — маршруты, полосы, сторона посадки, манёвры
- `src/game/city.ts` — построение 3D-города
- `src/game/engine.ts` — вождение, автопилот, оценка, поездки, tycoon
- `src/game/dialogue.ts` — реплики пассажира
- `src/game/incidents.ts` — пробки, аварии, сюрпризы на дороге
- `src/game/landmarks.ts` — достопримечательности
- `src/game/preview.ts`, `components/Shop.tsx` — tycoon-карточки с 3D-объектами
- `src/game/events.ts`, `crowd.ts`, `traffic.ts` — события, люди, транспорт, поезд

## Ассеты
Игра использует уже сжатые копии из `src/assets/`:
- `cityvale.json`, `textures.webp` — CityVale Free Starter Pack (pizzadoggy.itch.io)
- `radio/*.mp3` — Cozy Tunes (pizzadoggy.itch.io), станция «Cozy FM»
- `models.json`, `citybits_texture.png` — KayKit City Builder Bits, CC0 (`KAYKIT_LICENSE.txt`)

Исходные паки лежат в `assets-src/` и в сборку не попадают. Чтобы репозиторий тоже весил
меньше 100 МБ, их можно удалить (`git rm -r assets-src`). Пересобрать сжатые копии:

```
npm i --no-save sharp ffmpeg-static
node scripts/convert-assets.mjs assets-src/CityVale_Free_Starter_v2_GLTF "assets-src/Cozy Tunes/Audio/Music"
```

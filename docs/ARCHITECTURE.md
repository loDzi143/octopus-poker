# Octopus Poker — архитектура

## Структура приложения

```
src/
  App.tsx                 маршрутизация: главная · создание комнаты · комната (?room=<код>)
  pages/                  Home, CreateRoom, RoomPage (вход по приглашению, восстановление сессии)
  components/
    ui/                   дизайн-система: Button, Field/Input/Select, Segmented, Switch, Modal,
                          Dropdown, Tooltip, Toast, Badge, Avatar, Skeleton, Spinner, ConfirmModal
    brand/                логотип, процедурные щупальца, иллюстрации, empty states, загрузчик
    room/                 TopBar, Table/Seat (стол), Hand (карты), Results, Participants, History,
                          Settings, Profile (аватарки), Reactions
  hooks/                  useRoom (подписка, heartbeat, присутствие), useTheme
  lib/
    backend/types.ts      контракт Backend — единственная точка связи UI с сервером
    backend/server.ts     авторитетная логика (права, скрытие голосов, автооткрытие, смена ведущего)
    backend/local.ts      локальный адаптер: localStorage + BroadcastChannel (синхронизация вкладок)
    scales.ts, stats.ts   шкалы и статистика (среднее, медиана, мин/макс, группировка)
    avatars.ts            22 SVG-аватарки из src/assets/avatars, подбор без повторов
supabase/migrations/      PostgreSQL-схема, RLS, RPC, Storage, Realtime
```

## Схема БД

| Таблица | Назначение | Ключевые ограничения |
| --- | --- | --- |
| `rooms` | комната и настройки (шкала, политики, автооткрытие) | FK на владельца и текущий раунд (deferrable) |
| `participants` | участники, роль, право открывать карты, присутствие | один живой участник на `user_id` в комнате; один владелец |
| `rounds` | раунды: тема, статус, итоговая оценка | `unique(room_id, number)`; одновременно один открытый раунд в комнате |
| `votes` | значения голосов (`null` = пас) | PK `(round_id, participant_id)`; RLS скрывает чужие до открытия |
| `vote_markers` | факт голосования без значения | публичен для участников комнаты |
| `room_invitations` | коды приглашений, отзыв/истечение | один активный код на комнату |

## Синхронизация

- **Состояние комнаты**: Supabase Realtime `postgres_changes` по `rooms/participants/rounds/vote_markers` (фильтр `room_id`), с RLS. На любое событие клиент перечитывает снимок комнаты — голоса других участников приходят только после `status = 'revealed'`.
- **Присутствие**: heartbeat-RPC каждые 8 с (`active`/`away`/`offline` на `pagehide`). Онлайн = `last_seen_at` моложе 25 с. Heartbeat заодно проверяет автооткрытие, если кто-то отключился.
- **Владелец отключился**: через 30 с ведущим автоматически становится онлайн-модератор (или самый давний участник) и получает права на открытие карт и настройки до возвращения владельца.
- **Восстановление сессии**: анонимная сессия Supabase Auth хранится в браузере; `join_room` с той же сессией возвращает существующее место. Локально сессия хранится в `sessionStorage` (вкладка) и `localStorage` («Продолжить как…»).
- **Реакции**: отдельный приватный broadcast-канал `room:<id>`. Публикует только RPC `send_reaction` (автор не подделывается), ничего не хранится — при переподключении старые анимации не воспроизводятся; клиент дополнительно отбрасывает события старше 4 с.

## Подключение Supabase

1. Примените `supabase/migrations/*.sql` (SQL Editor или `supabase db push`), включите Anonymous Sign-ins.
2. Реализуйте `createSupabaseBackend()` по контракту `Backend` (RPC ↔ методы 1:1) и выберите его в `src/lib/backend/index.ts`.
3. UI менять не требуется.

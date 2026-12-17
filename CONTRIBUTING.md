# Како работиме заедно

Правила за Иво и Константин, за кодот да биде уреден и секој да може да покаже што направил.

## 1. Никогаш директно на `master`

`master` секогаш мора да работи (од него Netlify автоматски го објавува демото на https://viralnet-mk.netlify.app). Секоја промена оди преку своја гранка и pull request.

```bash
git checkout master
git pull
git checkout -b feat/lab-export-pdf     # нова гранка за задачата
# ... работа ...
git add .
git commit -m "feat(lab): export results as PDF"
git push -u origin feat/lab-export-pdf
```

Потоа на GitHub: **Compare & pull request**.

## 2. Имиња на гранки

| Префикс | За што |
| --- | --- |
| `feat/` | нова функционалност |
| `fix/` | поправка на грешка |
| `docs/` | документација |
| `refactor/` | подобрување на код без нова функционалност |

## 3. Commit пораки (Conventional Commits)

```
feat(command): add field hospitals policy
fix(lab): keep pinned scenarios after language switch
docs: update API table
```

Формат: `тип(дел): што е направено` — на англиски, кратко, во сегашно време.

## 4. Pull request

1. Пополни го шаблонот (што, слики, како да се тестира).
2. `npm test` мора да поминува (CI го проверува автоматски).
3. **Другиот член го прегледува** и одобрува. Без одобрување нема merge.
4. Merge со **Squash and merge**, па избриши ја гранката.

## 5. Кој што поседува

| Дел | Сопственик |
| --- | --- |
| `packages/engine`, `features/lab`, `apps/server`, база, CI | Иво |
| `features/command`, multiplayer, најава, админ | Константин |
| дизајн систем (`styles.css`), `features/landing`, тестови | заедно |

Можеш да менуваш и туѓ дел, но тогаш сопственикот мора да го прегледа PR-от.

## 6. Текст во апликацијата

Секој текст што го гледа корисникот оди во `apps/web/src/app/core/i18n/dictionary.ts`, **и на македонски и на англиски**. Во шаблонот: `{{ 'my.key' | t }}`.

## 7. Задачи

Секое барање од спецификацијата (FR-01 … FR-18) е Issue на GitHub, доделено на еден член. PR-от го затвора со `Closes #broj`.

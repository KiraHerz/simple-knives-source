# Как восстановить Simple Knives

В закрытом репозитории [simple-knives-source](https://github.com/KiraHerz/simple-knives-source) сохранены рабочие файлы на 18 декабря 2026 года. [Публичный сайт](https://kiraherz.github.io/simple-knives/) размещён отдельно в [simple-knives](https://github.com/KiraHerz/simple-knives).

Для работы без скачивания откройте [инструкцию по сборке и публикации](README.md). Ниже описано восстановление исходной копии. Для неё используйте [снимок от 18 декабря](https://github.com/KiraHerz/simple-knives-source/tree/047dc849490a80a35cd981a22491a66e04196deb). Контрольные суммы относятся к этому снимку.

## Открыть сайт

Скачайте исходный снимок через Code → Download ZIP и распакуйте архив. Откройте `dist/index.html` в браузере. Внутри есть изображения, шрифты и скрипты. Подключение к интернету для просмотра не требуется.

## Вернуться к работе

Ветка `main` повторяет структуру папки проекта. В `assets/` находятся оригиналы графики. В `src/` хранятся вёрстка, стили и код анимаций. Геометрия ножа и деталей рукояти создаётся в `src/sculpture.js` и `src/section.js`. Подробное описание есть в [README.md](README.md).

Для восстановления вместе с историей клонируйте репозиторий в новую папку. Для доступа нужен аккаунт с правами на этот закрытый репозиторий.

```sh
git clone https://github.com/KiraHerz/simple-knives-source.git simple-knives
cd simple-knives
git switch --detach 047dc849490a80a35cd981a22491a66e04196deb
```

Установите Node.js 24. В папке проекта выполните следующие команды. В Windows PowerShell можно использовать `npm.cmd` вместо `npm`.

```sh
npm ci
npm run build
npm start
```

Откройте [локальную версию](http://127.0.0.1:4186/). Сборка заменяет `dist/index.html`. Команда `npm ci` устанавливает зависимости по `package-lock.json`. Служебные каталоги `node_modules/` и `.cache/` в копию не входят.

## Проверить копию до пересборки

Файл `SHA256SUMS` содержит контрольные суммы всех 33 файлов исходной папки. В PowerShell из корня проекта можно проверить их так.

```powershell
Get-Content -LiteralPath SHA256SUMS | ForEach-Object {
  $expected, $file = $_ -split '  ', 2
  if ((Get-FileHash -LiteralPath $file -Algorithm SHA256 -ErrorAction Stop).Hash -ne $expected) {
    throw "Не совпадает контрольная сумма $file"
  }
}
```

Ветка [history/simple-knives-github](https://github.com/KiraHerz/simple-knives-source/tree/history/simple-knives-github) хранит историю публикации на дату копии. В публичном репозитории в корне ветки `main` лежат только содержимое `dist/` и файл `.nojekyll`. Изменения в закрытом репозитории не обновляют публичный сайт автоматически.

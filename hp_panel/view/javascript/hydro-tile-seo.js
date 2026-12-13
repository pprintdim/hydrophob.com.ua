/* SEO плитки галереї — спільне для групи Hydrophob.
 *
 * Самі тексти живуть у прихованих полях плитки (по одному на мову й поле),
 * тож зберігаються звичайним сабмітом форми разом із рештою модуля. Олівець
 * лише відкриває вікно, де їх зручно заповнити: вкладка на мову, поля
 * всередині. Набір полів не зашитий — беремо той, що є в розмітці плитки.
 *
 * Розмітка, яку чекає скрипт:
 *   <button data-tile-seo>…</button>
 *   <input type="hidden" data-seo="alt" data-seo-lang="1" name="items[0][alt][1]">
 *
 * Назви мов і підписи полів приходять зі сторінки:
 *   window.hydroSeoLangs  = [{id: 1, name: 'Українська'}, …];
 *   window.hydroSeoLabels = {alt: '…', title: '…', description: '…', …};
 */
(function () {
    'use strict';

    var ORDER = ['alt', 'title', 'description'];

    var TEXTS = {
        heading: 'SEO зображення',
        save: 'Готово',
        cancel: 'Скасувати',
        alt: 'Альтернативний текст (alt)',
        title: 'Підказка (title)',
        description: 'Опис',
        alt_hint: 'Що зображено — читає пошук і екранні читалки.',
        title_hint: 'Спливає при наведенні; можна лишити порожнім.',
        description_hint: 'Для відео йде в розмітку VideoObject.',
        second: 'Кадр для постера, с',
        second_hint: 'Постер відео ріжеться з самого ролика на цій секунді. Порожньо — перша секунда.'
    };

    function text(key) {
        var custom = window.hydroSeoLabels || {};

        return custom[key] || TEXTS[key] || key;
    }

    function langName(id) {
        var list = window.hydroSeoLangs || [];

        for (var i = 0; i < list.length; i++) {
            if (String(list[i].id) === String(id)) return list[i].name;
        }

        return id;
    }

    // мовні поля плитки: {alt: {1: input, 3: input}, …}
    function collect(tile) {
        var map = {};

        tile.querySelectorAll('[data-seo]').forEach(function (input) {
            var key = input.getAttribute('data-seo');
            var lang = input.getAttribute('data-seo-lang') || '0';

            if (!map[key]) map[key] = {};

            map[key][lang] = input;
        });

        return map;
    }

    // поля, спільні для всіх мов (секунда кадру для постера)
    function collectPlain(tile) {
        var list = [];

        tile.querySelectorAll('[data-seo-plain]').forEach(function (input) {
            list.push({ key: input.getAttribute('data-seo-plain'), input: input });
        });

        return list;
    }

    function keysOf(map) {
        var keys = Object.keys(map);

        keys.sort(function (a, b) {
            var ia = ORDER.indexOf(a);
            var ib = ORDER.indexOf(b);

            return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
        });

        return keys;
    }

    function langsOf(map) {
        var seen = {};
        var list = [];

        keysOf(map).forEach(function (key) {
            Object.keys(map[key]).forEach(function (lang) {
                if (seen[lang]) return;

                seen[lang] = true;
                list.push(lang);
            });
        });

        return list;
    }

    // олівець світиться, коли альт (або перше поле) уже заповнений
    function mark(tile) {
        var pencil = tile.querySelector('[data-tile-seo]');

        if (!pencil) return;

        var filled = false;

        tile.querySelectorAll('[data-seo="alt"]').forEach(function (input) {
            if (input.value.trim()) filled = true;
        });

        pencil.classList.toggle('is-filled', filled);
    }

    function markAll() {
        document.querySelectorAll('.hydro-tile').forEach(mark);
    }

    var box = null;

    function build() {
        if (box) return box;

        box = document.createElement('div');
        box.className = 'hydro-seo';
        box.hidden = true;
        box.innerHTML =
            '<div class="hydro-seo__box" role="dialog" aria-modal="true">' +
                '<div class="hydro-seo__head">' +
                    '<p class="hydro-seo__title" data-seo-heading></p>' +
                    '<button type="button" class="hydro-seo__close" data-seo-close aria-label="&times;">&times;</button>' +
                '</div>' +
                '<div class="hydro-seo__body">' +
                    '<div data-seo-plain-fields></div>' +
                    '<ul class="hydro-seo__langs" data-seo-langs></ul>' +
                    '<div data-seo-fields></div>' +
                '</div>' +
                '<div class="hydro-seo__foot">' +
                    '<button type="button" class="btn btn-default" data-seo-close></button>' +
                    '<button type="button" class="btn btn-primary" data-seo-save></button>' +
                '</div>' +
            '</div>';

        document.body.appendChild(box);

        box.addEventListener('click', function (event) {
            if (event.target === box || event.target.closest('[data-seo-close]')) close();
            if (event.target.closest('[data-seo-save]')) save();
        });

        document.addEventListener('keydown', function (event) {
            if (!box.hidden && event.key === 'Escape') close();
        });

        return box;
    }

    var current = null;
    var draft = null;
    var active = null;

    function close() {
        if (box) box.hidden = true;

        current = null;
        draft = null;
    }

    /* Значення правимо в чернетці, а в поля форми переносимо лише на
       «Готово» — тоді «Скасувати» справді нічого не змінює. */
    function save() {
        if (!current || !draft) return;

        stash();

        var map = collect(current);

        keysOf(map).forEach(function (key) {
            Object.keys(map[key]).forEach(function (lang) {
                map[key][lang].value = (draft[key] && draft[key][lang]) || '';
            });
        });

        collectPlain(current).forEach(function (row) {
            var field = box.querySelector('[data-seo-plain-input="' + row.key + '"]');

            if (field) row.input.value = field.value;
        });

        mark(current);
        close();
    }

    // те, що набрано на відкритій вкладці, — у чернетку
    function stash() {
        if (!draft || active === null) return;

        box.querySelectorAll('[data-seo-input]').forEach(function (input) {
            var key = input.getAttribute('data-seo-input');

            if (!draft[key]) draft[key] = {};

            draft[key][active] = input.value;
        });
    }

    function fields(map) {
        var wrap = box.querySelector('[data-seo-fields]');

        wrap.innerHTML = '';

        keysOf(map).forEach(function (key) {
            var row = document.createElement('div');
            row.className = 'hydro-seo__field';

            var label = document.createElement('label');
            label.textContent = text(key);

            var input;

            if (key === 'description') {
                input = document.createElement('textarea');
                input.rows = 3;
            } else {
                input = document.createElement('input');
                input.type = 'text';
            }

            input.className = 'form-control';
            input.setAttribute('data-seo-input', key);
            input.value = (draft[key] && draft[key][active]) || '';

            row.appendChild(label);
            row.appendChild(input);

            var hint = text(key + '_hint');

            if (hint && hint !== key + '_hint') {
                var note = document.createElement('span');
                note.className = 'hydro-seo__hint';
                note.textContent = hint;
                row.appendChild(note);
            }

            wrap.appendChild(row);
        });
    }

    function open(tile) {
        var map = collect(tile);
        var langs = langsOf(map);

        if (!langs.length && !collectPlain(tile).length) return;

        build();

        current = tile;
        draft = {};

        keysOf(map).forEach(function (key) {
            draft[key] = {};

            Object.keys(map[key]).forEach(function (lang) {
                draft[key][lang] = map[key][lang].value;
            });
        });

        var caption = tile.querySelector('[data-media-caption]');

        box.querySelector('[data-seo-heading]').textContent =
            text('heading') + (caption && caption.textContent ? ' — ' + caption.textContent : '');

        box.querySelectorAll('[data-seo-close]').forEach(function (button) {
            if (button.classList.contains('btn')) button.textContent = text('cancel');
        });

        box.querySelector('[data-seo-save]').textContent = text('save');

        var plain = box.querySelector('[data-seo-plain-fields]');

        plain.innerHTML = '';

        collectPlain(tile).forEach(function (row) {
            var wrap = document.createElement('div');
            wrap.className = 'hydro-seo__field';

            var label = document.createElement('label');
            label.textContent = text(row.key);

            var field = document.createElement('input');
            field.type = 'text';
            field.className = 'form-control';
            field.setAttribute('data-seo-plain-input', row.key);
            field.value = row.input.value;
            field.placeholder = row.input.getAttribute('placeholder') || '';

            wrap.appendChild(label);
            wrap.appendChild(field);

            var note = text(row.key + '_hint');

            if (note && note !== row.key + '_hint') {
                var hint = document.createElement('span');
                hint.className = 'hydro-seo__hint';
                hint.textContent = note;
                wrap.appendChild(hint);
            }

            plain.appendChild(wrap);
        });

        var tabs = box.querySelector('[data-seo-langs]');

        tabs.innerHTML = '';

        langs.forEach(function (lang) {
            var li = document.createElement('li');
            var button = document.createElement('button');

            button.type = 'button';
            button.textContent = langName(lang);
            button.setAttribute('data-seo-lang-tab', lang);

            li.appendChild(button);
            tabs.appendChild(li);
        });

        tabs.onclick = function (event) {
            var tab = event.target.closest('[data-seo-lang-tab]');

            if (!tab) return;

            stash();
            show(tab.getAttribute('data-seo-lang-tab'), map);
        };

        active = null;

        if (langs.length) show(langs[0], map);

        box.hidden = false;

        var first = box.querySelector('[data-seo-input]');

        if (first) first.focus();
    }

    function show(lang, map) {
        active = lang;

        box.querySelectorAll('[data-seo-lang-tab]').forEach(function (tab) {
            tab.classList.toggle('is-active', tab.getAttribute('data-seo-lang-tab') === String(lang));
        });

        fields(map);
    }

    document.addEventListener('click', function (event) {
        var pencil = event.target.closest('[data-tile-seo]');

        if (!pencil) return;

        event.preventDefault();
        event.stopPropagation();

        var tile = pencil.closest('.hydro-tile');

        if (tile) open(tile);
    });

    // плитку могли додати або перемалювати — підсвітку перечитуємо
    document.addEventListener('hydro:media-change', markAll);
    document.addEventListener('click', function (event) {
        if (event.target.closest('[data-repeater-add]')) setTimeout(markAll, 0);
    });

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', markAll);
    } else {
        markAll();
    }
})();

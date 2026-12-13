/* ===== Сторінка чекауту hydrophob.net.ua (checkout/hydro_checkout) =====
 * Кошик читається з того самого localStorage ('hydrophob_cart'), що й на головній.
 * Логіка адаптована з catalog/view/theme/default/javascript/hydrophob.js (крокова форма
 * попапу кошика), винесена в окрему сторінку: список товарів -> контактні дані + доставка
 * (НП/Meest через checkout/novaposhta і checkout/meest, Укрпошта — місто з НП + ручне відділення)
 * -> перевірка -> сабміт у api/order.php.
 */
document.addEventListener('DOMContentLoaded', function () {
    var cfg = window.HYDRO_CHECKOUT || {};

    /* ---- Тост замість alert() ---- */
    if (!window.hpToast) {
        window.hpToast = function (msg, type) {
            var box = document.getElementById('hp-toast-box');
            if (!box) {
                box = document.createElement('div');
                box.id = 'hp-toast-box';
                box.setAttribute('style', 'position:fixed;top:16px;right:16px;left:16px;max-width:380px;margin-left:auto;z-index:100000;display:flex;flex-direction:column;gap:8px;pointer-events:none');
                document.body.appendChild(box);
            }
            var t = document.createElement('div');
            t.setAttribute('role', 'alert');
            t.textContent = msg;
            t.setAttribute('style', 'padding:12px 16px;border-radius:8px;color:#fff;font-size:14px;line-height:1.4;box-shadow:0 4px 16px rgba(0,0,0,.25);transition:opacity .3s;pointer-events:auto;background:' + (type === 'success' ? '#2e7d32' : '#c62828'));
            box.appendChild(t);
            setTimeout(function () {
                t.style.opacity = '0';
                setTimeout(function () { t.remove(); }, 300);
            }, 5000);
        };
    }

    /* ---- Хедер: бургер-меню + перемикач мови (дублікат мінімальної логіки з hydrophob.js,
       щоб не тягнути на цю сторінку код, завʼязаний на елементи головної, яких тут нема). ---- */
    var headerBurger = document.querySelector('.header__burger');
    var headerMenu = document.querySelector('.header__menu');
    if (headerBurger && headerMenu) {
        headerBurger.addEventListener('click', function () {
            headerMenu.classList.toggle('active');
        });
    }
    document.querySelectorAll('.header__lang-selected').forEach(function (langSelected) {
        var langBlock = langSelected.closest('.header__lang');
        langSelected.addEventListener('click', function (e) {
            e.preventDefault();
            langBlock.classList.toggle('active');
        });
        document.addEventListener('click', function (e) {
            if (!langBlock.contains(e.target)) langBlock.classList.remove('active');
        });
    });

    var page = document.querySelector('.checkoutPage');
    if (!page) return;

    var productsBlock = page.querySelector('.cart__products-block');
    var productsNumber = page.querySelector('.cart__products-number');
    var totals = page.querySelectorAll('.cart__products-bottom .cart__products-total p:last-child');
    var contents = Array.from(page.querySelectorAll('.cart-content'));
    var bottoms = Array.from(page.querySelectorAll('.cart-bottom'));
    var nextButtons = page.querySelectorAll('.cart__next');
    var backButtons = page.querySelectorAll('.cart__back');

    var PRODUCTS = [];
    var cart = [];
    try {
        cart = JSON.parse(localStorage.getItem('hydrophob_cart')) || [];
    } catch (e) { cart = []; }

    // Порожній кошик на сторінці чекауту робити нічого — повертаємо на головну.
    if (!cart.length) {
        window.location.href = cfg.homeUrl || '/';
        return;
    }

    function pv(field) {
        if (field === null || field === undefined) return '';
        if (typeof field !== 'object') return field;
        return field.UA !== undefined ? field.UA : field;
    }

    function cartTotal() {
        return cart.reduce(function (sum, item) {
            var p = getProduct(item.id);
            return p ? sum + p.price * item.qty : sum;
        }, 0);
    }

    function getProduct(id) {
        return PRODUCTS.find(function (p) { return p.id === id; });
    }

    function saveCart() {
        localStorage.setItem('hydrophob_cart', JSON.stringify(cart));
    }

    /* ---- GA4: begin_checkout / add_shipping_info / add_payment_info (helpers з hydrophob.js) ---- */
    function trackCheckout(name, extra) {
        if (!window.hydroTrack || !window.hydroCartPayload) return;
        var payload = window.hydroCartPayload(cart, PRODUCTS);
        if (!payload.items.length) return;
        Object.keys(extra || {}).forEach(function (k) { payload[k] = extra[k]; });
        window.hydroTrack(name, payload);
    }
    var beginCheckoutSent = false;

    function plural(n) {
        var forms = ['товар', 'товари', 'товарів'];
        var mod10 = n % 10, mod100 = n % 100;
        if (mod10 === 1 && mod100 !== 11) return forms[0];
        if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return forms[1];
        return forms[2];
    }

    function renderCart() {
        productsBlock.innerHTML = '';
        cart.forEach(function (item) {
            var p = getProduct(item.id);
            if (!p) return;
            var el = document.createElement('div');
            el.className = 'cart__products-item';
            el.dataset.id = p.id;
            el.innerHTML =
                '<div class="cart__products-image"><img src="' + p.image + '" alt=""></div>' +
                '<div class="cart__products-content">' +
                    '<h3 class="cart__products-title">' + pv(p.title) + '</h3>' +
                    '<p class="cart__products-descr">' + pv(p.descr) + '</p>' +
                    '<p class="cart__products-volume">Об’єм <span>' + (pv(p.volume) || '—') + '</span></p>' +
                    '<div class="cart__products-info">' +
                        '<p class="cart__products-avaliable">' + (p.available ? 'Є в наявності' : 'Немає в наявності') + '</p>' +
                        '<div class="cart__products-quantity">' +
                            '<button class="quantity-minus" type="button"></button>' +
                            '<input class="quantity-input" type="number" value="' + item.qty + '" min="1" max="100">' +
                            '<button class="quantity-plus" type="button"></button>' +
                        '</div>' +
                        '<p class="cart__products-price"><span>' + (p.price * item.qty) + '</span> грн</p>' +
                    '</div>' +
                '</div>' +
                '<button class="cart__products-delete" type="button">' +
                    '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20" fill="none">' +
                        '<path d="M17.0098 5.51758L12.1465 10.3789L17.0078 15.2402L15.2402 17.0088L10.3789 12.1465L5.51855 17.0078L3.75098 15.2402L8.61133 10.3789L3.75 5.51758L5.51758 3.75L10.3789 8.61133L15.2422 3.75L17.0098 5.51758Z" fill="#161616"/>' +
                    '</svg>' +
                '</button>';
            productsBlock.appendChild(el);
        });

        var count = cart.reduce(function (n, item) { return n + item.qty; }, 0);
        productsNumber.textContent = count + ' ' + plural(count);

        // порожній кошик на цій сторінці більше нема сенсу тримати відкритим
        if (count === 0) {
            window.location.href = cfg.homeUrl || '/';
            return;
        }

        var total = cartTotal();
        totals.forEach(function (el) { el.textContent = total + ' грн'; });

        if (checkItems1.length >= 3) {
            checkItems1[0].textContent = cart.map(function (item) {
                var p = getProduct(item.id);
                return p ? pv(p.title) : '';
            }).filter(Boolean).join(', ') || '—';
            checkItems1[1].textContent = count;
            checkItems1[2].textContent = total + ' грн';
        }
    }

    fetch(cfg.productsUrl || 'index.php?route=extension/module/catalog_api/products')
        .then(function (r) { return r.json(); })
        .then(function (list) {
            PRODUCTS = list;
            cart = cart.filter(function (item) { return PRODUCTS.some(function (p) { return p.id === item.id; }); });
            if (!cart.length) { window.location.href = cfg.homeUrl || '/'; return; }
            renderCart();
            // відкриття сторінки чекауту з товарами в кошику = початок оформлення (раз за візит)
            if (!beginCheckoutSent) { beginCheckoutSent = true; trackCheckout('begin_checkout'); }
        })
        .catch(function () { PRODUCTS = []; });

    productsBlock.addEventListener('click', function (e) {
        var itemEl = e.target.closest('.cart__products-item');
        if (!itemEl) return;
        var id = itemEl.dataset.id;
        var input = itemEl.querySelector('.quantity-input');
        var item = cart.find(function (i) { return i.id === id; });
        if (!item) return;
        if (e.target.closest('.quantity-plus')) {
            item.qty = Math.min(item.qty + 1, 100);
        } else if (e.target.closest('.quantity-minus')) {
            item.qty = Math.max(item.qty - 1, 1);
        } else if (e.target.closest('.cart__products-delete')) {
            cart = cart.filter(function (i) { return i.id !== id; });
        }
        saveCart();
        renderCart();
    });
    productsBlock.addEventListener('change', function (e) {
        if (!e.target.classList.contains('quantity-input')) return;
        var itemEl = e.target.closest('.cart__products-item');
        var item = cart.find(function (i) { return i.id === itemEl.dataset.id; });
        if (!item) return;
        var qty = parseInt(e.target.value, 10);
        item.qty = Math.min(Math.max(isNaN(qty) ? 1 : qty, 1), 100);
        saveCart();
        renderCart();
    });

    /* ---- Крокова навігація (продукти -> дані -> перевірка) ---- */
    nextButtons.forEach(function (btn) {
        btn.addEventListener('click', function () {
            var currentBottom = btn.closest('.cart-bottom');
            var idx = bottoms.findIndex(function (b) { return b === currentBottom; });
            if (idx === -1) return;
            if (idx === bottoms.length - 1) {
                submitOrder(btn);
                return;
            }
            if (idx === 1) {
                fillCheck(); // переходимо на крок "Перевірка"
                var shipTier = deliveryType && deliveryType.value === 'pickup' ? 'pickup' : (deliverySelect ? deliverySelect.value : '');
                trackCheckout('add_shipping_info', { shipping_tier: shipTier });
            }
            contents[idx].classList.add('hide-block');
            bottoms[idx].classList.add('hide-block');
            contents[idx + 1].classList.remove('hide-block');
            bottoms[idx + 1].classList.remove('hide-block');
            if (consentWrap) consentWrap.classList.toggle('hide-block', idx + 1 !== bottoms.length - 1);
            window.scrollTo({ top: 0, behavior: 'smooth' });
        });
    });
    backButtons.forEach(function (btn) {
        btn.addEventListener('click', function () {
            var currentBottom = btn.closest('.cart-bottom');
            var idx = bottoms.findIndex(function (b) { return b === currentBottom; });
            if (idx === -1) return;
            contents[idx].classList.add('hide-block');
            bottoms[idx].classList.add('hide-block');
            contents[idx - 1].classList.remove('hide-block');
            bottoms[idx - 1].classList.remove('hide-block');
            if (consentWrap) consentWrap.classList.add('hide-block');
        });
    });

    /* ---- Валідація кроку "Контактні дані" ---- */
    var cartData = page.querySelector('.cart__data');
    var cartDataInputs = cartData.querySelectorAll('input, select');
    var cartDataNextBtn = cartData.nextElementSibling.querySelector('.cart__next');
    function validateCartData() {
        var valid = true;
        cartDataInputs.forEach(function (el) {
            // сховані або вимкнені поля (самовивіз, отримувач) у перевірку не беремо
            if (el.disabled || el.hidden || el.type === 'checkbox') return;
            if (el.name === 'tel-full' || el.name === 'recipient-phone-full') return;
            // пошта необовʼязкова (як і на сервері, 2026-12-08) — формат перевіряє submitOrder
            if (el.name === 'email') return;
            if (el.tagName.toLowerCase() === 'select') {
                if (el.value === '') valid = false;
            } else if (el.name !== 'tel-full' && el.value.trim() === '') {
                valid = false;
            }
        });
        var telFull = cartData.querySelector('input[name="tel-full"]');
        if (telFull && telFull.value.trim() === '') valid = false;

        // телефон отримувача теж має бути валідним (маска заповнює *-full)
        var recFull = cartData.querySelector('input[name="recipient-phone-full"]');
        if (recFull && !recFull.disabled && recFull.value.trim() === '') valid = false;

        // місто й відділення/поштомат — лише обрані зі списку підказок
        if (cityInput && branchInput && deliverySelect && !isPickup() && (!cityPicked() || !branchPicked())) valid = false;
        cartDataNextBtn.disabled = !valid;
        cartDataNextBtn.classList.toggle('btn-disabled', !valid);
    }
    cartDataInputs.forEach(function (el) {
        el.addEventListener('input', validateCartData);
        el.addEventListener('change', validateCartData);
    });
    validateCartData();

    /* ---- Інший отримувач: поля зʼявляються лише за галочкою ---- */
    var otherRecipient = page.querySelector('input[name="other-recipient"]');
    var recipientName = page.querySelector('input[name="recipient-name"]');
    var recipientPhone = page.querySelector('input[name="recipient-phone"]');

    var recipientPhoneBox = page.querySelector('[data-recipient-phone]');
    var recipientPhoneFull = page.querySelector('input[name="recipient-phone-full"]');

    if (otherRecipient && recipientName && recipientPhone) {
        otherRecipient.addEventListener('change', function () {
            var on = otherRecipient.checked;

            recipientName.hidden = !on;
            recipientName.disabled = !on;

            if (recipientPhoneBox) recipientPhoneBox.hidden = !on;

            [recipientPhone, recipientPhoneFull].forEach(function (el) {
                if (el) el.disabled = !on;
            });

            if (!on) {
                recipientName.value = '';
                recipientPhone.value = '';

                if (recipientPhoneFull) recipientPhoneFull.value = '';
            }

            validateCartData();
        });
    }

    /* ---- Іконки перевізників ---- */
    var deliverySelect = page.querySelector('select[name="delivery"]');
    var deliveryIcons = page.querySelectorAll('.cart__data-deivery--icon img');
    function syncIcons() {
        deliveryIcons.forEach(function (img) {
            img.classList.toggle('active', img.dataset.carrier === deliverySelect.value);
        });
    }
    if (deliverySelect) {
        deliverySelect.addEventListener('change', syncIcons);
        syncIcons();
    }

    /* ---- Автокомпліт міста/відділення — як на autochemicals.com.ua (2026-12-09) ----
       Нова пошта: живий довідник index.php?route=checkout/novaposhta (міста + відділення/поштомати).
       Meest: публічне API через index.php?route=checkout/meest (міста + відділення/поштомати).
       Укрпошта: відкритого API нема — місто з довідника НП, відділення/індекс вводиться вручну.
       Курʼєр (будь-який перевізник): місто з довідника, адреса вручну. Самовивіз — адреса складу.
       Старий api/shipping.php (снапшоти Meest/Укрпошти) лишився на сервері, але сторінка його більше не викликає. */
    var deliveryType = page.querySelector('select[name="delivery-type"]');
    var cityInput = page.querySelector('input[name="delivery-city"]');
    var branchInput = page.querySelector('input[name="delivery-branch"]');
    var state = { cityRef: '', citySource: '', cityName: '', branchName: '', branchRef: '' };
    var NP_URL = cfg.npUrl || 'index.php?route=checkout/novaposhta';
    var MEEST_URL = cfg.meestUrl || 'index.php?route=checkout/meest';

    function isCourier() { return deliveryType && deliveryType.value === 'courier'; }
    function isPickup() { return deliveryType && deliveryType.value === 'pickup'; }
    function provider() { return deliverySelect ? deliverySelect.value : ''; }
    // звідки брати міста: для Meest — довідник Meest, для решти (НП, Укрпошта, курʼєр) — довідник НП
    function citySource() { return provider() === 'meest' ? 'meest' : 'np'; }
    // довідник відділень є лише в НП і Meest і лише для доставки у відділення/поштомат
    function branchDirectory() {
        if (isCourier() || isPickup()) return '';
        var p = provider();
        return (p === 'np' || p === 'meest') ? p : '';
    }
    function listOf(input) { return input.closest('.cart__suggest').querySelector('.cart__suggest-list'); }

    /* Місто й відділення/поштомат — лише обрані зі списку підказок (як на autochemicals, 2026-12-10):
       надрукований текст без вибору не приймаємо (кнопка «Продовжити» неактивна, під полем — пояснення),
       будь-яка правка тексту скидає вибір; api/order.php перевіряє ref-и в довіднику ще раз. */
    var PICK_TEXT = {
        city: 'Оберіть населений пункт зі списку підказок',
        branch: 'Оберіть відділення або поштомат зі списку підказок'
    };
    function cityPicked() { return !!state.cityRef && state.citySource === citySource(); }
    function branchPicked() { return !branchDirectory() || !!state.branchRef; }
    function pickNote(input, text) {
        var wrap = input.closest('.cart__suggest');
        var box = wrap.querySelector('[data-pick-error]');
        if (!text) {
            if (box) box.hidden = true;
            input.classList.remove('is-invalid');
            return;
        }
        if (!box) {
            box = document.createElement('p');
            box.className = 'cart__field-error';
            box.setAttribute('data-pick-error', '');
            box.setAttribute('role', 'alert');
            wrap.appendChild(box);
        }
        box.textContent = text;
        box.hidden = false;
        input.classList.add('is-invalid');
    }
    // пояснення показуємо, коли поле заповнене, але пункт не обрано (на blur і перед відправкою)
    function checkPicked(which) {
        if (!cityInput || !branchInput || isPickup()) {
            if (cityInput) pickNote(cityInput, '');
            if (branchInput) pickNote(branchInput, '');
            return true;
        }
        var okCity = cityPicked();
        var okBranch = branchPicked();
        if (!which || which === 'city') pickNote(cityInput, (!okCity && cityInput.value.trim()) ? PICK_TEXT.city : '');
        if (!which || which === 'branch') pickNote(branchInput, (!okBranch && branchInput.value.trim()) ? PICK_TEXT.branch : '');
        return okCity && okBranch;
    }

    // підсвітка пункту під клавіатурою — той самий колір, що й :hover у hydrophob.css
    if (!document.getElementById('hp-suggest-style')) {
        var suggestStyle = document.createElement('style');
        suggestStyle.id = 'hp-suggest-style';
        suggestStyle.textContent = '.cart__suggest-list li.is-active{background:#1D9CB2;color:#fff}'
            // місто й відділення — лише зі списку підказок: пояснення під полем
            + '.cart__field-error{display:block;margin:6px 0 0;color:#E03131;font-size:13px;line-height:1.4}'
            + '.cart__field-error[hidden]{display:none}'
            + '.cart__data-input.is-invalid{border-color:#E03131}';
        document.head.appendChild(suggestStyle);
    }

    function hideList(input) {
        var ul = listOf(input);
        ul.classList.remove('active');
        ul._items = [];
        ul._index = -1;
    }
    function showList(input, items, onPick) {
        var ul = listOf(input);
        ul.innerHTML = '';
        ul._items = items;
        ul._pick = onPick;
        ul._index = -1;
        if (!items.length || document.activeElement !== input) { ul.classList.remove('active'); return; }
        items.forEach(function (item, i) {
            var li = document.createElement('li');
            li.textContent = item.label || item.name;
            li.setAttribute('role', 'option');
            // mousedown + preventDefault: поле не втрачає фокус, blur не ховає список до вибору
            li.addEventListener('mousedown', function (e) {
                e.preventDefault();
                pickAt(input, i);
            });
            ul.appendChild(li);
        });
        ul.classList.add('active');
    }
    function pickAt(input, i) {
        var ul = listOf(input);
        var item = (ul._items || [])[i];
        if (!item) return;
        var cb = ul._pick;
        hideList(input);
        if (cb) cb(item);
    }
    function moveActive(input, step) {
        var ul = listOf(input);
        var lis = ul.querySelectorAll('li');
        if (!lis.length) return;
        var i = ul._index + step;
        if (i < 0) i = lis.length - 1;
        if (i >= lis.length) i = 0;
        ul._index = i;
        lis.forEach(function (li, k) { li.classList.toggle('is-active', k === i); });
        if (lis[i].scrollIntoView) lis[i].scrollIntoView({ block: 'nearest' });
    }
    function bindKeys(input) {
        input.addEventListener('keydown', function (e) {
            var ul = listOf(input);
            var open = ul.classList.contains('active');
            if (e.key === 'ArrowDown') { if (open) { e.preventDefault(); moveActive(input, 1); } }
            else if (e.key === 'ArrowUp') { if (open) { e.preventDefault(); moveActive(input, -1); } }
            else if (e.key === 'Enter') {
                if (open && ul._index > -1) { e.preventDefault(); pickAt(input, ul._index); }
            } else if (e.key === 'Escape') {
                if (open) { e.preventDefault(); hideList(input); }
            }
        });
    }

    // відповіді, що запізнились (користувач уже ввів інше), відкидаємо
    var reqSeq = { city: 0, branch: 0 };
    function getJSON(kind, url, cb) {
        var seq = ++reqSeq[kind];
        fetch(url, { headers: { 'Accept': 'application/json' } })
            .then(function (r) { return r.json(); })
            .then(function (d) { if (seq === reqSeq[kind]) cb(Array.isArray(d) ? d : []); })
            .catch(function () { if (seq === reqSeq[kind]) cb([]); });
    }
    function cityUrl(q) {
        return (citySource() === 'meest' ? MEEST_URL : NP_URL) + '&action=cities&q=' + encodeURIComponent(q);
    }
    function branchUrl(q) {
        if (branchDirectory() === 'meest') {
            return MEEST_URL + '&action=branches&type=all&city_ref=' + encodeURIComponent(state.citySource === 'meest' ? state.cityRef : '')
                + '&city=' + encodeURIComponent(cityInput.value.trim()) + '&q=' + encodeURIComponent(q);
        }
        return NP_URL + '&action=warehouses&type=all&city_ref=' + encodeURIComponent(state.cityRef) + '&q=' + encodeURIComponent(q);
    }

    var cityTimer = null, branchTimer = null;

    if (cityInput && branchInput && deliverySelect) {
        bindKeys(cityInput);
        bindKeys(branchInput);

        cityInput.addEventListener('input', function () {
            state.cityRef = ''; state.citySource = ''; state.cityName = ''; state.branchRef = '';
            pickNote(cityInput, '');
            validateCartData();
            clearTimeout(cityTimer);
            if (isPickup()) return;
            var q = cityInput.value.trim();
            if (q.length < 2) { reqSeq.city++; hideList(cityInput); return; }
            cityTimer = setTimeout(function () {
                var source = citySource();
                getJSON('city', cityUrl(q), function (items) {
                    showList(cityInput, items, function (picked) {
                        // НП: у поле йде повна назва з областю («м. Київ, Київська обл.») — так менеджер
                        // не сплутає однойменні населені пункти; Meest віддає просто назву міста
                        cityInput.value = picked.label || picked.name;
                        state.cityRef = picked.ref || '';
                        state.citySource = source;
                        state.cityName = cityInput.value;
                        branchInput.value = ''; state.branchName = ''; state.branchRef = '';
                        pickNote(cityInput, ''); pickNote(branchInput, '');
                        cityInput.dispatchEvent(new Event('change'));
                        branchInput.dispatchEvent(new Event('change'));
                        branchInput.focus();
                    });
                });
            }, 250);
        });

        function loadBranches() {
            var dir = branchDirectory();
            if (!dir) return;
            // НП шукає лише за ref міста (з довідника НП); Meest — і за назвою міста
            if (dir === 'np' && (!state.cityRef || state.citySource !== 'np')) return;
            if (dir === 'meest' && !(state.cityRef && state.citySource === 'meest') && cityInput.value.trim().length < 2) return;
            clearTimeout(branchTimer);
            var q = branchInput.value.trim();
            branchTimer = setTimeout(function () {
                getJSON('branch', branchUrl(q), function (items) {
                    showList(branchInput, items, function (picked) {
                        branchInput.value = picked.name;
                        state.branchName = picked.name;
                        state.branchRef = picked.ref || '';
                        pickNote(branchInput, '');
                        branchInput.dispatchEvent(new Event('change'));
                    });
                });
            }, 250);
        }
        // будь-яка правка тексту скидає вибір відділення
        branchInput.addEventListener('input', function () { state.branchRef = ''; pickNote(branchInput, ''); validateCartData(); });
        branchInput.addEventListener('input', loadBranches);
        branchInput.addEventListener('focus', loadBranches);
        [cityInput, branchInput].forEach(function (inp) {
            inp.addEventListener('blur', function () {
                setTimeout(function () {
                    hideList(inp);
                    if (document.activeElement !== inp) checkPicked(inp === cityInput ? 'city' : 'branch');
                }, 150);
            });
        });

        /* Самовивіз: перевізник і поля міста/відділення не потрібні — ховаємо їх
           і показуємо адресу складу. Значення підставляємо, щоб валідація кроку
           (усі поля непорожні) працювала без окремого винятку. */
        var pickupNote = page.querySelector('[data-pickup-note]');
        var carrierRow = page.querySelector('.cart__data-deivery');
        var citySuggest = cityInput.closest('.cart__suggest');
        var branchSuggest = branchInput.closest('.cart__suggest');
        var wasPickup = isPickup();

        function applyPickupMode() {
            var on = isPickup();

            if (pickupNote) pickupNote.hidden = !on;
            if (carrierRow) carrierRow.style.display = on ? 'none' : '';
            if (citySuggest) citySuggest.style.display = on ? 'none' : '';
            if (branchSuggest) branchSuggest.style.display = on ? 'none' : '';

            if (on) {
                cityInput.value = pickupNote ? (pickupNote.dataset.city || '') : '';
                branchInput.value = pickupNote ? (pickupNote.dataset.address || '') : '';
                state.cityRef = ''; state.citySource = '';
                state.cityName = cityInput.value;
                state.branchName = branchInput.value;
                state.branchRef = '';
            } else if (wasPickup) {
                // повернулись із самовивозу — адресу складу з полів прибираємо
                cityInput.value = ''; branchInput.value = '';
                state.cityRef = ''; state.citySource = ''; state.cityName = ''; state.branchName = ''; state.branchRef = '';
            }
            checkPicked();
            wasPickup = on;

            cityInput.dispatchEvent(new Event('change'));
        }

        function applyDeliveryMode() {
            var p = provider();
            var placeholder;
            if (isCourier()) placeholder = 'Адреса: вулиця, будинок, квартира';
            else if (p === 'ukrposhta') placeholder = 'Номер відділення або поштовий індекс (вручну)';
            else if (p === 'meest') placeholder = 'Відділення або поштомат Meest';
            else placeholder = 'Відділення або поштомат';
            branchInput.setAttribute('placeholder', placeholder);
            cityInput.setAttribute('placeholder', 'Місто');
            hideList(cityInput); hideList(branchInput);
            applyPickupMode();
        }

        deliverySelect.addEventListener('change', function () {
            // ref міста належить довіднику одного перевізника — для іншого він нічого не означає
            if (state.citySource && state.citySource !== citySource()) {
                cityInput.value = '';
                state.cityRef = ''; state.citySource = ''; state.cityName = '';
            }
            branchInput.value = ''; state.branchName = ''; state.branchRef = '';
            applyDeliveryMode();
        });
        if (deliveryType) deliveryType.addEventListener('change', function () {
            if (!isPickup() && !wasPickup) { branchInput.value = ''; state.branchName = ''; state.branchRef = ''; }
            applyDeliveryMode();
        });
        applyDeliveryMode();
    }

    /* ---- Крок "Перевірка даних" ---- */
    var checkBlocks = page.querySelectorAll('.cart__check-block');
    var checkItems1 = checkBlocks.length ? checkBlocks[0].querySelectorAll('.cart__check-descr') : [];
    function fillCheck() {
        if (checkBlocks.length < 3) return;
        var nameInput = page.querySelector('input[name="name"]');
        var telInput = page.querySelector('input[name="tel"]');
        var telFullInput = page.querySelector('input[name="tel-full"]');
        var emailInput = page.querySelector('input[name="email"]');
        var b2 = checkBlocks[1].querySelectorAll('.cart__check-descr');
        if (b2.length >= 3) {
            b2[0].textContent = nameInput.value || '—';
            b2[1].textContent = (telFullInput && telFullInput.value) || telInput.value || '—';
            b2[2].textContent = emailInput.value || '—';
        }
        var b3 = checkBlocks[2].querySelectorAll('.cart__check-descr');
        if (b3.length >= 2 && deliverySelect) {
            b3[0].textContent = isPickup()
                ? 'Самовивіз'
                : deliverySelect.options[deliverySelect.selectedIndex].text + (isCourier() ? ' (кур’єр)' : ' (відділення)');
            b3[1].textContent = (cityInput.value ? cityInput.value + ', ' : '') + (branchInput.value || '—')
                + ((otherRecipient && otherRecipient.checked && recipientName.value.trim())
                    ? ' · отримувач: ' + recipientName.value.trim() + (((recipientPhoneFull && recipientPhoneFull.value) || recipientPhone.value).trim() ? ', ' + ((recipientPhoneFull && recipientPhoneFull.value) || recipientPhone.value).trim() : '')
                    : '');
        }
    }

    /* ---- Авторизація по коду на email (з 2026-12-08 не використовується: оформлення без реєстрації) ---- */
    var authState = { logged: false, checked: false };

    function checkAuth() {
        return fetch('index.php?route=common/user_popup/status')
            .then(function (r) { return r.json(); })
            .then(function (d) {
                authState.logged = !!(d && d.logged);
                authState.checked = true;
                return authState.logged;
            })
            .catch(function () { return false; });
    }

    function openAuthPopup(onSuccess) {
        var popup = document.getElementById('auth-popup');
        if (!popup) { onSuccess(); return; }
        var email = page.querySelector('input[name="email"]').value.trim();
        popup.querySelector('.authPopup__email').textContent = email;
        var errEl = popup.querySelector('.authPopup__error');
        var okEl = popup.querySelector('.authPopup__ok');
        var verifyBtn = popup.querySelector('.authPopup__verify');
        var resendBtn = popup.querySelector('.authPopup__resend');
        var timerEl = popup.querySelector('.authPopup__timer');
        var cells = [].slice.call(popup.querySelectorAll('.authPopup__cell'));

        cells.forEach(function (c) { c.value = ''; });
        errEl.hidden = true; okEl.hidden = true;
        popup.hidden = false;
        document.body.classList.add('no-scroll');

        var timerId = null;
        function startTimer() {
            var left = 55;
            resendBtn.hidden = true;
            resendBtn.style.display = 'none';
            timerEl.textContent = 'Повторна відправка через ' + left + ' с';
            if (timerId) clearInterval(timerId);
            timerId = setInterval(function () {
                left--;
                if (left > 0) {
                    timerEl.textContent = 'Повторна відправка через ' + left + ' с';
                } else {
                    clearInterval(timerId); timerId = null;
                    timerEl.textContent = '';
                    resendBtn.hidden = false;
                    resendBtn.style.display = '';
                }
            }, 1000);
        }

        function fail(msg) {
            errEl.textContent = msg || 'Сталася помилка. Спробуйте ще раз.';
            errEl.hidden = false;
            okEl.hidden = true;
        }

        function codeValue() {
            return cells.map(function (c) { return c.value.replace(/\D/g, ''); }).join('');
        }

        function syncVerify() {
            var full = codeValue().length === 6;
            verifyBtn.disabled = !full;
            verifyBtn.classList.toggle('btn-disabled', !full);
        }

        cells.forEach(function (cell, i) {
            cell.oninput = function () {
                cell.value = cell.value.replace(/\D/g, '').slice(0, 1);
                if (cell.value && i < cells.length - 1) cells[i + 1].focus();
                syncVerify();
                if (codeValue().length === 6) verify();
            };
            cell.onkeydown = function (e) {
                if (e.key === 'Backspace' && !cell.value && i > 0) cells[i - 1].focus();
                if (e.key === 'Enter') { e.preventDefault(); if (!verifyBtn.disabled) verify(); }
            };
            cell.onpaste = function (e) {
                e.preventDefault();
                var digits = (e.clipboardData.getData('text') || '').replace(/\D/g, '').slice(0, 6).split('');
                digits.forEach(function (d, j) { if (cells[j]) cells[j].value = d; });
                if (digits.length) cells[Math.min(digits.length, 5)].focus();
                syncVerify();
                if (codeValue().length === 6) verify();
            };
        });

        function sendCode() {
            errEl.hidden = true;
            var telFullInput = page.querySelector('input[name="tel-full"]');
            var telInput = page.querySelector('input[name="tel"]');
            var nameVal = page.querySelector('input[name="name"]').value.trim();
            var body = new URLSearchParams({
                email: email,
                firstname: nameVal.split(' ')[0] || nameVal,
                lastname: nameVal.split(' ').slice(1).join(' '),
                telephone: ((telFullInput && telFullInput.value) || telInput.value).trim(),
            });
            fetch('index.php?route=common/user_popup/sendCode', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: body })
                .then(function (r) { return r.json(); })
                .then(function (d) {
                    if (d && d.success) {
                        okEl.textContent = 'Код надіслано';
                        okEl.hidden = false;
                        startTimer();
                        cells[0].focus();
                    } else {
                        var e = d && d.error ? (d.error.email || d.error.firstname || d.error.telephone || d.error.warning) : null;
                        fail(e);
                    }
                })
                .catch(function () { fail(); });
        }

        function verify() {
            if (verifyBtn.disabled) return;
            errEl.hidden = true;
            verifyBtn.disabled = true;
            var body = new URLSearchParams({ email: email, code: codeValue() });
            fetch('index.php?route=common/user_popup/verifyCode', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: body })
                .then(function (r) { return r.json(); })
                .then(function (d) {
                    if (d && d.success) {
                        authState.logged = true;
                        okEl.textContent = d.message || 'Підтверджено!';
                        okEl.hidden = false;
                        if (timerId) clearInterval(timerId);
                        setTimeout(function () {
                            popup.hidden = true;
                            document.body.classList.remove('no-scroll');
                            onSuccess();
                        }, 500);
                    } else {
                        verifyBtn.disabled = false;
                        syncVerify();
                        fail(d && d.error ? d.error.code : null);
                    }
                })
                .catch(function () { verifyBtn.disabled = false; syncVerify(); fail(); });
        }

        verifyBtn.onclick = verify;
        resendBtn.onclick = sendCode;
        popup.querySelector('.authPopup__close').onclick = function () {
            popup.hidden = true;
            document.body.classList.remove('no-scroll');
            if (timerId) clearInterval(timerId);
        };

        syncVerify();
        sendCode(); // код шлеться одразу при відкритті
    }

    /* ---- Сабміт замовлення ---- */
    // згода на обробку даних: без неї кнопка не активна, а сервер відповість 422
    var consentBox = page.querySelector('[data-consent]');
    var consentWrap = page.querySelector('[data-consent-wrap]');
    var submitBtn = page.querySelector('#checkout-submit');
    function syncConsent() {
        if (!consentBox || !submitBtn) return;
        var ok = consentBox.checked;
        submitBtn.disabled = !ok;
        submitBtn.classList.toggle('btn-disabled', !ok);
    }
    if (consentBox) consentBox.addEventListener('change', syncConsent);
    syncConsent();

    function submitOrder(btn) {
        if (!cart.length) return;
        if (consentBox && !consentBox.checked) { syncConsent(); if (consentWrap) consentWrap.classList.add('is-invalid'); return; }
        // оформлення без входу й без реєстрації (як на autochemicals, 2026-12-08): код на пошту не просимо,
        // пошта необовʼязкова — якщо вписана, перевіряємо формат
        var emailVal = page.querySelector('input[name="email"]').value.trim();
        if (emailVal && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(emailVal)) { hpToast('Перевірте email або залиште поле порожнім.'); return; }
        if (!checkPicked()) { hpToast(!cityPicked() ? PICK_TEXT.city : PICK_TEXT.branch); return; }
        var telFullInput = page.querySelector('input[name="tel-full"]');
        var telInput = page.querySelector('input[name="tel"]');
        var payload = {
            items: cart,
            contact: {
                name: page.querySelector('input[name="name"]').value.trim(),
                phone: ((telFullInput && telFullInput.value) || telInput.value).trim(),
                email: page.querySelector('input[name="email"]').value.trim(),
            },
            delivery: {
                method: (deliveryType && deliveryType.value === 'pickup') ? 'pickup' : (deliverySelect ? deliverySelect.value : ''),
                type: deliveryType ? deliveryType.value : 'branch',
                city: cityInput ? cityInput.value.trim() : '',
                branch: branchInput ? branchInput.value.trim() : '',
                city_ref: (cityInput && cityPicked()) ? state.cityRef : '',
                branch_ref: (branchDirectory() && state.branchRef) ? state.branchRef : '',
            },
            recipient: (otherRecipient && otherRecipient.checked)
                ? { name: recipientName.value.trim(), phone: ((recipientPhoneFull && recipientPhoneFull.value) || recipientPhone.value).trim() }
                : null,
            payment: (page.querySelector('input[name="payment_method"]:checked') || { value: 'cod' }).value,
            consent: consentBox ? consentBox.checked : true,
        };
        btn.setAttribute('disabled', 'disabled');
        btn.classList.add('btn-disabled');
        trackCheckout('add_payment_info', { payment_type: payload.payment });
        fetch(cfg.orderUrl || 'api/order.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
        })
            .then(function (r) { return r.json(); })
            .then(function (d) {
                if (d && d.ok && d.pay && d.pay.url) {
                    // WayForPay: збираємо підписану форму і відправляємо покупця на сторінку оплати
                    localStorage.removeItem('hydrophob_cart');
                    var form = document.createElement('form');
                    form.method = 'POST';
                    form.action = d.pay.url;
                    form.acceptCharset = 'utf-8';
                    Object.keys(d.pay.fields).forEach(function (key) {
                        var val = d.pay.fields[key];
                        (Array.isArray(val) ? val : [val]).forEach(function (v) {
                            var inp = document.createElement('input');
                            inp.type = 'hidden';
                            inp.name = Array.isArray(val) ? key + '[]' : key;
                            inp.value = v;
                            form.appendChild(inp);
                        });
                    });
                    document.body.appendChild(form);
                    form.submit();
                } else if (d && d.ok && d.token) {
                    localStorage.removeItem('hydrophob_cart');
                    window.location.href = (cfg.successUrl || '/success') + '?token=' + d.token;
                } else if (d && d.errors && d.error) {
                    // місто/відділення не з довідника — пояснення під полем і тост із тим самим текстом
                    if (cityInput && d.errors.city) pickNote(cityInput, d.errors.city);
                    if (branchInput && d.errors.pickup) pickNote(branchInput, d.errors.pickup);
                    hpToast(d.error);
                    btn.removeAttribute('disabled');
                    btn.classList.remove('btn-disabled');
                } else {
                    throw new Error((d && d.error) || 'fail');
                }
            })
            .catch(function () {
                hpToast('Не вдалося оформити замовлення. Спробуйте ще раз або зателефонуйте нам.');
                btn.removeAttribute('disabled');
                btn.classList.remove('btn-disabled');
            });
    }

    /* ---- Телефон з кодом країни: intl-tel-input (window.hydroPhone з hydrophob.js) ----
       Однією функцією для телефона замовника і телефона отримувача; у *-full — повний номер. */
    function initPhone(phoneInput, phoneFull) {
        if (!phoneInput || !phoneFull || !window.hydroPhone) return;

        var iti = window.hydroPhone(phoneInput);

        function format() {
            var full = window.hydroPhoneFull(iti, phoneInput);
            phoneFull.value = full;
            phoneInput.classList.toggle('phone-invalid', phoneInput.value.trim() !== '' && !full);
            phoneFull.dispatchEvent(new Event('change'));
        }

        phoneInput.addEventListener('input', format);
        phoneInput.addEventListener('countrychange', function () { format(); phoneInput.focus(); });
    }

    initPhone(
        page.querySelector('.cart__phone:not([data-recipient-phone]) input[name="tel"]'),
        page.querySelector('.cart__phone:not([data-recipient-phone]) input[name="tel-full"]')
    );

    initPhone(
        page.querySelector('[data-recipient-phone] input[name="recipient-phone"]'),
        page.querySelector('[data-recipient-phone] input[name="recipient-phone-full"]')
    );
});

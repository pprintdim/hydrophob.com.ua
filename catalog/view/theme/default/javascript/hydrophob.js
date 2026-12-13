/* ===== GA4: спільний шар подій (ecommerce) =====
   Події йдуть прямим gtag (GTM не потрібен). Consent Mode v2: default = denied ставить <head>-сніпет,
   банер кукі лише оновлює згоду, тож самі події шлемо завжди — Google сам не пише кукі без згоди.
   У test-режимі (нема GA4 ID) — лише консоль. item_id скрізь = model товару (поле id з catalog_api). */
(function () {
    var cfg = window.HYDRO_ANALYTICS || { mode: 'test' };
    var CURRENCY = 'UAH';

    window.hydroTrack = function (name, params) {
        params = params || {};
        if (cfg.mode !== 'production') {
            console.log('%c[GA4 TEST]', 'color:#1D9CB2;font-weight:bold', name, params);
            return;
        }
        if (typeof window.gtag === 'function') window.gtag('event', name, params);
    };

    // Назви й категорії в звітах завжди українські — незалежно від поточної мови сторінки
    function ua(f) {
        if (f === null || f === undefined) return '';
        return typeof f === 'object' ? (f.UA !== undefined ? f.UA : '') : String(f);
    }
    window.hydroItem = function (p, qty, index) {
        var item = {
            item_id: String(p.id),
            item_name: ua(p.title),
            item_brand: 'Hydrophob',
            item_category: ua(p.category),
            price: Number(p.price) || 0,
            quantity: qty || 1
        };
        if (index !== undefined) item.index = index;
        return item;
    };
    // cart: [{id, qty}], products: список catalog_api -> {currency, value, items}
    window.hydroCartPayload = function (cart, products) {
        var items = [], value = 0;
        (cart || []).forEach(function (line) {
            var p = (products || []).find(function (x) { return x.id === line.id; });
            if (!p) return;
            items.push(window.hydroItem(p, line.qty));
            value += (Number(p.price) || 0) * line.qty;
        });
        return { currency: CURRENCY, value: value, items: items };
    };
    window.hydroCurrency = CURRENCY;
})();

document.addEventListener('DOMContentLoaded', function() {
    const langSelectedAll = document.querySelectorAll('.header__lang-selected');
    langSelectedAll.forEach(langSelected => {
        const langBlock = langSelected.closest('.header__lang');
        langSelected.addEventListener('click', function(e) {
            e.preventDefault();
            langBlock.classList.toggle('active');
        });
        document.addEventListener('click', function(e) {
            if (!langBlock.contains(e.target)) {
                langBlock.classList.remove('active');
            }
        });
    });
});

const headerBurger = document.querySelector('.header__burger');
const headerMenu = document.querySelector('.header__menu');
if (headerBurger) headerBurger.addEventListener('click', () => {
    const open = headerMenu.classList.toggle('active');
    headerBurger.setAttribute('aria-expanded', open ? 'true' : 'false');
});
// Escape закриває меню й повертає фокус на бургер
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && headerMenu && headerMenu.classList.contains('active')) {
        headerMenu.classList.remove('active');
        if (headerBurger) { headerBurger.setAttribute('aria-expanded', 'false'); headerBurger.focus(); }
    }
});



/* ===== Каунтдаун секції "Акція" (тільки якщо секція є на сторінці) ===== */
(function () {
const timerSection = document.querySelector('.action');
if (!timerSection) return;
const startDate = new Date(timerSection ? timerSection.dataset.timerStart : '');
const endDate = new Date(timerSection ? timerSection.dataset.timerEnd : '');
const startTimestamp = startDate.getTime();
const endTimestamp = endDate.getTime();

let ticksDays, ticksHours, ticksMinutes, ticksSeconds;

function initTicks() {
    const containers = ['ticks-days', 'ticks-hours', 'ticks-minutes', 'ticks-seconds'];

    // на сторінках без секції "Акція" (чекаут тощо) контейнерів нема
    if (!document.getElementById(containers[0])) return;

    containers.forEach(id => {
        const container = document.getElementById(id);
        container.innerHTML = '';
    });

    ticksDays = createTicks('ticks-days');
    ticksHours = createTicks('ticks-hours');
    ticksMinutes = createTicks('ticks-minutes');
    ticksSeconds = createTicks('ticks-seconds');
}
initTicks();
window.addEventListener('resize', () => {
    initTicks();
});



function createTicks(containerId) {
    const container = document.getElementById(containerId);
    const tickElements = [];
    const translateY = window.innerWidth < 768 ? 35 : -20;
    for (let i = 0; i < 60; i++) {
        const tick = document.createElement('span');
        tick.style.transform = `rotate(${i * 6}deg) translate(-50%, ${translateY}px)`;
        container.appendChild(tick);
        tickElements.push(tick);
    }
    return tickElements;
}


function updateTicks(tickElements, value) {
    for (let i = 0; i < 60; i++) {
        let opacity = 0.52;

        if (i > value) {
            const diff = i - value;
            if (diff === 1) opacity = 0.42;
            else if (diff === 2) opacity = 0.32;
            else if (diff === 3) opacity = 0.22;
            else if (diff === 4) opacity = 0.12;
            else if (diff === 5) opacity = 0.02;
            else opacity = 0;
        }

        tickElements[i].style.opacity = opacity;
    }
}

function createCircleSvg(parent, id) {
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 200 200");

    const defs = document.createElementNS(NS, "defs");
    const gradient = document.createElementNS(NS, "linearGradient");
    gradient.setAttribute("id", `gradient-${id}`);
    gradient.setAttribute("x1", "0%");
    gradient.setAttribute("y1", "0%");
    gradient.setAttribute("x2", "26%");
    gradient.setAttribute("y2", "97%");
    const stops = [{
            offset: "39.13%",
            color: "#FFFF00"
        },
        {
            offset: "42.74%",
            color: "#FCD908"
        },
        {
            offset: "46.11%",
            color: "#F9BE0E"
        },
        {
            offset: "49.06%",
            color: "#F8AD12"
        },
        {
            offset: "51.29%",
            color: "#F7A713"
        },
        {
            offset: "54.85%",
            color: "#F7A514"
        },
        {
            offset: "56.72%",
            color: "#F69D15"
        },
        {
            offset: "58.19%",
            color: "#F58F18"
        },
        {
            offset: "59.45%",
            color: "#F47C1C"
        },
        {
            offset: "60.57%",
            color: "#F26422"
        },
        {
            offset: "60.94%",
            color: "#F15A24"
        }
    ];
    stops.forEach(s => {
        const stop = document.createElementNS(NS, "stop");
        stop.setAttribute("offset", s.offset);
        stop.setAttribute("stop-color", s.color);
        gradient.appendChild(stop);
    });


    defs.appendChild(gradient);
    svg.appendChild(defs);
    const bg = document.createElementNS(NS, "circle");
    bg.setAttribute("cx", "100");
    bg.setAttribute("cy", "100");
    bg.setAttribute("r", "90");
    bg.setAttribute("stroke", "white");
    bg.setAttribute("stroke-width", "2");
    bg.setAttribute("fill", "none");
    svg.appendChild(bg);

    const progress = document.createElementNS(NS, "circle");
    progress.setAttribute("cx", "100");
    progress.setAttribute("cy", "100");
    progress.setAttribute("r", "90");
    progress.setAttribute("stroke", `url(#gradient-${id})`);
    progress.setAttribute("stroke-width", "2");
    progress.setAttribute("stroke-linecap", "round");
    progress.setAttribute("fill", "none");
    progress.setAttribute("stroke-dasharray", "565.48");
    progress.setAttribute("stroke-dashoffset", "565.48");
    progress.setAttribute("transform", "rotate(-90 100 100)");
    svg.appendChild(progress);

    parent.appendChild(svg);

    return progress;
}

function updateDotPosition(dotImg, percent) {
    const angle = (percent / 100) * 360 - 90;
    const radians = angle * (Math.PI / 180);
    const r = 90;
    const cx = 100 + r * Math.cos(radians);
    const cy = 100 + r * Math.sin(radians);
    dotImg.style.left = `${cx / 200 * 100}%`;
    dotImg.style.top = `${cy / 200 * 100}%`;
}
const progressCircles = {
    days: createCircleSvg(document.querySelector("#days .circle-svg"), "days"),
    hours: createCircleSvg(document.querySelector("#hours .circle-svg"), "hours"),
    minutes: createCircleSvg(document.querySelector("#minutes .circle-svg"), "minutes"),
    seconds: createCircleSvg(document.querySelector("#seconds .circle-svg"), "seconds")
};

function setTimerProgress(circle, percent) {
    const circumference = 2 * Math.PI * 90; // 565.48
    const arc = Math.max(0, Math.min(percent, 100)) / 100 * circumference;
    // Анімуємо довжину видимої дуги через stroke-dasharray (dashoffset тримаємо 0)
    circle.setAttribute("stroke-dasharray", `${arc} ${circumference}`);
    circle.setAttribute("stroke-dashoffset", "0");
}

// Відмалювати таймер для конкретних значень (для живого ходу і для intro-анімації)
function renderTimer(days, hours, minutes, seconds) {
    document.getElementById('days-number').textContent = String(days).padStart(2, '0');
    document.getElementById('hours-number').textContent = String(hours).padStart(2, '0');
    document.getElementById('minutes-number').textContent = String(minutes).padStart(2, '0');
    document.getElementById('seconds-number').textContent = String(seconds).padStart(2, '0');
    updateTicks(ticksDays, days);
    updateTicks(ticksHours, hours);
    updateTicks(ticksMinutes, minutes);
    updateTicks(ticksSeconds, seconds);
    // Один і той самий відсоток для кільця і для шарика (щоб шарик не «накручував» обертів)
    const pDays = days > 60 ? 0 : (days / 60) * 100;
    const pHours = (hours / 60) * 100;
    const pMinutes = (minutes / 60) * 100;
    const pSeconds = (seconds / 60) * 100;
    setTimerProgress(progressCircles.days, pDays);
    setTimerProgress(progressCircles.hours, pHours);
    setTimerProgress(progressCircles.minutes, pMinutes);
    setTimerProgress(progressCircles.seconds, pSeconds);
    updateDotPosition(document.querySelector("#days .dot-image"), pDays);
    updateDotPosition(document.querySelector("#hours .dot-image"), pHours);
    updateDotPosition(document.querySelector("#minutes .dot-image"), pMinutes);
    updateDotPosition(document.querySelector("#seconds .dot-image"), pSeconds);
}

function computeRemaining() {
    const now = Date.now();
    const active = Number.isFinite(startTimestamp) && Number.isFinite(endTimestamp) &&
        startTimestamp < endTimestamp && now >= startTimestamp && now < endTimestamp;
    const diff = active ? endTimestamp - now : 0;
    if (diff <= 0) return { days: 0, hours: 0, minutes: 0, seconds: 0, active: false };
    return {
        days: Math.floor(diff / 86400000),
        hours: Math.floor((diff / 3600000) % 24),
        minutes: Math.floor((diff / 60000) % 60),
        seconds: Math.floor((diff / 1000) % 60),
        active: true
    };
}

function updateTimer() {
    const r = computeRemaining();
    renderTimer(r.days, r.hours, r.minutes, r.seconds);
}

// Стартова позиція — нулі (щоб при доскролюванні кружечки й цифри «набігали»)
renderTimer(0, 0, 0, 0);

let timerInView = false;    // секція в зоні видимості
let timerIntroId = 0;       // id поточної intro-анімації (щоб скасувати попередню)

// Живий хід секунд — тільки коли секція на екрані і не грає intro
setInterval(function () {
    if (timerInView && !timerIntroId) updateTimer();
}, 1000);

// Intro-анімація: кружечки (stroke-dasharray) і цифри набігають з 0 до поточних значень.
// Запускається щоразу, коли секція заходить у в'юпорт.
function playTimerIntro() {
    const target = computeRemaining();
    if (!target.active || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        timerIntroId = 0;
        updateTimer();
        return;
    }
    const duration = 1500, start = performance.now();
    const myId = ++timerIntroId;
    function frame(now) {
        if (myId !== timerIntroId) return; // перервано новою анімацією/виходом із в'юпорту
        const p = Math.min((now - start) / duration, 1);
        const e = 1 - Math.pow(1 - p, 3); // easeOutCubic
        renderTimer(
            Math.round(target.days * e),
            Math.round(target.hours * e),
            Math.round(target.minutes * e),
            Math.round(target.seconds * e)
        );
        if (p < 1) requestAnimationFrame(frame);
        else if (myId === timerIntroId) { timerIntroId = 0; updateTimer(); }
    }
    requestAnimationFrame(frame);
}

(function () {
    const actionSection = document.querySelector('.action');
    if (!actionSection || typeof IntersectionObserver === 'undefined') {
        timerInView = true;
        updateTimer();
        return;
    }
    const obs = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
            if (en.isIntersecting) {
                timerInView = true;
                playTimerIntro();               // щоразу заново набігає
            } else {
                timerInView = false;
                timerIntroId = 0;               // скасувати поточну anim
                renderTimer(0, 0, 0, 0);        // скинути в нуль для наступного набігання
            }
        });
    }, { threshold: 0.35 });
    obs.observe(actionSection);
})();




})();

document.addEventListener('DOMContentLoaded', function() {
    const playButtons = document.querySelectorAll('.play-btn-open');
    const popup = document.querySelector('.popupVideo');
    if (!popup) return; // сторінки без відео-попапа (чекаут)
    const popupInner = document.querySelector('.popupVideo__inner');
    const closeBtn = document.querySelector('.popupVideo__close');
    const videoElement = popup.querySelector('video');
    const videoSource = videoElement.querySelector('source');
    const popupPlayBtn = popup.querySelector('.popupVideo__play');
    function openVideoPopup(videoUrl) {
        videoSource.src = videoUrl;
        videoElement.load();
        popup.classList.add('active');
        popupPlayBtn.style.display = 'none';
        videoElement.setAttribute('controls', 'controls');
        videoElement.play().catch(function () {
            popupPlayBtn.style.display = 'inline-block';
        });
    }

    // Клік по авто-відео в hero (перший слайд без кнопки) — відкриває його ж у попапі зі звуком
    document.addEventListener('click', function (e) {
        const heroVideo = e.target.closest('video.hero__slide-video');
        const heroSrc = heroVideo && (heroVideo.getAttribute('src') || heroVideo.dataset.src);
        if (heroSrc) {
            openVideoPopup(heroSrc);
        }
    });

    playButtons.forEach(function(btn) {
        btn.addEventListener('click', function() {
            const videoUrl = this.dataset.video;
            videoSource.src = videoUrl;
            videoElement.load();
            popup.classList.add('active');
            // граємо одразу, без другого кліку
            popupPlayBtn.style.display = 'none';
            videoElement.setAttribute('controls', 'controls');
            videoElement.play().catch(function () {
                // якщо браузер заборонив авто-звук — показуємо кнопку як фолбек
                popupPlayBtn.style.display = 'inline-block';
            });
        });
    });
    popupPlayBtn.addEventListener('click', function() {
        videoElement.setAttribute('controls', 'controls');
        videoElement.play();
        popupPlayBtn.style.display = 'none';
    });
    closeBtn.addEventListener('click', function() {
        closePopup();
    });
    popup.addEventListener('click', function(e) {
        if (!popupInner.contains(e.target)) {
            closePopup();
        }
    });

    function closePopup() {
        videoElement.pause();
        videoElement.removeAttribute('controls');
        popup.classList.remove('active');
        setTimeout(() => {
            videoSource.src = '';
            videoElement.load();
            popupPlayBtn.style.display = 'inline-block';
        }, 200);
    }
});

let productSwiper = new Swiper(".product__slider", {
    loop: true,
    spaceBetween: 20,
    slidesPerView: 3,
    centeredSlides: true,
    roundLengths: true,
    grabCursor: true,
    // свайп двома пальцями по тачпаду (горизонтальний wheel); вертикальний скрол не чіпаємо
    mousewheel: {
        forceToAxis: true,
        releaseOnEdges: true,
    },
    navigation: {
        nextEl: ".product__slider-next",
        prevEl: ".product__slider-prev",
    },
    pagination: {
        el: ".product__slider-pagination",
        clickable: true,
    },
});

document.addEventListener('DOMContentLoaded', function() {
    const infoBlockMoreItems = document.querySelectorAll('.infoBlock__more-item');

    infoBlockMoreItems.forEach(item => {
        const title = item.querySelector('.infoBlock__more-title');
        title.addEventListener('click', function() {
            if (item.classList.contains('active')) {
                item.classList.remove('active');
            } else {
                infoBlockMoreItems.forEach(i => i.classList.remove('active'));
                item.classList.add('active');
            }
        });
    });

    const infoBlockSelectButtons = document.querySelectorAll('.infoBlock__select-btn');
    const infoBlockSelectResults = document.querySelectorAll('.infoBlock__result-content');

    infoBlockSelectButtons.forEach(button => {
        button.addEventListener('click', function() {
            const target = button.dataset.infoblockBtn;
            infoBlockSelectButtons.forEach(btn => { btn.classList.remove('active'); btn.setAttribute('aria-selected', 'false'); });
            infoBlockSelectResults.forEach(res => res.classList.remove('active'));
            button.classList.add('active');
            button.setAttribute('aria-selected', 'true');
            const targetResult = document.querySelector(`.infoBlock__result-content[data-infoBlock-result="${target}"]`);
            if (targetResult) {
                targetResult.classList.add('active');
            }
        });
    });


    const faqItems = document.querySelectorAll('.faq__item');
    faqItems.forEach(item => {
        const title = item.querySelector('.faq__item-title');
        const syncFaq = () => faqItems.forEach(i => {
            const t = i.querySelector('.faq__item-title');
            if (t) t.setAttribute('aria-expanded', i.classList.contains('active') ? 'true' : 'false');
        });
        const toggleFaq = () => {
            if (item.classList.contains('active')) {
                item.classList.remove('active');
            } else {
                faqItems.forEach(i => i.classList.remove('active'));
                item.classList.add('active');
            }
            syncFaq();
        };
        title.addEventListener('click', toggleFaq);
        // заголовок лишається h3 (типографіка), відкривається і з клавіатури
        title.addEventListener('keydown', function (e) {
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleFaq(); }
        });
    });
});



// Карта: Leaflet + OpenStreetMap (безкоштовно, без API-ключа).
// Ініт лінивий — тайли не вантажаться, поки секція контактів не у вʼюпорті.
document.addEventListener('DOMContentLoaded', function() {
    const mapEl = document.getElementById('map');
    if (!mapEl || typeof L === 'undefined') return;

    function initMap() {
        // вул. Якова Гніздовського, Київ (координати з OSM/Nominatim) — можна змінити в адмінці (модуль "Контакти")
        const hydroContacts = window.HYDRO_CONTACTS || {};
        const coords = (hydroContacts.lat && hydroContacts.lng) ? [parseFloat(hydroContacts.lat), parseFloat(hydroContacts.lng)] : [50.4542, 30.6402];
        const mapAddress = hydroContacts.address || 'Київ, вул. Якова Гніздовського, 15';
        const map = L.map(mapEl, { scrollWheelZoom: false, attributionControl: false }).setView(coords, 15);
        L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}', {
            maxZoom: 19,
            /* CARTO з 2026-09 вимагає API-ключ і малює «API KEY REQUIRED» просто на тайлах */
            attribution: 'Esri, HERE, Garmin &copy; OpenStreetMap'
        }).addTo(map);

        // запасні тайли: якщо основний провайдер відвалився, тихо підміняємо шар
        (function () {
            var swapped = false;

            map.eachLayer(function (layer) {
                if (!layer.getTileUrl) return;

                layer.on('tileerror', function () {
                    if (swapped) return;
                    swapped = true;

                    map.removeLayer(layer);

                    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
                        maxZoom: 19,
                        attribution: '&copy; OpenStreetMap'
                    }).addTo(map);
                });
            });
        })();
        const marker = L.marker(coords, {
            icon: L.icon({
                iconUrl: 'image/hydrophob/point.svg',
                iconSize: [80, 96],
                iconAnchor: [40, 96],
                popupAnchor: [0, -96]
            })
        }).addTo(map);
        const gmapsUrl = 'https://www.google.com/maps/search/?api=1&query=' + coords[0] + ',' + coords[1];
        marker.bindPopup(
            '<div class="map-popup">' +
            '<strong>Hydrophob</strong><br>' + mapAddress + '<br>' +
            '<a href="' + gmapsUrl + '" target="_blank" rel="noopener">Відкрити в Google Maps →</a>' +
            '</div>'
        );
    }

    const mapIo = new IntersectionObserver(function(entries, io) {
        if (entries.some(e => e.isIntersecting)) {
            io.disconnect();
            initMap();
        }
    }, { rootMargin: '200px' });
    mapIo.observe(mapEl);
});



document.addEventListener('DOMContentLoaded', function() {
    const thumbSwiper = new Swiper('.popupPhoto__bottom', {
        spaceBetween: 24,
        slidesPerView: 'auto',
        watchSlidesProgress: true,
    });

    const mainSwiper = new Swiper('.popupPhoto__content-image', {
        spaceBetween: 24,
        slidesPerView: 1,
        grabCursor: true,
        mousewheel: {
            forceToAxis: true,
            releaseOnEdges: true,
        },
        navigation: {
            nextEl: '.popupPhoto__content-next',
            prevEl: '.popupPhoto__content-prev',
        },
        thumbs: {
            swiper: thumbSwiper,
        },
    });

    const imagesBlockItems = document.querySelectorAll('.imagesBlock__item');
    const popupPhoto = document.querySelector('.popupPhoto');
    if (!popupPhoto) return; // сторінки без фото-попапа
    const popupPhotoInner = document.querySelector('.popupPhoto__inner');
    const popupPhotoClose = document.querySelector('.popupPhoto__close');

    // Відео в галереї: грає лише активний слайд, решта — на паузу
    function stopPopupVideos() {
        popupPhoto.querySelectorAll('video').forEach(function(v) { v.pause(); });
    }
    function playActivePopupVideo() {
        stopPopupVideos();
        if (!popupPhoto.classList.contains('active')) return;
        const activeVideo = popupPhoto.querySelector('.popupPhoto__content-image .swiper-slide-active video');
        if (activeVideo) {
            // завжди зі звуком; якщо браузер заблокує автоплей — юзер тисне ▶ у контролах (теж зі звуком)
            activeVideo.muted = false;
            activeVideo.volume = 1;
            activeVideo.play().catch(function() {});
        }
    }
    // якщо юзер запускає відео рідними контролами — звук теж вмикаємо
    popupPhoto.addEventListener('play', function(e) {
        if (e.target.tagName === 'VIDEO') e.target.muted = false;
    }, true);
    mainSwiper.on('slideChangeTransitionEnd', playActivePopupVideo);

    imagesBlockItems.forEach(function(item, index) {
        item.addEventListener('click', function() {
            popupPhoto.classList.add('active');
            mainSwiper.slideTo(index, 0);
            playActivePopupVideo();
        });
    });
    function closePhotoPopup() {
        popupPhoto.classList.remove('active');
        stopPopupVideos();
    }
    popupPhotoClose.addEventListener('click', closePhotoPopup);
    popupPhoto.addEventListener('click', function(e) {
        if (!popupPhotoInner.contains(e.target)) {
            closePhotoPopup();
        }
    });
});


document.addEventListener('DOMContentLoaded', function() {
    const reviewsSwiper = new Swiper('.reviews__slider', {
        slidesPerView: 1,
        spaceBetween: 24,
        loop: false,
        grabCursor: true,
        mousewheel: {
            forceToAxis: true,
            releaseOnEdges: true,
        },
        on: {
            init: function(swiper) {
                updateCounter(swiper);
            },
            slideChange: function(swiper) {
                updateCounter(swiper);
            },
        },
    });

    function updateCounter(swiper) {
        const current = swiper.realIndex + 1;
        const total = swiper.slides.length;
        const slidesCounter = document.querySelector('.reviews__slides');
        if (slidesCounter) {
            slidesCounter.querySelector('span').textContent = current.toString().padStart(2, '0');
            slidesCounter.innerHTML = `<span>${current.toString().padStart(2, '0')}</span>/${total.toString().padStart(2, '0')}`;
        }
    }
});




/* Попап кошика тепер показує ЛИШЕ список товарів (+ кнопка "Оформити замовлення",
 * яка веде на окрему сторінку checkout/hydro_checkout — всі кроки оформлення винесені
 * туди, catalog/view/theme/default/javascript/hydrophob-checkout.js). */
document.addEventListener("DOMContentLoaded", function() {
    const cartSection = document.querySelector('.cart');
    if (!cartSection) return; // чекаут-сторінка має власний кошик
    const cartOpenButtons = document.querySelectorAll('.cart-open');
    const cartCloseButtons = cartSection.querySelectorAll('.cart-close-btn, .cart__closed');

    cartOpenButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            // відкриваємо лише коли в кошику є товари (кнопка "Купити" додає товар цим же кліком)
            requestAnimationFrame(() => {
                if (!window.hydroCartCount || window.hydroCartCount() > 0) {
                    const wasOpen = cartSection.classList.contains('active');
                    cartSection.classList.add('active');
                    // GA4 view_cart — лише коли попап справді відкрився з закритого стану
                    if (!wasOpen && window.hydroCartSnapshot && window.hydroTrack) {
                        window.hydroTrack('view_cart', window.hydroCartSnapshot());
                    }
                }
            });
        });
    });
    cartCloseButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            cartSection.classList.remove('active');
        });
    });
    document.addEventListener('click', (e) => {
        if (
            cartSection.classList.contains('active') &&
            e.target.isConnected &&
            !e.target.closest('.cart__inner') &&
            !e.target.closest('.cart-open')
        ) {
            cartSection.classList.remove('active');
        }
    });
});



/* ===== Анкорна навігація: точний скрол з урахуванням реальної висоти хедера ===== */
document.addEventListener('DOMContentLoaded', function() {
    const header = document.querySelector('.header');
    const HEADER_GAP = 12; // невеликий повітряний зазор під хедером

    function scrollToSection(target) {
        const headerHeight = header ? header.offsetHeight : 0;
        const top = target.getBoundingClientRect().top + window.scrollY - headerHeight - HEADER_GAP;
        window.scrollTo({ top: Math.max(top, 0), behavior: 'smooth' });
    }

    document.querySelectorAll('a[href^="#"]').forEach(link => {
        const id = link.getAttribute('href').slice(1);
        if (!id) return;
        link.addEventListener('click', (e) => {
            const target = document.getElementById(id);
            if (!target) return;
            e.preventDefault();
            headerMenu.classList.remove('active');
            scrollToSection(target);
            history.replaceState(null, '', '#' + id);
        });
    });

    // пряме відкриття з хешем (site.com/#delivery) — доводимо позицію після рендера
    if (location.hash) {
        const target = document.getElementById(location.hash.slice(1));
        if (target) {
            setTimeout(() => scrollToSection(target), 100);
        }
    }

    /* ===== Підсвітка активного пункту меню при скролі ===== */
    // порядок у DOM не збігається з порядком пунктів меню — сортуємо за позицією секції
    const menuLinks = Array.from(document.querySelectorAll('.header__menu ul li a[href^="#"]'))
        .map(link => ({ link, section: document.getElementById(link.getAttribute('href').slice(1)) }))
        .filter(item => item.section)
        .sort((a, b) => a.section.getBoundingClientRect().top - b.section.getBoundingClientRect().top);
    if (!menuLinks.length) return;

    function setActive(activeLink) {
        menuLinks.forEach(({ link }) => link.classList.toggle('active', link === activeLink));
    }

    function updateActive() {
        const line = (header ? header.offsetHeight : 0) + HEADER_GAP + 1;
        let current = menuLinks[0].link;
        menuLinks.forEach(item => {
            if (item.section.getBoundingClientRect().top <= line) current = item.link;
        });
        // низ сторінки — завжди останній пункт
        if (window.innerHeight + window.scrollY >= document.body.scrollHeight - 2) {
            current = menuLinks[menuLinks.length - 1].link;
        }
        setActive(current);
    }

    let ticking = false;
    window.addEventListener('scroll', () => {
        if (ticking) return;
        ticking = true;
        requestAnimationFrame(() => { updateActive(); ticking = false; });
    }, { passive: true });
    window.addEventListener('resize', updateActive);
    updateActive();
});


/* ===== Мультимовність: перемикач UA/RU/EN + рядки з strings.json ===== */
document.addEventListener('DOMContentLoaded', function() {
    const LANGS = ['UA', 'RU', 'EN'];
    const HTML_LANG = { UA: 'uk', RU: 'ru', EN: 'en' };
    const langBlocks = document.querySelectorAll('.header__lang');
    let STRINGS = null;
    // Мова тепер серверна (URL-версії /, /en, /ru) — клієнт лише читає її
    let currentLang = window.HYDRO_LANG || 'UA';
    if (!LANGS.includes(currentLang)) currentLang = 'UA';

    // Глобальний доступ до рядків (використовує кошик та ін.)
    window.hydroLang = function() { return currentLang; };
    window.hydroT = function(key) {
        if (!STRINGS) return null;
        const dot = key.indexOf('.');
        const entry = STRINGS[key.slice(0, dot)] && STRINGS[key.slice(0, dot)][key.slice(dot + 1)];
        if (!entry) return null;
        return entry[currentLang] !== undefined ? entry[currentLang] : entry.UA;
    };

    function applyStrings() {
        if (!STRINGS) return;
        document.querySelectorAll('[data-i18n]').forEach(el => {
            const val = window.hydroT(el.dataset.i18n);
            if (val !== null) el.textContent = val;
        });
        document.querySelectorAll('[data-i18n-html]').forEach(el => {
            const val = window.hydroT(el.dataset.i18nHtml);
            if (val !== null) el.innerHTML = val;
        });
        document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
            const val = window.hydroT(el.dataset.i18nPlaceholder);
            if (val !== null) el.setAttribute('placeholder', val);
        });
    }

    function applyLang(lang) {
        if (!LANGS.includes(lang)) lang = 'UA';
        currentLang = lang;
        document.documentElement.lang = HTML_LANG[lang];
        localStorage.setItem('hydrophob_lang', lang);
        langBlocks.forEach(block => {
            const selected = block.querySelector('.header__lang-selected');
            const content = block.querySelector('.header__lang-content');
            if (!selected || !content) return;
            // розмітку перемикача НЕ перебудовуємо — серверні посилання /, /ru, /en
            selected.textContent = lang;
            block.classList.remove('active');
        });
        applyStrings();
        window.dispatchEvent(new CustomEvent('hydro:lang', { detail: { lang: lang } }));
    }

    // Перемикач мов — звичайні посилання на /, /ru, /en (серверні версії)

    // Правки з адмін-модулів (Hydrophob → Розширення → модулі) виграють над data/strings.json
    // у всіх мовах — щоб контент не "розʼїжджався" при перемиканні UA/RU/EN після SSR-редагування.
    function applyStringsOverrides(data) {
        var overrides = window.HYDRO_STRINGS_OVERRIDES || {};
        Object.keys(overrides).forEach(function(dotted) {
            var idx = dotted.indexOf('.');
            if (idx === -1) return;
            var section = dotted.slice(0, idx);
            var key = dotted.slice(idx + 1);
            if (!data[section]) data[section] = {};
            data[section][key] = Object.assign({}, data[section][key] || {}, overrides[dotted]);
        });
        return data;
    }

    applyLang(currentLang);
    fetch('data/strings.json')
        .then(r => r.json())
        .then(data => {
            STRINGS = applyStringsOverrides(data);
            applyLang(currentLang);
        })
        .catch(() => {});
});


/* ===== Анімації появи: друкування заголовків + вспливання (fade-in-up) ===== */
document.addEventListener('DOMContentLoaded', function() {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Вспливання: перший екран та декоративний надпис каталогу
    const FADE_SELECTOR = '.hero__title, .product__name';
    const fadeEls = Array.from(document.querySelectorAll(FADE_SELECTOR));
    if (!reduceMotion && fadeEls.length) {
        fadeEls.forEach(el => el.classList.add('hydro-fade'));
        // повторюване вспливання: клас знімається, коли елемент виходить з в'юпорта
        const fadeObserver = new IntersectionObserver(entries => {
            entries.forEach(entry => {
                entry.target.classList.toggle('hydro-fade-visible', entry.isIntersecting);
            });
        }, { threshold: 0.1 });
        fadeEls.forEach(el => fadeObserver.observe(el));
    }

    // Друкування: заголовки секцій (без hero і без великого заголовка "гарантуємо") + пункти гарантій + заголовки вкладок infoBlock
    const SELECTOR = '.about__title, .action__title, .reviews__title, .infoBlock__title, ' +
        '.guarantee__item-title, .faq__title, .delivery__title, .contacts__title';
    const headings = Array.from(document.querySelectorAll(SELECTOR));
    if (!headings.length) return;
    if (reduceMotion) return;

    const CHAR_DELAY = 45;
    const states = new Map(); // el -> {timer, typed}

    function collectTextNodes(node, list) {
        node.childNodes.forEach(child => {
            if (child.nodeType === Node.TEXT_NODE) {
                if (child.nodeValue.trim() !== '') list.push(child);
            } else if (child.nodeType === Node.ELEMENT_NODE) {
                collectTextNodes(child, list);
            }
        });
    }

    function cancelTyping(el) {
        const st = states.get(el);
        if (st && st.timer) clearTimeout(st.timer);
        // відновити повний текст перерваного сеансу, щоб не лишався обрізаний
        if (st && st.nodes) {
            st.nodes.forEach((n, i) => { n.nodeValue = st.texts[i]; });
        }
        el.classList.remove('is-typing');
        el.classList.remove('typing-no-caret');
        el.style.minHeight = '';
        states.set(el, { timer: null, typed: st ? st.typed : false, nodes: null, texts: null });
    }

    function typeElement(el) {
        cancelTyping(el);
        const textNodes = [];
        collectTextNodes(el, textNodes);
        const fullTexts = textNodes.map(n => n.nodeValue);
        // текст з переносами: фіксуємо висоту повного тексту, щоб верстка не стрибала під час друку
        el.style.opacity = '';
        el.style.minHeight = el.offsetHeight + 'px';
        textNodes.forEach(n => { n.nodeValue = ''; });
        el.classList.add('is-typing');
        if (/flex|grid/.test(getComputedStyle(el).display)) {
            el.classList.add('typing-no-caret');
        }

        let nodeIdx = 0, charIdx = 0;
        function step() {
            if (nodeIdx >= textNodes.length) {
                el.classList.remove('is-typing');
                el.classList.remove('typing-no-caret');
                el.style.minHeight = '';
                states.set(el, { timer: null, typed: true, nodes: null, texts: null });
                return;
            }
            const full = fullTexts[nodeIdx];
            charIdx++;
            textNodes[nodeIdx].nodeValue = full.slice(0, charIdx);
            if (charIdx >= full.length) { nodeIdx++; charIdx = 0; }
            const timer = setTimeout(step, CHAR_DELAY);
            states.set(el, { timer: timer, typed: false, nodes: textNodes, texts: fullTexts });
        }
        step();
    }

    // ховаємо текст до першого показу, щоб не було "миготіння" повного тексту
    headings.forEach(el => { el.style.opacity = '0'; states.set(el, { timer: null, typed: false }); });

    const observer = new IntersectionObserver(entries => {
        entries.forEach(entry => {
            const st = states.get(entry.target) || { timer: null, typed: false };
            if (entry.isIntersecting) {
                if (st.typed || st.timer) return;
                typeElement(entry.target);
            } else {
                // вийшов з в'юпорта — відновлюємо повний текст, наступного разу друкуємо знову
                cancelTyping(entry.target);
                states.set(entry.target, { timer: null, typed: false, nodes: null, texts: null });
            }
        });
    }, { threshold: 0.15, rootMargin: '0px 0px -5% 0px' });

    headings.forEach(el => observer.observe(el));

    // перемикання вкладок infoBlock: заголовок нової вкладки друкується заново
    document.querySelectorAll('.infoBlock__select-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const activeTitle = document.querySelector('.infoBlock__result-content.active .infoBlock__title');
            if (activeTitle) typeElement(activeTitle);
        });
    });

    // при зміні мови: передрукувати видимі заголовки, решту — знову в чергу
    window.addEventListener('hydro:lang', () => {
        headings.forEach(el => {
            cancelTyping(el);
            states.set(el, { timer: null, typed: false });
            const rect = el.getBoundingClientRect();
            const inView = rect.top < window.innerHeight && rect.bottom > 0;
            if (inView) {
                typeElement(el);
            } else {
                observer.observe(el);
            }
        });
    });
});


/* ===== Кошик: додавання товару, зміна кількості, видалення, суми ===== */
document.addEventListener('DOMContentLoaded', function() {
    const cartSection = document.querySelector('.cart');
    if (!cartSection) return; // чекаут-сторінка має власний кошик
    const productsBlock = cartSection.querySelector('.cart__products-block');
    const productsNumber = cartSection.querySelector('.cart__products-number');
    const totals = cartSection.querySelectorAll('.cart__products-bottom .cart__products-total p:last-child');
    const firstNextBtn = cartSection.querySelector('.cart-bottom .cart__next');
    const checkItems = cartSection.querySelectorAll('.cart__check-block:first-child .cart__check-descr');
    const cartFab = document.querySelector('.cart-fab');
    const cartFabCount = cartFab ? cartFab.querySelector('.cart-fab__count') : null;

    let PRODUCTS = [];
    let cart = [];
    try {
        cart = JSON.parse(localStorage.getItem('hydrophob_cart')) || [];
    } catch (e) { cart = []; }
    updateCartFab();

    fetch('index.php?route=extension/module/catalog_api/products')
        .then(r => r.json())
        .then(list => {
            PRODUCTS = list;
            window.HYDRO_PRODUCTS = list;
            cart = cart.filter(item => PRODUCTS.some(p => p.id === item.id));
            renderCart();
            window.dispatchEvent(new CustomEvent('hydro:products'));
        })
        .catch(() => { PRODUCTS = []; });

    function getProduct(id) {
        return PRODUCTS.find(p => p.id === id);
    }

    function t(key, fallback) {
        const val = window.hydroT ? window.hydroT(key) : null;
        return val !== null && val !== undefined ? val : fallback;
    }

    function pv(field) { // мультимовне поле товару: {UA,RU,EN} або рядок
        if (field === null || field === undefined) return '';
        if (typeof field !== 'object') return field;
        const lang = window.hydroLang ? window.hydroLang() : 'UA';
        return field[lang] !== undefined ? field[lang] : field.UA;
    }

    function saveCart() {
        localStorage.setItem('hydrophob_cart', JSON.stringify(cart));
    }

    function updateCartFab() {
        if (!cartFab) return;
        const count = cart.reduce((sum, item) => sum + Math.max(Number(item.qty) || 0, 0), 0);
        cartFab.hidden = count === 0;
        cartFab.setAttribute('aria-label', count > 0 ? 'Відкрити кошик: ' + count : 'Відкрити кошик');
        if (cartFabCount) {
            cartFabCount.textContent = count > 99 ? '99+' : String(count);
            cartFabCount.hidden = count <= 1;
        }
    }

    function plural(n) {
        const forms = t('cart.countForms', ['товар', 'товари', 'товарів']);
        if ((window.hydroLang ? window.hydroLang() : 'UA') === 'EN') {
            return n === 1 ? forms[0] : forms[1];
        }
        const mod10 = n % 10, mod100 = n % 100;
        if (mod10 === 1 && mod100 !== 11) return forms[0];
        if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return forms[1];
        return forms[2];
    }

    function cartTotal() {
        return cart.reduce((sum, item) => {
            const p = getProduct(item.id);
            return p ? sum + p.price * item.qty : sum;
        }, 0);
    }

    // GA4: add_to_cart / remove_from_cart з дельтою кількості
    function trackCart(name, id, qty) {
        const p = getProduct(id);
        if (!p || !window.hydroTrack || qty <= 0) return;
        window.hydroTrack(name, { currency: window.hydroCurrency, value: (Number(p.price) || 0) * qty, items: [window.hydroItem(p, qty)] });
    }
    // знімок кошика для view_cart (відкриття попапа кошика)
    window.hydroCartSnapshot = function () { return window.hydroCartPayload(cart, PRODUCTS); };

    function addToCart(id) {
        if (!getProduct(id)) return;
        const item = cart.find(i => i.id === id);
        if (item) {
            item.qty = Math.min(item.qty + 1, 100);
        } else {
            cart.push({ id: id, qty: 1 });
        }
        saveCart();
        renderCart();
        trackCart('add_to_cart', id, 1);
    }

    function setQty(id, qty) {
        const item = cart.find(i => i.id === id);
        if (!item) return;
        const before = item.qty;
        item.qty = Math.min(Math.max(qty, 1), 100);
        saveCart();
        renderCart();
        if (item.qty > before) trackCart('add_to_cart', id, item.qty - before);
        else if (item.qty < before) trackCart('remove_from_cart', id, before - item.qty);
    }

    function removeFromCart(id) {
        const line = cart.find(i => i.id === id);
        const qty = line ? line.qty : 0;
        cart = cart.filter(i => i.id !== id);
        saveCart();
        renderCart();
        trackCart('remove_from_cart', id, qty);
    }

    function renderCart() {
        productsBlock.innerHTML = '';
        cart.forEach(item => {
            const p = getProduct(item.id);
            if (!p) return;
            const el = document.createElement('div');
            el.className = 'cart__products-item';
            el.dataset.id = p.id;
            el.innerHTML =
                '<div class="cart__products-image"><img src="' + p.image + '" alt=""></div>' +
                '<div class="cart__products-content">' +
                    '<h3 class="cart__products-title">' + pv(p.title) + '</h3>' +
                    '<p class="cart__products-descr">' + pv(p.descr) + '</p>' +
                    '<p class="cart__products-volume">' + t('cart.volumeLabel', 'Об’єм') + ' <span>' + (pv(p.volume) || '—') + '</span></p>' +
                    '<div class="cart__products-info">' +
                        '<p class="cart__products-avaliable">' + (p.available ? t('cart.available', 'Є в наявності') : t('cart.notAvailable', 'Немає в наявності')) + '</p>' +
                        '<div class="cart__products-quantity">' +
                            '<button class="quantity-minus"></button>' +
                            '<input class="quantity-input" type="number" value="' + item.qty + '" min="1" max="100">' +
                            '<button class="quantity-plus"></button>' +
                        '</div>' +
                        '<p class="cart__products-price"><span>' + (p.price * item.qty) + '</span> ' + t('cart.uahShort', 'грн') + '</p>' +
                    '</div>' +
                '</div>' +
                '<button class="cart__products-delete">' +
                    '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20" fill="none">' +
                        '<path d="M17.0098 5.51758L12.1465 10.3789L17.0078 15.2402L15.2402 17.0088L10.3789 12.1465L5.51855 17.0078L3.75098 15.2402L8.61133 10.3789L3.75 5.51758L5.51758 3.75L10.3789 8.61133L15.2422 3.75L17.0098 5.51758Z" fill="#161616"/>' +
                    '</svg>' +
                '</button>';
            productsBlock.appendChild(el);
        });

        const count = cart.reduce((n, item) => n + item.qty, 0);
        productsNumber.textContent = count + ' ' + plural(count);
        updateCartFab();
        window.hydroCartCount = function () { return count; };
        // плашка купівлі й «купити в один клік» стежать за складом кошика
        window.dispatchEvent(new CustomEvent('hydro:cart'));
        // порожній кошик — автоматично закриваємо (не показуємо пусту форму)
        if (count === 0 && cartSection.classList.contains('active')) {
            cartSection.classList.remove('active');
            document.body.classList.remove('no-scroll');
        }

        const total = cartTotal();
        totals.forEach(el => { el.textContent = total + ' ' + t('cart.uahShort', 'грн'); });

        if (firstNextBtn) {
            if (cart.length === 0) {
                firstNextBtn.setAttribute('disabled', 'disabled');
                firstNextBtn.classList.add('btn-disabled');
            } else {
                firstNextBtn.removeAttribute('disabled');
                firstNextBtn.classList.remove('btn-disabled');
            }
        }

        if (checkItems.length >= 3) {
            checkItems[0].textContent = cart
                .map(item => { const p = getProduct(item.id); return p ? pv(p.title) : ''; })
                .filter(Boolean).join(', ') || '—';
            checkItems[1].textContent = count;
            checkItems[2].textContent = total + ' ' + t('cart.uahShort', 'грн');
        }
    }

    // Кнопки "Купити" з data-product-id додають товар (кошик відкриває наявний обробник .cart-open)
    document.addEventListener('click', function(e) {
        const buyBtn = e.target.closest('.cart-open[data-product-id]');
        if (buyBtn) {
            addToCart(buyBtn.dataset.productId);
        }
    });

    // Кількість і видалення (делегування по блоку товарів)
    productsBlock.addEventListener('click', function(e) {
        const itemEl = e.target.closest('.cart__products-item');
        if (!itemEl) return;
        const id = itemEl.dataset.id;
        const input = itemEl.querySelector('.quantity-input');
        if (e.target.closest('.quantity-plus')) {
            setQty(id, parseInt(input.value, 10) + 1);
        } else if (e.target.closest('.quantity-minus')) {
            setQty(id, parseInt(input.value, 10) - 1);
        } else if (e.target.closest('.cart__products-delete')) {
            removeFromCart(id);
        }
    });
    window.addEventListener('hydro:lang', renderCart);

    productsBlock.addEventListener('change', function(e) {
        if (!e.target.classList.contains('quantity-input')) return;
        const itemEl = e.target.closest('.cart__products-item');
        const qty = parseInt(e.target.value, 10);
        setQty(itemEl.dataset.id, isNaN(qty) ? 1 : qty);
    });
});


/* ===== GA4 view_item_list: слайдер каталогу вперше потрапив у екран ===== */
document.addEventListener('DOMContentLoaded', function() {
    const section = document.getElementById('catalog');
    if (!section || !('IntersectionObserver' in window)) return;
    let products = null, visible = false, sent = false;
    function fire() {
        if (sent || !visible || !products || !window.hydroTrack) return;
        sent = true;
        window.hydroTrack('view_item_list', {
            item_list_id: 'catalog',
            item_list_name: 'Каталог',
            items: products.map((p, i) => window.hydroItem(p, 1, i))
        });
    }
    new IntersectionObserver(function(entries, obs) {
        if (entries.some(e => e.isIntersecting)) { visible = true; obs.disconnect(); fire(); }
    }, { threshold: 0.25 }).observe(section);
    function onProducts() { products = window.HYDRO_PRODUCTS || null; fire(); }
    if (window.HYDRO_PRODUCTS) onProducts();
    window.addEventListener('hydro:products', onProducts);
});


/* ===== Мультимовність товарних текстів (слайдер каталогу + infoBlock) ===== */
document.addEventListener('DOMContentLoaded', function() {
    function applyProductLang() {
        const products = window.HYDRO_PRODUCTS;
        if (!products) return;
        const lang = window.hydroLang ? window.hydroLang() : 'UA';
        const val = f => {
            if (f === null || f === undefined) return '';
            if (typeof f !== 'object') return f;
            return f[lang] !== undefined ? f[lang] : f.UA;
        };
        document.querySelectorAll('[data-p-id][data-p-part]').forEach(el => {
            const p = products.find(x => x.id === el.dataset.pId);
            if (!p) return;
            const part = el.dataset.pPart;
            if (part === 'title' && el.dataset.pBlock === undefined) {
                el.textContent = val(p.title);
            } else if (part === 'descr') {
                el.textContent = val(p.descr);
            } else if (part === 'subtitle') {
                el.textContent = val(p.details && p.details.subtitle);
            } else if (part === 'tabTitle') {
                el.textContent = val(p.details && p.details.tabTitle);
            } else if (el.dataset.pBlock !== undefined) {
                const block = p.details && p.details.blocks && p.details.blocks[el.dataset.pBlock];
                if (!block) return;
                if (part === 'title') el.textContent = ' ' + val(block.title);
                if (part === 'html') el.innerHTML = val(block.html);
            }
        });
    }
    window.addEventListener('hydro:lang', applyProductLang);
    window.addEventListener('hydro:products', applyProductLang);
});


/* ===== Попап "Детальніше": опис товару з products.json + попап опису категорії ===== */
document.addEventListener('DOMContentLoaded', function() {
    const popup = document.querySelector('.popupProduct');
    if (!popup) return;
    const inner = popup.querySelector('.popupProduct__inner');
    const closeBtn = popup.querySelector('.popupProduct__close');
    const img = popup.querySelector('.popupProduct__image');
    const title = popup.querySelector('.popupProduct__title');
    const volumeWrap = popup.querySelector('.popupProduct__volume');
    const volumeValue = popup.querySelector('.popupProduct__volume-value');
    const priceValue = popup.querySelector('.popupProduct__price-value');
    const buyBtn = popup.querySelector('.popupProduct__buy');
    const specsWrap = popup.querySelector('.popupProduct__specs');
    const specsList = popup.querySelector('.popupProduct__specs-list');
    const descrWrap = popup.querySelector('.popupProduct__descr');
    const descrContent = popup.querySelector('.popupProduct__descr-content');
    let currentId = null;

    // Опис категорії (попап popupCategory) — тягнемо catalog_api/categories один раз, ліниво
    // (при першому відкритті попапу товару), кешуємо в CATEGORIES {id: {id,name,description}}.
    const categoryPopup = document.querySelector('.popupCategory');
    let CATEGORIES = null;
    let categoriesPromise = null;
    function loadCategoriesOnce() {
        if (CATEGORIES) return Promise.resolve(CATEGORIES);
        if (!categoriesPromise) {
            categoriesPromise = fetch('index.php?route=extension/module/catalog_api/categories')
                .then(r => r.json())
                .then(list => {
                    CATEGORIES = {};
                    (list || []).forEach(c => { CATEGORIES[c.id] = c; });
                    return CATEGORIES;
                })
                .catch(() => { CATEGORIES = {}; return CATEGORIES; });
        }
        return categoriesPromise;
    }

    function openCategoryPopup(cat) {
        if (!categoryPopup || !cat) return;
        const titleEl = categoryPopup.querySelector('.popupCategory__title');
        const textEl = categoryPopup.querySelector('.popupCategory__text');
        if (titleEl) titleEl.textContent = val(cat.name) || '';
        if (textEl) textEl.innerHTML = val(cat.description) || '';
        categoryPopup.classList.add('active');
        document.body.classList.add('no-scroll');
    }

    function val(f) {
        if (f === null || f === undefined) return '';
        if (typeof f !== 'object') return f;
        const lang = window.hydroLang ? window.hydroLang() : 'UA';
        return f[lang] !== undefined ? f[lang] : f.UA;
    }

    function t(key, fallback) {
        const v = window.hydroT ? window.hydroT(key) : null;
        return v !== null && v !== undefined ? v : fallback;
    }

    function fillPopup(id) {
        const products = window.HYDRO_PRODUCTS || [];
        const p = products.find(x => x.id === id);
        if (!p) return Promise.resolve(false);

        return loadCategoriesOnce().then(function() {
            currentId = id;
            img.src = p.image;
            img.alt = val(p.title);
            title.textContent = val(p.title);
            volumeValue.textContent = val(p.volume) || '—';
            volumeWrap.style.display = val(p.volume) ? '' : 'none';
            priceValue.textContent = p.price;
            buyBtn.dataset.productId = p.id;
            specsList.innerHTML = '';

            // Перший рядок характеристик — категорія товару (клікабельна, якщо в неї є опис).
            const categoryName = val(p.category);
            if (categoryName) {
                const catLi = document.createElement('li');
                const catLabel = document.createElement('span');
                catLabel.textContent = t('popupProduct.categoryLabel', 'Категорія: ');
                catLi.appendChild(catLabel);

                const cat = p.categoryId && CATEGORIES ? CATEGORIES[p.categoryId] : null;
                if (cat && val(cat.description)) {
                    const link = document.createElement('a');
                    link.href = '#';
                    link.className = 'category-open';
                    link.dataset.categoryId = p.categoryId;
                    link.textContent = categoryName;
                    catLi.appendChild(link);
                } else {
                    catLi.appendChild(document.createTextNode(categoryName));
                }
                specsList.appendChild(catLi);
            }

            (p.attrs || []).forEach(a => {
                const li = document.createElement('li');
                const label = document.createElement('span');
                label.textContent = val(a.name) + ': ';
                li.appendChild(label);
                li.appendChild(document.createTextNode(val(a.value)));
                specsList.appendChild(li);
            });
            specsWrap.style.display = (specsList.children.length) ? '' : 'none';
            const html = val(p.descriptionHtml);
            descrContent.innerHTML = html || '';
            descrWrap.style.display = html ? '' : 'none';
            return true;
        });
    }

    document.addEventListener('click', function(e) {
        const link = e.target.closest('.product-more-open[data-product-id]');
        if (!link) return;
        e.preventDefault();
        fillPopup(link.dataset.productId).then(ok => {
            if (ok) {
                popup.classList.add('active');
                document.body.classList.add('no-scroll');
                // GA4: клік по «Детальніше» = select_item + view_item (картка товару — це попап)
                const prod = (window.HYDRO_PRODUCTS || []).find(x => x.id === link.dataset.productId);
                if (prod && window.hydroTrack) {
                    const item = window.hydroItem(prod, 1);
                    window.hydroTrack('select_item', { item_list_id: 'catalog', item_list_name: 'Каталог', items: [item] });
                    window.hydroTrack('view_item', { currency: window.hydroCurrency, value: item.price, items: [item] });
                }
            }
        });
    });

    document.addEventListener('click', function(e) {
        const catLink = e.target.closest('.category-open[data-category-id]');
        if (!catLink) return;
        e.preventDefault();
        const cat = CATEGORIES && CATEGORIES[catLink.dataset.categoryId];
        if (cat) openCategoryPopup(cat);
    });

    function closePopup() {
        popup.classList.remove('active');
        document.body.classList.remove('no-scroll');
    }
    closeBtn.addEventListener('click', closePopup);
    popup.addEventListener('click', function(e) {
        if (!inner.contains(e.target)) closePopup();
    });
    // купівля з попапа: додається в кошик наявним обробником; попап закриваємо, щоб було видно кошик
    buyBtn.addEventListener('click', closePopup);
    // зміна мови при відкритому попапі
    window.addEventListener('hydro:lang', function() {
        if (popup.classList.contains('active') && currentId) fillPopup(currentId);
    });

    if (categoryPopup) {
        const catInner = categoryPopup.querySelector('.popupAbout__inner');
        const catCloseBtn = categoryPopup.querySelector('.popupAbout__close');
        function closeCategoryPopup() {
            categoryPopup.classList.remove('active');
            document.body.classList.remove('no-scroll');
        }
        if (catCloseBtn) catCloseBtn.addEventListener('click', closeCategoryPopup);
        categoryPopup.addEventListener('click', function(e) {
            if (catInner && !catInner.contains(e.target)) closeCategoryPopup();
        });
    }
});


/* Доставка (НП/Meest/Укрпошта), контактні дані, перевірка й сабміт замовлення (window.hydroSubmitOrder,
 * телефон з кодом країни) переїхали на окрему сторінку чекауту — див.
 * catalog/controller/checkout/hydro_checkout.php + catalog/view/theme/default/javascript/hydrophob-checkout.js.
 * Попап кошика на головній тепер показує лише список товарів. */


/* ===== Посилання "Продукція" у футері: відкрити відповідну вкладку infoBlock ===== */
document.addEventListener('DOMContentLoaded', function() {
    document.querySelectorAll('a[data-tab][href="#lineup"]').forEach(link => {
        link.addEventListener('click', function() {
            const tab = link.dataset.tab;
            const btn = document.querySelector('.infoBlock__select-btn[data-infoBlock-btn="' + tab + '"]');
            if (btn) setTimeout(() => btn.click(), 500); // після плавного скролу
        });
    });
});


/* ===== Попап "Про нас" (Читати далі) ===== */
document.addEventListener('DOMContentLoaded', function() {
    const popup = document.querySelector('.popupAbout');
    if (!popup) return;
    const inner = popup.querySelector('.popupAbout__inner');
    const closeBtn = popup.querySelector('.popupAbout__close');
    function open() { popup.classList.add('active'); document.body.classList.add('no-scroll'); }
    function close() { popup.classList.remove('active'); document.body.classList.remove('no-scroll'); }
    document.addEventListener('click', function(e) {
        if (e.target.closest('.about-more-open')) { e.preventDefault(); open(); }
    });
    closeBtn.addEventListener('click', close);
    popup.addEventListener('click', function(e) { if (!inner.contains(e.target)) close(); });
});


/* ===== Гарантія: набір цифри 100% + поява іконок при скролі ===== */
document.addEventListener('DOMContentLoaded', function() {
    const numEl = document.querySelector('.guarantee__item-middle--number');
    const midBlock = document.querySelector('.guarantee__item-middle');
    if (!numEl) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // текстовий вузол із числом (перед <span>%</span>)
    const textNode = numEl.firstChild;
    const target = parseInt((textNode.nodeValue || '').replace(/\D/g, ''), 10) || 100;

    if (midBlock) midBlock.classList.add('guarantee-anim');

    let countId = 0;
    function countUp() {
        if (reduce) { textNode.nodeValue = String(target); return; }
        const duration = 1400, start = performance.now();
        const myId = ++countId;
        function step(now) {
            if (myId !== countId) return; // перервано новим набіганням/виходом
            const p = Math.min((now - start) / duration, 1);
            const eased = 1 - Math.pow(1 - p, 3); // easeOutCubic
            textNode.nodeValue = String(Math.round(eased * target));
            if (p < 1) requestAnimationFrame(step);
        }
        textNode.nodeValue = '0';
        requestAnimationFrame(step);
    }

    // Набігає щоразу при заході секції у в'юпорт (не один раз)
    const obs = new IntersectionObserver(entries => {
        entries.forEach(e => {
            if (e.isIntersecting) {
                if (midBlock) midBlock.classList.add('is-visible');
                countUp();
            } else {
                countId++;               // скасувати поточну anim
                if (midBlock) midBlock.classList.remove('is-visible');
                if (!reduce) textNode.nodeValue = '0'; // скинути для наступного набігання
            }
        });
    }, { threshold: 0.5 });
    obs.observe(midBlock || numEl);
});


/* ===== SEO: оновлення title/description при клієнтській зміні мови ===== */
document.addEventListener('DOMContentLoaded', function() {
    let SEO = null;
    fetch('data/seo.json').then(r => r.json()).then(d => { SEO = d; apply(); }).catch(() => {});
    function apply() {
        if (!SEO) return;
        const lang = window.hydroLang ? window.hydroLang() : 'UA';
        const m = (SEO.meta && SEO.meta[lang]) || (SEO.meta && SEO.meta.UA);
        if (!m) return;
        document.title = m.title;
        let desc = document.querySelector('meta[name="description"]');
        if (desc) desc.setAttribute('content', m.description);
        if (SEO.htmlLang && SEO.htmlLang[lang]) document.documentElement.lang = SEO.htmlLang[lang];
    }
    window.addEventListener('hydro:lang', apply);
});


/* ===== Доставка: поява логотипів при скролі ===== */
document.addEventListener('DOMContentLoaded', function() {
    const block = document.querySelector('.delivery__block');
    if (!block) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    block.classList.add('delivery-anim');
    const obs = new IntersectionObserver(entries => {
        entries.forEach(e => block.classList.toggle('is-revealed', e.isIntersecting));
    }, { threshold: 0.3 });
    obs.observe(block);
});


/* ===== Попап способу доставки (клік по логотипу в секції delivery) ===== */
document.addEventListener('DOMContentLoaded', function() {
    const popup = document.querySelector('.popupDelivery');
    if (!popup) return;
    const inner = popup.querySelector('.popupAbout__inner');
    const closeBtn = popup.querySelector('.popupAbout__close');
    const titleEl = popup.querySelector('.popupDelivery__title');
    const textEl = popup.querySelector('.popupDelivery__text');
    let INFO = (window.HYDRO_DELIVERY_INFO && Object.keys(window.HYDRO_DELIVERY_INFO).length) ? window.HYDRO_DELIVERY_INFO : null;

    // Фолбек/доповнення зі старого JSON — SSR-дані з адмінки (window.HYDRO_DELIVERY_INFO) завжди виграють.
    fetch('data/strings.json').then(r => r.json()).then(d => {
        INFO = Object.assign({}, d.deliveryInfo || {}, INFO || {});
    }).catch(() => {});

    function val(f) {
        if (!f) return '';
        const lang = window.hydroLang ? window.hydroLang() : 'UA';
        return f[lang] !== undefined ? f[lang] : f.UA;
    }
    let currentKey = null;
    function fill(key) {
        if (!INFO || !INFO[key]) return false;
        currentKey = key;
        titleEl.textContent = val(INFO[key].title);
        textEl.innerHTML = val(INFO[key].text);
        return true;
    }
    function open(key) {
        if (!fill(key)) return;
        popup.classList.add('active');
        document.body.classList.add('no-scroll');
    }
    function close() {
        popup.classList.remove('active');
        document.body.classList.remove('no-scroll');
    }
    document.addEventListener('click', function(e) {
        const item = e.target.closest('.delivery-open[data-delivery]');
        if (item) { e.preventDefault(); open(item.dataset.delivery); }
    });
    document.addEventListener('keydown', function(e) {
        if ((e.key === 'Enter' || e.key === ' ') && document.activeElement.classList.contains('delivery-open')) {
            e.preventDefault(); open(document.activeElement.dataset.delivery);
        }
    });
    closeBtn.addEventListener('click', close);
    popup.addEventListener('click', function(e) { if (!inner.contains(e.target)) close(); });
    window.addEventListener('hydro:lang', function() {
        if (popup.classList.contains('active') && currentKey) fill(currentKey);
    });
});


/* ===== Юзабіліті: Esc закриває будь-який відкритий попап ===== */
document.addEventListener('keydown', function(e) {
    if (e.key !== 'Escape') return;
    const active = document.querySelector('.popupProduct.active, .popupAbout.active, .popupCategory.active, .popupDelivery.active, .popupQuick.active, .popupVideo.active, .popupPhoto.active');
    if (active) {
        active.classList.remove('active');
        document.body.classList.remove('no-scroll');
    }
    const cart = document.querySelector('.cart.active');
    if (cart) cart.classList.remove('active');
});


/* ===== Аналітика GA4 + Cookie-згода ===== */
document.addEventListener('DOMContentLoaded', function() {
    const cfg = window.HYDRO_ANALYTICS || { mode: 'test', ga4: '' };
    const CONSENT_KEY = 'hydro_cookie_consent';

    function applyConsent(granted) {
        if (cfg.mode === 'production' && typeof gtag === 'function') {
            gtag('consent', 'update', {
                analytics_storage: granted ? 'granted' : 'denied',
                ad_storage: granted ? 'granted' : 'denied',
                ad_user_data: granted ? 'granted' : 'denied',
                ad_personalization: granted ? 'granted' : 'denied'
            });
        }
        console.log('%c[Cookie]', 'color:#1D9CB2;font-weight:bold', granted ? 'analytics granted' : 'necessary only');
    }

    // Банер
    const banner = document.getElementById('cookieBanner');
    const stored = localStorage.getItem(CONSENT_KEY);
    if (stored) {
        applyConsent(stored === 'granted');
    } else if (banner) {
        banner.hidden = false;
        requestAnimationFrame(() => banner.classList.add('is-visible'));
    }
    if (banner) {
        banner.addEventListener('click', function(e) {
            const btn = e.target.closest('[data-cookie]');
            if (!btn) return;
            const granted = btn.dataset.cookie === 'accept';
            localStorage.setItem(CONSENT_KEY, granted ? 'granted' : 'denied');
            applyConsent(granted);
            banner.classList.remove('is-visible');
            setTimeout(() => { banner.hidden = true; }, 400);
        });
    }

    // add_to_cart шле сам кошик (addToCart нижче) — з ціною, кількістю й категорією
    // page_view у test-режимі (у production шле сам gtag config)
    if (cfg.mode !== 'production') window.hydroTrack('page_view', { page: location.pathname });
});

/* ===== Hero-слайдер відео: дотс, автоплей, свайп/трекпад, активний слайд грає ===== */
document.addEventListener('DOMContentLoaded', function () {
    const el = document.getElementById('hero-slider');
    if (!el || typeof Swiper === 'undefined') return;

    let slideTimer = null;
    function startVideo(video, swiper) {
        // відео вантажиться ліниво (data-src): src ставимо тільки після window.load,
        // щоб 10+МБ ролика не конкурували з першим рендером; до того видно постер.
        // Прогрітий під прелоадером ролик (video-warmup.js) грає з blob, а не з мережі
        if (!video.getAttribute('src') && video.dataset.src) {
            video.src = window.videoWarmup ? window.videoWarmup.resolve(video.dataset.src) : video.dataset.src;
        }
        video.currentTime = 0;
        video.onended = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? null : function () { swiper.slideNext(); };
        video.play().catch(() => {});
    }
    function playActive(swiper) {
        el.querySelectorAll('video').forEach(v => { v.pause(); v.onended = null; });
        if (slideTimer) { clearTimeout(slideTimer); slideTimer = null; }
        const active = swiper.slides[swiper.activeIndex];
        const video = active && active.querySelector('video');
        if (video) {
            if (!video.getAttribute('src') && video.dataset.src) {
                // після window.load, а під прелоадером — ще й після прогріву (video-warmup.js), щоб не качати двічі
                var afterLoad = function () {
                    (window.videoWarmup ? window.videoWarmup.gate(6000) : Promise.resolve()).then(function () {
                        if (swiper.slides[swiper.activeIndex] === active) startVideo(video, swiper);
                    });
                };
                if (document.readyState !== 'complete') window.addEventListener('load', afterLoad, { once: true }); else afterLoad();
            } else {
                startVideo(video, swiper);
            }
        } else {
            // постер-слайд: гортаємо таймером
            slideTimer = setTimeout(function () { swiper.slideNext(); }, 5000);
        }
    }

    const swiper = new Swiper(el, {
        loop: true,
        speed: 600,
        // дотси клікабельні; трекпад/свайп вимкнені — інакше тільки автоплей (відео дограло → далі)
        pagination: { el: el.querySelector('.swiper-pagination'), clickable: true },
        allowTouchMove: false,
        simulateTouch: false,
        on: {
            init: function () { playActive(this); },
            slideChangeTransitionEnd: function () { playActive(this); },
        },
    });
});

/* ===== Відео-плитки imagesBlock: грають, коли блок у вʼюпорті ===== */
document.addEventListener('DOMContentLoaded', function () {
    const vids = document.querySelectorAll('.ib-scroll-video');
    if (!vids.length) return;
    const io = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
            const v = entry.target;
            if (entry.intersectionRatio >= 0.4) {
                v.play().catch(function () {});
            } else {
                v.pause();
            }
        });
    }, { threshold: [0, 0.4] });
    vids.forEach(v => io.observe(v));
});

/* Skip-link веде на <main>; id ставимо тут, бо <main> у кожного шаблону свій */
document.addEventListener('DOMContentLoaded', function () {
    var main = document.querySelector('main');
    if (main && !main.id) main.id = 'main';
    if (main && !main.hasAttribute('tabindex')) main.setAttribute('tabindex', '-1');
});


/* ===== Доступність попапів: фокус усередині відкритого діалогу, повернення на кнопку-відкривач =====
   Попапи відкриваються класом .active (свої обробники не чіпаємо) — стан ловимо спостерігачем. */
document.addEventListener('DOMContentLoaded', function () {
    const dialogs = document.querySelectorAll('.cart, .popupVideo, .popupPhoto, .popupProduct, .popupAbout');
    if (!dialogs.length) return;
    const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), video[controls], [tabindex]:not([tabindex="-1"])';
    let current = null;
    let opener = null;

    const focusables = (dialog) => Array.from(dialog.querySelectorAll(FOCUSABLE)).filter(el => el.offsetParent !== null);

    document.addEventListener('mousedown', (e) => { opener = e.target.closest('button, a, [tabindex]'); }, true);
    document.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') opener = document.activeElement; }, true);

    const observer = new MutationObserver((records) => {
        records.forEach((rec) => {
            const el = rec.target;
            const isOpen = el.classList.contains('active');
            const wasOpen = (rec.oldValue || '').split(/\s+/).includes('active');
            if (isOpen && !wasOpen) {
                current = el;
                const target = el.querySelector('[class*="__close"]') || focusables(el)[0] || el;
                setTimeout(() => { try { target.focus({ preventScroll: true }); } catch (err) { target.focus(); } }, 50);
            } else if (!isOpen && wasOpen && current === el) {
                current = null;
                if (opener && document.contains(opener)) { try { opener.focus({ preventScroll: true }); } catch (err) { opener.focus(); } }
            }
        });
    });
    dialogs.forEach(d => observer.observe(d, { attributes: true, attributeFilter: ['class'], attributeOldValue: true }));

    document.addEventListener('keydown', function (e) {
        if (e.key !== 'Tab' || !current || !current.classList.contains('active')) return;
        const list = focusables(current);
        if (!list.length) return;
        const first = list[0], last = list[list.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
});

/* ===== Плаваюча кнопка дзвінка: зʼявляється після 40% прокрутки ===== */
(function () {
    const fabs = document.querySelectorAll('[data-call-fab]');
    if (!fabs.length) return;
    const tick = () => {
        const max = document.documentElement.scrollHeight - window.innerHeight;
        const show = max > 0 && window.scrollY / max >= 0.4;
        fabs.forEach((fab) => fab.classList.toggle('is-visible', show));
    };
    window.addEventListener('scroll', tick, { passive: true });
    window.addEventListener('resize', tick);
    tick();
})();


/* ===== Маски телефонів з вибором країни (intl-tel-input, як на hydrophob.ua) =====
   Поля [data-phone-input]: прапорець + код країни (типово +380), strictMode пускає
   лише цифри в межах довжини. hydroPhoneFull() дає повний міжнародний номер або ''
   (поки номер невалідний). Перед сабмітом форми у саме поле пишеться повний номер;
   бекенд (common/lead, api/order.php) ще раз нормалізує до +380… */
window.hydroPhone = function (input) {
    if (!input || !window.intlTelInput) return null;
    if (input.hydroIti) return input.hydroIti;
    input.hydroIti = window.intlTelInput(input, {
        initialCountry: (input.dataset.defaultCountry || 'ua').toLowerCase(),
        countryOrder: ['ua', 'pl', 'de', 'cz', 'us', 'gb'], // Україна першою, а не Afghanistan
        i18n: ({ ru: { searchPlaceholder: 'Поиск страны', zeroSearchResults: 'Ничего не найдено' }, en: { searchPlaceholder: 'Search country', zeroSearchResults: 'No results found' } })[(document.documentElement.lang || '').slice(0, 2)] || { searchPlaceholder: 'Пошук країни', zeroSearchResults: 'Нічого не знайдено' },
        separateDialCode: true,
        strictMode: true,
        utilsScript: 'https://cdn.jsdelivr.net/npm/intl-tel-input@23/build/js/utils.js',
    });
    return input.hydroIti;
};
window.hydroPhoneFull = function (iti, input) {
    let digits = input.value.replace(/\D/g, '');
    if (!digits) return '';
    const valid = iti ? iti.isValidNumber() : null;
    if (valid === true) return iti.getNumber();
    if (valid === false) return '';
    // utils ще не довантажились (або вендор не завантажився) — проста перевірка довжини
    const data = (iti && iti.getSelectedCountryData()) || { iso2: 'ua', dialCode: '380' };
    const dial = String(data.dialCode || '380');
    if (data.iso2 === 'ua' && digits.charAt(0) === '0') digits = digits.slice(1);
    const ok = dial === '380' ? digits.length === 9 : digits.length >= 7 && digits.length <= 12;
    return ok ? '+' + dial + digits : '';
};
// capture-фаза: повний номер у полі раніше, ніж сабміт-обробник збере FormData
document.addEventListener('submit', (event) => {
    if (!event.target.querySelectorAll) return;
    event.target.querySelectorAll('[data-phone-input]').forEach((input) => {
        const full = window.hydroPhoneFull(input.hydroIti, input);
        if (full) input.value = full;
    });
}, true);

/* ===== Форма зворотного дзвінка: код країни, маска телефону, ajax на common/lead/send =====
   Кнопка активна лише коли є імʼя, валідний телефон і згода; після успіху форму
   змінює блок «дякуємо», у GA4 летить generate_lead. */
(function () {
    const form = document.getElementById('callback-form');
    if (!form) return;

    const nameInput = form.querySelector('input[name="name"]');
    const phoneInput = form.querySelector('input[name="tel"]');
    const phoneFull = form.querySelector('input[name="phone"]');
    const consent = form.querySelector('input[name="consent"]');
    const submit = form.querySelector('button[type="submit"]');
    const success = form.parentNode.querySelector('.callback__success');
    const errorFor = (key) => form.querySelector('[data-error-for="' + key + '"]');

    // маска intl-tel-input: прапорець + код країни, у hidden "phone" — повний номер
    const iti = window.hydroPhone(phoneInput);

    function formatPhone() {
        const full = window.hydroPhoneFull(iti, phoneInput);
        phoneFull.value = full;
        phoneInput.classList.toggle('phone-invalid', phoneInput.value.trim() !== '' && !full);
    }

    function sync() {
        const ok = nameInput.value.trim() !== '' && phoneFull.value !== '' && consent.checked;
        submit.disabled = !ok;
        submit.classList.toggle('btn-disabled', !ok);
    }

    function showErrors(errors) {
        form.querySelectorAll('.callback__error').forEach((el) => { el.hidden = true; el.textContent = ''; });
        Object.keys(errors || {}).forEach((key) => {
            const box = errorFor(key === 'tel' ? 'phone' : key) || errorFor('common');
            if (box) { box.textContent = errors[key]; box.hidden = false; }
        });
    }

    phoneInput.addEventListener('input', () => { formatPhone(); sync(); });
    phoneInput.addEventListener('countrychange', () => { formatPhone(); sync(); });
    nameInput.addEventListener('input', sync);
    consent.addEventListener('change', sync);
    sync();

    form.addEventListener('submit', (event) => {
        event.preventDefault();
        if (submit.disabled) return;
        submit.disabled = true;
        submit.classList.add('btn-disabled');
        showErrors({});

        fetch(form.action, { method: 'POST', body: new FormData(form), credentials: 'same-origin', headers: { 'X-Requested-With': 'XMLHttpRequest' } })
            .then((r) => r.json())
            .then((json) => {
                if (json.success) {
                    window.hydroTrack('generate_lead', { lead_type: 'callback', form: 'callback', currency: window.hydroCurrency });
                    form.hidden = true;
                    if (success) { success.hidden = false; success.focus && success.setAttribute('tabindex', '-1'); success.focus(); }
                    return;
                }
                const errors = json.errors || (typeof json.error === 'object' ? json.error : { common: json.error || (window.hydroT ? window.hydroT('callback.error') : '') });
                showErrors(errors);
                sync();
            })
            .catch(() => {
                showErrors({ common: window.hydroT ? window.hydroT('callback.error') : 'Не вдалося надіслати заявку. Спробуйте ще раз.' });
                sync();
            });
    });
})();

/* ===== Товар у кошику: «купити в один клік» вимикається =====
   Кошик тут живе в localStorage (hydrophob_cart), тож стан однаковий і
   після перезавантаження, і одразу після додавання (подія hydro:cart). */
window.hydroInCart = function (id) {
    if (!id) return false;
    try {
        var list = JSON.parse(localStorage.getItem('hydrophob_cart')) || [];
        return list.some(function (item) { return String(item.id) === String(id) && Number(item.qty) > 0; });
    } catch (e) {
        return false;
    }
};
(function () {
    function syncQuick() {
        document.querySelectorAll('.quick-order-open[data-product-id]').forEach(function (btn) {
            var added = window.hydroInCart(btn.dataset.productId);
            btn.disabled = added;
            btn.toggleAttribute('data-fast-incart', added);
        });
    }
    window.addEventListener('hydro:cart', syncQuick);
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', syncQuick);
    else syncQuick();
})();


/* ===== «Купити в один клік»: попап на картках каталогу, ajax на common/lead/send (form=quick_order) =====
   Телефон — та сама маска й довідник кодів, що у формі зворотного дзвінка. */
(function () {
    const popup = document.querySelector('.popupQuick');
    if (!popup) return;

    const form = popup.querySelector('#quick-order-form');
    const nameInput = form.querySelector('input[name="name"]');
    const phoneInput = form.querySelector('input[name="tel"]');
    const phoneFull = form.querySelector('input[name="phone"]');
    const consent = form.querySelector('input[name="consent"]');
    const productInput = form.querySelector('input[name="product"]');
    const submit = form.querySelector('button[type="submit"]');
    const success = popup.querySelector('.popupQuick__success');
    const errorFor = (key) => form.querySelector('[data-error-for="' + key + '"]');

    // маска intl-tel-input, як у формі зворотного дзвінка: у hidden "phone" — повний номер
    const iti = window.hydroPhone(phoneInput);

    function formatPhone() {
        const full = window.hydroPhoneFull(iti, phoneInput);
        phoneFull.value = full;
        phoneInput.classList.toggle('phone-invalid', phoneInput.value.trim() !== '' && !full);
    }

    function sync() {
        const ok = nameInput.value.trim() !== '' && phoneFull.value !== '' && consent.checked && productInput.value !== '';
        submit.disabled = !ok;
        submit.classList.toggle('btn-disabled', !ok);
    }

    function showErrors(errors) {
        form.querySelectorAll('.callback__error').forEach((el) => { el.hidden = true; el.textContent = ''; });
        Object.keys(errors || {}).forEach((key) => {
            const box = errorFor(key === 'tel' ? 'phone' : key) || errorFor('common');
            if (box) { box.textContent = errors[key]; box.hidden = false; }
        });
    }

    function open(btn) {
        productInput.value = btn.dataset.productId || '';
        // назву беремо з картки (вона вже перекладена мовним перемикачем), а не з атрибута
        const slide = btn.closest('.product__slide');
        const titleEl = slide && slide.querySelector('.product__slide-title');
        popup.querySelector('.popupQuick__product-title').textContent = (titleEl ? titleEl.textContent : btn.dataset.productTitle || '').trim();
        popup.querySelector('.popupQuick__product-price').textContent = btn.dataset.productPrice || '';
        form.hidden = false;
        success.hidden = true;
        showErrors({});
        sync();
        popup.classList.add('active');
        document.body.classList.add('no-scroll');
        nameInput.focus();
    }

    function close() {
        popup.classList.remove('active');
        document.body.classList.remove('no-scroll');
    }

    document.addEventListener('click', (e) => {
        const btn = e.target.closest('.quick-order-open');
        if (btn) { e.preventDefault(); open(btn); }
    });
    popup.querySelector('.popupQuick__close').addEventListener('click', close);
    popup.addEventListener('click', (e) => { if (e.target === popup || e.target.classList.contains('container')) close(); });

    phoneInput.addEventListener('input', () => { formatPhone(); sync(); });
    phoneInput.addEventListener('countrychange', () => { formatPhone(); sync(); });
    nameInput.addEventListener('input', sync);
    consent.addEventListener('change', sync);

    form.addEventListener('submit', (event) => {
        event.preventDefault();
        if (submit.disabled) return;
        submit.disabled = true;
        submit.classList.add('btn-disabled');
        showErrors({});

        fetch(form.action, { method: 'POST', body: new FormData(form), credentials: 'same-origin', headers: { 'X-Requested-With': 'XMLHttpRequest' } })
            .then((r) => r.json())
            .then((json) => {
                if (json.success) {
                    (function () {
                        const prod = (window.HYDRO_PRODUCTS || []).find(x => x.id === productInput.value);
                        const params = { lead_type: 'quick_order', form: 'quick_order', item_id: productInput.value, currency: window.hydroCurrency };
                        if (prod) { params.value = Number(prod.price) || 0; params.items = [window.hydroItem(prod, 1)]; }
                        window.hydroTrack('generate_lead', params);
                    })();
                    form.reset();
                    phoneFull.value = '';
                    form.hidden = true;
                    success.hidden = false;
                    return;
                }
                const errors = json.errors || (typeof json.error === 'object' ? json.error : { common: json.error || '' });
                showErrors(errors);
                sync();
            })
            .catch(() => {
                showErrors({ common: window.hydroT ? (window.hydroT('callback.error') || '') : '' });
                sync();
            });
    });
})();

/* Кнопка «нагору»: зʼявляється після двох екранів, стоїть у стовпчику
   над «подзвонити» і кошиком, щоб нічого не перекривалось. */
(function () {
    if (document.querySelector('[data-to-top]')) return;

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'hp-totop';
    btn.setAttribute('data-to-top', '');
    btn.setAttribute('aria-label', 'Нагору');
    btn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m18 15-6-6-6 6"/></svg>';
    document.body.appendChild(btn);

    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    btn.addEventListener('click', function () {
        window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
    });

    var ticking = false;

    window.addEventListener('scroll', function () {
        if (ticking) return;
        ticking = true;
        requestAnimationFrame(function () {
            ticking = false;
            btn.classList.toggle('is-visible', window.scrollY > window.innerHeight * 2);
        });
    }, { passive: true });
})();



/* ===== Липка панель купівлі =====
   Каталог тут — слайдер на лендінгу, а не окрема сторінка товару, тому панель
   показує саме той товар, що зараз активний у слайдері. Зʼявляється, коли
   слайдер пішов вище екрана: на комп'ютері зверху під шапкою, на телефоні знизу.
   Кнопка просто натискає «Купити» активного слайда, щоб логіка лишалась одна. */
(function () {
    var slider = document.querySelector('.product__slider');
    if (!slider || !window.matchMedia) return;

    var desktop = window.matchMedia('(min-width: 768px)');
    var header = document.querySelector('.header');
    var bar = null;
    var waiting = false;

    function slide() {
        return slider.querySelector('.product__slide.swiper-slide-active') || slider.querySelector('.product__slide');
    }

    function build() {
        if (bar) return bar;

        bar = document.createElement('div');
        bar.className = 'hp-buybar';
        bar.innerHTML = '<div class="hp-buybar__inner">'
            + '<img class="hp-buybar__img" src="" alt="" width="48" height="48">'
            + '<div class="hp-buybar__info">'
            + '<span class="hp-buybar__title"></span>'
            + '<span class="hp-buybar__pricebox hp-buybar__pricebox--mobile"></span>'
            + '</div>'
            + '<div class="hp-buybar__pricebox hp-buybar__pricebox--desktop">'
            + '<span class="hp-buybar__price"></span>'
            + '</div>'
            + '<button type="button" class="hp-buybar__btn"></button>'
            + '</div>';

        document.body.appendChild(bar);

        movePrice();
        desktop.addEventListener('change', movePrice);

        bar.querySelector('.hp-buybar__btn').addEventListener('click', function () {
            var buy = slide() && slide().querySelector('.product__slide-buy');
            if (buy) buy.click();
        });

        return bar;
    }

    // ціна живе в одному місці: на телефоні під назвою, на ПК окремою колонкою
    function movePrice() {
        if (!bar) return;

        var to = bar.querySelector(desktop.matches ? '.hp-buybar__pricebox--desktop' : '.hp-buybar__pricebox--mobile');
        var from = bar.querySelector(desktop.matches ? '.hp-buybar__pricebox--mobile' : '.hp-buybar__pricebox--desktop');

        [].slice.call(from.children).forEach(function (el) { to.appendChild(el); });
    }

    /* Кнопка панелі має виглядати як справжня «Купити» цього сайту */
    function skin() {
        var buy = slide() && slide().querySelector('.product__slide-buy');
        if (!bar || !buy || !window.getComputedStyle) return;

        var from = window.getComputedStyle(buy);
        var to = bar.querySelector('.hp-buybar__btn').style;

        to.background = from.backgroundImage !== 'none' ? from.backgroundImage : from.backgroundColor;
        to.color = from.color;
        to.borderRadius = from.borderRadius;
        to.fontFamily = from.fontFamily;
        to.fontWeight = from.fontWeight;
        to.letterSpacing = from.letterSpacing;
        to.textTransform = from.textTransform;
    }

    /* ПК: плашка знизу. Телефон: зверху, одразу під шапкою (її нижній край
       міряємо щоразу — шапка fixed і міняє висоту). */
    function place() {
        if (!bar) return;

        if (desktop.matches) {
            document.documentElement.style.setProperty('--hp-buybar-top', '0px');
            return;
        }

        var top = 0;

        if (header) {
            var pos = getComputedStyle(header).position;

            if (pos === 'fixed' || pos === 'sticky') {
                var box = header.getBoundingClientRect();
                if (box.top <= 1) top = Math.max(0, Math.round(box.bottom));
            }
        }

        document.documentElement.style.setProperty('--hp-buybar-top', top + 'px');
    }
    function sync() {
        if (!bar) return;

        var current = slide();
        if (!current) return;

        var img = current.querySelector('.product__slide-image img');
        var photo = bar.querySelector('.hp-buybar__img');

        if (img && photo) {
            photo.src = img.currentSrc || img.getAttribute('src') || '';
            photo.alt = '';
        }

        var name = current.querySelector('.product__slide-title');
        bar.querySelector('.hp-buybar__title').textContent = name ? name.textContent.trim() : '';

        var price = current.querySelector('.product__slide-price');
        bar.querySelector('.hp-buybar__price').textContent = price ? price.textContent.trim() : '';

        var buy = current.querySelector('.product__slide-buy');
        bar.querySelector('.hp-buybar__btn').textContent = buy ? buy.textContent.trim() : '';

        skin();

        // активний товар уже в кошику — плашка ховається; прибрали — повертається
        var visible = wanted && !inCart();
        if (bar.classList.contains('is-visible') !== visible) {
            bar.classList.toggle('is-visible', visible);
            document.body.classList.toggle('has-buybar', visible);
        }
    }

    // товар активного слайда вже в кошику — плашка «купити» не потрібна
    function inCart() {
        var current = slide();
        return !!(current && window.hydroInCart && window.hydroInCart(current.dataset.productId));
    }

    var wanted = false;

    function show(on) {
        wanted = on;
        build();
        sync();
        place();
        var visible = on && !inCart();
        bar.classList.toggle('is-visible', visible);
        document.body.classList.toggle('has-buybar', visible);
    }

    window.addEventListener('hydro:cart', sync);

    if ('IntersectionObserver' in window) {
        new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) { show(!entry.isIntersecting && entry.boundingClientRect.top < 0); });
        }, { threshold: 0 }).observe(slider);
    }

    // активний слайд змінився — панель показує вже інший товар
    if (typeof productSwiper !== 'undefined' && productSwiper && productSwiper.on) {
        productSwiper.on('slideChange', function () { window.setTimeout(sync, 50); });
    }

    function later() {
        if (waiting) return;
        waiting = true;
        requestAnimationFrame(function () { waiting = false; place(); });
    }

    window.addEventListener('scroll', later, { passive: true });
    window.addEventListener('resize', later);
})();

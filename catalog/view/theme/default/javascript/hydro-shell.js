document.addEventListener('DOMContentLoaded', function () {
    const burger = document.querySelector('.header__burger');
    const menu = document.querySelector('.header__menu');
    if (burger && menu) {
        const mobile = matchMedia('(max-width: 767px)');
        const sync = () => { const open = menu.classList.contains('active'); burger.setAttribute('aria-expanded', String(open)); menu.inert = mobile.matches && !open; };
        burger.addEventListener('click', () => { menu.classList.toggle('active'); sync(); });
        document.addEventListener('keydown', e => { if (e.key === 'Escape' && menu.classList.contains('active')) { menu.classList.remove('active'); sync(); burger.focus(); } });
        mobile.addEventListener('change', sync); sync();
    }
    document.querySelectorAll('.header__lang-selected').forEach(button => {
        const block = button.closest('.header__lang');
        button.addEventListener('click', () => { const open = block.classList.toggle('active'); button.setAttribute('aria-expanded', String(open)); });
        document.addEventListener('click', e => { if (!block.contains(e.target)) { block.classList.remove('active'); button.setAttribute('aria-expanded', 'false'); } });
    });
});

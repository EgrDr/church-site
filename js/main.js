(() => {
  'use strict';

  const EVENTS_CSV_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vTq9IkoFjK6v97YBv_v11QHoje0YTd81o-J1QR-G91d8i7wry819zv7gHNIRrvps9bLkmJ2lZZ3y_TR/pub?gid=893808356&single=true&output=csv';
  const WEEKDAY_LABELS = ['ВС', 'ПН', 'ВТ', 'СР', 'ЧТ', 'ПТ', 'СБ'];
  const MONTH_LABELS = [
    'ЯНВАРЬ', 'ФЕВРАЛЬ', 'МАРТ', 'АПРЕЛЬ', 'МАЙ', 'ИЮНЬ',
    'ИЮЛЬ', 'АВГУСТ', 'СЕНТЯБРЬ', 'ОКТЯБРЬ', 'НОЯБРЬ', 'ДЕКАБРЬ'
  ];
  const ADDRESSES = [
    {
      name: 'Воскресное богослужение',
      address: 'ул. Свободы, 73 (ДЦ Икар, 2 этаж, аудитория 220)',
      coords: [39.183652, 51.662921]
    },
    {
      name: 'Молодёжное служение',
      address: 'ул. Карла Маркса, 72 (3 этаж, ивент-пространство «Кислород»)',
      coords: [39.203763, 51.666037]
    }
  ];

  function createElement(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  // Слайдер
  function initSlider() {
    const slider = document.querySelector('.hero-track');
    if (!slider) return;

    const slides = [...slider.querySelectorAll('.item')];
    if (!slides.length) return;

    let currentSlide = 0;
    let gesture = null;

    function updateSlider() {
      slides.forEach(slide => slide.classList.remove('active', 'prev', 'next'));
      slides[currentSlide].classList.add('active');
      if (slides.length > 1) {
        slides[(currentSlide - 1 + slides.length) % slides.length].classList.add('prev');
        slides[(currentSlide + 1) % slides.length].classList.add('next');
      }
    }
    requestAnimationFrame(() => {
  requestAnimationFrame(() => {
    document.querySelector('.slider').classList.remove('is-initializing');
  });
});

    function moveSlide(direction) {
      currentSlide = (currentSlide + direction + slides.length) % slides.length;
      updateSlider();
    }

    slider.querySelector('.hero-arrow-prev')?.addEventListener('click', () => moveSlide(-1));
    slider.querySelector('.hero-arrow-next')?.addEventListener('click', () => moveSlide(1));

    slider.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0 || event.target.closest('button, a')) return;
      gesture = { id: event.pointerId, x: event.clientX, y: event.clientY };
      slider.setPointerCapture(event.pointerId);
    });

    slider.addEventListener('pointerup', event => {
      if (!gesture || event.pointerId !== gesture.id) return;
      const distanceX = event.clientX - gesture.x;
      const distanceY = event.clientY - gesture.y;
      gesture = null;
      if (Math.abs(distanceX) >= 50 && Math.abs(distanceX) > Math.abs(distanceY)) {
        moveSlide(distanceX < 0 ? 1 : -1);
      }
    });

    slider.addEventListener('pointercancel', () => { gesture = null; });
    slider.addEventListener('lostpointercapture', () => { gesture = null; });
    updateSlider();
  }

  function toISODate(date) {
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${date.getFullYear()}-${month}-${day}`;
  }

  function isValidDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(`${value}T00:00:00`);
    return !Number.isNaN(date.getTime()) && toISODate(date) === value;
  }

  function getCalendarRange(today) {
    let start = new Date(today.getFullYear(), today.getMonth(), 1);

    try {
      const savedMonth = localStorage.getItem('calendarMonth');
      if (savedMonth) {
        const saved = new Date(`${savedMonth}-01T00:00:00`);
        if (!Number.isNaN(saved.getTime()) && (
          saved.getFullYear() !== today.getFullYear() || saved.getMonth() !== today.getMonth()
        )) {
          start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
        }
      }
      localStorage.setItem('calendarMonth', toISODate(today).slice(0, 7));
    } catch (error) {
      console.warn('Не удалось сохранить месяц календаря:', error);
    }

    return { start, end: new Date(start.getFullYear(), start.getMonth() + 4, 0) };
  }

  function getTimeInMinutes(time) {
    const match = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(time);
    if (!match || Number(match[1]) > 23 || Number(match[2]) > 59) return Infinity;
    return Number(match[1]) * 60 + Number(match[2]);
  }

  // Календарь
  function initCalendar() {
    const strip = document.getElementById('dateStrip');
    const eventList = document.getElementById('eventList');
    if (!strip || !eventList) return;

    const today = new Date();
    const range = getCalendarRange(today);
    let selectedDate = toISODate(today);
    let allEvents = [];
    let loadState = 'loading';
    let activePill = null;
    const datePills = new Map();

    strip.setAttribute('aria-label', 'Выберите дату');
    eventList.setAttribute('aria-live', 'polite');

    function centerDate(pill) {
      const pillRect = pill.getBoundingClientRect();
      const stripRect = strip.getBoundingClientRect();
      const target = strip.scrollLeft + pillRect.left - stripRect.left - strip.clientLeft
        - (strip.clientWidth - pillRect.width) / 2;
      const maxScroll = Math.max(0, strip.scrollWidth - strip.clientWidth);
      strip.scrollTo({ left: Math.max(0, Math.min(target, maxScroll)), behavior: 'instant' });
    }

    function renderEvents() {
      eventList.setAttribute('aria-busy', String(loadState === 'loading'));
      if (loadState !== 'ready') {
        const message = loadState === 'loading'
          ? 'Загружаем события…'
          : 'Не удалось загрузить события. Попробуйте обновить страницу.';
        eventList.replaceChildren(createElement('p', 'no-events', message));
        return;
      }

      const weekday = new Date(`${selectedDate}T00:00:00`).getDay();
      const events = allEvents
        .filter(event => event.type === 'once'
          ? event.date === selectedDate
          : event.weekday === weekday)
        .sort((first, second) => getTimeInMinutes(first.time) - getTimeInMinutes(second.time));

      if (!events.length) {
        eventList.replaceChildren(createElement('p', 'no-events', 'На этот день событий нет.'));
        return;
      }

      const cards = events.map(event => {
        const card = createElement('article', 'event-card');
        const info = createElement('div', 'event-info');
        info.append(
          createElement('h3', 'event-title', event.title),
          createElement('p', 'event-location', event.location)
        );
        card.append(createElement('div', 'event-time', event.time), info);
        return card;
      });
      eventList.replaceChildren(...cards);
    }

    function selectDate(pill) {
      if (activePill) {
        activePill.classList.remove('is-active');
        activePill.setAttribute('aria-pressed', 'false');
      }
      activePill = pill;
      selectedDate = pill.dataset.date;
      pill.classList.add('is-active');
      pill.setAttribute('aria-pressed', 'true');
      centerDate(pill);
      renderEvents();
    }

    const fragment = document.createDocumentFragment();
    for (let date = new Date(range.start); date <= range.end; date.setDate(date.getDate() + 1)) {
      const pill = createElement('button', 'date-pill');
      const weekday = date.getDay();
      const month = date.getMonth();
      const iso = toISODate(date);
      pill.type = 'button';
      pill.dataset.date = iso;
      pill.setAttribute('aria-pressed', 'false');
      pill.setAttribute('aria-label', date.toLocaleDateString('ru-RU', {
        day: 'numeric', month: 'long', year: 'numeric', weekday: 'long'
      }));
      if (weekday === 0 || weekday === 6) pill.classList.add('is-weekend');
      if (date.getDate() === 1) {
        pill.classList.add('is-month-start');
        pill.dataset.month = MONTH_LABELS[month];
      }
      pill.append(
        createElement('span', 'num', String(date.getDate())),
        createElement('span', 'dow', WEEKDAY_LABELS[weekday])
      );
      pill.addEventListener('click', () => selectDate(pill));
      datePills.set(iso, pill);
      fragment.append(pill);
    }
    strip.replaceChildren(fragment);
    selectDate(datePills.get(selectedDate));

    document.getElementById('datePrev')?.addEventListener('click', () => {
      strip.scrollBy({ left: -300, behavior: 'smooth' });
    });
    document.getElementById('dateNext')?.addEventListener('click', () => {
      strip.scrollBy({ left: 300, behavior: 'smooth' });
    });
    window.addEventListener('resize', () => centerDate(activePill));

    function showLoadError(error) {
      loadState = 'error';
      console.error('Ошибка загрузки событий:', error);
      renderEvents();
    }

    function receiveEvents(results) {
      if (!Array.isArray(results.data) || results.errors?.length) {
        showLoadError(results.errors || 'Некорректные данные таблицы');
        return;
      }

      const fields = results.meta?.fields || [];
      if (!['active', 'type', 'title'].every(field => fields.includes(field))) {
        showLoadError('В таблице отсутствуют обязательные столбцы active, type или title');
        return;
      }

      allEvents = results.data.map(row => {
        const event = {};
        for (const [key, value] of Object.entries(row)) {
          event[key] = String(value ?? '').trim();
        }
        event.active = ['true', '1'].includes((event.active || '').toLowerCase());
        event.type = (event.type || '').toLowerCase();
        if (event.type === 'weekly') {
          const weekday = Number(event.weekday);
          event.weekday = event.weekday !== '' && Number.isInteger(weekday)
            && weekday >= 1 && weekday <= 7 ? weekday % 7 : null;
        }
        event.time = event.time || '';
        event.location = event.location || '';
        return event;
      }).filter(event => event.active && event.title && (
        (event.type === 'once' && isValidDate(event.date))
        || (event.type === 'weekly' && event.weekday !== null)
      ));
      loadState = 'ready';
      renderEvents();
    }

    if (typeof window.Papa?.parse !== 'function') {
      showLoadError('Библиотека Papa Parse не загрузилась');
      return;
    }

    try {
      window.Papa.parse(EVENTS_CSV_URL, {
        download: true,
        header: true,
        skipEmptyLines: 'greedy',
        transformHeader: header => header.replace(/^\uFEFF/, '').trim(),
        complete: receiveEvents,
        error: showLoadError
      });
    } catch (error) {
      showLoadError(error);
    }
  }

  function pinSvg(color) {
    return `<svg viewBox="0 0 36 46" width="100%" height="100%" aria-hidden="true">
      <path d="M18 0C8 0 0 8 0 18c0 13 18 28 18 28s18-15 18-28C36 8 28 0 18 0z" fill="${color}"/>
      <circle cx="18" cy="18" r="7" fill="#fff"/>
    </svg>`;
  }

  // Адреса и карта
  async function initAddresses() {
    const list = document.getElementById('address-list');
    const mapElement = document.getElementById('map');
    if (!list || !mapElement) return;

    let map = null;
    let selectedAddress = ADDRESSES[0];
    let resizeFrame = null;
    const buttons = [];

    function getMapMargin() {
      return window.matchMedia('(min-width: 769px)').matches
        ? [60, 60, 60, 520]
        : [0, 0, 0, 0];
    }

    function focusAddress(item) {
      if (!map) return;
      selectedAddress = item;
      map.update({ location: { center: item.coords, zoom: 16, duration: 600 } });
    }

    function updateMapLayout() {
      if (!map || resizeFrame !== null) return;
      resizeFrame = window.requestAnimationFrame(() => {
        resizeFrame = null;
        if (!map) return;
        map.update({
          margin: getMapMargin(),
          location: { center: selectedAddress.coords, zoom: map.zoom, duration: 0 }
        });
      });
    }

    const status = createElement('p', 'no-events', 'Загружаем карту…');
    status.setAttribute('role', 'status');
    mapElement.replaceChildren(status);
    list.replaceChildren();

    ADDRESSES.forEach(item => {
      const li = createElement('li', 'addresses__item');
      const info = createElement('div');
      const button = createElement('button', 'addresses__go');
      info.append(
        createElement('div', 'addresses__name', item.name),
        createElement('div', 'addresses__street', item.address)
      );
      button.type = 'button';
      button.disabled = true;
      button.setAttribute('aria-label', `Показать ${item.name} на карте`);
      const icon = createElement('span');
      icon.style.cssText = 'width:15px;height:20px;display:block';
      icon.innerHTML = pinSvg('#f5b700');
      button.append(icon);
      button.addEventListener('click', () => focusAddress(item));
      buttons.push(button);
      li.append(info, button);
      list.append(li);
    });

    try {
      const api = window.ymaps3;
      if (!api) throw new Error('Библиотека Яндекс Карт не загрузилась');
      await api.ready;
      const { YMap, YMapDefaultSchemeLayer, YMapDefaultFeaturesLayer, YMapMarker, YMapControls } = api;
      const { YMapZoomControl } = await api.import('@yandex/ymaps3-controls@0.0.1');
      status.remove();
      map = new YMap(mapElement, {
        location: { center: selectedAddress.coords, zoom: 14 },
        margin: getMapMargin()
      }, [new YMapDefaultSchemeLayer({}), new YMapDefaultFeaturesLayer({})]);

      map.addChild(new YMapControls({ position: 'right' }).addChild(new YMapZoomControl({})));
      ADDRESSES.forEach(item => {
        const pin = createElement('div', 'pin');
        pin.innerHTML = pinSvg('#e0662b');
        pin.title = item.name;
        pin.addEventListener('click', () => focusAddress(item));
        map.addChild(new YMapMarker({ coordinates: item.coords }, pin));
      });
      buttons.forEach(button => { button.disabled = false; });
      window.addEventListener('resize', updateMapLayout);
      if (typeof ResizeObserver === 'function') {
        const resizeObserver = new ResizeObserver(updateMapLayout);
        resizeObserver.observe(mapElement);
      }
    } catch (error) {
      map = null;
      console.error('Ошибка загрузки карты:', error);
      const message = createElement('p', 'no-events', 'Не удалось загрузить карту. Адреса указаны в списке.');
      message.setAttribute('role', 'status');
      mapElement.replaceChildren(message);
    }
  }

  initSlider();
  initCalendar();
  initAddresses();
})();

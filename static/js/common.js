// Общие функции для всех страниц

// меню на телефоне
document.getElementById('menuBtn').addEventListener('click', function () {
    document.getElementById('nav').classList.toggle('open');
});

// формулы через KaTeX
function renderMath(el) {
    if (window.renderMathInElement) {
        renderMathInElement(el || document.body, {
            delimiters: [
                {left: '$$', right: '$$', display: true},
                {left: '\\(', right: '\\)', display: false}
            ],
            throwOnError: false,
            strict: false
        });
    }
}

document.addEventListener('DOMContentLoaded', function () {
    renderMath();
});

// запрос к серверу, возвращает {ok, data}
async function api(url, body) {
    try {
        const resp = await fetch(url, {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify(body)
        });
        const data = await resp.json();
        return {ok: resp.ok, data: data};
    } catch (e) {
        return {ok: false, data: {errors: {_: 'Нет связи с сервером'}}};
    }
}

// число в русском формате (запятая)
function fmt(x, digits) {
    if (x === null || x === undefined || isNaN(x)) return '-';
    if (digits === undefined) digits = 2;
    return Number(x).toLocaleString('ru-RU', {maximumFractionDigits: digits});
}

// значения полей формы в объект
function formValues(form) {
    const obj = {};
    form.querySelectorAll('input[name], select[name]').forEach(function (inp) {
        obj[inp.name] = inp.value.trim() === '' ? null : Number(inp.value.replace(',', '.'));
    });
    return obj;
}

// проверка полей по атрибутам min и max
function validateForm(form) {
    const errors = {};
    form.querySelectorAll('input[name]').forEach(function (inp) {
        if (inp.type === 'range') return;
        const raw = inp.value.trim().replace(',', '.');
        const val = Number(raw);
        const min = inp.getAttribute('min');
        const max = inp.getAttribute('max');
        if (raw === '' || isNaN(val)) {
            errors[inp.name] = 'Введите число';
        } else if ((min !== null && val < Number(min)) || (max !== null && val > Number(max))) {
            errors[inp.name] = 'Допустимо от ' + min + ' до ' + max;
        }
    });
    return errors;
}

// показать ошибки под полями
function showErrors(form, errors) {
    form.querySelectorAll('.error[data-err]').forEach(function (el) {
        el.textContent = errors[el.dataset.err] || '';
    });
    form.querySelectorAll('input[name]').forEach(function (inp) {
        inp.classList.toggle('invalid', !!errors[inp.name]);
    });
    if (errors._) alert(errors._);
}

// задержка для автопересчёта, чтобы не слать запрос на каждый символ
function debounce(fn, ms) {
    let timer = null;
    return function () {
        clearTimeout(timer);
        timer = setTimeout(fn, ms);
    };
}

// связать ползунок с числовым полем
function linkRange(range, number, out) {
    range.addEventListener('input', function () {
        number.value = range.value;
        if (out) out.textContent = range.value;
        number.dispatchEvent(new Event('input', {bubbles: true}));
    });
    number.addEventListener('input', function () {
        range.value = number.value;
        if (out) out.textContent = number.value;
    });
}

// ---------- графики ----------

const COLORS = ['#b45309', '#2563eb', '#16a34a', '#9333ea', '#dc2626', '#0891b2', '#ca8a04'];

if (window.Chart) {
    Chart.defaults.font.family = '"Segoe UI", Roboto, Arial, sans-serif';
    Chart.defaults.maintainAspectRatio = false;
}

// настройки линейного графика с осями
function lineOptions(title, xTitle, yTitle, yMax) {
    return {
        animation: {duration: 300},
        interaction: {mode: 'nearest', intersect: false},
        plugins: {
            title: {display: true, text: title, font: {size: 14}},
            legend: {position: 'bottom'}
        },
        scales: {
            x: {type: 'linear', title: {display: true, text: xTitle}},
            y: {title: {display: true, text: yTitle}, min: 0, max: yMax}
        }
    };
}

// массивы x и y в точки для Chart.js
function points(xs, ys) {
    return xs.map(function (x, i) { return {x: x, y: ys[i]}; });
}

function lineSet(label, data, color, extra) {
    return Object.assign({
        label: label,
        data: data,
        borderColor: color,
        backgroundColor: color,
        borderWidth: 2,
        pointRadius: 0,
        tension: 0.2
    }, extra || {});
}

// ---------- эксперименты (хранятся в браузере) ----------

const DEFAULT_EXPERIMENTS = [
    {n: 100, t: 10}, {n: 200, t: 10}, {n: 300, t: 10}, {n: 400, t: 10}, {n: 500, t: 10},
    {n: 300, t: 5}, {n: 300, t: 15},
    {n: 150, t: 20}, {n: 500, t: 6}
];

function loadExperiments() {
    try {
        const list = JSON.parse(localStorage.getItem('experiments'));
        if (Array.isArray(list) && list.length) return list;
    } catch (e) { /* ничего */ }
    return DEFAULT_EXPERIMENTS.slice();
}

function saveExperiments(list) {
    localStorage.setItem('experiments', JSON.stringify(list));
}

// Страница "Моделирование"

const simForm = document.getElementById('simForm');
const lkmForm = document.getElementById('lkmForm');
const autoCalc = document.getElementById('autoCalc');
const kSelect = document.getElementById('kSelect');
const kInput = simForm.elements.k;

let simChart = null;
let lkmChart = null;
let lastRegime = null;

linkRange(document.getElementById('nRange'), simForm.elements.n, document.getElementById('nOut'));
linkRange(document.getElementById('tRange'), simForm.elements.t, document.getElementById('tOut'));

// выбор k из списка
kSelect.addEventListener('change', function () {
    if (kSelect.value !== 'custom') {
        kInput.value = kSelect.value;
        kInput.dispatchEvent(new Event('input', {bubbles: true}));
    } else {
        kInput.focus();
    }
});
kInput.addEventListener('input', function () {
    const opt = Array.from(kSelect.options).find(o => o.value === kInput.value);
    kSelect.value = opt ? opt.value : 'custom';
});

// ---------- однородность ----------

async function calculate() {
    const errors = validateForm(simForm);
    showErrors(simForm, errors);
    if (Object.keys(errors).length) return;

    const params = formValues(simForm);
    const res = await api('/api/calculate', params);
    if (!res.ok) {
        showErrors(simForm, res.data.errors || {});
        return;
    }
    const r = res.data;
    lastRegime = {n: r.n, t: r.t};

    document.getElementById('rH').textContent = fmt(r.H, 2) + ' %';
    document.getElementById('rE').textContent = fmt(r.E, 2);
    document.getElementById('rEV').textContent = fmt(r.E_per_l, 4);
    document.getElementById('rTneed').textContent = fmt(r.t_need, 2) + ' мин';

    const st = document.getElementById('rStatus');
    if (r.ok) {
        st.className = 'status ok';
        st.textContent = 'Требуемая однородность ' + params.h_req + '% достигнута.';
    } else {
        st.className = 'status bad';
        st.textContent = 'Однородность ниже требуемой (' + params.h_req + '%). ' +
            (r.need_in_range
                ? 'При n = ' + r.n + ' об/мин нужно смешивать не меньше ' + fmt(r.t_need, 2) + ' мин.'
                : 'При n = ' + r.n + ' об/мин требуемая однородность не достигается за 20 мин, нужно увеличить скорость.');
    }

    drawSimChart(r, params);
}

function drawSimChart(r, params) {
    const datasets = [
        lineSet('H(t) при n = ' + r.n + ' об/мин', points(r.curve_t, r.curve_h), COLORS[0]),
        lineSet('Требуемая H = ' + params.h_req + '%', [{x: 0, y: params.h_req}, {x: 20, y: params.h_req}],
            COLORS[4], {borderDash: [6, 4], borderWidth: 1.5}),
        lineSet('Текущий режим', [{x: r.t, y: r.H}], COLORS[1], {pointRadius: 7, showLine: false})
    ];
    if (simChart) {
        simChart.data.datasets = datasets;
        simChart.update();
    } else {
        simChart = new Chart(document.getElementById('simChart'), {
            type: 'line',
            data: {datasets: datasets},
            options: lineOptions('Однородность смеси от времени смешивания', 'Время t, мин', 'Однородность H, %', 100)
        });
    }
}

const autoRun = debounce(function () {
    if (autoCalc.checked) {
        calculate();
        calculateLkm();
    }
}, 300);

simForm.addEventListener('input', autoRun);
simForm.addEventListener('submit', function (e) {
    e.preventDefault();
    calculate();
});

document.getElementById('resetBtn').addEventListener('click', function () {
    simForm.reset();
    document.getElementById('nOut').textContent = simForm.elements.n.value;
    document.getElementById('tOut').textContent = simForm.elements.t.value;
    calculate();
    calculateLkm();
});

document.getElementById('addExpBtn').addEventListener('click', function () {
    const msg = document.getElementById('addMsg');
    if (!lastRegime) return;
    const list = loadExperiments();
    list.push(lastRegime);
    saveExperiments(list);
    msg.textContent = 'Добавлено (n = ' + lastRegime.n + ', t = ' + lastRegime.t + '). Всего опытов: ' + list.length;
});

// ---------- концентрация растворителя ----------

async function calculateLkm() {
    const errors = validateForm(lkmForm);
    const vErr = validateForm(simForm).V;
    if (vErr) errors.V = 'Объём смеси: ' + vErr;
    showErrors(lkmForm, errors);
    if (Object.keys(errors).length) return;

    const params = formValues(lkmForm);
    params.V = Number(simForm.elements.V.value);
    const res = await api('/api/lkm', params);
    if (!res.ok) {
        showErrors(lkmForm, res.data.errors || {});
        return;
    }
    const r = res.data;
    document.getElementById('lG').textContent = fmt(r.G) + ' л/мин';
    document.getElementById('lP').textContent = fmt(r.P) + ' %';
    document.getElementById('lT').textContent = fmt(r.T) + ' мин';
    document.getElementById('l95').textContent = fmt(r.t95) + ' мин';
    document.getElementById('lSet').textContent = r.t_set === null ? 'не входит' : fmt(r.t_set) + ' мин';

    const tEnd = r.curve_t[r.curve_t.length - 1];
    const datasets = [
        lineSet('C(t)', points(r.curve_t, r.curve_c), COLORS[0]),
        lineSet('Cmin', [{x: 0, y: params.Cmin}, {x: tEnd, y: params.Cmin}], COLORS[2], {borderDash: [6, 4], borderWidth: 1.5}),
        lineSet('Cmax', [{x: 0, y: params.Cmax}, {x: tEnd, y: params.Cmax}], COLORS[4], {borderDash: [6, 4], borderWidth: 1.5}),
        lineSet('P (установившаяся)', [{x: 0, y: r.P}, {x: tEnd, y: r.P}], COLORS[1], {borderDash: [2, 3], borderWidth: 1})
    ];
    if (lkmChart) {
        lkmChart.data.datasets = datasets;
        lkmChart.update();
    } else {
        const opts = lineOptions('Концентрация растворителя в смесителе', 'Время t, мин', 'Концентрация C, %');
        opts.scales.y.min = undefined;
        lkmChart = new Chart(document.getElementById('lkmChart'), {
            type: 'line',
            data: {datasets: datasets},
            options: opts
        });
    }
}

lkmForm.addEventListener('input', autoRun);
lkmForm.addEventListener('submit', function (e) {
    e.preventDefault();
    calculateLkm();
});
document.getElementById('lkmReset').addEventListener('click', function () {
    lkmForm.reset();
    calculateLkm();
});

calculate();
calculateLkm();

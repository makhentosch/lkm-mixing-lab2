// Страница "Визуализация"

const chartForm = document.getElementById('chartForm');
let chTime = null;
let chSpeed = null;
let chEnergy = null;

function setChart(old, canvasId, datasets, options) {
    if (old) {
        old.data.datasets = datasets;
        old.options.plugins.title.text = options.plugins.title.text;
        old.update();
        return old;
    }
    return new Chart(document.getElementById(canvasId), {
        type: 'line',
        data: {datasets: datasets},
        options: options
    });
}

async function drawCharts() {
    document.getElementById('nOut').textContent = chartForm.elements.n.value;
    document.getElementById('tOut').textContent = chartForm.elements.t.value;

    const errors = validateForm(chartForm);
    showErrors(chartForm, errors);
    if (Object.keys(errors).length) return;

    const params = formValues(chartForm);
    const res = await api('/api/charts', params);
    if (!res.ok) {
        showErrors(chartForm, res.data.errors || {});
        return;
    }
    const d = res.data;

    // 1. H от t для нескольких скоростей
    let sets = d.by_time.map(function (c, i) {
        return lineSet('n = ' + c.n + ' об/мин', points(c.t, c.H), COLORS[i + 1], {borderWidth: 1.5});
    });
    sets.push(lineSet('n = ' + d.current_time.n + ' об/мин (выбрано)', points(d.current_time.t, d.current_time.H),
        COLORS[0], {borderWidth: 3.5}));
    sets.push(lineSet('H = 95%', [{x: 0, y: 95}, {x: 20, y: 95}], '#6b7280', {borderDash: [6, 4], borderWidth: 1}));
    chTime = setChart(chTime, 'chartTime', sets,
        lineOptions('Зависимость H(t) при разных скоростях', 'Время смешивания t, мин', 'Однородность H, %', 100));

    // 2. H от n для нескольких значений времени
    sets = d.by_speed.map(function (c, i) {
        return lineSet('t = ' + c.t + ' мин', points(c.n, c.H), COLORS[i + 1], {borderWidth: 1.5});
    });
    sets.push(lineSet('t = ' + d.current_speed.t + ' мин (выбрано)', points(d.current_speed.n, d.current_speed.H),
        COLORS[0], {borderWidth: 3.5}));
    sets.push(lineSet('H = 95%', [{x: 100, y: 95}, {x: 500, y: 95}], '#6b7280', {borderDash: [6, 4], borderWidth: 1}));
    const optSpeed = lineOptions('Зависимость H(n) при разном времени', 'Скорость вращения n, об/мин', 'Однородность H, %', 100);
    optSpeed.scales.x.min = 100;
    optSpeed.scales.x.max = 500;
    chSpeed = setChart(chSpeed, 'chartSpeed', sets, optSpeed);

    // 3. E от n
    sets = d.by_speed.map(function (c, i) {
        return lineSet('t = ' + c.t + ' мин', points(c.n, c.E), COLORS[i + 1], {borderWidth: 1.5});
    });
    sets.push(lineSet('t = ' + d.current_speed.t + ' мин (выбрано)', points(d.current_speed.n, d.current_speed.E),
        COLORS[0], {borderWidth: 3.5}));
    const optE = lineOptions('Условные энергозатраты E = a·n²·t', 'Скорость вращения n, об/мин', 'Энергозатраты E, усл. ед.');
    optE.scales.x.min = 100;
    optE.scales.x.max = 500;
    chEnergy = setChart(chEnergy, 'chartEnergy', sets, optE);
}

chartForm.addEventListener('input', debounce(drawCharts, 250));
chartForm.addEventListener('submit', function (e) { e.preventDefault(); });

drawCharts();

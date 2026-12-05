// Страница "Результаты и выводы"

const COND = {V: 200, k: 0.001, a: 0.0001, h_req: 95};
const expForm = document.getElementById('expForm');
let chartH = null;
let chartE = null;
let chartCurves = null;

async function loadResults() {
    const list = loadExperiments();
    const res = await api('/api/experiments', Object.assign({regimes: list}, COND));
    if (!res.ok) {
        document.getElementById('expError').textContent = 'Ошибка расчёта';
        return;
    }
    const rows = res.data.rows;
    const best = res.data.best;
    fillTable(rows, best);
    drawBars(rows, best);
    drawCurves(rows);
    writeAnalysis(rows, best);
}

function fillTable(rows, best) {
    let html = '<thead><tr><th>Опыт</th><th>n, об/мин</th><th>t, мин</th><th>H, %</th>' +
        '<th>E, усл. ед.</th><th>E на 1 л</th><th>H &ge; 95%</th><th></th></tr></thead><tbody>';
    rows.forEach(function (r) {
        const isBest = best && r.num === best.num;
        html += '<tr' + (isBest ? ' class="best"' : '') + '>' +
            '<td>№ ' + r.num + (isBest ? ' (лучший)' : '') + '</td>' +
            '<td>' + r.n + '</td><td>' + fmt(r.t, 2) + '</td>' +
            '<td>' + fmt(r.H, 2) + '</td><td>' + fmt(r.E, 2) + '</td><td>' + fmt(r.E_per_l, 4) + '</td>' +
            '<td class="' + (r.ok ? 'yes">да' : 'no">нет') + '</td>' +
            '<td><button class="btn btn-light btn-small" data-del="' + (r.num - 1) + '">удалить</button></td></tr>';
    });
    html += '</tbody>';
    document.getElementById('expTable').innerHTML = html;
}

function drawBars(rows, best) {
    const labels = rows.map(r => '№' + r.num + ' (' + r.n + '; ' + r.t + ')');
    const colorsH = rows.map(r => r.ok ? '#16a34a' : '#f87171');
    const colorsE = rows.map(r => (best && r.num === best.num) ? '#16a34a' : '#d97706');

    const optsH = {
        plugins: {
            title: {display: true, text: 'Однородность по опытам (зелёный: требование выполнено, красный: нет)'},
            legend: {position: 'bottom', labels: {filter: item => item.datasetIndex !== 0}}
        },
        scales: {
            x: {title: {display: true, text: 'Опыт (n, об/мин; t, мин)'}},
            y: {title: {display: true, text: 'Однородность H, %'}, min: 0, max: 100}
        }
    };
    const optsE = {
        plugins: {
            title: {display: true, text: 'Условные энергозатраты по опытам (зелёный: лучший режим)'},
            legend: {display: false}
        },
        scales: {
            x: {title: {display: true, text: 'Опыт (n, об/мин; t, мин)'}},
            y: {title: {display: true, text: 'Энергозатраты E, усл. ед.'}, min: 0}
        }
    };
    const dataH = {
        labels: labels,
        datasets: [
            {type: 'bar', label: 'H, %', data: rows.map(r => r.H), backgroundColor: colorsH},
            {type: 'line', label: 'Требуемая H = 95%', data: rows.map(() => 95), borderColor: '#6b7280',
                borderDash: [6, 4], borderWidth: 1.5, pointRadius: 0}
        ]
    };
    const dataE = {
        labels: labels,
        datasets: [{label: 'E, усл. ед.', data: rows.map(r => r.E), backgroundColor: colorsE}]
    };

    if (chartH) chartH.destroy();
    if (chartE) chartE.destroy();
    chartH = new Chart(document.getElementById('expChartH'), {type: 'bar', data: dataH, options: optsH});
    chartE = new Chart(document.getElementById('expChartE'), {type: 'bar', data: dataE, options: optsE});
}

function drawCurves(rows) {
    const datasets = rows.map(function (r, i) {
        return lineSet('№' + r.num + ': n = ' + r.n + ', t = ' + r.t, points(r.curve_t, r.curve_h),
            COLORS[i % COLORS.length], {borderWidth: 1.8, borderDash: i >= COLORS.length ? [5, 3] : []});
    });
    datasets.push(lineSet('H = 95%', [{x: 0, y: 95}, {x: 20, y: 95}], '#6b7280', {borderDash: [6, 4], borderWidth: 1}));
    if (chartCurves) chartCurves.destroy();
    const opts = lineOptions('Рост однородности во времени для каждого опыта', 'Время t, мин', 'Однородность H, %', 100);
    opts.scales.x.max = 20;
    chartCurves = new Chart(document.getElementById('expChartCurves'), {
        type: 'line',
        data: {datasets: datasets},
        options: opts
    });
}

// анализ строится по фактическим результатам расчёта
function writeAnalysis(rows, best) {
    const parts = [];
    const ok = rows.filter(r => r.ok);
    parts.push('<p>Проведено опытов: <b>' + rows.length + '</b>, требуемая однородность 95% достигнута в <b>' +
        ok.length + '</b> из них.</p>');

    // влияние скорости при одинаковом времени
    const byT = groupBy(rows, 't');
    Object.keys(byT).forEach(function (t) {
        const g = byT[t].slice().sort((x, y) => x.n - y.n);
        if (g.length < 3) return;
        const a = g[0], b = g[g.length - 1];
        parts.push('<p><b>Влияние скорости</b> (t = ' + fmt(t) + ' мин): при увеличении n с ' + a.n + ' до ' + b.n +
            ' об/мин однородность растёт с ' + fmt(a.H) + '% до ' + fmt(b.H) + '%, а энергозатраты с ' + fmt(a.E) +
            ' до ' + fmt(b.E) + ' усл. ед. Скорость выросла в ' + fmt(b.n / a.n, 1) + ' раз, а энергозатраты в ' +
            fmt(b.E / a.E, 1) + ' раз, так как E зависит от n квадратично.</p>');
    });

    // влияние времени при одинаковой скорости
    const byN = groupBy(rows, 'n');
    Object.keys(byN).forEach(function (n) {
        const g = byN[n].slice().sort((x, y) => x.t - y.t);
        if (g.length < 3) return;
        const a = g[0], b = g[g.length - 1];
        parts.push('<p><b>Влияние времени</b> (n = ' + n + ' об/мин): при увеличении t с ' + fmt(a.t) + ' до ' + fmt(b.t) +
            ' мин однородность растёт с ' + fmt(a.H) + '% до ' + fmt(b.H) + '%, энергозатраты растут линейно: с ' +
            fmt(a.E) + ' до ' + fmt(b.E) + ' усл. ед.</p>');
    });

    if (best) {
        const worst = ok.reduce((m, r) => r.E > m.E ? r : m, ok[0]);
        parts.push('<p><b>Лучший режим среди опытов:</b> № ' + best.num + ' (n = ' + best.n + ' об/мин, t = ' +
            fmt(best.t) + ' мин), H = ' + fmt(best.H) + '%, E = ' + fmt(best.E) + ' усл. ед. Самый затратный из допустимых ' +
            'режимов (№ ' + worst.num + ') требует в ' + fmt(worst.E / best.E, 1) + ' раз больше энергии.</p>');
    } else {
        parts.push('<p>Ни один опыт не обеспечил требуемую однородность.</p>');
    }

    parts.push('<p>Результаты совпадают с решением задачи оптимизации (раздел <a href="/optimization">Оптимизация</a>): ' +
        'выгоднее смешивать на небольшой скорости, но дольше, в пределах допустимого времени.</p>');
    document.getElementById('analysis').innerHTML = parts.join('');
}

function groupBy(list, key) {
    const res = {};
    list.forEach(function (r) {
        (res[r[key]] = res[r[key]] || []).push(r);
    });
    return res;
}

// добавление опыта
expForm.addEventListener('submit', function (e) {
    e.preventDefault();
    const n = Number(expForm.elements.n.value);
    const t = Number(expForm.elements.t.value);
    const err = document.getElementById('expError');
    if (isNaN(n) || n < 100 || n > 500) {
        err.textContent = 'Скорость должна быть от 100 до 500 об/мин';
        return;
    }
    if (isNaN(t) || t < 1 || t > 20) {
        err.textContent = 'Время должно быть от 1 до 20 мин';
        return;
    }
    if (loadExperiments().length >= 30) {
        err.textContent = 'Можно добавить не больше 30 опытов';
        return;
    }
    err.textContent = '';
    const list = loadExperiments();
    list.push({n: n, t: t});
    saveExperiments(list);
    loadResults();
});

document.getElementById('expReset').addEventListener('click', function () {
    saveExperiments(DEFAULT_EXPERIMENTS.slice());
    loadResults();
});

// удаление опыта
document.getElementById('expTable').addEventListener('click', function (e) {
    const idx = e.target.dataset.del;
    if (idx === undefined) return;
    const list = loadExperiments();
    if (list.length <= 1) return;
    list.splice(Number(idx), 1);
    saveExperiments(list);
    loadResults();
});

loadResults();

// Страница "Оптимизация"

const optForm = document.getElementById('optForm');
let optChart = null;

async function runOptimization() {
    const errors = validateForm(optForm);
    showErrors(optForm, errors);
    if (Object.keys(errors).length) return;

    const params = formValues(optForm);
    const res = await api('/api/optimize', params);
    if (!res.ok) {
        showErrors(optForm, res.data.errors || {});
        return;
    }
    const r = res.data;
    const st = document.getElementById('oStatus');

    if (!r.best) {
        ['oN', 'oT', 'oH', 'oE'].forEach(id => document.getElementById(id).textContent = '-');
        st.className = 'status bad';
        st.textContent = 'В заданных границах нет режима, при котором H не меньше ' + params.h_req +
            '%. Увеличьте максимальную скорость или время.';
        document.getElementById('oInfo').textContent = '';
        document.getElementById('oAnalytic').textContent = '';
        drawOptChart([], null);
        document.getElementById('optTable').innerHTML = '';
        return;
    }

    const b = r.best;
    document.getElementById('oN').textContent = fmt(b.n, 1) + ' об/мин';
    document.getElementById('oT').textContent = fmt(b.t, 2) + ' мин';
    document.getElementById('oH').textContent = fmt(b.H, 2) + ' %';
    document.getElementById('oE').textContent = fmt(b.E, 2);

    st.className = 'status ok';
    st.textContent = 'Оптимальный режим найден: n = ' + fmt(b.n, 1) + ' об/мин, t = ' + fmt(b.t, 2) +
        ' мин, E = ' + fmt(b.E, 2) + ' усл. ед.';

    document.getElementById('oInfo').textContent = 'Проверено точек сетки: ' + r.checked +
        ' из ' + r.total + ' (остальные пропущены, так как для них E заведомо больше). ' +
        'Допустимых скоростей: ' + r.per_speed.length + '.';

    if (r.analytic) {
        const diff = Math.abs(b.E - r.analytic.E) / r.analytic.E * 100;
        document.getElementById('oAnalytic').textContent = 'Аналитическая проверка: n* = ' + fmt(r.analytic.n, 2) +
            ' об/мин, t* = ' + fmt(r.analytic.t, 3) + ' мин, E* = ' + fmt(r.analytic.E, 3) +
            '. Отличие от перебора ' + fmt(diff, 2) + '%, оно связано с шагом сетки.';
    } else {
        document.getElementById('oAnalytic').textContent = '';
    }

    drawOptChart(r.per_speed, b);
    fillTable(r.per_speed, b);
}

function drawOptChart(list, best) {
    const datasets = [
        lineSet('Минимальные E при данной n', list.map(p => ({x: p.n, y: p.E})), COLORS[0], {yAxisID: 'y'}),
        lineSet('Нужное время t', list.map(p => ({x: p.n, y: p.t})), COLORS[1], {yAxisID: 'y1', borderDash: [5, 3]})
    ];
    if (best) {
        datasets.push(lineSet('Оптимум', [{x: best.n, y: best.E}], COLORS[4],
            {yAxisID: 'y', pointRadius: 8, pointStyle: 'star', borderWidth: 2, showLine: false}));
    }
    if (optChart) {
        optChart.data.datasets = datasets;
        optChart.update();
        return;
    }
    const opts = lineOptions('Энергозатраты и время на границе H = Hтреб', 'Скорость вращения n, об/мин', 'Энергозатраты E, усл. ед.');
    opts.scales.y1 = {
        position: 'right',
        title: {display: true, text: 'Время t, мин'},
        min: 0,
        grid: {drawOnChartArea: false}
    };
    optChart = new Chart(document.getElementById('optChart'), {
        type: 'line',
        data: {datasets: datasets},
        options: opts
    });
}

function fillTable(list, best) {
    // в таблицу берём режимы через каждые 50 об/мин и сам оптимум
    let rows = list.filter(p => p.n % 50 === 0);
    if (!rows.some(p => p.n === best.n)) rows.push(best);
    rows.sort((x, y) => x.n - y.n);

    let html = '<thead><tr><th>Режим</th><th>n, об/мин</th><th>t, мин</th><th>H, %</th>' +
        '<th>E, усл. ед.</th><th>E / Emin</th></tr></thead><tbody>';
    rows.forEach(function (p, i) {
        const isBest = p.n === best.n && p.t === best.t;
        html += '<tr' + (isBest ? ' class="best"' : '') + '>' +
            '<td>' + (isBest ? 'оптимальный' : 'режим ' + (i + 1)) + '</td>' +
            '<td>' + fmt(p.n, 1) + '</td><td>' + fmt(p.t, 2) + '</td><td>' + fmt(p.H, 2) + '</td>' +
            '<td>' + fmt(p.E, 2) + '</td><td>' + fmt(p.E / best.E, 2) + '</td></tr>';
    });
    html += '</tbody>';
    document.getElementById('optTable').innerHTML = html;
}

optForm.addEventListener('submit', function (e) {
    e.preventDefault();
    runOptimization();
});

document.getElementById('resetBtn').addEventListener('click', function () {
    optForm.reset();
    showErrors(optForm, {});
    runOptimization();
});

runOptimization();

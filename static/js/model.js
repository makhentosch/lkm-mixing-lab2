// Страница "Математическая модель": определение T методом наименьших квадратов

let idChart = null;

async function identify() {
    const err = document.getElementById('idError');
    const raw = document.getElementById('idValues').value.trim().replace(/,/g, '.');
    const values = raw.split(/[\s;]+/).filter(s => s !== '').map(Number);
    const step = Number(document.getElementById('idStep').value);

    if (values.some(isNaN)) {
        err.textContent = 'В строке должны быть только числа, разделённые пробелами';
        return;
    }
    if (values.length < 4) {
        err.textContent = 'Нужно ввести не меньше 4 значений';
        return;
    }
    if (isNaN(step) || step <= 0) {
        err.textContent = 'Шаг по времени должен быть больше нуля';
        return;
    }

    const res = await api('/api/identify', {values: values, step: step});
    if (!res.ok) {
        err.textContent = (res.data.errors && res.data.errors.values) || 'Ошибка расчёта';
        return;
    }
    err.textContent = '';
    const r = res.data;
    document.getElementById('idResult').classList.remove('hidden');

    // таблица расчёта сумм
    let html = '<thead><tr><th>t, мин</th><th>C, %</th><th>x = dC/dt</th><th>x²</th><th>C·x</th></tr></thead><tbody>';
    r.rows.forEach(function (row) {
        html += '<tr><td>' + fmt(row.t) + '</td><td>' + fmt(row.C, 3) + '</td><td>' + fmt(row.D, 4) +
            '</td><td>' + fmt(row.D2, 4) + '</td><td>' + fmt(row.CD, 4) + '</td></tr>';
    });
    html += '<tr class="sum"><td>Сумма (m = ' + r.sums.m + ')</td><td>' + fmt(r.sums.C, 3) + '</td><td>' +
        fmt(r.sums.D, 4) + '</td><td>' + fmt(r.sums.D2, 4) + '</td><td>' + fmt(r.sums.CD, 4) + '</td></tr></tbody>';
    document.getElementById('idTable').innerHTML = html;

    document.getElementById('idStats').innerHTML =
        '<div class="stat accent"><span>Постоянная времени T</span><b>' + fmt(r.T, 3) + ' мин</b></div>' +
        '<div class="stat"><span>Установившаяся P</span><b>' + fmt(r.P, 3) + ' %</b></div>' +
        '<div class="stat"><span>Среднее отклонение</span><b>' + fmt(r.mean_dev, 2) + ' %</b></div>';

    const ts = r.compare.map(c => c.t);
    const datasets = [
        lineSet('Эксперимент', points(ts, r.compare.map(c => c.C)), COLORS[1],
            {pointRadius: 5, showLine: false}),
        lineSet('Модель C(t) с найденными T и P', points(ts, r.compare.map(c => c.Cm)), COLORS[0])
    ];
    if (idChart) {
        idChart.data.datasets = datasets;
        idChart.update();
    } else {
        const opts = lineOptions('Сравнение эксперимента и модели', 'Время t, мин', 'Концентрация C, %');
        opts.scales.y.min = undefined;
        idChart = new Chart(document.getElementById('idChart'), {
            type: 'line',
            data: {datasets: datasets},
            options: opts
        });
    }

    let text = 'Получено уравнение: ' + fmt(r.T, 3) + '·dC/dt + C = ' + fmt(r.P, 3) +
        '. Среднее относительное отклонение модели от эксперимента ' + fmt(r.mean_dev, 2) + '%. ';
    if (r.T <= 0) {
        text += 'Получена неположительная T, значит данные не описываются этой моделью.';
    } else if (r.mean_dev <= 5) {
        text += 'Отклонение не больше 5%, модель можно считать адекватной.';
    } else {
        text += 'Отклонение больше 5%, модель описывает процесс приближённо. Чтобы уточнить модель, нужно ' +
            'повторить измерения или увеличить число точек.';
    }
    document.getElementById('idText').textContent = text;
}

document.getElementById('idBtn').addEventListener('click', identify);
identify();

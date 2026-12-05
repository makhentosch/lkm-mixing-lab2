from flask import Flask, render_template, request, jsonify

import model

app = Flask(__name__)

# пункты меню: адрес, шаблон, название
PAGES = [
    ('/', 'index.html', 'Главная'),
    ('/theory', 'theory.html', 'Теория'),
    ('/model', 'model.html', 'Мат. модель'),
    ('/simulation', 'simulation.html', 'Моделирование'),
    ('/charts', 'charts.html', 'Визуализация'),
    ('/optimization', 'optimization.html', 'Оптимизация'),
    ('/results', 'results.html', 'Результаты'),
]


def make_page(template):
    def view():
        return render_template(template, pages=PAGES, current=request.path)
    return view


for url, template, title in PAGES:
    app.add_url_rule(url, template.split('.')[0], make_page(template))


# ---------------- API для расчётов ----------------

@app.post('/api/calculate')
def api_calculate():
    p, errors = model.check_mixing_params(request.get_json(silent=True) or {})
    if errors:
        return jsonify({'errors': errors}), 400

    result = model.calc_regime(p['V'], p['n'], p['t'], p['k'], p['h_req'], p['a'])
    t, h = model.time_curve(p['n'], p['k'])
    result['curve_t'] = t
    result['curve_h'] = h
    return jsonify(result)


@app.post('/api/charts')
def api_charts():
    data = request.get_json(silent=True) or {}
    errors = {}
    n = model.read_number(data, 'n', 'Скорость', model.N_MIN, model.N_MAX, errors)
    t = model.read_number(data, 't', 'Время', model.T_MIN, model.T_MAX, errors)
    k = model.read_number(data, 'k', 'Коэффициент k', 0.0001, 0.01, errors)
    a = model.read_number(data, 'a', 'Коэффициент a', 0.00001, 0.01, errors, model.A_DEFAULT)
    if errors:
        return jsonify({'errors': errors}), 400

    # несколько режимов для сравнения
    speeds = [100, 200, 300, 400, 500]
    times = [5, 10, 15, 20]

    by_time = []
    for s in speeds:
        tt, hh = model.time_curve(s, k)
        by_time.append({'n': s, 't': tt, 'H': hh})
    tt, hh = model.time_curve(n, k)
    current_time = {'n': n, 't': tt, 'H': hh}

    by_speed = []
    for tm in times:
        nn, hh, ee = model.speed_curve(tm, k, a)
        by_speed.append({'t': tm, 'n': nn, 'H': hh, 'E': ee})
    nn, hh, ee = model.speed_curve(t, k, a)
    current_speed = {'t': t, 'n': nn, 'H': hh, 'E': ee}

    return jsonify({'by_time': by_time, 'current_time': current_time,
                    'by_speed': by_speed, 'current_speed': current_speed})


@app.post('/api/optimize')
def api_optimize():
    data = request.get_json(silent=True) or {}
    errors = {}
    k = model.read_number(data, 'k', 'Коэффициент k', 0.0001, 0.01, errors)
    a = model.read_number(data, 'a', 'Коэффициент a', 0.00001, 0.01, errors)
    h_req = model.read_number(data, 'h_req', 'Требуемая однородность', 50, 99.9, errors)
    n_lo = model.read_number(data, 'n_lo', 'n min', model.N_MIN, model.N_MAX, errors)
    n_hi = model.read_number(data, 'n_hi', 'n max', model.N_MIN, model.N_MAX, errors)
    t_lo = model.read_number(data, 't_lo', 't min', model.T_MIN, model.T_MAX, errors)
    t_hi = model.read_number(data, 't_hi', 't max', model.T_MIN, model.T_MAX, errors)
    dn = model.read_number(data, 'dn', 'Шаг по скорости', 0.5, 50, errors)
    dt = model.read_number(data, 'dt', 'Шаг по времени', 0.01, 2, errors)
    if not errors:
        if n_lo >= n_hi:
            errors['n_lo'] = 'Нижняя граница скорости должна быть меньше верхней'
        if t_lo >= t_hi:
            errors['t_lo'] = 'Нижняя граница времени должна быть меньше верхней'
    if errors:
        return jsonify({'errors': errors}), 400

    res = model.optimize(k, a, h_req, n_lo, n_hi, t_lo, t_hi, dn, dt)
    return jsonify(res)


@app.post('/api/experiments')
def api_experiments():
    data = request.get_json(silent=True) or {}
    regimes = data.get('regimes', [])
    if not isinstance(regimes, list) or len(regimes) == 0:
        return jsonify({'errors': {'regimes': 'Список режимов пуст'}}), 400

    p, errors = model.check_mixing_params({**data, 'n': 300, 't': 10})
    if errors:
        return jsonify({'errors': errors}), 400

    rows = []
    for i, r in enumerate(regimes[:30]):
        err = {}
        n = model.read_number(r, 'n', 'n', model.N_MIN, model.N_MAX, err)
        t = model.read_number(r, 't', 't', model.T_MIN, model.T_MAX, err)
        if err:
            continue
        row = model.calc_regime(p['V'], n, t, p['k'], p['h_req'], p['a'])
        row['num'] = i + 1
        row['curve_t'], row['curve_h'] = model.time_curve(n, p['k'], t_max=t, points=41)
        rows.append(row)

    # лучший режим среди тех, где однородность достигнута
    good = [r for r in rows if r['ok']]
    best = min(good, key=lambda r: r['E']) if good else None
    return jsonify({'rows': rows, 'best': best})


@app.post('/api/lkm')
def api_lkm():
    p, errors = model.check_lkm_params(request.get_json(silent=True) or {})
    if errors:
        return jsonify({'errors': errors}), 400
    return jsonify(model.calc_lkm(**p))


@app.post('/api/identify')
def api_identify():
    data = request.get_json(silent=True) or {}
    try:
        try:
            values = [float(x) for x in data.get('values', [])]
            step = float(data.get('step', 1))
        except (TypeError, ValueError):
            raise ValueError('В таблице должны быть только числа')
        if step <= 0:
            raise ValueError('Шаг по времени должен быть больше нуля')
        res = model.identify(values, step)
    except (TypeError, ValueError) as e:
        return jsonify({'errors': {'values': str(e)}}), 400
    return jsonify(res)


if __name__ == '__main__':
    app.run(debug=True)

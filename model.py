# Математическая модель процесса смешивания ЛКМ
# Все расчёты для приложения находятся в этом файле

import math
import numpy as np

# коэффициенты по умолчанию (из задания)
K_DEFAULT = 0.001     # коэффициент интенсивности смешивания
A_DEFAULT = 0.0001    # коэффициент условных энергозатрат
H_REQ_DEFAULT = 95    # требуемая однородность, %

# ограничения на параметры
N_MIN, N_MAX = 100, 500   # скорость мешалки, об/мин
T_MIN, T_MAX = 1, 20      # время смешивания, мин


def homogeneity(t, n, k=K_DEFAULT):
    """Однородность смеси H(t, n) = 100 * (1 - e^(-k*n*t)), %"""
    return 100 * (1 - np.exp(-k * n * t))


def energy(n, t, a=A_DEFAULT):
    """Условные энергозатраты E(n, t) = a * n^2 * t"""
    return a * n ** 2 * t


def time_for_h(h_req, n, k=K_DEFAULT):
    """Время, за которое при скорости n достигается однородность h_req.
    Получено из формулы H: t = -ln(1 - H/100) / (k*n)"""
    return -math.log(1 - h_req / 100) / (k * n)


# ---------------- проверка входных данных ----------------

def read_number(data, name, title, lo, hi, errors, default=None):
    """Читает число из словаря и проверяет диапазон [lo; hi]"""
    value = data.get(name, default)
    try:
        value = float(value)
    except (TypeError, ValueError):
        errors[name] = f'{title}: нужно ввести число'
        return None
    if math.isnan(value) or value < lo or value > hi:
        errors[name] = f'{title}: допустимый диапазон от {lo} до {hi}'
        return None
    return value


def check_mixing_params(data):
    errors = {}
    p = {
        'V': read_number(data, 'V', 'Объём смеси', 1, 10000, errors),
        'n': read_number(data, 'n', 'Скорость вращения', N_MIN, N_MAX, errors),
        't': read_number(data, 't', 'Время смешивания', T_MIN, T_MAX, errors),
        'k': read_number(data, 'k', 'Коэффициент интенсивности', 0.0001, 0.01, errors),
        'h_req': read_number(data, 'h_req', 'Требуемая однородность', 50, 99.9, errors),
        'a': read_number(data, 'a', 'Коэффициент энергозатрат', 0.00001, 0.01, errors, A_DEFAULT),
    }
    return p, errors


# ---------------- расчёт одного режима ----------------

def calc_regime(V, n, t, k, h_req, a=A_DEFAULT):
    h = float(homogeneity(t, n, k))
    e = float(energy(n, t, a))
    t_need = time_for_h(h_req, n, k)
    return {
        'n': n,
        't': t,
        'H': round(h, 3),
        'E': round(e, 3),
        'E_per_l': round(e / V, 4),
        't_need': round(t_need, 3),
        'ok': h >= h_req,
        'need_in_range': t_need <= T_MAX,
    }


def time_curve(n, k, t_max=T_MAX, points=101):
    """Точки графика H(t) при постоянной скорости"""
    t = np.linspace(0, t_max, points)
    h = homogeneity(t, n, k)
    return [round(x, 3) for x in t], [round(y, 3) for y in h]


def speed_curve(t, k, a=A_DEFAULT, points=81):
    """Точки графиков H(n) и E(n) при постоянном времени"""
    n = np.linspace(N_MIN, N_MAX, points)
    h = homogeneity(t, n, k)
    e = energy(n, t, a)
    return ([round(x, 1) for x in n],
            [round(y, 3) for y in h],
            [round(y, 3) for y in e])


# ---------------- оптимизация ----------------

def optimize(k, a, h_req, n_lo=N_MIN, n_hi=N_MAX, t_lo=T_MIN, t_hi=T_MAX,
             dn=1, dt=0.1):
    """Поиск режима с минимальными энергозатратами при H >= h_req.

    Метод перебора по сетке. Для каждой скорости n время перебирается
    от t_lo с шагом dt. Как только H стала не меньше h_req, перебор по t
    для этой скорости останавливается: при большем t энергозатраты
    E = a*n^2*t будут только больше. Затем среди всех скоростей
    выбирается режим с наименьшим E.
    """
    best = None
    per_speed = []      # лучший режим для каждой скорости (для графика)
    checked = 0         # сколько точек сетки проверено

    steps_n = int(round((n_hi - n_lo) / dn))
    steps_t = int(round((t_hi - t_lo) / dt))

    for i in range(steps_n + 1):
        n = n_lo + i * dn
        for j in range(steps_t + 1):
            t = round(t_lo + j * dt, 6)
            checked += 1
            h = homogeneity(t, n, k)
            if h >= h_req:
                e = energy(n, t, a)
                per_speed.append({'n': n, 't': t, 'H': round(float(h), 3),
                                  'E': round(float(e), 3)})
                if best is None or e < best['E']:
                    best = {'n': n, 't': t, 'H': round(float(h), 3),
                            'E': round(float(e), 3)}
                break

    # аналитическая проверка:
    # на границе H = h_req получаем t = L/(k*n), где L = -ln(1 - h_req/100),
    # тогда E = a*n^2*t = a*L*n/k, то есть E растёт вместе с n,
    # значит выгодна самая маленькая скорость, при которой t <= t_hi
    L = -math.log(1 - h_req / 100)
    n_an = max(n_lo, L / (k * t_hi))
    analytic = None
    if n_an <= n_hi:
        t_an = L / (k * n_an)
        analytic = {'n': round(n_an, 2), 't': round(t_an, 3),
                    'E': round(a * n_an ** 2 * t_an, 3)}

    return {
        'best': best,
        'analytic': analytic,
        'per_speed': per_speed,
        'checked': checked,
        'total': (steps_n + 1) * (steps_t + 1),
        'L': round(L, 4),
    }


# ---------------- модель концентрации растворителя ----------------

def check_lkm_params(data):
    errors = {}
    p = {
        'V': read_number(data, 'V', 'Объём смесителя', 1, 10000, errors),
        'G1': read_number(data, 'G1', 'Расход смолы G1', 0.1, 1000, errors),
        'C1': read_number(data, 'C1', 'Концентрация C1', 0, 100, errors),
        'G2': read_number(data, 'G2', 'Расход растворителя G2', 0.1, 1000, errors),
        'C2': read_number(data, 'C2', 'Концентрация C2', 0, 100, errors),
        'C0': read_number(data, 'C0', 'Начальная концентрация C0', 0, 100, errors),
        'Cmin': read_number(data, 'Cmin', 'Cmin', 0, 100, errors),
        'Cmax': read_number(data, 'Cmax', 'Cmax', 0, 100, errors),
    }
    if not errors and p['Cmin'] >= p['Cmax']:
        errors['Cmin'] = 'Cmin должно быть меньше Cmax'
    return p, errors


def calc_lkm(V, G1, C1, G2, C2, C0, Cmin, Cmax):
    """C(t) = C0*e^(-t/T) + P*(1 - e^(-t/T)), где T = V/G, P = (G1*C1 + G2*C2)/G"""
    G = G1 + G2
    P = (G1 * C1 + G2 * C2) / G
    T = V / G

    # время выхода концентрации в допустимый коридор [Cmin; Cmax]
    if Cmin <= C0 <= Cmax and Cmin <= P <= Cmax:
        t_set = 0.0
    elif Cmin <= P <= Cmax:
        border = Cmin if C0 < Cmin else Cmax
        t_set = -T * math.log((border - P) / (C0 - P))
    else:
        t_set = None  # установившееся значение вне коридора

    t_end = 5 * T
    if t_set is not None:
        t_end = max(t_end, t_set * 1.3)
    t = np.linspace(0, t_end, 101)
    c = C0 * np.exp(-t / T) + P * (1 - np.exp(-t / T))

    return {
        'G': round(G, 3),
        'P': round(P, 3),
        'T': round(T, 3),
        't95': round(3 * T, 3),
        't_set': None if t_set is None else round(t_set, 3),
        'curve_t': [round(x, 3) for x in t],
        'curve_c': [round(x, 3) for x in c],
    }


# ---------------- идентификация T по экспериментальным данным ----------------

def gauss(A, b):
    """Решение системы линейных уравнений методом Гаусса"""
    n = len(b)
    M = [list(map(float, A[i])) + [float(b[i])] for i in range(n)]
    for col in range(n):
        # выбираем строку с наибольшим элементом в столбце
        piv = max(range(col, n), key=lambda r: abs(M[r][col]))
        if abs(M[piv][col]) < 1e-12:
            raise ValueError('Система вырождена')
        M[col], M[piv] = M[piv], M[col]
        for r in range(col + 1, n):
            f = M[r][col] / M[col][col]
            for c in range(col, n + 1):
                M[r][c] -= f * M[col][c]
    x = [0.0] * n
    for i in range(n - 1, -1, -1):
        s = M[i][n] - sum(M[i][j] * x[j] for j in range(i + 1, n))
        x[i] = s / M[i][i]
    return x


def identify(values, step=1.0):
    """Находит T и P в уравнении T*dC/dt + C = P методом наименьших квадратов.

    Производная считается по центральной разности:
    dC/dt (i) = (C[i+1] - C[i-1]) / (2*step)
    Уравнение переписывается как C = P - T*dC/dt, то есть это прямая
    вида y = b0 + b1*x, где y = C, x = dC/dt, b0 = P, b1 = -T.
    """
    if len(values) < 4:
        raise ValueError('Нужно не меньше 4 точек')

    rows = []
    for i in range(1, len(values) - 1):
        d = (values[i + 1] - values[i - 1]) / (2 * step)
        rows.append({'t': round(i * step, 3), 'C': values[i], 'D': round(d, 4),
                     'D2': round(d * d, 4), 'CD': round(values[i] * d, 4)})

    m = len(rows)
    sD = sum(r['D'] for r in rows)
    sC = sum(r['C'] for r in rows)
    sD2 = sum(r['D'] * r['D'] for r in rows)
    sCD = sum(r['C'] * r['D'] for r in rows)

    # нормальная система МНК
    A = [[m, sD], [sD, sD2]]
    b = [sC, sCD]
    b0, b1 = gauss(A, b)
    P = b0
    T = -b1

    # сравнение эксперимента и модели C(t)
    C0 = values[0]
    compare = []
    devs = []
    for i, c in enumerate(values):
        t = i * step
        cm = P + (C0 - P) * math.exp(-t / T) if T > 0 else float('nan')
        dev = abs(c - cm) / abs(c) * 100 if c != 0 else 0
        if i > 0:
            devs.append(dev)
        compare.append({'t': round(t, 3), 'C': c, 'Cm': round(cm, 3),
                        'dev': round(dev, 2)})

    return {
        'rows': rows,
        'sums': {'m': m, 'D': round(sD, 4), 'C': round(sC, 4),
                 'D2': round(sD2, 4), 'CD': round(sCD, 4)},
        'T': round(T, 4),
        'P': round(P, 4),
        'compare': compare,
        'mean_dev': round(sum(devs) / len(devs), 2),
    }

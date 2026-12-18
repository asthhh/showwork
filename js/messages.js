// ShowWork — feedback texts in English, Russian and Kazakh.
// Every diagnosis has a title, a Socratic nudge (hint 1) and an explanation
// (hint 2); hint 3 is the corrected line computed by the engine.

const M = {
  en: {
    diag: {
      sign_transpose: ['Sign error when moving a term', 'Look at {term}. What happens to a term when it moves to the other side of “=”?', 'When a term moves across “=”, its sign flips: {term} becomes {flipped}. You are really doing the opposite operation to both sides.'],
      distribute_first: ['Bracket not fully expanded', 'Check how you opened {expr}. Did {k} multiply every term inside the bracket?', '{k} multiplies everything in the bracket, not just the first term: {rest} must be multiplied by {k} too.'],
      distribute_sign: ['Sign slip when expanding', 'Expand {expr} again, one term at a time. Watch the sign of each product.', 'Multiply {k} by each term together with its sign: minus times minus is plus, minus times plus is minus.'],
      negative_bracket: ['Minus in front of a bracket', 'There is a minus in front of the bracket in {expr}. Which terms does it affect?', 'A minus in front of a bracket changes the sign of every term inside, not just the first one.'],
      square_of_sum: ['(a + b)² is not a² + b²', 'What does {expr} mean? Try writing it as a product of two brackets.', 'Squaring a sum gives a middle term: ({a} ± {b})² = {a}² ± 2·{a}·{b} + {b}². Check with numbers: (1 + 2)² = 9, but 1² + 2² = 5.'],
      divide_one_term: ['Only one term was divided', 'You divided by {k}. Did every term on both sides get divided?', 'Dividing an equation by {k} means dividing every term on both sides by {k}, not just {term}.'],
      multiply_one_term: ['Only one term was multiplied', 'You multiplied by {k} to clear the fraction. Did every term get multiplied?', 'Multiplying an equation by {k} means multiplying every term on both sides by {k}, not just {term}.'],
      inverse_subtract: ['Wrong inverse operation', '{c}{v} means {c} × {v}. Which operation undoes multiplying by {c}?', 'You subtracted {c}, but {c} is multiplying {v}. To undo a multiplication, divide both sides by {c}.'],
      inverse_add: ['Wrong inverse operation', '{c}{v} means {c} × {v}. Which operation undoes multiplying by {c}?', 'You added {c}, but {c} is multiplying {v}. To undo a multiplication, divide both sides by {c}.'],
      inverse_flip: ['Divided the wrong way round', '{c}{v} means {c} × {v}. What should be divided by what?', 'Divide the other side by {c}: {v} = {R} ÷ {c}, not {c} ÷ {R}.'],
      inverse_times: ['Wrong inverse operation', '{c}{v} means {c} × {v}. Which operation undoes multiplying by {c}?', 'You multiplied by {c}, but to undo multiplying by {c} you divide by {c}.'],
      combine_unlike: ['Unlike terms combined', 'Can {a} and {b} really be added into one term?', 'Only like terms combine (same letter, same power). {a} and {b} are different kinds, so they stay as two terms — they don’t make {res}.'],
      fraction_add: ['Fractions added top + top, bottom + bottom', 'How do you add {a} and {b}? What must the denominators be first?', 'You can’t add the tops and the bottoms separately. Use a common denominator first, or multiply the whole equation by it.'],
      partial_cancel: ['Only part of the fraction was simplified', 'In {expr} the whole top is divided by the bottom. Did you divide every term?', 'You can only cancel a factor of the whole top. Divide every term above the line, not just {term}.'],
      exp_mul: ['Powers multiplied instead of added', 'In {expr}, what happens to the exponents when you multiply?', 'When you multiply powers of the same base, add the exponents: xᵃ · xᵇ = xᵃ⁺ᵇ.'],
      exp_xx: ['x · x is x², not 2x', 'Is x · x the same as x + x?', 'x · x = x² (x times itself), while x + x = 2x.'],
      exp_powpow: ['Power of a power', 'In {expr}, should the exponents be added or multiplied?', 'A power of a power multiplies the exponents: (xᵃ)ᵇ = xᵃᵇ.'],
      exp_prodpow: ['Only part of the product was raised to the power', 'In {expr}, what exactly is being raised to the power?', 'The power applies to every factor in the bracket: (2x)² = 2² · x² = 4x².'],
      arith_add: ['Calculation slip', 'Your move is right — recheck the arithmetic on the other side.', 'One side changed by {d}, so the other side must change by {d} too: it should be {expected}, not {got}.'],
      arith_mul_mul: ['Calculation slip', 'Your move is right — recheck the arithmetic on the other side.', 'You multiplied one side by {k}, so multiply the other side by {k} too: {expected}, not {got}.'],
      arith_mul_div: ['Calculation slip', 'Your move is right — recheck the arithmetic on the other side.', 'You divided one side by {k}, so divide the other side by {k} too: {expected}, not {got}.'],
      factor_expand: ['The factors don’t multiply back', 'Multiply out {factored}. Do you get {original}?', '{factored} expands to {expands}, not {original}. Look for two numbers that multiply to the constant term and add to the middle coefficient — and check their signs.'],
      one_side_mul: ['Only one side was changed', 'An equation is a balance. What did you do to one side — and did you do it to the other?', 'One side was multiplied by {k}, the other side wasn’t. Do the same to both sides: the other side becomes {other}.'],
      one_side_add: ['Only one side was changed', 'An equation is a balance. What did you do to one side — and did you do it to the other?', 'One side changed by {d}, the other didn’t. Whatever you add or subtract on one side, do it on the other too: it becomes {other}.'],
      simplify_slip: ['Slip while simplifying', 'Simplify that side again slowly, term by term.', 'That side should simplify to {expected}. Recheck how you combined like terms and opened brackets.'],
      missing_negative_root: ['Lost the negative root', 'Which numbers squared give that value? Is there only one?', 'A square root gives two answers, ±. You are missing {lost}.'],
      missing_factor_case: ['One case is missing', 'A product is zero when any one factor is zero. Did you check every factor?', 'Set each factor equal to zero. You are missing {lost}.'],
      divided_by_variable: ['Divided by something that can be zero', 'You divided both sides by {factor}. What if {factor} = 0?', 'Dividing by {factor} throws away the solutions where {factor} = 0, so {lost} got lost. Move everything to one side and factor instead.'],
      missing_root: ['A solution went missing', 'This line has fewer solutions than the line before. Which one disappeared?', 'The previous line also has {lost}.'],
      extra_root: ['An extra solution appeared', 'This line allows a solution the previous line doesn’t. Check that step.', 'Some value of {v} satisfies this line but not the one before. Substitute it back to check.'],
      excluded_value: ['Not allowed: division by zero', 'Put {x} back into the original equation. What happens to the denominator?', '{v} = {x} makes a denominator in the original equation zero, so it can’t be a solution. Reject it.'],
      expr_became_eq: ['This is an expression, not an equation', 'The task is to simplify an expression. Where did “=” with two sides come from?', 'Keep rewriting the same expression; each line should equal the one before it.'],
      missing_equals: ['“=” is missing', 'An equation step needs both sides. Where is “=”?', 'Write both sides of the equation on every line.'],
      unknown: ['This step changes the answer', 'Compare this line with the one before, piece by piece.', ''],
    },
    witness: {
      b_not_a: '{v} = {x} makes this line true but not the previous one — so the two lines are not equivalent.',
      a_not_b: '{v} = {x} solves the previous line, but not this one.',
      value: 'At {v} = {x} the previous expression equals {a}, but this one equals {b}.',
    },
    valid: {
      expanded: 'Opened the brackets', factored: 'Factored', collected: 'Combined like terms', cancelled: 'Simplified the fraction',
      rewrote: 'Correct step', swapped: 'Swapped the sides', added_both: 'Added {d} to both sides', subtracted_both: 'Subtracted {d} from both sides',
      moved_terms: 'Moved terms across', multiplied_both: 'Multiplied both sides by {k}', divided_both: 'Divided both sides by {k}',
      zero_product: 'Set each factor to zero', square_root: 'Took the square root (±)', solved_list: 'Found the solutions', case_split: 'One of the cases', simplified: 'Simplified',
    },
    outcome: {
      solved: 'Solved! Every step checks out.', solved_with_errors: 'The final answer is right, but a step on the way has a mistake.',
      missing: 'Almost — a solution is missing.', wrong: 'Not right yet — start from line {n}.', excluded: 'A value in your answer is not allowed.',
      incomplete_ok: 'So far so good — keep going.', incomplete_err: 'Fix line {n}, then keep going.', simplified: 'Simplified correctly.', empty: 'Write your first step on line 1.',
    },
    ecf: 'Follows from your previous line, but that line had a mistake',
  },
  ru: {
    diag: {
      sign_transpose: ['Ошибка в знаке при переносе', 'Посмотри на {term}. Что происходит со слагаемым, когда оно переходит на другую сторону от «=»?', 'При переносе через «=» знак меняется на противоположный: {term} становится {flipped}. На самом деле с обеими частями выполняется обратное действие.'],
      distribute_first: ['Скобка раскрыта не полностью', 'Проверь, как раскрыта скобка {expr}: умножено ли {k} на каждое слагаемое?', '{k} умножается на всё, что в скобке, а не только на первое слагаемое: {rest} тоже нужно умножить на {k}.'],
      distribute_sign: ['Ошибка знака при раскрытии скобки', 'Раскрой {expr} ещё раз, по одному слагаемому. Следи за знаком каждого произведения.', 'Умножай {k} на каждое слагаемое вместе с его знаком: минус на минус даёт плюс, минус на плюс — минус.'],
      negative_bracket: ['Минус перед скобкой', 'В {expr} перед скобкой стоит минус. На какие слагаемые он действует?', 'Минус перед скобкой меняет знак у каждого слагаемого внутри, а не только у первого.'],
      square_of_sum: ['(a + b)² ≠ a² + b²', 'Что значит {expr}? Попробуй записать как произведение двух скобок.', 'В квадрате суммы есть среднее слагаемое: ({a} ± {b})² = {a}² ± 2·{a}·{b} + {b}². Проверка числами: (1 + 2)² = 9, а 1² + 2² = 5.'],
      divide_one_term: ['Разделено только одно слагаемое', 'Здесь деление на {k}. Все ли слагаемые в обеих частях разделены?', 'Разделить уравнение на {k} — значит разделить на {k} каждое слагаемое в обеих частях, а не только {term}.'],
      multiply_one_term: ['Умножено только одно слагаемое', 'Здесь умножение на {k}, чтобы убрать дробь. Все ли слагаемые умножены?', 'Умножить уравнение на {k} — значит умножить на {k} каждое слагаемое в обеих частях, а не только {term}.'],
      inverse_subtract: ['Не то обратное действие', '{c}{v} означает {c} × {v}. Какое действие отменяет умножение на {c}?', 'Здесь вычли {c}, но {c} умножается на {v}. Чтобы отменить умножение, раздели обе части на {c}.'],
      inverse_add: ['Не то обратное действие', '{c}{v} означает {c} × {v}. Какое действие отменяет умножение на {c}?', 'Здесь прибавили {c}, но {c} умножается на {v}. Чтобы отменить умножение, раздели обе части на {c}.'],
      inverse_flip: ['Деление «наоборот»', '{c}{v} означает {c} × {v}. Что на что нужно делить?', 'Раздели другую часть на {c}: {v} = {R} ÷ {c}, а не {c} ÷ {R}.'],
      inverse_times: ['Не то обратное действие', '{c}{v} означает {c} × {v}. Какое действие отменяет умножение на {c}?', 'Здесь умножили на {c}, но умножение на {c} отменяется делением на {c}.'],
      combine_unlike: ['Сложены неподобные слагаемые', 'Можно ли сложить {a} и {b} в одно слагаемое?', 'Складывать можно только подобные слагаемые (та же буква, та же степень). {a} и {b} — разные, поэтому остаются двумя слагаемыми и не дают {res}.'],
      fraction_add: ['Дроби сложены «числитель с числителем, знаменатель со знаменателем»', 'Как сложить {a} и {b}? Какими сначала должны стать знаменатели?', 'Нельзя отдельно складывать числители и знаменатели. Сначала приведи дроби к общему знаменателю или умножь на него всё уравнение.'],
      partial_cancel: ['Сокращена только часть дроби', 'В {expr} на знаменатель делится весь числитель. Разделено ли каждое слагаемое?', 'Сокращать можно только множитель всего числителя. Раздели каждое слагаемое над чертой, а не только {term}.'],
      exp_mul: ['Показатели перемножены вместо сложения', 'Что происходит с показателями в {expr} при умножении?', 'При умножении степеней с одинаковым основанием показатели складываются: xᵃ · xᵇ = xᵃ⁺ᵇ.'],
      exp_xx: ['x · x = x², а не 2x', 'x · x — это то же самое, что x + x?', 'x · x = x² (x умножить на себя), а x + x = 2x.'],
      exp_powpow: ['Степень степени', 'В {expr} показатели нужно сложить или перемножить?', 'При возведении степени в степень показатели перемножаются: (xᵃ)ᵇ = xᵃᵇ.'],
      exp_prodpow: ['В степень возведена только часть произведения', 'Что именно возводится в степень в {expr}?', 'Степень относится к каждому множителю в скобке: (2x)² = 2² · x² = 4x².'],
      arith_add: ['Ошибка в вычислении', 'Ход верный — перепроверь вычисление в другой части.', 'Одна часть изменилась на {d}, значит и другую нужно изменить на {d}: должно получиться {expected}, а не {got}.'],
      arith_mul_mul: ['Ошибка в вычислении', 'Ход верный — перепроверь вычисление в другой части.', 'Одна часть умножена на {k} — умножь на {k} и другую: получится {expected}, а не {got}.'],
      arith_mul_div: ['Ошибка в вычислении', 'Ход верный — перепроверь вычисление в другой части.', 'Одна часть разделена на {k} — раздели на {k} и другую: получится {expected}, а не {got}.'],
      factor_expand: ['Множители не дают исходное выражение', 'Раскрой {factored}. Получается {original}?', '{factored} раскрывается в {expands}, а не в {original}. Найди два числа, произведение которых равно свободному члену, а сумма — среднему коэффициенту, и проверь знаки.'],
      one_side_mul: ['Изменена только одна часть', 'Уравнение — это весы. Что сделано с одной частью и сделано ли то же с другой?', 'Одна часть умножена на {k}, а другая осталась прежней. Делай одно и то же с обеими частями: другая часть станет {other}.'],
      one_side_add: ['Изменена только одна часть', 'Уравнение — это весы. Что сделано с одной частью и сделано ли то же с другой?', 'Одна часть изменилась на {d}, а другая — нет. Что прибавляешь или вычитаешь с одной стороны, делай и с другой: там получится {other}.'],
      simplify_slip: ['Ошибка при упрощении', 'Упрости эту часть ещё раз — медленно, по слагаемым.', 'Эта часть должна упроститься до {expected}. Проверь, как приведены подобные слагаемые и раскрыты скобки.'],
      missing_negative_root: ['Потерян отрицательный корень', 'Какие числа в квадрате дают это значение? Оно только одно?', 'При извлечении квадратного корня получаются два ответа: ±. Не хватает {lost}.'],
      missing_factor_case: ['Пропущен один случай', 'Произведение равно нулю, если хотя бы один множитель равен нулю. Проверен ли каждый множитель?', 'Приравняй к нулю каждый множитель. Не хватает {lost}.'],
      divided_by_variable: ['Деление на выражение, которое может быть нулём', 'Обе части разделены на {factor}. А если {factor} = 0?', 'Деление на {factor} теряет решения, при которых {factor} = 0, поэтому потерялось {lost}. Перенеси всё в одну часть и разложи на множители.'],
      missing_root: ['Потеряно решение', 'У этой строки меньше решений, чем у предыдущей. Какое исчезло?', 'У предыдущей строки есть ещё {lost}.'],
      extra_root: ['Появилось лишнее решение', 'Эта строка допускает решение, которого нет у предыдущей. Проверь этот шаг.', 'Какое-то значение {v} подходит к этой строке, но не к предыдущей. Подставь его, чтобы проверить.'],
      excluded_value: ['Недопустимо: деление на ноль', 'Подставь {x} в исходное уравнение. Что происходит со знаменателем?', 'При {v} = {x} знаменатель в исходном уравнении равен нулю, значит это не решение. Его нужно отбросить.'],
      expr_became_eq: ['Это выражение, а не уравнение', 'Задача — упростить выражение. Откуда появилось «=» с двумя частями?', 'Продолжай переписывать то же выражение: каждая строка должна быть равна предыдущей.'],
      missing_equals: ['Нет знака «=»', 'В шаге уравнения нужны обе части. Где «=»?', 'Записывай обе части уравнения в каждой строке.'],
      unknown: ['Этот шаг меняет ответ', 'Сравни эту строку с предыдущей по частям.', ''],
    },
    witness: {
      b_not_a: 'При {v} = {x} эта строка верна, а предыдущая — нет, значит строки не равносильны.',
      a_not_b: '{v} = {x} — решение предыдущей строки, но не этой.',
      value: 'При {v} = {x} предыдущее выражение равно {a}, а это — {b}.',
    },
    valid: {
      expanded: 'Скобки раскрыты', factored: 'Разложено на множители', collected: 'Подобные приведены', cancelled: 'Дробь сокращена',
      rewrote: 'Верный шаг', swapped: 'Части поменяны местами', added_both: 'К обеим частям прибавлено {d}', subtracted_both: 'Из обеих частей вычтено {d}',
      moved_terms: 'Слагаемые перенесены', multiplied_both: 'Обе части умножены на {k}', divided_both: 'Обе части разделены на {k}',
      zero_product: 'Каждый множитель приравнен к нулю', square_root: 'Извлечён корень (±)', solved_list: 'Решения найдены', case_split: 'Один из случаев', simplified: 'Упрощено',
    },
    outcome: {
      solved: 'Решено! Все шаги верны.', solved_with_errors: 'Ответ верный, но в одном из шагов есть ошибка.',
      missing: 'Почти — не хватает решения.', wrong: 'Пока неверно — начни со строки {n}.', excluded: 'В ответе есть недопустимое значение.',
      incomplete_ok: 'Пока всё верно — продолжай.', incomplete_err: 'Исправь строку {n} и продолжай.', simplified: 'Упрощено верно.', empty: 'Запиши первый шаг в строке 1.',
    },
    ecf: 'Следует из предыдущей строки, но в той строке ошибка',
  },
  kk: {
    diag: {
      sign_transpose: ['Мүшені тасымалдағанда таңба қатесі', '{term} мүшесіне қара. Мүше «=» белгісінің екінші жағына өткенде не болады?', 'Мүше «=» арқылы өткенде таңбасы қарама-қарсыға ауысады: {term} → {flipped}. Шын мәнінде екі жағына да кері амал жасалады.'],
      distribute_first: ['Жақша толық ашылмаған', '{expr} жақшасы қалай ашылғанын тексер: {k} жақшадағы әр мүшеге көбейтілді ме?', '{k} жақшадағы бірінші мүшеге ғана емес, барлық мүшеге көбейтіледі: {rest} мүшесін де {k} санына көбейту керек.'],
      distribute_sign: ['Жақшаны ашқанда таңба қатесі', '{expr} өрнегін қайта аш, әр мүшені жеке. Әр көбейтіндінің таңбасына назар аудар.', '{k} санын әр мүшеге таңбасымен бірге көбейт: минусты минусқа көбейтсең — плюс, минусты плюсқа — минус.'],
      negative_bracket: ['Жақша алдындағы минус', '{expr} өрнегінде жақша алдында минус тұр. Ол қай мүшелерге әсер етеді?', 'Жақша алдындағы минус ішіндегі тек біріншісінің емес, барлық мүшенің таңбасын өзгертеді.'],
      square_of_sum: ['(a + b)² ≠ a² + b²', '{expr} нені білдіреді? Оны екі жақшаның көбейтіндісі ретінде жазып көр.', 'Қосындының квадратында ортаңғы мүше болады: ({a} ± {b})² = {a}² ± 2·{a}·{b} + {b}². Сандармен тексер: (1 + 2)² = 9, ал 1² + 2² = 5.'],
      divide_one_term: ['Тек бір мүше бөлінген', 'Мұнда {k} санына бөлу бар. Екі жағындағы барлық мүше бөлінді ме?', 'Теңдеуді {k} санына бөлу — екі жағындағы әр мүшені {k} санына бөлу деген сөз, тек {term} емес.'],
      multiply_one_term: ['Тек бір мүше көбейтілген', 'Мұнда бөлшектен құтылу үшін {k} санына көбейту бар. Барлық мүше көбейтілді ме?', 'Теңдеуді {k} санына көбейту — екі жағындағы әр мүшені {k} санына көбейту, тек {term} емес.'],
      inverse_subtract: ['Кері амал қате таңдалған', '{c}{v} дегеніміз {c} × {v}. {c} санына көбейтуді қай амал жояды?', 'Мұнда {c} азайтылған, бірақ {c} саны {v} айнымалысына көбейтіліп тұр. Көбейтуді жою үшін екі жағын {c} санына бөл.'],
      inverse_add: ['Кері амал қате таңдалған', '{c}{v} дегеніміз {c} × {v}. {c} санына көбейтуді қай амал жояды?', 'Мұнда {c} қосылған, бірақ {c} саны {v} айнымалысына көбейтіліп тұр. Көбейтуді жою үшін екі жағын {c} санына бөл.'],
      inverse_flip: ['Керісінше бөлінген', '{c}{v} дегеніміз {c} × {v}. Нені неге бөлу керек?', 'Екінші жағын {c} санына бөл: {v} = {R} ÷ {c}, ал {c} ÷ {R} емес.'],
      inverse_times: ['Кері амал қате таңдалған', '{c}{v} дегеніміз {c} × {v}. {c} санына көбейтуді қай амал жояды?', 'Мұнда {c} санына көбейтілген, бірақ {c} санына көбейту {c} санына бөлу арқылы жойылады.'],
      combine_unlike: ['Ұқсас емес мүшелер қосылған', '{a} мен {b} мүшелерін бір мүшеге қосуға бола ма?', 'Тек ұқсас мүшелер қосылады (әрпі мен дәрежесі бірдей). {a} мен {b} әртүрлі, сондықтан олар {res} болмайды — екі мүше болып қалады.'],
      fraction_add: ['Бөлшектер «алым алыммен, бөлім бөліммен» қосылған', '{a} мен {b} қалай қосылады? Алдымен бөлімдері қандай болуы керек?', 'Алымдарды бөлек, бөлімдерді бөлек қосуға болмайды. Алдымен ортақ бөлімге келтір немесе бүкіл теңдеуді соған көбейт.'],
      partial_cancel: ['Бөлшектің бір бөлігі ғана қысқартылған', '{expr} өрнегінде бөлімге бүкіл алым бөлінеді. Әр мүше бөлінді ме?', 'Тек бүкіл алымның көбейткішін қысқартуға болады. Сызықтың үстіндегі әр мүшені бөл, тек {term} емес.'],
      exp_mul: ['Көрсеткіштер қосылудың орнына көбейтілген', '{expr} көбейткенде көрсеткіштерге не болады?', 'Негіздері бірдей дәрежелерді көбейткенде көрсеткіштер қосылады: xᵃ · xᵇ = xᵃ⁺ᵇ.'],
      exp_xx: ['x · x = x², 2x емес', 'x · x пен x + x бірдей ме?', 'x · x = x² (x-ті өзіне көбейту), ал x + x = 2x.'],
      exp_powpow: ['Дәреженің дәрежесі', '{expr} өрнегінде көрсеткіштерді қосу керек пе, көбейту керек пе?', 'Дәрежені дәрежеге шығарғанда көрсеткіштер көбейтіледі: (xᵃ)ᵇ = xᵃᵇ.'],
      exp_prodpow: ['Көбейтіндінің бір бөлігі ғана дәрежеге шығарылған', '{expr} өрнегінде нақты не дәрежеге шығарылады?', 'Дәреже жақшадағы әр көбейткішке қатысты: (2x)² = 2² · x² = 4x².'],
      arith_add: ['Есептеу қатесі', 'Ойың дұрыс — екінші жағындағы есептеуді қайта тексер.', 'Бір жағы {d} шамасына өзгерді, демек екінші жағын да {d} шамасына өзгерту керек: {expected} болуы керек, {got} емес.'],
      arith_mul_mul: ['Есептеу қатесі', 'Ойың дұрыс — екінші жағындағы есептеуді қайта тексер.', 'Бір жағы {k} санына көбейтілді — екінші жағын да {k} санына көбейт: {expected} шығады, {got} емес.'],
      arith_mul_div: ['Есептеу қатесі', 'Ойың дұрыс — екінші жағындағы есептеуді қайта тексер.', 'Бір жағы {k} санына бөлінді — екінші жағын да {k} санына бөл: {expected} шығады, {got} емес.'],
      factor_expand: ['Көбейткіштер бастапқы өрнекті бермейді', '{factored} өрнегін аш. {original} шыға ма?', '{factored} ашқанда {expands} шығады, {original} емес. Көбейтіндісі бос мүшеге, қосындысы ортаңғы коэффициентке тең екі санды тап және таңбаларын тексер.'],
      one_side_mul: ['Тек бір жағы өзгертілген', 'Теңдеу — таразы сияқты. Бір жағына не істелді, екінші жағына да сол істелді ме?', 'Бір жағы {k} санына көбейтілді, екіншісі өзгермеді. Екі жағына бірдей амал жаса: екінші жағы {other} болады.'],
      one_side_add: ['Тек бір жағы өзгертілген', 'Теңдеу — таразы сияқты. Бір жағына не істелді, екінші жағына да сол істелді ме?', 'Бір жағы {d} шамасына өзгерді, екіншісі өзгермеді. Бір жағына не қоссаң не азайтсаң, екінші жағына да соны істе: онда {other} шығады.'],
      simplify_slip: ['Ықшамдағанда қате', 'Сол жағын қайта, асықпай, мүшелеп ықшамда.', 'Бұл жағы {expected} болып ықшамдалуы керек. Ұқсас мүшелердің қосылуын және жақшаның ашылуын тексер.'],
      missing_negative_root: ['Теріс түбір жоғалған', 'Квадраты осы мәнге тең сандар қандай? Біреу ғана ма?', 'Квадрат түбір алғанда екі жауап шығады: ±. {lost} жетіспейді.'],
      missing_factor_case: ['Бір жағдай жіберілген', 'Көбейткіштердің бірі нөлге тең болса, көбейтінді нөлге тең. Әр көбейткіш тексерілді ме?', 'Әр көбейткішті нөлге теңестір. {lost} жетіспейді.'],
      divided_by_variable: ['Нөл болуы мүмкін өрнекке бөлу', 'Екі жағы {factor} өрнегіне бөлінді. Ал {factor} = 0 болса ше?', '{factor} өрнегіне бөлгенде {factor} = 0 болатын шешімдер жоғалады, сондықтан {lost} жоғалды. Барлығын бір жаққа шығарып, көбейткіштерге жікте.'],
      missing_root: ['Шешім жоғалған', 'Бұл жолдың шешімі алдыңғы жолдан аз. Қайсысы жоғалды?', 'Алдыңғы жолда {lost} шешімі де бар.'],
      extra_root: ['Артық шешім пайда болды', 'Бұл жолда алдыңғы жолда жоқ шешім бар. Осы қадамды тексер.', '{v} айнымалысының бір мәні бұл жолды қанағаттандырады, бірақ алдыңғысын емес. Тексеру үшін оны орнына қой.'],
      excluded_value: ['Болмайды: нөлге бөлу', '{x} мәнін бастапқы теңдеуге қой. Бөлімге не болады?', '{v} = {x} болғанда бастапқы теңдеудің бөлімі нөлге тең, сондықтан бұл шешім емес. Оны алып таста.'],
      expr_became_eq: ['Бұл теңдеу емес, өрнек', 'Тапсырма — өрнекті ықшамдау. Екі жағы бар «=» қайдан шықты?', 'Сол өрнекті қайта жаза бер: әр жол алдыңғы жолға тең болуы керек.'],
      missing_equals: ['«=» белгісі жоқ', 'Теңдеудің қадамында екі жағы да керек. «=» қайда?', 'Әр жолда теңдеудің екі жағын да жаз.'],
      unknown: ['Бұл қадам жауапты өзгертеді', 'Бұл жолды алдыңғы жолмен бөлік-бөлігімен салыстыр.', ''],
    },
    witness: {
      b_not_a: '{v} = {x} болғанда бұл жол дұрыс, ал алдыңғысы дұрыс емес — демек жолдар мәндес емес.',
      a_not_b: '{v} = {x} алдыңғы жолдың шешімі, бірақ бұл жолдың шешімі емес.',
      value: '{v} = {x} болғанда алдыңғы өрнектің мәні {a}, ал бұл өрнектің мәні {b}.',
    },
    valid: {
      expanded: 'Жақша ашылды', factored: 'Көбейткіштерге жіктелді', collected: 'Ұқсас мүшелер біріктірілді', cancelled: 'Бөлшек қысқартылды',
      rewrote: 'Дұрыс қадам', swapped: 'Жақтары ауыстырылды', added_both: 'Екі жағына {d} қосылды', subtracted_both: 'Екі жағынан {d} азайтылды',
      moved_terms: 'Мүшелер тасымалданды', multiplied_both: 'Екі жағы {k} шамасына көбейтілді', divided_both: 'Екі жағы {k} шамасына бөлінді',
      zero_product: 'Әр көбейткіш нөлге теңестірілді', square_root: 'Түбір алынды (±)', solved_list: 'Шешімдер табылды', case_split: 'Жағдайлардың бірі', simplified: 'Ықшамдалды',
    },
    outcome: {
      solved: 'Шешілді! Барлық қадам дұрыс.', solved_with_errors: 'Жауап дұрыс, бірақ бір қадамда қате бар.',
      missing: 'Сәл қалды — бір шешім жетіспейді.', wrong: 'Әзірге дұрыс емес — {n}-жолдан баста.', excluded: 'Жауапта рұқсат етілмеген мән бар.',
      incomplete_ok: 'Әзірге бәрі дұрыс — жалғастыр.', incomplete_err: '{n}-жолды түзетіп, жалғастыр.', simplified: 'Дұрыс ықшамдалды.', empty: 'Бірінші қадамды 1-жолға жаз.',
    },
    ecf: 'Алдыңғы жолдан шығады, бірақ сол жолда қате бар',
  },
};

const fill = (s, a) => s.replace(/\{(\w+)\}/g, (_, k) => (a[k] !== undefined ? mathText(String(a[k])) : `{${k}}`));
// typographic minus and superscripts for display
export function mathText(s) {
  return s.replace(/\^(\d+)/g, (_, d) => [...d].map((c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[+c]).join('')).replace(/(^|[\s(=+·])-(?=\S)/g, '$1−').replace(/ - /g, ' − ').replace(/-(?=\d|[a-z(])/g, '−');
}

export function diagKey(best) {
  if (!best) return 'unknown';
  const a = best.args || {};
  switch (best.id) {
    case 'divide_one_term': return a.mult ? 'multiply_one_term' : 'divide_one_term';
    case 'inverse_op': return { subtract: 'inverse_subtract', add: 'inverse_add', flip: 'inverse_flip', times: 'inverse_times' }[a.how];
    case 'exponent_rules': return { mul: 'exp_mul', xx: 'exp_xx', powpow: 'exp_powpow', prodpow: 'exp_prodpow' }[a.kind];
    case 'arith_mul': return a.op === 'div' ? 'arith_mul_div' : 'arith_mul_mul';
    case 'one_side_only': return a.k ? 'one_side_mul' : 'one_side_add';
    default: return best.id;
  }
}

// -> {key, title, nudge, explain, fix, witness}
export function feedback(lang, diag, v) {
  const L = M[lang] || M.en;
  const best = diag && diag.best;
  const key = diagKey(best);
  const row = L.diag[key] || L.diag.unknown;
  const args = { v, ...(best ? best.args : {}) };
  let witness = '';
  if (diag && diag.witness) witness = fill(L.witness[diag.witness.kind], { v, ...diag.witness });
  return { key, title: row[0], nudge: fill(row[1], args), explain: fill(row[2], args) || witness, witness, fix: best && best.fix ? mathText(best.fix) : null };
}
export function validText(lang, how) { const L = M[lang] || M.en; return how ? fill(L.valid[how.id] || L.valid.rewrote, how.args || {}) : L.valid.rewrote; }
export function outcomeText(lang, key, n) { const L = M[lang] || M.en; return fill(L.outcome[key] || '', { n }); }
export function ecfText(lang) { return (M[lang] || M.en).ecf; }
export function diagTitle(lang, key) { const L = M[lang] || M.en; return (L.diag[key] || L.diag.unknown)[0]; }
export const DIAG_KEYS = Object.keys(M.en.diag);
export const MESSAGES = M;
